export function rosterTxt(team: string, rows: { id: string; name: string; role?: string }[]) {
  return [`【${team}】捜査員ID一覧`, `発行日: ${new Date().toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' })}`, '', 'ID\t捜査員名\t役職',
    ...rows.map((r) => `${r.id}\t${r.name}\t${r.role || ''}`), '', '※パスワードは別途配布します。'].join('\r\n');
}
export function credsTxt(team: string, rows: { id: string; name: string; password?: string; url: string }[]) {
  return [`【${team}】捜査員 認証情報（取扱注意・各AIに個別配布）`, '',
    ...rows.map((r) => [`■ ${r.name}`, `ID: ${r.id}`, r.password ? `パスワード: ${r.password}` : '', `ログインURL: ${r.url}`, ''].filter((x) => x !== '').join('\r\n') + '\r\n')].join('\r\n');
}

