// The gateway client: how a site (a club's site, a personal site, a directory) reads what workers granted it.
// Server-side only: the bearer token is a secret and must never reach a browser. No framework, no dependency: any
// runtime with `fetch` and WebCrypto (Node 22+, Deno, Bun, edge runtimes).
//
//   const gateway = createGatewayClient({ gatewayUrl, directoryId, token });
//   const profiles = await gateway.profiles();           // verified, granted right now, both audiences
//   if (!(await gateway.isStillGranted(id))) notFound();  // the same question for one profile
//
// The rules every site follows (gateway README "Directory API"):
//   - the transport is not trusted: every projection's Ed25519 / JCS signature is verified here, and a profile whose
//     signature fails, whose id or audience does not match, or that the list does not grant is never returned
//   - a projection signed before schema v2.5 comes redacted without its signature; it is accepted only when the
//     redaction is exactly the one the schema calls for
//   - nobody is shown without a yes from the gateway NOW: `profiles()` and `isStillGranted()` ask who this site may show
//     (`GET /api/v1/directory/showing`) every time, never from a cache, so call them on every page view and never
//     store a page. What the profiles say may come from the site's cache; an old version is read again, never shown.
//     The gateway's webhook clears that cache sooner; nothing depends on it arriving
//   - a photo is linked through this site's own address on the gateway (`placePhotos`), which asks the same question
//     for every request. Link it, never copy it
//   - anything unexpected (the gateway down, an error, another directory's answer) shows nothing rather than
//     something stale or unchecked
//   - sandbox and live never meet: every gateway answer names its realm (`X-Fckco-Realm`; no header = live), and an
//     answer from the other realm is not used, so a pitch site never shows a live profile and a live site never shows
//     pitch content
import { PRE_2_5_WITHHELD, type ProfileProjection } from './profile-view.ts';
import type { ClubProjection } from './club-view.ts';
import type { RosterShiftInput } from './roster-view.ts';
import { isBeforeCurrentSchema, SCHEMA_VISIBILITY } from './schema.ts';
import { canonicalize } from './jcs.ts';
import { PROJECTION_PURPOSE, verifyDocument, type SignatureMeta } from './signing.ts';
import { assignSlugs } from './slug.ts';
import type { DirectoryProfile, ServedEnvelope, ShownAtDirectory } from './types.ts';
import { filterForAudience } from './visibility.ts';

export const CLUB_PROJECTION_PURPOSE = 'wsp/club-projection/v1';

/** live: real records only; sandbox: pitches and everything made for them, on a gateway of their own */
export type Realm = 'live' | 'sandbox';

/** the header every gateway answer carries, naming its realm */
export const REALM_HEADER = 'X-Fckco-Realm';

/** thrown inside the client when a gateway answer is from the other realm */
class RealmMismatch extends Error {}

/** the realm a gateway answer comes from: an answer without the header is from a gateway older than the border, a live one */
export function realmOf(headers: { get(name: string): string | null }): string {
  return headers.get(REALM_HEADER)?.trim() || 'live';
}

/**
 * what a request is for, so a site can attach its own caching to each kind (`requestInit`). 'profile' is the question
 * who may be shown right now, and nothing else: it is never cached, whatever the site sets for it
 */
export type RequestKind = 'profiles' | 'profile' | 'shown-at' | 'clubs' | 'roster' | 'shifts' | 'houses';

/** caches that outlive one client: verified signatures, and profiles the gateway said to purge */
export interface GatewayClientState {
  /** signature → the canonical document it was verified over */
  verified: Map<string, string>;
  /** profile id → until when (ms) it stays purged */
  purged: Map<string, number>;
  /** the list as last read past the site's cache, because the cached one was out of date, and what it answers to */
  fresh?: { key: string; body: ListBody };
}

export function createClientState(): GatewayClientState {
  return { verified: new Map(), purged: new Map() };
}

