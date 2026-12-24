import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCamera, faCropSimple } from "@fortawesome/free-solid-svg-icons";
import { Container } from "@epicmkt/ui";
import { embedBatch, embedImageStaged } from "../lib/imageEmbed.js";
import { useImageQuery } from "../lib/imageQuery.js";
import { BEST_MARGIN, STRONG, searchByImage, warmCatalog } from "../api/products/imageSearch.js";
import { arrange, filterByType, pickBest, typeGroups } from "../lib/imageResults.js";
import { layoutOf, newSearchId, sendFeedback } from "../lib/imageFeedback.js";
import { usePageTitle } from "../hooks/usePageTitle.js";
import { useNoindex } from "../hooks/useRouteSeo.js";
import ResultRow from "../components/search/ResultRow.jsx";
import ImageSearchDialog from "../components/search/ImageSearchDialog.jsx";
import results from "../components/search/ProductSearch.module.css";
import styles from "./ImageSearch.module.css";

const MIN_BOX = 0.08;

function useCrop() {
  const [crop, setCrop] = useState(null);
  const [draft, setDraft] = useState(null);
  const [on, setOn] = useState(false);
  const start = useRef(null);
  const point = (event, el) => {
    const r = el.getBoundingClientRect();
    return { x: Math.min(Math.max((event.clientX - r.left) / r.width, 0), 1), y: Math.min(Math.max((event.clientY - r.top) / r.height, 0), 1) };
  };
  const box = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
  const handlers = on
    ? {
        onPointerDown: (event) => {
          event.currentTarget.setPointerCapture?.(event.pointerId);
          start.current = point(event, event.currentTarget);
          setDraft(box(start.current, start.current));
        },
        onPointerMove: (event) => {
          if (start.current) setDraft(box(start.current, point(event, event.currentTarget)));
        },
        onPointerUp: (event) => {
          if (!start.current) return;
          const next = box(start.current, point(event, event.currentTarget));
          start.current = null;
          setDraft(null);
          if (next.w >= MIN_BOX && next.h >= MIN_BOX) {
            setCrop(next);
            setOn(false);
          }
        }
      }
    : {};
  return { crop, draft, on, setOn, setCrop, handlers };
}

