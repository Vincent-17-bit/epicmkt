import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faWhatsapp } from "@fortawesome/free-brands-svg-icons";
import { faClock, faEnvelope, faGlobe, faLocationDot, faPhone } from "@fortawesome/free-solid-svg-icons";
import { formatPhoneKE, telLink, whatsappLink } from "@epicmkt/shared";
import { useEffect, useState } from "react";
import * as api from "../api/index.js";
import { site } from "../lib/site.js";
import { Section } from "./controls.jsx";
import styles from "./settings.module.css";

const mapsLink = (q) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;

export const contactRows = (s = site, c = {}) => {
  const d = { ...s, hours: s.supportHours, ...Object.fromEntries(Object.entries(c).filter(([, v]) => typeof v === "string" && v.trim())) };
  const page = d.url ? `${d.url}/contact` : "";
  return [
    d.phone && { key: "phone", icon: faPhone, label: formatPhoneKE(d.phone), href: telLink(d.phone) },
    d.whatsapp && { key: "whatsapp", icon: faWhatsapp, label: `WhatsApp ${formatPhoneKE(d.whatsapp)}`, href: whatsappLink(d.whatsapp), external: true },
    d.email && { key: "email", icon: faEnvelope, label: d.email, href: `mailto:${d.email}` },
    page && { key: "page", icon: faGlobe, label: "Contact page", href: page, external: true },
    d.town && { key: "town", icon: faLocationDot, label: d.town, href: mapsLink(d.town), external: true },
    d.hours && { key: "hours", icon: faClock, label: `Support: ${d.hours}`, href: page || undefined, external: Boolean(page) }
  ].filter(Boolean);
};

/** How to reach EpicMKT, the same details the client site footer shows. */
export default function ContactPanel() {
  const [saved, setSaved] = useState({});
  useEffect(() => {
    let alive = true;
    api.supportContacts().then((c) => alive && setSaved(c || {})).catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  const rows = contactRows(site, saved);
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
