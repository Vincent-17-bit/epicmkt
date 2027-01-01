function Inline({ parts, LinkComponent }) {
  return parts.map((p, i) => {
    if (p.t === "strong") return <strong key={i}>{p.v}</strong>;
    if (p.t === "em") return <em key={i}>{p.v}</em>;
    if (p.t === "link") {
      return p.href.startsWith("/")
        ? (LinkComponent ? <LinkComponent key={i} to={p.href}>{p.v}</LinkComponent> : <a key={i} href={p.href}>{p.v}</a>)
        : <a key={i} href={p.href} target="_blank" rel="noopener noreferrer">{p.v}</a>;
    }
    return p.v;
  });
}

/**
 * Renders blocks from ../lib/markdownLite.js as React elements (no HTML strings, so stored text cannot inject markup).
 * An app with a router passes its Link as LinkComponent, so site links do not reload the page.
 */
export default function MarkdownBlocks({ blocks, paragraphClass, LinkComponent }) {
  return blocks.map((b, i) => {
    if (b.type === "ul") return <ul key={i}>{b.items.map((it, j) => <li key={j}><Inline parts={it} LinkComponent={LinkComponent} /></li>)}</ul>;
    if (b.type === "ol") return <ol key={i}>{b.items.map((it, j) => <li key={j}><Inline parts={it} LinkComponent={LinkComponent} /></li>)}</ol>;
    if (b.type === "h3") return <h3 key={i}><Inline parts={b.inline} LinkComponent={LinkComponent} /></h3>;
    if (b.type === "h2") return <h3 key={i}><Inline parts={b.inline} LinkComponent={LinkComponent} /></h3>;
    return <p key={i} className={paragraphClass}><Inline parts={b.inline} LinkComponent={LinkComponent} /></p>;
  });
}
