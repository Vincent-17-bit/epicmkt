import {
  faBolt, faBullhorn, faChartLine, faClockRotateLeft, faComments, faCreditCard, faFileSignature, faGaugeHigh,
  faGear, faGears, faHourglassHalf, faLayerGroup, faShieldHalved, faSitemap, faCartShopping, faStore, faUserCheck,
} from "@fortawesome/free-solid-svg-icons";

import { faArrowTrendUp, faInbox, faBoxArchive, faMagnifyingGlassChart, faBoxesStacked, faClipboardCheck, faListCheck, faRulerCombined, faTags, faFileLines } from "@fortawesome/free-solid-svg-icons";

// The navigation, as data. The sidebar lists the sections; a section with more than one page shows them as a
// row of links under the header. Every page keeps its own URL.
export const navSections = [
  {
    label: "Home",
    icon: faGaugeHigh,
    pages: [{ label: "Command center", to: "/admin", end: true, hint: "items need your attention" }],
  },
  {
    label: "Sellers",
    icon: faStore,
    pages: [
      { label: "Applications", to: "/admin/applications", permission: "applications.view", hint: "applications waiting for a decision" },
      { label: "Businesses", to: "/admin/businesses", permission: "businesses.view", hint: "sellers expiring within 7 days or in grace" },
      { label: "Approvals", to: "/admin/approvals", permission: "approvals.view", hint: "seller change requests waiting" },
      { label: "Expiry radar", to: "/admin/expiry-radar", permission: "expiry.view" },
    ],
  },
  {
    label: "Moderation",
    icon: faShieldHalved,
    pages: [
      { label: "Moderation", to: "/admin/moderation", permission: "moderation.view", hint: "open flags and reports" },
    ],
  },
  {
    label: "Money",
    icon: faCreditCard,
    pages: [
      { label: "Payments", to: "/admin/payments", permission: "payments.view", hint: "payments to confirm" },
      { label: "Plans", to: "/admin/plans", permission: "plans.view" },
    ],
  },
  {
    label: "Messaging",
    icon: faComments,
    pages: [
      { label: "Messages", to: "/admin/messages", permission: "messages.view", hint: "unread messages from sellers" },
      { label: "Broadcasts", to: "/admin/broadcasts", permission: "messages.view" },
      { label: "Automation", to: "/admin/automation", permission: "automation.view" },
    ],
  },
  {
    label: "Catalogue",
    icon: faBoxesStacked,
    pages: [
      { label: "Product types", to: "/admin/product-types", permission: "producttypes.view" },
      { label: "Spec rules", to: "/admin/spec-rules", permission: "specrules.view" },
      { label: "Size charts", to: "/admin/size-charts", permission: "sizecharts.view" },
      { label: "Categories", to: "/admin/categories", permission: "plans.view" },
      { label: "Departments", to: "/admin/departments", permission: "producttypes.view" },
      { label: "Readiness", to: "/admin/readiness", permission: "plans.view" },
      { label: "Kits", to: "/admin/kits", permission: "producttypes.view" },
    ],
  },
  {
    label: "Item requests",
    icon: faInbox,
    pages: [
      { label: "Type requests", to: "/admin/type-requests", permission: "producttypes.view", hint: "type requests from sellers" },
      { label: "Needs a type", to: "/admin/needs-type", permission: "producttypes.view", hint: "live items with no product type" },
      { label: "Open values", to: "/admin/open-values", permission: "values.view" },
    ],
  },
  {
    label: "Storefront",
    icon: faCartShopping,
    pages: [
      { label: "Flash sales", to: "/admin/flash-sales", permission: "flash.view" },
      { label: "Official stores", to: "/admin/official-stores", permission: "producttypes.view", hint: "brand owners' official label" },
      { label: "Trending", to: "/admin/trending", permission: "trending.view", hint: "popular and rising searches" },
      { label: "Demand", to: "/admin/demand", permission: "plans.view" },
      { label: "Relations", to: "/admin/relations", permission: "producttypes.view", hint: "related products" },
    ],
  },
  {
    label: "Reports",
    icon: faChartLine,
    pages: [
      { label: "Analytics", to: "/admin/analytics", permission: "analytics.view" },
      { label: "Audit log", to: "/admin/audit", permission: "audit.view" },
    ],
  },
  {
    label: "System",
    icon: faGear,
    pages: [
      { label: "Settings", to: "/admin/settings", permission: "settings.view" },
      { label: "Content", to: "/admin/content", permission: "content.view" },
    ],
  },
];

// The same pages as { label, items } groups, for breadcrumbs and shortcuts. A one-page section has no group label,
// so its trail does not repeat the page name.
export const navGroups = navSections.map((section) => ({
  label: section.pages.length > 1 ? section.label : undefined,
  items: section.pages.map((page) => ({ icon: section.icon, ...page })),
}));

// Shown in the mobile tab bar (by section label). Everything else is under "More".
export const tabSections = ["Home", "Sellers", "Money", "Messaging"];
