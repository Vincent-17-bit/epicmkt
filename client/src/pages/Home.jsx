import { lazy } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowRight, faArrowDown, faClock, faRotateRight, faMagnifyingGlass } from "@fortawesome/free-solid-svg-icons";
import { getCategories } from "../api/index.js";
import { categoryIcon } from "../lib/categoryIcons.js";
import { usePageTitle } from "../hooks/usePageTitle.js";
import { usePageMeta } from "../hooks/usePageMeta.js";
import { useNoindex } from "../hooks/useRouteSeo.js";
import { useOpenSearch } from "../hooks/useOpenSearch.js";
import { Container, Button, Skeleton, StateCard } from "@epicmkt/ui";
import PageBreadcrumbs from "../components/layout/PageBreadcrumbs.jsx";
import FlashStrip from "../components/flash/FlashStrip.jsx";
import SeasonBand from "../components/season/SeasonBand.jsx";
import SeasonPicks from "../components/season/SeasonPicks.jsx";
import { useSeason } from "../api/seasons.js";
import SeasonHeroArt from "../components/season/Art.jsx";
import PageBanner from "../components/layout/PageBanner.jsx";
import BrowseResults from "../components/browse/BrowseResults.jsx";
import Deferred from "../components/layout/Deferred.jsx";
import StatusPage from "../components/layout/StatusPage.jsx";
import NotFound from "./NotFound.jsx";
import styles from "./Home.module.css";

const FeaturedStores = lazy(() => import("../components/home/FeaturedStores.jsx"));
const RecentlyAdded = lazy(() => import("../components/home/RecentlyAdded.jsx"));
const HomeProducts = lazy(() => import("../components/home/HomeProducts.jsx"));
const RecentlyViewed = lazy(() => import("../components/home/RecentlyViewed.jsx"));
const ListBusinessBanner = lazy(() => import("../components/home/ListBusinessBanner.jsx"));

function CategorySkeleton() {
  return (
    <div className={styles.card} aria-hidden="true">
      <Skeleton width="36px" height="36px" radius="999px" />
      <span className={styles.body}>
        <Skeleton width="70%" height="0.9rem" />
        <Skeleton width="45%" height="0.75rem" />
      </span>
    </div>
  );
}


