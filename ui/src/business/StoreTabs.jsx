import { useEffect, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowLeft, faPhone } from "@fortawesome/free-solid-svg-icons";
import { actionProps, isPreview } from "../preview.js";
import { activeTab, scrollToTarget, tabsFor } from "./storeShell.js";
import styles from "./StoreTabs.module.css";

export default function StoreTabs({ hasOffers, mode = "live", name, past, onBack, callHref, onCall }) {
  const act = actionProps(isPreview(mode));
  const tabs = tabsFor({ hasOffers });
  const [active, setActive] = useState(tabs.find((t) => t.key === "products")?.key ?? tabs[0].key);

  useEffect(() => {
    const list = tabsFor({ hasOffers });
    const read = () => {
      const bar = document.getElementById("store-tabs");
      const line = bar ? bar.getBoundingClientRect().bottom + Math.min(160, window.innerHeight * 0.2) : 0;
      const tops = {};
      for (const tab of list) tops[tab.target] = document.getElementById(tab.target)?.getBoundingClientRect().top;
      setActive(activeTab(list, tops, line));
    };
    read();
    window.addEventListener("scroll", read, { passive: true });
    window.addEventListener("resize", read);
    return () => {
      window.removeEventListener("scroll", read);
      window.removeEventListener("resize", read);
    };
  }, [hasOffers]);

  const go = (tab) => () => {
    const bar = document.getElementById("store-tabs");
    const offset = bar ? bar.offsetHeight + (parseFloat(getComputedStyle(bar).top) || 0) + 8 : 0;
    scrollToTarget(tab.target, offset);
    setActive(tab.key);
  };

  return (
    <nav id="store-tabs" className={styles.bar} aria-label="Store sections">
      {past && (
        <div className={styles.compact}>
          <button type="button" className={styles.compactBack} aria-label="Back" {...act.button(onBack)}>
            <FontAwesomeIcon icon={faArrowLeft} />
          </button>
          <span className={styles.compactName}>{name}</span>
          <a className={styles.compactCall} {...act.link(callHref, onCall)}>
            <FontAwesomeIcon icon={faPhone} />
            <span>Call</span>
          </a>
        </div>
      )}
      <div className={styles.inner}>
        {tabs.map((tab) => (
          <button key={tab.key} type="button" className={styles.tab} aria-current={active === tab.key ? "true" : undefined} {...act.button(go(tab))}>
            {tab.label}
          </button>
        ))}
      </div>
    </nav>
  );
}
