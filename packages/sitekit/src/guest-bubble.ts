// Guest chat, the browser side: a chat button in the corner of a site, and the conversation it opens. No framework, no
// dependency, and its own shadow root, so a site's styles and the bubble's never meet. It shows nothing at all while
// the club has the chat switched off.
//
//   const unmount = mountGuestChat({ lang: 'de' });   // once, in the browser, on every page of the site
//   mountGuestChat({ lang: 'de', profile: id });      // on a woman's own page
//
// On her page the chat goes to her when the club chose that (gateway/README.md "Guest chat"), else to the club; the
// first line says which. Each woman's chat is its own conversation, apart from the one with the club. The site's own
// buttons open the chat with openGuestChat() (./guest-open.ts).
//
// The visitor's token lives in localStorage: the conversation is there again when they come back in the same browser,
// until it is deleted (30 days) or they remove it. Saved with an f-ck/id, it opens on f-ck.co on any device.
//
// Looks: set these CSS properties on `[data-guest-chat]` (all optional):
//   --guest-chat-accent, --guest-chat-on-accent, --guest-chat-surface, --guest-chat-text, --guest-chat-muted,
//   --guest-chat-line, --guest-chat-radius, --guest-chat-font, --guest-chat-bottom, --guest-chat-side, --guest-chat-z,
//   --guest-chat-open-z (while the chat is open; over a bar fixed to the top, which would cover its close button)
import { GUEST_OPEN_EVENT } from './guest-open.ts';
import { GUEST_WORDS, type GuestLang, type GuestWords } from './guest-words.ts';

export interface GuestBubbleOptions {
  /** the site's route (./guest-chat.ts); default /api/guest-chat */
  endpoint?: string;
  /** en, de, fr or it; anything else is English */
  lang?: string;
  /** the profile_id of the woman whose own page this is */
  profile?: string;
  /**
   * the page has its own button for the chat (openGuestChat, ./guest-open.ts): the one in the corner comes only with an
   * unread answer, and then stays while the page is open
   */
  quiet?: boolean;
  /** default document.body */
  parent?: HTMLElement;
}

interface Message { id: string; mine: boolean; body: string; created_at: string }
interface Club { club_id: string; name: string | null }
interface Worker { profile_id: string; name: string }
interface Thread { club_id: string | null; name: string | null; writable: boolean; saved?: boolean; messages: Message[] }
interface State { clubs: Club[]; worker?: Worker | null; thread: Thread | null }

const KEY = 'f-ck.guest-chat';
const OPEN_MS = 8_000;
const CLOSED_MS = 30_000;
const MAX = 1000;
const REASONS = ['abuse', 'coercion', 'underage', 'other'] as const;

