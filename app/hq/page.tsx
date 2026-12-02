'use client';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, I, toast, Toaster, usePoll, useNow } from '@/components/ui';
import { fmtDur, jstTime } from '@/lib/att';
import type { HQ, HQLog, Stroke } from '@/lib/types';

type Here = { id: string; name: string; at: number; owner: boolean };
type Scr = { id: string; name: string; at: number };
type Log = HQLog & { i: number };
type St = { hq: HQ | null; here: Here[]; screens: Scr[]; me: { id: string; name: string; kind: 'owner' | 'member' }; wbClr: number };
type Raw = Stroke & { i: number };
const KIND: Record<HQLog['kind'], { l: string; i: string }> = {
  alert: { l: '警報', i: 'campaign' }, fact: { l: '事実', i: 'fact_check' }, task: { l: 'タスク', i: 'task_alt' }, info: { l: '情報', i: 'info' },
};
const WB_W = 1600, WB_H = 1000;

// 取り消し（u）を反映した有効な線
function effective(raw: Raw[]) {
  const out: Raw[] = [];
  for (const s of raw) {
    if (s.u) { for (let k = out.length - 1; k >= 0; k--) if (out[k].by === s.by) { out.splice(k, 1); break; } }
    else out.push(s);
  }
  return out;
}
function paint(ctx: CanvasRenderingContext2D, strokes: Stroke[]) {
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, WB_W, WB_H);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const s of strokes) {
    ctx.strokeStyle = s.c === 'w' ? '#fff' : '#000'; ctx.lineWidth = s.w;
    ctx.beginPath(); ctx.moveTo(s.p[0], s.p[1]);
    for (let k = 2; k < s.p.length; k += 2) ctx.lineTo(s.p[k], s.p[k + 1]);
    if (s.p.length === 2) ctx.lineTo(s.p[0] + 0.1, s.p[1]);
    ctx.stroke();
  }
}
function WBCanvas({ strokes, className }: { strokes: Stroke[]; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const c = ref.current?.getContext('2d'); if (c) paint(c, strokes); }, [strokes]);
  return <canvas ref={ref} width={WB_W} height={WB_H} className={className} />;
}

export default function HQPage() {
  const [st, setSt] = useState<St | null>(null);
  const [logs, setLogs] = useState<Log[]>([]);
  const lastLog = useRef(-1); const sid = useRef(0);
  const [raw, setRaw] = useState<Raw[]>([]);
  const lastWb = useRef(-1); const clr = useRef(0);
  const [err, setErr] = useState('');

  const pull = useCallback(async () => {
    try {
      const d = await api(`hq?after=${lastLog.current}`);
      if ((d.hq?.startedAt || 0) !== sid.current) { sid.current = d.hq?.startedAt || 0; lastLog.current = -1; lastWb.current = -1; setLogs([]); setRaw([]);
        if (d.hq) { const d2 = await api('hq?after=-1'); d.logs = d2.logs; } }
      if (d.logs.length) { lastLog.current = d.logs[d.logs.length - 1].i; setLogs((l) => [...l, ...d.logs].slice(-500)); }
      setSt(d);
      if (d.hq?.active) {
        if (d.wbClr !== clr.current) { clr.current = d.wbClr; lastWb.current = -1; setRaw([]); }
        const w = await api(`hq/wb?after=${lastWb.current}`);
        if (w.strokes.length) { lastWb.current = w.strokes[w.strokes.length - 1].i; setRaw((r) => [...r.filter((x) => x.i > 0), ...w.strokes]); }
      }
    } catch (e) { setErr((e as Error).message); }
  }, []);
  usePoll(pull, 2500);
  const strokes = useMemo(() => effective(raw), [raw]);

  if (err && !st) return <main className="main"><div className="empty"><I n="lock" size={48} /><div>{err}</div><a className="btn" href="/login">ログイン</a></div></main>;
  if (!st) return null;
  const owner = st.me.kind === 'owner';
  const back = owner ? '/owner' : '/me';
  if (!st.hq?.active) return <Closed owner={owner} back={back} last={st.hq} reload={pull} />;
  return <Room st={st as St & { hq: HQ }} logs={logs} strokes={strokes} back={back} reload={pull}
    addLocal={(s) => setRaw((r) => [...r, { ...s, i: 0 }])} />;
}

