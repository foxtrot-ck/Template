// Filtering, ordering and paging the public listings (docs/market/SPEC.md §6 filters, rule 4 order). Pure: the
// gateway runs this over its tables and the board's site over its sample set, so both answer the same way.
//
// Order (rule 4): newest first by the day it was published; within a day, when a region is chosen, nearest first
// (kilometres between cantonal capitals), then the exact time. There is nothing else in the order: no field for paid
// placement exists. Choosing a region keeps listings in that canton and in cantons whose capital is within
// REGION_RADIUS_KM of its capital (so "then distance" has something to order).
import { b64url, fromB64url, utf8 } from './encoding';
import { cantonDistanceKm, CATEGORIES, HOUSING_PURPOSES, isCanton, isDay, PUBLIC_KINDS, type ListingFilters, type PublicListing } from './market';

export const REGION_RADIUS_KM = 60;
export const PAGE_DEFAULT = 20;
export const PAGE_MAX = 50;

const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === 'string' && (list as readonly string[]).includes(v);
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** a filter value the query does not know */
export class MarketFilterError extends Error {
  constructor(public field: string, want: string) { super(`${field}: ${want}`); }
}

/** the query string of GET /api/v1/market/listings as filters; throws MarketFilterError on a value it does not know */
export function parseFilters(q: URLSearchParams): ListingFilters {
  const f: ListingFilters = {};
  const bad = (name: string, want: string) => new MarketFilterError(name, want);
  const get = (k: string) => {
    const v = q.get(k);
    return v === null || v === '' ? undefined : v;
  };
  const category = get('category');
  if (category !== undefined) {
    if (!oneOf(CATEGORIES, category)) throw bad('category', CATEGORIES.join(' | '));
    f.category = category;
  }
  const kind = get('kind');
  if (kind !== undefined) {
    if (!oneOf(PUBLIC_KINDS, kind)) throw bad('kind', PUBLIC_KINDS.join(' | '));
    f.kind = kind;
  }
  const region = get('region');
  if (region !== undefined) {
    if (!isCanton(region.toUpperCase())) throw bad('region', 'a canton code (ZH, BE, …)');
    f.region = region.toUpperCase();
  }
  for (const k of ['from', 'until'] as const) {
    const v = get(k);
    if (v === undefined) continue;
    if (!isDay(v)) throw bad(k, 'YYYY-MM-DD');
    f[k] = v;
  }
  const acc = get('accommodation');
  if (acc !== undefined) {
    if (acc !== 'true' && acc !== 'false') throw bad('accommodation', 'true | false');
    f.accommodation = acc === 'true';
  }
  const purpose = get('purpose');
  if (purpose !== undefined) {
    if (!oneOf(HOUSING_PURPOSES, purpose)) throw bad('purpose', HOUSING_PURPOSES.join(' | '));
    f.purpose = purpose;
  }
  const text = get('q');
  if (text !== undefined) f.q = text.slice(0, 100);
  const cursor = get('cursor');
  if (cursor !== undefined) {
    if (decodeCursor(cursor) === null) throw bad('cursor', 'the next_cursor of a previous page');
    f.cursor = cursor;
  }
  const limit = get('limit');
  if (limit !== undefined) {
    const n = /^\d+$/.test(limit) ? Number(limit) : 0;
    if (n < 1 || n > PAGE_MAX) throw bad('limit', `1 to ${PAGE_MAX}`);
    f.limit = n;
  }
  return f;
}

/** where a listing stands in the order (rule 4): its time, its distance when a region is chosen, its id */
interface Place { at: string; km?: number; id: string }

const placeOf = (l: PublicListing, f: ListingFilters): Place => ({ at: l.published_at, ...(f.region ? { km: distanceTo(l, f.region) } : {}), id: l.id });

/** newest day first; within a day nearest first; then newest time; then id */
function comparePlaces(a: Place, b: Place): number {
  const [dayA, dayB] = [a.at.slice(0, 10), b.at.slice(0, 10)];
  if (dayA !== dayB) return dayA < dayB ? 1 : -1;
  if (a.km !== undefined && b.km !== undefined && a.km !== b.km) return a.km - b.km;
  if (a.at !== b.at) return a.at < b.at ? 1 : -1;
  return a.id === b.id ? 0 : a.id < b.id ? -1 : 1;
}

// The cursor is the place of the last listing shown, not a count, so a listing that comes or goes between two pages
// makes the next page neither repeat nor skip one.
const encodeCursor = (p: Place) => b64url(utf8(JSON.stringify(p)));
function decodeCursor(c: string): Place | null {
  try {
    const v = JSON.parse(new TextDecoder().decode(fromB64url(c))) as Partial<Place> | null;
    if (typeof v?.at !== 'string' || typeof v.id !== 'string' || !(v.km === undefined || typeof v.km === 'number')) return null;
    return { at: v.at, ...(v.km === undefined ? {} : { km: v.km }), id: v.id };
  } catch {
    return null;
  }
}

/** kilometres from the chosen canton to the nearest of the listing's cantons */
export const distanceTo = (l: Pick<PublicListing, 'regions'>, region: string) => Math.min(...l.regions.map(r => cantonDistanceKm(region, r)));

export function matches(l: PublicListing, f: ListingFilters, now: Date): boolean {
  if (Date.parse(l.expires_at) <= now.getTime()) return false;
  if (f.category && l.category !== f.category) return false;
  if (f.kind && l.kind !== f.kind) return false;
  if (f.region && distanceTo(l, f.region) > REGION_RADIUS_KM) return false;
  if (f.from && l.until_date && l.until_date < f.from) return false;
  if (f.until && l.from_date && l.from_date > f.until) return false;
  if (f.accommodation !== undefined && !(l.kind === 'opening' && l.facts.accommodation === f.accommodation)) return false;
  if (f.purpose && !(l.kind === 'housing' && (l.facts.purpose === f.purpose || l.facts.purpose === 'both'))) return false;
  if (f.q) {
    const needle = fold(f.q.trim());
    const hay = fold([l.city ?? '', l.poster.name, ...Object.values(l.copy).flatMap(t => (t ? [t.title, t.summary, t.body] : []))].join('\n'));
    if (needle && !needle.split(/\s+/).every(w => hay.includes(w))) return false;
  }
  return true;
}

/** rule 4: newest day first; within a day nearest first (region chosen); then newest time; then id (stable) */
export function order(list: PublicListing[], f: ListingFilters): PublicListing[] {
  return [...list].sort((a, b) => comparePlaces(placeOf(a, f), placeOf(b, f)));
}

/** filter, order and cut one page */
export function pageOf(all: PublicListing[], f: ListingFilters, now: Date): { listings: PublicListing[]; next_cursor: string | null } {
  const sorted = order(all.filter(l => matches(l, f, now)), f);
  const after = f.cursor ? decodeCursor(f.cursor) : null;
  const rest = after ? sorted.filter(l => comparePlaces(placeOf(l, f), after) > 0) : sorted;
  const listings = rest.slice(0, f.limit ?? PAGE_DEFAULT);
  const last = listings.at(-1);
  return { listings, next_cursor: last && rest.length > listings.length ? encodeCursor(placeOf(last, f)) : null };
}
