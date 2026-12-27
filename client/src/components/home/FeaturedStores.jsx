import { useFeaturedShowcase } from "../../hooks/useFeaturedShowcase.js";
import { t } from "../../i18n/index.js";
import { Button, Skeleton, StateCard } from "@epicmkt/ui";
import Carousel from "../cards/Carousel.jsx";
import HomeSection from "./HomeSection.jsx";
import StoreShowcaseCard from "../cards/StoreShowcaseCard.jsx";

export const FEATURED_PATH = "/featured";

/** Home page: featured stores as department-style cards in a scrolling row, with See more going to /featured. */
export default function FeaturedStores() {
  const { cards, isPending, isError, productsPending, refetch } = useFeaturedShowcase();

  if (!isPending && !isError && cards.length === 0) return null;

  if (isError) {
    return (
      <HomeSection>
        <StateCard role="alert" size="snug" message={t("home.featuredFailed")}>
          <Button onClick={() => refetch()}>{t("home.retry")}</Button>
        </StateCard>
      </HomeSection>
    );
  }

  return (
    <HomeSection labelledBy="featured-title">
    <Carousel
      id="featured"
      variant="showcase"
      title={t("home.featured")}
      subtitle={t("home.featuredSub")}
      seeMoreTo={FEATURED_PATH}
      seeMoreLabel={t("home.seeMoreFeatured")}
      seeMoreText={t("home.seeMoreFeaturedText")}
      prevLabel={t("home.featuredPrev")}
      nextLabel={t("home.featuredNext")}
      busy={isPending}
    >
      {isPending
        ? Array.from({ length: 4 }, (_, i) => <Skeleton key={i} height="21rem" radius="var(--radius-sm)" />)
        : cards.map(({ store, products }) => (
            <StoreShowcaseCard key={store.id} business={store} products={products} loading={productsPending} />
          ))}
    </Carousel>
    </HomeSection>
  );
}
