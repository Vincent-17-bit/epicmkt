import { useRef, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faTrashCan } from "@fortawesome/free-solid-svg-icons";
import { items } from "../../api/index.js";
import { t } from "../../i18n/index.js";
import { useNearViewport } from "../../hooks/useNearViewport.js";
import { clearViewed, getViewed, subscribeViewed } from "../../lib/recentlyViewed.js";
import { Skeleton } from "@epicmkt/ui";
import HScroller from "../cards/HScroller.jsx";
import { RecoCard } from "./RecoCarousel.jsx";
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
    enabled: (flat || near) && ids.length > 0,
    staleTime: 60_000,
    retry: false
  });

  if (!ids.length) return null;
  if (!flat && !near) return <div ref={marker} aria-hidden="true" />;
  const rows = Array.isArray(data) ? data.filter((row) => row?.id && row.business?.slug) : [];
  if (!isPending && !rows.length) return null;
  // Built like the Flash sales section: the same plain title, header button, row, side arrows and card width.
  const titleId = `${id}-title`;
  return (
    <section id={id} className={styles.panel} aria-labelledby={titleId} aria-busy={isPending || undefined}>
      <header className={styles.header}>
        <h2 id={titleId} className={styles.title}>{t("recent.title")}</h2>
        <button type="button" className={styles.clear} onClick={clearViewed}>
          <FontAwesomeIcon icon={faTrashCan} aria-hidden="true" />
          {t("recent.clear")}
        </button>
      </header>
      <div className={styles.cards}>
        <HScroller sideArrows leftLabel={t("reco.previous").replace("{what}", t("recent.title"))} rightLabel={t("reco.next").replace("{what}", t("recent.title"))} busy={isPending}>
          {isPending
            ? Array.from({ length: 4 }, (_, i) => <Skeleton key={i} height="16rem" radius="var(--radius-card)" />)
            : rows.map((row) => <RecoCard key={row.id} item={row} />)}
        </HScroller>
      </div>
    </section>
  );
}
