import type { Metadata } from 'next';
import type { CSSProperties, ReactNode } from 'react';
import { DEMO } from '@/lib/gateway';
import { letterIcon } from '@/lib/icon';
import { locale, STRINGS } from '@/lib/i18n';
import { lookOf, onAccent } from '@/lib/look';
import { currentSite } from '@/lib/site';
import './globals.css';

export async function generateMetadata(): Promise<Metadata> {
  const site = await currentSite();
  const settings = site.kind === 'live' || site.kind === 'soon' ? site.settings : null;
  const name = settings?.name.trim() || 'Club site';
  const { accent } = lookOf(settings);
  // not indexed until the club is live, and never as a demo
  return {
    title: { default: name, template: `%s · ${name}` },
    icons: { icon: { url: letterIcon(name, accent, onAccent(accent)), type: 'image/svg+xml' } },
    robots: site.kind === 'live' && !DEMO ? undefined : { index: false, follow: false },
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [site, lang] = await Promise.all([currentSite(), locale()]);
  const { look, accent } = lookOf(site.kind === 'live' || site.kind === 'soon' ? site.settings : null);
  return (
    <html lang={lang === 'de' ? 'de-CH' : 'en'} data-look={look} style={{ '--accent': accent, '--on-accent': onAccent(accent) } as CSSProperties}>
      <body>
        {DEMO && <aside className="demo">{STRINGS[lang].demo}</aside>}
        {children}
      </body>
    </html>
  );
}
