import { Suspense, lazy, useEffect, useRef } from "react";
import { Outlet, useLocation, useNavigationType } from "react-router-dom";
import { savedScroll, saveScroll } from "../lib/resultsMemory.js";
import { useUiStore } from "../stores/ui.js";
import { onSavedOpenRequest } from "../stores/savedUi.js";
import { useGeoStore } from "../stores/geo.js";
import { useCurrencyStore } from "../stores/currency.js";
import CurrencyHint from "./CurrencyHint.jsx";
import LocationStrip from "./LocationStrip.jsx";
import { useRouteSeo } from "../hooks/useRouteSeo.js";
import LocationDialog from "./LocationDialog.jsx";
import Toaster from "./Toaster.jsx";
import Header from "./Header.jsx";
import Footer from "./Footer.jsx";
import { BackToTop } from "@epicmkt/ui";
import { scrollToTop } from "../lib/scrollToTop.js";
import OfflineBanner from "./OfflineBanner.jsx";
import UpdatePrompt from "./UpdatePrompt.jsx";
import { loadSavedDrawer } from "./saved/lazy.js";
import { useSavedDrawer } from "./saved/useSavedDrawer.js";
import NeonStrip from "./season/NeonStrip.jsx";
import SeasonAmbient from "./season/SeasonAmbient.jsx";
import { SeasonRibbon } from "./season/SeasonBand.jsx";
import styles from "./Layout.module.css";

const SavedDrawer = lazy(loadSavedDrawer);

export default function Layout() {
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
  const behind = layered ? { inert: "", "aria-hidden": true } : {};

  const fxVersion = useCurrencyStore((s) => s.version);

  useRouteSeo();

  useEffect(() => {
    useGeoStore.getState().restore();
  }, []);

  // The visitor's display currency and the exchange rates. Independent of the location above: refusing location never affects it.
  useEffect(() => {
    useCurrencyStore.getState().start();
  }, []);

  useEffect(() => {
    const onScroll = () => saveScroll(current.current.key, current.current.pathname, window.scrollY);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    // Changing a filter rewrites the address in place; the page must stay where the shopper is reading.
    if (navType === "REPLACE" && state?.keepScroll) return undefined;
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
      <NeonStrip />
      <SeasonAmbient />
      <Header />
      <div className={styles.content} {...behind}>
        <SeasonRibbon />
        <LocationStrip />
        <OfflineBanner />
        <CurrencyHint />
        <main id="main" tabIndex={-1} className={styles.main}>
          {/* Keyed by the currency version: when the currency or the rates change, the prices on screen are redrawn (scroll and data stay). */}
          <div className={styles.page} key={fxVersion}>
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
          <SavedDrawer />
        </Suspense>
      )}
      <LocationDialog />
      <Toaster />
    </div>
  );
}
