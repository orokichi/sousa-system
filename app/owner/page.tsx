'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, copy, Dialog, downloadText, I, Shell, toast, useNow } from '@/components/ui';
import dynamic from 'next/dynamic';
const Space = dynamic(() => import('@/components/Space'));
const Chat = dynamic(() => import('@/components/Chat'));
import { RolesEditor, RulesEditor } from '@/components/Editors';
import { credsTxt, rosterTxt } from '@/components/txt';
import { ATT_LABEL, fmtDur, jstDate, jstDT, jstTime, shifts, STATUS_LABEL, summarize, type Shift, type Status } from '@/lib/att';
import type { Activity, AttEvent, Leave, Role, Rule } from '@/lib/types';
import { DEFAULT_PERMS } from '@/lib/types';

type Mem = { id: string; name: string; roleId: string; title: string; active: boolean; createdAt: number; note: string; url: string; status: Status };
type TeamT = { name: string; ownerName: string; rules: Rule[]; roles: Role[]; createdAt: number };
type Cred = { id: string; name: string; roleId: string; password: string; url: string };

export default function Owner() {
  const r = useRouter();
  const [cur, setCur] = useState('dash');
  const [team, setTeam] = useState<TeamT | null>(null);
  const [members, setMembers] = useState<Mem[]>([]);
  const [info, setInfo] = useState<{ blob: boolean; redis: boolean }>({ blob: false, redis: false });
  const load = useCallback(async () => {
    try {
      const [t, m, s] = await Promise.all([api('team'), api('members'), api('state')]);
      setTeam(t.team); setMembers(m.members); setInfo({ blob: s.blob, redis: s.redis });
    } catch { r.replace('/login'); }
  }, [r]);
  useEffect(() => { load(); }, [load]);
  if (!team) return null;
  const roleName = (id: string) => team.roles.find((x) => x.id === id)?.name || '—';
  const nav = [
    { key: 'dash', label: 'ホーム', icon: 'dashboard' }, { key: 'members', label: '捜査員', icon: 'badge' }, { key: 'att', label: '勤怠', icon: 'schedule' }, { key: 'chat', label: 'チャット', icon: 'forum' }, { key: 'hq', label: '本部', icon: 'emergency_home' },
    { key: 'leave', label: '休暇', icon: 'beach_access' }, { key: 'space', label: 'スペース', icon: 'folder_shared' }, { key: 'activity', label: '動き', icon: 'timeline' },
    { key: 'roles', label: '権限', icon: 'admin_panel_settings' }, { key: 'rules', label: '規則', icon: 'gavel' }, { key: 'settings', label: '設定', icon: 'settings' },
  ];
  return (
    <Shell nav={nav} cur={cur} setCur={(k) => (k === 'hq' ? r.push('/hq') : setCur(k))} onLogout={() => api('logout', { body: {} }).then(() => r.replace('/login'))}>
      {cur === 'dash' && <Dash team={team} members={members} roleName={roleName} go={setCur} />}
      {cur === 'members' && <Members team={team} members={members} roleName={roleName} reload={load} />}
      {cur === 'att' && <AttView members={members} />}
      {cur === 'leave' && <LeavesView members={members} />}
      {cur === 'chat' && <Chat me={{ kind: 'owner', id: 'OWNER', perms: DEFAULT_PERMS, blob: info.blob }} />}
      {cur === 'space' && <Space me={{ kind: 'owner', id: 'OWNER', perms: DEFAULT_PERMS, blob: info.blob }} />}
      {cur === 'activity' && <ActivityView members={members} />}
      {cur === 'roles' && <RolesView team={team} reload={load} />}
      {cur === 'rules' && <RulesView team={team} reload={load} />}
      {cur === 'settings' && <Settings team={team} info={info} reload={load} />}
    </Shell>
  );
}

const H = ({ k, t, children }: { k: string; t: string; children?: React.ReactNode }) => (
  <div className="topbar"><div><div className="label">{k}</div><h1 className="display">{t}</h1></div>{children && <div className="row">{children}</div>}</div>
);

