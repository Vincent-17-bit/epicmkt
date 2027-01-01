// The small markdown subset the Content editor stores: "## " and "### " headings, paragraphs, "- " and "1. " lists, **bold**, *italic*
// and [label](/page or https://address). Anything else is plain text. No HTML is ever produced from it: the renderer builds React
// elements from these tokens, and a link whose address is not a site path or https:// is shown as plain text.

const SAFE_LINK = /^(\/(?!\/)[A-Za-z0-9_\-./#?=&%]*|https:\/\/[^\s)]+)$/;
export const isSafeLink = (href) => SAFE_LINK.test(String(href ?? ""));

/** "a **b** [c](/d)" -> [{ t: "text", v }, { t: "strong", v }, { t: "link", v, href }, ...] */
export function parseInline(text) {
  const out = [];
  const re = /\*\*(.+?)\*\*|\*(.+?)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ t: "text", v: text.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ t: "strong", v: m[1] });
    else if (m[2] !== undefined) out.push({ t: "em", v: m[2] });
    else if (isSafeLink(m[4])) out.push({ t: "link", v: m[3], href: m[4] });
    else out.push({ t: "text", v: m[3] });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ t: "text", v: text.slice(last) });
  return out;
}

/** Blocks: { type: "h2" | "h3" | "p", inline } and { type: "ul" | "ol", items: [inline, ...] }. */
export function parseBlocks(text) {
  const blocks = [];
  for (const chunk of String(text ?? "").replace(/\r\n?/g, "\n").split(/\n{2,}/)) {
    const lines = chunk.split("\n").map((l) => l.trimEnd()).filter((l) => l.trim());
    if (!lines.length) continue;
    const head = /^(#{2,3})\s+(.+)$/.exec(lines[0]);
    if (head && lines.length === 1) { blocks.push({ type: head[1].length === 2 ? "h2" : "h3", inline: parseInline(head[2]) }); continue; }
    if (lines.every((l) => /^[-*]\s+/.test(l))) { blocks.push({ type: "ul", items: lines.map((l) => parseInline(l.replace(/^[-*]\s+/, ""))) }); continue; }
    if (lines.every((l) => /^\d+\.\s+/.test(l))) { blocks.push({ type: "ol", items: lines.map((l) => parseInline(l.replace(/^\d+\.\s+/, ""))) }); continue; }
    blocks.push({ type: "p", inline: parseInline(lines.join(" ")) });
  }
  return blocks;
}

const slugOf = (text, used) => {
  const base = text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "section";
  let id = base;
  for (let n = 2; used.has(id); n += 1) id = `${base}-${n}`;
  used.add(id);
  return id;
};

/** Splits a document at its "## " headings: [{ id, title, blocks }]. Text before the first heading becomes a section titled "". */
export function splitSections(text) {
  const used = new Set();
  const sections = [];
  let current = null;
  for (const block of parseBlocks(text)) {
    if (block.type === "h2") {
      const title = block.inline.map((i) => i.v).join("");
      current = { id: slugOf(title, used), title, blocks: [] };
      sections.push(current);
    } else {
      if (!current) { current = { id: slugOf("intro", used), title: "", blocks: [] }; sections.push(current); }
      current.blocks.push(block);
    }
  }
  return sections;
}

/** "Title. Text" -> { title, text }: the key points are stored as one line each. */
export function keyPointOf(line) {
  const s = String(line);
  const at = s.indexOf(". ");
  return at > 0 && at < 80 ? { title: s.slice(0, at), text: s.slice(at + 2) } : { title: s, text: "" };
}
