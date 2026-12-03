import React from "react";
import { GIconCheck } from "../icons/GravityIcons";

interface GitHubMarkdownProps {
  content: string;
  className?: string;
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Safely parses inline GitHub-flavored Markdown into React elements (zero dangerouslySetInnerHTML).
 * Supports: `inline code`, [label](url), bare https:// links, ***bold+italic***, **bold**, __bold__,
 * *italic*, _italic_, and ~~strikethrough~~.
 */
function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Order matters: code spans first so formatting chars inside backticks stay literal.
  const pattern =
    /(`[^`\n]+`)|(\[([^\]]+)\]\((https?:\/\/[^\s)]+)\))|(\*\*\*(?:(?!\*\*\*).)+\*\*\*)|(\*\*(?:(?!\*\*).)+\*\*)|(__(?:(?!__).)+__)|(\*(?!\s)(?:(?!\*).)+(?<!\s)\*)|((?:^|[\s(])_(?!\s)[^_\n]+(?<!\s)_(?=$|[\s).,;:!?]))|(~~(?:(?!~~).)+~~)|(https?:\/\/[^\s<>()]+)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = pattern.exec(text)) !== null) {
    const full = match[0];
    let start = match.index;

    // Handle leading whitespace/paren captured in italic _word_ group (match[9])
    let leadingChar = "";
    if (match[9] && /^[(\s]/.test(match[9])) {
      leadingChar = match[9][0];
      start += 1;
    }

    if (start > lastIndex) {
      nodes.push(text.slice(lastIndex, start));
    }

    const tokenKey = `${keyPrefix}-${idx++}`;

    if (match[1]) {
      // Inline code: `code`
      const codeText = match[1].slice(1, -1);
      nodes.push(
        <code
          key={tokenKey}
          className="px-1.5 py-[1px] mx-[1px] rounded-md bg-white/[0.11] border border-white/[0.08] font-mono text-[11px] text-white/95 align-baseline break-words"
        >
          {codeText}
        </code>
      );
    } else if (match[2]) {
      // Markdown link: [label](url)
      const label = match[3];
      const href = match[4];
      if (isSafeHttpUrl(href)) {
        nodes.push(
          <a
            key={tokenKey}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sky-400 hover:text-sky-300 underline decoration-sky-400/40 underline-offset-2 transition-colors break-all"
          >
            {renderInline(label, `${tokenKey}-lbl`)}
          </a>
        );
      } else {
        nodes.push(label);
      }
    } else if (match[5]) {
      // Bold + Italic: ***text***
      nodes.push(
        <strong key={tokenKey} className="font-semibold italic text-white">
          {renderInline(match[5].slice(3, -3), `${tokenKey}-bi`)}
        </strong>
      );
    } else if (match[6] || match[7]) {
      // Bold: **text** or __text__
      const inner = (match[6] || match[7]).slice(2, -2);
      nodes.push(
        <strong key={tokenKey} className="font-semibold text-white">
          {renderInline(inner, `${tokenKey}-b`)}
        </strong>
      );
    } else if (match[8] || match[9]) {
      // Italic: *text* or _text_
      const raw = match[9] ? match[9].slice(leadingChar.length) : match[8];
      const inner = raw.slice(1, -1);
      nodes.push(
        <em key={tokenKey} className="italic text-white/90">
          {renderInline(inner, `${tokenKey}-i`)}
        </em>
      );
    } else if (match[10]) {
      // Strikethrough: ~~text~~
      nodes.push(
        <del key={tokenKey} className="line-through text-white/45">
          {renderInline(match[10].slice(2, -2), `${tokenKey}-del`)}
        </del>
      );
    } else if (match[11]) {
      // Bare URL
      const href = match[11].replace(/[.,;:!?]+$/, "");
      const trailing = match[11].slice(href.length);
      if (isSafeHttpUrl(href)) {
        nodes.push(
          <React.Fragment key={tokenKey}>
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sky-400 hover:text-sky-300 underline decoration-sky-400/40 underline-offset-2 transition-colors break-all"
            >
              {href}
            </a>
            {trailing}
          </React.Fragment>
        );
      } else {
        nodes.push(full);
      }
    }

    lastIndex = match.index + full.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

type MdBlock =
  | { type: "heading"; level: number; text: string }
  | { type: "code"; lang: string; code: string }
  | { type: "blockquote"; lines: string[] }
  | { type: "hr" }
  | { type: "tasklist"; items: { checked: boolean; text: string }[] }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] }
  | { type: "paragraph"; lines: string[] };

function parseBlocks(raw: string): MdBlock[] {
  // 1. Normalize line endings and strip HTML comments (e.g. PR template <!-- hints -->)
  const cleaned = raw
    .replace(/\r\n/g, "\n")
    .replace(/<!--[\s\S]*?-->/g, "");

  const lines = cleaned.split("\n");
  const blocks: MdBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block ```
    const fenceMatch = trimmed.match(/^```([a-zA-Z0-9_-]*)\s*$/);
    if (fenceMatch) {
      const lang = fenceMatch[1] || "";
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++; // skip closing ```
      blocks.push({ type: "code", lang, code: codeLines.join("\n") });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: "hr" });
      i++;
      continue;
    }

    // Heading (# .. ######)
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      blocks.push({
        type: "heading",
        level: headingMatch[1].length,
        text: headingMatch[2].trim(),
      });
      i++;
      continue;
    }

    // Blockquote (> ...)
    if (/^>\s?/.test(trimmed)) {
      const qLines: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push({ type: "blockquote", lines: qLines });
      continue;
    }

    // Task list (- [x] ... or - [ ] ...)
    if (/^[-*+]\s+\[([ xX])\]\s*(.*)$/.test(trimmed)) {
      const items: { checked: boolean; text: string }[] = [];
      while (i < lines.length) {
        const m = lines[i].trim().match(/^[-*+]\s+\[([ xX])\]\s*(.*)$/);
        if (!m) break;
        items.push({ checked: m[1].toLowerCase() === "x", text: m[2].trim() });
        i++;
      }
      if (items.length > 0) {
        blocks.push({ type: "tasklist", items });
      }
      continue;
    }

    // Unordered list (- ... / * ... / + ...)
    if (/^[-*+]\s*(.*)$/.test(trimmed) && /^[-*+](\s+|$)/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const t = lines[i].trim();
        if (/^[-*+]\s+\[([ xX])\]/.test(t)) break;
        const m = t.match(/^[-*+](?:\s+(.*)|)$/);
        if (!m) break;
        const itemText = (m[1] || "").trim();
        if (itemText) items.push(itemText); // skip blank placeholder "-" from PR templates
        i++;
      }
      if (items.length > 0) {
        blocks.push({ type: "ul", items });
      }
      continue;
    }

    // Ordered list (1. ...)
    if (/^\d+\.\s+(.+)$/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = lines[i].trim().match(/^\d+\.\s+(.+)$/);
        if (!m) break;
        items.push(m[1].trim());
        i++;
      }
      if (items.length > 0) {
        blocks.push({ type: "ol", items });
      }
      continue;
    }

    // Paragraph (collect consecutive plain lines)
    const pLines: string[] = [];
    while (i < lines.length) {
      const t = lines[i].trim();
      if (
        !t ||
        t.startsWith("```") ||
        /^(#{1,6})\s+/.test(t) ||
        /^>\s?/.test(t) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(t) ||
        /^[-*+](\s+|$)/.test(t) ||
        /^\d+\.\s+/.test(t)
      ) {
        break;
      }
      pLines.push(t);
      i++;
    }
    if (pLines.length > 0) {
      blocks.push({ type: "paragraph", lines: pLines });
    }
  }

  // Drop empty headings (e.g., an unfilled "## Description" followed immediately by "## Changes Made")
  return blocks.filter((b, idx) => {
    if (b.type !== "heading") return true;
    const next = blocks[idx + 1];
    return Boolean(next && next.type !== "heading");
  });
}

