// The gateway this site shows a club from: f/ck.co's, unless GATEWAY_URL names another. Three calls are the
// template's own (pairing and its settings); everything else is @f-ck/sitekit, which checks every signature.
import 'server-only';
import { createGatewayClient, type GatewayClient } from '@f-ck/sitekit';

export const GATEWAY_URL = (process.env.GATEWAY_URL ?? 'https://directory.f-ck.app').replace(/\/+$/, '');

export interface Pairing { code: string; claim: string; expires_at: string }
export type Claim = { status: 'pending'; code: string; expires_at: string } | { status: 'linked'; directory_id: string; token: string };
export interface SiteSettings { club_id: string; club_status: 'pending' | 'approved' | 'suspended' | 'removed'; name: string; look: string; accent: string }

export class GatewayError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${GATEWAY_URL}${path}`, { ...init, cache: 'no-store', signal: AbortSignal.timeout(8000), headers: { 'content-type': 'application/json', ...init.headers } });
  const body = (await res.json().catch(() => ({}))) as { message?: string };
  if (!res.ok) throw new GatewayError(res.status, body.message ?? `The gateway answered ${res.status}`);
  return body as T;
}

/** a new code for the owner to type in the club console (Site) */
export const startPairing = (origin: string) => call<Pairing>('/api/v1/site/pair', { method: 'POST', body: JSON.stringify({ origin }) });
/** pending until an owner linked the code; then the token, once */
export const claimPairing = (claim: string) => call<Claim>('/api/v1/site/pair/claim', { method: 'POST', body: JSON.stringify({ claim }) });

/** the site's club, whether it is approved, its look: fresh within a minute of a change in the console */
export async function siteSettings(token: string): Promise<SiteSettings> {
  const res = await fetch(`${GATEWAY_URL}/api/v1/directory/site`, { headers: { authorization: `Bearer ${token}` }, next: { revalidate: 60, tags: ['site'] }, signal: AbortSignal.timeout(8000) });
  const body = (await res.json().catch(() => ({}))) as SiteSettings & { message?: string };
  if (!res.ok) throw new GatewayError(res.status, body.message ?? `The gateway answered ${res.status}`);
  return body;
}

export function client(directoryId: string, token: string): GatewayClient {
  return createGatewayClient({
    gatewayUrl: GATEWAY_URL, directoryId, token,
    // a list is cached at most five minutes, the purge window: a woman who stops sharing is gone within that time
    requestInit: kind => ({ next: { revalidate: kind === 'roster' ? 60 : 300, tags: [kind] } }),
  });
}
