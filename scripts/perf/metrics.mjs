// The arithmetic behind the report, kept apart so it can be tested.

/** A request is serial when it started only after another one in the list had finished. */
export const serialCount = (requests) => {
  const firstEnd = Math.min(...requests.map((r) => r.end));
  return requests.filter((r) => r.start >= firstEnd).length;
};

/** The longest run of requests that waited for each other: 1 means everything went out together. */
export const serialHops = (requests) => {
  const done = [];
  for (const r of [...requests].sort((a, b) => a.start - b.start)) {
    const depth = 1 + Math.max(0, ...done.filter((d) => d.end <= r.start).map((d) => d.depth));
    done.push({ end: r.end, depth });
  }
  return Math.max(0, ...done.map((d) => d.depth));
};

export const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};