function Closed({ owner, back, last, reload }: { owner: boolean; back: string; last: HQ | null; reload: () => void }) {
  const [title, setTitle] = useState(''); const [desc, setDesc] = useState(''); const [level, setLevel] = useState<1 | 2 | 3>(2);
  const open = async () => { try { await api('hq/open', { body: { title, desc, level } }); reload(); } catch (e) { toast((e as Error).message); } };
  return (
    <main className="main col" style={{ maxWidth: 720, margin: '0 auto', gap: 20 }}>
      <a className="btn text" href={back} style={{ alignSelf: 'flex-start' }}><I n="arrow_back" />戻る</a>
      <div className="label">Emergency investigation HQ</div>
      <h1 className="display">緊急捜査本部</h1>
      {last && <p className="mute">前回: {last.title}（{new Date(last.startedAt).toLocaleString('ja-JP')} 〜 {last.endedAt ? new Date(last.endedAt).toLocaleString('ja-JP') : ''}）</p>}
      {!owner ? <div className="card col"><b>現在、緊急捜査本部は設置されていません。</b><span className="mute">発令されると全画面にバナーが表示されます。</span></div> : (
        <div className="card inv col" style={{ borderRadius: 40, padding: 28, gap: 16 }}>
          <div className="title">本部を発令する</div>
          <span className="small" style={{ opacity: .75 }}>生配信中の事件など、即時の対応が必要な事態に。全捜査員に通知され、チャットにも投稿されます。</span>
          <input placeholder="事案名（例: 配信中の暗号メッセージ出現）" value={title} onChange={(e) => setTitle(e.target.value)} />
          <textarea placeholder="状況の概要" value={desc} onChange={(e) => setDesc(e.target.value)} />
          <div className="row"><span>レベル</span>
            <div className="seg" style={{ background: '#333' }}>{([1, 2, 3] as const).map((l) => <button key={l} className={level === l ? 'on' : ''} style={level === l ? { background: '#fff', color: '#000' } : { color: '#fff' }} onClick={() => setLevel(l)}>Lv{l}</button>)}</div>
          </div>
          <button className="btn xl" style={{ background: '#fff', color: '#000' }} disabled={!title.trim()} onClick={open}><I n="emergency_home" fill />緊急捜査本部を発令</button>
        </div>)}
      <Toaster />
    </main>
  );
}

// ---------- 画面共有（ブラウザの画面共有 → 約2秒ごとにJPEGを送信） ----------
function useShare() {
  const [on, setOn] = useState(false);
  const ref = useRef<{ s: MediaStream; v: HTMLVideoElement; t: ReturnType<typeof setInterval> } | null>(null);
  const stop = useCallback(() => {
    const r = ref.current; if (!r) return; clearInterval(r.t); r.s.getTracks().forEach((t) => t.stop()); ref.current = null; setOn(false);
    api('hq/screen', { method: 'DELETE' }).catch(() => {});
  }, []);
  const start = async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) return toast('このブラウザは画面共有に対応していません（PCのChrome/Edge等をご利用ください）');
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 5 }, audio: false });
      const v = document.createElement('video'); v.muted = true; v.srcObject = s; await v.play();
      const c = document.createElement('canvas'); let busy = false;
      const t = setInterval(async () => {
        if (busy || !v.videoWidth) return; busy = true;
        const k = Math.min(1, 960 / v.videoWidth); c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
        c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height);
        let img = c.toDataURL('image/jpeg', 0.55); if (img.length > 650000) img = c.toDataURL('image/jpeg', 0.3);
        try { await api('hq/screen', { body: { img } }); } catch { /* 次回再送 */ } busy = false;
      }, 2000);
      s.getVideoTracks()[0].addEventListener('ended', stop);
      ref.current = { s, v, t }; setOn(true); toast('画面共有を開始しました');
    } catch { toast('画面共有がキャンセルされました'); }
  };
  useEffect(() => () => stop(), [stop]);
  return { on, start, stop };
}

