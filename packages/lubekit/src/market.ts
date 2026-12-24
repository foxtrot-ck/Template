// b-ckstage, the trade notice board (the gateway's code calls it "market"): the vocabulary and the shapes the gateway's
// public API serves, and the cantons listings are ordered by. The gateway and the board's own site both use these.
// Pure: no database, no Next.

/** the languages a listing and the board's pages may be written in */
export const MARKET_LOCALES = ['en', 'de', 'fr'] as const;
export type MarketLocale = (typeof MARKET_LOCALES)[number];
export const isMarketLocale = (v: unknown): v is MarketLocale => typeof v === 'string' && (MARKET_LOCALES as readonly string[]).includes(v);

/** the board's public name (docs/market/SPEC.md §1). Changing it is this one line. */
export const MARKET_NAME = 'b-ckstage';

export const LISTING_KINDS = ['opening', 'availability', 'housing', 'service'] as const;
export type ListingKind = (typeof LISTING_KINDS)[number];
/** the kinds anyone may see (an availability is never public) */
export const PUBLIC_KINDS = ['opening', 'housing', 'service'] as const;
export type PublicKind = (typeof PUBLIC_KINDS)[number];

export const SERVICE_CATEGORIES = ['photography', 'web_design', 'paperwork', 'legal', 'health', 'other'] as const;
export type ServiceCategory = (typeof SERVICE_CATEGORIES)[number];
export const CATEGORIES = ['work', 'housing', ...SERVICE_CATEGORIES] as const;
export type Category = (typeof CATEGORIES)[number];

export const POSTER_KINDS = ['venue', 'provider', 'worker'] as const;
export type PosterKind = (typeof POSTER_KINDS)[number];

export const STATUSES = ['draft', 'in_review', 'published', 'paused', 'expired', 'removed'] as const;
export type ListingStatus = (typeof STATUSES)[number];

/** who may post which kind, in which categories, and the longest life (SPEC §2) */
export const KIND_RULES: Readonly<Record<ListingKind, { posters: readonly PosterKind[]; categories: readonly Category[]; maxDays: number }>> = {
  opening: { posters: ['venue'], categories: ['work'], maxDays: 60 },
  availability: { posters: ['worker'], categories: ['work'], maxDays: 30 },
  housing: { posters: ['venue', 'provider'], categories: ['housing'], maxDays: 60 },
  service: { posters: ['provider'], categories: SERVICE_CATEGORIES, maxDays: 90 },
};

/** an availability is deleted this many days after it ends (rule 7) */
export const AVAILABILITY_DELETE_AFTER_DAYS = 7;

export const CHECK_KINDS = ['register_entry', 'permit', 'address_photos', 'identity', 'age_18', 'photos_recent'] as const;
export type CheckKind = (typeof CHECK_KINDS)[number];
export const CHECK_SUBJECTS = ['venue', 'provider', 'worker'] as const;
export type CheckSubject = (typeof CHECK_SUBJECTS)[number];

/** the audience of an availability: every checked venue, checked venues in her regions, or the venues she names */
export type Audience = { kind: 'all_checked' } | { kind: 'regions' } | { kind: 'venues'; ids: string[] };

export interface ListingText { title: string; summary: string; body: string }
/** per locale; English is required */
export type ListingCopy = { en: ListingText } & Partial<Record<'de' | 'fr', ListingText>>;

export interface Money { amount: number; currency: 'CHF' | 'EUR' }

/** one fee a worker pays a venue, as the venue's record says (for_workers.fees), frozen into the opening */
export interface FeeLine { model: 'room_rent' | 'entry_fee' | 'revenue_share' | 'flat_fee' | 'no_fee'; amount?: Money; percent?: number; per?: string; on_request?: boolean }

