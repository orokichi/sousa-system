'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/components/ui';
export default function Home() {
  const r = useRouter();
  useEffect(() => {
    api('state').then((s) => r.replace(!s.setup ? '/setup' : !s.me ? '/login' : s.me.kind === 'owner' ? '/owner' : '/me')).catch(() => r.replace('/login'));
  }, [r]);
  return <div style={{ display: 'grid', placeItems: 'center', height: '100vh' }}><div className="shape cookie"><span className="ms">travel_explore</span></div></div>;
}
