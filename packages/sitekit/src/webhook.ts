// The gateway's webhook signature: `X-WSP-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>`.
import { hmacSha256Hex, safeEqual } from './encoding.ts';

const TOLERANCE_SECONDS = 300;

export async function verifyWebhookSignature(secret: string, body: string, header: string | null, now: number = Date.now()): Promise<boolean> {
  if (!header) return false;
  const parts = new Map(header.split(',').map(p => {
    const [k, ...rest] = p.trim().split('=');
    return [k ?? '', rest.join('=')] as const;
  }));
  const t = Number(parts.get('t'));
  const v1 = parts.get('v1');
  if (!Number.isFinite(t) || !v1 || Math.abs(now / 1000 - t) > TOLERANCE_SECONDS) return false;
  return safeEqual(await hmacSha256Hex(secret, `${t}.${body}`), v1);
}

/** what the gateway sends: grant.created | grant.revoked | profile.updated | profile.unpublished | key.rotated | test */
export interface WebhookEvent {
  event: string;
  directory_id: string;
  profile_id?: string;
  [key: string]: unknown;
}

export type WebhookResult = { ok: true; event: WebhookEvent } | { ok: false; status: 400 | 401 | 503; error: string };

/**
 * Reads one webhook request: the signature (`X-WSP-Signature`), the JSON and the directory id. On `ok`, purge every
 * copy you keep of what the gateway sent you (the simplest correct answer: everything), then answer 200.
 */
export async function readWebhook(request: Request, options: { secret: string | null | undefined; directoryId: string; now?: number }): Promise<WebhookResult> {
  if (!options.secret) return { ok: false, status: 503, error: 'not_configured' };
  const body = await request.text();
  if (!(await verifyWebhookSignature(options.secret, body, request.headers.get('x-wsp-signature'), options.now))) {
    return { ok: false, status: 401, error: 'bad_signature' };
  }
  let event: Partial<WebhookEvent>;
  try {
    event = JSON.parse(body) as Partial<WebhookEvent>;
  } catch {
    return { ok: false, status: 400, error: 'bad_json' };
  }
  if (event.directory_id !== options.directoryId || typeof event.event !== 'string') return { ok: false, status: 400, error: 'wrong_directory' };
  return { ok: true, event: event as WebhookEvent };
}
