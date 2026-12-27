import { renderToString } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";
import { Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Layout from "../components/layout/Layout.jsx";
import Home from "../pages/Home.jsx";

export async function renderShell() {
  const client = new QueryClient();
  return renderToString(
    <QueryClientProvider client={client}>
      <StaticRouter location="/">
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
          </Route>
        </Routes>
      </StaticRouter>
    </QueryClientProvider>
  );
}
