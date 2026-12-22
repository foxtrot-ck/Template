// Page addresses for profiles: the worker's own slug when the projection has one, else one made from the working
// name; a short piece of the profile id is appended when two profiles would share an address.
import type { ProfileProjection } from './profile-view.ts';

const slugify = (text: string): string =>
  text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

export function baseSlug(projection: ProfileProjection): string {
  const pub = projection.identity?.public;
  const own = typeof pub?.slug === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(pub.slug) ? pub.slug : '';
  return own || slugify(pub?.working_name ?? '') || 'profile';
}

/** unique slugs for a list of profiles, in order (stable for the same input) */
export function assignSlugs(profiles: { profileId: string; projection: ProfileProjection }[]): string[] {
  const seen = new Set<string>();
  return profiles.map(({ profileId, projection }) => {
    const base = baseSlug(projection);
    let slug = base;
    if (seen.has(slug)) slug = `${base}-${profileId.replace(/[^a-z0-9]/gi, '').slice(0, 6).toLowerCase()}`;
    let n = 2;
    while (seen.has(slug)) slug = `${base}-${n++}`;
    seen.add(slug);
    return slug;
  });
}
