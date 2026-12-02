'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api, Dialog, I, toast, usePoll } from './ui';
import { iconFor, Viewer, type MatLite, type Me } from './Space';
import { jstDT, jstTime, jstDate } from '@/lib/att';
import type { ChatMsg } from '@/lib/types';

type Msg = ChatMsg & { i: number };

export default function Chat({ me }: { me: Me & { name?: string } }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [answered, setAnswered] = useState<Set<string>>(new Set());
  const last = useRef(-1);
  const [text, setText] = useState('');
  const [mat, setMat] = useState<MatLite | null>(null);
  const [ask, setAsk] = useState(true);
  const [reply, setReply] = useState<Msg | null>(null);
  const [pick, setPick] = useState(false);
  const [view, setView] = useState<MatLite | null>(null);
  const [tab, setTab] = useState<'all' | 'q' | 'mine'>('all');
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  const pull = async () => {
    try {
      const d = await api(`chat?after=${last.current}`);
      if (d.msgs.length) {
        last.current = d.msgs[d.msgs.length - 1].i;
        setMsgs((m) => { const ids = new Set(m.map((x) => x.id)); return [...m, ...d.msgs.filter((x: Msg) => !ids.has(x.id))].slice(-800); });
      }
      setAnswered(new Set(d.answered));
    } catch (e) { void e; }
  };
  usePoll(pull, 4000);
  useEffect(() => { if (stick.current && box.current) box.current.scrollTop = box.current.scrollHeight; }, [msgs, tab]);

  const names = useMemo(() => { const n: Record<string, string> = {}; msgs.forEach((m) => { n[m.by] = m.byName; if (m.mat) n[m.mat.by] = m.mat.byName; }); return n; }, [msgs]);
  const byId = useMemo(() => Object.fromEntries(msgs.map((m) => [m.id, m])), [msgs]);
  const openQ = msgs.filter((m) => m.ask === me.id && !answered.has(m.id));
  const shown = tab === 'q' ? msgs.filter((m) => m.ask === me.id || (m.replyTo && byId[m.replyTo]?.ask === me.id))
    : tab === 'mine' ? msgs.filter((m) => m.by === me.id || m.ask === me.id) : msgs;

  const send = async () => {
    if (!text.trim() && !mat) return;
    setBusy(true);
    try {
      await api('chat', { body: { text, matId: mat?.id, ask: mat ? ask && mat.by !== me.id : false, replyTo: reply?.id } });
      setText(''); setMat(null); setReply(null); stick.current = true; await pull();
    } catch (e) { toast((e as Error).message); } finally { setBusy(false); }
  };
  const openMat = async (id: string) => {
    try { const d = await api('materials/' + id); setView(d.material); } catch (e) { toast((e as Error).message); }
  };

  let lastDay = '';
  return (
    <div className="chatwrap">
      <div className="topbar">
        <div><div className="label">Team chat</div><h1 className="display">チャット</h1></div>
        <div className="seg">
          <button className={tab === 'all' ? 'on' : ''} onClick={() => setTab('all')}>すべて</button>
          <button className={tab === 'q' ? 'on' : ''} onClick={() => setTab('q')}>自分への質問{openQ.length ? ` (${openQ.length})` : ''}</button>
          <button className={tab === 'mine' ? 'on' : ''} onClick={() => setTab('mine')}>自分の関係</button>
        </div>
      </div>
      <div className="chatlog" ref={box} onScroll={(e) => { const t = e.currentTarget; stick.current = t.scrollHeight - t.scrollTop - t.clientHeight < 80; }}>
        {!shown.length && <div className="empty"><I n="forum" size={48} /><div>まだメッセージはありません</div></div>}
        {shown.map((m) => {
          const day = jstDate(m.at); const sep = day !== lastDay; lastDay = day;
          const mine = m.by === me.id; const toMe = m.ask === me.id; const done = answered.has(m.id);
          const rq = m.replyTo ? byId[m.replyTo] : null;
          return (
            <div key={m.id}>
              {sep && <div className="daysep"><span>{day}</span></div>}
              {m.sys ? <div className="sysmsg"><I n="emergency_home" fill size={18} />{m.text}<span className="mute small">{jstTime(m.at)}</span></div> : (
                <div className={`msg ${mine ? 'me' : ''} ${toMe && !done ? 'ask' : ''}`}>
                  <div className="who"><b>{m.byName}</b> <span className="mono">{m.by}</span> · {jstTime(m.at)}</div>
                  <div className="bubble">
                    {rq && <div className="quote"><I n="reply" size={16} />{rq.byName}: {(rq.text || rq.mat?.title || '').slice(0, 60)}</div>}
                    {m.ask && <div className="asktag"><I n="help" size={16} fill />{toMe ? 'あなたへの質問' : `${names[m.ask] || m.ask} への質問`}{done && <span className="chip sm on">回答済み</span>}</div>}
                    {m.mat && (
                      <button className="matcard" onClick={() => openMat(m.mat!.id)}>
                        <I n={iconFor({ kind: m.mat.kind } as MatLite)} size={28} />
                        <span className="grow"><b>{m.mat.title}</b><br /><span className="mono small">{m.mat.id}</span> <span className="small">· 提出: {m.mat.byName}</span></span>
                        <span className="chip">プレビュー</span>
                      </button>)}
                    {m.text && <div className="txt">{m.text}</div>}
                  </div>
                  {!mine && <button className="btn text sm" onClick={() => setReply(m)}><I n="reply" size={18} />{toMe && !done ? '回答する' : '返信'}</button>}
                </div>)}
            </div>
          );
        })}
      </div>
      <div className="composer card">
        {(reply || mat) && <div className="row">
          {reply && <span className="chip on"><I n="reply" size={16} />{reply.byName} に返信<button className="x" onClick={() => setReply(null)}>×</button></span>}
          {mat && <span className="chip on"><I n="attach_file" size={16} />{mat.id} {mat.title.slice(0, 24)}<button className="x" onClick={() => setMat(null)}>×</button></span>}
          {mat && mat.by !== me.id && <label className="row small" style={{ gap: 6 }}><input type="checkbox" checked={ask} onChange={(e) => setAsk(e.target.checked)} />提出者（{mat.byName}）に質問する</label>}
        </div>}
        <div className="row" style={{ flexWrap: 'nowrap', alignItems: 'flex-end' }}>
          <button className="btn icon tonal" title="スペースの資料を添付" onClick={() => setPick(true)}><I n="attach_file" /></button>
          <textarea className="grow" rows={1} style={{ minHeight: 44 }} placeholder={mat ? '資料について質問・コメント…' : 'メッセージ（Enterで送信 / Shift+Enterで改行）'}
            value={text} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
          <button className="btn icon" disabled={busy || (!text.trim() && !mat)} onClick={send}><I n="send" /></button>
        </div>
      </div>
      {pick && <Picker onClose={() => setPick(false)} onPick={(m) => { setMat(m); setAsk(m.by !== me.id); setPick(false); }} />}
      {view && <Viewer m={view} me={me} onClose={() => setView(null)} onChanged={() => setView(null)} />}
    </div>
  );
}

