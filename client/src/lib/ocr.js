let loading = null;

async function openWorker(load) {
  const lib = await load();
  const create = lib.createWorker ?? lib.default?.createWorker;
  return create("eng");
}

export async function readText(source, { load = () => import("tesseract.js"), timeoutMs = 20000 } = {}) {
  if (!source) return "";
  loading ??= openWorker(load);
  let worker;
  try {
    worker = await loading;
  } catch (error) {
    loading = null;
    throw error;
  }
  const timer = new Promise((_, reject) => setTimeout(() => reject(new Error("ocr_timeout")), timeoutMs));
  const { data } = await Promise.race([worker.recognize(source), timer]);
  return typeof data?.text === "string" ? data.text : "";
}

export function resetOcr() {
  const current = loading;
  loading = null;
  current?.then((w) => w.terminate?.()).catch(() => {});
}