const CSS = `
:host{all:initial;--accent:var(--guest-chat-accent,#111);--on-accent:var(--guest-chat-on-accent,#fff);--surface:var(--guest-chat-surface,#fff);--text:var(--guest-chat-text,#111);--muted:var(--guest-chat-muted,#5c5c5c);--line:var(--guest-chat-line,#d9d9d9);--radius:var(--guest-chat-radius,14px);--bottom:var(--guest-chat-bottom,max(16px,env(safe-area-inset-bottom)))}
*{box-sizing:border-box;font:inherit;color:inherit;margin:0}
[hidden]{display:none!important}
.root{position:fixed;z-index:var(--guest-chat-z,60);right:var(--guest-chat-side,max(16px,env(safe-area-inset-right)));bottom:var(--bottom);font:400 15px/1.45 var(--guest-chat-font,system-ui,sans-serif);color:var(--text);text-align:left}
.root.open{z-index:var(--guest-chat-open-z,var(--guest-chat-z,60))}
button,select,textarea{border:0;background:none;border-radius:calc(var(--radius)*.6)}
button{cursor:pointer}
button:disabled{cursor:default;opacity:.55}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.launch{display:flex;align-items:center;gap:8px;min-height:48px;padding:0 18px;border-radius:999px;background:var(--accent);color:var(--on-accent);font-weight:600;box-shadow:0 6px 24px rgb(0 0 0/.22);margin-left:auto}
.launch svg{width:20px;height:20px}
.count{min-width:20px;padding:0 6px;border-radius:999px;background:var(--on-accent);color:var(--accent);font-size:12px;line-height:20px;text-align:center}
.panel{display:flex;flex-direction:column;width:min(370px,calc(100vw - 32px));height:min(560px,calc(100dvh - 32px - var(--bottom)));background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);box-shadow:0 16px 48px rgb(0 0 0/.28);overflow:hidden}
.head{display:flex;align-items:center;gap:8px;padding:10px 8px 10px 16px;border-bottom:1px solid var(--line)}
h2{flex:1;min-width:0;font-weight:600;font-size:16px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.icon{display:grid;place-items:center;width:44px;height:44px}
.icon svg{width:20px;height:20px}
.log{flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:10px;overscroll-behavior:contain}
.note{color:var(--muted);font-size:13px}
.whom{font-size:14px;font-weight:600}
.msg{max-width:85%;align-self:flex-start;display:grid;gap:2px}
.msg.mine{align-self:flex-end;justify-items:end}
.msg p{padding:8px 13px;border-radius:var(--radius);border:1px solid var(--line);white-space:pre-wrap;overflow-wrap:anywhere}
.msg.mine p{background:var(--accent);border-color:var(--accent);color:var(--on-accent)}
.msg small{color:var(--muted);font-size:12px;padding:0 4px}
form{display:grid;gap:8px;padding:12px 16px;border-top:1px solid var(--line)}
label{display:block;font-size:13px;font-weight:600}
label+select{margin-top:6px}
textarea,select{width:100%;padding:10px 12px;border:1px solid var(--muted);background:var(--surface);font-size:16px}
textarea{resize:none;min-height:66px}
select{min-height:44px}
.row{display:flex;align-items:center;justify-content:space-between;gap:12px}
.row .note{flex:1;min-width:0}
.main{min-height:44px;padding:0 18px;background:var(--accent);color:var(--on-accent);font-weight:600}
.quiet{min-height:44px;padding:0 8px;color:var(--muted);font-size:13px;text-decoration:underline;text-underline-offset:3px}
.error{color:var(--text);font-size:13px;font-weight:600;border-left:3px solid var(--accent);padding-left:10px}
.foot{padding:0 8px 4px;gap:0;justify-content:flex-start;flex-wrap:wrap}
.keep{padding:8px 16px 0}
.second{width:100%;min-height:44px;padding:0 18px;border:1px solid var(--muted);font-weight:600}
.ends{padding:12px 16px;border-top:1px solid var(--line)}
@media (max-width:480px){.root.open{left:0;right:0;bottom:0}.panel{width:100%;height:min(620px,calc(100dvh - 24px));border-radius:var(--radius) var(--radius) 0 0;padding-bottom:env(safe-area-inset-bottom)}}
@media (max-height:480px){.root.open{bottom:0}.panel{height:100dvh;overflow-y:auto;padding-bottom:env(safe-area-inset-bottom)}.panel>*{flex-shrink:0}.log{flex:1 0 140px}.head{position:sticky;top:0;z-index:1;background:var(--surface)}}
@media (prefers-reduced-motion:no-preference){.panel{animation:in .18s ease-out}@keyframes in{from{opacity:0;transform:translateY(8px)}}}
`;

const ICONS = { chat: 'M4 5h16v11H9l-5 4V5z', close: 'M6 6l12 12M18 6L6 18' };
function icon(path: string): SVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
  svg.append(document.createElementNS(ns, 'path'));
  svg.firstElementChild!.setAttribute('d', path);
  return svg;
}

/** an element with properties and children; text is always set as text, never as HTML */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k in e) (e as unknown as Record<string, unknown>)[k] = v;
    else e.setAttribute(k, String(v));
  }
  e.append(...children);
  return e;
}

