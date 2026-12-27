import { SHIPPING_EMPTY } from "./ItemShipping.jsx";
import { SEASON_EMPTY } from "./ItemSeason.jsx";
import { usePlanFeatures } from "../../../../lib/usePlanFeatures.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCheck, faChevronLeft, faCircle, faCircleCheck } from "@fortawesome/free-solid-svg-icons";
import { saveWithScaleFallback } from "./saveFallback.js";
import { CUSTOM_SIZE_STORED, colourPhotoStatus, wantsGuide, checkGuide, checkOptions, attachPhotos, pendingPhotoTiles, guideFromServer, guidePayload, customSizePayload, emptyItemForm, formFromItem, formatDateTime, optionsFromServer, optionsPayload, rowTiersFromStored, comboKey, validateCustomSize, validateItemForm } from "@epicmkt/shared";
import * as api from "../../../../api/index.js";
import { errorText } from "../../../../lib/errors.js";
import { ShopMark } from "../../../../components/Layout.jsx";
import Modal from "../Modal.jsx";
import LivePreview from "./LivePreview.jsx";
import { useMediaSlot } from "./MediaSlot.jsx";
import QualityPanel from "./Quality.jsx";
import { IconBtn } from "./parts.jsx";
import { useSettings } from "../../../../state/settings.js";
import { clearDraft, loadDraft, prefersCalm, storeDraft, useBreakpoint, useUnsavedGuard } from "./hooks.js";
import { firstErrorTarget, qualityChecks } from "./model.js";
import { useItemModel } from "./model/useItemModel.js";
import { tierIssues, tiersFromServer, tiersPayload } from "./model/tiers.js";
import { visibleSteps } from "./steps/index.js";
import { useProductTypes } from "./steps/useProductTypes.js";
import { settleBrand, settleSpecLinks, linkBrand } from "./brandValue.js";
import { blockedText } from "./publishWire.js";
import { readVerdict, verdictText } from "./serverCheck.js";
import { publishIssues } from "./checks/index.js";
import { remember } from "../../../../lib/shopMemory.js";
import { ownValue } from "./typedRows.js";
import { emptyPage, pageErrors, pageOf, pagePayload, pendingKeys } from "./page.js";
import { useExtras } from "./useExtras.js";
import { useMedia3dWarnings } from "./useMedia3dWarnings.js";
import styles from "./editor.module.css";

const CATALOG = "/business/catalog";
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// The photos of the "What's included" lines (migration 0137), as the form keeps them: { mediaId } or null per line. Only an item that has some gets the key.
const includeMediaOf = (item) => (item?.includeMedia?.some(Boolean) ? { includeMedia: item.includes.map((_, i) => (item.includeMedia[i] ? { mediaId: item.includeMedia[i] } : null)) } : {});
// The page sections (migration 0138) always have a key, so their changes count as unsaved changes and go into the draft.
const pageFormOf = (item) => ({ page: item ? pageOf(item) : emptyPage() });
// What is sent: one id or null per line that is kept (blank lines are dropped by the save, so their photos go too). `ids` maps a
// photo still uploading (tile key) to the id it got.
// "type_not_allowed" is also the code of a refused file upload elsewhere in the app; saving an item it means the shop may not sell the chosen product type.
const saveErrorText = (err) => (err?.code === "type_not_allowed" ? "Your shop is not set up to sell that product type. Choose another type, or request it from the Type step." : errorText(err));
const detailsKey = (f) => JSON.stringify([f.productTypeId ?? null, f.specs ?? [], f.brand ?? "", f.packSize ?? "", f.includes ?? [], f.options?.axes ?? []]);

// The shop logo, the shop name and "EpicMKT Seller": shown on every editor screen (loading and errors too), and opens My listings.
export function EditorBrand({ business }) {
  return (
    <Link to={CATALOG} className={styles.brand} data-testid="editor-brand">
      <ShopMark name={business?.name} logoPath={business?.logoPath} />
      <span className={styles.brandText}>
        <strong className={styles.brandShop}>{business?.name ?? "Your shop"}</strong>
        <span className={styles.brandApp}>EpicMKT Seller</span>
      </span>
    </Link>
  );
}

