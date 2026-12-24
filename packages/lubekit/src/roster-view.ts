// The roster as a club site or the directory shows it: who is in now, later today and this week. Self-contained (no
// imports) so club sites can copy this file verbatim, as they do with profile-view.ts and club-view.ts.
//
//   toRosterView(apiResponse, { locale, timezone?, now })   → RosterView (grouped by the venue's local day)
//   zonedToUtc(date, time, timeZone) / wallClock(at, timeZone)   wall clock ↔ UTC, correct across DST
//   openingIntervals(hours, fromDate, toDate)                   the club record's hours as UTC intervals
//
// Input: the body of GET /api/v1/clubs/{club_id}/roster or GET /api/v1/profiles/{id}/shifts (confirmed, public
// shifts only: the gateway never serves anything else). Times arrive in UTC; everything shown is in the venue's IANA
// time zone. A shift belongs to the local day it starts on; one that ends after midnight is marked `endsNextDay`
// ("20:00 – 02:00") and stays on its start day, the way a night is named after the evening it begins.
// Labels: en / de / fr (anything else falls back to en).

/* ------------------------------------------------------------------ input ------------------------------------------------------------------ */

export interface RosterShiftInput {
  id: string;
  profile_id: string;
  club_id?: string;
  club_name?: string | null;
  starts_at: string;
  ends_at: string;
  label?: string | null;
}

export interface RosterInput {
  club_id?: string;
  /** the venue's IANA zone (from its record's hours) */
  timezone?: string;
  shifts: RosterShiftInput[];
}

export interface RosterViewOptions {
  locale: string;
  /** overrides the response's zone */
  timezone?: string;
  /** the moment you render for */
  now: Date;
  /** first local day of `days` (YYYY-MM-DD); default: today in the venue's zone */
  from?: string;
  /** how many local days `days` lists, empty ones included (default 7) */
  dayCount?: number;
}

/* ------------------------------------------------------------------ output ------------------------------------------------------------------ */

export type RosterEntryState = 'now' | 'later' | 'upcoming' | 'ended';

export interface RosterEntryView {
  id: string;
  profileId: string;
  clubId?: string;
  clubName?: string;
  label?: string;
  startsAt: string;
  endsAt: string;
  /** local start day, YYYY-MM-DD */
  date: string;
  /** local wall-clock times, "20:00" */
  startTime: string;
  endTime: string;
  /** ends on a later local day than it starts */
  endsNextDay: boolean;
  /** "20:00 – 02:00" */
  timeText: string;
  durationMinutes: number;
  /** relative to `now`: running, later today, a later day, over */
  state: RosterEntryState;
}

export interface RosterDayView {
  date: string;
  weekday: Weekday;
  weekdayLabel: string;
  /** "Fri, 14 Nov" */
  dayText: string;
  /** "Today", "Tomorrow" or dayText */
  heading: string;
  isToday: boolean;
  entries: RosterEntryView[];
}

export interface RosterView {
  timezone: string;
  locale: RosterLocale;
  /** local date at `now` */
  today: string;
  /** running at `now` (also those that began yesterday) */
  inNow: RosterEntryView[];
  /** starting later today */
  laterToday: RosterEntryView[];
  days: RosterDayView[];
  /** the first entry that has not ended */
  next?: RosterEntryView;
  isEmpty: boolean;
  labels: RosterLabels;
}

/* ------------------------------------------------------------------ labels ------------------------------------------------------------------ */

export type RosterLocale = 'en' | 'de' | 'fr';
export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