function Dash({ team, members, roleName, go }: { team: TeamT; members: Mem[]; roleName: (id: string) => string; go: (k: string) => void }) {
  const [act, setAct] = useState<Activity[]>([]);
  const [leaves, setLeaves] = useState<Leave[]>([]);
  useEffect(() => { api('activity').then((d) => setAct(d.activity.slice(0, 12))); api('leaves').then((d) => setLeaves(d.leaves)); }, []);
  const active = members.filter((m) => m.active);
  const cnt = (s: Status) => active.filter((m) => m.status === s).length;
  const today = jstDate(Date.now());
  const onLeave = leaves.filter((l) => !l.cancelled && l.from <= today && today <= l.to);
  return (
    <div className="col" style={{ gap: 20 }}>
      <H k={`Owner · ${team.ownerName}`} t={team.name} />
      <div className="grid">
        {(['working', 'break', 'off'] as Status[]).map((s, i) => (
          <div key={s} className={`card ${i === 0 ? 'inv' : ''}`} style={{ borderRadius: i === 0 ? 40 : 24 }}><div className="label">{STATUS_LABEL[s]}</div>
            <div className="display">{cnt(s)}<span className="title"> / {active.length}</span></div></div>))}
        <div className="card"><div className="label">本日の一時休暇</div><div className="display">{onLeave.length}</div></div>
      </div>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(340px,1fr))' }}>
        <div className="card col"><div className="row"><div className="title grow">捜査員の状態</div><button className="btn sm text" onClick={() => go('members')}>すべて<I n="chevron_right" /></button></div>
          {active.map((m) => <div key={m.id} className="row"><span className={`chip dot ${m.status}`}>{STATUS_LABEL[m.status]}</span><span className="grow">{m.name}</span><span className="small mute">{roleName(m.roleId)}</span><span className="small mono mute">{m.id}</span></div>)}
        </div>
        <div className="card col"><div className="row"><div className="title grow">最新の動き</div><button className="btn sm text" onClick={() => go('activity')}>すべて<I n="chevron_right" /></button></div>
          {act.length === 0 && <div className="mute">まだありません</div>}
          {act.map((a, i) => <div key={i} className="row small"><span className="mono mute">{jstDT(a.at).slice(5)}</span><b>{a.name}</b><span>{a.act}</span><span className="mute" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1, minWidth: 0 }}>{a.detail}</span></div>)}
        </div>
      </div>
    </div>
  );
}

