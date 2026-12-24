import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronDown, faBell, faClock, faComment, faDatabase, faHeadset, faGlobe, faLocationDot, faPalette, faShieldHalved, faTags, faTruck } from "@fortawesome/free-solid-svg-icons";
import ShopLocation from "./ShopLocation.jsx";
import ShopDelivery from "./ShopDelivery.jsx";
import ShopOverseas from "./ShopOverseas.jsx";
import HoursEditor from "./HoursEditor.jsx";
import AccountSecurity from "./AccountSecurity.jsx";
import NotificationPrefs from "./NotificationPrefs.jsx";
import AppearancePrefs from "./AppearancePrefs.jsx";
import CatalogDefaults from "./CatalogDefaults.jsx";
import MessagingDefaults from "./MessagingDefaults.jsx";
import DataAccount from "./DataAccount.jsx";
import ContactPanel from "./ContactPanel.jsx";
import ui from "../styles/ui.module.css";
import styles from "./settings.module.css";

const SECTIONS = [
  { id: "location", label: "Shop location", icon: faLocationDot, Panel: ShopLocation },
  { id: "delivery", label: "Delivery", icon: faTruck, Panel: ShopDelivery },
  { id: "overseas", label: "Overseas shipment", icon: faGlobe, Panel: ShopOverseas },
  { id: "hours", label: "Opening hours", icon: faClock, Panel: HoursEditor },
  { id: "account", label: "Account and security", icon: faShieldHalved, Panel: AccountSecurity },
  { id: "notifications", label: "Notifications", icon: faBell, Panel: NotificationPrefs },
  { id: "appearance", label: "Appearance", icon: faPalette, Panel: AppearancePrefs },
  { id: "catalog", label: "Catalog defaults", icon: faTags, Panel: CatalogDefaults },
  { id: "messaging", label: "Messaging", icon: faComment, Panel: MessagingDefaults },
  { id: "data", label: "Data and account", icon: faDatabase, Panel: DataAccount },
  { id: "contact", label: "Contact EpicMKT", icon: faHeadset, Panel: ContactPanel }
];

export default function Settings() {
  const { hash } = useLocation();
  const active = (SECTIONS.find((s) => `#${s.id}` === hash) ?? SECTIONS[0]).id;
  const [seen, setSeen] = useState(() => new Set([active]));
  const nav = useRef(null);
  const [open, setOpen] = useState(false);
  const current = SECTIONS.find((x) => x.id === active);

  useEffect(() => {
    setSeen((prev) => (prev.has(active) ? prev : new Set(prev).add(active)));
    setOpen(false);
  }, [active]);

  return (
    <div className={ui.page}>
      <h1 className={styles.title}>Settings</h1>
      <div className={styles.layout}>
        <div className={styles.navWrap} data-open={open ? "true" : undefined}>
        <button type="button" className={styles.picker} aria-expanded={open} aria-controls="settings-sections" onClick={() => setOpen(!open)}>
          <FontAwesomeIcon icon={current.icon} aria-hidden="true" />
          <span className={styles.pickerText}><small>Settings</small><strong>{current.label}</strong></span>
          <FontAwesomeIcon icon={faChevronDown} className={styles.pickerChevron} aria-hidden="true" />
        </button>
        <nav ref={nav} id="settings-sections" className={styles.nav} aria-label="Settings sections">
          {SECTIONS.map(({ id, label, icon }) => (
            <Link key={id} to={{ hash: `#${id}` }} replace aria-current={id === active ? "page" : undefined}>
              <FontAwesomeIcon icon={icon} aria-hidden="true" />
              <span>{label}</span>
            </Link>
          ))}
        </nav>
        </div>
        <div className={styles.panels}>
          {SECTIONS.filter((s) => s.id === active || seen.has(s.id)).map(({ id, Panel }) => (
            <div key={id} hidden={id !== active}>
              <Panel />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
