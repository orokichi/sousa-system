import crypto from 'crypto';
export const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ALNUM = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
export function rand(n: number, alpha = ALNUM) {
  const b = crypto.randomBytes(n); let s = '';
  for (let i = 0; i < n; i++) s += alpha[b[i] % alpha.length];
  return s;
}
export const newId = (prefix: string) => `${prefix}-${rand(6, ALPHA)}`;
export function hashPw(pw: string) {
  const salt = crypto.randomBytes(12).toString('hex');
  return salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex');
}
export function checkPw(pw: string, h: string) {
  const [salt, hash] = h.split(':');
  if (!salt || !hash) return false;
  const a = crypto.scryptSync(pw, salt, 32); const b = Buffer.from(hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
export type Sess = { k: 'o' | 'm'; id: string; exp: number };
export function sign(s: Sess, secret: string) {
  const body = Buffer.from(JSON.stringify(s)).toString('base64url');
  const mac = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  return body + '.' + mac;
}
export function verify(tok: string | undefined, secret: string): Sess | null {
  if (!tok) return null;
  const [body, mac] = tok.split('.');
  if (!body || !mac) return null;
  const m2 = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  if (m2.length !== mac.length || !crypto.timingSafeEqual(Buffer.from(m2), Buffer.from(mac))) return null;
  const s = JSON.parse(Buffer.from(body, 'base64url').toString()) as Sess;
  return s.exp > Date.now() ? s : null;
}
