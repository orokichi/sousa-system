import { Redis } from '@upstash/redis';
const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const redis = url && token ? new Redis({ url, token, automaticDeserialization: false }) : null;
import { neon } from '@neondatabase/serverless';
const pgUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
const sql = !redis && pgUrl ? neon(pgUrl) : null;
export const hasRedis = !!redis || !!sql;
let ready: Promise<unknown> | null = null;
const pg = async () => {
  if (!ready) ready = (async () => {
    await sql!.query('create table if not exists sousa_kv (k text primary key, v text not null)');
    await sql!.query('create table if not exists sousa_h (k text not null, f text not null, v text not null, primary key (k, f))');
    await sql!.query('create table if not exists sousa_l (id bigserial primary key, k text not null, v text not null)');
    await sql!.query('create index if not exists sousa_l_k on sousa_l (k, id)');
  })();
  await ready;
};
const Q = async (text: string, params: unknown[] = []) => { await pg(); return (await sql!.query(text, params)) as Record<string, unknown>[]; };
const P = 'sousa:';
type Mem = { kv: Map<string, string>; h: Map<string, Map<string, string>>; l: Map<string, string[]> };
const g = globalThis as unknown as { __mem?: Mem };
const mem: Mem = g.__mem || (g.__mem = { kv: new Map(), h: new Map(), l: new Map() });
const j = (v: unknown) => JSON.stringify(v);
const p = <T>(s: string | null | undefined): T | null => (s == null ? null : (JSON.parse(s) as T));

export async function get<T>(k: string): Promise<T | null> {
  if (sql) { const r = await Q('select v from sousa_kv where k = $1', [k]); return p<T>(r[0]?.v as string); }
  if (redis) return p<T>(await redis.get<string>(P + k));
  return p<T>(mem.kv.get(k));
}
export async function set(k: string, v: unknown) {
  if (sql) { await Q('insert into sousa_kv (k, v) values ($1, $2) on conflict (k) do update set v = excluded.v', [k, j(v)]); return; }
  if (redis) await redis.set(P + k, j(v)); else mem.kv.set(k, j(v));
}
export async function hget<T>(k: string, f: string): Promise<T | null> {
  if (sql) { const r = await Q('select v from sousa_h where k = $1 and f = $2', [k, f]); return p<T>(r[0]?.v as string); }
  if (redis) return p<T>(await redis.hget<string>(P + k, f));
  return p<T>(mem.h.get(k)?.get(f));
}
export async function hset(k: string, f: string, v: unknown) {
  if (sql) { await Q('insert into sousa_h (k, f, v) values ($1, $2, $3) on conflict (k, f) do update set v = excluded.v', [k, f, j(v)]); return; }
  if (redis) await redis.hset(P + k, { [f]: j(v) });
  else { if (!mem.h.has(k)) mem.h.set(k, new Map()); mem.h.get(k)!.set(f, j(v)); }
}
export async function hdel(k: string, f: string) {
  if (sql) { await Q('delete from sousa_h where k = $1 and f = $2', [k, f]); return; }
  if (redis) await redis.hdel(P + k, f); else mem.h.get(k)?.delete(f);
}
export async function hall<T>(k: string): Promise<T[]> {
  if (sql) { const r = await Q('select v from sousa_h where k = $1', [k]); return r.map((x) => JSON.parse(x.v as string) as T); }
  if (redis) {
    const r = (await redis.hgetall<Record<string, string>>(P + k)) || {};
    return Object.values(r).map((s) => (typeof s === 'string' ? JSON.parse(s) : s) as T);
  }
  return [...(mem.h.get(k)?.values() || [])].map((s) => JSON.parse(s) as T);
}
export async function rpush(k: string, v: unknown, cap = 0) {
  if (sql) { await Q('insert into sousa_l (k, v) values ($1, $2)', [k, j(v)]);
    if (cap && Math.random() < 0.05) await Q('delete from sousa_l where k = $1 and id < (select coalesce(min(id), 0) from (select id from sousa_l where k = $2 order by id desc limit $3) t)', [k, k, cap]); return; }
  if (redis) { await redis.rpush(P + k, j(v)); if (cap) await redis.ltrim(P + k, -cap, -1); }
  else { const a = mem.l.get(k) || []; a.push(j(v)); if (cap && a.length > cap) a.splice(0, a.length - cap); mem.l.set(k, a); }
}
export async function lall<T>(k: string): Promise<T[]> {
  if (sql) { const r = await Q('select v from sousa_l where k = $1 order by id', [k]); return r.map((x) => JSON.parse(x.v as string) as T); }
  if (redis) { const r = (await redis.lrange<string>(P + k, 0, -1)) || []; return r.map((s) => (typeof s === 'string' ? JSON.parse(s) : s) as T); }
  return (mem.l.get(k) || []).map((s) => JSON.parse(s) as T);
}
export async function del(k: string) { if (sql) { await Q('delete from sousa_kv where k = $1', [k]); await Q('delete from sousa_h where k = $1', [k]); await Q('delete from sousa_l where k = $1', [k]); return; } if (redis) await redis.del(P + k); else { mem.kv.delete(k); mem.h.delete(k); mem.l.delete(k); } }
// 増分取得: after より新しい要素（id付き）。after<0 なら末尾 n 件。
export async function lsince<T>(k: string, after: number, n = 200): Promise<{ i: number; v: T }[]> {
  if (sql) {
    const r = after < 0
      ? (await Q('select id, v from (select id, v from sousa_l where k = $1 order by id desc limit $2) t order by id', [k, n]))
      : (await Q('select id, v from sousa_l where k = $1 and id > $2 order by id limit $3', [k, after, n]));
    return r.map((x) => ({ i: Number(x.id), v: JSON.parse(x.v as string) as T }));
  }
  const a = redis ? ((await redis.lrange<string>(P + k, 0, -1)) || []) : (mem.l.get(k) || []);
  const all = a.map((s, i) => ({ i: i + 1, v: (typeof s === 'string' ? JSON.parse(s) : s) as T }));
  return after < 0 ? all.slice(-n) : all.filter((x) => x.i > after).slice(0, n);
}
