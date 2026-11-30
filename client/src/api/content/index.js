const adapter = () => (import.meta.env.VITE_SUPABASE_URL ? import("./live.js") : import("./mock.js"));

// The current Terms or Privacy text for a language and region, or null when the database has none (the page then shows its built-in text).
export const getLegalDoc = async (...args) => (await adapter()).getLegalDoc(...args);
// The published FAQ groups for a language and region, or null.
export const getSiteFaqs = async (...args) => (await adapter()).getSiteFaqs(...args);
