import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faPhone, faLocationArrow, faStore } from "@fortawesome/free-solid-svg-icons";
import { faWhatsapp } from "@fortawesome/free-brands-svg-icons";
import { directionsLink, formatDistance, formatKes, telLink, whatsappLink } from "@epicmkt/shared";
import { actionProps, isPreview } from "../preview.js";
import slots from "../slots.module.css";
import Button from "./Button.jsx";
import { FeaturedBadge, VerifiedBadge } from "./Badges.jsx";
import LazyImage from "./LazyImage.jsx";
import { LOGO_WIDTHS } from "../lib/imageSlots.js";
import PromoChip from "./PromoChip.jsx";
import styles from "./ShopCard.module.css";

const plainLink = ({ href, children, ...rest }) => (
  <a href={href} {...rest}>
    {children}
  </a>
);

const inertLink = ({ href, children, ...rest }) => (
  <a aria-disabled="true" {...rest}>
    {children}
  </a>
);

export default function ShopCard({
  business,
  href,
  renderLink = plainLink,
  icon = faStore,
  onContact,
  promoLabels,
  mode = "live",
  overlay,
  quickActions,
  compact = false
}) {
  const preview = isPreview(mode);
  const act = actionProps(preview);
  const track = (type) => () => onContact?.(business, type);
  const hasBadges = business.plan === "premium" || business.verified;
  const Link = preview ? inertLink : renderLink;
  const to = preview ? undefined : href;
  const external = { target: "_blank", rel: "noopener noreferrer" };

  const factsText = [
    business.fromPriceKes != null && `From ${formatKes(business.fromPriceKes)}`,
    business.distanceKm != null && `${formatDistance(business.distanceKm)} away`
  ]
    .filter(Boolean)
    .join(" · ");

  const card = (
    <article
      className={`${styles.card} ${compact ? styles.compact : ""}`}
      style={{ "--hue": business.hue ?? 210 }}
      data-mode={preview ? "preview" : undefined}
    >
      <div className={styles.top}>
        <Link href={to} className={styles.cover} tabIndex={-1} aria-hidden="true">
          <LazyImage src={business.coverUrl} className={styles.coverImg} frameClassName={styles.coverFrame} width={800} sizes="(min-width: 1024px) 33vw, 100vw" />
        </Link>
        <PromoChip promo={business.promo} className={styles.promo} labels={promoLabels} />
        {hasBadges && (
          <div className={styles.badges}>
            {business.plan === "premium" && <FeaturedBadge />}
            {business.verified && <VerifiedBadge />}
          </div>
        )}
      </div>

      <div className={styles.body}>
        <div className={styles.head}>
          <span className={styles.icon}>
            {business.logoUrl ? (
              <LazyImage src={business.logoUrl} className={styles.logoImg} frameClassName={styles.logoFrame} width={160} widths={LOGO_WIDTHS} sizes="64px" />
            ) : (
              <FontAwesomeIcon icon={icon} />
            )}
          </span>
          <div className={styles.titles}>
            <h3 className={styles.name}>
              <Link href={to} className={styles.nameLink}>
                {business.name}
              </Link>
            </h3>
            <p className={styles.where}>
              {business.categoryName} · {`${business.area}, ${business.county}`}
            </p>
          </div>
        </div>

        <p className={styles.tagline}>{business.tagline}</p>

        {!compact && business.highlights?.length > 0 && (
          <ul className={styles.highlights} aria-label="Highlights">
            {business.highlights.map((item) => (
              <li key={item} className={styles.highlight}>
                {item}
              </li>
            ))}
          </ul>
        )}

        {!compact && (business.fromPriceKes != null || business.distanceKm != null) && (
          <p className={styles.facts}>
            {[
              business.fromPriceKes != null && `From ${formatKes(business.fromPriceKes)}`,
              business.distanceKm != null && `${formatDistance(business.distanceKm)} away`
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}

        <div className={styles.meta}>
          <span className={business.isOpen ? styles.open : styles.closed}>{business.isOpen ? "Open now" : "Closed"}</span>
          {compact && factsText && <span className={styles.factsInline}>{factsText}</span>}
        </div>
        {business.statusLine && <p className={styles.statusLine}>{business.statusLine}</p>}

        {!compact && (
        <div className={styles.actions}>
          <Button as="a" size="sm" icon={faPhone} {...act.link(telLink(business.phone), track("call"))}>
            Call
          </Button>
          <Button
            as="a"
            size="sm"
            variant="secondary"
            icon={faWhatsapp}
            {...act.link(whatsappLink(business.whatsapp, `Hi ${business.name}, I found you on EpicMKT.`), track("whatsapp"), external)}
          >
            WhatsApp
          </Button>
          <Button
            as="a"
            size="sm"
            variant="secondary"
            icon={faLocationArrow}
            {...act.link(directionsLink(business.lat, business.lng), track("directions"), external)}
          >
            Directions
          </Button>
        </div>
        )}
      </div>
      {compact && (
        <div className={`${styles.actions} ${styles.compactActions}`}>
          <Button as="a" size="sm" aria-label="Call" icon={faPhone} {...act.link(telLink(business.phone), track("call"))}>
            <span className={styles.lbl}>Call</span>
          </Button>
          <Button
            as="a"
            size="sm"
            aria-label="WhatsApp"
            variant="secondary"
            icon={faWhatsapp}
            {...act.link(whatsappLink(business.whatsapp, `Hi ${business.name}, I found you on EpicMKT.`), track("whatsapp"), external)}
          >
            <span className={styles.lbl}>WhatsApp</span>
          </Button>
          <Button
            as="a"
            size="sm"
            aria-label="Directions"
            variant="secondary"
            icon={faLocationArrow}
            {...act.link(directionsLink(business.lat, business.lng), track("directions"), external)}
          >
            <span className={styles.lbl}>Directions</span>
          </Button>
        </div>
      )}
    </article>
  );

  if (!overlay && !quickActions) return card;

  return (
    <div className={slots.frame}>
      {card}
      {overlay && (
        <div className={slots.overlay} data-slot="overlay">
          {overlay}
        </div>
      )}
      {quickActions && (
        <div className={slots.quickActions} data-slot="quick-actions">
          {quickActions}
        </div>
      )}
    </div>
  );
}
