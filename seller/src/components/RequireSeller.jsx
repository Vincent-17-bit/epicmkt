import { useEffect, useRef } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { setMoneyDisplay, setShopCurrency } from "@epicmkt/shared";
import { BackToTop } from "@epicmkt/ui";
import * as api from "../api/index.js";
import { useBusinessFacts } from "../lib/useBusinessFacts.js";

/**
 * Signed-in sellers only. It does NOT look at the listing status: a suspended, paused or expired seller
 * must still reach Subscription, Notifications and Questions.
 */
export default function RequireSeller() {
  const location = useLocation();
  const me = useQuery({ queryKey: ["subscription"], queryFn: api.getSubscription, retry: false });
  // The shop's currency: everything the seller reads and types below is in it. Set here, before any screen renders. The shared customer cards the seller
  // sees (the catalogue, the preview) write money in the "display" currency, so that is the shop's too: a seller sees their own prices, never a conversion.
  // A screen opened after the currency changes reads the new one; no screen that stays open shows money.
  const facts = useBusinessFacts();
  const currency = setShopCurrency(facts.data?.currency ?? "KES");
  setMoneyDisplay({ currency, rates: null });
  // Show "Loading" for the first load only. Layout reads the same query, and when that load failed it refetches on mount,
  // which flips the shared query back to loading. Without this the page unmounts and remounts forever on a failing request.
  const settled = useRef(false);
  if (!me.isLoading && !facts.isLoading) settled.current = true;
  const signedOut = me.error && (["unauthorized", "not_a_seller"].includes(me.error.code) || /permission denied|jwt/i.test(me.error.message ?? ""));
  useEffect(() => {
    // A signed-out visitor is normal and goes to login. Anything else is a real failure worth finding in the console.
    if (me.error && !signedOut) console.error("Seller portal could not load the subscription", me.error);
  }, [me.error, signedOut]);
  if ((me.isLoading || facts.isLoading) && !settled.current) return <p role="status" style={{ padding: "var(--space-5)" }}>Loading</p>;
  if (signedOut) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return (
    <>
      <Outlet />
      <BackToTop lifted liftedUntil="64rem" />
    </>
  );
}
