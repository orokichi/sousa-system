'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, copy, I, Shell, toast, useNow } from '@/components/ui';
import dynamic from 'next/dynamic';
const Space = dynamic(() => import('@/components/Space'));
const Chat = dynamic(() => import('@/components/Chat'));
const Guide = dynamic(() => import('@/components/Guide'));
const Updates = dynamic(() => import('@/components/Updates'));
const UpdatesDialog = dynamic(() => import('@/components/Updates').then((m) => m.UpdatesDialog));
import { ALLOWED, ATT_LABEL, fmtDur, jstDate, jstDT, jstTime, shifts, STATUS_LABEL, summarize, type Status } from '@/lib/att';
import type { AttEvent, AttType, Leave, Perms, Role, Rule } from '@/lib/types';

type Me = { kind: 'member'; id: string; name: string; title: string; team: { name: string; rules: Rule[] }; role: Role; perms: Perms; status: Status; events: AttEvent[]; leaves: Leave[]; blob: boolean; seenUpdate: number; latestUpdate: number };
const BTN: { t: AttType; i: string }[] = [{ t: 'start', i: 'play_arrow' }, { t: 'breakStart', i: 'coffee' }, { t: 'breakEnd', i: 'replay' }, { t: 'end', i: 'stop' }];

export default function MePage() {
  const r = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [cur, setCur] = useState('att');
  const load = useCallback(() => api('me').then((d) => { if (d.kind === 'owner') r.replace('/owner'); else setMe(d); }).catch(() => r.replace('/login')), [r]);
  useEffect(() => { load(); }, [load]);
  if (!me) return null;
  const nav = [{ key: 'att', label: '勤怠', icon: 'schedule' }, { key: 'chat', label: 'チャット', icon: 'forum' }, { key: 'space', label: 'スペース', icon: 'folder_shared' }, { key: 'hq', label: '本部', icon: 'emergency_home' }, { key: 'leave', label: '休暇', icon: 'beach_access' },
    { key: 'rules', label: '規則', icon: 'gavel' }, ...(me.perms.roster ? [{ key: 'team', label: 'チーム', icon: 'groups' }] : []), { key: 'news', label: '更新情報', icon: 'campaign' }, { key: 'guide', label: 'ガイド', icon: 'menu_book' }];
  return (
    <Shell nav={nav} cur={cur} setCur={(k) => (k === 'hq' ? r.push('/hq') : setCur(k))} onLogout={() => api('logout', { body: {} }).then(() => r.replace('/login'))}>
      {cur === 'att' && <Att me={me} reload={load} />}
      {cur === 'chat' && <Chat me={{ kind: 'member', id: me.id, perms: me.perms, blob: me.blob }} />}
      {cur === 'space' && <Space me={{ kind: 'member', id: me.id, perms: me.perms, blob: me.blob }} />}
      {cur === 'guide' && <Guide />}
      {cur === 'news' && <Updates />}
      {me.seenUpdate < me.latestUpdate && <UpdatesDialog seen={me.seenUpdate} onClose={() => api('updates/seen', { body: {} }).finally(load)} />}
      {cur === 'leave' && <Leaves me={me} reload={load} />}
      {cur === 'rules' && <Rules rules={me.team.rules} team={me.team.name} />}
      {cur === 'team' && <Roster />}
    </Shell>
  );
}

function Att({ me, reload }: { me: Me; reload: () => void }) {
  const now = useNow();
  const [busy, setBusy] = useState(false);
  const punch = async (t: AttType) => {
    setBusy(true);
    try { const d = await api('attendance', { body: { type: t } }); toast(`${ATT_LABEL[t]} ${jstTime(d.at)} を記録しました`); reload(); }
    catch (e) { toast((e as Error).message); } finally { setBusy(false); }
  };
  const sh = shifts(me.events, now);
  const today = jstDate(now);
  const todays = me.events.filter((e) => jstDate(e.at) === today);
  const month = summarize(sh.filter((s) => s.day.slice(0, 7) === today.slice(0, 7)));
  const curShift = me.status !== 'off' ? sh[sh.length - 1] : null;
  const onLeave = me.leaves.find((l) => !l.cancelled && l.from <= today && today <= l.to);
  return (
    <div className="col" style={{ gap: 20 }}>
      <div className="topbar">
        <div><div className="label">{me.team.name} · {me.role.name}{me.title ? ` · ${me.title}` : ''}</div><h1 className="display">{me.name}</h1>
          <button className="chip mono" style={{ marginTop: 8 }} onClick={() => copy(me.id)}>{me.id}<I n="content_copy" size={14} /></button></div>
        <span className={`chip dot ${me.status}`} style={{ height: 40, fontSize: 16, padding: '0 18px', borderRadius: 14 }}>{STATUS_LABEL[me.status]}</span>
      </div>
      <div className="card inv col" style={{ borderRadius: 40, padding: 32, gap: 20 }}>
        <div className="label">現在時刻（JST）· 押した瞬間の時刻で記録されます</div>
        <div className="bigclock">{new Date(now + 9 * 3600e3).toISOString().slice(11, 19)}</div>
        {curShift && <div>勤務開始 {jstTime(curShift.start)} · 実働 {fmtDur(curShift.workMs)} · 休憩 {fmtDur(curShift.breakMs)}</div>}
        {onLeave && <div>本日は一時休暇の予定です（{onLeave.from}〜{onLeave.to}）</div>}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 12 }}>
        {BTN.map((b) => { const okk = ALLOWED[me.status].includes(b.t);
          return <button key={b.t} className={`btn xl ${okk ? '' : 'tonal'}`} disabled={!okk || busy} onClick={() => punch(b.t)}><I n={b.i} fill />{ATT_LABEL[b.t]}</button>; })}
      </div>
      <div className="grid">
        <div className="card"><div className="label">今日の記録</div>
          {todays.length === 0 ? <div className="mute" style={{ marginTop: 8 }}>まだ記録はありません</div> :
            <div className="col" style={{ gap: 6, marginTop: 10 }}>{todays.map((e, i) => <div key={i} className="row"><span className="mono title">{jstTime(e.at)}</span><span>{ATT_LABEL[e.t]}</span></div>)}</div>}
        </div>
        <div className="card"><div className="label">今月</div><div className="headline" style={{ marginTop: 6 }}>{fmtDur(month.work)}</div>
          <div className="mute">出勤 {month.days} 日 · 休憩 {fmtDur(month.brk)}</div></div>
      </div>
      <div className="card"><div className="label" style={{ marginBottom: 8 }}>最近の勤務</div>
        <div className="tablewrap"><table><thead><tr><th>日付</th><th>開始</th><th>終了</th><th>休憩</th><th>実働</th></tr></thead>
          <tbody>{[...sh].reverse().slice(0, 14).map((s) => <tr key={s.start}><td>{s.day}</td><td className="mono">{jstTime(s.start)}</td><td className="mono">{s.end ? jstTime(s.end) : '勤務中'}</td><td className="mono">{fmtDur(s.breakMs)}</td><td className="mono">{fmtDur(s.workMs)}</td></tr>)}</tbody></table></div>
      </div>
    </div>
  );
}

