// The language and region to ask the database for. Nothing here names a country: it reads the page language the app set, or the browser's,
// so "sw-KE" asks for Swahili for Kenya, "en" asks for English everywhere, and the database falls back from there.
export function contentLocale(env = typeof document !== "undefined" ? { lang: document.documentElement?.lang, nav: typeof navigator !== "undefined" ? navigator.language : "" } : {}) {
  const tag = String(env.lang || env.nav || "").trim();
  const [language, ...rest] = tag.split("-");
  const region = rest.find((part) => /^[A-Za-z]{2}$/.test(part));
  return { locale: /^[A-Za-z]{2,3}$/.test(language) ? language.toLowerCase() : "", region: region ? region.toUpperCase() : "" };
}
