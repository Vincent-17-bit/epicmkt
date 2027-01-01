import { useLocation } from "react-router-dom";

export function useRouteCategory() {
  const { pathname, search } = useLocation();
  const page = pathname.match(/^\/c\/([^/]+)/);
  if (page) return decodeURIComponent(page[1]);
  if (pathname === "/products") return new URLSearchParams(search).get("cat")?.split(",")[0] || null;
  return null;
}
