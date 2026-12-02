import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import * as db from '@/lib/store';
import { sign } from '@/lib/auth';
import { COOKIE, getTeam, log } from '@/lib/server';
import type { Member } from '@/lib/types';
export const dynamic = 'force-dynamic';
export async function GET(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const team = await getTeam();
  const id = team ? await db.hget<string>('tokens', token) : null;
  const m = id ? await db.hget<Member>('members', id) : null;
  if (!team || !m || !m.active) return NextResponse.redirect(new URL('/login?e=url', req.url));
  (await cookies()).set(COOKIE, sign({ k: 'm', id: m.id, exp: Date.now() + 30 * 864e5 }, team.secret), {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 30 * 86400 });
  await log(m, 'ログイン', '専用URL');
  return NextResponse.redirect(new URL('/me', req.url));
}
