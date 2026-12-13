import sharp from "sharp";

export const PASSES = 8;

export async function measure(fn, runs = 5) {
  const times = [];
  for (let i = 0; i < runs; i += 1) {
    const start = performance.now();
    await fn();
    times.push(performance.now() - start);
  }
  const sorted = [...times].sort((a, b) => a - b);
  return { runs, medianMs: sorted[Math.floor(sorted.length / 2)], maxMs: sorted[sorted.length - 1] };
}

export const bigPhoto = (width = 4000, height = 3000) =>
  sharp({ create: { width, height, channels: 3, background: { r: 90, g: 120, b: 150 }, noise: { type: "gaussian", mean: 128, sigma: 30 } } })
    .jpeg({ quality: 85 })
    .toBuffer();

export async function latencyReport({ embed, runs = 5, photo = null, passes = PASSES }) {
  const input = photo ?? (await bigPhoto());
  const shrink = () => sharp(input).rotate().resize(512, 512, { fit: "inside" }).jpeg().toBuffer();
  const small = await shrink();
  const downscale = await measure(shrink, runs);
  const onePass = await measure(() => embed(small), runs);
  return { bytes: input.length, downscale, onePass, passes, estimateMs: downscale.medianMs + passes * onePass.medianMs };
}

export function formatLatency(report) {
  const ms = (n) => `${n.toFixed(0)} ms`;
  return [
    `latency on this computer, one ${(report.bytes / 1048576).toFixed(1)} MB 4000x3000 photo (a phone is slower: treat as a floor)`,
    `downscale to 512 px  median ${ms(report.downscale.medianMs)}   max ${ms(report.downscale.maxMs)}`,
    `one model pass       median ${ms(report.onePass.medianMs)}   max ${ms(report.onePass.maxMs)}`,
    `whole search (${report.passes} passes) about ${ms(report.estimateMs)}`
  ].join("\n");
}
