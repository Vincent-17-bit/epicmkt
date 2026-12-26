import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import AdminLayout from "./layouts/AdminLayout.jsx";
import CommandCenterPage from "./pages/CommandCenterPage.jsx";
import ApplicationsPage from "./pages/ApplicationsPage.jsx";
import ApplicationDetailPage from "./pages/applications/ApplicationDetailPage.jsx";
import BusinessesPage from "./pages/BusinessesPage.jsx";
import PaymentsPage from "./pages/PaymentsPage.jsx";
import MessagesPage from "./pages/MessagesPage.jsx";
import FlashSalesPage from "./pages/FlashSalesPage.jsx";
import ContentPage from "./pages/ContentPage.jsx";
import SettingsPage from "./pages/SettingsPage.jsx";
import NotFoundPage from "./pages/NotFoundPage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import AccountPage from "./pages/AccountPage.jsx";
import RequireAdmin from "./auth/RequireAdmin.jsx";
import RoleGuard from "./routes/RoleGuard.jsx";
import ModerationPage from "./pages/ModerationPage.jsx";
import ApprovalsPage from "./pages/ApprovalsPage.jsx";
import ExpiryRadarPage from "./pages/ExpiryRadarPage.jsx";
import BroadcastsPage from "./pages/BroadcastsPage.jsx";
import AutomationPage from "./pages/AutomationPage.jsx";
import PlansPage from "./pages/catalogue/PlansPage.jsx";
import CategoriesPage from "./pages/catalogue/CategoriesPage.jsx";
import AuditPage from "./pages/AuditPage.jsx";
import AnalyticsPage from "./pages/AnalyticsPage.jsx";
import BusinessDetailPage from "./pages/business/BusinessDetailPage.jsx";
import OpenValuesPage from "./pages/catalogue/OpenValuesPage.jsx";   // A18
import SizeChartsPage from "./pages/catalogue/SizeChartsPage.jsx";   // Sizes 1.9
import ProductTypesPage from "./pages/catalogue/ProductTypesPage.jsx";
import SpecRulesPage from "./pages/catalogue/SpecRulesPage.jsx";   // Spec rules 5.11
import ReadinessPage from "./pages/catalogue/ReadinessPage.jsx";   // 11.6
import KitPage from "./pages/catalogue/KitPage.jsx";   // 11.7
import RelationsPage from "./pages/catalogue/RelationsPage.jsx";   // C26
import DepartmentsPage from "./pages/catalogue/DepartmentsPage.jsx";   // B28
import OfficialStoresPage from "./pages/catalogue/OfficialStoresPage.jsx";   // 0222
import TypeRequestsPage from "./pages/catalogue/TypeRequestsPage.jsx";   // B28
import NeedsTypePage from "./pages/catalogue/NeedsTypePage.jsx";   // 0190
import DemandPage from "./pages/catalogue/DemandPage.jsx";   // C30
import TrendingPage from "./pages/catalogue/TrendingPage.jsx";   // 0146

// /admin/table-test is a developer page for the data table. It exists in `vite dev` only: in a production build
// import.meta.env.DEV is false, so this is `null`, the route below is not registered, and the page and its chunk are
// removed from the bundle (it is not just hidden behind a role). The URL then shows the normal "page not found".
const DataTableTestPage = import.meta.env.DEV ? lazy(() => import("./pages/DataTableTestPage.jsx")) : null;

export default function App() {
  return (
    <Routes>
      <Route path="/admin/login" element={<LoginPage />} />
      <Route element={<RequireAdmin />}>
        <Route path="/admin" element={<AdminLayout />}>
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
