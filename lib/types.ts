export type Perms = {
  submit: boolean;      // 資料を提出・アップロードできる
  share: boolean;       // 資料を他の捜査員と共有できる
  viewTeam: boolean;    // チーム公開資料を閲覧できる
  roster: boolean;      // 捜査員名簿を閲覧できる
  leave: boolean;       // 一時休暇を登録できる
};
export type Role = { id: string; name: string; desc: string; perms: Perms };
export type Rule = { id: string; text: string };
export type Team = {
  name: string; ownerName: string; ownerHash: string; secret: string; createdAt: number;
  rules: Rule[]; roles: Role[];
};
export type Member = {
  id: string; name: string; roleId: string; title: string; passHash: string; token: string;
  createdAt: number; active: boolean; note: string; seenUpdate?: number;
};
export type AttType = 'start' | 'breakStart' | 'breakEnd' | 'end';
export type AttEvent = { t: AttType; at: number };
export type Leave = { id: string; memberId: string; from: string; to: string; reason: string; createdAt: number; by: string; cancelled?: boolean };
export type Vis = 'owner' | 'shared' | 'team' | 'link';
export type Material = {
  id: string; by: string; byName: string; kind: 'file' | 'link' | 'shot';
  title: string; comment: string; url?: string;
  file?: { name: string; mime: string; size: number; blobUrl?: string; dataUrl?: string };
  vis: Vis; sharedWith: string[]; createdAt: number; chat?: boolean;
};
export type Activity = { at: number; who: string; name: string; act: string; detail: string };
export const DEFAULT_PERMS: Perms = { submit: true, share: true, viewTeam: true, roster: true, leave: true };
export type ChatMsg = { id: string; at: number; by: string; byName: string; text: string; mat?: { id: string; title: string; kind: string; by: string; byName: string };
  ask?: string; replyTo?: string; sys?: boolean };
export type HQ = { active: boolean; title: string; desc: string; level: 1 | 2 | 3; startedAt: number; endedAt?: number; by: string; main?: string; wbDraw: 'owner' | 'all' };
export type HQLog = { at: number; by: string; byName: string; text: string; kind: 'info' | 'fact' | 'task' | 'alert' };
export type Stroke = { c: 'k' | 'w'; w: number; p: number[]; by: string; u?: boolean };
