import { useEffect, useRef } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { BackToTop } from "@epicmkt/ui";
import * as api from "../api/index.js";
import Loading from "./Loading.jsx";
import { useHasSession } from "../lib/useHasSession.js";
import { refreshRateWhenIdle } from "../lib/priceEntry.js";

/**
 * Signed-in sellers only. It does NOT look at the listing status: a suspended, paused or expired seller
 * must still reach Subscription, Notifications and Questions.
 */
export default function RequireSeller() {
  const location = useLocation();
  // The saved session is read first. Without one there is nothing to ask the server: go straight to sign in.
  const session = useHasSession();
  const me = useQuery({ queryKey: ["subscription"], queryFn: api.getSubscription, retry: false, enabled: session === true });
  // Show "Loading" for the first load only. Layout reads the same query, and when that load failed it refetches on mount,
  // which flips the shared query back to loading. Without this the page unmounts and remounts forever on a failing request.
  const settled = useRef(false);
  if (session === true && !me.isLoading) settled.current = true;
  const signedOut = session === false || (me.error && (["unauthorized", "not_a_seller"].includes(me.error.code) || /permission denied|jwt/i.test(me.error.message ?? "")));
  useEffect(() => {
    // A signed-out visitor is normal and goes to login. Anything else is a real failure worth finding in the console.
    if (me.error && !signedOut) console.error("Seller portal could not load the subscription", me.error);
  }, [me.error, signedOut]);
  useEffect(() => (session === true ? refreshRateWhenIdle() : undefined), [session]);
  if (session === null || (me.isLoading && !settled.current)) return <Loading />;
  if (signedOut) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return (
    <>
      <Outlet />
      <BackToTop lifted liftedUntil="64rem" />
    </>
  );
}
