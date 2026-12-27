import { formatKes } from "@epicmkt/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useNavigate, useLocation, useParams, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BusinessPage, BusinessPageError, BusinessPageSkeleton, ShareSheet, cardItemOf, coverUrl, parseStore, resizedUrl, writeStore } from "@epicmkt/ui";
import { distanceKm, shopUrl } from "@epicmkt/shared";
import { coarsenCoords } from "@epicmkt/backend";
import { getBusiness, getBusinessMoreItems, getNearbyBusinesses, logContactEvent } from "../api/index.js";
import { getShopDepartments } from "../api/departments.js";
import { categoryIcon } from "../lib/categoryIcons.js";
import { hoursCaption, hoursRows, socialLinks, statusText } from "../lib/businessView.js";
import { t } from "../i18n/index.js";
import { useGeoStore } from "../stores/geo.js";
import { usePageTitle } from "../hooks/usePageTitle.js";
import { useLiveStatus } from "../hooks/useLiveStatus.js";
import { usePageMeta } from "../hooks/usePageMeta.js";
import { visibleFields } from "@epicmkt/shared";
import TemplateDetails from "../components/item/TemplateDetails.jsx";
import PageBreadcrumbs from "../components/layout/PageBreadcrumbs.jsx";
import Pagination from "../components/browse/Pagination.jsx";
import Delivery, { FulfilmentChips } from "../components/item/Delivery.jsx";
import SeasonPicks from "../components/season/SeasonPicks.jsx";
import FlashStrip from "../components/flash/FlashStrip.jsx";
import QrCode from "../components/info/QrCode.jsx";
import StoreItemCard from "../components/cards/StoreItemCard.jsx";
import SendSheet from "../components/share/SendSheet.jsx";
import { pictureMode } from "../lib/orderCard.js";
import ReportDialog from "../components/item/ReportDialog.jsx";
import NotFound from "./NotFound.jsx";
import { shareLabels } from "../lib/shareLabels.js";

