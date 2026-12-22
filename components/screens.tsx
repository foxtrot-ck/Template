// Full-screen notes: connect (the code), coming soon, and the two ways it can fail.
import { GATEWAY_URL } from '@/lib/gateway';
import { fill, type STRINGS } from '@/lib/i18n';
import { Refresh } from './connect';

type S = (typeof STRINGS)['en'];

export function Connect({ s, code, expiresAt, lang }: { s: S; code: string; expiresAt: string; lang: string }) {
  const time = new Intl.DateTimeFormat(lang === 'de' ? 'de-CH' : 'en-GB', { hour: '2-digit', minute: '2-digit' }).format(new Date(expiresAt));
  return (
    <main className="screen" data-screen="connect">
      <Refresh />
      <div className="note">
        <p className="muted">f/ck.co</p>
        <h1 style={{ fontSize: 'clamp(2rem, 6vw, 3rem)' }}>{s.connect.title}</h1>
        <p className="muted">{s.connect.lead}</p>
        <div className="code" aria-label={code.split('').join(' ')} data-code={code}>{code}</div>
        <ol className="steps">
          <li>{s.connect.step1}</li>
          <li>{s.connect.step2}</li>
          <li>{s.connect.step3}</li>
        </ol>
        <p className="muted" style={{ fontSize: '.9rem' }}>{fill(s.connect.expires, { time })}</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '1rem' }}>
          <a className="button" href={`${GATEWAY_URL}/club/site`} target="_blank" rel="noreferrer">{s.connect.console}</a>
          <span className="wait" role="status">{s.connect.waiting}</span>
        </div>
      </div>
    </main>
  );
}

export function Note({ title, body, screen }: { title: string; body: string; screen: string }) {
  return (
    <main className="screen" data-screen={screen}>
      <div className="note">
        <h1 style={{ fontSize: 'clamp(2.2rem, 7vw, 3.5rem)' }}>{title}</h1>
        <p className="muted">{body}</p>
      </div>
    </main>
  );
}
