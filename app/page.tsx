// The club's site: the connect screen until it is linked, "coming soon" until the club is approved, then the club
// and the women who chose to be shown here. Read fresh on each visit: what a woman withdraws is gone within minutes.
import Link from 'next/link';
import { Connect, Note } from '@/components/screens';
import { Text } from '@/components/text';
import { clubPage } from '@/lib/data';
import { locale, STRINGS } from '@/lib/i18n';
import { currentSite } from '@/lib/site';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const [site, lang] = await Promise.all([currentSite(), locale()]);
  const s = STRINGS[lang];
  if (site.kind === 'storage') return <Note screen="storage" title={s.storage.title} body={s.storage.body} />;
  if (site.kind === 'unreachable') return <Note screen="unreachable" title={s.unreachable.title} body={s.unreachable.body} />;
  if (site.kind === 'connect') return <Connect s={s} code={site.code} expiresAt={site.expires_at} lang={lang} />;
  if (site.kind === 'soon') return <Note screen="soon" title={site.settings.name} body={`${s.soon.title}. ${s.soon.body}`} />;

  const { club, women } = await clubPage(site.directoryId, site.token, site.settings.club_id, lang);
  const name = club?.identity?.name ?? site.settings.name;
  const cover = club?.media?.cover;
  const status = club?.hours?.status;
  const tonight = women.filter(w => w.tonight);
  const photos = (club?.media?.items ?? []).filter(m => m.kind === 'photo' && !m.cover && m.role.value !== 'logo' && m.role.value !== 'wordmark').slice(0, 6);
  const prices = club?.prices;
  const contact = club?.contact;
  const loc = club?.location;

  return (
    <>
      <header className="top">
        <div className="wrap">
          <Link href="/" className="brand">{name}</Link>
          <nav aria-label={name}>
            <a href="#women">{s.nav.women}</a>
            <a href="#house">{s.nav.house}</a>
            {prices && <a href="#prices">{s.nav.prices}</a>}
            <a href="#contact">{s.nav.contact}</a>
          </nav>
        </div>
      </header>

      <main data-screen="live">
        <section className="hero">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {cover ? <img src={cover.url} alt={cover.alt} /> : <div className="art" aria-hidden />}
          <div className="wrap">
            {status && <span className="pill"><span className={status.open ? 'dot' : 'dot off'} aria-hidden />{status.text}</span>}
            <h1>{name}</h1>
            {club?.about?.tagline && <p className="tag">{club.about.tagline}</p>}
            {loc?.summary && <p className="tag" style={{ fontSize: '1rem' }}>{loc.summary}</p>}
          </div>
        </section>

        {tonight.length > 0 && (
          <section className="block" aria-labelledby="tonight">
            <div className="wrap">
              <div className="head"><h2 id="tonight">{s.tonight}</h2></div>
              <ul className="shelf">
                {tonight.map(w => (
                  <li key={w.profileId}>
                    <Link href={`/women/${w.slug}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <span className="round">{w.view.media?.cover && !w.view.media.cover.blurred ? <img src={w.view.media.cover.url} alt="" /> : (w.view.identity?.name ?? '·').charAt(0)}</span>
                      <span>{w.view.identity?.name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        <section className="block" id="women" aria-labelledby="women-h">
          <div className="wrap">
            <div className="head"><h2 id="women-h">{s.women}</h2><span className="muted">{women.length || ''}</span></div>
            {women.length === 0 ? <p className="muted">{s.womenNone}</p> : (
              <ul className="grid">
                {women.map(w => {
                  const c = w.view.media?.cover;
                  return (
                    <li key={w.profileId}>
                      <Link className="card" href={`/women/${w.slug}`}>
                        <span className={c?.blurred ? 'photo blur' : 'photo'}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {c ? <img src={c.url} alt={c.alt} loading="lazy" /> : (w.view.identity?.name ?? '·').charAt(0)}
                          {w.tonight && <span className="pill here"><span className="dot" aria-hidden />{s.here}</span>}
                        </span>
                        <span>
                          <h3>{w.view.identity?.name}{w.view.identity?.age ? `, ${w.view.identity.age}` : ''}</h3>
                          <span className="muted">{w.view.identity?.headline ?? w.view.languages?.map(l => l.name).slice(0, 3).join(' · ')}</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        <section className="block" id="house" aria-labelledby="house-h">
          <div className="wrap">
            <div className="two">
              <div className="stack">
                <h2 id="house-h">{s.house}</h2>
                <Text blocks={club?.about?.about} />
                {club?.facilities?.items && <ul className="chips" aria-label={s.facilities}>{club.facilities.items.map(f => <li key={f.value}>{f.label}</li>)}</ul>}
              </div>
              <aside className="panel">
                {club?.hours?.summary && (
                  <div className="stack">
                    <h3>{s.hours}</h3>
                    <dl className="rows">{club.hours.summary.map((h, i) => <div key={i}><dt>{h.daysText}</dt><dd>{h.spansText}</dd></div>)}</dl>
                    {club.hours.note && <p className="muted">{club.hours.note}</p>}
                  </div>
                )}
                {club?.houseRules?.rules && (
                  <div className="stack">
                    <h3>{s.rules}</h3>
                    <ul className="chips">{club.houseRules.rules.map(r => <li key={r.value}>{r.label}</li>)}</ul>
                  </div>
                )}
              </aside>
            </div>
            {photos.length > 0 && (
              // eslint-disable-next-line @next/next/no-img-element
              <ul className="gallery">{photos.map(p => <li key={p.id}><img src={p.url} alt={p.alt} loading="lazy" /></li>)}</ul>
            )}
          </div>
        </section>

        {prices && (
          <section className="block" id="prices" aria-labelledby="prices-h">
            <div className="wrap stack">
              <h2 id="prices-h">{s.prices}</h2>
              {prices.guestFees?.length ? <dl className="rows" style={{ maxWidth: '32rem' }}>{prices.guestFees.map(f => <div key={f.key}><dt>{f.label.label}</dt><dd>{f.price}</dd></div>)}</dl> : null}
              {prices.setByEachWorker && <p className="muted">{s.pricesOwn}</p>}
              {prices.note && <p className="muted">{prices.note}</p>}
            </div>
          </section>
        )}

        <section className="block" id="contact" aria-labelledby="contact-h">
          <div className="wrap two">
            <div className="stack">
              <h2 id="contact-h">{s.contact}</h2>
              {contact?.channels?.map(c => (
                <p key={`${c.channel.value}:${c.handle}`}>{c.href ? <a href={c.href}>{c.handle ?? c.channel.label}</a> : c.handle} <span className="muted">· {c.channel.label}</span></p>
              ))}
            </div>
            {loc?.lines?.length ? (
              <div className="stack">
                <h3>{s.address}</h3>
                <p>{loc.lines.map((l, i) => <span key={i}>{l}<br /></span>)}</p>
                {loc.geo && <a href={loc.geo.mapUrl} target="_blank" rel="noreferrer">{s.map}</a>}
              </div>
            ) : null}
          </div>
        </section>

        <section className="block" aria-labelledby="for-women">
          <div className="wrap">
            <div className="stack" style={{ maxWidth: '40rem' }}>
              <h2 id="for-women">{s.forWomen}</h2>
              <p className="muted">{s.forWomenBody}</p>
            </div>
          </div>
        </section>
      </main>

      <footer>
        <div className="wrap muted">
          {club?.legal?.imprint && <p>{s.imprint}: {[club.legal.imprint.name, club.legal.imprint.address, club.legal.imprint.email].filter(Boolean).join(' · ')}</p>}
          <p>{s.poweredBy}</p>
        </div>
      </footer>
    </>
  );
}