export interface GatewayClientOptions {
  /** the gateway's origin, e.g. https://gateway.example (a trailing slash is ignored) */
  gatewayUrl: string;
  /** the id this site is registered under on the gateway */
  directoryId: string;
  /** this site's bearer token (shown once when the operator registered the site) */
  token: string;
  /** default: the global fetch, looked up at call time */
  fetch?: typeof fetch;
  /** extra RequestInit per kind of request, e.g. Next.js `{ next: { tags, revalidate } }` */
  requestInit?: (kind: RequestKind) => RequestInit;
  /** default 5000 */
  timeoutMs?: number;
  /** how long a purged profile stays dropped (ms); default 5 minutes, the longest a list should be cached */
  purgeWindowMs?: number;
  /** share caches between clients (e.g. a module-level state when a client is built per request) */
  state?: GatewayClientState;
  /** this site's realm (default live): answers from a gateway of the other realm are not used */
  realm?: Realm;
  /** default console.warn */
  warn?: (message: string) => void;
}

export interface ListBody {
  directory_id?: string;
  profiles?: { profile_id?: string; version?: number; projection?: ServedEnvelope | null }[];
  all_granted?: string[];
}

export interface CheckedProfile {
  profileId: string;
  projection: ProfileProjection;
  signedAt: string;
  fingerprint?: string;
  signatureWithheld?: boolean;
}

export type ClubAudience = 'public' | 'directory';
export interface ClubEnvelope { projection: ClubProjection; signature_meta: SignatureMeta }

export interface RosterRange { from: Date; to: Date }
export interface ClubRoster { club_id: string; timezone: string; shifts: RosterShiftInput[]; in_now: string[] }
/** a house this site may roster at (GET /api/v1/directory/houses): a venue's own public record, town level */
export interface DirectoryHouse { club_id: string; name: string | null; city: string | null; district: string | null; region: string | null }
/** the houses of this site's club or organisation; `name` only when the organisation published its houses */
export interface DirectoryHouses { org_id: string | null; name: string | null; houses: DirectoryHouse[] }
export interface ProfileShift extends RosterShiftInput { club_id: string; club_name: string | null; timezone: string }
export interface ProfileShifts { profile_id: string; shifts: ProfileShift[] }

const DAY = 86_400_000;
/** the roster range the gateway serves: never before now, at most 31 days */
export function clampRange(range: RosterRange, now: Date): RosterRange {
  const from = range.from > now ? range.from : now;
  return { from, to: new Date(Math.min(range.to.getTime(), from.getTime() + 31 * DAY)) };
}

/** a redacted envelope is acceptable only when it withholds exactly what the current schema says for its version */
export function redactionMatches(envelope: ServedEnvelope): boolean {
  const redaction = envelope.redaction;
  if (envelope.signature_meta || !redaction) return false;
  const version = envelope.projection.schema_version;
  return (
    isBeforeCurrentSchema(version) &&
    redaction.signed_schema_version === version &&
    JSON.stringify(redaction.withheld_paths) === JSON.stringify([...PRE_2_5_WITHHELD].sort())
  );
}

/** the places in a "shown at" answer, each with a plain http(s) origin or none */
function shownAtOf(list: unknown): ShownAtDirectory[] {
  if (!Array.isArray(list)) return [];
  return list.flatMap(d => {
    const x = (d ?? {}) as Partial<ShownAtDirectory>;
    if (typeof x.id !== 'string' || typeof x.name !== 'string') return [];
    let site: string | null = null;
    try {
      const url = typeof x.origin === 'string' ? new URL(x.origin) : null;
      site = url && /^https?:$/.test(url.protocol) ? url.origin : null; // any other kind has the origin "null"
    } catch {
      site = null;
    }
    return [{ id: x.id, name: x.name, origin: site }];
  });
}

const STORED_PHOTO = /\/api\/v1\/media\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i;

/**
 * The projection with this place's own photo links in place of the addresses she signed: the gateway asks on every
 * request whether this place may show the photo, so it stops here the moment she says so, and only here. Use it after
 * the signature is checked (the client does it for every profile it returns). A copy; addresses that are not a
 * gateway's stay. `gatewayUrl` '' gives links on the page's own host.
 */