function Leaves({ me, reload }: { me: Me; reload: () => void }) {
  const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [reason, setReason] = useState('');
  const add = async () => { try { await api('leaves', { body: { from, to: to || from, reason } }); toast('一時休暇を登録しました'); setFrom(''); setTo(''); setReason(''); reload(); } catch (e) { toast((e as Error).message); } };
  const cancel = async (id: string) => { try { await api('leaves/' + id, { method: 'DELETE' }); toast('取り消しました'); reload(); } catch (e) { toast((e as Error).message); } };
  return (
    <div className="col" style={{ gap: 20 }}>
      <div><div className="label">Leave</div><h1 className="display">一時休暇</h1></div>
      {me.perms.leave ? <div className="card col">
        <div className="row"><label className="field"><span>開始日</span><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="field"><span>終了日</span><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
          <label className="field grow"><span>理由（任意）</span><input value={reason} onChange={(e) => setReason(e.target.value)} /></label></div>
        <button className="btn" style={{ alignSelf: 'flex-start' }} disabled={!from} onClick={add}><I n="event_available" />登録する</button>
      </div> : <div className="card mute">この役職では休暇を登録できません。オーナーに依頼してください。</div>}
      <div className="col">{me.leaves.length === 0 && <div className="card empty">登録された休暇はありません</div>}
        {[...me.leaves].sort((a, b) => b.from.localeCompare(a.from)).map((l) => (
          <div key={l.id} className="card tight row" style={{ opacity: l.cancelled ? .45 : 1 }}><I n="beach_access" />
            <div className="grow"><div className="title">{l.from} 〜 {l.to}{l.cancelled && '（取消）'}</div><div className="small mute">{l.reason || '理由なし'} · 登録 {jstDT(l.createdAt)}</div></div>
            {!l.cancelled && <button className="btn sm outline" onClick={() => cancel(l.id)}>取消</button>}</div>))}
      </div>
    </div>
  );
}

function Rules({ rules, team }: { rules: Rule[]; team: string }) {
  return (
    <div className="col" style={{ gap: 20 }}>
      <div><div className="label">{team}</div><h1 className="display">チーム規則</h1></div>
      {rules.length === 0 ? <div className="card empty">規則はまだありません</div> : rules.map((r, i) => (
        <div key={r.id} className="card row" style={{ alignItems: 'flex-start', gap: 18 }}>
          <div className="shape cookie" style={{ width: 48, height: 48, fontWeight: 900, fontSize: 18 }}>{i + 1}</div>
          <div className="title" style={{ fontWeight: 600, lineHeight: 1.7, paddingTop: 10 }}>{r.text}</div></div>))}
    </div>
  );
}

function Roster() {
  const [rows, setRows] = useState<{ id: string; name: string; role: string; title: string }[]>([]);
  useEffect(() => { api('roster').then((d) => setRows(d.roster)).catch((e) => toast(e.message)); }, []);
  return (
    <div className="col" style={{ gap: 20 }}>
      <div><div className="label">Roster</div><h1 className="display">捜査員名簿</h1></div>
      <div className="small mute">資料を共有するときは相手の捜査員IDを指定します。</div>
      <div className="card tablewrap"><table><thead><tr><th>ID</th><th>名前</th><th>役職</th><th>肩書</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.id}><td><button className="chip mono" onClick={() => copy(r.id)}>{r.id}</button></td><td>{r.name}</td><td>{r.role}</td><td>{r.title}</td></tr>)}</tbody></table></div>
    </div>
  );
}
