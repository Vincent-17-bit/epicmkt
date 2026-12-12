import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faPhone, faLocationArrow } from "@fortawesome/free-solid-svg-icons";
import { faWhatsapp } from "@fortawesome/free-brands-svg-icons";
import { actionProps, isPreview } from "../preview.js";
import styles from "./HeaderActions.module.css";

const external = { target: "_blank", rel: "noopener noreferrer" };

export default function HeaderActions({ show, callHref, whatsappHref, directionsHref, mode = "live", onCall, onWhatsApp, onDirections }) {
  const act = actionProps(isPreview(mode));
  const [target, setTarget] = useState(null);

  useEffect(() => {
    setTarget(document.getElementById("header-actions"));
  }, []);

  if (!target || !show) return null;

  return createPortal(
    <div className={styles.row}>
      <a className={styles.item} {...act.link(callHref, onCall)}>
        <FontAwesomeIcon icon={faPhone} />
        <span>Call</span>
      </a>
      <a className={styles.item} {...act.link(whatsappHref, onWhatsApp, external)}>
        <FontAwesomeIcon icon={faWhatsapp} />
        <span>WhatsApp</span>
      </a>
      <a className={styles.item} {...act.link(directionsHref, onDirections, external)}>
        <FontAwesomeIcon icon={faLocationArrow} />
        <span>Directions</span>
      </a>
    </div>,
    target
  );
}
