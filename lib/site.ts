// What a visit shows, from the stored state (./state.ts): the connect screen with its code, "coming soon" until the
// club is approved, or the club. A first visit asks the gateway for a code; a pending visit asks whether an owner
// linked it, and takes its token when they did.
import 'server-only';
import { headers } from 'next/headers';
import { cache } from 'react';
import { claimPairing, GatewayError, siteSettings, startPairing, type SiteSettings } from './gateway';
import { readState, storageMissing, writeState, type SiteState } from './state';

export type Site =
  | { kind: 'storage' }
  | { kind: 'connect'; code: string; expires_at: string; origin: string }
  | { kind: 'unreachable'; message: string }
  | { kind: 'soon'; settings: SiteSettings }
  | { kind: 'live'; settings: SiteSettings; directoryId: string; token: string };

/** this site's address: the production domain on Vercel, else the address it was opened at */
export async function siteOrigin(): Promise<string> {
  if (process.env.VERCEL_ENV === 'production' && process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000';
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : 'https');
  return `${proto}://${host}`;
}

const MARGIN_MS = 30_000;
/** how long a visit that just took the token gets to store it */
const SAVE_MS = 500;
const SAVE_TRIES = 5;

type Linked = Extract<SiteState, { kind: 'linked' }>;
const wait = (ms: number) => new Promise(done => setTimeout(done, ms));

/**
 * The token is handed out once, so it is written over a new code another visit stored meanwhile, and again after a
 * failed write. If it cannot be stored at all, the next visit starts again with a new code.
 */
async function saveLinked(linked: Linked, version: string | null): Promise<Linked> {
  let failed: unknown;
  for (let i = 0; i < SAVE_TRIES; i++) {
    if (i) await wait(100 * i);
    try {
      if (await writeState(linked, version)) return linked;
    } catch (e) {
      failed = e;
    }
    try {
      const now = await readState();
      if (now.state?.kind === 'linked') return now.state;
      version = now.version;
    } catch (e) {
      failed = e;
    }
  }
  throw new Error('This site could not store its link. Reload it for a new code.', { cause: failed });
}

async function newCode(version: string | null): Promise<Site> {
  const origin = await siteOrigin();
  const p = await startPairing(origin);
  const state: SiteState = { kind: 'pending', ...p, origin };
  if (await writeState(state, version)) return { kind: 'connect', code: p.code, expires_at: p.expires_at, origin };
  return loadSite(false); // another visit wrote first: show its code
}

export async function loadSite(start = true): Promise<Site> {
  if (storageMissing()) return { kind: 'storage' };
  try {
    const { state, version } = await readState();
    if (!state) return start ? await newCode(version) : { kind: 'unreachable', message: 'No code yet' };
    if (state.kind === 'pending') {
      if (new Date(state.expires_at).getTime() - MARGIN_MS < Date.now()) return await newCode(version);
      const claimed = await claimPairing(state.claim).catch(e => {
        if (e instanceof GatewayError && (e.status === 404 || e.status === 410)) return null;
        throw e;
      });
      if (!claimed) {
        // another visit may have taken the token a moment ago and be storing it: look again before asking for a new code
        await wait(SAVE_MS);
        const now = await readState();
        if (now.state?.kind === 'linked') return await withSettings(now.state);
        if (now.version !== version && now.state) return { kind: 'connect', code: now.state.code, expires_at: now.state.expires_at, origin: now.state.origin };
        return await newCode(now.version);
      }
      if (claimed.status === 'pending') return { kind: 'connect', code: state.code, expires_at: state.expires_at, origin: state.origin };
      const linked: Linked = { kind: 'linked', directory_id: claimed.directory_id, token: claimed.token, linked_at: new Date().toISOString() };
      return await withSettings(await saveLinked(linked, version));
    }
    return await withSettings(state);
  } catch (e) {
    return { kind: 'unreachable', message: e instanceof Error ? e.message : String(e) };
  }
}

async function withSettings(state: Linked): Promise<Site> {
  const settings = await siteSettings(state.token);
  if (settings.club_status !== 'approved') return { kind: 'soon', settings };
  return { kind: 'live', settings, directoryId: state.directory_id, token: state.token };
}

/** once per request: the layout (look, accent) and the page read the same answer */
export const currentSite = cache(() => loadSite());
