import { Children, useEffect, useState } from "react";
import styles from "./FlowColumns.module.css";

/*
 * How many side-by-side columns a product list flows in on this screen: 2 on phones, 3 on small tablets, and 0 from tablets up,
 * where the list is the normal grid (every card in a row the same height). On the narrow screens the cards flow in columns instead,
 * so a short card leaves no gap: the card below simply moves up under it, as in Kilimall or Pinterest. The breakpoints are the same
 * as the grids' own (34rem, 46rem). Without matchMedia (tests, old engines) it is the grid.
 */
const QUERIES = ["(min-width: 46rem)", "(min-width: 34rem)"];

const read = () => {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return 0;
  if (window.matchMedia(QUERIES[0]).matches) return 0;
  return window.matchMedia(QUERIES[1]).matches ? 3 : 2;
};

export function useFlowColumns() {
  const [cols, setCols] = useState(read);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    const lists = QUERIES.map((q) => window.matchMedia(q));
    const update = () => setCols(read());
    lists.forEach((l) => l.addEventListener?.("change", update));
    update();
    return () => lists.forEach((l) => l.removeEventListener?.("change", update));
  }, []);
  return cols;
}

/**
 * A product list. Children are the `<li>` cards. On tablets and up it is the caller's own grid (`gridClassName`). On phones and small
 * tablets the cards are dealt into columns in turn (1st left, 2nd right, 3rd left, ...), so the order stays the same and cards added
 * later are added at the end, never shuffled. Each column stacks its cards with a small gap, whatever their heights.
 */
export default function FlowColumns({ gridClassName, children, ...rest }) {
  const cols = useFlowColumns();
  if (cols === 0) return <ul className={gridClassName} {...rest}>{children}</ul>;
  const items = Children.toArray(children);
  const columns = Array.from({ length: cols }, (_, c) => items.filter((_, i) => i % cols === c));
  const { "aria-label": label, ...other } = rest;
  return (
    <div className={styles.flow} data-flow="" role={label ? "group" : undefined} aria-label={label} {...other}>
      {columns.map((col, c) => <ul key={c} className={styles.col}>{col}</ul>)}
    </div>
  );
}
