import { lazy } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { faClock, faRotateRight, faMagnifyingGlass } from "@fortawesome/free-solid-svg-icons";
import { getCategories } from "../api/index.js";
import { categoryIcon } from "../lib/categoryIcons.js";
import { usePageTitle } from "../hooks/usePageTitle.js";
import { usePageMeta } from "../hooks/usePageMeta.js";
import { useNoindex } from "../hooks/useRouteSeo.js";
import { Container, Button } from "@epicmkt/ui";
import PageBreadcrumbs from "../components/layout/PageBreadcrumbs.jsx";
import FlashStrip from "../components/flash/FlashStrip.jsx";
import HeroBanner from "../components/home/HeroBanner.jsx";
import TrendingTiles from "../components/home/TrendingTiles.jsx";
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

export default function Home() {
  const { slug } = useParams();
  const [params] = useSearchParams();
  const location = useLocation();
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
            <nav className={styles.switch} aria-label="Show">
              <span className={styles.switchOn} aria-current="page">Businesses</span>
              <Link to={`/products?cat=${encodeURIComponent(slug)}${query ? `&q=${encodeURIComponent(query)}` : ""}`} className={styles.switchTab}>Products</Link>
            </nav>
            <FlashStrip id="category-flash-title" categoryId={slug} />
            <BrowseResults categoryId={slug} query={query} />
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
      <h1 className="sr-only">Find trusted local businesses near you</h1>

      <Container>
        <HeroBanner />
        <TrendingTiles />
        <FlashStrip id="home-flash-title" />
      </Container>

      <Deferred height="24rem">
        <FeaturedStores />
      </Deferred>

      <Deferred height="60rem">
        <HomeProducts />
      </Deferred>

      <Deferred height="0">
        <Container>
          <RecentlyViewed flat />
        </Container>
      </Deferred>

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