export default function Business() {
  const { slug } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const itemId = searchParams.get("item");
  const [reporting, setReporting] = useState(false);
  const [reportItem, setReportItem] = useState(null);
  const [sharing, setSharing] = useState(false);
  const [picture, setPicture] = useState(false);
  const geo = useGeoStore();
  const [live, setLive] = useState(null);

  useEffect(() => {
    if (geo.status !== "granted" || geo.source !== "device") {
      setLive(null);
      return undefined;
    }
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        // A position fix arrives every few seconds on a phone that is moving; only a change of the (rounded) place repaints the page.
        const next = coarsenCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLive((prev) => (prev && prev.lat === next.lat && prev.lng === next.lng ? prev : next));
      },
      () => {},
      { enableHighAccuracy: false, maximumAge: 30000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [geo.status, geo.source]);

  const queryClient = useQueryClient();
  // Where "shops nearby" is measured from: the visitor's position when they share it, else the shop itself. Kept in a ref so the
  // read below (which starts before this render finishes) uses the latest value.
  const originRef = useRef(null);
  const nearbyKey = (id, c) => ["business-nearby", id, c?.lat, c?.lng];
  const nearbyRead = (id, c) => async () => (await getNearbyBusinesses({ lat: c.lat, lng: c.lng, radiusKm: 10, limit: 9 })).filter((b) => b.id !== id).slice(0, 8);
  const { data: first, isPending, isError, error, refetch } = useQuery({
    queryKey: ["business", slug],
    // The shop's departments and the shops nearby only need the shop's id, so they start the moment the shop row is known and run
    // beside its products, photos and deals, instead of waiting for all of those to finish first.
    queryFn: () =>
      getBusiness(slug, undefined, {
        onRow: (row) => {
          queryClient.prefetchQuery({ queryKey: ["shop-departments", row.id], queryFn: () => getShopDepartments(row.id), staleTime: 60_000 });
          const c = originRef.current ?? { lat: row.lat, lng: row.lng };
          if (Number.isFinite(c.lat) && Number.isFinite(c.lng)) queryClient.prefetchQuery({ queryKey: nearbyKey(row.id, c), queryFn: nearbyRead(row.id, c), staleTime: 5 * 60_000 });
        }
      }),
    retry: false,
    // Prices, stock and offers are refreshed when the visitor comes back to the tab after a couple of minutes, and every ten
    // minutes while it is open and visible. (Flash sales have their own live channel.)
    staleTime: 120_000,
    refetchInterval: 600_000,
    refetchOnWindowFocus: true
  });
  // A big shop's products after the first screenful arrive in a second read, once the page is up, and join the list.
  const { data: moreItems } = useQuery({
    queryKey: ["business-more-items", first?.id],
    queryFn: () => getBusinessMoreItems(first.id),
    enabled: Boolean(first?.hasMoreItems),
    staleTime: Infinity,
    retry: 1
  });
  const loaded = useMemo(() => (first && moreItems?.length ? { ...first, services: [...first.services, ...moreItems] } : first), [first, moreItems]);
  const data = useLiveStatus(loaded);
  // The shop's items by department ("Fashion 12", "Electronics 3"), so a shop that sells across departments can be browsed by them.
  const { data: departments } = useQuery({ queryKey: ["shop-departments", loaded?.id], queryFn: () => getShopDepartments(loaded.id), enabled: Boolean(loaded?.id), staleTime: 60_000 });

  const userOrigin = live ?? geo.coords;
  originRef.current = userOrigin ?? null;
  const centre = userOrigin ?? (loaded ? { lat: loaded.lat, lng: loaded.lng } : null);
  const { data: nearby } = useQuery({
    queryKey: nearbyKey(loaded?.id, centre),
    queryFn: nearbyRead(loaded?.id, centre),
    enabled: Number.isFinite(centre?.lat) && Number.isFinite(centre?.lng),
    staleTime: 5 * 60_000
  });

  usePageTitle(data ? `${data.name} | ${data.category?.name ?? ""}`.replace(/ \| $/, "") : undefined);
  usePageMeta(data ? { description: data.tagline || data.description, image: data.coverUrl || data.logoUrl, path: `/b/${data.slug}` } : undefined);

  const sectionId = searchParams.get("section");
  const [hit, setHit] = useState(null);
  useEffect(() => {
    if (!data || !sectionId) return undefined;
    const node = document.getElementById(`section-${sectionId}`);
    if (!node) return undefined;
    node.scrollIntoView({ block: "start" });
    setHit(sectionId);
    const timer = setTimeout(() => setHit(null), 2500);
    return () => clearTimeout(timer);
  }, [data, sectionId]);

  const viewedBusiness = useRef(null);
  useEffect(() => {
    if (!data?.id || viewedBusiness.current === data.id) return;
    viewedBusiness.current = data.id;
    logContactEvent({ businessId: data.id, type: "view" });
  }, [data?.id]);

  useEffect(() => {
    if (data && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, [data, location.hash]);

  const store = useMemo(() => parseStore(searchParams), [searchParams]);
  const setStore = (next, { replace = false } = {}) => setSearchParams((prev) => writeStore(prev, next), { replace, state: { ...location.state, keepScroll: true } });

  // A product opens as a page of its own (/b/<store>/i/<item>), never as a sheet over this one.
  const openItem = (id) => navigate(`/b/${slug}/i/${encodeURIComponent(id)}`);

  if (isError && !data && error?.name === "NotFoundError") return <NotFound />;

  if (isError && !data) return <BusinessPageError onRetry={() => refetch()} />;

  if (isPending) return <BusinessPageSkeleton breadcrumbs={<PageBreadcrumbs />} />;

  const icon = categoryIcon(data.category?.icon);
  const shortUrl = shopUrl(data.slug, import.meta.env?.VITE_SITE_URL);
  const origin = live ?? geo.coords;
  const distance = origin ? distanceKm(origin, data) : null;
  const hasDetails = visibleFields(data.category?.fields, data.attributes).some((f) => f.key in (data.attributes ?? {}));

  const locateLabel =
    geo.status === "asking" ? "Finding you" : geo.status === "denied" || geo.status === "unsupported" ? "Choose your town to see distance" : "Show distance from me";

  // Older links and shares use /b/<store>?item=<item>: they land on the item's own page.
  if (itemId) return <Navigate replace to={`/b/${data.slug}/i/${encodeURIComponent(itemId)}${searchParams.get("v") ? `?v=${encodeURIComponent(searchParams.get("v"))}` : ""}`} />;

  return (
    <BusinessPage
      business={data}
      icon={icon}
      statusText={statusText(data)}
      distanceKm={distance}
      fromTown={geo.town}
      locate={{ label: locateLabel, onClick: geo.request, disabled: geo.status === "asking" }}
      hoursRows={hoursRows(data.hours, data.exceptions, data.timezone)}
      hoursCaption={hoursCaption(data.timezone)}
      offerLabels={{
        title: t("offers.title"),
        code: t("offer.code"),
        copy: t("offer.copy"),
        copied: t("offer.copied"),
        endsIn: t("offer.endsIn"),
        noEnd: t("offer.noEnd"),
        onlyNow: t("offer.onlyNow"),
        openProduct: t("offer.openProduct"),
        claimNow: t("offer.claimNow"),
        valid: t("offer.valid")
      }}
      details={hasDetails ? <TemplateDetails fields={data.category.fields} attributes={data.attributes} /> : null}
      detailsTitle={`${data.category?.singular} details`}
      Pager={Pagination}
      fulfilment={<Delivery ctx={{ seller: data, store: true }} flush />}
      highlights={<FulfilmentChips ctx={{ seller: data, store: true }} />}
      flash={
        <>
          <SeasonPicks businessId={data.id} wrap={false} />
          <FlashStrip id="business-flash-title" businessId={data.id} businessSlug={data.slug} heat={false} />
        </>
      }
      socials={socialLinks(data.socials)}
      qr={<QrCode slug={data.slug} plan={data.plan} hasLogo={!!data.logoUrl} label={`QR code linking to ${data.name}`} />}
      shortUrl={shortUrl}
      departments={departments ?? []}
      departmentLabels={{ all: t("shop.dept.all"), other: t("shop.dept.other"), label: t("shop.dept.label") }}
      store={store}
      onStore={setStore}
      hitSection={hit}
      focusSection={sectionId}
      breadcrumbs={<PageBreadcrumbs />}
      onContact={(business, type) => logContactEvent({ businessId: business.id, type })}
      onShare={() => setSharing(true)}
      onBack={() => navigate(-1)}
      nearby={nearby ?? []}
      nearbyTitle={userOrigin ? "Stores near you" : `Stores near ${data.name}`}
      onOpenStore={(store) => navigate(`/b/${store.slug}`)}
      onOpenItem={openItem}
      renderCard={(svc, extra) => <StoreItemCard svc={svc} business={data} {...extra} />}
      onReport={() => { setReportItem(null); setReporting(true); }}
    >
      <ReportDialog business={data} item={reportItem ? { id: reportItem } : null} open={reporting} onClose={() => setReporting(false)} />
      <ShareSheet open={sharing} onClose={() => setSharing(false)} url={shortUrl} title={data.name} text={`${data.name} on EpicMKT`} labels={shareLabels()} onPicture={pictureMode() ? () => { setSharing(false); setPicture(true); } : undefined} />
      {picture && (
        <SendSheet
          heading="Share this store"
          shop={data.name}
          subtitle="See it on EpicMKT"
          choose="Then choose who to share it with."
          textLabel="Share the link only"
          textHref={`https://wa.me/?text=${encodeURIComponent(`${data.name} on EpicMKT\n${shortUrl}`)}`}
          caption={`${data.name} on EpicMKT\n${shortUrl}`}
          total=""
          rows={(data.services ?? []).slice(0, 6).map((svc) => {
            const card = cardItemOf(svc, data);
            const photo = coverUrl(card);
            return { name: card.name, image: photo ? resizedUrl(photo, 480) : null, specs: [], amount: "", price: card.pricing ? formatKes(card.pricing.salePrice) : "" };
          })}
          onClose={() => setPicture(false)}
        />
      )}
    </BusinessPage>
  );
}
