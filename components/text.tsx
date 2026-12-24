import type { TextBlock } from '@f-ck/lubekit/club-view';

/** the club's own texts (markdown-lite from its signed record) */
export function Text({ blocks }: { blocks?: TextBlock[] }) {
  if (!blocks?.length) return null;
  return (
    <div className="prose">
      {blocks.map((b, i) => b.type === 'heading' ? <h3 key={i}>{b.inline.map((r, k) => <Run key={k} {...r} />)}</h3>
        : b.type === 'list' ? <ul key={i}>{b.items.map((it, j) => <li key={j}>{it.inline.map((r, k) => <Run key={k} {...r} />)}</li>)}</ul>
        : <p key={i}>{b.inline.map((r, k) => <Run key={k} {...r} />)}</p>)}
    </div>
  );
}

function Run({ text, strong, em }: { text: string; strong?: true; em?: true }) {
  const t = em ? <em>{text}</em> : text;
  return strong ? <strong>{t}</strong> : <>{t}</>;
}
