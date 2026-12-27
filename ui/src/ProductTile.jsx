import { formatKes, getDisplayCurrency, isListed } from "@epicmkt/shared";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faWhatsapp } from "@fortawesome/free-brands-svg-icons";
import { faLocationDot, faPlay, faShieldHalved, faTruck } from "@fortawesome/free-solid-svg-icons";
import { isPreview } from "./preview.js";
import OfferChip from "./components/OfferChip.jsx";
import { FeaturedMark, VerifiedMark } from "./components/Marks.jsx";
import { cardBlurb, coverUrl } from "./lib/media.js";
import LazyImage from "./components/LazyImage.jsx";
import { TILE_SIZES, TILE_WIDTHS } from "./lib/imageSlots.js";
import StockTag from "./components/StockTag.jsx";
import SaveButton from "./components/SaveButton.jsx";
import FulfilmentIcons from "./components/FulfilmentIcons.jsx";
import styles from "./ProductTile.module.css";

const DEFAULT_LABELS = {
  was: "Was",
  verified: "Verified store",
  featured: "Featured store",
  official: "Official store",
  offerChip: { offer: "Offer", more: "more" },
  from: "From",
  options: "Options",
  optionsOne: "1 option",
  optionsMany: "{n} options",
  priceVaries: "price varies",
  closed: "Closed",
  open: "Open now",
  lowStock: "Low stock",
  onlyLeft: "Only {n} left",
  colours: "{n} colours",
  videos: "Has video",
  ask: "Ask for the price"
};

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

const SWATCHES = 5;

/**
 * The one product card of the site: home lists, search results, "Goes well with", similar items. Every card has the same
 * shape: a square picture, then the name (always the same number of lines, so prices line up across a row), an optional
 * line of facts, the colours, the price at the foot, and the shop. The whole card is one link (the Save heart, when there is one, is the only other control).
 *
 * Optional, for search results (all of it read from the product, nothing invented):
 *   facts      ["30 W", "12 h playtime"]  one muted line under the name
 *   swatches   [{ label, color }]        up to five dots and "+3"
 *   delivery   { kind: "delivery" | "pickup" | "place", text }   a truck for delivery, a pin otherwise
 *   fulfilment true (default) draws the delivery icons read from the item and its shop: truck (local dispatch), plane (overseas),
 *              pin (pickup). Pass false for a listing that is not a product (a service).
 *   cta        "See options"             a quiet button at the foot (hidden on narrow cards)
 *   titleLines 2 (default) or 3;  blurb false hides the short description after the name;  priority loads the picture first
 *   onClick    called when the card is opened (search logs the position)
 *   tag        a short label on the picture, top right ("From this shop")
 *   action     { saved, onToggle, label } adds a Save heart, top right of the picture. The card is then a div with one link around
 *              the picture and the text, and the heart as its own button beside it, so a tap on the heart never opens the item.
 *              Without it, nothing changes.
 *
 * Availability: an available item shows nothing extra, one running low gets "Low stock" / "Only 3 left" on the picture, and a
 * sold-out item is not drawn at all (sold-out items are not listed to customers, so one reaching here is a bug elsewhere).
 */
