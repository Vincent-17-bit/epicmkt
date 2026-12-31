import { Skeleton } from "@epicmkt/ui";
import styles from "./FlashSkeleton.module.css";

export default function FlashSkeleton() {
  return (
    <div className={styles.frame} aria-hidden="true">
      <Skeleton height="6.5rem" radius="12px 12px 0 0" />
      <div className={styles.band}>
        <Skeleton height="1.5rem" radius="8px" />
      </div>
      <div className={styles.body}>
        <Skeleton height="1rem" radius="6px" />
        <Skeleton height="0.75rem" width="70%" radius="6px" />
        <Skeleton height="1.5rem" width="45%" radius="6px" />
        <Skeleton height="1.75rem" radius="var(--radius-sm)" />
      </div>
    </div>
  );
}
