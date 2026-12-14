import type { ReactNode } from "react";

function renderInlineMarkdown(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const tokenRe = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*|https?:\/\/[^\s<>()]+)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${idx++}`;
    if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code
          key={key}
          className="px-1.5 py-0.5 rounded bg-black/35 border border-white/15 font-mono text-[0.86em] text-sky-200"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={key} className="font-semibold">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else if (/^https?:\/\//i.test(token)) {
      nodes.push(
        <a
          key={key}
          href={token}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="underline decoration-white/40 hover:decoration-white text-sky-300 break-all"
          onClick={(e) => e.stopPropagation()}
        >
          {token}
        </a>
      );
    } else {
      nodes.push(token);
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

export default function SafeChatMarkdown({ text }: { text: string }) {
  const raw = String(text || "");
  const parts = raw.split(/(```[\s\S]*?```)/g);

  return (
    <>
      {parts.map((part, idx) => {
        if (part.startsWith("```") && part.endsWith("```") && part.length >= 6) {
          const inner = part.slice(3, -3);
          const firstNewline = inner.indexOf("\n");
          const hasLangHeader = firstNewline !== -1 && /^[a-zA-Z0-9_+-]{1,20}$/.test(inner.slice(0, firstNewline).trim());
          const lang = hasLangHeader ? inner.slice(0, firstNewline).trim() : "";
          const code = hasLangHeader ? inner.slice(firstNewline + 1) : inner.replace(/^\n/, "");

          return (
            <div
              key={`code-${idx}`}
              className="my-1.5 rounded-xl bg-black/50 border border-white/15 overflow-hidden text-left"
              onClick={(e) => e.stopPropagation()}
            >
              {lang && (
                <div className="px-2.5 py-0.5 text-[10px] font-mono uppercase tracking-wider text-white/45 bg-white/5 border-b border-white/10">
                  {lang}
                </div>
              )}
              <pre className="p-2.5 overflow-x-auto thin-scroll font-mono text-[12px] leading-relaxed text-emerald-200 whitespace-pre">
                <code>{code}</code>
              </pre>
            </div>
          );
        }
        return <span key={`txt-${idx}`}>{renderInlineMarkdown(part, `in-${idx}`)}</span>;
      })}
    </>
  );
}
