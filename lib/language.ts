// Which of the template's languages a visit gets, from the browser's Accept-Language header.
export type Locale = 'en' | 'de';

/** the language the browser prefers among the two (highest q, then the order it lists them); English when neither */
export function preferredLocale(accept: string): Locale {
  let best: { locale: Locale; q: number } | null = null;
  for (const part of accept.split(',')) {
    const [tag = '', ...params] = part.trim().toLowerCase().split(/\s*;\s*/);
    const locale = tag.split('-')[0];
    if (locale !== 'en' && locale !== 'de') continue;
    const given = params.find(p => p.startsWith('q='));
    const q = given ? Number(given.slice(2)) : 1;
    if (q > (best?.q ?? 0)) best = { locale, q };
  }
  return best?.locale ?? 'en';
}
