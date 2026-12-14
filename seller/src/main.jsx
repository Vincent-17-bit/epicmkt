import "@fontsource-variable/inter";
import React from "react";
import ReactDOM from "react-dom/client";
import { RouterProvider, createBrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@epicmkt/ui/tokens.css";
import "@epicmkt/ui/reset.css";
import "./styles/seller.css";
import App from "./App.jsx";
import { ErrorBoundary, recoverFromStaleBuild } from "@epicmkt/ui";
import { refreshRate } from "./lib/priceEntry.js";

// A data router, because the item editor blocks navigation while there are unsaved changes (useBlocker needs one).
const router = createBrowserRouter([{ path: "*", element: <App /> }]);

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 10_000, refetchOnWindowFocus: true } } });

recoverFromStaleBuild();
refreshRate();

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ErrorBoundary logLabel="Seller portal render error">
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </ErrorBoundary>
  </React.StrictMode>,
);