interface Visit { token: string | null; seen: string[] }
/** the visitor's token and the ids of the messages they saw, for this browser; kept in memory where storage is not allowed */
function store(key: string) {
  const none: Visit = { token: null, seen: [] };
  let saved = none;
  const load = () => {
    try {
      saved = { ...none, ...(JSON.parse(localStorage.getItem(key) ?? '{}') as object) };
    } catch { /* no storage: this page only */ }
  };
  load();
  return {
    key,
    get: () => saved,
    /** after another tab changed it */
    load,
    clear() {
      saved = none;
      try {
        localStorage.removeItem(key);
      } catch { /* as above */ }
    },
    set(next: Partial<Visit>) {
      saved = { ...saved, ...next };
      try {
        localStorage.setItem(key, JSON.stringify(saved));
      } catch { /* as above */ }
    },
  };
}

/** the club's messages not seen yet: by id, since two can be written in the same millisecond */
export const unreadCount = (messages: Pick<Message, 'id' | 'mine'>[], seen: string[]) => messages.filter(m => !m.mine && !seen.includes(m.id)).length;

class Refused extends Error {
  readonly code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

const isLang = (v: string | undefined): v is GuestLang => !!v && Object.hasOwn(GUEST_WORDS, v);

/** puts the chat button on the page; returns what takes it off again */
export function mountGuestChat(options: GuestBubbleOptions = {}): () => void {
  const endpoint = options.endpoint ?? '/api/guest-chat';
  const short = options.lang?.slice(0, 2).toLowerCase();
  const lang: GuestLang = isLang(short) ? short : 'en';
  const w: GuestWords = GUEST_WORDS[lang];
  const time = new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, { hour: '2-digit', minute: '2-digit' });
  // her page: her own conversation, until the first answer says that a chat here goes to the club
  const herPage = options.profile?.toLowerCase();
  let toHer = !!herPage;
  let visit = store(herPage ? `${KEY}:${herPage}` : KEY);

  let state: State | null = null;
  let isOpen = false;
  /** `quiet`: an unread answer has brought the corner button */
  let called = false;
  /** the site's button that opened the chat, or null for the one in the corner: closing gives the focus back to it */
  let from: HTMLElement | null = null;
  let busy = false;
  let alive = true;
  let timer = 0;
  /** counts every change made here: an answer to a read that began before the last one is out of date and dropped */
  let version = 0;
  const shown = new Set<string>();

