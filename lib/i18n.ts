// The template's own words, English and German (Swiss spelling). The club's texts come from its signed record.
import 'server-only';
import { headers } from 'next/headers';
import { preferredLocale, type Locale } from './language';

export type { Locale };

export async function locale(): Promise<Locale> {
  const fixed = process.env.SITE_LOCALE;
  if (fixed === 'en' || fixed === 'de') return fixed;
  return preferredLocale((await headers()).get('accept-language') ?? '');
}

const en = {
  connect: {
    title: 'Connect this site to your club',
    lead: 'This is your new club site. It shows nothing until you link it to your club on f/ck.co.',
    step1: 'Open your club console and go to Site.',
    step2: 'Under “Enter the code”, type this code and check the address it shows.',
    step3: 'This page updates by itself once you linked it.',
    expires: 'The code is open until {time}. After that this page shows a new one.',
    console: 'Open the club console',
    waiting: 'Waiting for the link…',
  },
  storage: {
    title: 'This site cannot remember its link yet',
    body: 'It keeps its link to your club in a private Vercel Blob store. Add one in your Vercel project under Storage, connect it to this project, and redeploy.',
  },
  unreachable: { title: 'The club cannot be shown right now', body: 'The gateway did not answer. Try again in a minute.' },
  soon: { title: 'Coming soon', body: 'We are getting ready. Check back soon.' },
  nav: { women: 'Women', house: 'The house', prices: 'Prices', contact: 'Contact' },
  demo: 'A demo. The club and the women on it are invented.',
  open: 'Open now', closed: 'Closed now',
  here: 'Here now', tonight: 'Here tonight', tonightNone: 'No one is on the roster right now.',
  women: 'Who works here', womenNone: 'No one is shown here yet.',
  house: 'The house', hours: 'Opening hours', facilities: 'Facilities', rules: 'House rules', prices: 'Prices', pricesOwn: 'Each woman sets her own prices.',
  contact: 'Contact', address: 'Address', map: 'Map',
  forWomen: 'Work with us', forWomenBody: 'Women list themselves here on f/ck.co. Every picture here is one she chose to show.',
  back: 'All women', languages: 'Languages', about: 'About', rates: 'Rates', booking: 'Booking', report: 'Report this profile',
  imprint: 'Imprint', poweredBy: 'Profiles from f/ck.co, shown with each woman’s consent.',
};
type Strings = typeof en;
const de: Strings = {
  connect: {
    title: 'Diese Website mit Ihrem Club verbinden',
    lead: 'Das ist Ihre neue Club-Website. Sie zeigt nichts, bis Sie sie auf f/ck.co mit Ihrem Club verbinden.',
    step1: 'Öffnen Sie Ihre Club-Konsole und gehen Sie zu Website.',
    step2: 'Geben Sie unter «Code eingeben» diesen Code ein und prüfen Sie die angezeigte Adresse.',
    step3: 'Diese Seite aktualisiert sich von selbst, sobald die Verbindung steht.',
    expires: 'Der Code gilt bis {time}. Danach zeigt diese Seite einen neuen.',
    console: 'Club-Konsole öffnen',
    waiting: 'Warte auf die Verbindung…',
  },
  storage: {
    title: 'Diese Website kann sich ihre Verbindung noch nicht merken',
    body: 'Sie speichert die Verbindung zu Ihrem Club in einem privaten Vercel-Blob-Speicher. Fügen Sie im Vercel-Projekt unter Storage einen hinzu, verbinden Sie ihn mit diesem Projekt und stellen Sie neu bereit.',
  },
  unreachable: { title: 'Der Club kann gerade nicht angezeigt werden', body: 'Das Gateway hat nicht geantwortet. Versuchen Sie es in einer Minute erneut.' },
  soon: { title: 'Bald da', body: 'Wir bereiten alles vor. Schauen Sie bald wieder vorbei.' },
  nav: { women: 'Frauen', house: 'Das Haus', prices: 'Preise', contact: 'Kontakt' },
  demo: 'Eine Demo. Der Club und die Frauen darauf sind erfunden.',
  open: 'Jetzt geöffnet', closed: 'Jetzt geschlossen',
  here: 'Jetzt da', tonight: 'Heute Abend da', tonightNone: 'Gerade steht niemand im Dienstplan.',
  women: 'Wer hier arbeitet', womenNone: 'Hier wird noch niemand gezeigt.',
  house: 'Das Haus', hours: 'Öffnungszeiten', facilities: 'Ausstattung', rules: 'Hausregeln', prices: 'Preise', pricesOwn: 'Jede Frau legt ihre Preise selbst fest.',
  contact: 'Kontakt', address: 'Adresse', map: 'Karte',
  forWomen: 'Bei uns arbeiten', forWomenBody: 'Frauen zeigen sich hier über f/ck.co. Jedes Bild hier hat sie selbst freigegeben.',
  back: 'Alle Frauen', languages: 'Sprachen', about: 'Über mich', rates: 'Preise', booking: 'Buchung', report: 'Dieses Profil melden',
  imprint: 'Impressum', poweredBy: 'Profile von f/ck.co, gezeigt mit dem Einverständnis jeder Frau.',
};
export const STRINGS: Record<Locale, Strings> = { en, de };
export const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? '');
