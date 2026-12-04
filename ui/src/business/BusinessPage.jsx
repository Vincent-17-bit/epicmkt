import { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faLocationArrow, faLocationDot, faStar, faFlag } from "@fortawesome/free-solid-svg-icons";
import { directionsLink, formatDistance, telLink, whatsappLink } from "@epicmkt/shared";
import { actionProps, isPreview } from "../preview.js";
import slots from "../slots.module.css";
import Container from "../components/Container.jsx";
import Lightbox from "../components/Lightbox.jsx";
import { FeaturedBadge, VerifiedBadge } from "../components/Badges.jsx";
import BottomBar from "./BottomBar.jsx";
import BusinessHero from "./BusinessHero.jsx";
import ActionRow from "./ActionRow.jsx";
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
import StoreNav from "./StoreNav.jsx";
import { productCountOf, productsLabel } from "./serviceFilters.js";
import styles from "./BusinessPage.module.css";

export default function BusinessPage({
  business,
  icon,
  statusText,
  reviewsText,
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
  searchLabel,
  shareNote,
  crumbInert = false,
  breadcrumbs,
  onContact,
  onShare,
  onOpenItem,
  onReport,
  renderSave,
  mode = "live",
  container,
  overlay,
  quickActions,
  children
}) {
  const preview = isPreview(mode);
  const act = actionProps(preview);
  const [lightbox, setLightbox] = useState(null);
  const [search, setSearch] = useState("");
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
      <BusinessHero business={business} icon={icon} />
      <StoreNav
        tabs={[
          { id: "services", label: "Products" },
          ...(business.offers.length > 0 ? [{ id: "offers", label: "Offers" }] : []),
          ...(business.gallery.length > 0 ? [{ id: "photos", label: "Photos" }] : []),
          { id: "about", label: "About" }
        ]}
        search={search}
        onSearch={setSearch}
        disabled={preview}
        label={searchLabel}
      />

      <Container className={styles.page}>
        {quickActions && (
          <div className={slots.quickActions} data-slot="quick-actions">
            {quickActions}
          </div>
        )}
        <div className={styles.layout}>
          <div className={styles.main}>
            <div className={styles.badges}>
              {business.plan === "premium" && <FeaturedBadge />}
              {business.verified && <VerifiedBadge />}
              <span className={business.isOpen ? styles.open : styles.closed}>{statusText}</span>
              <span className={styles.rating}>
                <FontAwesomeIcon icon={faStar} />
                {reviewsText}
              </span>
              <span className={styles.rating}>{productsLabel(productCount)}</span>
            </div>

            <ClosedBanner status={business.openStatus} showCloses={business.shopSettings?.showClosesChip !== false} />
            {business.shopSettings?.partialClosureMessage && (
              <p className={styles.partial} data-testid="partial-closure" role="status">{business.shopSettings.partialClosureMessage}</p>
            )}

            {fulfilment}

            <p className={styles.description}>{business.description}</p>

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

            {business.tags?.length > 0 && (
              <ul className={styles.tags} aria-label="Tags">
                {business.tags.map((tag) => (
                  <li key={tag} className={styles.tag}>
                    {tag}
                  </li>
                ))}
              </ul>
            )}

            <ActionRow
              callHref={callHref}
              whatsappHref={whatsappHref}
              directionsHref={directionsHref}
              shareNote={shareNote}
              mode={mode}
              onCall={track("call")}
              onWhatsApp={track("whatsapp")}
              onDirections={track("directions")}
              onShare={onShare}
            />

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
              departments={departments}
              departmentLabels={departmentLabels}
              search={search}
            />

            {business.gallery.length > 0 && (
              <Photos gallery={business.gallery} mode={mode} onOpen={setLightbox} />
            )}

            <Team team={business.team} mode={mode} />
            <Timetable slots={business.timetable} />

            {details && (
              <Details title={detailsTitle}>{details}</Details>
            )}
          </div>
          <aside className={styles.side} id="about" aria-label="About this store">
            <Hours rows={hoursRows} caption={hoursCaption} />

            <Location name={business.name} lat={business.lat} lng={business.lng} directionsHref={directionsHref} mode={mode} onDirections={track("directions")} />

            {socials.length > 0 && (
              <Follow socials={socials} mode={mode} />
            )}

            <ShareQr qr={qr} shortUrl={shortUrl} shareNote={shareNote} mode={mode} onShare={onShare} />

            <p className={styles.report}>
              <button type="button" className={styles.linkBtn} {...act.button(onReport)}>
                <FontAwesomeIcon icon={faFlag} /> Report a problem
              </button>
            </p>
          </aside>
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
