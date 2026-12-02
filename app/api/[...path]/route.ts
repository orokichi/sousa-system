import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { del as blobDel } from '@vercel/blob';
import * as db from '@/lib/store';
import { checkPw, hashPw, newId, rand, sign } from '@/lib/auth';
import { COOKIE, canSee, getTeam, log, publicMember, who, type Who } from '@/lib/server';
import { ALLOWED, ATT_LABEL, statusOf } from '@/lib/att';
import type { AttEvent, AttType, ChatMsg, HQ, HQLog, Leave, Material, Member, Role, Rule, Stroke, Team, Vis } from '@/lib/types';
import { GUIDE_MD } from '@/lib/guide';
import { LATEST_UPDATE, UPDATES } from '@/lib/updates';
import { DEFAULT_PERMS } from '@/lib/types';

export const dynamic = 'force-dynamic';
const ok = (d: unknown = { ok: true }) => NextResponse.json(d);
const bad = (msg: string, status = 400) => NextResponse.json({ error: msg }, { status });
const hasBlob = () => !!process.env.BLOB_READ_WRITE_TOKEN;
const WEEK = 30 * 864e5;

async function body<T = Record<string, unknown>>(req: Request): Promise<T> {
  try { return (await req.json()) as T; } catch { return {} as T; }
}
async function setSession(k: 'o' | 'm', id: string, secret: string) {
  (await cookies()).set(COOKIE, sign({ k, id, exp: Date.now() + WEEK }, secret), {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: WEEK / 1000,
  });
}
function defaultRoles(): Role[] {
  return [
    { id: 'lead', name: '主任捜査官', desc: '捜査の指揮と資料の取りまとめ', perms: { ...DEFAULT_PERMS } },
    { id: 'agent', name: '捜査員', desc: '考察・資料収集を担当', perms: { ...DEFAULT_PERMS } },
    { id: 'trainee', name: '見習い捜査員', desc: '資料収集の補助', perms: { submit: true, share: false, viewTeam: true, roster: false, leave: true } },
  ];
}
async function makeMember(name: string, roleId: string, title = '') {
  const id = newId('AG');
  const password = rand(14);
  const token = rand(32);
  const m: Member = { id, name, roleId, title, passHash: hashPw(password), token, createdAt: Date.now(), active: true, note: '' };
  await db.hset('members', id, m);
  await db.hset('tokens', token, id);
  return { member: m, password };
}
const loginUrl = (req: Request, token: string) => new URL(`/l/${token}`, req.url).toString();
const needOwner = (w: Who | null) => (w?.kind === 'owner' ? null : bad('オーナー権限が必要です', 403));

