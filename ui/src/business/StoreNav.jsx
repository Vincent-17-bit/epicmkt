import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faMagnifyingGlass } from "@fortawesome/free-solid-svg-icons";
import styles from "./StoreNav.module.css";

export default function StoreNav({ tabs, search, onSearch, disabled, label = "Search this store" }) {
  return (
    <nav className={styles.bar} aria-label="This store">
      <ul className={styles.tabs}>
        {tabs.map((tab) => (
          <li key={tab.id}>
            {disabled ? (
              <button type="button" className={styles.tab} disabled>{tab.label}</button>
            ) : (
              <a className={styles.tab} href={`#${tab.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(tab.id)?.scrollIntoView?.({ block: "start" }); }}>
                {tab.label}
              </a>
            )}
          </li>
        ))}
      </ul>
      <label className={styles.search}>
        <FontAwesomeIcon icon={faMagnifyingGlass} className={styles.glass} aria-hidden="true" />
        <input type="search" placeholder={label} aria-label={label} autoComplete="off" value={search} disabled={disabled} onChange={(e) => onSearch(e.target.value)} />
      </label>
    </nav>
  );
}
