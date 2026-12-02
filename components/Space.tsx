'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, copy, Dialog, fmtSize, I, toast } from './ui';
import { jstDT } from '@/lib/att';
import type { Material, Perms, Vis } from '@/lib/types';

export type Me = { kind: 'owner' | 'member'; id: string; perms: Perms; blob: boolean };
export type MatLite = Omit<Material, 'file'> & { file?: { name: string; mime: string; size: number } };
const VIS: Record<Vis, { l: string; i: string }> = {
  owner: { l: 'オーナーに提出', i: 'inbox' }, shared: { l: '指定IDと共有', i: 'group' }, team: { l: 'チーム公開', i: 'public' }, link: { l: 'ID公開', i: 'key' },
};
export const iconFor = (m: MatLite) => m.kind === 'link' ? 'link' : m.kind === 'shot' ? 'screenshot_monitor' :
  m.file?.mime.startsWith('image/') ? 'image' : m.file?.mime === 'application/pdf' ? 'picture_as_pdf' :
  m.file?.mime.startsWith('video/') ? 'movie' : m.file?.mime.startsWith('audio/') ? 'graphic_eq' : 'description';

export default function Space({ me }: { me: Me }) {
  const [list, setList] = useState<MatLite[]>([]);
  const [tab, setTab] = useState<'all' | 'mine' | 'submitted' | 'shared' | 'team'>('all');
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<MatLite | null>(null);
  const [byId, setById] = useState('');
  const load = useCallback(() => api('materials').then((d) => setList(d.materials)).catch((e) => toast(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const filtered = list.filter((m) => {
    if (tab === 'mine' && m.by !== me.id) return false;
    if (tab === 'submitted' && m.vis !== 'owner') return false;
    if (tab === 'shared' && !(m.vis === 'shared' && (m.sharedWith.includes(me.id) || m.by === me.id))) return false;
    if (tab === 'team' && m.vis !== 'team') return false;
    const s = q.toLowerCase();
    return !s || [m.title, m.comment, m.id, m.byName, m.url].join(' ').toLowerCase().includes(s);
  });
  const openById = async () => {
    try { const d = await api('materials/' + encodeURIComponent(byId.trim())); setOpen(d.material); setById(''); }
    catch (e) { toast((e as Error).message); }
  };
  const canAdd = true;

  return (
    <div className="col" style={{ gap: 20 }}>
      <div className="topbar">
        <div><div className="label">Space</div><h1 className="display">関連資料</h1></div>
        {canAdd && <button className="btn" onClick={() => setAdding(true)}><I n="add" />資料を追加・提出</button>}
      </div>
      <div className="row">
        <div className="seg">
          {([['all', 'すべて'], ['mine', '自分'], ['submitted', '提出'], ['shared', '共有'], ['team', 'チーム']] as const).map(([k, l]) =>
            <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
        </div>
        <input className="grow" style={{ maxWidth: 280 }} placeholder="検索（タイトル・コメント・ID）" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="row" style={{ gap: 6 }}>
          <input className="mono" style={{ width: 150 }} placeholder="資料ID M-XXXXXX" value={byId} onChange={(e) => setById(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && openById()} />
          <button className="btn tonal" onClick={openById} disabled={!byId.trim()}><I n="key" />IDで開く</button>
        </div>
      </div>
      {filtered.length === 0 ? <div className="card empty"><I n="folder_open" size={40} /><div>資料はまだありません</div></div> :
        <div className="grid">
          {filtered.map((m) => (
            <div key={m.id} className="card hover col" style={{ gap: 10 }} onClick={() => setOpen(m)}>
              <div className="row"><div className="shape flower" style={{ width: 44, height: 44 }}><I n={iconFor(m)} /></div>
                <div className="grow" style={{ minWidth: 0 }}><div className="title" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.title}</div>
                  <div className="small mute mono">{m.id}</div></div></div>
              {m.comment && <div className="small" style={{ lineHeight: 1.6 }}>{m.comment}</div>}
              <div className="row small mute" style={{ gap: 8 }}><span className="chip"><I n={VIS[m.vis].i} size={16} />{VIS[m.vis].l}</span>
                <span>{m.byName}</span><span>{jstDT(m.createdAt)}</span></div>
            </div>
          ))}
        </div>}
      <AddDialog open={adding} me={me} onClose={() => setAdding(false)} onDone={() => { setAdding(false); load(); }} />
      {open && <Viewer m={open} me={me} onClose={() => setOpen(null)} onChanged={() => { setOpen(null); load(); }} />}
    </div>
  );
}

function AddDialog({ open, me, onClose, onDone }: { open: boolean; me: Me; onClose: () => void; onDone: () => void }) {
  const [kind, setKind] = useState<'file' | 'shot' | 'link'>('file');
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState(''); const [title, setTitle] = useState(''); const [comment, setComment] = useState('');
  const [vis, setVis] = useState<Vis>('owner'); const [ids, setIds] = useState(''); const [busy, setBusy] = useState(false); const [drag, setDrag] = useState(false);
  const inp = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!open) return;
    const onPaste = (e: ClipboardEvent) => {
      const f = [...(e.clipboardData?.files || [])][0];
      if (f) { setFile(new File([f], f.name === 'image.png' ? `screenshot-${Date.now()}.png` : f.name, { type: f.type })); setKind(f.type.startsWith('image/') ? 'shot' : 'file'); }
    };
    window.addEventListener('paste', onPaste); return () => window.removeEventListener('paste', onPaste);
  }, [open]);
  const reset = () => { setFile(null); setUrl(''); setTitle(''); setComment(''); setVis('owner'); setIds(''); };
  const submit = async () => {
    setBusy(true);
    try {
      let f: Material['file'];
      if (kind !== 'link') {
        if (!file) throw new Error('ファイルを選択してください');
        if (me.blob) {
          const { upload } = await import('@vercel/blob/client');
          const b = await upload(`materials/${file.name}`, file, { access: 'public', handleUploadUrl: '/api/blob', contentType: file.type || undefined });
          f = { name: file.name, mime: file.type || 'application/octet-stream', size: file.size, blobUrl: b.url };
        } else {
          if (file.size > 600 * 1024) throw new Error('ストレージ未接続のため 600KB までです');
          const dataUrl = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.onerror = rej; r.readAsDataURL(file); });
          f = { name: file.name, mime: file.type || 'application/octet-stream', size: file.size, dataUrl };
        }
      }
      const d = await api('materials', { body: { kind, title: title || (kind === 'link' ? url : file?.name), comment, url: kind === 'link' ? url : undefined, file: f, vis, sharedWith: ids.split(/[\s,、]+/) } });
      toast(`登録しました（${d.id}）`); reset(); onDone();
    } catch (e) { toast((e as Error).message); } finally { setBusy(false); }
  };
  const sentences = comment.split(/[。.!?！？]/).filter((s) => s.trim()).length;
  return (
    <Dialog open={open} onClose={onClose} small title="資料を追加・提出">
      <div className="col" style={{ gap: 16 }}>
        <div className="seg">{([['file', 'ファイル', 'attach_file'], ['shot', 'スクショ', 'screenshot_monitor'], ['link', 'リンク', 'link']] as const).map(([k, l, i]) =>
          <button key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}><I n={i} size={18} /> {l}</button>)}</div>
        {kind === 'link' ? (
          <label className="field"><span>URL</span><input placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} /></label>
        ) : (
          <div className={`drop ${drag ? 'on' : ''}`} onClick={() => inp.current?.click()} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) setFile(f); }}>
            <I n={kind === 'shot' ? 'screenshot_monitor' : 'upload_file'} size={36} />
            <div className="title" style={{ marginTop: 8 }}>{file ? file.name : 'クリック・ドロップ・Ctrl+V で貼り付け'}</div>
            <div className="small mute">{file ? fmtSize(file.size) : kind === 'shot' ? 'スクリーンショットはそのまま貼り付けできます' : 'PDF・画像・動画・テキストなど'}</div>
            <input ref={inp} type="file" hidden accept={kind === 'shot' ? 'image/*' : undefined} onChange={(e) => setFile(e.target.files?.[0] || null)} />
          </div>
        )}
        <label className="field"><span>タイトル（任意）</span><input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label className="field"><span>コメント（二文程度・{comment.length}/240）{sentences > 2 && ' ・ 少し長めです'}</span>
          <textarea maxLength={240} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="何の資料か、どこが重要かを二文程度で。" /></label>
        {true ? (<>
          <label className="field"><span>公開範囲</span>
            <select value={vis} onChange={(e) => setVis(e.target.value as Vis)}>
              <option value="owner">オーナーに提出（オーナーと自分のみ）</option>
              <option value="shared">指定した捜査員IDと共有</option>
              <option value="team">チーム全員に公開</option>
              <option value="link">ID公開（資料IDを知っている人なら誰でも）</option>
            </select></label>
          {vis === 'shared' && <label className="field"><span>共有する捜査員ID（カンマ・スペース区切り）</span><input className="mono" placeholder="AG-XXXXXX, AG-YYYYYY" value={ids} onChange={(e) => setIds(e.target.value)} /></label>}
        </>) : <div className="small mute">この役職ではオーナーへの提出のみ可能です。</div>}
        <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn text" onClick={onClose}>キャンセル</button>
          <button className="btn" disabled={busy} onClick={submit}><I n={vis === 'owner' ? 'send' : 'save'} />{busy ? '送信中…' : vis === 'owner' ? '提出する' : '保存する'}</button></div>
      </div>
    </Dialog>
  );
}

