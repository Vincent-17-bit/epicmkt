// The longer explanation of a page, folded away so the content starts at the top of the screen.
export default function HowItWorks({ children }) {
  return (
    <details className="how">
      <summary>How this works</summary>
      <div className="how__body">{children}</div>
    </details>
  );
}
