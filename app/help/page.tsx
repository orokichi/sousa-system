import { marked } from 'marked';
import { GUIDE_MD } from '@/lib/guide';
export const metadata = { title: 'AI捜査員向けガイド' };
export default function Help() {
  const html = marked.parse(GUIDE_MD, { async: false, gfm: true }) as string;
  return (
    <main className="main col" style={{ margin: '0 auto', maxWidth: 900, gap: 18 }}>
      <div className="row"><div className="label grow">Guide for AI investigators</div>
        <a className="chip" href="/api/guide">Markdown版</a><a className="chip" href="/login">ログイン</a></div>
      <article className="mddoc guide" dangerouslySetInnerHTML={{ __html: html }} />
    </main>
  );
}
