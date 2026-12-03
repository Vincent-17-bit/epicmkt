const env = import.meta.env;

// The same values the client site footer shows. Set VITE_CONTACT_* to match the client's.
export const site = {
  email: env.VITE_CONTACT_EMAIL || "",
  phone: env.VITE_CONTACT_PHONE || "",
  whatsapp: env.VITE_CONTACT_WHATSAPP || "",
  town: env.VITE_CONTACT_TOWN || "",
  supportHours: env.VITE_SUPPORT_HOURS || "",
  url: (env.VITE_SITE_URL || "").replace(/\/+$/, "")
};
