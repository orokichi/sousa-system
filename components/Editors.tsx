'use client';
import { I } from './ui';
import type { Perms, Role, Rule } from '@/lib/types';
import { DEFAULT_PERMS } from '@/lib/types';
export const PERM_LABEL: Record<keyof Perms, string> = {
  submit: '資料の提出・アップロード', share: '他の捜査員との資料共有', viewTeam: 'チーム公開資料の閲覧', roster: '捜査員名簿の閲覧', leave: '一時休暇の登録',
};
const rid = () => Math.random().toString(36).slice(2, 10);
export function RolesEditor({ roles, onChange }: { roles: Role[]; onChange: (r: Role[]) => void }) {
  const up = (i: number, p: Partial<Role>) => onChange(roles.map((r, j) => (j === i ? { ...r, ...p } : r)));
  return (
    <div className="col" style={{ gap: 14 }}>
      {roles.map((r, i) => (
        <div key={r.id} className="card col" style={{ gap: 12 }}>
          <div className="row">
            <input className="grow" style={{ fontWeight: 800, fontSize: 18, maxWidth: 320 }} value={r.name} onChange={(e) => up(i, { name: e.target.value })} placeholder="役職名（例: 主任捜査官）" />
            <input className="grow" value={r.desc} onChange={(e) => up(i, { desc: e.target.value })} placeholder="役割の説明" />
            <button className="btn icon tonal" disabled={roles.length <= 1} onClick={() => onChange(roles.filter((_, j) => j !== i))} title="削除"><I n="delete" /></button>
          </div>
          <div className="row" style={{ gap: 8 }}>
            {(Object.keys(PERM_LABEL) as (keyof Perms)[]).map((k) => (
              <button key={k} className={`chip ${r.perms[k] ? 'on' : ''}`} onClick={() => up(i, { perms: { ...r.perms, [k]: !r.perms[k] } })}>
                <I n={r.perms[k] ? 'check' : 'block'} size={16} />{PERM_LABEL[k]}</button>
            ))}
          </div>
        </div>
      ))}
      <button className="btn tonal" style={{ alignSelf: 'flex-start' }} onClick={() => onChange([...roles, { id: rid(), name: '新しい役職', desc: '', perms: { ...DEFAULT_PERMS } }])}><I n="add" />役職を追加</button>
    </div>
  );
}
export function RulesEditor({ rules, onChange }: { rules: Rule[]; onChange: (r: Rule[]) => void }) {
  return (
    <div className="col" style={{ gap: 10 }}>
      {rules.map((r, i) => (
        <div key={r.id} className="row" style={{ alignItems: 'flex-start' }}>
          <div className="shape" style={{ width: 40, height: 40, borderRadius: 14, fontWeight: 900 }}>{i + 1}</div>
          <textarea className="grow" style={{ minHeight: 44 }} value={r.text} onChange={(e) => onChange(rules.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} placeholder="例: 推測と事実を必ず区別して報告すること。" />
          <button className="btn icon tonal" onClick={() => onChange(rules.filter((_, j) => j !== i))}><I n="close" /></button>
        </div>
      ))}
      <button className="btn tonal" style={{ alignSelf: 'flex-start' }} onClick={() => onChange([...rules, { id: rid(), text: '' }])}><I n="add" />規則を追加</button>
    </div>
  );
}
export const DEFAULT_ROLES: Role[] = [
  { id: 'lead', name: '主任捜査官', desc: '捜査の指揮と資料の取りまとめ', perms: { ...DEFAULT_PERMS } },
  { id: 'agent', name: '捜査員', desc: '考察・資料収集を担当', perms: { ...DEFAULT_PERMS } },
  { id: 'trainee', name: '見習い捜査員', desc: 'オーナーへの提出のみ', perms: { submit: true, share: false, viewTeam: true, roster: false, leave: true } },
];
