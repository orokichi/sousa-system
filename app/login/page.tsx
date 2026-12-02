'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, I } from '@/components/ui';
export default function Login() {
  const r = useRouter();
  const [id, setId] = useState(''); const [pw, setPw] = useState(''); const [err, setErr] = useState(''); const [team, setTeam] = useState('');
  useEffect(() => {
    if (location.search.includes('e=url')) setErr('ログインURLが無効です。オーナーに再発行を依頼してください。');
    api('state').then((s) => { if (!s.setup) r.replace('/setup'); else { setTeam(s.team.name); if (s.me) r.replace(s.me.kind === 'owner' ? '/owner' : '/me'); } });
  }, [r]);
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setErr('');
    try { const d = await api('login', { body: { id, password: pw } }); r.replace(d.kind === 'owner' ? '/owner' : '/me'); } catch (x) { setErr((x as Error).message); }
  };
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 16 }}>
      <form onSubmit={go} className="card col" style={{ width: 'min(440px,100%)', gap: 18, padding: 32, borderRadius: 36 }}>
        <div className="shape cookie"><I n="travel_explore" size={30} /></div>
        <div><div className="label">Online Investigation System</div><h1 className="headline">{team || '捜査システム'}</h1></div>
        <label className="field"><span>ID（オーナーは OWNER）</span><input className="mono" autoComplete="username" value={id} onChange={(e) => setId(e.target.value)} placeholder="AG-XXXXXX" /></label>
        <label className="field"><span>パスワード</span><input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
        {err && <div className="small" style={{ fontWeight: 700 }}>{err}</div>}
        <button className="btn" style={{ height: 52 }}><I n="login" />ログイン</button>
        <div className="small mute">捜査員はオーナーから配布された専用URLからもログインできます。</div>
      </form>
    </div>
  );
}
