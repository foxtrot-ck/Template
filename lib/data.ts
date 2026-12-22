// The club and its women, for a linked and approved site. Only what the gateway serves to this site, checked by
// @f-ck/sitekit; the public projection, because visitors are not signed in.
import 'server-only';
import { toClubView, type ClubView } from '@f-ck/sitekit/club-view';
import { toProfileView, type ProfileView } from '@f-ck/sitekit/profile-view';
import { client } from './gateway';
import type { Locale } from './i18n';

export interface Woman { slug: string; profileId: string; view: ProfileView; tonight: boolean }
export interface ClubPage { club: ClubView | null; women: Woman[] }

const H = 3_600_000;

export async function clubPage(directoryId: string, token: string, clubId: string, locale: Locale): Promise<ClubPage> {
  const gw = client(directoryId, token);
  const now = new Date();
  const [clubs, profiles, roster] = await Promise.all([gw.clubs('directory'), gw.profiles(), gw.clubRoster(clubId, { from: now, to: new Date(now.getTime() + 12 * H) })]);
  const projection = clubs.find(c => c.club_id === clubId);
  const club = projection ? toClubView(projection, { locale, now }) : null;
  const inNow = new Set(roster?.in_now ?? []);
  const women = profiles.map(p => ({ slug: p.slug, profileId: p.profileId, view: toProfileView(p.public, { locale }), tonight: inNow.has(p.profileId) }));
  // who is here now first, then by name
  women.sort((a, b) => Number(b.tonight) - Number(a.tonight) || (a.view.identity?.name ?? '').localeCompare(b.view.identity?.name ?? ''));
  return { club, women };
}
