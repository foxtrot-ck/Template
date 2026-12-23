// Guest chat, the site's server side: visitors write to the club, or from a woman's own page to her, from the chat
// bubble (./guest-bubble.ts) without an account. The browser talks to one route of the site itself; this handler passes it on with the site's token, which
// never reaches the browser (gateway README "Guest chat").
//
//   // app/api/guest-chat/route.ts (Next.js; any runtime with Request and Response works the same way)
//   const chat = createGuestChat({ gatewayUrl, directoryId, token, realm });
//   export const GET = chat;
//   export const POST = chat;
//   export const DELETE = chat;
//
// The visitor's IP address stays on the site: the gateway gets a code made from it that changes every day and cannot
// be turned back without the site's token. It limits how many conversations one connection starts, and lets a block
// hold for the day.
import { REALM_HEADER, realmOf, type Realm } from './client.ts';
import { hmacSha256Hex } from './encoding.ts';

export interface GuestChatOptions {
  gatewayUrl: string;
  directoryId: string;
  /** this site's bearer token (server only) */
  token: string;
  /** this site's realm (default live): answers from a gateway of the other realm are not used */
  realm?: Realm;
  /**
   * The visitor's IP address. Default: the last address of `x-forwarded-for`, the one the nearest proxy wrote (a visitor
   * can send that header too, and what they made up comes before it). Vercel sends only the real one. Behind two proxies
   * of your own, read it from the header the outer one sets. Without an address a message is refused ("unavailable").
   */
  visitorIp?: (request: Request) => string | null;
  /** default: the global fetch, looked up at call time */
  fetch?: typeof fetch;
  /** default 8000 */
  timeoutMs?: number;
}

/** the header the visitor's token travels in, from the browser to the site and from the site to the gateway */
export const GUEST_TOKEN_HEADER = 'X-Guest-Token';
/** what a visitor without a conversation reads is the same for everyone, and is kept this long */
const OPEN_FOR_MS = 30_000;
const MAX_BODY = 20_000;
/** answers kept at once: the site's own, and one for each woman's page read lately */
const MAX_KEPT = 200;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store' },
});
const fail = (status: number, error: string) => answer({ error }, status);
const lastForwarded = (request: Request) => request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() || null;

/** the body as text, or null when it is longer than MAX_BODY bytes: it stops reading there */
async function readBody(request: Request): Promise<string | null> {
  if (Number(request.headers.get('content-length')) > MAX_BODY) return null;
  const reader = request.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > MAX_BODY) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

/** only this site's own pages may write: a browser says where a request comes from, and other sites cannot change that */
function fromElsewhere(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site) return site !== 'same-origin';
  const origin = request.headers.get('origin');
  return !!origin && URL.parse(origin)?.host !== (request.headers.get('host') ?? new URL(request.url).host);
}

export function createGuestChat(options: GuestChatOptions): (request: Request) => Promise<Response> {
  const url = `${options.gatewayUrl.replace(/\/+$/, '')}/api/v1/directory/guest-chat`;
  const realm: Realm = options.realm ?? 'live';
  /** by profile id; '' is everywhere but on her page */
  const open = new Map<string, { body: unknown; until: number }>();

  const pass = async (method: string, guest: string | null, json?: unknown, query = ''): Promise<Response> => {
    const headers: Record<string, string> = { Authorization: `Bearer ${options.token}` };
    if (guest) headers[GUEST_TOKEN_HEADER] = guest;
    if (json !== undefined) headers['Content-Type'] = 'application/json';
    const r = await (options.fetch ?? globalThis.fetch)(url + query, {
      method, headers, cache: 'no-store', body: json === undefined ? undefined : JSON.stringify(json), signal: AbortSignal.timeout(options.timeoutMs ?? 8000),
    });
    if (realmOf(r.headers) !== realm) throw new Error(`${REALM_HEADER} is not ${realm}`);
    const body: unknown = await r.json();
    // a refused site token is the site's problem, not something to tell a visitor
    if (r.status === 401 || r.status >= 500) throw new Error(`the gateway answered ${r.status}`);
    return answer(body, r.status);
  };

  const visitorCode = async (request: Request) => {
    const ip = (options.visitorIp ?? lastForwarded)(request);
    // without an address neither the limit nor a block could hold, so nothing is sent
    if (!ip) throw new Error('no visitor address: set visitorIp');
    return hmacSha256Hex(options.token, `guest-chat:${new Date().toISOString().slice(0, 10)}:${ip}`);
  };

  return async request => {
    const guest = request.headers.get(GUEST_TOKEN_HEADER);
    try {
      if (request.method === 'GET') {
        const asked = new URL(request.url).searchParams.get('profile') ?? '';
        const profile = UUID.test(asked) ? asked.toLowerCase() : '';
        const kept = guest ? undefined : open.get(profile);
        if (kept && kept.until > Date.now()) return answer(kept.body);
        const r = await pass('GET', guest, undefined, profile && `?profile=${profile}`);
        if (!guest && r.ok) {
          open.delete(profile);
          if (open.size >= MAX_KEPT) open.delete(open.keys().next().value!);
          open.set(profile, { body: await r.clone().json(), until: Date.now() + OPEN_FOR_MS });
        }
        return r;
      }
      if (fromElsewhere(request)) return fail(403, 'forbidden');
      if (request.method === 'DELETE') return await pass('DELETE', guest);
      if (request.method !== 'POST') return fail(405, 'method_not_allowed');
      const text = await readBody(request);
      if (text === null) return fail(413, 'message_too_long');
      let input: Record<string, unknown>;
      try {
        input = Object(JSON.parse(text)) as Record<string, unknown>;
      } catch {
        return fail(400, 'bad_json');
      }
      const { action, body, club_id, profile_id, reason, details } = input;
      return await pass('POST', guest, action === 'report' ? { action, reason, details } : action === 'save' ? { action } : { body, club_id, profile_id, visitor: await visitorCode(request) });
    } catch {
      return fail(502, 'unavailable');
    }
  };
}
