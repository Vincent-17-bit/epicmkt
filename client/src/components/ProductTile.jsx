import { Suspense, lazy, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ProductTile as Tile } from "@epicmkt/ui";
import { t } from "../i18n/index.js";
import FlashChip from "./FlashChip.jsx";
import { useSaveAction } from "./saved/useSave.js";
import { useOfficialStores } from "../hooks/useOfficialStores.js";
import { isOfficialItem } from "../api/officialStores.js";

// Loaded on the first tap: it is not part of the first download.
const CardOrder = lazy(() => import("./CardOrder.jsx"));

const renderLink = ({ href, children, ...rest }) => (
  <Link to={href} {...rest}>
    {children}
  </Link>
);

const labels = {
  was: null,
  verified: null,
  featured: null,
  closed: null,
  lowStock: null,
  onlyLeft: null
};

// The page an item opens on: its own page under its store, not a sheet over the store.
export const itemPagePath = (item) => `/b/${item.business?.slug ?? item.businessSlug}/i/${encodeURIComponent(item.id)}`;

/** The site's one product card. Search results pass the extras they show (facts, colours, delivery, a button); see @epicmkt/ui ProductTile. */
export default function ProductTile({ item, href, save = true, ...extra }) {
  // The Save heart: on every buyer card, unless a caller opts out (save={false}) or the item does not say which shop it belongs to.
  const action = useSaveAction(save ? item : null);
  // "Official store": the shop is the official seller of its brand. Marked here, once, for every list that shows this card.
  const officialShops = useOfficialStores();
  const shopId = item.business?.id ?? item.businessId;
  const shown = useMemo(
    () => (item.business && isOfficialItem(officialShops, shopId, item.brand) ? { ...item, business: { ...item.business, official: true } } : item),
    [item, shopId, officialShops]
  );
  const [ordering, setOrdering] = useState(false);
  const card = (
    <Tile
      action={action ?? undefined}
      order={action ? { label: `Order ${item.name} on WhatsApp`, onClick: () => setOrdering(true) } : undefined}
      {...extra}
      item={shown}
      href={href ?? itemPagePath(item)}
      renderLink={renderLink}
      labels={{ ...labels, was: t("item.was"), from: t("item.from"), options: t("item.options"), optionsOne: t("item.optionsOne"), optionsMany: t("item.optionsMany"), priceVaries: t("item.priceVaries"), verified: t("home.verifiedStore"), featured: t("home.featuredStore"), official: t("item.official"), closed: t("item.closed"), open: t("item.openNow"), colours: t("item.colours"), videos: t("item.hasVideo"), lowStock: t("item.lowStock"), onlyLeft: t("item.onlyLeft"), offerChip: { offer: t("offer.chip"), more: t("offer.more") } }}
      renderFlash={(chipClass) => <FlashChip endsAt={item.flash.sale.endsAt} className={chipClass} />}
    />
  );
  return (
    <>
      {card}
      {ordering && (
        <Suspense fallback={null}>
          <CardOrder item={item} onClose={() => setOrdering(false)} />
        </Suspense>
      )}
    </>
  );
}
