import { config } from "@fortawesome/fontawesome-svg-core";
import "@fortawesome/fontawesome-svg-core/styles.css";
import "./inter.css";
import "@epicmkt/ui/tokens.css";
import "@epicmkt/ui/reset.css";
import { StrictMode, startTransition } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { setImageTransform } from "@epicmkt/ui";
import { RouterProvider } from "react-router-dom";
import { queryClient } from "./lib/queryClient.js";
import { router } from "./router.jsx";
import { ErrorBoundary, recoverFromStaleBuild } from "@epicmkt/ui";
import "./lib/installPrompt.js";
import CountdownProvider from "./components/flash/CountdownProvider.jsx";
import { useUiStore } from "./stores/ui.js";
import { watchSystem } from "./lib/theme.js";
import { installIntentPrefetch } from "./lib/intentPrefetch.js";
import { shouldHydrate } from "./lib/hydration.js";

// Smaller copies of stored pictures. Off until the Supabase project has image transformations (a paid-plan feature).
config.autoAddCss = false;

setImageTransform(import.meta.env.VITE_IMAGE_TRANSFORMS === "true");

watchSystem(() => useUiStore.getState().theme);

recoverFromStaleBuild();
installIntentPrefetch(queryClient);

const container = document.getElementById("root");

const app = (
  <StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <CountdownProvider>
          <RouterProvider router={router} />
        </CountdownProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  </StrictMode>
);

if (shouldHydrate(container)) {
  hydrateRoot(container, app, { onRecoverableError: () => {} });
} else {
  container.textContent = "";
  const root = createRoot(container);
  startTransition(() => root.render(app));
}
