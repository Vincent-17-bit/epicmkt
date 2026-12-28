import {
  faBolt, faBoxesStacked, faBullhorn, faCartShopping, faChartLine, faComments, faCreditCard, faFileLines, faFileSignature, faGaugeHigh, faGear, faInbox, faShapes, faShieldHalved, faStore, faTableCellsLarge,
} from "@fortawesome/free-solid-svg-icons";

// The navigation, as data. The sidebar lists the sections; a section with more than one page shows them as a
// row of links under the header. A page that brings related screens together lists them as `views`, shown as a
// second row of buttons. Every view keeps its own URL and its own permission; a page shows if any view does.
const page = (tileIcon, label, views) => ({ tileIcon, label, views });
const view = (label, to, permission, hint) => ({ label, to, permission, hint });

export const navSections = [
  {
    label: "Home",
    icon: faGaugeHigh,
    pages: [page(faGaugeHigh, "Command center", [{ ...view("Command center", "/admin", undefined, "items need your attention"), end: true }])],
  },
  {
    label: "Sellers",
    icon: faStore,
    pages: [
      page(faFileSignature, "Applications", [view("Applications", "/admin/applications", "applications.view", "applications waiting for a decision")]),
      page(faStore, "Businesses", [
        view("Directory", "/admin/businesses", "businesses.view", "sellers expiring within 7 days or in grace"),
        view("Renewals", "/admin/expiry-radar", "expiry.view"),
        view("Official stores", "/admin/official-stores", "producttypes.view"),
      ]),
      page(faShieldHalved, "Reviews", [
        view("Reports", "/admin/moderation", "moderation.view", "open flags and reports"),
        view("Seller changes", "/admin/approvals", "approvals.view", "seller change requests waiting"),
      ]),
    ],
  },
  {
    label: "Money",
    icon: faCreditCard,
    pages: [
      page(faCreditCard, "Payments", [
        view("Payments", "/admin/payments", "payments.view", "payments to confirm"),
        view("Plans", "/admin/plans", "plans.view"),
      ]),
    ],
  },
  {
    label: "Messaging",
    icon: faComments,
    pages: [
      page(faComments, "Messages", [view("Messages", "/admin/messages", "messages.view", "unread messages from sellers")]),
      page(faBullhorn, "Broadcasts", [view("Broadcasts", "/admin/broadcasts", "messages.view")]),
    ],
  },
  {
    label: "Catalogue",
    icon: faBoxesStacked,
    pages: [
      page(faShapes, "Product types", [
        view("Types", "/admin/product-types", "producttypes.view"),
        view("Spec rules", "/admin/spec-rules", "specrules.view"),
        view("Size charts", "/admin/size-charts", "sizecharts.view"),
        view("Departments", "/admin/departments", "producttypes.view"),
        view("Related items", "/admin/relations", "producttypes.view"),
      ]),
      page(faTableCellsLarge, "Categories", [
        view("Categories", "/admin/categories", "plans.view"),
        view("Readiness", "/admin/readiness", "plans.view"),
      ]),
      page(faInbox, "Requests", [
        view("Type requests", "/admin/type-requests", "producttypes.view", "type requests from sellers"),
        view("Needs a type", "/admin/needs-type", "producttypes.view", "live items with no product type"),
        view("New values", "/admin/open-values", "values.view"),
      ]),
    ],
  },
  {
    label: "Storefront",
    icon: faCartShopping,
    pages: [
      page(faBolt, "Flash sales", [view("Flash sales", "/admin/flash-sales", "flash.view")]),
      page(faChartLine, "Insights", [
        view("Analytics", "/admin/analytics", "analytics.view"),
        view("Trending", "/admin/trending", "trending.view", "popular and rising searches"),
        view("Demand", "/admin/demand", "plans.view"),
      ]),
    ],
  },
  {
    label: "System",
    icon: faGear,
    pages: [
      page(faGear, "Settings", [
        view("General", "/admin/settings", "settings.view"),
        view("Automation", "/admin/automation", "automation.view"),
        view("Audit log", "/admin/audit", "audit.view"),
      ]),
      page(faFileLines, "Content", [view("Content", "/admin/content", "content.view")]),
    ],
  },
];

/** The sections with only what `can` allows. Each page links to its first permitted view. */
export const sectionsFor = (can) =>
  navSections
    .map((section) => ({
      ...section,
      pages: section.pages
        .map((entry) => ({ ...entry, views: entry.views.filter((item) => !item.permission || can(item.permission)) }))
        .filter((entry) => entry.views.length > 0)
        .map((entry) => ({ ...entry, to: entry.views[0].to })),
    }))
    .filter((section) => section.pages.length > 0);

// Every view as { label, items } groups, for breadcrumbs: the trail and title name the menu page it belongs to.
export const navGroups = navSections.map((section) => ({
  label: section.label === "Home" ? undefined : section.label,
  items: section.pages.flatMap((entry) => entry.views.map((item) => ({ label: entry.label, to: item.to, end: item.end }))),
}));

// Shown in the mobile tab bar (by section label). Everything else is under "More".
export const tabSections = ["Home", "Sellers", "Money", "Messaging"];