export function placePhotos<P extends ProfileProjection>(projection: P, place: { gatewayUrl: string; directoryId: string }): P {
  if (!Array.isArray(projection.media)) return projection;
  const link = (url: string) => {
    const id = STORED_PHOTO.exec(url)?.[1];
    return id ? `${place.gatewayUrl.replace(/\/+$/, '')}/api/v1/photos/${encodeURIComponent(place.directoryId)}/${id}` : url;
  };
  return {
    ...projection,
    media: projection.media.map(m => (m && typeof m === 'object' ? { ...m, ...(typeof m.url === 'string' ? { url: link(m.url) } : {}), ...(typeof m.dark_url === 'string' ? { dark_url: link(m.dark_url) } : {}) } : m)),
  };
}

export interface GatewayClient {
  /**
   * the verified profiles this site may show right now, asked on every call; empty when the gateway is unreachable,
   * answers an error or grants none. Their photos are this site's own links (placePhotos)
   */
  profiles(): Promise<DirectoryProfile[]>;
  /** may this site show her right now: true only on the gateway's yes, asked on every call */
  isStillGranted(profileId: string, now?: number): Promise<boolean>;
  /** where the gateway says a profile is shown; undefined when it does not answer */
  shownAt(profileId: string): Promise<ShownAtDirectory[] | undefined>;
  /** the approved clubs' verified projections for an audience (the directory audience needs this site's token) */
  clubs(audience?: ClubAudience): Promise<ClubProjection[]>;
  /** a club's public roster for a range (clamped as the gateway serves it); null when it cannot be read */
  clubRoster(clubId: string, range: RosterRange, now?: Date): Promise<ClubRoster | null>;
  /** the houses this site may roster at (docs/HOUSES.md in the gateway repository); null when it cannot be read */
  houses(): Promise<DirectoryHouses | null>;
  /** a worker's public shifts at every club; empty when not granted to this site */
  profileShifts(profileId: string, range: RosterRange, now?: Date): Promise<ProfileShifts>;
  /** drop a profile now (a purge webhook, a 403 seen elsewhere) */
  purge(profileId: string, now?: number): void;
  /** one list entry → a checked profile, or null when it must not be shown */
  checkEnvelope(profileId: string, envelope: ServedEnvelope | null | undefined): Promise<CheckedProfile | null>;
  /** a list answer → the profiles this site may show, with this site's photo links */
  profilesFromList(body: ListBody, now?: number): Promise<DirectoryProfile[]>;
}

