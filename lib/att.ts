import type { AttEvent, AttType } from './types';
export const TZ = 9 * 3600e3; // JST
export const jstDate = (ms: number) => new Date(ms + TZ).toISOString().slice(0, 10);
export const jstTime = (ms: number) => new Date(ms + TZ).toISOString().slice(11, 16);
export const jstDT = (ms: number) => jstDate(ms).replace(/-/g, '/') + ' ' + jstTime(ms);
export const fmtDur = (ms: number) => { const m = Math.round(ms / 60000); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
export type Status = 'off' | 'working' | 'break';
export function statusOf(ev: AttEvent[]): Status {
  const last = ev[ev.length - 1];
  if (!last || last.t === 'end') return 'off';
  return last.t === 'breakStart' ? 'break' : 'working';
}
export const ALLOWED: Record<Status, AttType[]> = { off: ['start'], working: ['breakStart', 'end'], break: ['breakEnd', 'end'] };
export const ATT_LABEL: Record<AttType, string> = { start: '勤務開始', breakStart: '休憩開始', breakEnd: '休憩終了', end: '勤務終了' };
export const STATUS_LABEL: Record<Status, string> = { off: '勤務外', working: '勤務中', break: '休憩中' };
export type Shift = { start: number; end: number | null; breaks: { s: number; e: number | null }[]; workMs: number; breakMs: number; day: string };
export function shifts(ev: AttEvent[], now = Date.now()): Shift[] {
  const out: Shift[] = []; let cur: Shift | null = null;
  for (const e of [...ev].sort((a, b) => a.at - b.at)) {
    if (e.t === 'start') { cur = { start: e.at, end: null, breaks: [], workMs: 0, breakMs: 0, day: jstDate(e.at) }; out.push(cur); }
    else if (!cur) continue;
    else if (e.t === 'breakStart') cur.breaks.push({ s: e.at, e: null });
    else if (e.t === 'breakEnd') { const b = cur.breaks[cur.breaks.length - 1]; if (b && b.e == null) b.e = e.at; }
    else if (e.t === 'end') { cur.breaks.forEach((b) => { if (b.e == null) b.e = e.at; }); cur.end = e.at; cur = null; }
  }
  for (const s of out) {
    const end = s.end ?? now;
    s.breakMs = s.breaks.reduce((a, b) => a + ((b.e ?? now) - b.s), 0);
    s.workMs = Math.max(0, end - s.start - s.breakMs);
  }
  return out;
}
export function summarize(sh: Shift[]) {
  const days = new Set(sh.map((s) => s.day));
  return { days: days.size, work: sh.reduce((a, s) => a + s.workMs, 0), brk: sh.reduce((a, s) => a + s.breakMs, 0), count: sh.length };
}