  // ---- the elements
  const host = el('div', { 'data-guest-chat': '', lang, ...(herPage ? { 'data-her-page': '' } : {}) });
  const root = el('div', { className: 'root', hidden: true });
  const count = el('span', { className: 'count', hidden: true });
  const launch = el('button', { type: 'button', className: 'launch', 'aria-haspopup': 'dialog' }, icon(ICONS.chat), el('span', {}, w.open), count);
  const title = el('h2', { id: 'title' });
  const close = el('button', { type: 'button', className: 'icon', 'aria-label': w.close }, icon(ICONS.close));
  const whom = el('p', { className: 'whom', hidden: true });
  const intro = el('p', { className: 'note' }, w.stored);
  const log = el('div', { className: 'log', role: 'log', 'aria-label': w.log, tabIndex: 0 }, whom, intro);
  const club = el('select', { id: 'club' });
  const clubField = el('div', { hidden: true }, el('label', { htmlFor: 'club' }, w.club), club);
  const text = el('textarea', { id: 'text', rows: 2, maxLength: MAX, placeholder: w.placeholder });
  const error = el('p', { className: 'error', role: 'alert', hidden: true });
  const send = el('button', { type: 'submit', className: 'main' }, w.send);
  const form = el('form', { noValidate: true }, clubField, el('label', { htmlFor: 'text' }, w.label), text, error, el('div', { className: 'row' }, el('span', { className: 'note' }, w.noContacts), send));
  const ends = el('p', { className: 'ends note', role: 'status', hidden: true }, w.closed);
  const reportBtn = el('button', { type: 'button', className: 'quiet' }, w.report);
  const deleteBtn = el('button', { type: 'button', className: 'quiet' }, w.remove);
  const forgetBtn = el('button', { type: 'button', className: 'quiet' }, w.forget);
  const foot = el('div', { className: 'row foot', hidden: true }, reportBtn, deleteBtn, forgetBtn);
  const saveBtn = el('button', { type: 'button', className: 'second' }, w.save);
  const savedNote = el('p', { className: 'note' }, w.saved);
  const keep = el('div', { className: 'keep', hidden: true }, saveBtn, savedNote);
  // report, delete, save and remove, each asked for in place of the message box
  const reason = el('select', { id: 'reason' }, ...REASONS.map(r => el('option', { value: r }, w.reasons[r])));
  const asideError = el('p', { className: 'error', role: 'alert', hidden: true });
  const asideText = el('p', { className: 'note' });
  const reasonField = el('div', {}, el('label', { htmlFor: 'reason' }, w.why), reason);
  const confirm = el('button', { type: 'submit', className: 'main' });
  const cancel = el('button', { type: 'button', className: 'quiet' }, w.cancel);
  const aside = el('form', { hidden: true }, asideText, reasonField, asideError, el('div', { className: 'row' }, cancel, confirm));
  const panel = el('div', { className: 'panel', role: 'dialog', 'aria-labelledby': 'title', hidden: true }, el('div', { className: 'head' }, title, close), log, form, ends, aside, keep, foot);
  root.append(panel, launch);
  const shadow = host.attachShadow({ mode: 'open' });
  // a constructed sheet: allowed also where the site's policy refuses inline styles
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(CSS);
  shadow.adoptedStyleSheets = [sheet];
  shadow.append(root);

  let asking: 'report' | 'delete' | 'save' | 'forget' | null = null;
  const ASK = { report: [w.reportBody, w.report], delete: [w.removeBody, w.remove], save: [w.saveBody, w.saveGo], forget: [w.forgetBody, w.forget] } as const;

  // ---- drawing
  const messages = () => state?.thread?.messages ?? [];

  function draw() {
    const t = state?.thread ?? null;
    const clubs = state?.clubs ?? [];
    const her = toHer ? (state?.worker ?? null) : null;
    root.hidden = !state || (!(toHer ? her : clubs.length) && !t);
    root.classList.toggle('open', isOpen);
    panel.hidden = !isOpen;
    title.textContent = t?.name ?? her?.name ?? (!toHer && clubs.length === 1 ? clubs[0]!.name : null) ?? w.open;
    // on her page it must be plain who reads this
    const name = t?.name ?? her?.name;
    whom.textContent = toHer ? (name ? w.toHer.replace('{name}', () => name) : '') : herPage ? w.toClub : '';
    whom.hidden = !whom.textContent;
    clubField.hidden = !!t || toHer || clubs.length < 2;
    if (!t && [...club.options].map(o => o.value).join() !== clubs.map(c => c.club_id).join()) club.replaceChildren(...clubs.map(c => el('option', { value: c.club_id }, c.name ?? '—')));
    const writable = t ? t.writable : toHer ? !!her : clubs.length > 0;
    form.hidden = !writable || !!asking;
    ends.hidden = writable || !!asking;
    aside.hidden = !asking;
    foot.hidden = !t || !!asking;
    keep.hidden = !t || !!asking;
    saveBtn.hidden = !!t?.saved;
    savedNote.hidden = !t?.saved;
    send.disabled = busy;
    confirm.disabled = busy;

    // only new messages are added, so a screen reader reads out those and nothing twice
    const list = messages();
    const ids = new Set(list.map(m => m.id));
    if ([...shown].some(id => !ids.has(id))) {
      shown.clear();
      log.replaceChildren(whom, intro);
    }
    let added = false;
    for (const m of list) {
      if (shown.has(m.id)) continue;
      shown.add(m.id);
      added = true;
      log.append(el('div', { className: m.mine ? 'msg mine' : 'msg' }, el('p', {}, m.body), el('small', {}, `${m.mine ? w.you : (t?.name ?? (toHer ? w.her : w.them))} · ${time.format(new Date(m.created_at))}`)));
    }
    if (added && isOpen) log.scrollTop = log.scrollHeight;

    if (isOpen && list.length) visit.set({ seen: list.map(m => m.id) });
    const unread = unreadCount(list, visit.get().seen);
    count.hidden = !unread;
    count.textContent = String(unread);
    called ||= unread > 0;
    launch.hidden = isOpen || (!!options.quiet && !called);
    launch.setAttribute('aria-label', unread ? `${w.open}, ${w.unread.replace('{n}', String(unread))}` : w.open);
  }

