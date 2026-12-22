'use client';
// The connect screen asks the server again every few seconds; the server claims the token as soon as an owner linked
// the code (lib/site.ts), and the page turns into the club.
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export function Refresh({ every = 4000 }: { every?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => router.refresh(), every);
    return () => clearInterval(id);
  }, [router, every]);
  return null;
}
