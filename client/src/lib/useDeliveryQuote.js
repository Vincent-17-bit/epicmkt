import { useEffect, useState } from "react";
import { deliveryInfo, deliveryQuote, deliveryReach } from "@epicmkt/shared";
import { itemDeliveryInfo } from "@epicmkt/shared";
import { useGeoStore } from "../stores/geo.js";
import { fetchRoadKm } from "./roadDistance.js";

/** The one delivery answer for a shop (and optionally one item) at the buyer's known location. The item page, the Saved drawer and the message all read this. */
export function useDeliveryQuote({ seller, own = null, subtotal = null }) {
  const geo = useGeoStore();
  const origin = geo.exact ?? geo.coords ?? null;
  const [roadKm, setRoadKm] = useState(null);
  const lat = Number(seller?.lat);
  const lng = Number(seller?.lng);
  useEffect(() => {
    setRoadKm(null);
    if (!origin || !Number.isFinite(lat) || !Number.isFinite(lng) || seller?.lat == null) return undefined;
    let alive = true;
    fetchRoadKm({ lat, lng }, origin).then((km) => { if (alive && km !== null) setRoadKm(km); });
    return () => { alive = false; };
  }, [lat, lng, origin?.lat, origin?.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  const info = seller ? itemDeliveryInfo(own, deliveryInfo(seller)) : null;
  const reach = seller && info?.offers ? deliveryReach(seller, origin, { roadKm }) : { status: "none" };
  const quote = deliveryQuote(info, reach, subtotal);
  const place = geo.source === "town" ? geo.town : geo.place || geo.town || "";
  return { info, reach, quote, place, origin };
}
