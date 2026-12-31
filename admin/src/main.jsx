import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@epicmkt/ui/reset.css";
import "@epicmkt/ui/tokens.css";
import "./styles/entry.css";
import App from "./App.jsx";
import { ToastProvider } from "./components/Toast.jsx";
import { AuthProvider } from "./auth/AuthContext.jsx";
import { applySavedTheme } from "./lib/theme.js";
import { recoverFromStaleBuild } from "@epicmkt/ui";
import { startTvRemote } from "./lib/tvRemote.js";
import { ThemeProvider } from "./theme/ThemeProvider.jsx";

applySavedTheme();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      refetchOnWindowFocus: true,
      // A dropped or slow mobile connection gets two more tries before a page says it could not load. Refusals are final.
      retry: (failures, error) => failures < 3 && !["unauthorized", "forbidden"].includes(error?.code),
    },
  },
});

recoverFromStaleBuild();
startTvRemote();

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ThemeProvider>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ToastProvider>
          <AuthProvider>
            <App />
          </AuthProvider>
        </ToastProvider>
      </BrowserRouter>
    </QueryClientProvider>
    </ThemeProvider>
  </React.StrictMode>,
);
