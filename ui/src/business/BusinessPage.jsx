import { useState } from "react";
import usePastHero from "./usePastHero.js";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faLocationArrow, faLocationDot, faFlag, faShareNodes } from "@fortawesome/free-solid-svg-icons";
import { directionsLink, formatDistance, telLink, whatsappLink } from "@epicmkt/shared";
import { actionProps, isPreview } from "../preview.js";
import slots from "../slots.module.css";
import Button from "../components/Button.jsx";
import Container from "../components/Container.jsx";
import Lightbox from "../components/Lightbox.jsx";
import { FeaturedBadge, VerifiedBadge } from "../components/Badges.jsx";
import BottomBar from "./BottomBar.jsx";
import BusinessHero from "./BusinessHero.jsx";
import ActionRow from "./ActionRow.jsx";
import HeaderActions from "./HeaderActions.jsx";
import StoreTabs from "./StoreTabs.jsx";
import OfferStrip from "./OfferStrip.jsx";
import NearbyStores from "./NearbyStores.jsx";
import ClosedBanner from "./ClosedBanner.jsx";
import Team from "./Team.jsx";
import Timetable from "./Timetable.jsx";
import Details from "./Details.jsx";
import Offers from "./Offers.jsx";
import Follow from "./Follow.jsx";
import Hours from "./Hours.jsx";
import Location from "./Location.jsx";
import Photos from "./Photos.jsx";
import Services from "./Services.jsx";
import ShareQr from "./ShareQr.jsx";
import { productCountOf } from "./serviceFilters.js";
import styles from "./BusinessPage.module.css";

