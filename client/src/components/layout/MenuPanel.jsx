import { Link } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowTrendUp, faBolt, faBookOpen, faChevronRight, faCircleInfo, faEnvelope, faFileLines, faFlag, faLightbulb, faShop, faStore, faTableCellsLarge, faTag, faWandMagicSparkles, faCircleQuestion, faComments } from "@fortawesome/free-solid-svg-icons";
import { addRecent } from "../../lib/recentSearches.js";
import TrendingList from "../home/TrendingList.jsx";
import { trendPath, useTrending } from "../../hooks/useTrending.js";
import { t } from "../../i18n/index.js";
import { routes } from "../../config/routes.js";
import { Container, Button, Skeleton } from "@epicmkt/ui";
import SearchField from "../browse/SearchField.jsx";
import LocationButton from "../location/LocationButton.jsx";
import CurrencyButton from "../location/CurrencyButton.jsx";
import ThemeSwitch from "./ThemeSwitch.jsx";
import { MENU_ID } from "../panelIds.js";
import styles from "./MenuPanel.module.css";


const groups = [
  {
    title: "shop",
    items: [
      { to: "/flash", icon: faBolt, labelKey: "flash.title", flash: true },
      { to: "/products?sort=newest", icon: faWandMagicSparkles, labelKey: "menu.newArrivals" },
      { to: routes.categories, icon: faTableCellsLarge, labelKey: "menu.allCategories" },
      { to: "/search", icon: faShop, labelKey: "menu.stores" }
    ]
  },
  {
    title: "sell",
    seller: true,
    items: [
      { to: routes.pricing, icon: faTag, labelKey: "nav.pricing" },
      { to: routes.sellerGuide, icon: faBookOpen, labelKey: "nav.sellerGuide" }
    ]
  },
  {
    title: "help",
    items: [
      { to: routes.howItWorks, icon: faCircleQuestion, labelKey: "nav.howItWorks" },
      { to: routes.faq, icon: faComments, labelKey: "nav.faq" },
      { to: routes.contact, icon: faEnvelope, labelKey: "nav.contact" },
      { to: routes.reportProblem, icon: faFlag, labelKey: "nav.reportProblem" },
      { to: routes.suggestBusiness, icon: faLightbulb, labelKey: "nav.suggestBusiness" }
    ]
  },
  {
    title: "about",
    items: [
      { to: routes.about, icon: faCircleInfo, labelKey: "nav.about" },
      { to: routes.terms, icon: faFileLines, labelKey: "footer.terms" }
    ]
  }
];

export default function MenuPanel({ open, onClose, panelRef, onOpenSearch, searchRef, category, onCategory }) {
  // What shoppers search for, every kind in one ranking: popular this week and rising now, rebuilt every hour (migration 0146).
  const { query: trending, real, alsoRising } = useTrending({ enabled: open });

  const hidden = open ? undefined : "";

  return (
    <>
      <button type="button" tabIndex={-1} aria-hidden="true" data-open={open} className={styles.scrim} onClick={onClose} />
      <div
        id={MENU_ID}
        ref={panelRef}
        role="region"
        aria-label={t("menu.label")}
        tabIndex={-1}
        data-open={open}
        inert={hidden}
        aria-hidden={open ? undefined : true}
        className={styles.panel}
      >
        <Container className={styles.inner}>
          <div className={`${styles.areaSearch} ${styles.searchStack}`}>
            <SearchField className={styles.menuField} onOpen={onOpenSearch} buttonRef={searchRef} category={category} onCategory={onCategory} />
            <div className={styles.here}>
              <LocationButton full />
              <CurrencyButton />
            </div>
          </div>

          {(trending.isPending || real.length > 0) && (
            <section aria-labelledby="menu-trending" className={`${styles.trending} ${styles.areaTrend}`}>
              <div className={styles.trendHead}>
                <h2 id="menu-trending" className={styles.label}>
                  <FontAwesomeIcon icon={faArrowTrendUp} aria-hidden="true" /> Top searches
                </h2>
              </div>
              {trending.isPending ? (
                <ol className={styles.trendList}>
                  {Array.from({ length: 6 }, (_, i) => (
                    <li key={i} aria-hidden="true">
                      <Skeleton height="52px" radius="12px" />
                    </li>
                  ))}
                </ol>
              ) : (
                <TrendingList items={real} hrefFor={(item) => trendPath(item, `/products?q=${encodeURIComponent(item.term)}`)} onPick={(item) => addRecent(item.term)} />
              )}
              {!trending.isPending && alsoRising.length > 0 && (
                <>
                  <h3 className={styles.moreLabel}>Also rising fast</h3>
                  <TrendingList items={alsoRising} ranked={false} hrefFor={(item) => trendPath(item, `/products?q=${encodeURIComponent(item.term)}`)} onPick={(item) => addRecent(item.term)} />
                </>
              )}
            </section>
          )}

          <nav aria-label={t("menu.label")} className={`${styles.groups} ${styles.areaGroups}`}>
            {groups.map((group) => (
              <section key={group.title} className={styles.group} aria-labelledby={`menu-${group.title}`}>
                <h2 id={`menu-${group.title}`} className={styles.groupTitle}>
                  {t(`menu.group.${group.title}`)}
                </h2>
                {group.seller && (
                  <Button as={Link} to={routes.apply} size="lg" icon={faStore} className={styles.seller}>
                    {t("nav.becomeASeller")}
                  </Button>
                )}
                {group.items.map((item, at) => (
                  <Link key={item.to} to={item.to} replace className={styles.row} data-flash={item.flash ? "" : undefined} data-wide={group.items.length % 2 === 1 && at === group.items.length - 1 ? "" : undefined}>
                    <FontAwesomeIcon icon={item.icon} className={styles.rowIcon} aria-hidden="true" />
                    <span className={styles.rowName}>{t(item.labelKey)}</span>
                    <FontAwesomeIcon icon={faChevronRight} className={styles.rowGo} aria-hidden="true" />
                  </Link>
                ))}
              </section>
            ))}
          </nav>

          <ThemeSwitch className={styles.areaTheme} />
        </Container>
      </div>
    </>
  );
}
