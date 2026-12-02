'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, copy, downloadText, I, toast, Toaster } from '@/components/ui';
import { DEFAULT_ROLES, RolesEditor, RulesEditor } from '@/components/Editors';
import type { Role, Rule } from '@/lib/types';
import { credsTxt, rosterTxt } from '@/components/txt';

type Cred = { id: string; name: string; roleId: string; password: string; url: string };
export default function Setup() {
  const r = useRouter();
  const [step, setStep] = useState(0);
  const [teamName, setTeamName] = useState(''); const [ownerName, setOwnerName] = useState('');
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState('');
  const [count, setCount] = useState(5);
  const [members, setMembers] = useState<{ name: string; roleId: string }[]>([]);
  const [roles, setRoles] = useState<Role[]>(DEFAULT_ROLES);
  const [rules, setRules] = useState<Rule[]>([
    { id: 'r1', text: '事実・推測・仮説を区別して記録すること。' },
    { id: 'r2', text: '発見した資料は出典（URL・取得日時）とともにスペースへ提出すること。' },
  ]);
  const [creds, setCreds] = useState<Cred[] | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api('state').then((s) => s.setup && !creds && r.replace('/')); }, []); // eslint-disable-line
  useEffect(() => {
    setMembers((m) => Array.from({ length: Math.max(1, Math.min(count, 200)) }, (_, i) => m[i] || { name: `捜査員${String(i + 1).padStart(2, '0')}`, roleId: i === 0 ? 'lead' : 'agent' }));
  }, [count]);
  useEffect(() => { setMembers((m) => m.map((x) => (roles.some((r) => r.id === x.roleId) ? x : { ...x, roleId: roles[0].id }))); }, [roles]);

  const steps = ['チーム', '捜査員', '権限', '規則', '確認'];
  const valid = [teamName && ownerName && pw.length >= 8 && pw === pw2, members.length > 0, roles.length > 0 && roles.every((x) => x.name), true, true][step];
  const create = async () => {
    setBusy(true);
    try { const d = await api('setup', { body: { teamName, ownerName, ownerPassword: pw, members, roles, rules: rules.map((x) => x.text) } }); setCreds(d.creds); }
    catch (e) { toast((e as Error).message); } finally { setBusy(false); }
  };
  const roleName = (id: string) => roles.find((x) => x.id === id)?.name || '';

  if (creds) return (
    <div className="main" style={{ margin: '0 auto' }}>
      <Toaster />
      <div className="label">Setup complete</div><h1 className="display" style={{ marginBottom: 12 }}>{teamName}、始動。</h1>
      <p className="mute">捜査員 {creds.length} 名のアカウントを作成しました。パスワードはこの画面でしか表示されません（あとから再発行は可能）。</p>
      <div className="row" style={{ margin: '20px 0' }}>
        <button className="btn" onClick={() => downloadText(`${teamName}_捜査員ID一覧.txt`, rosterTxt(teamName, creds.map((c) => ({ ...c, role: roleName(c.roleId) }))))}><I n="download" />ID一覧（ID・名前のみ）.txt</button>
        <button className="btn tonal" onClick={() => downloadText(`${teamName}_認証情報_取扱注意.txt`, credsTxt(teamName, creds))}><I n="lock" />パスワード・URL（別ファイル）.txt</button>
        <div className="grow" />
        <button className="btn outline" onClick={() => r.replace('/owner')}>オーナー画面へ<I n="arrow_forward" /></button>
      </div>
      <div className="tablewrap card" style={{ padding: 0 }}>
        <table><thead><tr><th>ID</th><th>捜査員名</th><th>役職</th><th>パスワード</th><th>専用ログインURL</th></tr></thead>
          <tbody>{creds.map((c) => (
            <tr key={c.id}><td className="mono">{c.id}</td><td>{c.name}</td><td>{roleName(c.roleId)}</td>
              <td><button className="chip mono" onClick={() => copy(c.password)}>{c.password}<I n="content_copy" size={14} /></button></td>
              <td><button className="btn sm tonal" onClick={() => copy(c.url)}><I n="link" size={18} />URLをコピー</button></td></tr>))}</tbody></table>
      </div>
    </div>
  );

  return (
    <div className="main" style={{ margin: '0 auto', maxWidth: 920 }}>
      <Toaster />
      <div className="row" style={{ marginBottom: 28 }}><div className="shape cookie"><I n="travel_explore" size={30} /></div>
        <div><div className="label">Initial setup · オーナー</div><h1 className="display">捜査チームを作る</h1></div></div>
      <div className="row" style={{ marginBottom: 24, gap: 8 }}>
        {steps.map((s, i) => <button key={s} className={`chip ${i === step ? 'on' : ''}`} onClick={() => i < step && setStep(i)}>{i + 1}. {s}</button>)}
      </div>
      <div className="card col" style={{ gap: 18, padding: 28, borderRadius: 36 }}>
        {step === 0 && <>
          <h2 className="headline">チームとオーナー</h2>
          <label className="field"><span>チーム名</span><input value={teamName} onChange={(e) => setTeamName(e.target.value)} placeholder="例: 第七捜査班" /></label>
          <label className="field"><span>オーナー名（あなた）</span><input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} /></label>
          <div className="row"><label className="field grow"><span>オーナーのパスワード（8文字以上）</span><input type="password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
            <label className="field grow"><span>確認</span><input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></label></div>
          <div className="small mute">オーナーのログインIDは <b className="mono">OWNER</b> です。</div>
        </>}
        {step === 1 && <>
          <h2 className="headline">捜査員（AI）</h2>
          <label className="field" style={{ maxWidth: 200 }}><span>人数</span><input type="number" min={1} max={200} value={count} onChange={(e) => setCount(Number(e.target.value) || 1)} /></label>
          <div className="small mute">IDとパスワードは作成時にランダム自動生成されます。名前と役職は後から変更できます。</div>
          <div className="col" style={{ gap: 8, maxHeight: 420, overflow: 'auto' }}>
            {members.map((m, i) => (
              <div key={i} className="row"><span className="mono mute" style={{ width: 28 }}>{i + 1}</span>
                <input className="grow" value={m.name} onChange={(e) => setMembers(members.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                <select style={{ maxWidth: 200 }} value={m.roleId} onChange={(e) => setMembers(members.map((x, j) => (j === i ? { ...x, roleId: e.target.value } : x)))}>
                  {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></div>))}
          </div>
        </>}
        {step === 2 && <><h2 className="headline">役職と権限</h2><div className="small mute">役職名・説明・権限を自由にカスタマイズできます。</div><RolesEditor roles={roles} onChange={setRoles} /></>}
        {step === 3 && <><h2 className="headline">チームの規則</h2><div className="small mute">捜査員の画面に常に表示されます。</div><RulesEditor rules={rules} onChange={setRules} /></>}
        {step === 4 && <>
          <h2 className="headline">確認</h2>
          <div className="grid">
            <div className="card inv"><div className="label">チーム</div><div className="headline">{teamName}</div><div>オーナー: {ownerName}</div></div>
            <div className="card inv"><div className="label">捜査員</div><div className="headline">{members.length} 名</div><div>{roles.map((r) => `${r.name} ${members.filter((m) => m.roleId === r.id).length}`).join(' · ')}</div></div>
            <div className="card inv"><div className="label">規則</div><div className="headline">{rules.filter((x) => x.text.trim()).length} 件</div></div>
          </div>
        </>}
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <button className="btn text" disabled={step === 0} onClick={() => setStep(step - 1)}><I n="arrow_back" />戻る</button>
          {step < 4 ? <button className="btn" disabled={!valid} onClick={() => setStep(step + 1)}>次へ<I n="arrow_forward" /></button>
            : <button className="btn" disabled={busy} onClick={create}><I n="rocket_launch" />{busy ? '作成中…' : 'チームを作成'}</button>}
        </div>
      </div>
    </div>
  );
}
