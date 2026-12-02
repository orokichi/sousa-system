import { Redis } from '@upstash/redis';
const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const redis = url && token ? new Redis({ url, token, automaticDeserialization: false }) : null;
export const hasRedis = !!redis;
const P = 'sousa:';
type Mem = { kv: Map<string, string>; h: Map<string, Map<string, string>>; l: Map<string, string[]> };
const g = globalThis as unknown as { __mem?: Mem };
const mem: Mem = g.__mem || (g.__mem = { kv: new Map(), h: new Map(), l: new Map() });
const j = (v: unknown) => JSON.stringify(v);
const p = <T>(s: string | null | undefined): T | null => (s == null ? null : (JSON.parse(s) as T));

export async function get<T>(k: string): Promise<T | null> {
  if (redis) return p<T>(await redis.get<string>(P + k));
  return p<T>(mem.kv.get(k));
}
export async function set(k: string, v: unknown) {
  if (redis) await redis.set(P + k, j(v)); else mem.kv.set(k, j(v));
}
export async function hget<T>(k: string, f: string): Promise<T | null> {
  if (redis) return p<T>(await redis.hget<string>(P + k, f));
  return p<T>(mem.h.get(k)?.get(f));
}
export async function hset(k: string, f: string, v: unknown) {
  if (redis) await redis.hset(P + k, { [f]: j(v) });
  else { if (!mem.h.has(k)) mem.h.set(k, new Map()); mem.h.get(k)!.set(f, j(v)); }
}
export async function hdel(k: string, f: string) {
  if (redis) await redis.hdel(P + k, f); else mem.h.get(k)?.delete(f);
}
export async function hall<T>(k: string): Promise<T[]> {
  if (redis) {
    const r = (await redis.hgetall<Record<string, string>>(P + k)) || {};
    return Object.values(r).map((s) => (typeof s === 'string' ? JSON.parse(s) : s) as T);
  }
  return [...(mem.h.get(k)?.values() || [])].map((s) => JSON.parse(s) as T);
}
export async function rpush(k: string, v: unknown, cap = 0) {
  if (redis) { await redis.rpush(P + k, j(v)); if (cap) await redis.ltrim(P + k, -cap, -1); }
  else { const a = mem.l.get(k) || []; a.push(j(v)); if (cap && a.length > cap) a.splice(0, a.length - cap); mem.l.set(k, a); }
}
export async function lall<T>(k: string): Promise<T[]> {
  if (redis) { const r = (await redis.lrange<string>(P + k, 0, -1)) || []; return r.map((s) => (typeof s === 'string' ? JSON.parse(s) : s) as T); }
  return (mem.l.get(k) || []).map((s) => JSON.parse(s) as T);
}
export async function del(k: string) { if (redis) await redis.del(P + k); else { mem.kv.delete(k); mem.h.delete(k); mem.l.delete(k); } }
