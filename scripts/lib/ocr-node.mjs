export async function createOcr({ deps } = {}) {
  const lib = deps ?? (await import("tesseract.js"));
  const create = lib.createWorker ?? lib.default?.createWorker;
  const worker = await create("eng");
  return {
    async read(buffer) {
      const { data } = await worker.recognize(buffer);
      return typeof data?.text === "string" ? data.text : "";
    },
    close: () => worker.terminate?.()
  };
}

export async function readAll(photos, { download, ocr, limit = 150, log = () => {} }) {
  const text = new Map();
  let failed = 0;
  for (const photo of photos.slice(0, limit)) {
    try {
      text.set(photo.path, await ocr.read(await download(photo.url)));
    } catch (error) {
      failed += 1;
      log(`skip ${photo.path}: ${error.message}`);
    }
  }
  return { text, failed };
}