export interface OpeningFacts {
  /** the kinds of place the work is at (the venue schema's venue_kind enum) */
  kinds_of_work: string[];
  accommodation: boolean;
  /** derived from the venue record's for_workers.fees when the opening is saved and when it is published */
  fee_summary: FeeLine[];
  /** the venue ticked "workers pay nothing here" */
  no_fees: boolean;
  languages: string[];
}
export interface HousingFacts {
  purpose: 'live' | 'work' | 'both';
  rent: Money & { per: 'night' | 'week' | 'month' };
  deposit: Money | null;
  furnished: boolean;
  rooms: number;
  /** an address the tenant can register at */
  registration_possible: boolean;
  min_stay_days: number;
}
export interface ServiceFacts {
  price_from: (Money & { unit: 'hour' | 'day' | 'project' | 'session' | 'month' | 'item' }) | null;
  languages: string[];
  comes_to_you: boolean;
  /** https only */
  website: string | null;
  /** one e-mail address, in its own field */
  email: string | null;
}
export interface AvailabilityFacts {
  needs_accommodation: boolean;
  /** venue_kind values */
  place_kinds: string[];
}
export interface FactsByKind { opening: OpeningFacts; housing: HousingFacts; service: ServiceFacts; availability: AvailabilityFacts }

// ---------------------------------------------------------------- what the public side serves (pages and API)

/** one badge: a sentence built from a current check (never the bare word "verified") */
export interface Badge {
  check: CheckKind;
  /** the sentence in each language: "Register entry seen by f-ck.co, 12 Dec 2026" */
  sentence: Record<MarketLocale, string>;
  checked_at: string;
  valid_until: string;
}

export interface PosterRef {
  id: string;
  kind: 'venue' | 'provider';
  /** the public name (a venue's trading name, a provider's display name) */
  name: string;
  city: string | null;
  badges: Badge[];
}

export interface ListingImage { id: string; url: string; width: number; height: number; alt: string | null }

export interface PublicListingBase<K extends PublicKind> {
  id: string;
  kind: K;
  category: Category;
  copy: ListingCopy;
  regions: string[];
  city: string | null;
  from_date: string | null;
  until_date: string | null;
  expires_at: string;
  published_at: string;
  facts: FactsByKind[K];
  media: ListingImage[];
  poster: PosterRef;
}
export type PublicListing = PublicListingBase<'opening'> | PublicListingBase<'housing'> | PublicListingBase<'service'>;

export interface Poster extends PosterRef {
  /** a provider's own words per locale (venues: null; their record is on the directory) */
  summary: Partial<Record<MarketLocale, string>> | null;
  website: string | null;
  email: string | null;
  regions: string[];
  languages: string[];
  listings: PublicListing[];
}

export interface ListingFilters {
  category?: Category;
  kind?: PublicKind;
  /** a canton code */
  region?: string;
  /** YYYY-MM-DD: listings that run on or after this day */
  from?: string;
  /** YYYY-MM-DD: listings that start on or before this day */
  until?: string;
  /** openings with accommodation */
  accommodation?: boolean;
  /** housing purpose */
  purpose?: HousingFacts['purpose'];
  /** words in the copy (any locale) or the city */
  q?: string;
  /** the next_cursor of the previous page */
  cursor?: string;
  /** 1..50, default 20 */
  limit?: number;
}

export interface ListingPage {
  listings: PublicListing[];
  next_cursor: string | null;
  /** true when the listings are invented (a sandbox gateway, or the site's own sample set): pages show "Sample listings" */
  sample: boolean;
}

