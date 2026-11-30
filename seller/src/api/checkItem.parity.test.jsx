import { describe, it, expect, beforeEach } from "vitest";
import * as mock from "./mock.js";

// The mock answers seller_check_item the way the database does (supabase/tests/wiring-fixtures.test.mjs pins the database side), so the
// editor reads both the same way.
const base = { name: "Tilisi Spring Water 5L", description: "", section: "Water", priceType: "fixed", price: 250, availability: "available" };
const SPEC_KEYS = ["blockers", "canPublish", "canSave", "grandfathered", "score", "warnings"];

beforeEach(async () => { mock.resetMock(); await mock.login("ES100001", "Demo-Passw0rd"); });

describe("mock checkItem answers like seller_check_item", () => {
  it("is the plain { ok, issues } when publish is not asked", async () => {
    const r = await mock.checkItem(null, base);
    expect(Object.keys(r).sort()).toEqual(["issues", "ok"]);
  });

  it("carries the spec result when publish is asked, true or false", async () => {
    for (const publish of [true, false]) {
      const r = await mock.checkItem(null, { ...base, publish });
      expect(Object.keys(r).sort()).toEqual(["issues", "ok", "spec"]);
      expect(Object.keys(r.spec).sort()).toEqual(SPEC_KEYS);
    }
  });

  it("makes a required row a spec_* blocker only when publish is true", async () => {
    const typed = { ...base, productTypeId: "drinking-water", specs: [] };
    const yes = await mock.checkItem(null, { ...typed, publish: true });
    expect(yes.spec.blockers.length).toBeGreaterThan(0);
    expect(yes.ok).toBe(false);
    const issue = yes.issues.find((i) => i.code.startsWith("spec_"));
    expect(Object.keys(issue).sort()).toEqual(["code", "key", "label", "level", "message"]);
    const no = await mock.checkItem(null, { ...typed, publish: false });
    expect(no.ok).toBe(true);
    expect(no.issues.some((i) => i.code.startsWith("spec_"))).toBe(false);
    expect(no.spec.blockers.length).toBeGreaterThan(0);
  });

  it("still reports a save refusal as a plain code", async () => {
    const r = await mock.checkItem(null, { ...base, name: "x", publish: true });
    expect(r.ok).toBe(false);
    expect(r.issues[0]).toEqual({ code: "invalid_name" });
  });

  it("does not newly block an item that was already live (grandfathered) until its gated details change", async () => {
    const live = (await mock.getCatalog()).items.find((i) => i.visible && !i.draft);
    const r = await mock.checkItem(live.id, { ...base, name: live.name, publish: true });
    expect(r.spec.grandfathered).toBe(true);
    expect(r.ok).toBe(true);
    expect(r.issues.some((i) => i.code.startsWith("spec_"))).toBe(false);
  });
});

describe("mock bulkItems('show') skipBlocked", () => {
  const draftTyped = (name, specs) => mock.saveItem(null, { ...base, name, productTypeId: "drinking-water", specs });
  const idOf = async (name) => (await mock.getCatalog()).items.find((i) => i.name === name).id;

  it("is all-or-nothing and throws publish_blocked without it, so the editor and single Show keep working", async () => {
    await draftTyped("Blocked water", []);
    const id = await idOf("Blocked water");
    await expect(mock.bulkItems("show", [id], {})).rejects.toMatchObject({ code: "publish_blocked" });
    expect((await mock.getCatalog()).items.find((i) => i.id === id).visible).toBe(false);
  });

  it("publishes what passes and reports what the gate refuses, counted in skipped, with skipBlocked", async () => {
    await draftTyped("Blocked water 2", []);
    const blockedId = await idOf("Blocked water 2");
    const plain = (await mock.getCatalog()).items.find((i) => !i.productTypeId);
    await mock.bulkItems("hide", [plain.id]);
    const r = await mock.bulkItems("show", [plain.id, blockedId], { skipBlocked: true });
    expect(r.affected).toBe(1);
    expect(r.skipped).toBe(1);
    expect(r.blocked).toEqual([expect.objectContaining({ id: blockedId })]);
    expect(r.blocked[0].blockers.length).toBeGreaterThan(0);
    const after = (await mock.getCatalog()).items;
    expect(after.find((i) => i.id === plain.id).visible).toBe(true);
    expect(after.find((i) => i.id === blockedId).visible).toBe(false);
  });

  it("adds no `blocked` key for other actions", async () => {
    const plain = (await mock.getCatalog()).items[0];
    expect(await mock.bulkItems("hide", [plain.id], { skipBlocked: true })).not.toHaveProperty("blocked");
  });
});