function Members({ team, members, roleName, reload }: { team: TeamT; members: Mem[]; roleName: (id: string) => string; reload: () => void }) {
  const [edit, setEdit] = useState<Mem | null>(null);
  const [adding, setAdding] = useState(false);
  const [newCreds, setNewCreds] = useState<Cred[] | null>(null);
  const [pwShow, setPwShow] = useState<{ id: string; name: string; password: string } | null>(null);
  const reissue = async (m: Mem, what: 'password' | 'url') => {
    if (!confirm(what === 'password' ? `${m.name} のパスワードを再発行しますか？（旧パスワードは無効になります）` : `${m.name} の専用URLを再発行しますか？（旧URLは無効になります）`)) return;
    try { const d = await api(`members/${m.id}/reissue`, { body: { what } }); if (what === 'password') setPwShow({ id: m.id, name: m.name, password: d.password }); else { copy(d.url); reload(); } }
    catch (e) { toast((e as Error).message); }
  };
  const act = members.filter((m) => m.active);
  return (
    <div className="col" style={{ gap: 20 }}>
      <H k="Investigators" t="捜査員">
        <button className="btn tonal" onClick={() => downloadText(`${team.name}_捜査員ID一覧.txt`, rosterTxt(team.name, act.map((m) => ({ ...m, role: roleName(m.roleId) }))))}><I n="download" />ID一覧.txt</button>
        <button className="btn tonal" onClick={() => downloadText(`${team.name}_ログインURL_取扱注意.txt`, credsTxt(team.name, act))}><I n="link" />URL一覧.txt</button>
        <button className="btn" onClick={() => setAdding(true)}><I n="person_add" />追加</button>
      </H>
      <div className="card tablewrap" style={{ padding: 0 }}><table>
        <thead><tr><th>ID</th><th>名前</th><th>役職</th><th>肩書</th><th>状態</th><th>専用URL</th><th></th></tr></thead>
        <tbody>{members.map((m) => (
          <tr key={m.id} style={{ opacity: m.active ? 1 : .4 }}>
            <td><button className="chip mono" onClick={() => copy(m.id)}>{m.id}</button></td><td><b>{m.name}</b>{m.note && <div className="small mute">{m.note}</div>}</td>
            <td>{roleName(m.roleId)}</td><td>{m.title}</td><td>{m.active ? <span className={`chip dot ${m.status}`}>{STATUS_LABEL[m.status]}</span> : <span className="chip">無効</span>}</td>
            <td><div className="row" style={{ gap: 4, flexWrap: 'nowrap' }}><button className="btn sm tonal" onClick={() => copy(m.url)}><I n="content_copy" size={16} />コピー</button>
              <button className="btn icon sm text" title="URL再発行" onClick={() => reissue(m, 'url')}><I n="autorenew" size={18} /></button></div></td>
            <td><div className="row" style={{ gap: 4, flexWrap: 'nowrap' }}><button className="btn icon sm tonal" title="編集" onClick={() => setEdit(m)}><I n="edit" size={18} /></button>
              <button className="btn icon sm tonal" title="パスワード再発行" onClick={() => reissue(m, 'password')}><I n="key" size={18} /></button></div></td>
          </tr>))}</tbody></table></div>
      {edit && <EditMember m={edit} roles={team.roles} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
      <AddMembers open={adding} roles={team.roles} onClose={() => setAdding(false)} onDone={(c) => { setAdding(false); setNewCreds(c); reload(); }} />
      <Dialog open={!!newCreds} onClose={() => setNewCreds(null)} title="追加した捜査員">
        {newCreds && <div className="col"><div className="small mute">パスワードはこの画面でのみ表示されます。</div>
          <div className="row"><button className="btn tonal" onClick={() => downloadText(`${team.name}_追加ID.txt`, rosterTxt(team.name, newCreds.map((c) => ({ ...c, role: roleName(c.roleId) }))))}><I n="download" />ID一覧.txt</button>
            <button className="btn tonal" onClick={() => downloadText(`${team.name}_追加認証情報_取扱注意.txt`, credsTxt(team.name, newCreds))}><I n="lock" />パスワード・URL.txt</button></div>
          <div className="tablewrap"><table><tbody>{newCreds.map((c) => <tr key={c.id}><td className="mono">{c.id}</td><td>{c.name}</td>
            <td><button className="chip mono" onClick={() => copy(c.password)}>{c.password}</button></td><td><button className="btn sm tonal" onClick={() => copy(c.url)}>URL</button></td></tr>)}</tbody></table></div></div>}
      </Dialog>
      <Dialog small open={!!pwShow} onClose={() => setPwShow(null)} title="新しいパスワード">
        {pwShow && <div className="col"><div>{pwShow.name}（<span className="mono">{pwShow.id}</span>）</div>
          <button className="btn tonal mono" style={{ height: 64, fontSize: 22 }} onClick={() => copy(pwShow.password)}>{pwShow.password}</button>
          <div className="small mute">この画面を閉じると再表示できません。</div></div>}
      </Dialog>
    </div>
  );
}

function EditMember({ m, roles, onClose, onSaved }: { m: Mem; roles: Role[]; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: m.name, roleId: m.roleId, title: m.title, note: m.note, active: m.active });
  const save = async () => { try { await api('members/' + m.id, { method: 'PATCH', body: f }); toast('保存しました'); onSaved(); } catch (e) { toast((e as Error).message); } };
  return (
    <Dialog small open onClose={onClose} title={`編集 · ${m.id}`}>
      <div className="col" style={{ gap: 14 }}>
        <label className="field"><span>捜査員名</span><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label className="field"><span>役職</span><select value={f.roleId} onChange={(e) => setF({ ...f, roleId: e.target.value })}>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
        <label className="field"><span>肩書（個別の呼び名・任意）</span><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="例: 暗号解析担当" /></label>
        <label className="field"><span>オーナー用メモ</span><textarea value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
        <label className="row"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />アカウント有効（オフにするとログイン不可）</label>
        <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn text" onClick={onClose}>キャンセル</button><button className="btn" onClick={save}>保存</button></div>
      </div>
    </Dialog>
  );
}

