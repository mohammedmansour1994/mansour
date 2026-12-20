"use client";

import Link from "next/link";
import type { ReactNode } from "react";

/** Small, safe Markdown: headings, bullets, tables, **bold** and [links](/path). */
function inline(s: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    if (m[1]) out.push(<strong key={`${key}b${i++}`}>{m[1]}</strong>);
    else if (m[3].startsWith("/") && !m[3].startsWith("//") && !m[3].includes("\\"))
      out.push(
        <Link key={`${key}l${i++}`} href={m[3]} className="font-semibold text-brand underline-offset-2 hover:underline">
          {m[2]}
        </Link>,
      );
    else if (/^https:\/\//.test(m[3]))
      out.push(
        <a key={`${key}l${i++}`} href={m[3]} target="_blank" rel="noreferrer" className="font-semibold text-brand hover:underline">
          {m[2]}
        </a>,
      );
    else out.push(m[2]);
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}

export function Markdown({ text }: { text: string }) {
  const lines = text.split("\n");
  const blocks: ReactNode[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^\s*\|.*\|\s*$/.test(l)) {
      const rows: string[][] = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
        if (!/^\s*\|[\s:|-]+\|\s*$/.test(lines[i])) rows.push(lines[i].trim().slice(1, -1).split("|").map((c) => c.trim()));
        i++;
      }
      i--;
      blocks.push(
        <div key={i} className="thin-scroll my-2 overflow-x-auto rounded-xl ring-1 ring-slate-200">
          <table className="w-full text-[13px]">
            <thead className="bg-slate-50 text-slate-600">
              <tr>{rows[0]?.map((c, j) => <th key={j} className="px-3 py-2 text-start font-semibold">{inline(c, `h${i}${j}`)}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.slice(1).map((r, k) => (
                <tr key={k}>{r.map((c, j) => <td key={j} className="px-3 py-1.5 text-slate-700">{inline(c, `c${i}${k}${j}`)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
    } else if (/^\s*[-*•]\s+/.test(l)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*[-*•]\s+/, ""));
      i--;
      blocks.push(
        <ul key={i} className="my-1.5 list-disc space-y-1 ps-5">
          {items.map((x, j) => <li key={j}>{inline(x, `u${i}${j}`)}</li>)}
        </ul>,
      );
    } else if (/^\s*\d+[.)]\s+/.test(l)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*\d+[.)]\s+/, ""));
      i--;
      blocks.push(
        <ol key={i} className="my-1.5 list-decimal space-y-1 ps-5">
          {items.map((x, j) => <li key={j}>{inline(x, `o${i}${j}`)}</li>)}
        </ol>,
      );
    } else if (/^#{1,4}\s/.test(l)) {
      blocks.push(<div key={i} className="mt-2 font-extrabold text-slate-900">{inline(l.replace(/^#+\s/, ""), `t${i}`)}</div>);
    } else if (l.trim()) {
      blocks.push(<p key={i} className="my-1">{inline(l, `p${i}`)}</p>);
    }
  }
  return <div className="leading-7">{blocks}</div>;
}

