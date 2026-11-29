// Minimal, safe markdown for AI-generated text: headings, bullet/numbered lists,
// **bold** and paragraphs. Builds React elements (no innerHTML), so it can't inject markup.
import { ReactNode } from 'react';

function inline(text: string, keyPrefix: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    /^\*\*[^*]+\*\*$/.test(part) ? (
      <strong key={`${keyPrefix}-${i}`} className="font-semibold text-gray-900">
        {part.slice(2, -2)}
      </strong>
    ) : (
      part.replace(/\*\*/g, '')
    )
  );
}

export default function Markdown({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let paragraph: string[] = [];

  const flushParagraph = () => {
    if (!paragraph.length) return;
    const k = blocks.length;
    blocks.push(
      <p key={k} className="leading-relaxed text-gray-800">
        {inline(paragraph.join(' '), `p${k}`)}
      </p>
    );
    paragraph = [];
  };
  const flushList = () => {
    if (!list) return;
    const k = blocks.length;
    const items = list.items.map((item, i) => (
      <li key={i} className="leading-relaxed text-gray-800">
        {inline(item, `l${k}-${i}`)}
      </li>
    ));
    blocks.push(
      list.ordered ? (
        <ol key={k} className="list-decimal space-y-1 pl-5">{items}</ol>
      ) : (
        <ul key={k} className="list-disc space-y-1 pl-5 marker:text-gray-400">{items}</ul>
      )
    );
    list = null;
  };

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    const bullet = line.match(/^[-*•]\s+(.*)$/);
    const numbered = line.match(/^\d+[.)]\s+(.*)$/);

    if (!line) {
      flushParagraph();
      flushList();
    } else if (heading) {
      flushParagraph();
      flushList();
      const k = blocks.length;
      const level = heading[1].length;
      blocks.push(
        <h4
          key={k}
          className={level <= 2 ? 'pt-2 text-base font-semibold text-gray-900' : 'pt-1 text-sm font-semibold text-gray-900'}
        >
          {inline(heading[2].replace(/\*\*/g, ''), `h${k}`)}
        </h4>
      );
    } else if (bullet || numbered) {
      flushParagraph();
      const ordered = !bullet;
      if (list && list.ordered !== ordered) flushList();
      if (!list) list = { ordered, items: [] };
      list.items.push((bullet || numbered)![1]);
    } else {
      flushList();
      paragraph.push(line);
    }
  }
  flushParagraph();
  flushList();

  return <div className="space-y-3 text-sm">{blocks}</div>;
}