export default function BusinessPage({
  business,
  icon,
  statusText,
  distanceKm,
  fromTown,
  locate,
  hoursRows,
  hoursCaption,
  offerLabels,
  details,
  detailsTitle,
  flash,
  socials = [],
  qr,
  shortUrl,
  hitSection,
  departments,
  departmentLabels,
  focusSection,
  focusItem,
  fulfilment,
  Pager,
  store,
  onStore,
  shareNote,
  crumbInert = false,
  breadcrumbs,
  onContact,
  onShare,
  onBack,
  nearby,
  nearbyTitle,
  onOpenStore,
  onOpenItem,
  onReport,
  renderSave,
  renderCard,
  mode = "live",
  container,
  overlay,
  quickActions,
  children
}) {
  const preview = isPreview(mode);
  const act = actionProps(preview);
  const [lightbox, setLightbox] = useState(null);
  const past = usePastHero();
  const track = (type) => () => onContact?.(business, type);
  const whatsappHref = whatsappLink(business.whatsapp, `Hi ${business.name}, I found you on EpicMKT.`);
  const callHref = telLink(business.phone);
  const directionsHref = directionsLink(business.lat, business.lng);
  const hasSlots = Boolean(overlay || quickActions);
  const productCount = productCountOf(business);

  return (
    <article className={[styles.root, hasSlots && slots.root].filter(Boolean).join(" ") || undefined} style={{ "--hue": business.hue ?? 210 }} data-mode={preview ? "preview" : undefined}>
      {overlay && (
        <div className={slots.overlay} data-slot="overlay">
          {overlay}
        </div>
      )}
      <Container className={styles.crumbRow} {...(crumbInert ? { inert: "", "aria-hidden": true } : {})}>
        {breadcrumbs}
      </Container>
      <BusinessHero
        business={business}
        icon={icon}
        mode={mode}
        onBack={onBack}
        onShare={onShare}
        chips={
          <div className={styles.badges}>
            {business.plan === "premium" && <FeaturedBadge />}
            {business.verified && <VerifiedBadge />}
            <span className={business.isOpen ? styles.open : styles.closed}>{statusText}</span>
            {distanceKm != null && <span className={styles.chip}>{formatDistance(distanceKm)}</span>}
          </div>
        }
        actions={
          <ActionRow
            callHref={callHref}
            whatsappHref={whatsappHref}
            directionsHref={directionsHref}
            mode={mode}
            onCall={track("call")}
            onWhatsApp={track("whatsapp")}
            onDirections={track("directions")}
            onShare={onShare}
          />
        }
      />
      <StoreTabs hasOffers={business.offers.length > 0} mode={mode} name={business.name} past={past} onBack={onBack} callHref={callHref} onCall={track("call")} />
      <HeaderActions show={past} callHref={callHref} whatsappHref={whatsappHref} directionsHref={directionsHref} mode={mode} onCall={track("call")} onWhatsApp={track("whatsapp")} onDirections={track("directions")} />

      <Container className={styles.page}>
        {quickActions && (
          <div className={slots.quickActions} data-slot="quick-actions">
            {quickActions}
          </div>
        )}
        <div className={styles.main}>
          <ClosedBanner status={business.openStatus} showCloses={business.shopSettings?.showClosesChip !== false} />
          {business.shopSettings?.partialClosureMessage && (
            <p className={styles.partial} data-testid="partial-closure" role="status">{business.shopSettings.partialClosureMessage}</p>
          )}

          <OfferStrip business={business} mode={mode} />

          {business.offers.length > 0 && (
            <Offers offers={business.offers} mode={mode} onOpenItem={onOpenItem} labels={offerLabels} />
          )}

          {flash}

          <Services
            services={business.services}
            count={productCount}
            hitSection={hitSection}
            focusSection={focusSection}
            focusItem={focusItem}
            mode={mode}
            onOpenItem={onOpenItem}
            renderSave={renderSave}
            renderCard={renderCard}
            business={business}
            departments={departments}
            departmentLabels={departmentLabels}
            Pager={Pager}
            store={store}
            onStore={onStore}
          />

          {business.gallery.length > 0 && (
            <Photos gallery={business.gallery} mode={mode} onOpen={setLightbox} />
          )}

          <section className={styles.about} id="about" aria-label="About this store">
            <div className={styles.card}>
              <h2 className={styles.h2}>About {business.name}</h2>
              {business.tagline && <p className={styles.tagline}>{business.tagline}</p>}
              {business.description && <p className={styles.description}>{business.description}</p>}
              {business.tags?.length > 0 && (
                <ul className={styles.tags} aria-label="Tags">
                  {business.tags.map((tag) => (
                    <li key={tag} className={styles.tag}>
                      {tag}
                    </li>
                  ))}
                </ul>
              )}
              <Hours rows={hoursRows} caption={hoursCaption} />
              <div className={styles.block}>
                <h3 className={styles.h3}>Delivery</h3>
                {fulfilment}
              </div>
              {business.returnsPolicy && (
                <div className={styles.block}>
                  <h3 className={styles.h3}>Returns</h3>
                  <p className={styles.description}>{business.returnsPolicy}</p>
                </div>
              )}
            </div>
            <div className={styles.card}>
              <Location name={business.name} lat={business.lat} lng={business.lng} directionsHref={directionsHref} mode={mode} onDirections={track("directions")} />
              <ul className={styles.facts}>
                <li>
                  <FontAwesomeIcon icon={faLocationDot} />
                  <span>
                    {business.address}, {business.area}, {business.county}
                  </span>
                </li>
                <li>
                  <FontAwesomeIcon icon={faLocationArrow} />
                  {distanceKm != null ? (
                    <span>
                      {formatDistance(distanceKm)} away <span className={styles.note}>(straight line{fromTown ? ` from ${fromTown}` : ""})</span>
                    </span>
                  ) : (
                    <button type="button" className={styles.linkBtn} {...act.button(locate?.onClick)} disabled={preview || locate?.disabled}>
                      {locate?.label}
                    </button>
                  )}
                </li>
              </ul>
            </div>
            <div className={`${styles.card} ${styles.wide}`}>
              {socials.length > 0 && <Follow socials={socials} mode={mode} />}
              <ShareQr qr={qr} shortUrl={shortUrl} shareNote={shareNote} mode={mode} onShare={onShare} />
            </div>
          </section>

          <Team team={business.team} mode={mode} />
          <Timetable slots={business.timetable} />

          {details && (
            <Details title={detailsTitle}>{details}</Details>
          )}

          <NearbyStores title={nearbyTitle} stores={nearby} mode={mode} onOpen={onOpenStore} />

          <div className={styles.endRow}>
            <Button variant="secondary" size="sm" icon={faShareNodes} {...act.button(onShare)}>
              Share store
            </Button>
            <Button variant="secondary" size="sm" icon={faFlag} aria-label="Report a problem" {...act.button(onReport)}>
              Report
            </Button>
          </div>
        </div>
      </Container>

      <BottomBar
        callHref={callHref}
        whatsappHref={whatsappHref}
        directionsHref={directionsHref}
        shareNote={shareNote}
        mode={mode}
        container={container}
        onCall={track("call")}
        onWhatsApp={track("whatsapp")}
        onDirections={track("directions")}
        onShare={onShare}
      />

      <Lightbox items={business.gallery} index={lightbox} onIndex={setLightbox} onClose={() => setLightbox(null)} />
      {children}
    </article>
  );
}