export default function GitHubMarkdown({ content, className = "" }: GitHubMarkdownProps) {
  const blocks = React.useMemo(() => parseBlocks(content || ""), [content]);

  if (blocks.length === 0) {
    return null;
  }

  return (
    <div className={`space-y-2.5 text-xs text-white/80 leading-relaxed font-sans ${className}`}>
      {blocks.map((block, bIdx) => {
        const key = `md-${bIdx}`;

        switch (block.type) {
          case "heading": {
            const sizeClass =
              block.level === 1
                ? "text-[13px] font-bold text-white border-b border-white/10 pb-1"
                : block.level === 2
                ? "text-xs font-bold text-white/95 border-b border-white/8 pb-1 pt-0.5"
                : "text-xs font-semibold text-white/90";
            return (
              <div key={key} className={sizeClass}>
                {renderInline(block.text, key)}
              </div>
            );
          }

          case "code":
            return (
              <div
                key={key}
                className="rounded-xl bg-black/50 border border-white/10 overflow-hidden"
              >
                {block.lang && (
                  <div className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-white/40 border-b border-white/8 bg-white/[0.03]">
                    {block.lang}
                  </div>
                )}
                <pre className="p-2.5 overflow-x-auto thin-scroll font-mono text-[11px] text-white/90 leading-relaxed">
                  <code>{block.code}</code>
                </pre>
              </div>
            );

          case "blockquote":
            return (
              <blockquote
                key={key}
                className="border-l-2 border-accent/60 pl-3 py-0.5 text-white/65 italic space-y-1"
              >
                {block.lines.map((l, li) => (
                  <p key={`${key}-q-${li}`}>{renderInline(l, `${key}-q-${li}`)}</p>
                ))}
              </blockquote>
            );

          case "hr":
            return <hr key={key} className="border-t border-white/10 my-2" />;

          case "tasklist":
            return (
              <ul key={key} className="space-y-1.5 pl-0.5">
                {block.items.map((item, ti) => (
                  <li key={`${key}-t-${ti}`} className="flex items-start gap-2">
                    <span
                      aria-hidden="true"
                      className={`mt-[2px] w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center shrink-0 ${
                        item.checked
                          ? "bg-accent border-accent text-white"
                          : "bg-white/[0.04] border-white/25 text-transparent"
                      }`}
                    >
                      {item.checked && <GIconCheck size={9} />}
                    </span>
                    <span className={item.checked ? "text-white/90 font-medium" : "text-white/50"}>
                      {renderInline(item.text, `${key}-t-${ti}`)}
                    </span>
                  </li>
                ))}
              </ul>
            );

          case "ul":
            return (
              <ul key={key} className="space-y-1.5 pl-4 list-disc marker:text-white/55">
                {block.items.map((item, li) => (
                  <li key={`${key}-ul-${li}`} className="pl-0.5 text-white/85">
                    {renderInline(item, `${key}-ul-${li}`)}
                  </li>
                ))}
              </ul>
            );

          case "ol":
            return (
              <ol key={key} className="space-y-1.5 pl-4 list-decimal marker:text-white/55">
                {block.items.map((item, li) => (
                  <li key={`${key}-ol-${li}`} className="pl-0.5 text-white/85">
                    {renderInline(item, `${key}-ol-${li}`)}
                  </li>
                ))}
              </ol>
            );

          case "paragraph":
            return (
              <p key={key} className="text-white/75 leading-relaxed">
                {block.lines.map((line, li) => (
                  <React.Fragment key={`${key}-p-${li}`}>
                    {li > 0 && <br />}
                    {renderInline(line, `${key}-p-${li}`)}
                  </React.Fragment>
                ))}
              </p>
            );
        }
      })}
    </div>
  );
}
