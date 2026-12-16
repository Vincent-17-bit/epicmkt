import styles from "./CardGrid.module.css";

export default function CardGrid({ as: Tag = "ul", compact = false, tiles = false, className = "", children, ...rest }) {
  return (
    <Tag className={`${styles.grid} ${compact ? styles.compact : ""} ${tiles ? styles.tiles : ""} ${className}`} {...rest}>
      {children}
    </Tag>
  );
}