export default function Home() {
  const { slug } = useParams();
  const [params] = useSearchParams();
  const location = useLocation();
  // The search bar opens search on its own: never the menu behind it.
  const openSearch = useOpenSearch();
  const season = useSeason();
  const query = (params.get("q") ?? "").trim();
  const isSearch = location.pathname === "/search";
  const isNewest = isSearch && !query && params.get("sort") === "newest";
  const { data, isPending, isError, isSuccess, refetch } = useQuery({
    queryKey: ["categories"],
    queryFn: getCategories,
    staleTime: 60_000
  });

  const category = slug ? data?.find((c) => c.id === slug) : null;
  const missing = Boolean(slug) && isSuccess && !category;

  usePageTitle(missing ? "Page not found" : category ? category.name : query ? `Search: ${query}` : isSearch ? (isNewest ? "Recently added" : "All businesses") : undefined);

  usePageMeta(category ? { description: `Browse ${category.name} listings near you on EpicMKT. Call, WhatsApp or get directions in one tap.`, path: `/c/${category.id}` } : undefined);
  useNoindex(missing);

  if (missing) return <NotFound />;

  if (slug && isError && !data) {
    return (
      <StatusPage
        icon={faRotateRight}
        title="We could not load this category"
        message="Check your connection and try again."
        breadcrumbs
      >
        <Button icon={faRotateRight} onClick={() => refetch()}>
          Try again
        </Button>
      </StatusPage>
    );
  }

  if (slug) {
    return (
      <>
        <PageBanner
          crumbs={<PageBreadcrumbs />}
          loading={isPending}
          icon={category ? categoryIcon(category.icon) : undefined}
          title={category?.name}
          subtitle={category?.blurb}
        />
        <section className={styles.section}>
          <Container>
            <FlashStrip id="category-flash-title" categoryId={slug} />
            <BrowseResults categoryId={slug} />
          </Container>
        </section>
      </>
    );
  }

  if (isSearch || query) {
    return (
      <>
        <PageBanner
          crumbs={<PageBreadcrumbs />}
          icon={isNewest ? faClock : faMagnifyingGlass}
          title={query ? `Results for "${query}"` : isNewest ? "Recently added" : "All businesses"}
          subtitle={
            query
              ? undefined
              : isNewest
                ? "The newest businesses on EpicMKT, freshest first. Use the filters to narrow them down."
                : "Browse everything listed on EpicMKT, or use the search to narrow it down."
          }
        />
        <section className={styles.section}>
          <Container>
            <BrowseResults query={query} />
          </Container>
        </section>
      </>
    );
  }

  return (
    <>
      <section className={styles.hero} data-season={season?.theme}>
        {season ? <SeasonHeroArt theme={season.theme} /> : null}
        <Container className={styles.heroInner}>
          <h1 className={styles.title}>Find trusted local businesses near you</h1>
          <p className={styles.lead}>
            Barbershops, water refill points, chemists, agrovets, gyms and more. Call, WhatsApp or get directions in one tap.
          </p>
          <button type="button" className={styles.searchEntry} onClick={openSearch} aria-haspopup="dialog" aria-controls="site-search">
            <FontAwesomeIcon icon={faMagnifyingGlass} className={styles.searchIcon} />
            <span className={styles.searchText}>Search products, stores, categories…</span>
            <span className={styles.searchGo}>Search</span>
          </button>
          <Button as={Link} to="/#categories" variant="dark" size="sm" iconRight={faArrowDown}>
            Browse categories
          </Button>
        </Container>
      </section>

      <SeasonBand />
      <SeasonPicks />

      <Container>
        <FlashStrip id="home-flash-title" />
      </Container>

      <Deferred height="24rem">
        <FeaturedStores />
      </Deferred>

      <Deferred height="60rem">
        <HomeProducts />
      </Deferred>

      <Container>
        <Deferred height="0">
          <RecentlyViewed />
        </Deferred>
      </Container>

      <section id="categories" className={styles.section} aria-labelledby="categories-title">
        <Container>
          <h2 id="categories-title" className={styles.heading}>
            Browse by category
          </h2>

          {isError ? (
            <StateCard role="alert" size="snug" message="We could not load the categories.">
              <Button icon={faRotateRight} onClick={() => refetch()}>
                Try again
              </Button>
            </StateCard>
          ) : (
            <ul className={styles.categoryGrid} aria-busy={isPending}>
              {isPending
                ? Array.from({ length: 10 }, (_, i) => (
                    <li key={i}>
                      <CategorySkeleton />
                    </li>
                  ))
                : data.map((item) => (
                    <li key={item.id}>
                      <Link to={`/c/${item.id}`} className={styles.card}>
                        <span className={styles.icon}>
                          <FontAwesomeIcon icon={categoryIcon(item.icon)} />
                        </span>
                        <span className={styles.body}>
                          <span className={styles.name}>{item.name}</span>
                          {item.blurb ? <span className={styles.blurb}>{item.blurb}</span> : null}
                          <span className={styles.count}>
                            {item.count} {item.count === 1 ? "listing" : "listings"}
                          </span>
                        </span>
                        <FontAwesomeIcon icon={faArrowRight} className={styles.arrow} />
                      </Link>
                    </li>
                  ))}
            </ul>
          )}
        </Container>
      </section>

      <Deferred height="30rem">
        <RecentlyAdded />
      </Deferred>

      <section className={`${styles.section} ${styles.ctaSection}`} aria-labelledby="cta-title">
        <Container>
          <Deferred height="14rem">
            <ListBusinessBanner titleId="cta-title" />
          </Deferred>
        </Container>
      </section>
    </>
  );
}