const LABELS = {
  en: {
    inNow: 'In now', laterToday: 'Later today', inToday: 'In today', thisWeek: 'This week', today: 'Today', tomorrow: 'Tomorrow',
    nobody: 'No one on the roster yet', nobodyDay: 'No one yet', rosterToFollow: 'Roster to follow — not bookable yet', until: 'until {time}', from: 'from {time}', nextAt: 'Next at {club}', nextDay: 'next day',
  },
  de: {
    inNow: 'Jetzt da', laterToday: 'Später heute', inToday: 'Heute da', thisWeek: 'Diese Woche', today: 'Heute', tomorrow: 'Morgen',
    nobody: 'Noch niemand eingetragen', nobodyDay: 'Noch niemand', rosterToFollow: 'Dienstplan folgt — noch nicht buchbar', until: 'bis {time}', from: 'ab {time}', nextAt: 'Nächstes Mal bei {club}', nextDay: 'Folgetag',
  },
  fr: {
    inNow: 'Présentes maintenant', laterToday: 'Plus tard aujourd’hui', inToday: 'Aujourd’hui', thisWeek: 'Cette semaine', today: 'Aujourd’hui', tomorrow: 'Demain',
    nobody: 'Personne au planning pour l’instant', nobodyDay: 'Personne pour l’instant', rosterToFollow: 'Planning à venir — pas encore réservable', until: 'jusqu’à {time}', from: 'dès {time}', nextAt: 'Prochainement chez {club}', nextDay: 'lendemain',
  },
} as const;
export type RosterLabels = { [K in keyof (typeof LABELS)['en']]: string };

export const rosterLocale = (locale: string): RosterLocale => {
  const l = locale.slice(0, 2).toLowerCase();
  return l === 'de' || l === 'fr' ? l : 'en';
};
export const rosterLabels = (locale: string): RosterLabels => LABELS[rosterLocale(locale)];
export const fillLabel = (s: string, vars: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? `{${k}}`);

/* ------------------------------------------------------------------ time ------------------------------------------------------------------ */

const MINUTE = 60_000;
const DAY = 86_400_000;
const formatters = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
    formatters.set(timeZone, f);
  }
  return f;
}

/** a zone the runtime knows, else "UTC" */
export function safeZone(timeZone: string | undefined): string {
  if (!timeZone) return 'UTC';
  try {
    partsFormatter(timeZone);
    return timeZone;
  } catch {
    return 'UTC';
  }
}

const ms = (at: Date | number | string) => (typeof at === 'number' ? at : new Date(at).getTime());

function fields(at: number, timeZone: string) {
  const parts = partsFormatter(timeZone).formatToParts(new Date(at));
  const get = (t: string) => Number(parts.find(p => p.type === t)?.value ?? 0);
  return { y: get('year'), mo: get('month'), d: get('day'), h: get('hour') % 24, mi: get('minute'), s: get('second') };
}

/** the zone's offset from UTC at `at`, in minutes (+60 for Zurich in winter) */
export function tzOffsetMinutes(at: Date | number | string, timeZone: string): number {
  const t = ms(at);
  const f = fields(t, timeZone);
  const asUtc = Date.UTC(f.y, f.mo - 1, f.d, f.h, f.mi, f.s);
  return Math.round((asUtc - Math.floor(t / 1000) * 1000) / MINUTE);
}

const pad2 = (n: number) => String(n).padStart(2, '0');
export const isoDate = (y: number, m: number, d: number) => `${y}-${pad2(m)}-${pad2(d)}`;
/** "HH:MM" → minutes (24:00 = 1440); NaN when malformed */
export const toMinutes = (t: string) => (/^\d{2}:\d{2}$/.test(t) ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : NaN);
export const hhmm = (m: number) => `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`;
const dayNumber = (date: string) => Math.floor(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))) / DAY);
const dateOf = (dn: number) => new Date(dn * DAY).toISOString().slice(0, 10);

export const addDays = (date: string, n: number) => dateOf(dayNumber(date) + n);
/** whole days from a to b */
export const daysBetween = (a: string, b: string) => dayNumber(b) - dayNumber(a);
/** 1970-01-01 was a Thursday */
export const weekdayOf = (date: string): Weekday => WEEKDAYS[(((dayNumber(date) + 3) % 7) + 7) % 7]!;
/** the Monday of the week that holds `date` */
export const startOfWeek = (date: string) => addDays(date, -WEEKDAYS.indexOf(weekdayOf(date)));

export interface WallClock { date: string; minute: number; weekday: Weekday; time: string }