  function say(where: HTMLElement, e: unknown) {
    const code = e instanceof Refused ? e.code : '';
    where.textContent = Object.hasOwn(w.errors, code) ? w.errors[code as keyof GuestWords['errors']] : w.errors.unavailable;
    where.hidden = false;
  }

  // ---- talking to the site
  async function call<T>(method: string, json?: unknown): Promise<T> {
    const { token } = visit.get();
    const url = method === 'GET' && toHer ? `${endpoint}${endpoint.includes('?') ? '&' : '?'}profile=${encodeURIComponent(herPage!)}` : endpoint;
    const r = await fetch(url, {
      method, cache: 'no-store', credentials: 'same-origin', body: json === undefined ? undefined : JSON.stringify(json),
      headers: { ...(token ? { 'X-Guest-Token': token } : {}), ...(json === undefined ? {} : { 'Content-Type': 'application/json' }) },
    });
    const body = (await r.json().catch(() => ({}))) as { error?: string };
    if (!r.ok) throw new Refused(body.error ?? '');
    return body as T;
  }

  async function read(): Promise<void> {
    const began = version;
    try {
      const next = await call<State>('GET');
      if (!alive || began !== version || !Array.isArray(next.clubs)) return;
      if (toHer && !state && !next.worker && !next.thread) {
        // the club answers here: its conversation is the one from the other pages
        toHer = false;
        visit = store(KEY);
        if (visit.get().token) return await read();
      }
      state = next;
      // deleted, or past the retention period
      if (!next.thread && visit.get().token) visit.clear();
      draw();
    } catch { /* the next read tries again; without a first answer the button stays away */ }
  }

  /** the next read: often in an open conversation, seldom with one waiting in the corner, not at all without one */
  function plan() {
    window.clearTimeout(timer);
    if (!alive || !state?.thread) return;
    timer = window.setTimeout(async () => {
      if (document.visibilityState === 'visible') await read();
      plan();
    }, isOpen ? OPEN_MS : CLOSED_MS);
  }

  async function act(where: HTMLElement, fn: () => Promise<void>) {
    if (busy) return;
    busy = true;
    version++;
    where.hidden = true;
    draw();
    try {
      await fn();
    } catch (e) {
      say(where, e);
      if (e instanceof Refused && (e.code === 'chat_off' || e.code === 'not_found' || e.code === 'already_saved')) {
        version++;
        await read();
      }
    } finally {
      busy = false;
      version++;
      draw();
      plan();
    }
  }

  // ---- what the visitor does
  function setOpen(next: boolean) {
    isOpen = next;
    draw();
    plan();
    if (next) {
      log.scrollTop = log.scrollHeight;
      (form.hidden ? close : text).focus();
      if (state?.thread) void read();
    } else (from?.isConnected ? from : launch).focus();
  }

  function ask(what: typeof asking) {
    asking = what;
    asideError.hidden = true;
    if (what) {
      [asideText.textContent, confirm.textContent] = ASK[what];
      reasonField.hidden = what !== 'report';
    }
    draw();
    if (what) (what === 'report' ? reason : what === 'save' ? confirm : cancel).focus();
    else (form.hidden ? close : text).focus();
  }

