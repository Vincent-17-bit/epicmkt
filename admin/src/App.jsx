import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import LoginPage from "./pages/LoginPage.jsx";
import RequireAdmin from "./auth/RequireAdmin.jsx";
import RoleGuard from "./routes/RoleGuard.jsx";
import PageBoundary from "./components/PageBoundary.jsx";

// Every page is its own file, downloaded when it is first opened. Do not import a page directly here:
// scripts/check-site.mjs fails the build if the first download grows past its budget.
const AdminLayout = lazy(() => import("./layouts/AdminLayout.jsx"));
const CommandCenterPage = lazy(() => import("./pages/CommandCenterPage.jsx"));
const ApplicationsPage = lazy(() => import("./pages/ApplicationsPage.jsx"));
const ApplicationDetailPage = lazy(() => import("./pages/applications/ApplicationDetailPage.jsx"));
const BusinessesPage = lazy(() => import("./pages/BusinessesPage.jsx"));
const PaymentsPage = lazy(() => import("./pages/PaymentsPage.jsx"));
const MessagesPage = lazy(() => import("./pages/MessagesPage.jsx"));
const FlashSalesPage = lazy(() => import("./pages/FlashSalesPage.jsx"));
const ContentPage = lazy(() => import("./pages/ContentPage.jsx"));
const SettingsPage = lazy(() => import("./pages/SettingsPage.jsx"));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage.jsx"));
const AccountPage = lazy(() => import("./pages/AccountPage.jsx"));
const ModerationPage = lazy(() => import("./pages/ModerationPage.jsx"));
const ApprovalsPage = lazy(() => import("./pages/ApprovalsPage.jsx"));
const ExpiryRadarPage = lazy(() => import("./pages/ExpiryRadarPage.jsx"));
const BroadcastsPage = lazy(() => import("./pages/BroadcastsPage.jsx"));
const AutomationPage = lazy(() => import("./pages/AutomationPage.jsx"));
const PlansPage = lazy(() => import("./pages/catalogue/PlansPage.jsx"));
const CategoriesPage = lazy(() => import("./pages/catalogue/CategoriesPage.jsx"));
const AuditPage = lazy(() => import("./pages/AuditPage.jsx"));
const AnalyticsPage = lazy(() => import("./pages/AnalyticsPage.jsx"));
const BusinessDetailPage = lazy(() => import("./pages/business/BusinessDetailPage.jsx"));
const OpenValuesPage = lazy(() => import("./pages/catalogue/OpenValuesPage.jsx"));   // A18
const SizeChartsPage = lazy(() => import("./pages/catalogue/SizeChartsPage.jsx"));   // Sizes 1.9
const ProductTypesPage = lazy(() => import("./pages/catalogue/ProductTypesPage.jsx"));
const SpecRulesPage = lazy(() => import("./pages/catalogue/SpecRulesPage.jsx"));   // Spec rules 5.11
const ReadinessPage = lazy(() => import("./pages/catalogue/ReadinessPage.jsx"));   // 11.6
const KitPage = lazy(() => import("./pages/catalogue/KitPage.jsx"));   // 11.7
const RelationsPage = lazy(() => import("./pages/catalogue/RelationsPage.jsx"));   // C26
const DepartmentsPage = lazy(() => import("./pages/catalogue/DepartmentsPage.jsx"));   // B28
const OfficialStoresPage = lazy(() => import("./pages/catalogue/OfficialStoresPage.jsx"));   // 0222
const TypeRequestsPage = lazy(() => import("./pages/catalogue/TypeRequestsPage.jsx"));   // B28
const NeedsTypePage = lazy(() => import("./pages/catalogue/NeedsTypePage.jsx"));   // 0190
const DemandPage = lazy(() => import("./pages/catalogue/DemandPage.jsx"));   // C30
const TrendingPage = lazy(() => import("./pages/catalogue/TrendingPage.jsx"));   // 0146

// /admin/table-test is a developer page for the data table. It exists in `vite dev` only: in a production build
// import.meta.env.DEV is false, so this is `null`, the route below is not registered, and the page and its chunk are
// removed from the bundle (it is not just hidden behind a role). The URL then shows the normal "page not found".
const DataTableTestPage = import.meta.env.DEV ? lazy(() => import("./pages/DataTableTestPage.jsx")) : null;

const PageLoading = () => <p className="muted page-loading" role="status">Loading…</p>;