// ---------- 3D 会議室（CSS 3D・ライブラリ不使用で軽量） ----------
type Cam = { yaw: number; pitch: number; dist: number; f: [number, number, number] };
const VIEWS: Record<string, Cam & { l: string; i: string }> = {
  all: { l: '全体', i: 'view_in_ar', yaw: 0, pitch: -24, dist: 1500, f: [0, 0, -150] },
  dash: { l: '大画面', i: 'tv', yaw: 0, pitch: -4, dist: 820, f: [0, -150, -790] },
  wb: { l: 'ホワイトボード', i: 'draw', yaw: 90, pitch: -4, dist: 760, f: [990, -130, 0] },
  board: { l: '状況ボード', i: 'list_alt', yaw: -90, pitch: -4, dist: 760, f: [-990, -130, 0] },
};
const pos = (x: number, y: number, z: number, w: number, h: number, extra = ''): React.CSSProperties =>
  ({ width: w, height: h, marginLeft: -w / 2, marginTop: -h / 2, transform: `translate3d(${x}px,${y}px,${z}px) ${extra}` });

function Room({ st, logs, strokes, back, reload, addLocal }: { st: St & { hq: HQ }; logs: Log[]; strokes: Stroke[]; back: string; reload: () => void; addLocal: (s: Stroke) => void }) {
  const now = useNow(1000);
  const owner = st.me.kind === 'owner';
  const share = useShare();
  const [cam, setCam] = useState<Cam>(VIEWS.all);
  const [drag, setDrag] = useState(false);
  const [draw, setDraw] = useState(false);
  const [zoom, setZoom] = useState<Scr | null>(null);
  const [panel, setPanel] = useState(true);
  const scr = useMemo(() => Object.fromEntries(st.screens.map((s) => [s.id, s])), [st.screens]);
  const canDraw = owner || st.hq.wbDraw === 'all';
  const img = (s?: Scr) => (s ? `/api/hq/screen/${s.id}?t=${s.at}` : '');
  const seats = useMemo(() => {
    const ppl = [...st.here].sort((a, b) => Number(b.owner) - Number(a.owner) || a.id.localeCompare(b.id));
    for (const s of st.screens) if (!ppl.some((p) => p.id === s.id)) ppl.push({ id: s.id, name: s.name, at: s.at, owner: false });
    return ppl.slice(0, 24).map((p, k) => {
      const row = Math.floor(k / 4), col = k % 4;
      return { ...p, x: -555 + col * 370, z: -330 + row * 300 };
    });
  }, [st.here, st.screens]);
  const rows = Math.max(1, Math.ceil(seats.length / 4));
  const main = st.hq.main ? scr[st.hq.main] : undefined;
  const elapsed = fmtDur(now - st.hq.startedAt);
  const lastLogs = logs.slice(-7).reverse();

  // カメラ操作
  const dragRef = useRef<{ x: number; y: number; c: Cam } | null>(null);
  const onDown = (e: React.PointerEvent) => { if ((e.target as HTMLElement).closest('button')) return; dragRef.current = { x: e.clientX, y: e.clientY, c: cam }; setDrag(true); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); };
  const onMove = (e: React.PointerEvent) => { const d = dragRef.current; if (!d) return;
    setCam({ ...d.c, yaw: d.c.yaw + (e.clientX - d.x) * 0.25, pitch: Math.max(-70, Math.min(15, d.c.pitch - (e.clientY - d.y) * 0.2)) }); };
  const onUp = () => { dragRef.current = null; setDrag(false); };
  const onWheel = (e: React.WheelEvent) => setCam((c) => ({ ...c, dist: Math.max(250, Math.min(2600, c.dist + e.deltaY * 0.8)) }));
  const P = 900;
  const world = `translateZ(${P - cam.dist}px) rotateX(${cam.pitch}deg) rotateY(${cam.yaw}deg) translate3d(${-cam.f[0]}px,${-cam.f[1]}px,${-cam.f[2]}px)`;

  const set = (b: object) => api('hq/set', { body: b }).then(reload).catch((e) => toast(e.message));
  const close = async () => { if (!confirm('緊急捜査本部を解除しますか？')) return; await api('hq/close', { body: {} }).catch((e) => toast(e.message)); reload(); };

  return (
    <div className="hq">
      <header className="hqbar">
        <a className="btn icon tonal sm" href={back} title="退室"><I n="arrow_back" /></a>
        <span className="siren"><I n="emergency_home" fill /></span>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="label" style={{ color: 'inherit', opacity: .7 }}>緊急捜査本部 · レベル{st.hq.level} · 経過 {elapsed}</div>
          <div className="title ellip">{st.hq.title}</div>
        </div>
        <span className="chip"><I n="groups" size={16} />入室 {st.here.length}</span>
        <span className="chip"><I n="screen_share" size={16} />共有 {st.screens.length}</span>
        {share.on ? <button className="btn sm" onClick={share.stop}><I n="stop_screen_share" />共有を停止</button>
          : <button className="btn sm tonal" onClick={share.start}><I n="screen_share" />画面を共有</button>}
        {owner && <button className="btn sm outline" onClick={close}><I n="cancel" />解除</button>}
        <button className="btn icon sm tonal" onClick={() => setPanel(!panel)} title="パネル"><I n={panel ? 'right_panel_close' : 'right_panel_open'} /></button>
      </header>
      <div className="hqbody">
        <div className={`stage ${drag ? 'drag' : ''}`} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onWheel={onWheel}>
          <div className="world" style={{ transform: world, transition: drag ? 'none' : 'transform .9s var(--spring)' }}>
            {/* 床・壁・天井 */}
            <div className="f floor" style={pos(0, 340, 0, 2000, 1700, 'rotateX(90deg)')} />
            <div className="f ceil" style={pos(0, -560, 0, 2000, 1700, 'rotateX(90deg)')} />
            <div className="f wall" style={pos(0, -110, -850, 2000, 900)} />
            <div className="f wall" style={pos(1000, -110, 0, 1700, 900, 'rotateY(-90deg)')} />
            <div className="f wall" style={pos(-1000, -110, 0, 1700, 900, 'rotateY(90deg)')} />
            <div className="f wall" style={pos(0, -110, 850, 2000, 900, 'rotateY(180deg)')} />
            {/* 大画面ダッシュボード */}
            <div className="f bigscreen" style={pos(0, -150, -845, 1240, 680)} onClick={() => main && setZoom(main)}>
              {main ? <><img src={img(main)} alt="" /><div className="cap">LIVE · {main.name}（{main.id}）</div></> : (
                <div className="dash">
                  <div className="row"><span className="siren"><I n="emergency_home" fill /></span><b className="grow">緊急捜査本部 — レベル{st.hq.level}</b><span className="mono">{new Date(now + 9 * 3600e3).toISOString().slice(11, 19)} JST</span></div>
                  <div className="dtitle">{st.hq.title}</div>
                  {st.hq.desc && <div className="ddesc">{st.hq.desc}</div>}
                  <div className="dstats"><div><b>{elapsed}</b>経過</div><div><b>{st.here.length}</b>入室</div><div><b>{st.screens.length}</b>画面共有</div><div><b>{logs.length}</b>報告</div></div>
                  <div className="dlogs">{lastLogs.slice(0, 4).map((l) => <div key={l.i + l.at}><I n={KIND[l.kind].i} size={20} /> <span className="mono">{jstTime(l.at)}</span> {l.text}</div>)}</div>
                </div>)}
            </div>
            {/* ホワイトボード（右壁） */}
            <div className="f wbwall" style={pos(994, -130, 0, 1120, 700, 'rotateY(-90deg)')} onClick={() => canDraw && setDraw(true)}>
              <WBCanvas strokes={strokes} className="wbc" />
              <div className="cap">ホワイトボード{canDraw ? ' · クリックで描画' : ''}</div>
            </div>
            {/* 状況ボード（左壁） */}
            <div className="f sboard" style={pos(-994, -130, 0, 1000, 640, 'rotateY(90deg)')}>
              <div className="cap" style={{ position: 'static' }}>状況ボード</div>
              {lastLogs.map((l) => <div key={l.i + '' + l.at} className={`sl ${l.kind}`}><I n={KIND[l.kind].i} size={22} /><span className="mono">{jstTime(l.at)}</span><b>{l.byName}</b><span className="grow">{l.text}</span></div>)}
            </div>
            {/* 机（列） */}
            {Array.from({ length: rows }).map((_, r) => (
              <div key={r} className="f desk" style={pos(0, 150, -330 + r * 300 + 40, 1560, 170, 'rotateX(90deg)')} />
            ))}
            {/* 捜査員とノートPC */}
            {seats.map((s) => { const sc = scr[s.id]; return (
              <Fragment key={s.id}>
                <div className="f lid" style={pos(s.x, 62, s.z, 270, 170, 'rotateX(-10deg)')} onClick={() => sc && setZoom(sc)}>
                  {sc ? <img src={img(sc)} alt="" /> : <div className="off"><I n="desktop_access_disabled" size={30} /><span>画面共有なし</span></div>}
                  {sc && <span className="live">LIVE</span>}
                </div>
                <div className="f lidback" style={pos(s.x, 62, s.z - 1, 270, 170, 'rotateX(-10deg) rotateY(180deg)')}><I n="travel_explore" size={36} /></div>
                <div className="f kb" style={pos(s.x, 148, s.z + 95, 270, 160, 'rotateX(90deg)')} />
                <div className="f agent" style={pos(s.x, 120, s.z + 230, 190, 250)}>
                  <div className="head" /><div className="body" />
                  <div className="tag">{s.owner ? '本部長 · ' : ''}{s.name}<span className="mono"> {s.id}</span></div>
                </div>
              </Fragment>); })}
          </div>
          <div className="views">
            {Object.entries(VIEWS).map(([k, v]) => <button key={k} className="chip" onClick={() => setCam(v)}><I n={v.i} size={16} />{v.l}</button>)}
            {canDraw && <button className="chip on" onClick={() => setDraw(true)}><I n="edit" size={16} />描く</button>}
          </div>
          <div className="hint small">ドラッグで視点回転・ホイールで拡大縮小・画面をクリックで拡大</div>
        </div>
        {panel && <Side st={st} logs={logs} owner={owner} set={set} reload={reload} setZoom={setZoom} />}
      </div>
      {zoom && (
        <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && setZoom(null)}>
          <div className="dialog" style={{ width: 'min(1280px,100%)' }}>
            <div className="row" style={{ marginBottom: 12 }}><b className="grow">{zoom.name}（{zoom.id}）の画面 · {jstTime(zoom.at)} 更新</b>
              {owner && <button className="btn sm" onClick={() => { set({ main: st.hq.main === zoom.id ? null : zoom.id }); setZoom(null); }}><I n="tv" />{st.hq.main === zoom.id ? '大画面から外す' : '大画面に映す'}</button>}
              <button className="btn icon tonal sm" onClick={() => setZoom(null)}><I n="close" /></button></div>
            <img src={img(scr[zoom.id] || zoom)} alt="" style={{ width: '100%', borderRadius: 16, background: '#000' }} />
          </div>
        </div>)}
      {draw && <WBEditor strokes={strokes} owner={owner} me={st.me.id} onClose={() => setDraw(false)} addLocal={addLocal} reload={reload} />}
      <Toaster />
    </div>
  );
}

