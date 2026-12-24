import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronLeft } from "@fortawesome/free-solid-svg-icons";
import * as api from "../api/index.js";
import { EditorBrand } from "../pages/business/catalog/editor/ItemEditor.jsx";
import styles from "./externalBar.module.css";

// The top bar of every page that sits outside the main shell (Add item, Add many, Combine similar items):
// the shop logo, the shop name and "EpicMKT Seller" on the left, and a Back button on the right.
// It always renders, even while the shop is still loading or has failed to load.
export default function ExternalBar({ to, label = "Back to your listings", short = "Back", state }) {
  const me = useQuery({ queryKey: ["subscription"], queryFn: api.getSubscription, retry: false });
  return (
    <header className={styles.bar} data-testid="external-bar">
      <EditorBrand business={me.data?.business} />
      <Link className={styles.back} to={to} state={state} aria-label={label}>
        <FontAwesomeIcon icon={faChevronLeft} aria-hidden="true" />
        <span className={styles.long}>{label}</span>
        <span className={styles.short} aria-hidden="true">{short}</span>
      </Link>
    </header>
  );
}
