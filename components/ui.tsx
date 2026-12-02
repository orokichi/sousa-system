'use client';
import { useEffect, useState } from 'react';

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const r = await fetch('/api/' + path, {
    method: opts.method || (opts.body ? 'POST' : 'GET'),
    headers: opts.body ? { 'content-type': 'application/json' } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    cache: 'no-store',
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `エラー (${r.status})`);
  return d as T;
}

export const I = ({ n, fill, size, className }: { n: string; fill?: boolean; size?: number; className?: string }) => (
  <span className={`ms ${fill ? 'fill' : ''} ${className || ''}`} style={size ? { fontSize: size } : undefined}>{n}</span>
);

export function Dialog({ open, onClose, children, small, title }: { open: boolean; onClose: () => void; children: React.ReactNode; small?: boolean; title?: string }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  if (!open) return null;
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`dialog ${small ? 'sm' : ''}`}>
        {title && <div className="row" style={{ marginBottom: 16 }}><h2 className="headline grow">{title}</h2><button className="btn icon tonal" onClick={onClose}><I n="close" /></button></div>}
        {children}
      </div>
    </div>
  );
}

let toastSet: ((s: string) => void) | null = null;
export const toast = (s: string) => toastSet?.(s);
export function Toaster() {
  const [msg, setMsg] = useState('');
  useEffect(() => { toastSet = (s) => { setMsg(s); setTimeout(() => setMsg((m) => (m === s ? '' : m)), 3200); }; return () => { toastSet = null; }; }, []);
  return msg ? <div className="toast">{msg}</div> : null;
}

export function downloadText(name: string, text: string, mime = 'text/plain') {
  const blob = new Blob(['\ufeff' + text], { type: mime + ';charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export async function copy(s: string) { try { await navigator.clipboard.writeText(s); toast('コピーしました'); } catch { toast('コピーできませんでした'); } }

export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

export type Nav = { key: string; label: string; icon: string };
export function Shell({ nav, cur, setCur, children, onLogout }: { nav: Nav[]; cur: string; setCur: (k: string) => void; children: React.ReactNode; onLogout: () => void }) {
  return (
    <div className="shell">
      <nav className="rail">
        <div className="logo"><I n="travel_explore" size={30} /></div>
        {nav.map((n) => (
          <button key={n.key} className={cur === n.key ? 'on' : ''} onClick={() => setCur(n.key)}>
            <span className="pill"><I n={n.icon} /></span>{n.label}
          </button>
        ))}
        <div style={{ flex: 1 }} />
        <button onClick={onLogout}><span className="pill"><I n="logout" /></span>ログアウト</button>
      </nav>
      <main className="main"><HQBanner />{children}</main>
      <Toaster />
    </div>
  );
}

export const fmtSize = (n: number) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');

// 表示中のみ一定間隔で実行（非表示タブでは停止して軽量化）
export function usePoll(fn: () => void, ms: number, deps: unknown[] = []) {
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>; let dead = false;
    const tick = async () => { if (dead) return; if (!document.hidden) await fn(); t = setTimeout(tick, ms); };
    tick();
    const vis = () => { if (!document.hidden) { clearTimeout(t); tick(); } };
    document.addEventListener('visibilitychange', vis);
    return () => { dead = true; clearTimeout(t); document.removeEventListener('visibilitychange', vis); };
  }, deps); // eslint-disable-line
}

export function HQBanner() {
  const [hq, setHq] = useState<{ title: string; level: number } | null>(null);
  usePoll(() => api('hq/lite').then((d) => setHq(d.hq)).catch(() => {}), 20000);
  if (!hq) return null;
  return (
    <a href="/hq" className="hqbanner">
      <span className="siren"><I n="emergency_home" fill /></span>
      <span className="grow"><b>緊急捜査本部 発令中</b> · レベル{hq.level} · {hq.title}</span>
      <span className="btn sm" style={{ background: 'var(--bg)', color: 'var(--fg)' }}>本部に入る<I n="arrow_forward" /></span>
    </a>
  );
}