export const HOUSING_PURPOSES = ['live', 'work', 'both'] as const;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** YYYY-MM-DD, a day that exists */
export function isDay(v: unknown): v is string {
  if (typeof v !== 'string' || !DATE.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

// ---------------------------------------------------------------- the cantons

// code, names, and the position of the cantonal capital (listings are ordered by distance from a chosen canton)
export interface Canton { code: string; name: { en: string; de: string; fr: string }; lat: number; lon: number }

export const CANTONS: readonly Canton[] = [
  { code: 'ZH', name: { en: 'Zurich', de: 'Zürich', fr: 'Zurich' }, lat: 47.377, lon: 8.540 },
  { code: 'BE', name: { en: 'Bern', de: 'Bern', fr: 'Berne' }, lat: 46.948, lon: 7.447 },
  { code: 'LU', name: { en: 'Lucerne', de: 'Luzern', fr: 'Lucerne' }, lat: 47.050, lon: 8.309 },
  { code: 'UR', name: { en: 'Uri', de: 'Uri', fr: 'Uri' }, lat: 46.880, lon: 8.644 },
  { code: 'SZ', name: { en: 'Schwyz', de: 'Schwyz', fr: 'Schwytz' }, lat: 47.021, lon: 8.653 },
  { code: 'OW', name: { en: 'Obwalden', de: 'Obwalden', fr: 'Obwald' }, lat: 46.896, lon: 8.246 },
  { code: 'NW', name: { en: 'Nidwalden', de: 'Nidwalden', fr: 'Nidwald' }, lat: 46.958, lon: 8.366 },
  { code: 'GL', name: { en: 'Glarus', de: 'Glarus', fr: 'Glaris' }, lat: 47.040, lon: 9.068 },
  { code: 'ZG', name: { en: 'Zug', de: 'Zug', fr: 'Zoug' }, lat: 47.166, lon: 8.515 },
  { code: 'FR', name: { en: 'Fribourg', de: 'Freiburg', fr: 'Fribourg' }, lat: 46.806, lon: 7.161 },
  { code: 'SO', name: { en: 'Solothurn', de: 'Solothurn', fr: 'Soleure' }, lat: 47.208, lon: 7.537 },
  { code: 'BS', name: { en: 'Basel-City', de: 'Basel-Stadt', fr: 'Bâle-Ville' }, lat: 47.560, lon: 7.588 },
  { code: 'BL', name: { en: 'Basel-Country', de: 'Basel-Landschaft', fr: 'Bâle-Campagne' }, lat: 47.484, lon: 7.734 },
  { code: 'SH', name: { en: 'Schaffhausen', de: 'Schaffhausen', fr: 'Schaffhouse' }, lat: 47.697, lon: 8.634 },
  { code: 'AR', name: { en: 'Appenzell Outer Rhodes', de: 'Appenzell Ausserrhoden', fr: 'Appenzell Rhodes-Extérieures' }, lat: 47.386, lon: 9.279 },
  { code: 'AI', name: { en: 'Appenzell Inner Rhodes', de: 'Appenzell Innerrhoden', fr: 'Appenzell Rhodes-Intérieures' }, lat: 47.331, lon: 9.409 },
  { code: 'SG', name: { en: 'St. Gallen', de: 'St. Gallen', fr: 'Saint-Gall' }, lat: 47.424, lon: 9.377 },
  { code: 'GR', name: { en: 'Graubünden', de: 'Graubünden', fr: 'Grisons' }, lat: 46.849, lon: 9.532 },
  { code: 'AG', name: { en: 'Aargau', de: 'Aargau', fr: 'Argovie' }, lat: 47.392, lon: 8.044 },
  { code: 'TG', name: { en: 'Thurgau', de: 'Thurgau', fr: 'Thurgovie' }, lat: 47.557, lon: 8.898 },
  { code: 'TI', name: { en: 'Ticino', de: 'Tessin', fr: 'Tessin' }, lat: 46.195, lon: 9.023 },
  { code: 'VD', name: { en: 'Vaud', de: 'Waadt', fr: 'Vaud' }, lat: 46.520, lon: 6.633 },
  { code: 'VS', name: { en: 'Valais', de: 'Wallis', fr: 'Valais' }, lat: 46.233, lon: 7.360 },
  { code: 'NE', name: { en: 'Neuchâtel', de: 'Neuenburg', fr: 'Neuchâtel' }, lat: 46.990, lon: 6.931 },
  { code: 'GE', name: { en: 'Geneva', de: 'Genf', fr: 'Genève' }, lat: 46.204, lon: 6.143 },
  { code: 'JU', name: { en: 'Jura', de: 'Jura', fr: 'Jura' }, lat: 47.365, lon: 7.344 },
];

export const CANTON_CODES: readonly string[] = CANTONS.map(c => c.code);
export const isCanton = (v: unknown): v is string => typeof v === 'string' && CANTON_CODES.includes(v);
export const cantonOf = (code: string): Canton | undefined => CANTONS.find(c => c.code === code);

/** kilometres between two cantons' capitals (great circle); Infinity for an unknown code */
export function cantonDistanceKm(a: string, b: string): number {
  const x = cantonOf(a), y = cantonOf(b);
  if (!x || !y) return Infinity;
  const rad = Math.PI / 180;
  const dLat = (y.lat - x.lat) * rad, dLon = (y.lon - x.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(x.lat * rad) * Math.cos(y.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