// The route element for both /business/catalog/new and /business/catalog/:itemId/edit.
export default function ItemEditor() {
  const { itemId } = useParams();
  // The editor only needs the list once, to find the item and the section names. A background refresh (the seller came back from the
  // photo picker, or a save asked for fresh data) that fails must never replace the form with an error page and lose the seller's work:
  // the error page is only for a list that never loaded. Coming back to the tab does not refresh it either (the file picker blurs the tab).
  const catalog = useQuery({ queryKey: ["catalog", "items"], queryFn: api.getCatalog, refetchOnWindowFocus: false, retry: 3, retryDelay: (n) => Math.min(1000 * 2 ** n, 8000) });
  const me = useQuery({ queryKey: ["subscription"], queryFn: api.getSubscription, retry: false });
  const business = me.data?.business;
  // The editor sits outside the main shell, so a page opened straight from a link has not loaded the seller's settings yet.
  // A new item reads its starting values from them, so wait for them (a failure just means the built-in defaults).
  const settingsLoaded = useSettings((st) => st.loaded);
  const settings = useQuery({ queryKey: ["settings"], queryFn: async () => { const raw = await api.getSettings(); useSettings.getState().load(raw); return raw; }, retry: false, staleTime: Infinity, refetchOnWindowFocus: false, enabled: !settingsLoaded });

  if (business?.status === "suspended") return <Navigate to="/business/notifications" replace />;
  if (catalog.isError && !catalog.data) {
    return (
      <div className={styles.standalone} role="alert">
        <EditorBrand business={business} />
        <h1>We could not open the editor</h1>
        <p>{errorText(catalog.error)}</p>
        <div className={styles.leaveBtns}>
          <button type="button" className={styles.btnPrimary} onClick={() => catalog.refetch()} disabled={catalog.isFetching}>{catalog.isFetching ? "Trying again…" : "Try again"}</button>
          <Link className={styles.btnGhost} to={CATALOG}>Back to your listings</Link>
        </div>
      </div>
    );
  }
  if (!catalog.data || (!itemId && !settingsLoaded && settings.isLoading)) {
    return (
      <div className={styles.standalone} role="status">
        <EditorBrand business={business} />
        <p>{catalog.failureCount > 0 ? "The connection is slow. Still trying…" : "Opening the editor…"}</p>
      </div>
    );
  }
  const item = itemId ? catalog.data.items.find((i) => i.id === itemId && !i.removedByAdmin) ?? null : null;
  if (itemId && !item) {
    return (
      <div className={styles.standalone}>
        <EditorBrand business={business} />
        <h1>We could not find that item</h1>
        <p>It may have been deleted, or the link is old.</p>
        <Link className={styles.btnPrimary} to={CATALOG}>Back to your listings</Link>
      </div>
    );
  }
  const sections = [...new Set(catalog.data.items.map((i) => i.section).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  return <EditorForm key={item?.id ?? "new"} item={item} sections={sections} category={business?.categoryName ?? ""} business={business} shop={catalog.data.shop} />;
}

function EditorForm({ item, sections, category, business, shop = null }) {
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();
  const bp = useBreakpoint();
  const phone = bp === "phone";
  const isNew = !item;
  const draftId = item?.id ?? null;
  const catalogDefaults = useSettings((st) => st.settings.catalog);
  const backTo = `${CATALOG}${location.state?.from ?? ""}`;

  const seedRef = useRef(location.state?.leftover ?? []);
  const media = useMediaSlot(item, { onPhotosChanged: () => qc.invalidateQueries({ queryKey: ["catalog"] }), seed: seedRef.current });
  const extras = useExtras(item);

  // The starting form is the saved item, or the draft kept on this device if it was made from this same item.
  const startRef = useRef(null);
  if (startRef.current === null) {
    // A new item starts from the seller's saved catalog defaults (Settings, Catalog defaults).
    const fresh = { ...emptyItemForm(), availability: catalogDefaults.default_availability === "unavailable" ? "out_of_stock" : catalogDefaults.default_availability, lowStockThreshold: String(catalogDefaults.low_stock_threshold), showStockCount: catalogDefaults.show_only_n_left };
    // The type picked on the Add item screen rides along in the route state; null means Other goods. Items with no type get no key at all.
    const picked = location.state && "productTypeId" in location.state ? { productTypeId: location.state.productTypeId ?? null } : {};
    const typed = item?.productTypeId ? { productTypeId: item.productTypeId } : {};
    const saved = item ? { ...formFromItem(item), ...typed, ...includeMediaOf(item), ...pageFormOf(item) } : { ...fresh, ...picked, ...pageFormOf(null) };
    const base = JSON.stringify(saved);
    const draft = loadDraft(draftId, base);
    startRef.current = { base, saved, form: draft ? { ...saved, ...draft.form } : saved, restoredAt: draft?.savedAt ?? null };
  }
  const baseRef = useRef(startRef.current.base);
  const { form, patch, replace } = useItemModel(startRef.current.form);
  const [restoredAt, setRestoredAt] = useState(startRef.current.restoredAt);
  // B07: an existing item's options come from their own read (axes, variants and stock counts). They join the form, and the starting
  // point the unsaved-changes check compares with, in one step, so loading them never shows as an edit.
  const hadOptions = useRef(false);
  const optionsRead = useQuery({ queryKey: ["itemOptions", item?.id], queryFn: () => api.getItemOptions(item.id), enabled: Boolean(item), retry: 1, staleTime: 0, gcTime: 0 });
  const optionsLoaded = useRef(false);
  useEffect(() => {
    if (optionsLoaded.current || !optionsRead.data) return;
    optionsLoaded.current = true;
    const loaded = optionsFromServer(optionsRead.data);
    if (loaded.axes.length === 0) return;
    hadOptions.current = true;
    baseRef.current = JSON.stringify({ ...JSON.parse(baseRef.current), options: loaded });
    if (!form.options) patch("options", loaded);
  }, [optionsRead.data]); // eslint-disable-line react-hooks/exhaustive-deps
  // The seller's own size guide has its own read; like the options it joins the form and the unsaved-changes starting point in one step.
  const hadGuide = useRef(false);
  const guideRead = useQuery({ queryKey: ["itemSizeGuide", item?.id], queryFn: () => api.getItemSizeGuide(item.id), enabled: Boolean(item), retry: 1, staleTime: 0, gcTime: 0 });
  const guideLoaded = useRef(false);
  useEffect(() => {
    if (guideLoaded.current || guideRead.data === undefined) return;
    guideLoaded.current = true;
    const loaded = guideFromServer(guideRead.data);
    if (!loaded) return;
    hadGuide.current = true;
    baseRef.current = JSON.stringify({ ...JSON.parse(baseRef.current), sizeGuide: loaded });
    if (form.sizeGuide === undefined) patch("sizeGuide", loaded);
  }, [guideRead.data]); // eslint-disable-line react-hooks/exhaustive-deps
  // Made to measure has its own read and write (migration 0125), joined to the form the same way.
  const hadCustom = useRef(false);
  const customRead = useQuery({ queryKey: ["itemCustomSize", item?.id], queryFn: () => api.getItemCustomSize(item.id), enabled: Boolean(item) && CUSTOM_SIZE_STORED, retry: 1, staleTime: 0, gcTime: 0 });
  const customLoaded = useRef(false);
  useEffect(() => {
    if (customLoaded.current || customRead.data === undefined) return;
    customLoaded.current = true;
    if (!customRead.data) return;
    hadCustom.current = true;
    baseRef.current = JSON.stringify({ ...JSON.parse(baseRef.current), customSize: customRead.data });
    if (form.customSize === undefined) patch("customSize", customRead.data);
  }, [customRead.data]); // eslint-disable-line react-hooks/exhaustive-deps
  // Quantity prices have their own read too (migration 0117), joined to the form and the starting point in one step.
  const hadTiers = useRef(false);
  const tiersRead = useQuery({ queryKey: ["itemTiers", item?.id], queryFn: () => api.getItemTiers(item.id), enabled: Boolean(item), retry: 1, staleTime: 0, gcTime: 0 });
  const tiersLoaded = useRef(false);
  useEffect(() => {
    if (tiersLoaded.current || tiersRead.data === undefined) return;
    tiersLoaded.current = true;
    const loaded = tiersFromServer(tiersRead.data);
    if (!loaded) return;
    hadTiers.current = true;
    baseRef.current = JSON.stringify({ ...JSON.parse(baseRef.current), tiers: loaded });
    if (form.tiers === undefined) patch("tiers", loaded);
  }, [tiersRead.data]); // eslint-disable-line react-hooks/exhaustive-deps
  // A combination's own quantity prices (the same read) join the option rows once both reads are in.
  const rowTiersMerged = useRef(false);
  useEffect(() => {
    if (rowTiersMerged.current || tiersRead.data === undefined || !form.options) return;
    rowTiersMerged.current = true;
    const own = Array.isArray(tiersRead.data?.variants) ? tiersRead.data.variants : [];
    if (own.length === 0) return;
    const withTiers = (o) => ({ ...o, rows: o.rows.map((r) => {
      const hit = own.find((v) => comboKey(o.axes, v.choice) === comboKey(o.axes, r.choice));
      return hit ? { ...r, tiers: rowTiersFromStored(hit.tiers), tiersWas: true } : r;
    }) });
    baseRef.current = JSON.stringify({ ...JSON.parse(baseRef.current), options: withTiers(JSON.parse(baseRef.current).options ?? form.options) });
    patch("options", withTiers(form.options));
  }, [tiersRead.data, form.options]); // eslint-disable-line react-hooks/exhaustive-deps
  const productTypes = useProductTypes();
  const [guideAsked, setGuideAsked] = useState(false); // "Add a size guide" in Details opens the step for an item that would not show it

  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [step, setStep] = useState(location.state?.step ?? "media");
  const [active, setActive] = useState("media");
  const [area, setArea] = useState(null);
  const [nudge, setNudge] = useState(0);
  const root = useRef(null);
  const pending = useRef(null);
  const firstStep = useRef(true);
  const landedOnField = useRef(false);

  const shipSaved = useQuery({ queryKey: ["item-shipping", item?.id ?? null], queryFn: () => api.getItemShipping(item.id), enabled: Boolean(item?.id), staleTime: 30000 });
  const shipShop = useQuery({ queryKey: ["shipping"], queryFn: api.getShipping, staleTime: 30000 });
  const [shipDraft, setShipDraft] = useState(null);
  const shipBase = { ...SHIPPING_EMPTY, ...(shipSaved.data ?? {}) };
  const shipValue = shipDraft ?? shipBase;
  const shipChanged = shipDraft !== null && JSON.stringify(shipDraft) !== JSON.stringify(shipBase);
  const seasonLive = useQuery({ queryKey: ["season-live"], queryFn: api.getLiveSeason, staleTime: 30000, refetchInterval: 60000, refetchOnWindowFocus: "always" });
  const seasonSaved = useQuery({ queryKey: ["item-season", item?.id ?? null], queryFn: () => api.getItemSeason(item.id), enabled: Boolean(item?.id && seasonLive.data), staleTime: 30000 });
  const [seasonDraft, setSeasonDraft] = useState(null);
  const seasonBase = { ...SEASON_EMPTY, ...(seasonSaved.data ? { tagged: Boolean(seasonSaved.data.tagged), giftTitle: seasonSaved.data.giftTitle ?? "", giftNote: seasonSaved.data.giftNote ?? "", from: seasonSaved.data.from ?? "", until: seasonSaved.data.until ?? "" } : {}) };
  const seasonValue = seasonDraft ?? seasonBase;
  const seasonChanged = seasonDraft !== null && JSON.stringify(seasonDraft) !== JSON.stringify(seasonBase);
  const formDirty = JSON.stringify(form) !== baseRef.current || shipChanged || seasonChanged;
  const dirty = formDirty || media.hasQueued;
  const { blocker, allow } = useUnsavedGuard(dirty);

  const type = productTypes.types.find((t) => t.id === form.productTypeId) ?? null;
  const live = Boolean(item) && !item.draft && Boolean(item.visible);
  const grandfathered = live && detailsKey(form) === detailsKey(JSON.parse(baseRef.current));

  const checks = useMemo(() => qualityChecks(form, media.photoCount), [form, media.photoCount]);
  // The steps the seller sees (a step can hide itself with visibleWhen). Everything that numbers or steps through them reads this list.
  const typeName = productTypes.types.find((t) => t.id === form.productTypeId)?.name;
  const features = usePlanFeatures();
  const steps = visibleSteps({ form, errors, mediaCount: media.photoCount, typeName, guideAsked, features });

  // ---- Put the cursor somewhere, after the right step has had a chance to render ----
  const focusOn = useCallback((key) => {
    pending.current = { key, tries: 8 };
    setNudge((n) => n + 1);
  }, []);
  useEffect(() => {
    const want = pending.current;
    if (!want) return;
    const el = root.current?.querySelector(`[data-focus="${want.key}"]`);
    if (el && !el.disabled) {
      pending.current = null;
      el.focus({ preventScroll: true });
      el.scrollIntoView?.({ block: "center", behavior: prefersCalm() ? "auto" : "smooth" });
    } else if (want.tries > 0) {
      pending.current = { ...want, tries: want.tries - 1 };
      const t = setTimeout(() => setNudge((n) => n + 1), 30);
      return () => clearTimeout(t);
    } else {
      pending.current = null;
    }
    return undefined;
  }, [nudge, form, step, bp]);

  // Open a step (phone) or scroll to its section (everywhere else), then optionally land on a field.
  const goTo = useCallback((id, focus) => {
    if (phone) {
      // A jump that lands on a field already has the cursor where it belongs; the step heading must not take it back.
      landedOnField.current = Boolean(focus) && id !== step;
      setStep(id);
    } else {
      const sec = root.current?.querySelector(`#sec-${id}`);
      sec?.scrollIntoView?.({ block: "start", behavior: prefersCalm() ? "auto" : "smooth" });
      if (!focus) sec?.querySelector("h2")?.focus({ preventScroll: true });
      setActive(id);
    }
    if (focus) focusOn(focus);
  }, [phone, focusOn, step]);

  useEffect(() => {
    const want = location.state?.focus;
    if (want) goTo(location.state.step ?? "media", want);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // A phone shows one step at a time: when it changes, start at the top of the new one and name it for screen readers.
  useEffect(() => {
    if (!phone) return;
    if (firstStep.current) {
      firstStep.current = false;
      return;
    }
    if (landedOnField.current) {
      landedOnField.current = false;
      return;
    }
    document.documentElement.scrollTo?.({ top: 0 });
    root.current?.querySelector(`#sec-${step}-title`)?.focus({ preventScroll: true });
  }, [step, phone]);

  // On wider screens every section shows, so the navigation follows whichever one is under the header.
  useEffect(() => {
    if (phone || typeof IntersectionObserver === "undefined" || !root.current) return undefined;
    const seen = new Map();
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => seen.set(e.target.dataset.step, e.isIntersecting));
      const first = steps.find((s) => seen.get(s.id));
      if (first) setActive(first.id);
    }, { rootMargin: "-25% 0px -60% 0px" });
    root.current.querySelectorAll("[data-step]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [phone, bp, steps.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Errors clear as the seller fixes them, without new ones appearing before they have asked to save ----
  useEffect(() => {
    const flagged = Object.keys(errors);
    if (!flagged.length) return;
    const check = validateItemForm(form, { measure: type?.measure ?? null, live });
    const left = check.ok ? {} : Object.fromEntries(flagged.filter((k) => check.errors[k]).map((k) => [k, check.errors[k]]));
    if (!same(left, errors)) setErrors(left);
  }, [form, live]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Draft autosave: the form, not the files ----
  useEffect(() => {
    if (busyRef.current) return undefined;
    const t = setTimeout(() => {
      if (busyRef.current) return;
      if (JSON.stringify(form) !== baseRef.current) storeDraft(draftId, baseRef.current, form);
      else clearDraft(draftId);
    }, 500);
    return () => clearTimeout(t);
  }, [form, draftId]);

  // ---- Save ----
  const save = useCallback(async ({ stay, publish = false }) => {
    if (busyRef.current) return;
    // A live item, or one being published now, needs a product type (the database refuses it too: migration 0189). Drafts may stay untyped.
    const check = validateItemForm(form, { measure: type?.measure ?? null, live: live || publish });
    const optionsCheck = checkOptions(form.options);
    // Made to measure is checked only where the data layer can keep it (docs/requests/2026-11-07-b07-to-data-custom-size-storage.md).
    const customCheck = CUSTOM_SIZE_STORED ? validateCustomSize(form.customSize) : { ok: true, errors: {} };
    const guideCheck = form.sizeGuide ? checkGuide(form.sizeGuide) : { errors: {} };
    const tierProblems = form.priceType === "from" && form.tiers ? tierIssues(form.tiers).list : [];
    const sectionProblems = pageErrors(form);
    const optionErrors = { ...(optionsCheck.ok ? {} : optionsCheck.errors), ...Object.fromEntries(Object.entries(customCheck.errors).map(([k, v]) => [`custom.${k}`, v])) };
    if (!check.ok || Object.keys(optionErrors).length || Object.keys(guideCheck.errors).length || tierProblems.length || Object.keys(sectionProblems).length) {
      const base = check.ok ? {} : check.errors;
      const found = { ...base, ...(Object.keys(optionErrors).length ? { options: optionErrors } : {}), ...(Object.keys(guideCheck.errors).length ? { sizeGuide: guideCheck.errors } : {}), ...(tierProblems.length ? { tiers: tierProblems[0] } : {}),
        ...(sectionProblems.delivery ? { delivery: sectionProblems.delivery } : {}), ...(sectionProblems.notices ? { notices: sectionProblems.notices } : {}), ...(sectionProblems.worksWith ? { worksWith: sectionProblems.worksWith } : {}),
        ...(sectionProblems.includes ? { includes: { ...sectionProblems.includes, ...(typeof base.includes === "object" ? base.includes : {}) } } : {}) };
      setErrors(found);
      setNotice(null);
      const target = firstErrorTarget(found);
      if (target) goTo(target.step, target.focus);
      return;
    }
    setErrors({});
    setError("");
    setNotice(null);
    busyRef.current = true;
    setBusy(true);
    let savedId = null;   // set once the item row itself is stored: a later step failing must not look like "nothing saved", or a retry makes a duplicate
    try {
      // validateItemForm drops productTypeId, so it is added to the saved fields below.
      const { brand, valueId } = await settleBrand(form);   // A18: one dictionary value per brand, however it was typed
      const fields = brand ? { ...check.value, brand } : check.value;   // empty brand: the form's own value, as before
      // B07: `options` goes along only for an item that has (or had) options, so every other item saves exactly as before.
      // The database re-checks any product type it is sent (active, sellable by this shop), so send it only when it is new or changed:
      // an unchanged type that was later switched off or restricted must not block every other edit of the item.
      const typeChanged = "productTypeId" in form && (isNew || (form.productTypeId ?? null) !== (item?.productTypeId ?? null));
      // A combination keeps its own quantity prices only while the item is priced "Starting from"; otherwise the ones it had are cleared.
      const sendable = form.options && form.priceType !== "from" ? { ...form.options, rows: form.options.rows.map(({ tiers, tiersWas, ...r }) => (tiersWas ? { ...r, tiers: [], tiersWas } : r)) } : form.options;
      const options = optionsPayload(sendable, hadOptions.current);
      const tiersBody = tiersPayload(form.tiers, { priceType: form.priceType, had: hadTiers.current });
      const body = { ...fields, ...(tiersBody ?? {}), ...(typeChanged && { productTypeId: form.productTypeId }), ...(options !== undefined && { options }) };
      const id = await saveWithScaleFallback((b) => api.saveItem(item?.id ?? null, b), body);
      savedId = id;
      if (tiersBody) hadTiers.current = Boolean(tiersBody.priceTiers);
      // Size guide: written after the item exists. Nothing is sent for an item whose guide was never loaded or touched.
      let guideProblem = "";
      if (form.sizeGuide !== undefined || hadGuide.current) {
        try {
          await api.saveItemSizeGuide(id, guidePayload(form.sizeGuide));
          hadGuide.current = Boolean(guidePayload(form.sizeGuide));
        } catch (err) {
          guideProblem = `The size guide was not saved: ${blockedText(err) ?? saveErrorText(err)}`;
        }
      }
      let customProblem = "";
      if (CUSTOM_SIZE_STORED && (form.customSize !== undefined || hadCustom.current)) {
        try {
          await api.saveItemCustomSize(id, customSizePayload(form.customSize));
          hadCustom.current = Boolean(customSizePayload(form.customSize));
        } catch (err) {
          customProblem = `Made to measure was not saved: ${blockedText(err) ?? saveErrorText(err)}`;
        }
      }
      const spec = await settleSpecLinks(form, type);
      await linkBrand(id, valueId, Boolean(item?.brand || item?.productTypeId), spec);
      const { problems, leftover, ids } = await media.flush(id);
      if (guideProblem) problems.push(guideProblem);
      // The page sections (migration 0138), once every picture has its id: the waiting pictures upload first, then one call stores
      // delivery, notes, the gallery, From the brand and the "What's included" photos (those only when the form has or had any).
      const up = await extras.flush(id, pendingKeys(form));
      problems.push(...up.problems);
      try {
        const sendIncludes = form.includeMedia !== undefined || (item?.includeMedia ?? []).some(Boolean);
        await api.saveItemPage(id, pagePayload(form, { extra: up.ids, tile: ids }, { includes: sendIncludes }));
        extras.settle(up.ids);
      } catch (err) {
        problems.push(`Delivery, notes, Images, From the brand and the What's included photos were not saved: ${blockedText(err) ?? saveErrorText(err)}`);
      }
      if (shipChanged) {
        try {
          await api.setItemShipping(id, shipDraft);
          await qc.invalidateQueries({ queryKey: ["item-shipping"] });
          setShipDraft(null);
        } catch (err) {
          problems.push(`Where this item may be shipped was not saved: ${errorText(err)}`);
        }
      }
      if (seasonChanged) {
        try {
          await api.setItemSeason(id, seasonDraft);
          await qc.invalidateQueries({ queryKey: ["item-season"] });
          setSeasonDraft(null);
        } catch (err) {
          problems.push(`The season tick was not saved: ${errorText(err)}`);
        }
      }
      if (customProblem) problems.push(customProblem);
      // Photos chosen for a size or type before the item existed (or while still uploading) have their ids only now: link them.
      // The re-read of the options further down then shows what was really stored.
      if (pendingPhotoTiles(form.options).length > 0) {
        const r = attachPhotos(form.options, (k) => ids?.[k] ?? null);
        try {
          await api.saveItem(id, { ...body, options: optionsPayload(r.options, true) });
        } catch (err) {
          problems.push(`The photos for your options were not linked: ${blockedText(err) ?? saveErrorText(err)}`);
        }
        if (r.missing) problems.push(`${r.missing} option ${r.missing === 1 ? "photo" : "photos"} did not upload, so ${r.missing === 1 ? "that choice has" : "those choices have"} no photo.`);
      }
      clearDraft(draftId);
      await qc.invalidateQueries({ queryKey: ["catalog"] });
      // "New items start as Visible": publish a brand-new item straight away, but only when it is complete enough to show:
      // it has a picture and nothing went wrong while saving. Otherwise it stays a draft, exactly as before.
      let published = false;
      let refusal = "";
      const auto = isNew && catalogDefaults.start_visible && media.photoCount > 0;
      if ((publish || auto) && problems.length === 0) {
        // Ask the database first, in the words it will use, so the seller gets the whole list and a jump to the first thing to fix.
        // The table trigger stays the safety net: if this question itself fails, "show" is still tried and still refused when blocked.
        let verdict = null;
        try { verdict = readVerdict(await api.checkItem(id, { ...fields, publish: true })); } catch { verdict = null; }
        if (verdict && !verdict.ok) {
          if (publish) {
            refusal = verdictText(verdict) || "Not published. Some required details are missing.";
            const first = verdict.blockers[0];
            if (first) goTo(first.step, first.focus ?? undefined);
          }
        } else {
          try {
            await api.bulkItems("show", [id]);
            published = true;
          } catch (err) {
            if (publish) refusal = blockedText(err) ?? errorText(err);
          }
        }
      }
      if (form.productTypeId) {
        const pick = (re) => { const row = (type?.specRows ?? []).find((r) => re.test(`${r.key} ${r.label}`.toLowerCase())); return row ? ownValue(form, row) : ""; };
        remember(form.productTypeId, { brand: form.brand, warranty: pick(/warranty/), condition: pick(/condition/) });
      }
      if (published) await qc.invalidateQueries({ queryKey: ["catalog"] });
      const base = published ? (isNew ? "Item added and visible to customers." : "Item published.") : isNew ? "Item added as a draft." : "Item saved.";
      const result = problems.length ? { tone: "error", text: `${base} ${problems.join(" ")}${leftover?.length ? " Retry the failed files below." : ""}` } : refusal ? { tone: "error", text: `${base} ${refusal}` } : { tone: "ok", text: base };
      if (!stay && problems.length === 0 && !refusal) {
        allow();
        navigate(backTo, { state: { notice: result } });
        return;
      }
      if (isNew) {
        allow();
        navigate(`${CATALOG}/${id}/edit`, { replace: true, state: { from: location.state?.from, step, notice: result, leftover } });
        return;
      }
      const fresh = qc.getQueryData(["catalog", "items"])?.items.find((i) => i.id === id);
      let next = fresh ? { ...formFromItem(fresh), ...includeMediaOf(fresh), ...pageFormOf(fresh) } : form;
      if (fresh) {
        // formFromItem knows nothing of the type or the options: carry them over, re-reading the options so ids and stock are the saved ones.
        if ("productTypeId" in form) next = { ...next, productTypeId: form.productTypeId };
        if (form.options) {
          try {
            const again = optionsFromServer(await api.getItemOptions(id));
            hadOptions.current = again.axes.length > 0;
            if (again.axes.length > 0) next = { ...next, options: again };
          } catch { next = { ...next, options: form.options }; }   // saved; the re-read only refreshes ids, so keep what is on screen
        }
      }
      if (form.sizeGuide !== undefined) {
        let reread = form.sizeGuide;
        if (form.sizeGuide && !guideProblem) { try { reread = guideFromServer(await api.getItemSizeGuide(id)) ?? null; } catch { /* keep what is on screen */ } }
        next = { ...next, sizeGuide: form.sizeGuide ? reread : null };
      }
      baseRef.current = JSON.stringify(next);
      replace(next);
      setNotice(result);
    } catch (err) {
      const text = blockedText(err) ?? saveErrorText(err);
      if (savedId) {
        // The item is stored; only a later step failed. Refresh the list, and move a new item to its own page so a retry edits it instead of adding a second copy.
        try { await qc.invalidateQueries({ queryKey: ["catalog"] }); } catch { /* the list refreshes on its own later */ }
        if (isNew) {
          allow();
          navigate(`${CATALOG}/${savedId}/edit`, { replace: true, state: { from: location.state?.from, step, notice: { tone: "error", text: `The item was saved, but a later step failed. ${text}` } } });
        } else setError(`Your changes were saved, but a later step failed. ${text}`);
      } else setError(text);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [form, type, live, item, media, extras, draftId, qc, isNew, allow, navigate, backTo, location.state, step, goTo, catalogDefaults, shipChanged, shipDraft, seasonChanged, seasonDraft]);

  // A save from the new-item route lands on the edit route; show what happened there.
  useEffect(() => {
    if (location.state?.notice) {
      setNotice(location.state.notice);
      navigate(location.pathname, { replace: true, state: { ...location.state, notice: undefined, leftover: undefined } });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveRef.current({ stay: true });
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // ---- Leaving ----
  const leave = () => navigate(backTo);
  const startOver = () => {
    clearDraft(draftId);
    replace(startRef.current.saved);
    setRestoredAt(null);
    setErrors({});
  };
  const keepAndLeave = () => {
    storeDraft(draftId, baseRef.current, form);
    blocker.proceed();
  };
  const discardAndLeave = () => {
    clearDraft(draftId);
    blocker.proceed();
  };

  // ---- Focus in the form lights up its part of the preview ----
  const onFocusIn = (e) => setArea(e.target.closest?.("[data-area]")?.dataset.area ?? null);
  const onFocusOut = (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setArea(null); };

  const idx = steps.findIndex((x) => x.id === step);
  const draftish = isNew || item.draft || !item.visible;
  const secondary = draftish ? "Save as draft" : "Save and stay";
  const primary = isNew ? "Add item" : "Save changes";
  const problemCount = Object.keys(errors).length;
  const showAll = !phone;
  const visible = showAll ? steps : steps.filter((x) => x.id === step);
  const split = bp === "desktop" || bp === "wide";
  const shown = phone ? step : active;

  const saveState = busy ? "Saving..." : dirty ? "Unsaved changes" : isNew ? "New item" : "All changes saved";

  const onPublish = isNew || !live ? () => save({ stay: true, publish: true }) : undefined;
  const sizeChart = { needed: wantsGuide({ guide: null, options: form.options, typeName, itemName: form.name }), has: Boolean(form.sizeGuide) };
  const mediaIssues = useMedia3dWarnings(item?.id ?? null, form.options);
  const colourPhotos = colourPhotoStatus(form.options, media.tiles.filter((t) => t.kind === "image" && t.status === "saved" && t.id).map((t) => t.id));
  const askGuide = () => { setGuideAsked(true); setTimeout(() => goTo("sizeguide"), 0); };
  const shipping = { value: shipValue, onChange: setShipDraft, shop: shipShop.data };
  const season = { live: seasonLive.data ?? null, state: seasonLive.isPending ? "loading" : seasonLive.isError ? "failed" : "ready", retry: seasonLive.refetch, value: seasonValue, onChange: setSeasonDraft };
  const stepProps = { shipping, season, type, itemId: item?.id ?? null, askGuide, guideShown: steps.some((x) => x.id === "sizeguide"), form, patch, errors, category, sections, focusOn, media, extras, busy, checks, isNew, goTo, grandfathered, onPublish, sizeChart, colourPhotos, mediaIssues };
  const renderSection = (st) => <st.component key={st.id} {...stepProps} />;

  const stepButtons = (variant) => (
    <ol className={variant === "steps" ? styles.steps : styles.navList}>
      {steps.map((s, n) => {
        const done = s.done({ form, errors, mediaCount: media.photoCount });
        const current = shown === s.id;
        return (
          <li key={s.id}>
            <button type="button" className={styles.navBtn} aria-current={current ? (variant === "steps" ? "step" : "location") : undefined} onClick={() => goTo(s.id)}
              aria-label={variant === "steps" ? `Step ${n + 1}: ${s.label}${done ? ", done" : ""}` : undefined}>
              <span className={styles.navMark} data-done={done ? "" : undefined} aria-hidden="true">
                {done ? <FontAwesomeIcon icon={faCheck} /> : n + 1}
              </span>
              {variant !== "steps" && <span className={styles.navLabel}>{s.label}{done && <span className={styles.sr}>, done</span>}</span>}
            </button>
          </li>
        );
      })}
    </ol>
  );

  const nextStep = steps[idx + 1];
  const prevStep = steps[idx - 1];

  return (
    <div ref={root} className={styles.editor} data-bp={bp}>
      <header className={styles.head}>
        {/* The shop logo stays in view here, as on every other screen, and opens My listings. Unsaved changes are still guarded. */}
        <EditorBrand business={business} />
        <IconBtn icon={faChevronLeft} label="Back to your listings" onClick={leave} />
        <div className={styles.headTitle}>
          <h1>{isNew ? "Add item" : "Edit item"}</h1>
          <p className={styles.headSub}>
            {!isNew && <span className={styles.headName}>{item.name}</span>}
            <span className={styles.saveState} role="status" data-dirty={dirty ? "" : undefined}>
              <FontAwesomeIcon icon={dirty || busy ? faCircle : faCircleCheck} aria-hidden="true" /> {saveState}
            </span>
          </p>
        </div>
        <div className={styles.headActions}>
          {phone ? (
            <button type="button" className={styles.btnGhost} onClick={() => save({ stay: true })} disabled={busy}>{isNew ? "Save draft" : "Save"}</button>
          ) : (
            <>
              <button type="button" className={styles.btnGhost} onClick={() => save({ stay: true })} disabled={busy}>{secondary}</button>
              <button type="button" className={styles.btnPrimary} onClick={() => save({ stay: false })} disabled={busy}>{primary}</button>
            </>
          )}
        </div>
      </header>

      {phone && (
        <nav className={styles.stepper} aria-label="Steps">
          <p className={styles.stepLabel}>Step {idx + 1} of {steps.length}: <strong>{steps[idx].label}</strong></p>
          <div className={styles.track} role="progressbar" aria-label="Progress" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={idx + 1} aria-valuetext={`Step ${idx + 1} of ${steps.length}: ${steps[idx].label}`}>
            <span className={styles.fill} style={{ inlineSize: `${((idx + 1) / steps.length) * 100}%` }} />
          </div>
          {stepButtons("steps")}
        </nav>
      )}
      {bp === "tablet" && <nav className={styles.tabs} aria-label="Sections">{stepButtons("tabs")}</nav>}

      <main className={styles.body}>
        {split && <nav className={styles.sideNav} aria-label="Sections">{stepButtons("side")}</nav>}

        <div className={styles.formCol} onFocusCapture={onFocusIn} onBlurCapture={onFocusOut}>
          <form className={styles.form} onSubmit={(e) => e.preventDefault()} noValidate aria-label={isNew ? "Add item" : "Edit item"}>
            {restoredAt && (
              <div className={styles.banner} role="status">
                <span>We brought back your unsaved changes from {formatDateTime(restoredAt)}.</span>
                <button type="button" className={styles.linkBtn} onClick={startOver}>Start over</button>
              </div>
            )}
            {notice && <p className={`${styles.banner} ${notice.tone === "error" ? styles.bannerBad : ""}`} role="status">{notice.text}</p>}
            {problemCount > 0 && <p className={`${styles.banner} ${styles.bannerBad}`} role="status">{`Fix ${problemCount} ${problemCount === 1 ? "thing" : "things"} before saving. We took you to the first one.`}</p>}
            {error && <p className={styles.error} role="alert">{error}</p>}
            {visible.map(renderSection)}
          </form>
        </div>

        {split && <aside className={styles.previewCol}><LivePreview form={form} measure={type?.measure ?? null} images={media.imageUrls} media={media.preview} area={area} tiles={media.tiles} item={item} business={business} shop={shop} extras={extras} /></aside>}
        {bp === "wide" && (
          <aside className={styles.checkCol} aria-label="Checklist">
            <QualityPanel checks={checks} onJump={goTo} headingLevel="h2" issues={publishIssues(form, { type, grandfathered, sizeChart, colourPhotos })} mediaIssues={mediaIssues} />
          </aside>
        )}
      </main>

      {phone && (
        <div className={styles.bottomBar}>
          <button type="button" className={styles.btnGhost} onClick={() => prevStep && setStep(prevStep.id)} disabled={!prevStep}>Back</button>
          {nextStep ? (
            <button type="button" className={styles.btnPrimary} onClick={() => setStep(nextStep.id)}>Next: {nextStep.short}</button>
          ) : (
            <button type="button" className={styles.btnPrimary} onClick={() => save({ stay: false })} disabled={busy}>{primary}</button>
          )}
        </div>
      )}

      <Modal open={blocker.state === "blocked"} onClose={() => blocker.reset?.()} title="Leave without saving?" labelId="leave-title"
        footer={(
          <div className={styles.leaveBtns}>
            <button type="button" className={styles.btnPrimary} onClick={() => blocker.reset?.()} autoFocus>Keep editing</button>
            <button type="button" className={styles.btnGhost} onClick={keepAndLeave}>Leave, keep my draft</button>
            <button type="button" className={styles.btnGhost} onClick={discardAndLeave}>Discard changes</button>
          </div>
        )}>
        <p>You have changes that are not saved. We keep your edits on this device as a draft, so you can come back to them. Photos and videos are not kept.</p>
      </Modal>
    </div>
  );
}
