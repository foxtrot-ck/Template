// The club's look and accent (set in the club console, Site) as page attributes.
export const LOOKS = ['calm', 'night', 'warm'] as const;
export type Look = (typeof LOOKS)[number];
export const DEFAULT_LOOK = { look: 'calm' as Look, accent: '#3b5bdb' };

/** readable text on the accent colour: white on dark accents, near-black on light ones (WCAG relative luminance) */
export function onAccent(hex: string): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return '#ffffff';
  const [r, g, b] = [0, 2, 4].map(i => parseInt(m[1]!.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const lum = 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  return lum > 0.4 ? '#111114' : '#ffffff';
}

export function lookOf(settings: { look?: string; accent?: string } | null | undefined): { look: Look; accent: string } {
  const look = LOOKS.includes(settings?.look as Look) ? (settings!.look as Look) : DEFAULT_LOOK.look;
  const accent = /^#[0-9a-f]{6}$/i.test(settings?.accent ?? '') ? settings!.accent! : DEFAULT_LOOK.accent;
  return { look, accent };
}
