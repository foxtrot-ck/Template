// Verification of the worker's Ed25519 signature over RFC 8785 (JCS) canonical JSON, as the profile gateway defines
// it (ported from the gateway's core/signing.ts; verification only, WebCrypto instead of a library).
//
// The signed bytes are always
//
//     JCS({ "purpose": <purpose>, "public_key": <b64url raw 32-byte key>, "signed_at": <ISO 8601>, "document": <doc> })
//
// `purpose` separates domains, so a signed login challenge or master record can never be replayed as a projection.
import { b64url, fromB64url, sha256, utf8 } from './encoding.ts';
import { canonicalize } from './jcs.ts';

/** the purpose of the document a directory receives */
export const PROJECTION_PURPOSE = 'wsp/public-projection/v1';

export interface SignatureMeta {
  algorithm: string;
  canonicalization: string;
  purpose: string;
  /** base64url of the raw 32-byte Ed25519 public key */
  publicKey: string;
  /** "SHA256:" + base64url(sha256(raw public key)) */
  fingerprint: string;
  signedAt: string;
  /** base64url of the 64-byte signature */
  signature: string;
}

export type VerifyResult = { ok: true } | { ok: false; reason: string };

export async function fingerprintOf(publicKey: Uint8Array<ArrayBuffer>): Promise<string> {
  return `SHA256:${b64url(await sha256(publicKey))}`;
}

export function signingInput(purpose: string, publicKey: string, signedAt: string, document: unknown): Uint8Array<ArrayBuffer> {
  return utf8(canonicalize({ purpose, public_key: publicKey, signed_at: signedAt, document }));
}

/** checks a signature_meta against a document; `purpose` pins the domain the signature must have been made for */
export async function verifyDocument(meta: SignatureMeta | null | undefined, document: unknown, purpose: string): Promise<VerifyResult> {
  if (!meta || typeof meta !== 'object') return { ok: false, reason: 'missing signature_meta' };
  if (meta.algorithm !== 'Ed25519') return { ok: false, reason: 'unsupported algorithm' };
  if (meta.canonicalization !== 'RFC-8785-JCS') return { ok: false, reason: 'unsupported canonicalization' };
  if (meta.purpose !== purpose) return { ok: false, reason: 'wrong purpose' };
  if (typeof meta.signedAt !== 'string' || Number.isNaN(Date.parse(meta.signedAt))) return { ok: false, reason: 'bad signedAt' };
  let pub: Uint8Array<ArrayBuffer>;
  let sig: Uint8Array<ArrayBuffer>;
  try {
    pub = fromB64url(meta.publicKey);
    sig = fromB64url(meta.signature);
  } catch {
    return { ok: false, reason: 'bad base64url' };
  }
  if (pub.length !== 32 || sig.length !== 64) return { ok: false, reason: 'bad key or signature length' };
  let message: Uint8Array<ArrayBuffer>;
  try {
    message = signingInput(meta.purpose, meta.publicKey, meta.signedAt, document);
  } catch {
    return { ok: false, reason: 'document is not canonicalizable' };
  }
  let valid = false;
  try {
    const key = await crypto.subtle.importKey('raw', pub, { name: 'Ed25519' }, false, ['verify']);
    valid = await crypto.subtle.verify({ name: 'Ed25519' }, key, sig, message);
  } catch {
    valid = false;
  }
  if (!valid) return { ok: false, reason: 'signature does not verify' };
  if (meta.fingerprint !== (await fingerprintOf(pub))) return { ok: false, reason: 'fingerprint does not match the key' };
  return { ok: true };
}