/** the local date, minute of the day and weekday of a moment in a zone */
export function wallClock(at: Date | number | string, timeZone: string): WallClock {
  const f = fields(ms(at), safeZone(timeZone));
  const date = isoDate(f.y, f.mo, f.d);
  const minute = f.h * 60 + f.mi;
  return { date, minute, weekday: weekdayOf(date), time: hhmm(minute) };
}

/**
 * A local wall-clock time → the UTC moment. `time` is "HH:MM" (24:00 = the next midnight) or minutes from midnight
 * (may exceed 1440 for past-midnight times). Ambiguous times (the hour repeated when clocks go back) resolve to the
 * first occurrence; times that do not exist (skipped when clocks go forward) move forward by the gap, as
 * Temporal's "compatible" disambiguation does.
 */
export function zonedToUtc(date: string, time: string | number, timeZone: string): Date {
  const zone = safeZone(timeZone);
  const minutes = typeof time === 'number' ? time : toMinutes(time);
  const naive = dayNumber(date) * DAY + minutes * MINUTE;
  const offsets = [tzOffsetMinutes(naive - DAY / 2, zone), tzOffsetMinutes(naive, zone), tzOffsetMinutes(naive + DAY / 2, zone)];
  const valid = offsets.map(o => naive - o * MINUTE).filter(t => tzOffsetMinutes(t, zone) * MINUTE === naive - t);
  if (valid.length) return new Date(Math.min(...valid));
  return new Date(naive - offsets[0]! * MINUTE); // in the gap: the offset before the change moves it forward
}

/** [start, end) of a local day in UTC (23 or 25 hours long on the days the clocks change) */
export function localDayRange(date: string, timeZone: string): [Date, Date] {
  return [zonedToUtc(date, 0, timeZone), zonedToUtc(addDays(date, 1), 0, timeZone)];
}

/* ------------------------------------------------------------------ opening hours ------------------------------------------------------------------ */

/** the `hours` of a club record projection (schemas/club) */
export interface RosterHoursInput {
  timezone?: string;
  mode?: string;
  weekly?: { days: readonly string[]; from: string; to: string }[];
  exceptions?: { date: string; date_to?: string; kind: string; spans?: { from: string; to: string }[] }[];
}

export interface OpeningInterval { date: string; start: Date; end: Date }

/**
 * The opening intervals of the local days fromDate … toDate (inclusive), in UTC, merged where they touch. A span
 * belongs to the day it starts on and may run past midnight; an exception replaces the spans of the days it covers.
 * The day before `fromDate` is included so its past-midnight span is not lost. Empty for "by appointment only".
 */
export function openingIntervals(hours: RosterHoursInput | undefined, fromDate: string, toDate: string): OpeningInterval[] {
  if (!hours || hours.mode === 'appointment_only') return [];
  const zone = safeZone(hours.timezone);
  const out: OpeningInterval[] = [];
  for (let date = addDays(fromDate, -1); date <= toDate; date = addDays(date, 1)) {
    const ex = hours.exceptions?.find(e => e.date <= date && date <= (e.date_to ?? e.date));
    const spans = ex ? (ex.kind === 'closed' ? [] : ex.spans ?? []) : (hours.weekly ?? []).filter(w => w.days.includes(weekdayOf(date)));
    for (const s of spans) {
      const from = toMinutes(s.from);
      let to = toMinutes(s.to);
      if (Number.isNaN(from) || Number.isNaN(to) || from === to) continue;
      if (to <= from) to += 1440;
      out.push({ date, start: zonedToUtc(date, from, zone), end: zonedToUtc(date, to, zone) });
    }
  }
  out.sort((a, b) => a.start.getTime() - b.start.getTime());
  const merged: OpeningInterval[] = [];
  for (const iv of out) {
    const last = merged[merged.length - 1];
    if (last && iv.start <= last.end) last.end = new Date(Math.max(last.end.getTime(), iv.end.getTime()));
    else merged.push({ ...iv });
  }
  return merged;
}

