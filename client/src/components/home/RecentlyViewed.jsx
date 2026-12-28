import { useRef, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { items } from "../../api/index.js";
import { t } from "../../i18n/index.js";
import { useNearViewport } from "../../hooks/useNearViewport.js";
import { clearViewed, getViewed, subscribeViewed } from "../../lib/recentlyViewed.js";
import RecoCarousel from "./RecoCarousel.jsx";
import styles from "./RecentlyViewed.module.css";

const snapshot = () => getViewed().join(",");

export default function RecentlyViewed({ excludeId = "", id = "recently-viewed", flat = false }) {
  const marker = useRef(null);
  const near = useNearViewport(marker);
  const joined = useSyncExternalStore(subscribeViewed, snapshot, () => "");
  const ids = joined ? joined.split(",").filter((value) => value !== excludeId) : [];
  const { data, isPending } = useQuery({
    queryKey: ["recently-viewed", ids.join(",")],
    queryFn: ({ signal }) => items.getByIds(ids, { signal }),
    enabled: near && ids.length > 0,
    staleTime: 60_000,
    retry: false
  });

  if (!ids.length) return null;
  if (!near) return <div ref={marker} aria-hidden="true" />;
  const rows = Array.isArray(data) ? data.filter((row) => row?.id && row.business?.slug) : [];
  if (!isPending && !rows.length) return null;
  return (
    <RecoCarousel
      id={id}
      title={t("recent.title")}
      rows={rows}
      loading={isPending}
      className={flat ? styles.flat : ""}
      hideArrowsWhenFit
      action={<button type="button" className={styles.clear} onClick={clearViewed}>{t("recent.clear")}</button>}
    />
  );
}
