import { useCallback } from "react";
import { useLocation } from "react-router-dom";
import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";
import { getDepartments } from "../api/departments.js";
import { getBusiness, getBusinessLite, getCategories, getSearchFacets, getTowns } from "../api/index.js";
import { t } from "../i18n/index.js";
import { getTrail } from "../utils/getTrail.js";

const STALE = 5 * 60_000;

export function useBreadcrumbs() {
  const { pathname, search } = useLocation();
  const queryClient = useQueryClient();
  const businessSlug = /^\/b\/([^/]+)/.exec(pathname)?.[1];
  const onCategory = /^\/c\/[^/]+$/.test(pathname);
  const wantsTown = onCategory && new URLSearchParams(search).has("town");

  const categories = useQuery({ queryKey: ["categories"], queryFn: getCategories, staleTime: STALE, enabled: onCategory || Boolean(businessSlug) });
  const towns = useQuery({ queryKey: ["towns"], queryFn: getTowns, staleTime: STALE, enabled: wantsTown });
  // A product page only needs the store itself (the same read the page makes, so it is one request); the store page needs the full store.
  const onProduct = /^\/b\/[^/]+\/i\//.test(pathname);
  const business = useQuery({
    queryKey: [onProduct ? "business-lite" : "business", businessSlug],
    queryFn: () => (onProduct ? getBusinessLite(businessSlug) : getBusiness(businessSlug)),
    retry: false,
    enabled: Boolean(businessSlug)
  });

  const onDepartment = /^\/d\//.test(pathname);
  const departments = useQuery({ queryKey: ["departments"], queryFn: getDepartments, staleTime: STALE, enabled: onDepartment });

  const itemId = new URLSearchParams(search).get("item");
  const item = useQuery({ queryKey: ["item", business.data?.id, itemId], queryFn: skipToken });
  const itemVanished = Boolean(itemId) && item.isError && item.error?.name === "NotFoundError" && item.data !== undefined;

  const result = getTrail({
    pathname,
    search,
    categories: { status: categories.status, data: categories.data },
    towns: { status: towns.status, data: towns.data },
    business: { status: business.status, data: business.data },
    departments: { status: onDepartment ? departments.status : "success", data: departments.data }
  });

  const prefetch = useCallback(
    (crumb) => {
      const target = crumb?.to;
      if (!target) return;
      const [path] = target.split("?");
      const category = /^\/c\/([^/]+)$/.exec(path)?.[1];
      const biz = /^\/b\/([^/]+)$/.exec(path)?.[1];
      if (category) {
        queryClient.prefetchQuery({ queryKey: ["categories"], queryFn: getCategories, staleTime: STALE });
        queryClient.prefetchQuery({ queryKey: ["towns"], queryFn: getTowns, staleTime: STALE });
        queryClient.prefetchQuery({ queryKey: ["facets", "", category], queryFn: () => getSearchFacets({ query: "", categoryId: category }), staleTime: STALE });
      }
      if (biz) queryClient.prefetchQuery({ queryKey: ["business", biz], queryFn: () => getBusiness(biz), staleTime: STALE });
    },
    [queryClient]
  );

  let trail = result.trail;
  if (itemVanished && result.status === "ready" && business.data) {
    const last = trail[trail.length - 1];
    const unavailable = { key: "i-unavailable", label: t("breadcrumbs.itemUnavailable") };
    trail = last.key.startsWith("i-")
      ? [...trail.slice(0, -1), unavailable]
      : [...trail.slice(0, -1), { ...last, to: `/b/${business.data.slug}` }, unavailable];
  }

  return { ...result, trail, prefetch };
}
