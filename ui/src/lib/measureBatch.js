const jobs = new Map();
const watchers = new Map();
let frame = 0;
let observer = null;

const flush = () => {
  frame = 0;
  const batch = [...jobs.values()];
  jobs.clear();
  const reads = batch.map((job) => job.read());
  batch.forEach((job, i) => job.write(reads[i]));
};

export function queueMeasure(owner, read, write) {
  jobs.set(owner, { read, write });
  if (!frame) frame = requestAnimationFrame(flush);
}

export function cancelMeasure(owner) {
  jobs.delete(owner);
}

export function watchSize(element, onChange) {
  if (typeof ResizeObserver === "undefined") return () => {};
  observer ??= new ResizeObserver((entries) => entries.forEach((entry) => watchers.get(entry.target)?.()));
  watchers.set(element, onChange);
  observer.observe(element);
  return () => {
    watchers.delete(element);
    observer.unobserve(element);
  };
}
