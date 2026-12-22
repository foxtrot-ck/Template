import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="screen">
      <div className="note">
        <h1 style={{ fontSize: 'clamp(2rem, 6vw, 3rem)' }}>404</h1>
        <p className="muted"><Link href="/">←</Link></p>
      </div>
    </main>
  );
}
