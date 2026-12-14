import { routes } from "./routes.js";

// What search results should say about each fixed page. Store, item and category pages write their own from the data.
export const PAGE_DESCRIPTIONS = {
  "/flash": "Flash sales from local businesses near you. See the deals running right now and how long each one lasts.",
  "/offers": "Deals and discounts from local businesses near you.",
  "/featured": "Featured local businesses near you: barbershops, chemists, gyms, agrovets and more.",
  "/about": "EpicMKT is a worldwide directory of local businesses. Find what you need nearby, then call, WhatsApp or get directions in one tap.",
  "/contact": "Questions about a listing, feedback, or want your business listed? Contact the EpicMKT team.",
  [routes.help]: "Get help with EpicMKT: answers to common questions, how it works, reporting a problem and suggesting a business.",
  [routes.faq]: "Answers to common questions about finding businesses on EpicMKT and listing your own.",
  [routes.howItWorks]: "How EpicMKT works for shoppers and businesses worldwide: search, contact the business directly, and how listing and payment work.",
  [routes.reportProblem]: "Report a wrong, closed or misleading listing on EpicMKT. See the reasons you can choose and what happens after you report.",
  [routes.suggestBusiness]: "Know a local business that is not on EpicMKT? Suggest it and we will look into adding it.",
  [routes.sell]: "List your business on EpicMKT and get found by customers nearby, in any country. No commission. Compare plans and start today.",
  [routes.pricing]: "Simple monthly pricing for listing your business on EpicMKT. Compare Standard and Premium, see the price for your type of business and ask for the plans PDF.",
  [routes.sellerGuide]: "How to list your business on EpicMKT: what to prepare, how to apply, how payment works and how to build your page.",
  "/privacy": "How EpicMKT handles your personal data and your rights under the data-protection laws that apply to you, including the GDPR.",
  "/terms": "The terms for using EpicMKT, including what EpicMKT does and does not do, governing law and your local consumer rights.",
  "/cookies": "How EpicMKT uses cookies and storage on your device, and how you can control them."
};

// Pages that should not appear in search results: results of a search, private or transient screens, redirects.
const exactly = (path) => new RegExp(`^${path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);
export const NOINDEX_PATTERNS = [/^\/search$/, /^\/saved$/, /^\/offline$/, /^\/s\/.+/, exactly(routes.applyStatus)];

export const isNoindexPath = (pathname) => NOINDEX_PATTERNS.some((re) => re.test(pathname));
