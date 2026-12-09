import { json, wrap } from "../_shared/seller.ts";
import { writeAudit } from "../_shared/audit.ts";
import { cronOrRole, isResponse, limitAdmin, type OutboundDeps } from "../_shared/outbound.ts";
// @ts-ignore: a plain .js file copied from shared/src/money/providers.js by scripts/sync-shared.mjs
import { FX_PROVIDERS, consensus } from "../_shared/synced/fxProviders.js";

// Runs every 6 hours (see supabase/cron/schedule.sql) with the x-cron-secret header; an owner can run it by hand.
//
// It asks two independent providers for USD rates, turns them into ONE rate per enabled currency (average when they agree within 2%;
// nothing when they disagree; the single answer when only one is up; a reading older than 72 hours is ignored), and hands the result to
// store_currency_rates(), which refuses a rate that moved more than 15% from the last one. So a bad feed can never reprice the site: the
// worst case is "no new rate", the last good one keeps being used until it is 72 hours old, and the admin page shows it ageing.
//
// Responses: 200 with { stored, rejected, notes, errors } whenever at least one provider answered (even if nothing was stored, the notes say
// why); 502 when NO provider answered, so the cron log shows a real outage.
export type FxDeps = OutboundDeps & { fetchJson: (url: string) => Promise<unknown> };

export function realFxDeps(realBase: OutboundDeps): FxDeps {
  return {
    ...realBase,
    fetchJson: async (url: string) => {
      const res = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`http_${res.status}`);
      return await res.json();
    },
  };
}

const describeFailure = (e: unknown): string => {
  const m = e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : String(e);
  return (m || "unknown_error").slice(0, 120);
};

export const fxRates = (d: FxDeps) => wrap(async (req) => {
  const actor = await cronOrRole(req, d, ["owner"]);
  if (isResponse(actor)) return actor;
  const limited = await limitAdmin(d, actor, "fxrates");
  if (limited) return limited;

  const cur = await d.db.from("currencies").select("code").eq("enabled", true);
  if (cur.error) return json({ error: "server_error" }, 500);
  const wanted: string[] = (cur.data ?? []).map((r: { code: string }) => r.code).filter((c: string) => c !== "USD");

  const readings: { id: string; rates: Record<string, number>; asOf: string | null }[] = [];
  const errors: Record<string, string> = {};
  for (const p of FX_PROVIDERS as { id: string; urls: string[]; parse: (j: unknown, w: string[]) => { rates: Record<string, number>; asOf: string | null } | null }[]) {
    for (const url of p.urls) {   // the first URL that answers with the documented shape wins; the next is a mirror
      try {
        const parsed = p.parse(await d.fetchJson(url), wanted);
        if (parsed) { readings.push({ id: p.id, ...parsed }); delete errors[p.id]; break; }
        errors[p.id] = "unexpected_shape";
      } catch (e) { errors[p.id] = describeFailure(e); }
    }
  }
  if (readings.length === 0) {
    await writeAudit(d.db, { actor: actor.kind === "admin" ? { id: actor.userId, email: actor.email } : null, actorRole: actor.kind === "admin" ? "admin" : "system", action: "fx.rates", targetType: "system", after: { stored: {}, errors } });
    return json({ ok: false, error: "no_provider", errors }, 502);
  }

  const { rates, notes, used } = consensus(readings, wanted, { now: d.now().getTime() });
  let stored: Record<string, number> = {};
  let rejected: Record<string, string> = {};
  if (Object.keys(rates).length > 0) {
    const r = await d.db.rpc("store_currency_rates", { p_rates: rates, p_source: used.join("+") || "unknown", p_force: false });
    if (r.error) return json({ error: "server_error" }, 500);
    stored = r.data?.stored ?? {};
    rejected = r.data?.rejected ?? {};
  }

  await writeAudit(d.db, {
    actor: actor.kind === "admin" ? { id: actor.userId, email: actor.email } : null,
    actorRole: actor.kind === "admin" ? "admin" : "system",
    action: "fx.rates",
    targetType: "system",
    after: { stored, rejected, notes, errors },
  });
  return json({ ok: true, stored, rejected, notes, errors });
});
