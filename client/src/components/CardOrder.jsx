import { useEffect, useState } from "react";
import { choiceFromParam, formatKes, whatsappLink } from "@epicmkt/shared";
import { coverUrl, resizedUrl } from "@epicmkt/ui";
import { items, logContactEvent } from "../api/index.js";
import { listMessage } from "../lib/itemView.js";
import { savedLine } from "../lib/lineFor.js";
import { optionImageUrl } from "../lib/optionImage.js";
import { showToast } from "../stores/toast.js";
import { defaultOptionFor } from "./saved/defaultOption.js";
import SendSheet from "./SendSheet.jsx";

// The WhatsApp button of a product card: the item's usual option (the one a saved heart takes), its photo, price and specs, on the same send
// screen as the wishlist. The item is read when the button is tapped, so it is today's price and the shop's real number.
export default function CardOrder({ item, onClose }) {
  const [order, setOrder] = useState(null);

  useEffect(() => {
    let live = true;
    items
      .getDetail(item.id, { businessId: item.business?.id ?? item.businessId })
      .then((full) => live && setOrder(orderFor(full)))
      .catch(() => {
        if (!live) return;
        showToast("That did not load. Please try again.");
        onClose();
      });
    return () => {
      live = false;
    };
  }, [item.id]);

  if (!order) return null;
  return <SendSheet {...order} onClose={onClose} />;
}

export function orderFor(full) {
  const shop = full.business;
  const option = defaultOptionFor(full);
  const param = option?.optionParam ?? "";
  const line = savedLine({ entry: { itemId: full.id, optionParam: param, qty: 1 }, item: full });
  const choice = param ? choiceFromParam(full.options, param) : {};
  const specs = (param ? full.options : []).map((a) => ({ label: a.label, value: a.values.find((v) => v.id === choice[a.key])?.label })).filter((s) => s.value);
  const measure = line.info?.mode === "measure";
  const total = Number.isFinite(line.total) ? line.total : null;
  const row = { name: full.name, optionLabel: option?.optionLabel ?? "", qty: line.qty, measure, unitLabel: line.info?.unit ?? null, counted: Boolean(line.info), total, service: line.service, status: line.status };
  const link = `${window.location.origin}/b/${shop.slug}/i/${encodeURIComponent(full.id)}${param ? `?v=${encodeURIComponent(param)}` : ""}`;
  const whatsapp = shop.whatsapp || shop.phone || "";
  const photo = optionImageUrl(full, param) || coverUrl(full);
  return {
    shop: shop.name,
    whatsapp,
    textHref: whatsappLink(whatsapp, listMessage({ business: shop, lines: [{ ...row, link }] })),
    caption: listMessage({ business: shop, lines: [row] }),
    total: total !== null ? formatKes(total) : "",
    rows: [{ name: full.name, image: photo ? resizedUrl(photo, 480) : null, specs, amount: measure ? `${line.qty} ${row.unitLabel ?? ""}` : `Qty ${line.qty}`, price: total !== null ? formatKes(total) : "Ask price" }],
    onSent: () => logContactEvent({ businessId: shop.id, itemId: full.id, type: "whatsapp" })
  };
}