  launch.addEventListener('click', () => {
    from = null;
    setOpen(true);
  });
  close.addEventListener('click', () => setOpen(false));
  reportBtn.addEventListener('click', () => ask('report'));
  deleteBtn.addEventListener('click', () => ask('delete'));
  saveBtn.addEventListener('click', () => ask('save'));
  forgetBtn.addEventListener('click', () => ask('forget'));
  cancel.addEventListener('click', () => ask(null));
  panel.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    if (asking) ask(null);
    else setOpen(false);
  });
  text.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
    e.preventDefault();
    form.requestSubmit();
  });
  form.addEventListener('submit', e => {
    e.preventDefault();
    const body = text.value.trim();
    if (!body) {
      text.focus();
      return;
    }
    void act(error, async () => {
      const clubs = state?.clubs ?? [];
      const her = toHer ? state?.worker : null;
      const to = toHer ? null : state?.thread?.club_id ?? (clubs.length > 1 ? club.value : clubs[0]?.club_id);
      const r = await call<{ token: string | null; message: Message }>('POST', toHer ? { body, profile_id: herPage } : { body, club_id: to });
      if (r.token) visit.set({ token: r.token });
      text.value = '';
      const t = state?.thread && !r.token ? state.thread : { club_id: to ?? null, name: her?.name ?? clubs.find(c => c.club_id === to)?.name ?? null, writable: true, messages: [] };
      state = { ...state, clubs, thread: { ...t, messages: [...t.messages, r.message] } };
    });
  });
  aside.addEventListener('submit', e => {
    e.preventDefault();
    const what = asking;
    void act(asideError, async () => {
      if (what === 'report') {
        await call('POST', { action: 'report', reason: reason.value });
        ask(null);
        log.append(el('p', { className: 'note' }, w.reported));
        log.scrollTop = log.scrollHeight;
      } else if (what === 'save') {
        // opened before the answer is there: later, a browser would take it for a pop-up
        const tab = window.open('', '_blank');
        try {
          const { url } = await call<{ url: string }>('POST', { action: 'save' });
          if (!/^https?:\/\//.test(url)) throw new Refused('');
          if (tab) {
            tab.opener = null;
            tab.location.href = url;
          } else window.location.assign(url);
        } catch (e) {
          tab?.close();
          throw e;
        }
        ask(null);
      } else {
        if (what === 'delete') await call('DELETE');
        visit.clear();
        state = { ...state, clubs: state?.clubs ?? [], thread: null };
        ask(null);
      }
    });
  });
  const back = () => {
    if (document.visibilityState === 'visible' && state?.thread) void read();
  };
  document.addEventListener('visibilitychange', back);
  // another tab of this site began, removed or read the conversation (key: null when everything was cleared)
  const elsewhere = (e: StorageEvent) => {
    if (e.key !== visit.key && e.key !== null) return;
    const { token } = visit.get();
    visit.load();
    if (visit.get().token === token) return draw();
    version++;
    void read().then(plan);
  };
  window.addEventListener('storage', elsewhere);
  // a button of the site asks for the chat (./guest-open.ts)
  const asked = (e: Event) => {
    // one chat answers, also when a page has two
    if (root.hidden || e.defaultPrevented) return;
    e.preventDefault();
    const at = document.activeElement;
    from = at instanceof HTMLElement && at !== document.body ? at : null;
    if (isOpen) (form.hidden ? close : text).focus();
    else setOpen(true);
  };
  window.addEventListener(GUEST_OPEN_EVENT, asked);

  (options.parent ?? document.body).append(host);
  void read().then(plan);
  return () => {
    alive = false;
    window.clearTimeout(timer);
    document.removeEventListener('visibilitychange', back);
    window.removeEventListener('storage', elsewhere);
    window.removeEventListener(GUEST_OPEN_EVENT, asked);
    host.remove();
  };
}
