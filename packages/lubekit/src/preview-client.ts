// Preview client: what a club site needs to read its PRIVATE preview of an import batch from the gateway
// (docs/PREVIEW.md). Self-contained on purpose — no imports from this site — so a club site can copy this one file.
// Server-side only: the preview token is a secret and must never reach a browser.
//
//   const cfg = { gatewayUrl: process.env.GATEWAY_URL!, token: process.env.PREVIEW_TOKEN! };
//   const list = await previewList<ProfileProjection, ServedEnvelope>(cfg);
//   list.drafts.map(d => toProfileView(d.projection, { locale, lexicon, mediaUrl: previewMediaPath }))
//
// A draft is UNSIGNED: `preview: true`, `kind: "draft"`, no `signature_meta`. Never store it, never show it outside
// the password-protected preview area, never mix it into public pages, caches or sitemaps. A `published` item is a
// worker's signed projection (they claimed the draft and grant this club's directory): verify it like any other.

/** the gateway's origin (GATEWAY_URL) and this batch's preview token (PREVIEW_TOKEN) */
export interface PreviewConfig {
  gatewayUrl: string;
  token: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

/** the club reviewer's own note on a draft, as last saved */
export interface PreviewFeedback {
  note: string | null;
  ok_to_hand_over: boolean;
  updated_at: string;
}

/** an unsigned draft, projected like a published profile with the schema's default visibility (audience `public`) */
export interface PreviewDraft<P> {
  preview: true;
  kind: 'draft';
  draft_id: string;
  batch_id: string;
  /** the batch deadline: after it the preview answers 410 and everything not claimed is deleted */
  expires_at: string;
  updated_at: string;
  /** structurally the site's ProfileProjection: hand it to toProfileView */
  projection: P;
  feedback: PreviewFeedback | null;
}

/** a claimed draft: the worker's own signed projection (envelope as GET /api/v1/profiles/{id} serves it) */
export interface PreviewPublished<E> {
  preview: true;
  kind: 'published';
  draft_id: string;
  batch_id: string;
  profile_id: string;
  envelope: E;
}

export interface PreviewListing<P, E> {
  preview: true;
  batch_id: string;
  directory_id: string | null;
  expires_at: string;
  served_at: string;
  drafts: PreviewDraft<P>[];
  published: PreviewPublished<E>[];
}

/** 401: unknown or revoked token · 410: the preview ended (deadline, closed or purged batch) · 404 · 429 */
export class PreviewError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

const PREFIX = '/api/v1/preview';

async function call(cfg: PreviewConfig, path: string, init: RequestInit = {}): Promise<Response> {
  const res = await (cfg.fetch ?? fetch)(`${cfg.gatewayUrl.replace(/\/+$/, '')}${PREFIX}${path}`, {
    ...init,
    cache: 'no-store',
    headers: { ...(init.headers as Record<string, string> | undefined), authorization: `Bearer ${cfg.token}` },
    signal: AbortSignal.timeout(cfg.timeoutMs ?? 10_000),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
    throw new PreviewError(res.status, body.error ?? 'error', body.message ?? `HTTP ${res.status}`);
  }
  return res;
}

/** a draft item, and only a draft item, as the gateway marks it (never trust a signature on it: it has none) */
export function isPreviewDraft<P>(x: unknown): x is PreviewDraft<P> {
  const o = x as Partial<PreviewDraft<P>> | null;
  return !!o && o.preview === true && o.kind === 'draft' && typeof o.draft_id === 'string' && !('signature_meta' in o);
}

export async function previewList<P, E>(cfg: PreviewConfig): Promise<PreviewListing<P, E>> {
  const body = (await (await call(cfg, '/profiles')).json()) as PreviewListing<P, E>;
  if (body.preview !== true || !Array.isArray(body.drafts)) throw new PreviewError(502, 'bad_answer', 'Not a preview answer');
  return { ...body, drafts: body.drafts.filter(d => isPreviewDraft<P>(d)), published: Array.isArray(body.published) ? body.published : [] };
}

export async function previewProfile<P, E>(cfg: PreviewConfig, draftId: string): Promise<PreviewDraft<P> | PreviewPublished<E>> {
  return (await call(cfg, `/profiles/${encodeURIComponent(draftId)}`)).json() as Promise<PreviewDraft<P> | PreviewPublished<E>>;
}

/** a draft photo, to pass on from the site's own password-protected route (never link the gateway URL itself) */
export async function previewMedia(cfg: PreviewConfig, mediaId: string): Promise<{ bytes: ArrayBuffer; contentType: string }> {
  const res = await call(cfg, `/media/${encodeURIComponent(mediaId)}`);
  return { bytes: await res.arrayBuffer(), contentType: res.headers.get('content-type') ?? 'image/webp' };
}

/** the reviewer's note (≤ 280 characters; the gateway strips contact details) and "OK to hand over" */
export async function sendPreviewFeedback(cfg: PreviewConfig, draftId: string, input: { note: string; ok_to_hand_over: boolean }): Promise<PreviewFeedback & { contacts_removed: number }> {
  const res = await call(cfg, `/profiles/${encodeURIComponent(draftId)}/feedback`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) });
  return res.json() as Promise<PreviewFeedback & { contacts_removed: number }>;
}

/** the id of a photo in a draft projection (its URL is the gateway's preview media route) */
export function previewMediaId(url: string): string | null {
  return /\/api\/v1\/preview\/media\/([0-9a-f-]{36})$/i.exec(url)?.[1] ?? null;
}

/** toProfileView's `mediaUrl` option: draft photos through the site's own route, e.g. /preview/media/<id> */
export const previewMediaPath = (url: string, base = '/preview/media/'): string => {
  const id = previewMediaId(url);
  return id ? `${base}${id}` : url;
};