export function createGatewayClient(options: GatewayClientOptions): GatewayClient {
  const origin = options.gatewayUrl.replace(/\/+$/, '');
  const timeoutMs = options.timeoutMs ?? 5000;
  const purgeWindowMs = options.purgeWindowMs ?? 300_000;
  const state = options.state ?? createClientState();
  const warn = options.warn ?? ((m: string) => console.warn(`[lubekit] ${m}`));
  const doFetch: typeof fetch = (input, init) => (options.fetch ?? globalThis.fetch)(input, init);

  const isPurged = (profileId: string, now: number): boolean => {
    const until = state.purged.get(profileId);
    if (until === undefined) return false;
    if (until > now) return true;
    state.purged.delete(profileId);
    return false;
  };

  const realm: Realm = options.realm ?? 'live';

  /**
   * one request; throws (so every caller shows nothing) when the answer is from the other realm. `live`: past every
   * cache, whatever the site configured for this kind
   */
  const request = async (kind: RequestKind, path: string, { withToken = true, live = false } = {}): Promise<Response> => {
    const extra: RequestInit & { next?: unknown } = { ...options.requestInit?.(kind) };
    if (live) {
      delete extra.next; // Next.js: `revalidate` and `tags` would put the answer into its data cache
      extra.cache = 'no-store';
    }
    const headers: Record<string, string> = {};
    new Headers(extra.headers).forEach((value, key) => (headers[key] = value));
    if (withToken && options.token) headers.authorization = `Bearer ${options.token}`;
    const response = await doFetch(`${origin}${path}`, { ...extra, headers, signal: AbortSignal.timeout(timeoutMs) });
    if (realmOf(response.headers) !== realm) {
      warn(`the gateway is of the ${realmOf(response.headers)} realm, this site of the ${realm}: its answer is not used`);
      throw new RealmMismatch();
    }
    return response;
  };

  /** who this site may show right now, each with her version and where else she is shown; null: no valid answer */
  const showingNow = async (): Promise<Map<string, { version: number; shownAt: ShownAtDirectory[] }> | null> => {
    try {
      const response = await request('profile', '/api/v1/directory/showing', { live: true });
      if (!response.ok) {
        warn(`the gateway answered ${response.status} to who may be shown: nobody is`);
        return null;
      }
      const body = (await response.json()) as { directory_id?: string; showing?: { profile_id?: string; version?: number; shown_at?: unknown }[] } | null;
      if (body?.directory_id !== options.directoryId || !Array.isArray(body.showing)) {
        warn('the gateway did not say who this site may show: nobody is');
        return null;
      }
      return new Map(body.showing.flatMap(s => (typeof s.profile_id === 'string' && typeof s.version === 'number' ? [[s.profile_id, { version: s.version, shownAt: shownAtOf(s.shown_at) }] as const] : [])));
    } catch (e) {
      if (!(e instanceof RealmMismatch)) warn('the gateway could not be reached: nobody is shown');
      return null;
    }
  };

  /** the list of profiles; null when it cannot be read */
  const readList = async (live: boolean): Promise<ListBody | null> => {
    try {
      const response = await request('profiles', '/api/v1/profiles?include=projection', { live });
      if (response.ok) return (await response.json()) as ListBody;
      warn(`the gateway answered ${response.status}`);
    } catch {
      warn('the list of profiles could not be read');
    }
    return null;
  };

  const range = (r: RosterRange) => `?from=${r.from.toISOString()}&to=${r.to.toISOString()}`;

  const client: GatewayClient = {
    async checkEnvelope(profileId, envelope) {
      const projection = envelope?.projection;
      if (!envelope || !projection || projection.profile_id !== profileId || projection.audience !== 'directory') return null;
      const meta = envelope.signature_meta;
      if (!meta) {
        if (!redactionMatches(envelope)) return null;
        const by = envelope.redaction?.signed_by;
        return { profileId, projection, signedAt: by?.signed_at ?? '', fingerprint: by?.fingerprint, signatureWithheld: true };
      }
      const canonical = canonicalize(projection);
      if (state.verified.get(meta.signature) !== canonical) {
        const result = await verifyDocument(meta, projection, PROJECTION_PURPOSE);
        if (!result.ok) {
          warn(`profile ${profileId} dropped: ${result.reason}`);
          return null;
        }
        state.verified.set(meta.signature, canonical);
      }
      return { profileId, projection, signedAt: meta.signedAt, fingerprint: meta.fingerprint };
    },

    async profilesFromList(body, now = Date.now()) {
      if (body.directory_id !== options.directoryId) {
        warn('the gateway answered for another directory; nothing is shown');
        return [];
      }
      const granted = new Set(body.all_granted ?? []);
      const checked: CheckedProfile[] = [];
      for (const entry of body.profiles ?? []) {
        const id = entry.profile_id;
        if (!id || !granted.has(id) || isPurged(id, now)) continue;
        const ok = await client.checkEnvelope(id, entry.projection);
        if (ok) checked.push(ok);
      }
      checked.sort((a, b) => a.profileId.localeCompare(b.profileId));
      const slugs = assignSlugs(checked);
      return checked.map((c, i) => ({
        profileId: c.profileId,
        slug: slugs[i] ?? c.profileId,
        directory: placePhotos(c.projection, { gatewayUrl: origin, directoryId: options.directoryId }),
        public: placePhotos(filterForAudience(c.projection, 'public', SCHEMA_VISIBILITY), { gatewayUrl: origin, directoryId: options.directoryId }),
        signedAt: c.signedAt,
        fingerprint: c.fingerprint,
        signatureWithheld: c.signatureWithheld,
      }));
    },

    async profiles() {
      const [showing, cached] = await Promise.all([showingNow(), readList(false)]);
      if (!showing?.size) return [];
      // only the version the gateway names now, never an older copy of her
      const current = (body: ListBody | null | undefined) =>
        new Map((body?.directory_id === options.directoryId ? body.profiles ?? [] : []).flatMap(p => (p.profile_id && p.version !== undefined && showing.get(p.profile_id)?.version === p.version ? [[p.profile_id, p] as const] : [])));
      let entries = current(cached);
      if (entries.size < showing.size) {
        // the cached list is out of date: read past it, once for each change
        const key = JSON.stringify([options.directoryId, ...[...showing].map(([id, s]) => `${id}:${s.version}`).sort()]);
        if (state.fresh?.key !== key) {
          const body = await readList(true);
          if (body) state.fresh = { key, body };
        }
        if (state.fresh?.key === key) entries = new Map([...entries, ...current(state.fresh.body)]);
      } else delete state.fresh; // no second copy is kept once the cache has caught up
      const profiles = await client.profilesFromList({ directory_id: options.directoryId, all_granted: [...showing.keys()], profiles: [...entries.values()] });
      return profiles.map(p => ({ ...p, shownAt: showing.get(p.profileId)?.shownAt }));
    },

    async isStillGranted(profileId, now = Date.now()) {
      if (isPurged(profileId, now)) return false;
      return (await showingNow())?.has(profileId) ?? false;
    },

    purge(profileId, now = Date.now()) {
      state.purged.set(profileId, now + purgeWindowMs);
    },

    async shownAt(profileId) {
      try {
        const response = await request('shown-at', `/api/v1/profiles/${encodeURIComponent(profileId)}/directories`);
        if (!response.ok) return undefined;
        const body = (await response.json()) as { profile_id?: string; directories?: unknown };
        if (body.profile_id !== profileId || !Array.isArray(body.directories)) return undefined;
        return shownAtOf(body.directories);
      } catch {
        return undefined;
      }
    },

    async clubs(audience = 'public') {
      try {
        const response = await request('clubs', '/api/v1/clubs', { withToken: audience === 'directory' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const body = (await response.json()) as { clubs?: { projection: ClubEnvelope }[] };
        return verifyClubs((body.clubs ?? []).map(c => c?.projection), audience, warn);
      } catch (e) {
        if (!(e instanceof RealmMismatch)) warn(`clubs could not be read from the gateway: ${(e as Error).message}`);
        return [];
      }
    },

    async clubRoster(clubId, r, now = new Date()) {
      const asked = clampRange(r, now);
      if (asked.to <= asked.from) return null; // already over: the gateway serves no past
      try {
        const response = await request('roster', `/api/v1/clubs/${encodeURIComponent(clubId)}/roster${range(asked)}`);
        return response.ok ? ((await response.json()) as ClubRoster) : null;
      } catch (e) {
        if (!(e instanceof RealmMismatch)) warn(`roster could not be read: ${(e as Error).message}`);
        return null;
      }
    },

    async houses() {
      try {
        const response = await request('houses', '/api/v1/directory/houses');
        return response.ok ? ((await response.json()) as DirectoryHouses) : null;
      } catch (e) {
        // a refused realm was already said by `request`; every other failure is said here, message or not
        if (!(e instanceof RealmMismatch)) warn(`houses could not be read: ${(e as Error | null | undefined)?.message || 'unknown error'}`);
        return null;
      }
    },

    async profileShifts(profileId, r, now = new Date()) {
      const asked = clampRange(r, now);
      if (asked.to <= asked.from) return { profile_id: profileId, shifts: [] }; // already over
      try {
        const response = await request('shifts', `/api/v1/profiles/${encodeURIComponent(profileId)}/shifts${range(asked)}`);
        if (response.ok) {
          const body = (await response.json()) as ProfileShifts | null;
          if (body?.profile_id === profileId && Array.isArray(body.shifts)) return body; // never another profile's
        }
      } catch {
        // unreachable: show nothing
      }
      return { profile_id: profileId, shifts: [] }; // not granted (403) or unreachable
    },
  };
  return client;
}

/** keeps the club projections whose signature verifies and whose audience is the one asked for */
export async function verifyClubs(list: ClubEnvelope[], audience: ClubAudience, warn: (m: string) => void = m => console.warn(`[lubekit] ${m}`)): Promise<ClubProjection[]> {
  const out: ClubProjection[] = [];
  for (const e of list) {
    const ok = await verifyDocument(e?.signature_meta, e?.projection, CLUB_PROJECTION_PURPOSE);
    if (ok.ok && e.projection?.audience === audience) out.push(e.projection);
    else warn(`club projection dropped: ${ok.ok ? 'wrong audience' : ok.reason}`);
  }
  return out;
}