/** is [start, end) inside the opening hours? null when the hours cannot say (none, or by appointment only) */
export function withinOpeningHours(hours: RosterHoursInput | undefined, start: Date, end: Date): boolean | null {
  if (!hours?.weekly?.length && !hours?.exceptions?.length) return null;
  if (hours.mode === 'appointment_only') return null;
  const zone = safeZone(hours.timezone);
  const ivs = openingIntervals(hours, wallClock(start, zone).date, wallClock(end, zone).date);
  return ivs.some(iv => iv.start <= start && end <= iv.end);
}

/* ------------------------------------------------------------------ the view ------------------------------------------------------------------ */

const LOCALE_TAG: Record<RosterLocale, string> = { en: 'en-GB', de: 'de-CH', fr: 'fr-CH' };

/** "Fri 14 Nov" (en), "Fr., 14. Nov." (de), "ven. 14 nov." (fr) for a local date */
export function rosterDayText(date: string, locale: string): string {
  return dayText(date, rosterLocale(locale));
}

function dayText(date: string, locale: RosterLocale): string {
  return new Intl.DateTimeFormat(LOCALE_TAG[locale], { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${date}T12:00:00Z`));
}
function weekdayLabel(date: string, locale: RosterLocale): string {
  return new Intl.DateTimeFormat(LOCALE_TAG[locale], { timeZone: 'UTC', weekday: 'long' }).format(new Date(`${date}T12:00:00Z`));
}

/** one shift in the venue's zone, relative to `now` */
export function toRosterEntry(s: RosterShiftInput, timeZone: string, now: Date): RosterEntryView | null {
  const start = new Date(s.starts_at), end = new Date(s.ends_at);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) return null;
  const a = wallClock(start, timeZone), b = wallClock(end, timeZone);
  const today = wallClock(now, timeZone).date;
  const state: RosterEntryState = end <= now ? 'ended' : start <= now ? 'now' : a.date === today ? 'later' : 'upcoming';
  // ending exactly at the next midnight reads "24:00" on the start day
  const atMidnight = b.minute === 0 && daysBetween(a.date, b.date) === 1;
  const endTime = atMidnight ? '24:00' : b.time;
  const entry: RosterEntryView = {
    id: s.id, profileId: s.profile_id, startsAt: start.toISOString(), endsAt: end.toISOString(),
    date: a.date, startTime: a.time, endTime, endsNextDay: b.date > a.date && !atMidnight,
    timeText: `${a.time} – ${endTime}`, durationMinutes: Math.round((end.getTime() - start.getTime()) / MINUTE), state,
  };
  if (s.club_id) entry.clubId = s.club_id;
  if (s.club_name) entry.clubName = s.club_name;
  if (s.label) entry.label = s.label;
  return entry;
}

export function toRosterView(input: RosterInput, options: RosterViewOptions): RosterView {
  const locale = rosterLocale(options.locale);
  const timezone = safeZone(options.timezone ?? input.timezone);
  const { now } = options;
  const today = wallClock(now, timezone).date;
  const entries = (input.shifts ?? [])
    .map(s => toRosterEntry(s, timezone, now))
    .filter((e): e is RosterEntryView => !!e)
    .sort((x, y) => x.startsAt.localeCompare(y.startsAt) || x.endsAt.localeCompare(y.endsAt) || x.id.localeCompare(y.id));
  const labels = rosterLabels(locale);
  const from = options.from ?? today;
  const count = Math.max(1, Math.min(62, options.dayCount ?? 7));
  const days: RosterDayView[] = [];
  for (let i = 0; i < count; i++) {
    const date = addDays(from, i);
    const text = dayText(date, locale);
    days.push({
      date, weekday: weekdayOf(date), weekdayLabel: weekdayLabel(date, locale), dayText: text,
      heading: date === today ? labels.today : date === addDays(today, 1) ? labels.tomorrow : text,
      isToday: date === today,
      entries: entries.filter(e => e.date === date),
    });
  }
  const live = entries.filter(e => e.state !== 'ended');
  const view: RosterView = {
    timezone, locale, today,
    inNow: entries.filter(e => e.state === 'now'),
    laterToday: entries.filter(e => e.state === 'later'),
    days,
    isEmpty: live.length === 0,
    labels,
  };
  if (live[0]) view.next = live[0];
  return view;
}
