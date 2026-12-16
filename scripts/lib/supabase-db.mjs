import { createClient } from "@supabase/supabase-js";

const RETRY_STATUS = new Set([502, 503, 504, 522, 524]);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function retryingFetch({ fetcher = (...args) => fetch(...args), tries = 5, delayMs = 600, sleep = wait, log = (line) => console.warn(line) } = {}) {
  return async (input, init) => {
    let last;
    for (let attempt = 1; attempt <= tries; attempt += 1) {
      try {
        const res = await fetcher(input, init);
        if (!RETRY_STATUS.has(res.status) || attempt === tries) return res;
        last = new Error(`http ${res.status}`);
      } catch (error) {
        last = error;
        if (attempt === tries) break;
      }
      const cause = last?.cause?.code ?? last?.cause?.message ?? last?.message;
      log(`network hiccup (${cause}), retry ${attempt} of ${tries - 1}`);
      await sleep(delayMs * 2 ** (attempt - 1));
    }
    throw last;
  };
}

export const createDb = (url, key, options = {}) => createClient(url, key, { auth: { persistSession: false }, global: { fetch: retryingFetch(options) } });
