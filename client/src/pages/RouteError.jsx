import { faTriangleExclamation, faRotateRight } from "@fortawesome/free-solid-svg-icons";
import StatusPage from "../components/layout/StatusPage.jsx";
import { Button } from "@epicmkt/ui";
import OfflinePage from "./OfflinePage.jsx";
import { useRouteError } from "react-router-dom";
import { useOnlineStatus } from "../hooks/useOnlineStatus.js";
import { isHydrationError, retryWithoutShell } from "../lib/hydration.js";

const RELOAD_GAP_MS = 30_000;

export default function RouteError() {
  const online = useOnlineStatus();
  const error = useRouteError();
  if (error) console.error("Route error", error);
  // After a new deploy an open tab still asks for page files that no longer exist. Reload to get the new ones.
  const stale = /dynamically imported module|Importing a module script failed|Loading chunk|error loading dynamically|Unable to preload CSS|not a valid JavaScript MIME type/i.test(String(error?.message ?? error));
  if (stale && online) {
    try {
      // A time, not a flag: a tab left open across several deploys recovers each time, and a server that is really broken
      // still cannot cause a reload loop.
      if (Date.now() - Number(sessionStorage.getItem("chunk-reloaded") ?? 0) > RELOAD_GAP_MS) {
        sessionStorage.setItem("chunk-reloaded", String(Date.now()));
        window.location.reload();
        return null;
      }
    } catch {
      // storage blocked: show the page below
    }
  }
  if (isHydrationError(error) && retryWithoutShell()) return null;
  if (!online) return <OfflinePage />;
  return (
    <StatusPage
      icon={faTriangleExclamation}
      title="Something went wrong"
      message="We could not load this page. Please try again."
    >
      <Button icon={faRotateRight} onClick={() => window.location.reload()}>
        Reload
      </Button>
    </StatusPage>
  );
}
