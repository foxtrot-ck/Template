// Audience filter: which parts of a worker's document an audience may see. A port of the gateway's reference
// projection walk (core/projection.ts referenceProject): every value's path (array indices → `*`) and each of its
// ancestors is looked up in a visibility map, else in the schema defaults; the most restrictive level wins; objects
// the filter empties are dropped.
//
// Two callers:
//   - the directory, for anonymous visitors: a projection it received for the `directory` audience carries no
//     visibility map, so the schema defaults alone decide what the `public` audience gets (conservative: a value
//     whose default is directory_only or private is withheld even if the worker chose to publish it)
//   - scripts/generate-placeholders.mjs, which derives both audiences of a placeholder record from its map
//
// No imports, erasable syntax only: Node runs this file directly for the placeholder script.

export type VisibilityLevel = 'public' | 'directory_only' | 'private';
export type Audience = 'public' | 'directory';
export type VisibilityMap = Readonly<Record<string, VisibilityLevel | undefined>>;

const RANK: Record<VisibilityLevel, number> = { public: 0, directory_only: 1, private: 2 };
const ALLOWED: Record<Audience, number> = { public: 0, directory: 1 };
/** never part of any projection */
const ALWAYS_PRIVATE: ReadonlySet<string> = new Set(['account', 'compliance', 'visibility', 'previous_revision_hash']);

type Segment = string | number;
type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

function pointers(segments: readonly Segment[]): string[] {
  const out: string[] = [];
  let pointer = '';
  for (const segment of segments) {
    pointer += '/' + (typeof segment === 'number' ? '*' : segment);
    out.push(pointer);
  }
  return out;
}

function levelOf(segments: readonly Segment[], defaults: VisibilityMap, map: VisibilityMap): number {
  if (ALWAYS_PRIVATE.has(String(segments[0]))) return RANK.private;
  let worst = 0;
  for (const pointer of pointers(segments)) {
    const level = map[pointer] ?? defaults[pointer];
    if (level !== undefined) worst = Math.max(worst, RANK[level]);
  }
  return worst;
}

export interface AudienceFilterOptions {
  /** the schema's default level per visibility pointer */
  defaults: VisibilityMap;
  /** the worker's own visibility map (a master record has one; a projection never does) */
  map?: VisibilityMap;
  /** copy fields that follow another field's visibility (the schema's `x-visibility-source`), by copy key */
  copySources?: Readonly<Record<string, string>>;
}

/** the document as `audience` may see it; the input is not changed */
export function filterForAudience<T extends object>(document: T, audience: Audience, options: AudienceFilterOptions): T {
  const { defaults, map = {}, copySources = {} } = options;
  const limit = ALLOWED[audience];
  const visible = (segments: readonly Segment[]) => levelOf(segments, defaults, map) <= limit;

  const walk = (value: Json, segments: readonly Segment[]): Json => {
    if (Array.isArray(value)) {
      const items = segments.length === 1 && segments[0] === 'media'
        ? value.filter(item => RANK[mediaLevel(item)] <= limit)
        : value;
      return items.map((item, index) => walk(item, [...segments, index]));
    }
    if (value && typeof value === 'object') {
      const out: { [key: string]: Json } = {};
      for (const [key, child] of Object.entries(value)) {
        // a media item's own `visibility` is a setting, not content
        if (segments.length === 2 && segments[0] === 'media' && key === 'visibility') continue;
        const path = [...segments, key];
        const source = segments.length === 2 && segments[0] === 'copy' ? copySources[key] : undefined;
        if (!visible(source ? source.split('/').slice(1) : path)) continue;
        const walked = walk(child, path);
        const emptied = isRecord(walked) && Object.keys(walked).length === 0 && isRecord(child) && Object.keys(child).length > 0;
        if (!emptied) out[key] = walked;
      }
      return out;
    }
    return value;
  };
  return walk(document as unknown as Json, []) as unknown as T;
}

function isRecord(value: Json): value is { [key: string]: Json } {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function mediaLevel(item: Json): VisibilityLevel {
  const level = isRecord(item) ? item.visibility : undefined;
  return level === 'directory_only' || level === 'private' ? level : 'public';
}
