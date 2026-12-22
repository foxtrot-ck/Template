// What this site keeps between visits: its link to the gateway. Before it is linked, the code it shows and the claim
// secret it claims its token with; after, its directory id and token. On Vercel the template asks for a private Blob
// store when it is deployed (the Deploy button), so nothing has to be typed into settings; on a laptop it is a file.
// GATEWAY_DIRECTORY_ID with GATEWAY_TOKEN, when set, win over both (a site the operator registered by hand).
import 'server-only';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { BlobPreconditionFailedError, get, put } from '@vercel/blob';

export type SiteState =
  | { kind: 'pending'; code: string; claim: string; expires_at: string; origin: string }
  | { kind: 'linked'; directory_id: string; token: string; linked_at: string };

export interface Stored { state: SiteState | null; version: string | null }

const PATHNAME = 'club-site/state.json';
const FILE = path.join(process.cwd(), '.club-site', 'state.json');

export const blobConfigured = () => !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
/** on Vercel without a Blob store the site cannot remember its link: it says so instead of asking for a new code on every visit */
export const storageMissing = () => !!process.env.VERCEL && !blobConfigured();

export function fromEnv(): SiteState | null {
  const directory_id = process.env.GATEWAY_DIRECTORY_ID;
  const token = process.env.GATEWAY_TOKEN;
  return directory_id && token ? { kind: 'linked', directory_id, token, linked_at: '' } : null;
}

export async function readState(): Promise<Stored> {
  const env = fromEnv();
  if (env) return { state: env, version: 'env' };
  if (!blobConfigured()) {
    try {
      return { state: JSON.parse(await readFile(FILE, 'utf8')) as SiteState, version: 'file' };
    } catch {
      return { state: null, version: null };
    }
  }
  const got = await get(PATHNAME, { access: 'private', useCache: false });
  if (!got || got.statusCode !== 200) return { state: null, version: null };
  return { state: JSON.parse(await new Response(got.stream).text()) as SiteState, version: got.blob.etag };
}

/**
 * Writes the state only if it is still the version read (null: only if there is none yet), so two first visits at
 * the same moment cannot leave the site claiming one code while the owner typed the other. false: someone else wrote
 * first; read again.
 */
export async function writeState(state: SiteState, version: string | null): Promise<boolean> {
  if (!blobConfigured()) {
    await mkdir(path.dirname(FILE), { recursive: true });
    await writeFile(FILE, JSON.stringify(state, null, 2));
    return true;
  }
  try {
    await put(PATHNAME, JSON.stringify(state), {
      access: 'private', contentType: 'application/json', addRandomSuffix: false, cacheControlMaxAge: 60,
      ...(version ? { ifMatch: version } : { allowOverwrite: false }),
    });
    return true;
  } catch (e) {
    if (e instanceof BlobPreconditionFailedError || (e instanceof Error && /already exists/i.test(e.message))) return false;
    throw e;
  }
}