export default function ImageSearch() {
  usePageTitle("Search by image");
  useNoindex(true);
  const navigate = useNavigate();
  const { file, url, token, setFile } = useImageQuery();
  const [pick, setPick] = useState(false);
  const [progress, setProgress] = useState(null);
  const { crop, draft, on, setOn, setCrop, handlers } = useCrop();
  const [typeId, setTypeId] = useState(null);
  const [refined, setRefined] = useState(null);
  const [refining, setRefining] = useState(null);
  const runKey = `${token}|${JSON.stringify(crop)}`;

  useEffect(() => {
    setCrop(null);
  }, [token]);

  useEffect(() => {
    setTypeId(null);
  }, [token, crop]);

  const query = useQuery({
    queryKey: ["image-search", token, crop],
    enabled: Boolean(file),
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
    queryFn: async () => {
      warmCatalog();
      try {
        const { embedding, colors, refine } = await embedImageStaged(file, { crop, batch: embedBatch, onProgress: (p) => setProgress(Math.round(p)) });
        setProgress(null);
        const first = await searchByImage(embedding, { colors });
        if (crop || pickBest(first.products, { strong: STRONG, margin: BEST_MARGIN })) return first;
        setRefining(runKey);
        refine()
          .then((more) => searchByImage(more.embedding, { crops: more.crops, colors }))
          .then((data) => setRefined({ key: runKey, data }))
          .catch(() => {})
          .finally(() => setRefining((k) => (k === runKey ? null : k)));
        return first;
      } finally {
        setProgress(null);
      }
    }
  });

  const data = refined?.key === runKey ? refined.data : query.data;
  const found = data?.products ?? [];
  const { lead, open, restricted } = arrange(found, { strong: STRONG, margin: BEST_MARGIN, catalog: data?.catalog ?? null });
  const groups = lead ? [] : typeGroups(open);
  const products = lead ? open : filterByType(open, groups.length ? typeId : null);
  const close = products.filter((p) => p.similarity >= STRONG);
  const similar = products.filter((p) => p.similarity < STRONG);
  const shown = draft ?? crop;
  const searchId = useMemo(() => (query.data ? newSearchId() : null), [query.data]);
  const layout = layoutOf({ lead, groups });
  const first = lead?.best ?? close[0] ?? similar[0] ?? restricted[0] ?? null;
  const reported = useRef(null);
  useEffect(() => {
    if (!searchId || !first || query.data?.demo || refining === runKey || reported.current === searchId) return;
    reported.current = searchId;
    sendFeedback({ searchId, event: "shown", rank: 1, layout, item: first });
  }, [searchId, first, layout, query.data, refining, runKey]);
  const opened = (item, rank) => sendFeedback({ searchId, event: "open", rank, layout, item });
  const message = query.error?.code ? query.error.message : "Image search could not be completed. Check your connection and try again.";

  return (
    <Container className={styles.page}>
      {(pick || !file) && (
        <div className={styles.picker}>
          <ImageSearchDialog
            open={pick || !file}
            onClose={() => (file ? setPick(false) : navigate(-1))}
            onPick={(next) => {
              setFile(next);
              setPick(false);
            }}
          />
        </div>
      )}
      {file && (
        <>
          <aside className={styles.side} aria-label="Your photo">
            <div className={styles.photo} data-crop={on ? "" : undefined} {...handlers}>
              <img src={url} alt="The photo you searched with" className={styles.img} draggable={false} />
              {shown && <span className={styles.box} style={{ left: `${shown.x * 100}%`, top: `${shown.y * 100}%`, width: `${shown.w * 100}%`, height: `${shown.h * 100}%` }} />}
            </div>
            <div className={styles.tools}>
              <button type="button" className={styles.tool} aria-pressed={on} onClick={() => setOn(!on)}>
                <FontAwesomeIcon icon={faCropSimple} aria-hidden="true" /> {on ? "Drag over the item" : "Focus on part of it"}
              </button>
              {crop && (
                <button type="button" className={styles.tool} onClick={() => setCrop(null)}>Whole photo</button>
              )}
              <button type="button" className={styles.tool} onClick={() => setPick(true)}>
                <FontAwesomeIcon icon={faCamera} aria-hidden="true" /> New photo
              </button>
            </div>
          </aside>

          <section className={styles.main} aria-label="Image search results" aria-busy={query.isFetching}>
            {query.isFetching ? (
              <div className={styles.status} role="status">
                <p className={styles.statusTitle}>{progress !== null && progress < 100 ? "Getting image search ready" : "Finding similar items"}</p>
                {progress !== null && progress < 100 && (
                  <div className={styles.bar} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
                    <span style={{ width: `${progress}%` }} />
                  </div>
                )}
                {progress !== null && progress < 100 && <p className={styles.statusNote}>This takes a moment the first time on this device.</p>}
              </div>
            ) : query.isError ? (
              <div className={styles.status} role="alert">
                <p className={styles.statusTitle}>{message}</p>
                <button type="button" className={styles.retry} onClick={() => query.refetch()}>Try again</button>
              </div>
            ) : query.data?.demo ? (
              <div className={styles.status}>
                <p className={styles.statusTitle}>Image search runs on the live catalogue.</p>
              </div>
            ) : !found.length ? (
              <div className={styles.status}>
                <p className={styles.statusTitle}>No matching products</p>
                <p className={styles.statusNote}>Try a clearer photo with the item in the middle, or focus on part of it.</p>
              </div>
            ) : (
              <div className={results.results}>
                {lead && (
                  <>
                    <h2 className={results.resultsTitle}>Best match</h2>
                    <ol className={styles.grid}>
                      <ResultRow compact item={lead.best} position={1} onOpen={opened} />
                    </ol>
                    {products.length > 0 && <h2 className={`${results.resultsTitle} ${styles.second}`}>More like this</h2>}
                    {products.length > 0 && (
                      <ol className={styles.grid}>
                        {products.map((item, i) => <ResultRow compact key={item.id} item={item} position={i + 2} onOpen={opened} />)}
                      </ol>
                    )}
                  </>
                )}
                {groups.length > 0 && (
                  <nav className={results.tabs} aria-label="Filter by type">
                    <button type="button" className={typeId ? results.tab : results.tabOn} aria-pressed={!typeId} onClick={() => setTypeId(null)}>
                      All <span className={results.tabCount}>{open.length}</span>
                    </button>
                    {groups.map((g) => (
                      <button key={g.id} type="button" className={typeId === g.id ? results.tabOn : results.tab} aria-pressed={typeId === g.id} onClick={() => setTypeId(g.id)}>
                        {g.name} <span className={results.tabCount}>{g.count}</span>
                      </button>
                    ))}
                  </nav>
                )}
                {!lead && close.length > 0 && (
                  <>
                    <h2 className={results.resultsTitle}>Closest matches</h2>
                    <ol className={styles.grid}>
                      {close.map((item, i) => <ResultRow compact key={item.id} item={item} position={i + 1} onOpen={opened} />)}
                    </ol>
                  </>
                )}
                {!lead && similar.length > 0 && (
                  <>
                    <h2 className={`${results.resultsTitle} ${styles.second}`}>{close.length ? "Similar items" : "Similar items we found"}</h2>
                    <ol className={styles.grid}>
                      {similar.map((item, i) => <ResultRow compact key={item.id} item={item} position={close.length + i + 1} onOpen={opened} />)}
                    </ol>
                  </>
                )}
                {restricted.length > 0 && (
                  <>
                    <h2 className={`${results.resultsTitle} ${styles.second}`}>Similar</h2>
                    <p className={styles.statusNote}>These look similar to your photo. Check the product name and strength before you buy.</p>
                    <ol className={styles.grid}>
                      {restricted.map((item, i) => <ResultRow compact key={item.id} item={item} position={open.length + (lead ? 1 : 0) + i + 1} onOpen={opened} />)}
                    </ol>
                  </>
                )}
              </div>
            )}
          </section>
        </>
      )}
    </Container>
  );
}
