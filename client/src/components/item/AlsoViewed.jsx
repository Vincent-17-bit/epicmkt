import { useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { items, logEvent } from "../../api/index.js";
import { t } from "../../i18n/index.js";
import { useNearViewport } from "../../hooks/useNearViewport.js";
import RecoCarousel from "../home/RecoCarousel.jsx";
import { useSimilar } from "./SimilarItems.jsx";

const MIN_SHOWN = 4;
const MAX_SHOWN = 12;

export function pickAlsoViewed(rows, { itemId, skip }) {
  const seen = new Set([itemId, ...skip]);
  const picked = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row?.id || !row.business?.slug || seen.has(row.id)) continue;
    seen.add(row.id);
    picked.push(row);
    if (picked.length === MAX_SHOWN) break;
  }
  return picked;
}

export default function AlsoViewed({ itemId, businessId }) {
  const marker = useRef(null);
  const near = useNearViewport(marker);
  const similar = useSimilar(itemId, near);
  const { data, isPending } = useQuery({
    queryKey: ["also-viewed", itemId],
    queryFn: ({ signal }) => items.getAlsoViewed(itemId, { signal }),
    enabled: near,
    staleTime: 5 * 60_000,
    retry: false
  });

  if (!near) return <div ref={marker} aria-hidden="true" />;
  if (isPending || similar.isPending) return null;

  const skip = (Array.isArray(similar.data) ? similar.data : []).map((row) => row?.id);
  const rows = pickAlsoViewed(data, { itemId, skip });
  if (rows.length < MIN_SHOWN) return null;

  const track = (picked, index) =>
    logEvent("also_viewed_click", { businessId, itemId, targetItemId: picked.id, targetBusinessId: picked.business.id, position: index + 1 });

  return (
    <RecoCarousel
      key={itemId}
      id="item-also-viewed"
      title={t("item.alsoViewed")}
      rows={rows}
      onOpen={(row, index) => track(row, index)}
      dataAttr={{ "data-also-viewed": "" }}
    />
  );
}
