import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { validateItemForm } from "@epicmkt/shared";
import * as api from "../../../../api/index.js";
import { readVerdict } from "./serverCheck.js";

// The quality panel's second opinion: seller_check_item with publish:false for a saved item, a moment after the form stops changing.
// It brings what only the database knows (today: a 3D view with no poster). It never blocks anything and says nothing while the form
// itself is not valid yet, while the item is new (nothing to check against), or when the check cannot be reached.
const SETTLE_MS = 800;

export function useServerCheck({ itemId, form, enabled = true }) {
  const key = useMemo(() => {
    const c = validateItemForm(form);
    return c.ok ? JSON.stringify(c.value) : "";
  }, [form]);
  const [settled, setSettled] = useState(key);
  useEffect(() => {
    const t = setTimeout(() => setSettled(key), SETTLE_MS);
    return () => clearTimeout(t);
  }, [key]);
  const q = useQuery({
    queryKey: ["itemCheck", itemId, settled],
    queryFn: () => api.checkItem(itemId, { ...JSON.parse(settled), publish: false }),
    enabled: Boolean(enabled && itemId && settled),
    staleTime: 15_000,
    retry: false,
  });
  return useMemo(() => (q.data ? readVerdict(q.data) : null), [q.data]);
}
