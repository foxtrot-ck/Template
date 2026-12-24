// A tab icon made from a name: its first letter on a colour, as an SVG in the address itself, so there is no file to
// keep and no request that could name anyone.
export function letterIcon(name: string, ground: string, ink: string): string {
  const letter = [...name.trim()][0]?.toUpperCase() ?? '';
  const text = /[\p{L}\p{N}]/u.test(letter) ? letter : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${ground}"/><text x="32" y="48" text-anchor="middle" font-family="system-ui,Helvetica,Arial,sans-serif" font-weight="700" font-size="46" fill="${ink}">${text}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