function Picker({ onClose, onPick }: { onClose: () => void; onPick: (m: MatLite) => void }) {
  const [list, setList] = useState<MatLite[] | null>(null);
  const [q, setQ] = useState('');
  useEffect(() => { api('materials').then((d) => setList(d.materials)).catch((e) => toast(e.message)); }, []);
  const s = q.toLowerCase();
  const f = (list || []).filter((m) => !s || [m.title, m.comment, m.id, m.byName].join(' ').toLowerCase().includes(s));
  return (
    <Dialog open onClose={onClose} title="スペースから資料を選ぶ">
      <input placeholder="タイトル・ID・提出者で検索" value={q} onChange={(e) => setQ(e.target.value)} autoFocus style={{ width: '100%', marginBottom: 12 }} />
      {!list ? <div className="empty">読み込み中…</div> : !f.length ? <div className="empty">資料がありません</div> : (
        <div className="col" style={{ gap: 8 }}>
          {f.map((m) => (
            <button key={m.id} className="matcard" onClick={() => onPick(m)}>
              <I n={iconFor(m)} size={28} />
              <span className="grow"><b>{m.title}</b><br /><span className="mono small">{m.id}</span> <span className="small mute">· {m.byName} · {jstDT(m.createdAt)}</span><br /><span className="small mute">{m.comment}</span></span>
            </button>))}
        </div>)}
    </Dialog>
  );
}
