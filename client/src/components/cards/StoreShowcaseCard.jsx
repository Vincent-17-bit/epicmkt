import { Link } from "react-router-dom";
import { StoreShowcase } from "@epicmkt/ui";
import { t } from "../../i18n/index.js";
import { itemPagePath } from "./ProductTile.jsx";
import { useLiveStatus } from "../../hooks/useLiveStatus.js";

const renderLink = ({ href, children, ...rest }) => (
  <Link to={href} {...rest}>
    {children}
  </Link>
);

const labels = () => ({
  visitStore: t("store.visit"),
  comingSoon: t("store.comingSoon"),
  open: t("store.open"),
  closed: t("store.closed"),
  featured: t("home.featuredStore"),
  verified: t("home.verifiedStore"),
  soldOut: t("store.soldOut")
});

/** A featured store as one card: the header opens the store and each product picture opens that product's page. */
export default function StoreShowcaseCard({ business: source, products = [], loading = false }) {
  const business = useLiveStatus(source);
  return (
    <StoreShowcase
      business={business}
      products={products}
      loading={loading}
      href={`/b/${business.slug}`}
      itemHref={(item) => itemPagePath({ ...item, businessSlug: item.businessSlug ?? business.slug })}
      renderLink={renderLink}
      labels={labels()}
    />
  );
}
