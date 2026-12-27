import {
  faArrowTrendUp, faBolt, faBoxOpen, faBoxesStacked, faBullhorn, faCartShopping, faCertificate, faChartLine, faCircleQuestion, faClipboardCheck, faClockRotateLeft, faComments, faCreditCard, faFileLines, faFileSignature, faGaugeHigh, faGear, faHourglassHalf, faInbox, faLink, faListCheck, faMagnifyingGlassChart, faPenToSquare, faRobot, faRuler, faShapes, faShieldHalved, faSitemap, faStore, faTableCellsLarge, faTags, faUserCheck,
} from "@fortawesome/free-solid-svg-icons";

// The navigation, as data. The sidebar lists the sections; a section with more than one page shows them as a
// row of links under the header. Every page keeps its own URL.
export const navSections = [
  {
    label: "Home",
    icon: faGaugeHigh,
    pages: [{ tileIcon: faGaugeHigh, label: "Command center", to: "/admin", end: true, hint: "items need your attention" }],
  },
  {
    label: "Sellers",
    icon: faStore,
    pages: [
      { tileIcon: faFileSignature, label: "Applications", to: "/admin/applications", permission: "applications.view", hint: "applications waiting for a decision" },
      { tileIcon: faStore, label: "Businesses", to: "/admin/businesses", permission: "businesses.view", hint: "sellers expiring within 7 days or in grace" },
      { tileIcon: faUserCheck, label: "Approvals", to: "/admin/approvals", permission: "approvals.view", hint: "seller change requests waiting" },
      { tileIcon: faHourglassHalf, label: "Expiry radar", to: "/admin/expiry-radar", permission: "expiry.view" },
    ],
  },
  {
    label: "Moderation",
    icon: faShieldHalved,
    pages: [
      { tileIcon: faShieldHalved, label: "Moderation", to: "/admin/moderation", permission: "moderation.view", hint: "open flags and reports" },
    ],
  },
  {
    label: "Money",
    icon: faCreditCard,
    pages: [
      { tileIcon: faCreditCard, label: "Payments", to: "/admin/payments", permission: "payments.view", hint: "payments to confirm" },
      { tileIcon: faTags, label: "Plans", to: "/admin/plans", permission: "plans.view" },
    ],
  },
  {
    label: "Messaging",
    icon: faComments,
    pages: [
      { tileIcon: faComments, label: "Messages", to: "/admin/messages", permission: "messages.view", hint: "unread messages from sellers" },
      { tileIcon: faBullhorn, label: "Broadcasts", to: "/admin/broadcasts", permission: "messages.view" },
      { tileIcon: faRobot, label: "Automation", to: "/admin/automation", permission: "automation.view" },
    ],
  },
  {
    label: "Catalogue",
    icon: faBoxesStacked,
    pages: [
      { tileIcon: faShapes, label: "Product types", to: "/admin/product-types", permission: "producttypes.view" },
      { tileIcon: faListCheck, label: "Spec rules", to: "/admin/spec-rules", permission: "specrules.view" },
      { tileIcon: faRuler, label: "Size charts", to: "/admin/size-charts", permission: "sizecharts.view" },
      { tileIcon: faTableCellsLarge, label: "Categories", to: "/admin/categories", permission: "plans.view" },
      { tileIcon: faSitemap, label: "Departments", to: "/admin/departments", permission: "producttypes.view" },
      { tileIcon: faClipboardCheck, label: "Readiness", to: "/admin/readiness", permission: "plans.view" },
      { tileIcon: faBoxOpen, label: "Kits", to: "/admin/kits", permission: "producttypes.view" },
    ],
  },
  {
    label: "Item requests",
    icon: faInbox,
    pages: [
      { tileIcon: faInbox, label: "Type requests", to: "/admin/type-requests", permission: "producttypes.view", hint: "type requests from sellers" },
      { tileIcon: faCircleQuestion, label: "Needs a type", to: "/admin/needs-type", permission: "producttypes.view", hint: "live items with no product type" },
      { tileIcon: faPenToSquare, label: "Open values", to: "/admin/open-values", permission: "values.view" },
    ],
  },
  {
    label: "Storefront",
    icon: faCartShopping,
    pages: [
      { tileIcon: faBolt, label: "Flash sales", to: "/admin/flash-sales", permission: "flash.view" },
      { tileIcon: faCertificate, label: "Official stores", to: "/admin/official-stores", permission: "producttypes.view", hint: "brand owners' official label" },
      { tileIcon: faArrowTrendUp, label: "Trending", to: "/admin/trending", permission: "trending.view", hint: "popular and rising searches" },
      { tileIcon: faMagnifyingGlassChart, label: "Demand", to: "/admin/demand", permission: "plans.view" },
      { tileIcon: faLink, label: "Relations", to: "/admin/relations", permission: "producttypes.view", hint: "related products" },
    ],
  },
  {
    label: "Reports",
    icon: faChartLine,
    pages: [
      { tileIcon: faChartLine, label: "Analytics", to: "/admin/analytics", permission: "analytics.view" },
      { tileIcon: faClockRotateLeft, label: "Audit log", to: "/admin/audit", permission: "audit.view" },
    ],
  },
  {
    label: "System",
    icon: faGear,
    pages: [
      { tileIcon: faGear, label: "Settings", to: "/admin/settings", permission: "settings.view" },
      { tileIcon: faFileLines, label: "Content", to: "/admin/content", permission: "content.view" },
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
