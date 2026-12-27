import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowRight } from "@fortawesome/free-solid-svg-icons";
import { searchBusinesses } from "../../api/index.js";
import { t } from "../../i18n/index.js";
import { Button, Skeleton, StateCard } from "@epicmkt/ui";
import Carousel from "../cards/Carousel.jsx";
import HomeSection from "./HomeSection.jsx";
import StoreTileCard from "../cards/StoreTileCard.jsx";
import styles from "./RecentlyAdded.module.css";

export const RECENT_LIMIT = 12;
export const SEE_ALL_PATH = "/search?sort=newest";

/** Home page: the newest businesses as compact tiles in a scrolling row, with See more going to the full list. */
export default function RecentlyAdded() {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["recently-added", RECENT_LIMIT],
    queryFn: () => searchBusinesses({ sort: "newest", pageSize: RECENT_LIMIT }),
    staleTime: 60_000
  });

  const items = data?.items ?? [];
  const total = data?.total ?? items.length;

  if (!isPending && !isError && items.length === 0) return null;

  if (isError) {
    return (
      <HomeSection>
        <StateCard role="alert" message={t("home.recentFailed")}>
          <Button onClick={() => refetch()}>{t("home.retry")}</Button>
        </StateCard>
      </HomeSection>
    );
  }

  return (
    <HomeSection labelledBy="recent-title">
    <div className={styles.recent}>
    <Carousel
      id="recent"
      variant="tile"
      title={t("home.recent")}
      subtitle={t("home.recentSub")}
      seeMoreTo={SEE_ALL_PATH}
      seeMoreLabel={t("home.seeMoreRecent")}
      seeMoreText={t("home.seeMoreRecentText")}
      prevLabel={t("home.recentPrev")}
      nextLabel={t("home.recentNext")}
      busy={isPending}
    >
      {isPending
        ? Array.from({ length: 6 }, (_, i) => <Skeleton key={i} height="17rem" radius="var(--radius-card)" />)
        : [
            ...items.map((business) => <StoreTileCard key={business.id} business={business} />),
            <Link key="more" to={SEE_ALL_PATH} className={styles.more}>
              <span className={styles.moreIcon}>
                <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" />
              </span>
              <span className={styles.moreTitle}>{t("home.seeMoreRecentText")}</span>
              <span className={styles.moreMeta}>
                {total} {total === 1 ? "business" : "businesses"}
              </span>
            </Link>
          ]}
    </Carousel>
    </div>
    </HomeSection>
  );
}
