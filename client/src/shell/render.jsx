import { renderToString } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from "react-router-dom/server";
import { ErrorBoundary } from "@epicmkt/ui";
import CountdownProvider from "../components/flash/CountdownProvider.jsx";
import { routeObjects } from "../routeObjects.jsx";

export async function renderShell() {
  const handler = createStaticHandler(routeObjects);
  const context = await handler.query(new Request("http://localhost/"));
  const router = createStaticRouter(handler.dataRoutes, context);
  return renderToString(
    <ErrorBoundary>
      <QueryClientProvider client={new QueryClient()}>
        <CountdownProvider>
          <StaticRouterProvider router={router} context={context} hydrate={false} />
        </CountdownProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
