import { useEffect, useState } from "react";
import { site } from "../lib/site.js";
import { isLive } from "./flash/mode.js";
import { whenIdle } from "../lib/idle.js";

const FIELDS = ["phone", "whatsapp", "email"];
const fallback = () => ({ phone: site.phone, whatsapp: site.whatsapp, email: site.email });

/** What the admin saved under Content → Support, or null when nothing is saved or it cannot be read. */
export async function getSupportConfig() {
  if (!isLive()) return null;
  try {
    await whenIdle();
    const { supabase } = await import("./applications/readClient.js");
    const { data, error } = await supabase.from("site_config").select("value").eq("key", "support").maybeSingle();
    return error || !data?.value || typeof data.value !== "object" ? null : data.value;
  } catch {
    return null;
  }
}

export const mergeSupport = (saved, base = fallback()) => {
  const out = { ...base };
  for (const k of FIELDS) if (typeof saved?.[k] === "string" && saved[k].trim()) out[k] = saved[k].trim();
  return out;
};

let loaded = null;
let cachedAt = 0;
const FRESH_MS = 5 * 60 * 1000;
const load = () => {
  if (!loaded || Date.now() - cachedAt > FRESH_MS) {
    cachedAt = Date.now();
    loaded = getSupportConfig();
  }
  return loaded;
};
export const resetSiteContact = () => {
  loaded = null;
};

/** Deploy defaults first, the admin's saved details as soon as they arrive. */
export function useSiteContact() {
  const [contact, setContact] = useState(fallback);
  useEffect(() => {
    let alive = true;
    load().then((saved) => alive && setContact(mergeSupport(saved)));
    return () => {
      alive = false;
    };
  }, []);
  return contact;
}
