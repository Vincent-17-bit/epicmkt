import ui from "../styles/ui.module.css";

/** The title block every seller screen starts with: the title, one short line under it, and the page's main actions. */
export default function PageHead({ title, sub, children, className }) {
  return (
    <header className={`${ui.pageHead}${className ? ` ${className}` : ""}`}>
      <div className={ui.pageHeadText}>
        <h1>{title}</h1>
        {sub ? <p className={ui.pageSub}>{sub}</p> : null}
      </div>
      {children ? <div className={ui.pageActions}>{children}</div> : null}
    </header>
  );
}
