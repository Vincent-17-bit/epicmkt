import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const SITE = "EpicMKT Seller";

// First match wins, so the longer addresses come before the ones they start with.
const TITLES = [
  [/^\/login/, "Sign in"],
  [/^\/business\/catalog\/add\/table/, "Add many items"],
  [/^\/business\/catalog\/(add|new)/, "Add item"],
  [/^\/business\/catalog\/merge/, "Combine items"],
  [/^\/business\/catalog\/[^/]+\/edit/, "Edit item"],
  [/^\/business\/catalog/, "My listings"],
  [/^\/business\/subscription/, "Subscription"],
  [/^\/business\/notifications/, "Notifications"],
  [/^\/business\/questions/, "Questions"],
  [/^\/business\/exceptions/, "Closed days"],
  [/^\/business\/account/, "Account"],
  [/^\/business\/flash/, "Flash sales"],
  [/^\/business\/offers/, "Offers"],
  [/^\/business\/demand/, "What shoppers want"],
  [/^\/business\/preview/, "Shop preview"],
  [/^\/business\/qr/, "QR poster"],
  [/^\/business\/gallery/, "Gallery"],
  [/^\/business\/team/, "Team"],
  [/^\/business\/settings/, "Settings"],
  [/^\/business\/help/, "Help"],
  [/^\/business\/onboarding/, "Welcome"],
];

export const pageTitle = (path) => {
  const found = TITLES.find(([at]) => at.test(path));
  return found ? `${found[1]} | ${SITE}` : SITE;
};

/** Names the browser tab after the page, so several open tabs and the history can be told apart. */
export function usePageTitle() {
  const { pathname } = useLocation();
  useEffect(() => { document.title = pageTitle(pathname); }, [pathname]);
}