async function handle(req: Request, path: string[]) {
  const [a, b, c] = path;
  const M = req.method;

  // ---------- public ----------
  if (a === 'state') {
    const team = await getTeam();
    const w = await who();
    return ok({ setup: !!team, team: team ? { name: team.name } : null, blob: hasBlob(), redis: db.hasRedis,
      me: w ? { kind: w.kind, id: w.id, name: w.name } : null });
  }
  if (a === 'guide') return new NextResponse(GUIDE_MD, { headers: { 'content-type': 'text/markdown; charset=utf-8' } });
  if (a === 'setup' && M === 'POST') {
    if (await getTeam()) return bad('既に初期設定済みです', 409);
    const d = await body<{ teamName: string; ownerName: string; ownerPassword: string; members: { name: string; roleId: string }[]; roles?: Role[]; rules?: string[] }>(req);
    if (!d.teamName || !d.ownerName || !d.ownerPassword || d.ownerPassword.length < 8) return bad('チーム名・オーナー名・8文字以上のパスワードが必要です');
    const roles = d.roles?.length ? d.roles : defaultRoles();
    const team: Team = { name: d.teamName, ownerName: d.ownerName, ownerHash: hashPw(d.ownerPassword), secret: rand(48), createdAt: Date.now(),
      roles, rules: (d.rules || []).filter(Boolean).map((t) => ({ id: rand(8), text: t })) };
    await db.set('team', team);
    const creds = [];
    for (const m of (d.members || []).slice(0, 200)) {
      const r = await makeMember(m.name || '捜査員', roles.some((x) => x.id === m.roleId) ? m.roleId : roles[0].id);
      creds.push({ ...publicMember(r.member), password: r.password, url: loginUrl(req, r.member.token) });
    }
    await setSession('o', 'OWNER', team.secret);
    await log({ id: 'OWNER', name: team.ownerName }, '初期設定', `チーム「${team.name}」・捜査員${creds.length}名を作成`);
    return ok({ creds });
  }
  if (a === 'login' && M === 'POST') {
    const team = await getTeam(); if (!team) return bad('未設定です');
    const d = await body<{ id: string; password: string }>(req);
    const id = (d.id || '').trim().toUpperCase();
    if (id === 'OWNER') {
      if (!checkPw(d.password || '', team.ownerHash)) return bad('IDまたはパスワードが違います', 401);
      await setSession('o', 'OWNER', team.secret); await log({ id: 'OWNER', name: team.ownerName }, 'ログイン');
      return ok({ kind: 'owner' });
    }
    const m = await db.hget<Member>('members', id);
    if (!m || !m.active || !checkPw(d.password || '', m.passHash)) return bad('IDまたはパスワードが違います', 401);
    await setSession('m', m.id, team.secret); await log(m, 'ログイン', 'ID/パスワード');
    return ok({ kind: 'member' });
  }
  if (a === 'tokenlogin' && M === 'POST') {
    const team = await getTeam(); if (!team) return bad('未設定です');
    const d = await body<{ token: string }>(req);
    const id = await db.hget<string>('tokens', d.token || '');
    const m = id ? await db.hget<Member>('members', id) : null;
    if (!m || !m.active) return bad('URLが無効です', 401);
    await setSession('m', m.id, team.secret); await log(m, 'ログイン', '専用URL');
    return ok({ kind: 'member' });
  }
  if (a === 'logout') {
    const w = await who(); if (w) await log(w, 'ログアウト');
    (await cookies()).delete(COOKIE); return ok();
  }

  const w = await who();
  if (!w) return bad('ログインが必要です', 401);
  const team = w.team;

  // ---------- me ----------
  if (a === 'me') {
    const ev = (await db.lall<AttEvent>('att:' + w.id));
    const leaves = (await db.hall<Leave>('leaves')).filter((l) => l.memberId === w.id);
    return ok({
      kind: w.kind, id: w.id, name: w.name, team: { name: team.name, rules: team.rules },
      role: w.kind === 'member' ? w.role : null, title: w.kind === 'member' ? w.member.title : 'オーナー',
      perms: w.kind === 'member' ? w.perms : { ...DEFAULT_PERMS }, status: statusOf(ev), events: ev.slice(-400), leaves, blob: hasBlob(),
      seenUpdate: w.kind === 'member' ? w.member.seenUpdate || 0 : LATEST_UPDATE, latestUpdate: LATEST_UPDATE,
    });
  }

  // ---------- attendance ----------
  if (a === 'attendance') {
    if (M === 'POST') {
      if (w.kind !== 'member') return bad('打刻は捜査員のみです');
      const d = await body<{ type: AttType }>(req);
      const ev = await db.lall<AttEvent>('att:' + w.id);
      const st = statusOf(ev);
      if (!ALLOWED[st].includes(d.type)) return bad(`現在の状態では「${ATT_LABEL[d.type] || d.type}」はできません`);
      const now = Date.now();
      if (st === 'break' && d.type === 'end') await db.rpush('att:' + w.id, { t: 'breakEnd', at: now });
      await db.rpush('att:' + w.id, { t: d.type, at: now });
      await log(w, ATT_LABEL[d.type]);
      return ok({ at: now, status: statusOf([...ev, { t: d.type, at: now }]) });
    }
    // GET: owner -> all members, member -> self (or ?member=)
    const url = new URL(req.url);
    const target = url.searchParams.get('member');
    if (w.kind !== 'owner' && target && target !== w.id) return bad('権限がありません', 403);
    const ids = w.kind === 'owner' ? (target ? [target] : (await db.hall<Member>('members')).map((m) => m.id)) : [w.id];
    const res: Record<string, AttEvent[]> = {};
    for (const id of ids) res[id] = await db.lall<AttEvent>('att:' + id);
    return ok({ events: res });
  }

  // ---------- leaves ----------
  if (a === 'leaves') {
    if (M === 'GET') {
      const all = await db.hall<Leave>('leaves');
      return ok({ leaves: (w.kind === 'owner' ? all : all.filter((l) => l.memberId === w.id)).sort((x, y) => x.from.localeCompare(y.from)) });
    }
    if (M === 'POST') {
      const d = await body<{ from: string; to: string; reason: string; memberId?: string }>(req);
      if (w.kind === 'member' && !w.perms.leave) return bad('休暇登録の権限がありません', 403);
      const memberId = w.kind === 'owner' ? d.memberId || '' : w.id;
      if (!memberId || !d.from || !d.to || d.to < d.from) return bad('期間を正しく入力してください');
      const l: Leave = { id: newId('LV'), memberId, from: d.from, to: d.to, reason: (d.reason || '').slice(0, 200), createdAt: Date.now(), by: w.id };
      await db.hset('leaves', l.id, l);
      await log(w, '一時休暇登録', `${memberId} ${d.from} 〜 ${d.to} ${l.reason}`);
      return ok({ leave: l });
    }
    if (M === 'DELETE' && b) {
      const l = await db.hget<Leave>('leaves', b);
      if (!l || (w.kind !== 'owner' && l.memberId !== w.id)) return bad('見つかりません', 404);
      l.cancelled = true; await db.hset('leaves', b, l);
      await log(w, '一時休暇取消', `${l.memberId} ${l.from} 〜 ${l.to}`);
      return ok();
    }
  }

  // ---------- blob client upload ----------
  if (a === 'blob' && M === 'POST') {
    const d = (await req.json()) as HandleUploadBody;
    const r = await handleUpload({
      body: d, request: req,
      onBeforeGenerateToken: async () => ({ addRandomSuffix: true, maximumSizeInBytes: 100 * 1024 * 1024 }),
      onUploadCompleted: async () => {},
    });
    return NextResponse.json(r);
  }

  // ---------- materials ----------
  if (a === 'materials') {
    if (M === 'GET' && !b) {
      const all = await db.hall<Material>('materials');
      const list = all.filter((m) => canSee(w, m) && (w.kind === 'owner' || m.vis !== 'link' || m.by === w.id))
        .map(({ file, ...m }) => ({ ...m, file: file ? { name: file.name, mime: file.mime, size: file.size } : undefined }))
        .sort((x, y) => y.createdAt - x.createdAt);
      return ok({ materials: list });
    }
    if (M === 'GET' && b) {
      const m = await db.hget<Material>('materials', b.toUpperCase());
      if (!m || !canSee(w, m, true)) return bad('資料が見つからないか、閲覧権限がありません', 404);
      await log(w, '資料閲覧', `${m.id} ${m.title}`);
      const { file, ...rest } = m;
      return ok({ material: { ...rest, file: file ? { name: file.name, mime: file.mime, size: file.size } : undefined } });
    }
    if (M === 'POST') {
      const d = await body<{ kind: Material['kind']; title: string; comment: string; url?: string; vis?: Vis; sharedWith?: string[];
        file?: { name: string; mime: string; size: number; blobUrl?: string; dataUrl?: string } }>(req);
      const vis: Vis = d.vis || 'owner';
      if (d.kind === 'link' && !/^https?:\/\//.test(d.url || '')) return bad('リンクは http(s):// で始まるURLにしてください');
      if (d.kind !== 'link' && !d.file) return bad('ファイルを添付してください');
      if (d.file?.dataUrl && d.file.dataUrl.length > 900_000) return bad('ストレージ未接続のため 600KB を超えるファイルは保存できません');
      if (d.file?.blobUrl && !/^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//.test(d.file.blobUrl)) return bad('不正なファイルURLです');
      const m: Material = {
        id: newId('M'), by: w.id, byName: w.name, kind: d.kind, title: (d.title || d.file?.name || d.url || '無題').slice(0, 120),
        comment: (d.comment || '').slice(0, 240), url: d.url, file: d.file, vis,
        sharedWith: (d.sharedWith || []).map((s) => s.trim().toUpperCase()).filter(Boolean).slice(0, 100), createdAt: Date.now(),
      };
      await db.hset('materials', m.id, m);
      await log(w, vis === 'owner' ? '資料提出' : '資料登録', `${m.id} ${m.title}（${visLabel(vis)}）`);
      return ok({ id: m.id });
    }
    if (M === 'PATCH' && b) {
      const m = await db.hget<Material>('materials', b);
      if (!m || (w.kind !== 'owner' && m.by !== w.id)) return bad('編集権限がありません', 403);
      const d = await body<{ vis?: Vis; sharedWith?: string[]; comment?: string; title?: string }>(req);
      if (d.vis) m.vis = d.vis;
      if (d.sharedWith) m.sharedWith = d.sharedWith.map((s) => s.trim().toUpperCase()).filter(Boolean).slice(0, 100);
      if (d.comment != null) m.comment = d.comment.slice(0, 240);
      if (d.title) m.title = d.title.slice(0, 120);
      await db.hset('materials', m.id, m);
      await log(w, '資料共有設定', `${m.id} → ${visLabel(m.vis)}${m.vis === 'shared' ? ' ' + m.sharedWith.join(',') : ''}`);
      return ok();
    }
    if (M === 'DELETE' && b) {
      const m = await db.hget<Material>('materials', b);
      if (!m || (w.kind !== 'owner' && m.by !== w.id)) return bad('削除権限がありません', 403);
      if (m.file?.blobUrl && hasBlob()) { try { await blobDel(m.file.blobUrl); } catch {} }
      await db.hdel('materials', b);
      await log(w, '資料削除', `${m.id} ${m.title}`);
      return ok();
    }
  }
  if (a === 'file' && b) {
    const m = await db.hget<Material>('materials', b.toUpperCase());
    if (!m || !m.file || !canSee(w, m, true)) return bad('見つかりません', 404);
    const dl = new URL(req.url).searchParams.get('download');
    if (dl) await log(w, '資料ダウンロード', `${m.id} ${m.title}`);
    if (m.file.blobUrl) return NextResponse.redirect(m.file.blobUrl + (dl ? '?download=1' : ''));
    const [meta, b64] = (m.file.dataUrl || '').split(',');
    const buf = Buffer.from(b64 || '', 'base64');
    return new NextResponse(buf, { headers: { 'content-type': meta.slice(5).split(';')[0] || 'application/octet-stream',
      'content-disposition': `${dl ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(m.file.name)}` } });
  }

  // ---------- roster (members can see if perm) ----------
  if (a === 'roster' && M === 'GET') {
    if (w.kind === 'member' && !w.perms.roster) return bad('名簿の閲覧権限がありません', 403);
    const ms = (await db.hall<Member>('members')).filter((m) => m.active);
    const roles = Object.fromEntries(team.roles.map((r) => [r.id, r.name]));
    return ok({ roster: ms.map((m) => ({ id: m.id, name: m.name, role: roles[m.roleId] || '', title: m.title })) });
  }


  // ---------- updates ----------
  if (a === 'updates') {
    if (M === 'GET') return ok({ updates: UPDATES, latest: LATEST_UPDATE, seen: w.kind === 'member' ? w.member.seenUpdate || 0 : LATEST_UPDATE });
    if (b === 'seen' && M === 'POST' && w.kind === 'member') {
      const m = await db.hget<Member>('members', w.id);
      if (m) { m.seenUpdate = LATEST_UPDATE; await db.hset('members', m.id, m); await log(w, '更新情報を確認', `#${LATEST_UPDATE}`); }
      return ok();
    }
    return ok();
  }

  // ---------- chat ----------
  if (a === 'chat') {
    if (M === 'GET') {
      const after = Number(new URL(req.url).searchParams.get('after') ?? -1);
      const msgs = await db.lsince<ChatMsg>('chat', after, after < 0 ? 150 : 200);
      const ans = await db.hall<{ q: string; at: number }>('chatans');
      const hq = await db.get<HQ>('hq');
      return ok({ msgs: msgs.map((x) => ({ ...x.v, i: x.i })), answered: ans.map((x) => x.q),
        hq: hq?.active ? { title: hq.title, level: hq.level, startedAt: hq.startedAt } : null });
    }
    if (M === 'POST') {
      const d = await body<{ text?: string; matId?: string; ask?: boolean; askTo?: string; replyTo?: string }>(req);
      const text = (d.text || '').trim().slice(0, 2000);
      let mat: ChatMsg['mat'];
      let ask = d.askTo ? d.askTo.trim().toUpperCase() : undefined;
      if (d.matId) {
        const m = await db.hget<Material>('materials', d.matId.trim().toUpperCase());
        if (!m || !canSee(w, m, true)) return bad('資料が見つからないか、閲覧権限がありません', 404);
        if (!m.chat) { m.chat = true; await db.hset('materials', m.id, m); }
        mat = { id: m.id, title: m.title, kind: m.kind, by: m.by, byName: m.byName };
        if (d.ask && !ask) ask = m.by;
      }
      if (!text && !mat) return bad('メッセージを入力してください');
      if (ask === w.id) ask = undefined;
      const msg: ChatMsg = { id: newId('C'), at: Date.now(), by: w.id, byName: w.name, text, mat, ask, replyTo: d.replyTo };
      await db.rpush('chat', msg, 5000);
      if (d.replyTo) {
        const q = (await db.lsince<ChatMsg>('chat', -1, 400)).find((x) => x.v.id === d.replyTo)?.v;
        if (q?.ask === w.id) await db.hset('chatans', q.id, { q: q.id, at: msg.at, by: w.id });
      }
      await log(w, ask ? 'チャット質問' : 'チャット投稿', `${ask ? '→' + ask + ' ' : ''}${mat ? '[' + mat.id + '] ' : ''}${text.slice(0, 80)}`);
      return ok({ id: msg.id, at: msg.at });
    }
  }

  // ---------- 緊急捜査本部 ----------
  if (a === 'hq') {
    const hq = await db.get<HQ>('hq');
    const sid = hq ? String(hq.startedAt) : '0';
    const isO = w.kind === 'owner';
    if (b === 'lite') return ok({ hq: hq?.active ? { title: hq.title, level: hq.level, startedAt: hq.startedAt } : null });
    if (!b && M === 'GET') {
      const after = Number(new URL(req.url).searchParams.get('after') ?? -1);
      const now = Date.now();
      if (hq?.active) await db.hset('hq:here', w.id, { id: w.id, name: w.name, at: now, owner: isO });
      const here = (await db.hall<{ id: string; name: string; at: number; owner: boolean }>('hq:here')).filter((x) => now - x.at < 25000);
      const screens = (await db.hall<{ id: string; name: string; at: number }>('hq:scrm')).filter((x) => now - x.at < 30000);
      const logs = hq ? await db.lsince<HQLog>('hq:log:' + sid, after, 300) : [];
      const clr = (await db.get<number>('hq:wbclr:' + sid)) || 0;
      return ok({ hq, here, screens, logs: logs.map((x) => ({ ...x.v, i: x.i })), wbClr: clr, me: { id: w.id, name: w.name, kind: w.kind } });
    }
    if (b === 'open' && M === 'POST') {
      if (!isO) return bad('発令はオーナーのみです', 403);
      const d = await body<{ title: string; desc?: string; level?: 1 | 2 | 3 }>(req);
      if (!d.title?.trim()) return bad('事案名を入力してください');
      const h: HQ = { active: true, title: d.title.trim().slice(0, 80), desc: (d.desc || '').slice(0, 600), level: d.level || 2, startedAt: Date.now(), by: w.id, wbDraw: 'owner' };
      await db.set('hq', h);
      await db.rpush('chat', { id: newId('C'), at: h.startedAt, by: w.id, byName: w.name, text: `【緊急捜査本部 発令】${h.title}（レベル${h.level}）\n${h.desc}`, sys: true } as ChatMsg, 5000);
      await db.rpush('hq:log:' + h.startedAt, { at: h.startedAt, by: w.id, byName: w.name, text: `本部設置: ${h.title}${h.desc ? ' — ' + h.desc : ''}`, kind: 'alert' } as HQLog, 3000);
      await log(w, '緊急捜査本部 発令', `${h.title} Lv${h.level}`);
      return ok({ hq: h });
    }
    if (!hq?.active && b !== 'screen') return bad('緊急捜査本部は設置されていません', 409);
    if (b === 'close' && M === 'POST') {
      if (!isO) return bad('解除はオーナーのみです', 403);
      hq!.active = false; hq!.endedAt = Date.now(); await db.set('hq', hq);
      await db.rpush('chat', { id: newId('C'), at: Date.now(), by: w.id, byName: w.name, text: `【緊急捜査本部 解除】${hq!.title}`, sys: true } as ChatMsg, 5000);
      await log(w, '緊急捜査本部 解除', hq!.title);
      return ok();
    }
    if (b === 'set' && M === 'POST') {
      if (!isO) return bad('オーナーのみです', 403);
      const d = await body<{ main?: string | null; wbDraw?: 'owner' | 'all'; level?: 1 | 2 | 3; desc?: string }>(req);
      if (d.main !== undefined) hq!.main = d.main || undefined;
      if (d.wbDraw) hq!.wbDraw = d.wbDraw;
      if (d.level) hq!.level = d.level;
      if (d.desc != null) hq!.desc = d.desc.slice(0, 600);
      await db.set('hq', hq); return ok();
    }
    if (b === 'log' && M === 'POST') {
      const d = await body<{ text: string; kind?: HQLog['kind'] }>(req);
      if (!d.text?.trim()) return bad('内容を入力してください');
      await db.rpush('hq:log:' + sid, { at: Date.now(), by: w.id, byName: w.name, text: d.text.trim().slice(0, 500), kind: d.kind || 'info' } as HQLog, 3000);
      await log(w, '本部ボード投稿', d.text.slice(0, 80));
      return ok();
    }
    if (b === 'screen') {
      if (M === 'POST') {
        if (!hq?.active) return bad('緊急捜査本部は設置されていません', 409);
        const d = await body<{ img: string }>(req);
        if (!/^data:image\/(jpeg|png|webp);base64,/.test(d.img || '') || d.img.length > 700_000) return bad('画像は data:image/jpeg;base64 で約500KBまで');
        await db.hset('hq:scr', w.id, d.img);
        await db.hset('hq:scrm', w.id, { id: w.id, name: w.name, at: Date.now() });
        return ok();
      }
      if (M === 'DELETE') { await db.hdel('hq:scrm', w.id); await db.hdel('hq:scr', w.id); return ok(); }
      if (M === 'GET' && c) {
        const img = await db.hget<string>('hq:scr', c.toUpperCase());
        if (!img) return bad('画面共有なし', 404);
        const [meta, b64] = img.split(',');
        return new NextResponse(Buffer.from(b64, 'base64'), { headers: { 'content-type': meta.slice(5).split(';')[0], 'cache-control': 'private, max-age=60' } });
      }
    }
    if (b === 'wb') {
      const key = 'hq:wb:' + sid;
      if (M === 'GET') {
        const after = Number(new URL(req.url).searchParams.get('after') ?? -1);
        const st = await db.lsince<Stroke>(key, after < 0 ? 0 : after, 2000);
        return ok({ strokes: st.map((x) => ({ ...x.v, i: x.i })), clr: (await db.get<number>('hq:wbclr:' + sid)) || 0 });
      }
      if (M === 'POST') {
        if (!isO && hq!.wbDraw !== 'all') return bad('ホワイトボードの描画はオーナーのみです', 403);
        if (c === 'clear') { if (!isO) return bad('消去はオーナーのみです', 403); await db.del(key); await db.set('hq:wbclr:' + sid, Date.now()); await log(w, 'ホワイトボード消去'); return ok(); }
        const d = await body<Stroke>(req);
        if (c === 'undo') { await db.rpush(key, { c: 'k', w: 0, p: [], by: w.id, u: true } as Stroke); return ok(); }
        const pts = (d.p || []).slice(0, 4000).map((n) => Math.max(0, Math.min(1600, Math.round(n))));
        if (pts.length < 2) return bad('点が足りません');
        await db.rpush(key, { c: d.c === 'w' ? 'w' : 'k', w: Math.max(1, Math.min(60, d.w || 4)), p: pts, by: w.id } as Stroke);
        return ok();
      }
    }
  }

  // ---------- owner only below ----------
  const no = needOwner(w); if (no) return no;

  if (a === 'members') {
    if (M === 'GET') {
      const ms = (await db.hall<Member>('members')).sort((x, y) => x.createdAt - y.createdAt);
      const status: Record<string, string> = {};
      for (const m of ms) status[m.id] = statusOf(await db.lall<AttEvent>('att:' + m.id));
      return ok({ members: ms.map((m) => ({ ...publicMember(m), url: loginUrl(req, m.token), status: status[m.id] })) });
    }
    if (M === 'POST' && !b) {
      const d = await body<{ name: string; roleId: string; count?: number }>(req);
      const n = Math.min(Math.max(d.count || 1, 1), 50); const creds = [];
      for (let i = 0; i < n; i++) {
        const r = await makeMember(n > 1 ? `${d.name || '捜査員'}${i + 1}` : d.name || '捜査員', d.roleId || team.roles[0]?.id);
        creds.push({ ...publicMember(r.member), password: r.password, url: loginUrl(req, r.member.token) });
      }
      await log(w, '捜査員追加', creds.map((x) => `${x.id} ${x.name}`).join(', '));
      return ok({ creds });
    }
    if (b && M === 'PATCH') {
      const m = await db.hget<Member>('members', b); if (!m) return bad('見つかりません', 404);
      const d = await body<Partial<Member>>(req);
      if (d.name != null) m.name = d.name.slice(0, 60);
      if (d.roleId != null) m.roleId = d.roleId;
      if (d.title != null) m.title = d.title.slice(0, 60);
      if (d.note != null) m.note = d.note.slice(0, 500);
      if (d.active != null) m.active = d.active;
      await db.hset('members', m.id, m);
      await log(w, '捜査員編集', `${m.id} ${m.name}`);
      return ok();
    }
    if (b && c === 'reissue' && M === 'POST') {
      const m = await db.hget<Member>('members', b); if (!m) return bad('見つかりません', 404);
      const d = await body<{ what: 'password' | 'url' }>(req);
      if (d.what === 'url') { await db.hdel('tokens', m.token); m.token = rand(32); await db.hset('tokens', m.token, m.id); await db.hset('members', m.id, m);
        await log(w, 'URL再発行', m.id); return ok({ url: loginUrl(req, m.token) }); }
      const password = rand(14); m.passHash = hashPw(password); await db.hset('members', m.id, m);
      await log(w, 'パスワード再発行', m.id); return ok({ password });
    }
  }
  if (a === 'team') {
    if (M === 'GET') { const { ownerHash, secret, ...t } = team; void ownerHash; void secret; return ok({ team: t }); }
    if (M === 'PUT') {
      const d = await body<{ name?: string; ownerName?: string; rules?: Rule[]; roles?: Role[]; ownerPassword?: string }>(req);
      if (d.name) team.name = d.name.slice(0, 80);
      if (d.ownerName) team.ownerName = d.ownerName.slice(0, 60);
      if (d.rules) team.rules = d.rules.filter((r) => r.text.trim()).map((r) => ({ id: r.id || rand(8), text: r.text.slice(0, 500) }));
      if (d.roles?.length) team.roles = d.roles.map((r) => ({ id: r.id || rand(8), name: r.name.slice(0, 40) || '役職', desc: (r.desc || '').slice(0, 200), perms: { ...DEFAULT_PERMS, ...r.perms } }));
      if (d.ownerPassword) { if (d.ownerPassword.length < 8) return bad('パスワードは8文字以上'); team.ownerHash = hashPw(d.ownerPassword); }
      await db.set('team', team);
      await log(w, 'チーム設定変更', [d.name && '名前', d.rules && '規則', d.roles && '権限', d.ownerPassword && 'パスワード'].filter(Boolean).join('・'));
      return ok();
    }
  }
  if (a === 'activity' && M === 'GET') {
    const all = await db.lall<import('@/lib/types').Activity>('activity');
    const mem = new URL(req.url).searchParams.get('member');
    return ok({ activity: (mem ? all.filter((x) => x.who === mem) : all).slice(-2000).reverse() });
  }
  return bad('Not found', 404);
}
const visLabel = (v: Vis) => ({ owner: 'オーナーに提出', shared: '指定IDと共有', team: 'チーム公開', link: 'ID公開' })[v];

type Ctx = { params: Promise<{ path: string[] }> };
const run = async (req: Request, ctx: Ctx) => {
  try { return await handle(req, (await ctx.params).path); }
  catch (e) { console.error(e); return bad('サーバーエラー: ' + (e as Error).message, 500); }
};
export const GET = run; export const POST = run; export const PUT = run; export const PATCH = run; export const DELETE = run;
