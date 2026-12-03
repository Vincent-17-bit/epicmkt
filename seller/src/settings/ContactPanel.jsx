import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faWhatsapp } from "@fortawesome/free-brands-svg-icons";
import { faClock, faEnvelope, faLocationDot, faPhone } from "@fortawesome/free-solid-svg-icons";
import { formatPhoneKE, telLink, whatsappLink } from "@epicmkt/shared";
import { site } from "../lib/site.js";
import { Section } from "./controls.jsx";
import styles from "./settings.module.css";

export const contactRows = (s = site) => [
  s.phone && { key: "phone", icon: faPhone, label: formatPhoneKE(s.phone), href: telLink(s.phone) },
  s.whatsapp && { key: "whatsapp", icon: faWhatsapp, label: `WhatsApp ${formatPhoneKE(s.whatsapp)}`, href: whatsappLink(s.whatsapp), external: true },
  s.email && { key: "email", icon: faEnvelope, label: s.email, href: `mailto:${s.email}` },
  s.url && { key: "page", icon: faEnvelope, label: "Contact page", href: `${s.url}/contact`, external: true },
  s.town && { key: "town", icon: faLocationDot, label: s.town },
  s.supportHours && { key: "hours", icon: faClock, label: `Support: ${s.supportHours}` }
].filter(Boolean);

/** How to reach EpicMKT, the same details the client site footer shows. */
export default function ContactPanel() {
  const rows = contactRows();
  return (
    <Section id="contact" title="Contact EpicMKT">
      <p className={styles.rowHint}>Need help with your shop, your plan or a listing? Reach us here.</p>
      {rows.length === 0 ? (
        <p className={styles.rowHint}>Contact details are not set up yet.</p>
      ) : (
        <ul className={styles.contactRows}>
          {rows.map((r) => (
            <li key={r.key} className={styles.contactRow}>
              <FontAwesomeIcon icon={r.icon} className={styles.contactIcon} aria-hidden="true" />
              {r.href ? (
                <a href={r.href} className={styles.contactLink} {...(r.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{r.label}</a>
              ) : (
                <span>{r.label}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