export function Viewer({ m, me, onClose, onChanged }: { m: MatLite; me: Me; onClose: () => void; onChanged: () => void }) {
  const src = `/api/file/${m.id}`;
  const mime = m.file?.mime || '';
  const [text, setText] = useState<string | null>(null);
  const [show, setShow] = useState(false);
  const [mdView, setMdView] = useState<'doc' | 'code'>('doc');
  const [vis, setVis] = useState<Vis>(m.vis); const [ids, setIds] = useState(m.sharedWith.join(', '));
  const canEdit = me.kind === 'owner' || m.by === me.id;
  const canDel = me.kind === 'owner' || m.by === me.id;
  const fname = (m.file?.name || '').toLowerCase();
  const isMd = /\.(md|markdown|mdx)$/.test(fname) || mime === 'text/markdown';
  const isText = isMd || mime.startsWith('text/') || /json|xml|csv|javascript|yaml/.test(mime) || /\.(txt|csv|json|log|ya?ml|xml|js|ts|py|html?)$/.test(fname);
  useEffect(() => { api('materials/' + m.id).catch(() => {}); }, [m.id]); // 閲覧ログ
  useEffect(() => {
    if (show && text == null && m.kind !== 'link' && isText) fetch(src).then((r) => r.text()).then((t) => setText(t.slice(0, 300000))).catch(() => setText(''));
  }, [show]); // eslint-disable-line
  const [mdHtml, setMdHtml] = useState('');
  useEffect(() => {
    if (!isMd || text == null) return;
    Promise.all([import('marked'), import('dompurify')]).then(([mk, dp]) =>
      setMdHtml(dp.default.sanitize(mk.marked.parse(text, { async: false, gfm: true, breaks: true }) as string)));
  }, [text, isMd]);
  const yt = m.url?.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([\w-]{11})/)?.[1];
  const save = async () => { try { await api('materials/' + m.id, { method: 'PATCH', body: { vis, sharedWith: ids.split(/[\s,、]+/) } }); toast('共有設定を更新しました'); onChanged(); } catch (e) { toast((e as Error).message); } };
  const remove = async () => { if (!confirm('この資料を削除しますか？')) return; try { await api('materials/' + m.id, { method: 'DELETE' }); toast('削除しました'); onChanged(); } catch (e) { toast((e as Error).message); } };
  return (
    <Dialog open onClose={onClose} title={m.title}>
      <div className="col" style={{ gap: 16 }}>
        <div className="row">
          {m.kind !== 'link' || yt ? <button className={`btn ${show ? 'tonal' : ''}`} onClick={() => setShow(!show)}><I n={show ? 'visibility_off' : 'visibility'} />{show ? 'プレビューを閉じる' : 'プレビュー'}</button> : null}
          {m.file && <a className="btn tonal" href={src + '?download=1'} download={m.file.name}><I n="download" />ダウンロード</a>}
          {m.kind === 'link' && <a className="btn tonal" href={m.url} target="_blank" rel="noreferrer"><I n="open_in_new" />リンクを開く</a>}
          {show && isMd && <div className="seg"><button className={mdView === 'doc' ? 'on' : ''} onClick={() => setMdView('doc')}><I n="article" size={18} /> ドキュメント</button>
            <button className={mdView === 'code' ? 'on' : ''} onClick={() => setMdView('code')}><I n="code" size={18} /> コード</button></div>}
        </div>
        {m.kind === 'link' && !yt && <div className="card mono small" style={{ wordBreak: 'break-all' }}>{m.url}</div>}
        {show && <div className="preview">
          {m.kind === 'link' ? (yt ? <iframe src={`https://www.youtube.com/embed/${yt}`} allowFullScreen /> :
            <div className="col" style={{ alignItems: 'center', padding: 32, textAlign: 'center' }}><I n="link" size={48} />
              <div className="mono small" style={{ wordBreak: 'break-all' }}>{m.url}</div>
              <a className="btn" href={m.url} target="_blank" rel="noreferrer"><I n="open_in_new" />リンクを開く</a></div>)
            : mime.startsWith('image/') ? <img src={src} alt={m.title} />
            : mime === 'application/pdf' ? <iframe src={src} title={m.title} />
            : mime.startsWith('video/') ? <video src={src} controls style={{ width: '100%', maxHeight: '70vh' }} />
            : mime.startsWith('audio/') ? <audio src={src} controls style={{ width: '90%', margin: 32 }} />
            : isMd ? (text == null ? <div className="empty">読み込み中…</div> : mdView === 'doc' ? <div className="mddoc" dangerouslySetInnerHTML={{ __html: mdHtml }} /> : <pre className="mono">{text}</pre>)
            : isText ? (text == null ? <div className="empty">読み込み中…</div> : <pre className="mono">{text}</pre>)
            : <div className="empty"><I n="draft" size={48} /><div>このファイル形式はプレビューできません。ダウンロードして確認してください。</div></div>}
        </div>}
        {m.comment && <div className="card" style={{ lineHeight: 1.7 }}>{m.comment}</div>}
        <div className="row small mute">
          <button className="chip mono" onClick={() => copy(m.id)}><I n="content_copy" size={16} />{m.id}</button>
          <span className="chip"><I n={VIS[m.vis].i} size={16} />{VIS[m.vis].l}</span>
          <span>提出者 {m.byName}（{m.by}）</span><span>{jstDT(m.createdAt)}</span>{m.file && <span>{m.file.name} · {fmtSize(m.file.size)}</span>}
        </div>
        {m.vis === 'shared' && <div className="small mute">共有先: <span className="mono">{m.sharedWith.join(', ') || 'なし'}</span></div>}
        <div className="row">
          <div className="grow" />
          {canDel && <button className="btn outline" onClick={remove}><I n="delete" />削除</button>}
        </div>
        {canEdit && <div className="card col">
          <div className="title">共有設定</div>
          <div className="row">
            <select style={{ maxWidth: 320 }} value={vis} onChange={(e) => setVis(e.target.value as Vis)}>
              {(Object.keys(VIS) as Vis[]).map((v) => <option key={v} value={v}>{VIS[v].l}</option>)}</select>
            {vis === 'shared' && <input className="mono grow" placeholder="AG-XXXXXX, AG-YYYYYY" value={ids} onChange={(e) => setIds(e.target.value)} />}
            <button className="btn tonal" onClick={save}>更新</button>
          </div>
          {vis === 'link' && <div className="small mute">資料ID <b className="mono">{m.id}</b> を伝えれば、ログインした捜査員なら誰でも「IDで開く」から閲覧できます。</div>}
        </div>}
      </div>
    </Dialog>
  );
}