function AddMembers({ open, roles, onClose, onDone }: { open: boolean; roles: Role[]; onClose: () => void; onDone: (c: Cred[]) => void }) {
  const [name, setName] = useState('捜査員'); const [roleId, setRoleId] = useState(roles[0]?.id || ''); const [count, setCount] = useState(1);
  const add = async () => { try { const d = await api('members', { body: { name, roleId, count } }); onDone(d.creds); } catch (e) { toast((e as Error).message); } };
  return (
    <Dialog small open={open} onClose={onClose} title="捜査員を追加">
      <div className="col" style={{ gap: 14 }}>
        <label className="field"><span>名前（複数のときは末尾に番号）</span><input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field"><span>役職</span><select value={roleId} onChange={(e) => setRoleId(e.target.value)}>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
        <label className="field"><span>人数</span><input type="number" min={1} max={50} value={count} onChange={(e) => setCount(Number(e.target.value) || 1)} /></label>
        <button className="btn" onClick={add}><I n="person_add" />ID・パスワードを自動生成して追加</button>
      </div>
    </Dialog>
  );
}

// ---------------- attendance ----------------
function monthDays(ym: string) { const [y, m] = ym.split('-').map(Number); const n = new Date(y, m, 0).getDate(); return Array.from({ length: n }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`); }
function leaveDays(ls: Leave[], memberId: string, days: string[]) { return days.filter((d) => ls.some((l) => !l.cancelled && l.memberId === memberId && l.from <= d && d <= l.to)); }
const hours = (ms: number) => (ms / 3600e3).toFixed(1);

function AttView({ members }: { members: Mem[] }) {
  const now = useNow(30000);
  const [mode, setMode] = useState<'person' | 'month' | 'year'>('person');
  const [ev, setEv] = useState<Record<string, AttEvent[]>>({});
  const [leaves, setLeaves] = useState<Leave[]>([]);
  const [ym, setYm] = useState(jstDate(Date.now()).slice(0, 7));
  const [year, setYear] = useState(jstDate(Date.now()).slice(0, 4));
  const [mid, setMid] = useState(members[0]?.id || '');
  const [raw, setRaw] = useState(false);
  useEffect(() => { api('attendance').then((d) => setEv(d.events)); api('leaves').then((d) => setLeaves(d.leaves)); }, []);
  const sh = useMemo(() => Object.fromEntries(Object.entries(ev).map(([k, v]) => [k, shifts(v, now)])), [ev, now]) as Record<string, Shift[]>;
  const days = monthDays(ym);
  const name = (id: string) => members.find((m) => m.id === id)?.name || id;

  const exportCsv = () => {
    const rows = [['ID', '名前', '日付', '開始', '終了', '休憩(分)', '実働(分)']];
    for (const m of members) for (const s of (sh[m.id] || []).filter((s) => s.day.startsWith(ym)))
      rows.push([m.id, m.name, s.day, jstTime(s.start), s.end ? jstTime(s.end) : '', String(Math.round(s.breakMs / 6e4)), String(Math.round(s.workMs / 6e4))]);
    downloadText(`勤怠_${ym}.csv`, rows.map((r) => r.map((c) => `"${c}"`).join(',')).join('\r\n'), 'text/csv');
  };
  return (
    <div className="col" style={{ gap: 20 }}>
      <H k="Attendance" t="勤怠"><button className="btn tonal" onClick={exportCsv}><I n="table_view" />{ym} をCSV出力</button></H>
      <div className="row">
        <div className="seg">{([['person', '個人'], ['month', '月'], ['year', '年']] as const).map(([k, l]) => <button key={k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}>{l}</button>)}</div>
        {mode === 'person' && <select style={{ maxWidth: 260 }} value={mid} onChange={(e) => setMid(e.target.value)}>{members.map((m) => <option key={m.id} value={m.id}>{m.name}（{m.id}）</option>)}</select>}
        {mode !== 'year' ? <input type="month" style={{ maxWidth: 200 }} value={ym} onChange={(e) => setYm(e.target.value)} />
          : <input type="number" style={{ maxWidth: 140 }} value={year} onChange={(e) => setYear(e.target.value)} />}
        {mode === 'person' && <label className="row small"><input type="checkbox" checked={raw} onChange={(e) => setRaw(e.target.checked)} />打刻ログを表示</label>}
      </div>

      {mode === 'person' && (() => {
        const mine = (sh[mid] || []).filter((s) => s.day.startsWith(ym));
        const sum = summarize(mine); const lv = leaveDays(leaves, mid, days);
        return <>
          <div className="grid">
            <div className="card inv" style={{ borderRadius: 40 }}><div className="label">実働合計</div><div className="display">{fmtDur(sum.work)}</div></div>
            <div className="card"><div className="label">出勤日数</div><div className="display">{sum.days}</div></div>
            <div className="card"><div className="label">休憩合計</div><div className="display">{fmtDur(sum.brk)}</div></div>
            <div className="card"><div className="label">休暇日数</div><div className="display">{lv.length}</div></div>
          </div>
          {raw ? <div className="card tablewrap"><table><thead><tr><th>日時</th><th>打刻</th></tr></thead><tbody>
            {(ev[mid] || []).filter((e) => jstDate(e.at).startsWith(ym)).map((e, i) => <tr key={i}><td className="mono">{jstDT(e.at)}</td><td>{ATT_LABEL[e.t]}</td></tr>)}</tbody></table></div>
          : <div className="card tablewrap"><table><thead><tr><th>日付</th><th>開始</th><th>終了</th><th>休憩</th><th>休憩の内訳</th><th>実働</th><th>休暇</th></tr></thead><tbody>
            {days.map((d) => { const ss = mine.filter((s) => s.day === d); const isLv = lv.includes(d); const wd = '日月火水木金土'[new Date(d + 'T12:00:00Z').getUTCDay()];
              if (!ss.length) return <tr key={d} style={{ opacity: isLv ? 1 : .45 }}><td>{d.slice(5)}（{wd}）</td><td colSpan={5} className="mute">—</td><td>{isLv && <span className="chip">休暇</span>}</td></tr>;
              return ss.map((s, j) => <tr key={d + j}><td>{j === 0 && `${d.slice(5)}（${wd}）`}</td><td className="mono">{jstTime(s.start)}</td><td className="mono">{s.end ? jstTime(s.end) : <span className="chip working">勤務中</span>}</td>
                <td className="mono">{fmtDur(s.breakMs)}</td><td className="mono small mute">{s.breaks.map((b) => `${jstTime(b.s)}-${b.e ? jstTime(b.e) : '…'}`).join(' ')}</td><td className="mono"><b>{fmtDur(s.workMs)}</b></td><td>{isLv && <span className="chip">休暇</span>}</td></tr>); })}
          </tbody></table></div>}
        </>;
      })()}

      {mode === 'month' && (() => {
        const rows = members.map((m) => { const s = summarize((sh[m.id] || []).filter((x) => x.day.startsWith(ym))); return { m, s, lv: leaveDays(leaves, m.id, days).length }; });
        const max = Math.max(1, ...rows.map((r) => r.s.work));
        return <div className="card tablewrap"><table><thead><tr><th>捜査員</th><th>出勤日数</th><th>実働合計</th><th>休憩合計</th><th>平均/日</th><th>休暇</th><th style={{ width: '30%' }}></th></tr></thead><tbody>
          {rows.map(({ m, s, lv }) => <tr key={m.id} style={{ cursor: 'pointer' }} onClick={() => { setMid(m.id); setMode('person'); }}>
            <td><b>{m.name}</b> <span className="small mono mute">{m.id}</span></td><td>{s.days}</td><td className="mono"><b>{fmtDur(s.work)}</b></td><td className="mono">{fmtDur(s.brk)}</td>
            <td className="mono">{s.days ? fmtDur(s.work / s.days) : '—'}</td><td>{lv}</td><td><div className="bar" style={{ width: `${(s.work / max) * 100}%`, minWidth: s.work ? 6 : 0 }} /></td></tr>)}
        </tbody></table></div>;
      })()}

      {mode === 'year' && (() => {
        const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);
        return <div className="card tablewrap"><table><thead><tr><th>捜査員</th>{months.map((m) => <th key={m}>{Number(m.slice(5))}月</th>)}<th>年間</th></tr></thead><tbody>
          {members.map((m) => { const s = sh[m.id] || []; const tot = summarize(s.filter((x) => x.day.startsWith(year)));
            return <tr key={m.id}><td><b>{name(m.id)}</b></td>{months.map((mo) => { const v = summarize(s.filter((x) => x.day.startsWith(mo))); return <td key={mo} className="mono" style={{ color: v.work ? undefined : 'var(--mute)' }}>{v.work ? hours(v.work) + 'h' : '·'}<div className="small mute">{v.days ? v.days + '日' : ''}</div></td>; })}
              <td className="mono"><b>{hours(tot.work)}h</b><div className="small mute">{tot.days}日</div></td></tr>; })}
        </tbody></table></div>;
      })()}
    </div>
  );
}

function LeavesView({ members }: { members: Mem[] }) {
  const [leaves, setLeaves] = useState<Leave[]>([]);
  const [f, setF] = useState({ memberId: members[0]?.id || '', from: '', to: '', reason: '' });
  const load = () => api('leaves').then((d) => setLeaves(d.leaves));
  useEffect(() => { load(); }, []);
  const name = (id: string) => members.find((m) => m.id === id)?.name || id;
  const add = async () => { try { await api('leaves', { body: { ...f, to: f.to || f.from } }); toast('登録しました'); load(); } catch (e) { toast((e as Error).message); } };
  const cancel = async (id: string) => { await api('leaves/' + id, { method: 'DELETE' }); load(); };
  const today = jstDate(Date.now());
  return (
    <div className="col" style={{ gap: 20 }}>
      <H k="Leave" t="一時休暇" />
      <div className="card row" style={{ alignItems: 'flex-end' }}>
        <label className="field"><span>捜査員</span><select value={f.memberId} onChange={(e) => setF({ ...f, memberId: e.target.value })}>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
        <label className="field"><span>開始日</span><input type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></label>
        <label className="field"><span>終了日</span><input type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></label>
        <label className="field grow"><span>理由</span><input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></label>
        <button className="btn" disabled={!f.from} onClick={add}><I n="add" />登録</button>
      </div>
      <div className="card tablewrap"><table><thead><tr><th>捜査員</th><th>期間</th><th>理由</th><th>状態</th><th>登録</th><th></th></tr></thead><tbody>
        {[...leaves].reverse().map((l) => <tr key={l.id} style={{ opacity: l.cancelled ? .4 : 1 }}><td><b>{name(l.memberId)}</b></td><td className="mono">{l.from} 〜 {l.to}</td><td>{l.reason}</td>
          <td><span className={`chip ${!l.cancelled && l.from <= today && today <= l.to ? 'on' : ''}`}>{l.cancelled ? '取消' : l.to < today ? '終了' : l.from <= today ? '休暇中' : '予定'}</span></td>
          <td className="small mute">{jstDT(l.createdAt)}{l.by === 'OWNER' ? '（オーナー）' : ''}</td><td>{!l.cancelled && <button className="btn sm outline" onClick={() => cancel(l.id)}>取消</button>}</td></tr>)}
      </tbody></table></div>
    </div>
  );
}

function ActivityView({ members }: { members: Mem[] }) {
  const [mid, setMid] = useState(''); const [q, setQ] = useState(''); const [list, setList] = useState<Activity[]>([]);
  useEffect(() => { api('activity' + (mid ? '?member=' + mid : '')).then((d) => setList(d.activity)); }, [mid]);
  const f = list.filter((a) => !q || `${a.act} ${a.detail} ${a.name}`.includes(q));
  let lastDay = '';
  return (
    <div className="col" style={{ gap: 20 }}>
      <H k="Activity" t="捜査員の動き" />
      <div className="row"><select style={{ maxWidth: 280 }} value={mid} onChange={(e) => setMid(e.target.value)}><option value="">全員（オーナー含む）</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}（{m.id}）</option>)}</select>
        <input style={{ maxWidth: 280 }} placeholder="絞り込み（例: 資料提出）" value={q} onChange={(e) => setQ(e.target.value)} /><span className="small mute">{f.length} 件</span></div>
      <div className="card col" style={{ gap: 0 }}>
        {f.length === 0 && <div className="empty">記録はありません</div>}
        {f.map((a, i) => { const d = jstDate(a.at); const head = d !== lastDay; lastDay = d;
          return <div key={i}>{head && <div className="label" style={{ padding: '14px 0 6px' }}>{d}</div>}
            <div className="row" style={{ padding: '8px 0', borderBottom: '1px solid var(--s3)', flexWrap: 'nowrap' }}>
              <span className="mono small mute" style={{ width: 44 }}>{jstTime(a.at)}</span><span className="chip" style={{ minWidth: 96, justifyContent: 'center' }}>{a.act}</span>
              <b style={{ whiteSpace: 'nowrap' }}>{a.name}</b><span className="small mute" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{a.detail}</span></div></div>; })}
      </div>
    </div>
  );
}

function RolesView({ team, reload }: { team: TeamT; reload: () => void }) {
  const [roles, setRoles] = useState(team.roles);
  const save = async () => { try { await api('team', { method: 'PUT', body: { roles } }); toast('権限を保存しました'); reload(); } catch (e) { toast((e as Error).message); } };
  return <div className="col" style={{ gap: 20 }}><H k="Roles & permissions" t="役職と権限"><button className="btn" onClick={save}><I n="save" />保存</button></H><RolesEditor roles={roles} onChange={setRoles} /></div>;
}
function RulesView({ team, reload }: { team: TeamT; reload: () => void }) {
  const [rules, setRules] = useState(team.rules);
  const save = async () => { try { await api('team', { method: 'PUT', body: { rules } }); toast('規則を保存しました'); reload(); } catch (e) { toast((e as Error).message); } };
  return <div className="col" style={{ gap: 20 }}><H k="Team rules" t="チーム規則"><button className="btn" onClick={save}><I n="save" />保存</button></H><RulesEditor rules={rules} onChange={setRules} /></div>;
}
function Settings({ team, info, reload }: { team: TeamT; info: { blob: boolean; redis: boolean }; reload: () => void }) {
  const [name, setName] = useState(team.name); const [ownerName, setOwnerName] = useState(team.ownerName); const [pw, setPw] = useState('');
  const save = async () => { try { await api('team', { method: 'PUT', body: { name, ownerName, ownerPassword: pw || undefined } }); setPw(''); toast('保存しました'); reload(); } catch (e) { toast((e as Error).message); } };
  return (
    <div className="col" style={{ gap: 20 }}>
      <H k="Settings" t="設定"><button className="btn" onClick={save}><I n="save" />保存</button></H>
      <div className="card col" style={{ maxWidth: 560 }}>
        <label className="field"><span>チーム名</span><input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field"><span>オーナー名</span><input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} /></label>
        <label className="field"><span>新しいオーナーパスワード（変更時のみ）</span><input type="password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
      </div>
      <div className="card col" style={{ maxWidth: 560 }}><div className="title">ストレージ</div>
        <div className="row"><span className={`chip ${info.redis ? 'on' : ''}`}>{info.redis ? 'データベース接続済み' : 'データベース未接続（一時保存）'}</span>
          <span className={`chip ${info.blob ? 'on' : ''}`}>{info.blob ? 'ファイル保存 接続済み' : 'ファイル保存 未接続（600KBまで）'}</span></div>
        <div className="small mute">AI捜査員向けの使い方・API は <a href="/help" target="_blank">/help</a> にまとめています。</div></div>
    </div>
  );
}
