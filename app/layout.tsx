import type { Metadata } from 'next';
import type { CSSProperties, ReactNode } from 'react';
import { locale } from '@/lib/i18n';
import { lookOf, onAccent } from '@/lib/look';
import { currentSite } from '@/lib/site';
import './globals.css';

export async function generateMetadata(): Promise<Metadata> {
  const site = await currentSite();
  const name = site.kind === 'live' || site.kind === 'soon' ? site.settings.name : 'Club site';
  // not indexed until the club is live
  return { title: { default: name, template: `%s · ${name}` }, robots: site.kind === 'live' ? undefined : { index: false, follow: false } };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [site, lang] = await Promise.all([currentSite(), locale()]);
  const { look, accent } = lookOf(site.kind === 'live' || site.kind === 'soon' ? site.settings : null);
  return (
    <html lang={lang === 'de' ? 'de-CH' : 'en'} data-look={look} style={{ '--accent': accent, '--on-accent': onAccent(accent) } as CSSProperties}>
      <body>{children}</body>
    </html>
  );
}
