import { faXmark } from "@fortawesome/free-solid-svg-icons";
import { BottomSheet, Button, IconButton } from "@epicmkt/ui";
import styles from "./FilterSheet.module.css";

export default function FilterSheet({
  open,
  onClose,
  total,
  onClear,
  canClear,
  children,
  title = "Filters",
  noun = ["result", "results"],
  closeAbove = "(min-width: 1024px)",
  className = "",
  // "Apply" reads "Apply (23 results)", as on Amazon's phone filters; the default reads "Show 23 results".
  verb = "Show"
}) {
  return (
    <BottomSheet open={open} onClose={onClose} labelledBy="filter-sheet-title" closeAbove={closeAbove} className={className}>
      {open && (
        <div className={styles.inner}>
          <div className={styles.head}>
            <h2 id="filter-sheet-title" className={styles.title}>
              {title}
            </h2>
            <IconButton icon={faXmark} label={`Close ${title.toLowerCase()}`} onClick={onClose} />
          </div>
          <div className={styles.body}>{children}</div>
          <div className={styles.foot}>
            {canClear && (
              <Button variant="ghost" onClick={onClear}>
                Clear all
              </Button>
            )}
            <Button variant="dark" className={styles.show} onClick={onClose} data-empty={total === 0 || undefined}>
              <span key={total} className={styles.count} role="status" aria-live="polite">
                {total == null
                  ? `${verb} results`
                  : total === 0
                    ? `No ${noun[1]} match`
                    : verb === "Apply"
                      ? `Apply (${total.toLocaleString(undefined)} ${total === 1 ? noun[0] : noun[1]})`
                      : `${verb} ${total} ${total === 1 ? noun[0] : noun[1]}`}
              </span>
            </Button>
          </div>
        </div>
      )}
    </BottomSheet>
  );
}
