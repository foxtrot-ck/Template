// A sandbox site's own private files at the gateway (server only): the texts, pictures and looks of a demonstration
// site, which has no signed club record. Only this site's token reads or writes them. A live gateway keeps none: a live
// club's words come from the record it signed (`clubs()` in ./client.ts).
//
//   const files = createSiteFiles({ gatewayUrl, directoryId, token, realm });
//   const kept = await files.list();                // null: no valid answer, so keep showing what you have
//   await files.put('club.json', bytes);
import { REALM_HEADER, realmOf, type Realm } from './client.ts';

export interface SiteFilesOptions {
  gatewayUrl: string;
  directoryId: string;
  /** this site's bearer token (server only) */
  token: string;
  /** this site's realm (default live, where nothing is kept) */
  realm?: Realm;
  /** more for the fetch of a read, e.g. Next.js `{ next: { revalidate, tags } }`; writes are never cached */
  requestInit?: (kind: 'list' | 'file') => RequestInit & { next?: unknown };
  warn?: (message: string) => void;
  /** default: the global fetch, looked up at call time */
  fetch?: typeof fetch;
  /** default 8000 */
  timeoutMs?: number;
}

export interface SiteFile {
  name: string;
  contentType: string;
  sha256: string;
  size: number;
  updatedAt: string;
  /** a .json file's content */
  json?: unknown;
}

export interface SiteFiles {
  /** what is kept, by name; null without a valid answer */
  list(): Promise<SiteFile[] | null>;
  /** one file; null when it is not there or cannot be read */
  read(name: string): Promise<{ bytes: Uint8Array; contentType: string } | null>;
  /** keeps a file, in place of the one of that name; throws when it was not kept */
  put(name: string, bytes: Uint8Array): Promise<void>;
  /** removes a file, also one that is already gone (the gateway says yes to that too; a 404 means it keeps no files); throws without a yes */
  remove(name: string): Promise<void>;
}

interface Listed { name: string; content_type: string; sha256: string; size: number; updated_at: string; json?: unknown }

export function createSiteFiles(options: SiteFilesOptions): SiteFiles {
  const url = `${options.gatewayUrl.replace(/\/+$/, '')}/api/v1/directory/files`;
  const warn = options.warn ?? ((m: string) => console.warn(`[lubekit] ${m}`));
  const at = (name: string) => {
    const parts = name.split('/');
    // fetch resolves "." and ".." before it asks, so such a name would reach another file
    if (parts.some(p => p === '' || p === '.' || p === '..')) throw new Error(`"${name}" is not a file name`);
    return `${url}/${parts.map(encodeURIComponent).join('/')}`;
  };

  /** lets go of an answer nobody reads, so its connection is free again */
  const unread = async (response: Response): Promise<void> => { await response.body?.cancel().catch(() => {}); };
  const request = async (address: string, init: RequestInit): Promise<Response> => {
    if (options.realm !== 'sandbox') throw new Error('only a site of the sandbox realm keeps files at the gateway');
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${options.token}`);
    const response = await (options.fetch ?? globalThis.fetch)(address, { ...init, headers, signal: AbortSignal.timeout(options.timeoutMs ?? 8000) });
    if (realmOf(response.headers) !== 'sandbox') {
      await unread(response);
      throw new Error(`${REALM_HEADER} is not sandbox: the gateway is of the other realm`);
    }
    return response;
  };
  const read = async (kind: 'list' | 'file', name?: string): Promise<Response | null> => {
    try {
      const response = await request(name === undefined ? url : at(name), options.requestInit?.(kind) ?? { cache: 'no-store' });
      if (response.ok) return response;
      await unread(response);
      if (response.status !== 404 || kind === 'list') warn(`the gateway answered ${response.status} to the site's files`);
    } catch (e) {
      warn(`the site's files could not be read: ${(e as Error).message}`);
    }
    return null;
  };
  const write = async (name: string, init: RequestInit): Promise<void> => {
    const response = await request(at(name), { ...init, cache: 'no-store' });
    if (response.ok) return unread(response);
    const said = (await response.json().catch(() => null)) as { message?: string } | null;
    throw new Error(`the gateway answered ${response.status} to ${name}${said?.message ? `: ${said.message}` : ''}`);
  };

  return {
    async list() {
      const response = await read('list');
      const body = (await response?.json().catch(() => null)) as { directory_id?: string; files?: Listed[] } | null | undefined;
      if (!body) return null;
      if (body.directory_id !== options.directoryId || !Array.isArray(body.files) || !body.files.every(f => typeof f?.name === 'string')) {
        warn("the gateway did not answer with this site's files");
        return null;
      }
      return body.files.map(f => ({
        name: f.name, contentType: f.content_type, sha256: f.sha256, size: f.size, updatedAt: f.updated_at,
        ...('json' in f ? { json: f.json } : {}),
      }));
    },
    async read(name) {
      const response = await read('file', name);
      if (!response) return null;
      try {
        return { bytes: new Uint8Array(await response.arrayBuffer()), contentType: response.headers.get('content-type') ?? 'application/octet-stream' };
      } catch {
        return null; // cut off halfway
      }
    },
    put: (name, bytes) => write(name, { method: 'PUT', body: bytes as BodyInit }),
    remove: name => write(name, { method: 'DELETE' }),
  };
}