export default function ProductTile({
  item,
  href,
  renderLink = plainLink,
  labels = DEFAULT_LABELS,
  renderFlash,
  mode = "live",
  facts = null,
  swatches = null,
  delivery = null,
  fulfilment = true,
  cta = null,
  titleLines = 2,
  blurb: showBlurb = true,
  priority = false,
  onClick,
  tag = null,
  ribbon = null,
  hideStore = false,
  minimal = false,
  action = null,
  order = null,
  className = ""
}) {
  const preview = isPreview(mode);
  const Link = preview ? inertLink : renderLink;
  const text = { ...DEFAULT_LABELS, ...labels };
  const store = item.business ?? {};
  const pricing = item.pricing;
  const onSale = Boolean(pricing && pricing.savings > 0);
  // Combinations priced differently: "From KES 24,000" (the lowest price now; with a flash sale running, the lowest flash price).
  // A strike-through regular price would be the wrong comparison against a lowest price, so it is left out then, and so is the
  // "-33%" badge: each option is discounted differently (or not at all), so one percentage would be wrong for most of them.
  const ranged = Boolean(pricing?.hasRange && Number.isFinite(pricing.priceMin));
  const count = Number(item.optionCount);
  const optionsBase = !item.hasOptions ? "" : count === 1 ? text.optionsOne : count > 1 ? text.optionsMany.replace("{n}", String(count)) : text.options;
  // "From KES 10" is the lowest price, not the price of every option: say so, so nobody expects the smallest size's price on the biggest.
  const optionsText = ranged && optionsBase ? `${optionsBase} · ${text.priceVaries}` : optionsBase;
  // A short line after the name, sharing the name's lines: it fills the space a short name leaves and is cut when long.
  const blurb = showBlurb && !minimal ? cardBlurb(item) || String(item.section ?? "").trim() : "";
  const dots = Array.isArray(swatches) ? swatches.filter((s) => s?.label) : [];
  const hasVideo = (item.videos?.length ?? 0) > 0 || (item.media ?? []).some((m) => m?.kind === "video");
  const headline = pricing ? (ranged ? pricing.priceMin : pricing.salePrice) : null;
  const tierLow = headline !== null && Number.isFinite(item.tierFrom?.price) && item.tierFrom.price < headline ? item.tierFrom.price : null;
  const showFrom = ranged || tierLow !== null;
  const amount = tierLow ?? headline;

  if (!isListed(item)) return null;

  // Opt-in: the seller's preview never shows the heart, whatever is passed.
  const save = action && !preview ? action : null;

  const priceBlock = pricing ? (
            <span className={styles.prices}>
              {showFrom && <span className={styles.from}>{text.from}</span>}
              {showFrom && " "}
              <span className={styles.price}>
                <span className={styles.cur}>{getDisplayCurrency()}</span>
                <span className="sr-only"> </span>
                {formatKes(amount).replace(/^[A-Z]{3}\s?/, "")}
                {item.unit && <span className={styles.unit}>/{item.unit}</span>}
              </span>
              {onSale && !showFrom && (
                <s className={styles.was}>
                  <span className="sr-only">{text.was} </span>
                  {formatKes(pricing.regularPrice)}
                </s>
              )}
            </span>
          ) : (
            <span className={styles.ask}>{text.ask}</span>
          );

  const picture = (
      <span className={styles.media} data-ribbon={ribbon ? "" : undefined}>
        {ribbon && <span className={styles.ribbon}>{ribbon}</span>}
        <LazyImage fill src={coverUrl(item)} className={styles.img} priority={priority} widths={TILE_WIDTHS} sizes={TILE_SIZES} />
        {onSale && !showFrom && <span className={styles.sale}>-{pricing.discountPercent}%</span>}
        {item.flash?.sale && renderFlash?.(styles.flash)}
        {tag && <span className={styles.tag}>{tag}</span>}
        <OfferChip offer={item.offer} className={`${styles.offer} ${tag ? styles.offerLow : ""} ${onSale && !showFrom ? styles.offerBesideSale : ""}`} labels={text.offerChip} />
        <StockTag item={item} labels={text} className={styles.stockTag} onPicture lifted={Boolean(item.flash?.sale)} />
        {hasVideo && (
          <span className={styles.video} title={text.videos}>
            <FontAwesomeIcon icon={faPlay} aria-hidden="true" />
            <span className="sr-only">{text.videos}</span>
          </span>
        )}
      </span>
  );

  const body = (
      <span className={styles.body}>
        <span className={styles.copy}>
          <span className={styles.name}>
            {item.name}
          </span>
          {blurb && <span className={styles.blurb}>{blurb}</span>}
        </span>
        {facts?.length > 0 && <span className={styles.facts}>{facts.join(" · ")}</span>}
        {(dots.length > 1 || optionsText) && (
          <span className={styles.variants}>
            {dots.length > 1 ? (
              <span className={styles.dots} role="img" aria-label={text.colours.replace("{n}", String(dots.length))}>
                {dots.slice(0, SWATCHES).map((s) => (
                  <span key={s.id ?? s.label} className={styles.dot} style={{ "--sw": s.color ?? "var(--surface-3)" }} title={s.label} />
                ))}
                {dots.length > SWATCHES && <span className={styles.moreDots}>+{dots.length - SWATCHES}</span>}
              </span>
            ) : null}
            {optionsText && <span className={styles.options}>{optionsText}</span>}
          </span>
        )}

        {!minimal && <span className={styles.foot}>
          {store.official && !hideStore && (
            <span className={styles.official}>
              <FontAwesomeIcon icon={faShieldHalved} aria-hidden="true" />
              {text.official}
            </span>
          )}
          {priceBlock}
          {delivery?.text && (
            <span className={styles.delivery} data-kind={delivery.kind}>
              <FontAwesomeIcon icon={delivery.kind === "delivery" ? faTruck : faLocationDot} aria-hidden="true" className={styles.lineIcon} />
              <span className={styles.lineText}>{delivery.text}</span>
            </span>
          )}
          {!hideStore && <span className={styles.store}>
            {store.featured && <FeaturedMark label={text.featured} />}
            <span className={styles.storeName}>{store.name}</span>
            {store.verified && <VerifiedMark label={text.verified} />}
            {store.isOpen === false && (
              <span className={styles.closed} title={store.statusLine ?? undefined}>
                {text.closed}
              </span>
            )}
            {store.isOpen === true && <span className={styles.openDot} title={text.open} aria-label={text.open} role="img" />}
          </span>}
          {fulfilment && <FulfilmentIcons business={store} item={item} className={styles.fulfilment} />}
          {cta && <span className={styles.cta} aria-hidden="true">{cta}</span>}
        </span>}
      </span>
  );

  if (save) {
    // The card is a div holding two siblings: one link around the picture and everything under it (name, price, shop: all open
    // the product), and the heart, top right of the picture. The heart is never inside the link, so a tap on it only saves.
    return (
      <div className={`${styles.tile} ${styles.tileSave} ${className}`} style={{ "--title-lines": titleLines }} data-minimal={minimal ? "" : undefined}>
        <Link href={href} className={styles.cardLink} onClick={onClick}>
          {picture}
          {body}
        </Link>
        <SaveButton className={styles.save} saved={save.saved} onToggle={save.onToggle} label={save.label} size={20} />
        {order && (
          <button type="button" className={styles.order} onClick={order.onClick} aria-label={order.label} title={order.label}>
            <FontAwesomeIcon icon={faWhatsapp} aria-hidden="true" />
          </button>
        )}
      </div>
    );
  }

  return (
    <Link href={preview ? undefined : href} className={`${styles.tile} ${className}`} data-mode={preview ? "preview" : undefined} style={{ "--title-lines": titleLines }} data-minimal={minimal ? "" : undefined} onClick={preview ? undefined : onClick}>
      {picture}
      {body}
    </Link>
  );
}
