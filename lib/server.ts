import { cookies, headers } from 'next/headers';
import * as db from './store';
import { verify, type Sess } from './auth';
import type { Activity, Material, Member, Perms, Role, Team } from './types';
import { DEFAULT_PERMS } from './types';

export const COOKIE = 'sousa_sid';
export const getTeam = () => db.get<Team>('team');

export type Who =
  | { kind: 'owner'; id: 'OWNER'; name: string; team: Team }
  | { kind: 'member'; id: string; name: string; team: Team; member: Member; role: Role; perms: Perms };

export async function who(): Promise<Who | null> {
  const team = await getTeam();
  if (!team) return null;
  let s: Sess | null = null;
  const auth = (await headers()).get('authorization');
  if (auth?.startsWith('Bearer ')) {
    const mid = await db.hget<string>('tokens', auth.slice(7).trim());
    if (mid) s = { k: 'm', id: mid, exp: Date.now() + 1e9 };
  } else {
    s = verify((await cookies()).get(COOKIE)?.value, team.secret);
  }
  if (!s) return null;
  if (s.k === 'o') return { kind: 'owner', id: 'OWNER', name: team.ownerName, team };
  const member = await db.hget<Member>('members', s.id);
  if (!member || !member.active) return null;
  const role = team.roles.find((r) => r.id === member.roleId) || { id: '_', name: '捜査員', desc: '', perms: DEFAULT_PERMS };
  return { kind: 'member', id: member.id, name: member.name, team, member, role, perms: role.perms };
}

export async function log(w: { id: string; name: string }, act: string, detail = '') {
  const a: Activity = { at: Date.now(), who: w.id, name: w.name, act, detail };
  await db.rpush('activity', a, 8000);
}

export function canSee(w: Who, m: Material, byId = false) {
  if (w.kind === 'owner') return true;
  if (m.by === w.id) return true;
  if (m.chat) return true; // チャットに添付された資料は全員閲覧可
  if (m.vis === 'team') return w.perms.viewTeam;
  if (m.vis === 'shared') return m.sharedWith.includes(w.id);
  if (m.vis === 'link') return byId;
  return false;
}

export const publicMember = (m: Member) => ({ id: m.id, name: m.name, roleId: m.roleId, title: m.title, active: m.active, createdAt: m.createdAt, note: m.note });
