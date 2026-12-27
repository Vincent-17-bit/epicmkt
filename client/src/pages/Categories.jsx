import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowRight, faLightbulb, faMagnifyingGlass, faRotateRight, faTableCells } from "@fortawesome/free-solid-svg-icons";
import { Button, Container, Skeleton, StateCard } from "@epicmkt/ui";
import { getCategories } from "../api/index.js";
import PageBanner from "../components/layout/PageBanner.jsx";
import PageBreadcrumbs from "../components/layout/PageBreadcrumbs.jsx";
import { categoryIcon } from "../lib/categoryIcons.js";
import { usePageTitle } from "../hooks/usePageTitle.js";
import styles from "./Categories.module.css";

const plural = (n) => `${n} ${n === 1 ? "listing" : "listings"}`;

export default function Categories() {
  usePageTitle("All categories");
  const [text, setText] = useState("");
  const { data, isPending, isError, refetch } = useQuery({ queryKey: ["categories"], queryFn: getCategories });
  const shown = useMemo(() => {
    const q = text.trim().toLowerCase();
    return (data ?? []).filter((c) => !q || `${c.name} ${c.blurb ?? ""}`.toLowerCase().includes(q));
  }, [data, text]);

  return (
    <>
      <PageBanner
        crumbs={<PageBreadcrumbs />}
        icon={faTableCells}
        title="All categories"
        subtitle="Every kind of local business on EpicMKT. Pick one to see the businesses and items in it."
      />
      <section className={styles.section}>
        <Container>
          <div className={styles.tools}>
            <label className={styles.find}>
              <FontAwesomeIcon icon={faMagnifyingGlass} className={styles.findIcon} aria-hidden="true" />
              <span className={styles.srOnly}>Find a category</span>
              <input
                type="search"
                className={styles.input}
                placeholder="Find a category"
                value={text}
                onChange={(e) => setText(e.target.value)}
                autoComplete="off"
              />
            </label>
            {data && (
              <p className={styles.count} role="status">
                {text.trim() ? `${shown.length} of ${data.length} categories` : `${data.length} categories`}
              </p>
            )}
          </div>

          {isError ? (
            <StateCard role="alert" size="snug" message="We could not load the categories.">
              <Button icon={faRotateRight} onClick={() => refetch()}>
                Try again
              </Button>
            </StateCard>
          ) : (
            <ul className={styles.grid} aria-busy={isPending}>
              {isPending
                ? Array.from({ length: 12 }, (_, i) => (
                    <li key={i}>
                      <Skeleton height="6.5rem" radius="var(--radius-card)" />
                    </li>
                  ))
                : shown.map((item) => (
                    <li key={item.id}>
                      <Link to={`/c/${item.id}`} className={styles.card}>
                        <span className={styles.icon}>
                          <FontAwesomeIcon icon={categoryIcon(item.icon)} aria-hidden="true" />
                        </span>
                        <span className={styles.body}>
                          <span className={styles.name}>{item.name}</span>
                          {item.blurb ? <span className={styles.blurb}>{item.blurb}</span> : null}
                          <span className={styles.meta}>{plural(item.count)}</span>
                        </span>
                        <FontAwesomeIcon icon={faArrowRight} className={styles.arrow} aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
            </ul>
          )}

          {data && shown.length === 0 && (
            <StateCard size="snug" message={`No category matches "${text.trim()}".`}>
              <Button onClick={() => setText("")}>Show all categories</Button>
            </StateCard>
          )}

          <div className={styles.more}>
            <p>Cannot find yours?</p>
            <div className={styles.moreActions}>
              <Button as={Link} to="/suggest-a-business" size="sm" icon={faLightbulb}>
                Suggest a business
              </Button>
              <Button as={Link} to="/search" size="sm" variant="secondary" icon={faMagnifyingGlass}>
                Browse all businesses
              </Button>
            </div>
          </div>
        </Container>
      </section>
    </>
  );
}
