// Who may do what in the admin app.
//
// This mirrors what the database and the edge functions enforce today:
//   - row-level security and has_role() in supabase/migrations/0008_admin.sql, 0013, 0015 and 0016
//   - the role lists in the admin edge functions (admin-export, admin-message, ...)
// The database and the functions are the real gate. This table only decides what the screen shows, hides or
// disables, and the sentence that explains why. If the two ever disagree, the database wins.
//
// The owner passes every check, exactly like has_role() in SQL and requireAdmin() in TypeScript.

export const ROLES = ["owner", "reviewer", "finance", "support"];

export const ROLE_LABELS = { owner: "Owner", reviewer: "Reviewer", finance: "Finance", support: "Support" };
const ROLE_PLURALS = { owner: "Owners", reviewer: "Reviewers", finance: "Finance admins", support: "Support admins" };

const ANY = ["reviewer", "finance", "support"]; // any admin; the owner is always implied

export const ACTIONS = {
  "applications.view": { label: "open applications", roles: ["reviewer"] },
  "applications.decide": { label: "approve, reject or return applications", roles: ["reviewer"] },
  "documents.view": { label: "open application documents", roles: ["reviewer"] },
  "businesses.view": { label: "see businesses", roles: ANY },
  "businesses.visibility": { label: "hide or show a business", roles: ["reviewer", "support"] },
  "businesses.bulk": { label: "suspend, tag, feature, message or export businesses in bulk", roles: ["reviewer", "support"] },
  "businesses.export": { label: "download business details", roles: ["support"] },
  "businesses.contact_history_delete": { label: "delete a business's old phone numbers and emails from its history", roles: [] },
  "sellers.resend_login": { label: "resend a seller's login with a new temporary password", roles: [] },
  "sellers.open_site": { label: "open a seller's site and manage it as that seller", roles: [] },
  "businesses.extend": { label: "extend subscriptions", roles: ["finance"] },
  "payments.view": { label: "see payments", roles: ANY },
  "payments.confirm": { label: "confirm, reject or assign payments", roles: ["finance"] },
  "moderation.view": { label: "see flags and reports", roles: ["reviewer", "support"] },
  "moderation.resolve": { label: "resolve flags and reports", roles: ["reviewer", "support"] },
  "approvals.view": { label: "see seller change requests", roles: ["reviewer"] },
  "approvals.decide": { label: "approve or reject seller change requests", roles: ["reviewer"] },
  "expiry.view": { label: "see the expiry radar", roles: ANY },
  "messages.view": { label: "see seller messages", roles: ["reviewer", "support"] },
  "messages.send": { label: "message sellers", roles: ["reviewer", "support"] },
  "messages.delete": { label: "delete messages and conversations", roles: ["reviewer", "support"] },
  "automation.view": { label: "see the automation status", roles: ANY },
  "automation.manage": { label: "pause or run automation jobs", roles: [] },
  "plans.view": { label: "see plans and prices", roles: ANY },
  "plans.edit": { label: "change plan prices and benefits", roles: ["finance"] },
  "analytics.view": { label: "see analytics", roles: ANY },
  "flash.view": { label: "see flash sales", roles: ["reviewer", "support"] },
  "flash.end": { label: "end a flash sale", roles: ["reviewer", "support"] },
  // Trending (migration 0146). Mirrors has_role(array['reviewer', 'support']) in admin_trending_overview(), admin_trending_hide/unhide() and
  // admin_synonym_set/remove(); the owner is implied. (Pinning was removed in 0153: the ranking is the system's alone.)
  "trending.view": { label: "see what is trending", roles: ["reviewer", "support"] },
  "trending.manage": { label: "hide a trending word and edit synonyms", roles: ["reviewer", "support"] },
  "activity.view": { label: "see the live activity feed", roles: ["reviewer"] },
  // Mirrors has_role(array['reviewer']) in admin_delete_activity() (migration 0059); the owner is implied.
  "activity.manage": { label: "delete or clear items in the live activity feed", roles: ["reviewer"] },
  "audit.view": { label: "read the audit log", roles: ANY },
  "catalogue.edit": { label: "edit categories, plans and content", roles: [] },
  // Content editor (migration 0170). Mirrors has_role(array['owner']) in the admin_legal_*, admin_faq* and admin_support_* functions: the owner only.
  "content.view": { label: "see the legal documents, FAQs and support contacts", roles: [] },
  "content.edit": { label: "edit the legal documents, FAQs and support contacts", roles: [] },
  "settings.view": { label: "open settings", roles: [] },
  "settings.edit": { label: "change settings", roles: [] },
  "admins.manage": { label: "manage admin accounts", roles: [] },
  "security.view": { label: "see your sessions", roles: ANY },
  // A18. Mirrors has_role(array['reviewer']) in the admin_*_option_value functions (migration 0090); the owner is implied.
  "values.view": { label: "see the open values dictionary", roles: ["reviewer"] },
  "values.review": { label: "approve, rename or merge dictionary values", roles: ["reviewer"] },
  // Sizes 1.9. Mirrors has_role(array['owner']) in admin_save_size_chart, admin_delete_size_chart and admin_save_shoe_conversion (migration 0093): the owner only.
  "sizecharts.view": { label: "see the size charts and the shoe conversion table", roles: ["reviewer", "support"] },
  "sizecharts.edit": { label: "change size charts and the shoe conversion table", roles: [] },
  "specrules.view": { label: "see the spec rules of each product type", roles: ["reviewer", "support"] },
  "specrules.edit": { label: "change the spec rules of each product type", roles: [] },
  "producttypes.view": { label: "see the product types and their options", roles: ["reviewer", "support"] },
  "producttypes.edit": { label: "create and change product types and their options", roles: [] },
};

export function isRole(role) {
  return ROLES.includes(role);
}

/** Fails closed: an unknown role or an unknown action is never allowed. */
export function roleCan(role, action) {
  const rule = ACTIONS[action];
  if (!rule || !isRole(role)) return false;
  return role === "owner" || rule.roles.includes(role);
}

function listRoles(roles) {
  const names = ["owner", ...roles].map((r) => ROLE_PLURALS[r]);
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** The sentence shown next to a hidden or disabled action. Returns "" when the action is allowed. */
export function explain(role, action) {
  if (roleCan(role, action)) return "";
  const rule = ACTIONS[action];
  if (!rule) return "This action is not available.";
  const who = isRole(role) ? `You are signed in as ${ROLE_LABELS[role]}.` : "Your account has no admin role.";
  return `Only ${listRoles(rule.roles)} can ${rule.label}. ${who}`;
}
