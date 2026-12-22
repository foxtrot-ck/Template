// One woman, as she signed her public profile. Asked again on every visit: a woman who stopped sharing with this
// club is gone here at once (sitekit's isStillGranted), not only when the list refreshes.
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { reportUrl } from '@f-ck/sitekit/profile-view';
import { clubPage } from '@/lib/data';
import { client, GATEWAY_URL } from '@/lib/gateway';
import { locale, STRINGS } from '@/lib/i18n';
import { currentSite } from '@/lib/site';

export const dynamic = 'force-dynamic';

export default async function Woman({ params }: PageProps<'/women/[slug]'>) {
  const { slug } = await params;
  const [site, lang] = await Promise.all([currentSite(), locale()]);
  if (site.kind !== 'live') redirect('/');
  const s = STRINGS[lang];
  const { club, women } = await clubPage(site.directoryId, site.token, site.settings.club_id, lang);
  const w = women.find(x => x.slug === slug);
  if (!w || !(await client(site.directoryId, site.token).isStillGranted(w.profileId))) notFound();
  const v = w.view;
  const id = v.identity;
  const pics = v.media?.items.filter(m => m.kind === 'photo') ?? [];
  const cover = v.media?.cover ?? pics[0];
  const name = club?.identity?.name ?? site.settings.name;

  return (
    <>
      <header className="top">
        <div className="wrap">
          <Link href="/" className="brand">{name}</Link>
          <nav aria-label={name}><Link href="/#women">{s.back}</Link></nav>
        </div>
      </header>
      <main className="wrap profile" data-screen="woman">
        <div className="pics">
          <div className={cover?.blurred ? 'main blur' : 'main'}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {cover && <img src={cover.url} alt={cover.alt} />}
          </div>
          {pics.length > 1 && (
            <ul className="thumbs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {pics.filter(p => p !== cover).slice(0, 8).map(p => <li key={p.id} className={p.blurred ? 'blur' : undefined}><img src={p.url} alt={p.alt} loading="lazy" /></li>)}
            </ul>
          )}
        </div>
        <div className="stack" style={{ gap: '2rem' }}>
          <div className="stack">
            {w.tonight && <span className="pill" style={{ justifySelf: 'start', background: 'var(--soft)' }}><span className="dot" aria-hidden />{s.here}</span>}
            <h1>{id?.name}{id?.age ? <span className="muted">, {id.age}</span> : null}</h1>
            {id?.headline && <p style={{ fontSize: '1.2rem' }}>{id.headline}</p>}
            {id?.bio?.map((p, i) => <p key={i} className="muted">{p}</p>)}
          </div>
          {v.languages?.length ? (
            <div className="stack">
              <h2 className="sub">{s.languages}</h2>
              <ul className="chips">{v.languages.map(l => <li key={l.code}>{l.name}{l.level ? ` · ${l.level.label}` : ''}</li>)}</ul>
            </div>
          ) : null}
          {v.attributes?.length ? <ul className="chips">{v.attributes.map(a => <li key={a.key}>{a.text}</li>)}</ul> : null}
          {v.rates?.settings.length ? (
            <div className="stack">
              <h2 className="sub">{s.rates}</h2>
              {v.rates.settings.map(g => (
                <dl key={g.setting.value} className="rows" aria-label={g.setting.label}>
                  {g.rows.map((r, i) => <div key={i}><dt>{r.name ?? r.duration.label}{v.rates!.settings.length > 1 ? ` · ${g.setting.label}` : ''}</dt><dd>{r.price}</dd></div>)}
                </dl>
              ))}
            </div>
          ) : null}
          {v.booking?.channels?.length ? (
            <div className="stack">
              <h2 className="sub">{s.booking}</h2>
              {v.booking.channels.map(c => <p key={`${c.channel.value}:${c.handle}`}>{c.href ? <a href={c.href}>{c.handle ?? c.channel.label}</a> : c.handle} <span className="muted">· {c.channel.label}</span></p>)}
            </div>
          ) : null}
          <p><a className="muted" href={reportUrl(GATEWAY_URL, w.profileId, { lang })} target="_blank" rel="noreferrer">{s.report}</a></p>
        </div>
      </main>
    </>
  );
}
