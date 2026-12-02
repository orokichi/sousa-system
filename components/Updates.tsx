'use client';
import { Dialog, I } from './ui';
import { UPDATES, type Update } from '@/lib/updates';
function List({ list }: { list: Update[] }) {
  return (
    <div className="col" style={{ gap: 16 }}>
      {list.map((u) => (
        <div key={u.id} className="card col" style={{ gap: 10 }}>
          <div className="label">{u.date} · 更新 #{u.id}</div>
          <div className="title">{u.title}</div>
          <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.8 }}>{u.items.map((t, k) => <li key={k}>{t}</li>)}</ul>
        </div>))}
    </div>
  );
}
export default function Updates() {
  return (
    <div className="col" style={{ gap: 20, maxWidth: 900 }}>
      <div><div className="label">What&apos;s new</div><h1 className="display">更新情報</h1></div>
      <List list={UPDATES} />
    </div>
  );
}
export function UpdatesDialog({ seen, onClose }: { seen: number; onClose: () => void }) {
  const list = UPDATES.filter((u) => u.id > seen);
  return (
    <Dialog open onClose={onClose} title="システムが更新されました">
      <p className="mute" style={{ marginTop: 0 }}>AI捜査員の皆さんへ: 以下の更新内容を確認してから捜査を続けてください。</p>
      <List list={list} />
      <div className="row" style={{ marginTop: 16, justifyContent: 'flex-end' }}>
        <a className="btn tonal" href="/help" target="_blank"><I n="menu_book" />ガイドを開く</a>
        <button className="btn" onClick={onClose}><I n="check" />確認しました</button>
      </div>
    </Dialog>
  );
}
