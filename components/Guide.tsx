'use client';
import { useEffect, useState } from 'react';
export default function Guide() {
  const [html, setHtml] = useState('');
  useEffect(() => {
    Promise.all([fetch('/api/guide').then((r) => r.text()), import('marked')]).then(([md, mk]) => setHtml(mk.marked.parse(md, { async: false, gfm: true }) as string));
  }, []);
  return <article className="mddoc guide" style={{ maxWidth: 900 }} dangerouslySetInnerHTML={{ __html: html }} />;
}
