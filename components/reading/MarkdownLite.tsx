"use client";

import { Fragment } from "react";

/**
 * Minimal markdown renderer for our chapter floor bodies.
 * Supports: paragraphs, bullet lists, headings (### / ####), inline code, bold,
 * italics, and blockquotes. Intentionally light — the content is curated.
 */
export function MarkdownLite({ text }: { text: string }) {
  const blocks = parseBlocks(text);
  return (
    <div className="prose-city">
      {blocks.map((b, i) => (
        <Fragment key={i}>{renderBlock(b)}</Fragment>
      ))}
    </div>
  );
}

type Block =
  | { type: "heading"; level: 3 | 4; text: string }
  | { type: "paragraph"; text: string }
  | { type: "quote"; text: string }
  | { type: "list"; items: string[] };

function parseBlocks(text: string): Block[] {
  const lines = text.replace(/\r/g, "").split("\n");
  const out: Block[] = [];
  let buf: string[] = [];
  let mode: "para" | "list" | "quote" | null = null;

  const flush = () => {
    if (!buf.length) return;
    if (mode === "list") {
      out.push({ type: "list", items: buf.map((l) => l.replace(/^-\s+/, "")) });
    } else if (mode === "quote") {
      out.push({
        type: "quote",
        text: buf.map((l) => l.replace(/^>\s?/, "")).join(" "),
      });
    } else if (mode === "para") {
      out.push({ type: "paragraph", text: buf.join(" ") });
    }
    buf = [];
    mode = null;
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      flush();
      continue;
    }
    if (/^####\s+/.test(line)) {
      flush();
      out.push({ type: "heading", level: 4, text: line.replace(/^####\s+/, "") });
      continue;
    }
    if (/^###\s+/.test(line)) {
      flush();
      out.push({ type: "heading", level: 3, text: line.replace(/^###\s+/, "") });
      continue;
    }
    if (/^-\s+/.test(line)) {
      if (mode !== "list") flush();
      mode = "list";
      buf.push(line);
      continue;
    }
    if (/^>\s?/.test(line)) {
      if (mode !== "quote") flush();
      mode = "quote";
      buf.push(line);
      continue;
    }
    if (mode !== "para") flush();
    mode = "para";
    buf.push(line);
  }
  flush();
  return out;
}

function renderBlock(block: Block): React.ReactNode {
  switch (block.type) {
    case "heading":
      return block.level === 3 ? (
        <h3>{renderInline(block.text)}</h3>
      ) : (
        <h4>{renderInline(block.text)}</h4>
      );
    case "paragraph":
      return <p>{renderInline(block.text)}</p>;
    case "quote":
      return <blockquote>{renderInline(block.text)}</blockquote>;
    case "list":
      return (
        <ul>
          {block.items.map((it, i) => (
            <li key={i}>{renderInline(it)}</li>
          ))}
        </ul>
      );
  }
}

function renderInline(s: string): React.ReactNode {
  // Tokenize by code `..`, bold **..**, italics *..*
  const nodes: React.ReactNode[] = [];
  let rest = s;
  let key = 0;
  while (rest.length) {
    const m =
      rest.match(/`([^`]+)`/) ||
      rest.match(/\*\*([^*]+)\*\*/) ||
      rest.match(/\*([^*]+)\*/);
    if (!m || m.index === undefined) {
      nodes.push(<Fragment key={key++}>{rest}</Fragment>);
      break;
    }
    if (m.index > 0) nodes.push(<Fragment key={key++}>{rest.slice(0, m.index)}</Fragment>);
    const token = m[0];
    if (token.startsWith("`")) nodes.push(<code key={key++}>{m[1]}</code>);
    else if (token.startsWith("**")) nodes.push(<strong key={key++}>{m[1]}</strong>);
    else nodes.push(<em key={key++}>{m[1]}</em>);
    rest = rest.slice(m.index + token.length);
  }
  return nodes;
}
