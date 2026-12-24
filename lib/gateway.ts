// The gateway this site shows a club from: f/ck.co's, unless GATEWAY_URL names another. Three calls are the
// template's own (pairing and its settings); everything else is @f-ck/lubekit, which checks every signature.
import 'server-only';
import { createClientState, createGatewayClient, REALM_HEADER, realmOf, type GatewayClient, type Realm } from '@f-ck/lubekit';

/** FCKCO_REALM: `live` (the default) or `sandbox`; a typo stops the site instead of quietly making a demo a real one */
function siteRealm(): Realm {
  const value = (process.env.FCKCO_REALM ?? '').trim() || 'live';
  if (value !== 'live' && value !== 'sandbox') throw new Error(`FCKCO_REALM="${value}" is neither "live" nor "sandbox"`);
  return value;
}
const REALM = siteRealm();

/**
 * A demo with invented data (FCKCO_REALM=sandbox): the site then takes only a sandbox gateway's answers, and
 * otherwise only a live one's. The pages say it is a demo and stay out of search engines.
 */
export const DEMO = REALM === 'sandbox';

export const GATEWAY_URL = (process.env.GATEWAY_URL || (DEMO ? 'https://sandbox.directory.f-ck.app' : 'https://directory.f-ck.app')).replace(/\/+$/, '');

export interface Pairing { code: string; claim: string; expires_at: string }
export type Claim = { status: 'pending'; code: string; expires_at: string } | { status: 'linked'; directory_id: string; token: string };
export interface SiteSettings { club_id: string; club_status: 'pending' | 'approved' | 'suspended' | 'removed'; name: string; look: string; accent: string }

export class GatewayError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** the gateway's answer, unless it failed or is from the other realm */
async function answer<T>(res: Response): Promise<T> {
  const body = (await res.json().catch(() => ({}))) as { message?: string };
  // a failure without the header (a proxy's 502, say) tells nothing about the realm: it stays a plain failure
  const realm = res.ok || res.headers.has(REALM_HEADER) ? realmOf(res.headers) : REALM;
  if (realm !== REALM) throw new Error(`The gateway is of the ${realm} realm, this site of the ${REALM}: check GATEWAY_URL and FCKCO_REALM`);
  if (!res.ok) throw new GatewayError(res.status, body.message ?? `The gateway answered ${res.status}`);
  return body as T;
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  return answer<T>(await fetch(`${GATEWAY_URL}${path}`, { ...init, cache: 'no-store', signal: AbortSignal.timeout(8000), headers: { 'content-type': 'application/json', ...init.headers } }));
}

/** a new code for the owner to type in the club console (Site) */
export const startPairing = (origin: string) => call<Pairing>('/api/v1/site/pair', { method: 'POST', body: JSON.stringify({ origin }) });
/** pending until an owner linked the code; then the token, once */
export const claimPairing = (claim: string) => call<Claim>('/api/v1/site/pair/claim', { method: 'POST', body: JSON.stringify({ claim }) });

/** the site's club, whether it is approved, its look: fresh within a minute of a change in the console */
export async function siteSettings(token: string): Promise<SiteSettings> {
  return answer<SiteSettings>(await fetch(`${GATEWAY_URL}/api/v1/directory/site`, { headers: { authorization: `Bearer ${token}` }, next: { revalidate: 60, tags: ['site'] }, signal: AbortSignal.timeout(8000) }));
}

// one site, one state: the kit's checks are not repeated on every view
const state = createClientState();

export function client(directoryId: string, token: string): GatewayClient {
  return createGatewayClient({
    gatewayUrl: GATEWAY_URL, directoryId, token, realm: REALM, state,
    // only what a list says is cached. Who may be shown is asked on every view (lubekit), so a woman who stops sharing
    // is gone at the next one
    requestInit: kind => ({ next: { revalidate: kind === 'roster' ? 60 : 300, tags: [kind] } }),
  });
}
