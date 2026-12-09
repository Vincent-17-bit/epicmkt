import { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faXmark } from "@fortawesome/free-solid-svg-icons";
import { actionProps, isPreview } from "../preview.js";
import { dismissStrip, stripDismissed, stripText } from "./storeShell.js";
import styles from "./OfferStrip.module.css";

export default function OfferStrip({ business, mode = "live" }) {
  const act = actionProps(isPreview(mode));
  const text = stripText(business);
  const [gone, setGone] = useState(() => stripDismissed(business.id));
  if (!text || gone) return null;

  const close = () => {
    dismissStrip(business.id);
    setGone(true);
  };

  return (
    <div className={styles.strip} role="status">
      <p className={styles.text}>{text}</p>
      <button type="button" className={styles.close} aria-label="Dismiss offer" {...act.button(close)}>
        <FontAwesomeIcon icon={faXmark} />
      </button>
    </div>
  );
}
