import { Suspense, lazy, useEffect, useMemo, useRef } from "react";
import { Outlet, useLocation, useNavigationType } from "react-router-dom";
import { savedScroll, saveScroll } from "../../lib/resultsMemory.js";
import { useUiStore } from "../../stores/ui.js";
import { onSavedOpenRequest } from "../../stores/savedUi.js";
import { useGeoStore } from "../../stores/geo.js";
import { useCurrencyStore } from "../../stores/currency.js";
import { useRouteSeo } from "../../hooks/useRouteSeo.js";
import LocationDialog from "../location/LocationDialog.jsx";
import Toaster from "./Toaster.jsx";
import Header from "./Header.jsx";
import Footer from "./Footer.jsx";
import { BackToTop } from "@epicmkt/ui";
import { scrollToTop } from "../../lib/scrollToTop.js";
import OfflineBanner from "./OfflineBanner.jsx";
import UpdatePrompt from "./UpdatePrompt.jsx";
import { loadSavedDrawer, readySavedDrawer } from "../saved/lazy.js";
import { endSavedOpening } from "../../stores/savedOpening.js";
import { useSavedDrawer } from "../saved/useSavedDrawer.js";
import { watchStoreLinks } from "../../lib/prefetchStore.js";
import styles from "./Layout.module.css";


const SavedDrawer = lazy(loadSavedDrawer);

export default function Layout() {
  const currency = useCurrencyStore((s) => `${s.code}:${s.rate}`);
  const { pathname, hash, key } = useLocation();
  const navType = useNavigationType();
  const { state } = useLocation();
  const current = useRef({ key, pathname });
  current.current = { key, pathname };
  const menuOpen = useUiStore((s) => s.menuOpen);
  const searchOpen = useUiStore((s) => s.searchOpen);
  const { isOpen: savedOpen, open: openSaved } = useSavedDrawer();
  useEffect(() => onSavedOpenRequest(openSaved), [openSaved]);
  const layered = menuOpen || searchOpen || savedOpen;
  // Chosen once per opening: swapping components while the drawer is up would draw it again.
  const Drawer = useMemo(() => (savedOpen && readySavedDrawer()) || SavedDrawer, [savedOpen]);
  // The history entry is written (or the shopper went elsewhere): the address now says whether the drawer is open.
  useEffect(() => endSavedOpening(), [key]);
  const behind = layered ? { inert: "", "aria-hidden": true } : {};

  useRouteSeo();
  useEffect(() => watchStoreLinks(), []);

  useEffect(() => {
    useGeoStore.getState().restore();
  }, []);

  useEffect(() => {
    const onScroll = () => saveScroll(current.current.key, current.current.pathname, window.scrollY);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const fromSaved = useRef(false);
  useEffect(() => {
    const closedSaved = fromSaved.current && navType === "POP";
    fromSaved.current = Boolean(state?.saved);
    // Closing the drawer goes Back to a page that never moved.
    if (closedSaved) return undefined;
    // Changing a filter rewrites the address in place; the page must stay where the shopper is reading.
    // The Saved drawer opens over the page with a history entry of its own: the page under it must not move either.
    if (navType !== "POP" && (state?.keepScroll || state?.saved)) return undefined;
    if (hash) {
      document.getElementById(hash.slice(1))?.scrollIntoView();
      return undefined;
    }
    const top = navType === "POP" ? savedScroll(key) ?? 0 : 0;
    window.scrollTo(0, top);
    if (!top) return undefined;
    const frame = requestAnimationFrame(() => window.scrollTo(0, top));
    return () => cancelAnimationFrame(frame);
  }, [pathname, hash, key]);

  useEffect(() => {
    document.documentElement.style.overflow = layered ? "hidden" : "";
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, [layered]);

  return (
    <div className={styles.shell}>
      <a href="#main" className={styles.skip} {...behind}>
        Skip to content
      </a>
      <Header />
      <div key={currency} className={styles.content} {...behind}>
        <OfflineBanner />
        <main id="main" tabIndex={-1} className={styles.main}>
          <div className={styles.page}>
            <Outlet />
          </div>
          <Footer />
        </main>
      </div>
      <BackToTop onTop={scrollToTop} hidden={layered} lifted={/^\/b\/[^/]+\/i\//.test(pathname)} />
      <UpdatePrompt />
      {/* While the drawer's chunk loads (first open, slow network) the screen already answers the tap: the scrim appears at once. */}
      {savedOpen && (
        <Suspense fallback={<div aria-hidden="true" data-testid="saved-loading" style={{ position: "fixed", inset: 0, zIndex: "var(--z-saved)", background: "var(--scrim)" }} />}>
          <Drawer />
        </Suspense>
      )}
      <LocationDialog />
      <Toaster />
    </div>
  );
}