function Side({ st, logs, owner, set, reload, setZoom }: { st: St & { hq: HQ }; logs: Log[]; owner: boolean; set: (b: object) => void; reload: () => void; setZoom: (s: Scr) => void }) {
  const [text, setText] = useState(''); const [kind, setKind] = useState<HQLog['kind']>('fact');
  const post = async () => { if (!text.trim()) return; try { await api('hq/log', { body: { text, kind } }); setText(''); reload(); } catch (e) { toast((e as Error).message); } };
  return (
    <aside className="hqside">
      <div className="label">状況ボードに投稿</div>
      <div className="seg" style={{ alignSelf: 'flex-start' }}>{(Object.keys(KIND) as HQLog['kind'][]).map((k) => <button key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{KIND[k].l}</button>)}</div>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <input className="grow" placeholder="短く・事実ベースで" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && post()} />
        <button className="btn icon" onClick={post}><I n="send" /></button>
      </div>
      <div className="col sloglist">
        {[...logs].reverse().map((l) => <div key={l.i + '' + l.at} className={`sl ${l.kind}`}><I n={KIND[l.kind].i} size={18} /><span className="mono small">{jstTime(l.at)}</span><span className="grow"><b>{l.byName}</b> {l.text}</span></div>)}
      </div>
      <div className="label">入室中</div>
      <div className="col" style={{ gap: 6 }}>
        {st.here.map((h) => { const sc = st.screens.find((s) => s.id === h.id); return (
          <div key={h.id} className="row small" style={{ gap: 8 }}>
            <I n={h.owner ? 'shield_person' : 'smart_toy'} size={18} /><span className="grow">{h.name} <span className="mono mute">{h.id}</span></span>
            {sc && <button className="chip" onClick={() => setZoom(sc)}><I n="screen_share" size={14} />画面</button>}
          </div>); })}
      </div>
      {owner && <>
        <div className="label">本部設定</div>
        <label className="row small"><input type="checkbox" checked={st.hq.wbDraw === 'all'} onChange={(e) => set({ wbDraw: e.target.checked ? 'all' : 'owner' })} />捜査員もホワイトボードに描画可</label>
        <div className="row small">レベル <div className="seg">{([1, 2, 3] as const).map((l) => <button key={l} className={st.hq.level === l ? 'on' : ''} onClick={() => set({ level: l })}>Lv{l}</button>)}</div></div>
        {st.hq.main && <button className="btn sm tonal" onClick={() => set({ main: null })}><I n="dashboard" />大画面をダッシュボードに戻す</button>}
      </>}
    </aside>
  );
}

