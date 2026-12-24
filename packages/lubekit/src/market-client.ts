// The board's reader: b-ckstage's own site asks the gateway's public API for what anyone may see. No token, nothing
// about a worker's availability (the API never serves one), nothing cached: a listing that was paused, removed or has
// ended is gone on the next page view.
import type { ListingFilters, ListingPage, Poster, PublicListing } from './market';

export interface MarketClientOptions {
  /** the gateway's origin */
  gatewayUrl: string;
  fetch?: typeof fetch;
  /** give up after this many milliseconds (default 8000) */
  timeoutMs?: number;
}

export class MarketUnavailable extends Error {}

const ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function filterQuery(f: ListingFilters): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v !== undefined && v !== '') q.set(k, String(v));
  return q.toString();
}

export function createMarketClient(o: MarketClientOptions) {
  const base = o.gatewayUrl.replace(/\/+$/, '');
  /** null for 404; MarketUnavailable when the gateway does not answer as it should */
  const get = async <T>(path: string): Promise<T | null> => {
    let r: Response;
    try {
      r = await (o.fetch ?? fetch)(`${base}/api/v1/market${path}`, { cache: 'no-store', signal: AbortSignal.timeout(o.timeoutMs ?? 8000) });
    } catch (e) {
      throw new MarketUnavailable('the gateway did not answer', { cause: e });
    }
    if (r.status === 404) return null;
    if (!r.ok) throw new MarketUnavailable(`the gateway answered ${r.status}`);
    return await r.json() as T;
  };
  return {
    /** the public listings matching the filters, newest first, one page */
    async listings(f: ListingFilters = {}): Promise<ListingPage> {
      const q = filterQuery(f);
      const page = await get<ListingPage>(`/listings${q ? `?${q}` : ''}`);
      // the whole API is 404 while the board is switched off on the gateway
      if (!page) throw new MarketUnavailable('the board is switched off on the gateway');
      return page;
    },
    /** one public listing, or null (not public, ended, unknown) */
    async listing(id: string): Promise<PublicListing | null> {
      return ID.test(id) ? (await get<{ listing: PublicListing }>(`/listings/${id}`))?.listing ?? null : null;
    },
    /** a venue or provider with its badges and public listings, or null */
    async poster(id: string): Promise<Poster | null> {
      return ID.test(id) ? (await get<{ poster: Poster }>(`/providers/${id}`))?.poster ?? null : null;
    },
    /** where a visitor's browser sends a report about a listing (straight to the gateway, which counts reports per visitor) */
    reportUrl: (id: string) => `${base}/api/v1/market/listings/${encodeURIComponent(id)}/report`,
  };
}