export default function App() {
  return (
    <Routes>
      <Route path="/admin/login" element={<LoginPage />} />
      <Route element={<RequireAdmin />}>
        <Route path="/admin" element={<PageBoundary><Suspense fallback={<PageLoading />}><AdminLayout /></Suspense></PageBoundary>}>
          <Route index element={<CommandCenterPage />} />
          <Route path="applications" element={<RoleGuard permission="applications.view"><ApplicationsPage /></RoleGuard>} />
          <Route path="applications/:id" element={<RoleGuard permission="applications.view"><ApplicationDetailPage /></RoleGuard>} />
          <Route path="businesses" element={<RoleGuard permission="businesses.view"><BusinessesPage /></RoleGuard>} />
          <Route path="businesses/:id" element={<RoleGuard permission="businesses.view"><BusinessDetailPage /></RoleGuard>} />
          <Route path="moderation" element={<RoleGuard permission="moderation.view"><ModerationPage /></RoleGuard>} />
          <Route path="approvals" element={<RoleGuard permission="approvals.view"><ApprovalsPage /></RoleGuard>} />
          <Route path="expiry-radar" element={<RoleGuard permission="expiry.view"><ExpiryRadarPage /></RoleGuard>} />
          <Route path="plans" element={<RoleGuard permission="plans.view"><PlansPage /></RoleGuard>} />
          <Route path="categories" element={<RoleGuard permission="plans.view"><CategoriesPage /></RoleGuard>} />
          <Route path="open-values" element={<RoleGuard permission="values.view"><OpenValuesPage /></RoleGuard>} />
          <Route path="size-charts" element={<RoleGuard permission="sizecharts.view"><SizeChartsPage /></RoleGuard>} />
          <Route path="product-types" element={<RoleGuard permission="producttypes.view"><ProductTypesPage /></RoleGuard>} />
          <Route path="spec-rules" element={<RoleGuard permission="specrules.view"><SpecRulesPage /></RoleGuard>} />
          <Route path="readiness" element={<RoleGuard permission="plans.view"><ReadinessPage /></RoleGuard>} />
          <Route path="departments" element={<RoleGuard permission="producttypes.view"><DepartmentsPage /></RoleGuard>} />
          <Route path="official-stores" element={<RoleGuard permission="producttypes.view"><OfficialStoresPage /></RoleGuard>} />
          <Route path="relations" element={<RoleGuard permission="producttypes.view"><RelationsPage /></RoleGuard>} />
          <Route path="needs-type" element={<RoleGuard permission="producttypes.view"><NeedsTypePage /></RoleGuard>} />
          <Route path="type-requests" element={<RoleGuard permission="producttypes.view"><TypeRequestsPage /></RoleGuard>} />
          <Route path="demand" element={<RoleGuard permission="plans.view"><DemandPage /></RoleGuard>} />
          <Route path="trending" element={<RoleGuard permission="trending.view"><TrendingPage /></RoleGuard>} />
          <Route path="kits" element={<RoleGuard permission="producttypes.view"><KitPage /></RoleGuard>} />
          <Route path="analytics" element={<RoleGuard permission="analytics.view"><AnalyticsPage /></RoleGuard>} />
          <Route path="audit" element={<RoleGuard permission="audit.view"><AuditPage /></RoleGuard>} />
          <Route path="payments" element={<RoleGuard permission="payments.view"><PaymentsPage /></RoleGuard>} />
          <Route path="broadcasts" element={<RoleGuard permission="messages.view"><BroadcastsPage /></RoleGuard>} />
          <Route path="automation" element={<RoleGuard permission="automation.view"><AutomationPage /></RoleGuard>} />
          <Route path="messages" element={<RoleGuard permission="messages.view"><MessagesPage /></RoleGuard>} />
          <Route path="flash-sales" element={<RoleGuard permission="flash.view"><FlashSalesPage /></RoleGuard>} />
          <Route path="content" element={<RoleGuard permission="content.view"><ContentPage /></RoleGuard>} />
          <Route path="settings" element={<RoleGuard permission="settings.view"><SettingsPage /></RoleGuard>} />
          <Route path="account" element={<AccountPage />} />
          {DataTableTestPage ? <Route path="table-test" element={<Suspense fallback={null}><DataTableTestPage /></Suspense>} /> : null}
        </Route>
      </Route>
      <Route path="/" element={<Navigate to="/admin" replace />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
