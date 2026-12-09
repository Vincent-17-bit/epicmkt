import { faPhone, faLocationArrow } from "@fortawesome/free-solid-svg-icons";
import { faWhatsapp } from "@fortawesome/free-brands-svg-icons";
import { actionProps, isPreview } from "../preview.js";
import Button from "../components/Button.jsx";
import styles from "./ActionRow.module.css";

const external = { target: "_blank", rel: "noopener noreferrer" };

export default function ActionRow({ callHref, whatsappHref, directionsHref, mode = "live", onCall, onWhatsApp, onDirections }) {
  const act = actionProps(isPreview(mode));

  return (
    <div className={styles.actions}>
      <Button as="a" icon={faPhone} {...act.link(callHref, onCall)}>
        Call
      </Button>
      <Button as="a" variant="secondary" icon={faWhatsapp} {...act.link(whatsappHref, onWhatsApp, external)}>
        WhatsApp
      </Button>
      <Button as="a" variant="secondary" icon={faLocationArrow} {...act.link(directionsHref, onDirections, external)}>
        Directions
      </Button>
    </div>
  );
}