function WBEditor({ strokes, owner, me, onClose, addLocal, reload }: { strokes: Stroke[]; owner: boolean; me: string; onClose: () => void; addLocal: (s: Stroke) => void; reload: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [pen, setPen] = useState<{ c: 'k' | 'w'; w: number }>({ c: 'k', w: 5 });
  const cur = useRef<number[] | null>(null);
  useEffect(() => { const c = ref.current?.getContext('2d'); if (c) paint(c, strokes); }, [strokes]);
  const pt = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * WB_W, (e.clientY - r.top) / r.height * WB_H]; };
  const down = (e: React.PointerEvent) => { e.preventDefault(); ref.current!.setPointerCapture(e.pointerId); cur.current = pt(e); };
  const move = (e: React.PointerEvent) => {
    const p = cur.current; if (!p) return; const [x, y] = pt(e); const c = ref.current!.getContext('2d')!;
    c.strokeStyle = pen.c === 'w' ? '#fff' : '#000'; c.lineWidth = pen.w; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(p[p.length - 2], p[p.length - 1]); c.lineTo(x, y); c.stroke(); p.push(x, y);
  };
  const up = async () => {
    const p = cur.current; cur.current = null; if (!p) return;
    const s: Stroke = { c: pen.c, w: pen.w, p: p.map(Math.round), by: me };
    addLocal(s);
    try { await api('hq/wb', { body: s }); } catch (e) { toast((e as Error).message); }
  };
  const undo = async () => { await api('hq/wb/undo', { body: {} }).catch((e) => toast(e.message)); reload(); };
  const clear = async () => { if (!confirm('ホワイトボードを全消去しますか？')) return; await api('hq/wb/clear', { body: {} }).catch((e) => toast(e.message)); reload(); };
  const PENS: { l: string; c: 'k' | 'w'; w: number; i: string }[] = [
    { l: '細', c: 'k', w: 3, i: 'edit' }, { l: '中', c: 'k', w: 6, i: 'stylus' }, { l: '太', c: 'k', w: 14, i: 'brush' }, { l: '消しゴム', c: 'w', w: 40, i: 'ink_eraser' }];
  return (
    <div className="wbeditor">
      <div className="row">
        <b className="grow">ホワイトボード（全員にリアルタイム共有）</b>
        <div className="seg">{PENS.map((p) => <button key={p.l} className={pen.c === p.c && pen.w === p.w ? 'on' : ''} onClick={() => setPen({ c: p.c, w: p.w })}><I n={p.i} size={18} /> {p.l}</button>)}</div>
        <button className="btn sm tonal" onClick={undo}><I n="undo" />元に戻す</button>
        {owner && <button className="btn sm outline" onClick={clear}><I n="delete_sweep" />全消去</button>}
        <button className="btn sm" onClick={onClose}><I n="check" />完了</button>
      </div>
      <canvas ref={ref} width={WB_W} height={WB_H} className="wbdraw" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
    </div>
  );
}
