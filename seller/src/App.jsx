import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import * as api from "./api/index.js";
import RequireSeller from "./components/RequireSeller.jsx";
import Login from "./pages/Login.jsx";
import Loading from "./components/Loading.jsx";
import { useHasSession } from "./lib/useHasSession.js";
import { usePageTitle } from "./lib/pageTitle.js";

// Every page except sign in is downloaded when it is first opened (see PERFORMANCE.md). Keep new routes lazy too.
const Layout = lazy(() => import("./components/Layout.jsx"));
const AdminAccess = lazy(() => import("./pages/AdminAccess.jsx"));
const Subscription = lazy(() => import("./pages/business/Subscription.jsx"));
const Receipt = lazy(() => import("./pages/business/Receipt.jsx"));
const Notifications = lazy(() => import("./pages/business/Notifications.jsx"));
const Questions = lazy(() => import("./pages/business/Questions.jsx"));
const Exceptions = lazy(() => import("./pages/business/Exceptions.jsx"));
const Flash = lazy(() => import("./pages/business/Flash.jsx"));
const Demand = lazy(() => import("./pages/business/insights/Demand.jsx"));
const Offers = lazy(() => import("./pages/business/Offers.jsx"));
const Account = lazy(() => import("./pages/business/Account.jsx"));
const Catalog = lazy(() => import("./pages/business/catalog/Catalog.jsx"));
const ItemPanel = lazy(() => import("./pages/business/catalog/panel/ItemPanel.jsx"));
const ItemEditor = lazy(() => import("./pages/business/catalog/editor/ItemEditor.jsx"));
const NewItemGate = lazy(() => import("./pages/business/catalog/NewItemGate.jsx"));
const AddItem = lazy(() => import("./pages/business/catalog/AddItem.jsx"));
const TableAdd = lazy(() => import("./pages/business/catalog/TableAdd.jsx"));
const MergeItems = lazy(() => import("./pages/business/catalog/MergeItems.jsx"));
const Preview = lazy(() => import("./pages/business/Preview.jsx"));
const Gallery = lazy(() => import("./pages/business/Gallery.jsx"));
const Team = lazy(() => import("./pages/business/Team.jsx"));
const QrPoster = lazy(() => import("./pages/business/QrPoster.jsx"));
const Settings = lazy(() => import("./settings/Settings.jsx"));
const Help = lazy(() => import("./help/Help.jsx"));
const Onboarding = lazy(() => import("./onboarding/Onboarding.jsx"));

// Where a seller lands when they open the seller site: My listings. A suspended seller cannot open My listings, so they land on Notifications.
function Home() {
  const session = useHasSession();
  const me = useQuery({ queryKey: ["subscription"], queryFn: api.getSubscription, retry: false, enabled: session === true });
  if (session === false) return <Navigate to="/login" replace />;
  return <Navigate to={me.data?.business?.status === "suspended" ? "notifications" : "catalog"} replace />;
}

export default function App() {
  usePageTitle();
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/admin-access" element={<AdminAccess />} />
        <Route element={<RequireSeller />}>
          {/* The item editor is a page of its own, without the app's bottom navigation, so it can have its own bars. */}
          <Route path="/business/catalog/add" element={<AddItem />} />
          <Route path="/business/catalog/add/table" element={<TableAdd />} />
          <Route path="/business/catalog/merge" element={<MergeItems />} />
          <Route path="/business/catalog/new" element={<NewItemGate />} />
          <Route path="/business/catalog/:itemId/edit" element={<ItemEditor />} />
          <Route path="/business" element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="subscription" element={<Subscription />} />
            <Route path="subscription/receipts/:id" element={<Receipt />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="questions" element={<Questions />} />
            <Route path="exceptions" element={<Exceptions />} />
            <Route path="closed-days" element={<Navigate to="/business/exceptions" replace />} />
            <Route path="account" element={<Account />} />
            <Route path="catalog" element={<Catalog />}>
              <Route path=":itemId" element={<ItemPanel />} />
            </Route>
            <Route path="flash" element={<Flash />} />
            <Route path="offers" element={<Offers />} />
            <Route path="demand" element={<Demand />} />
            <Route path="preview" element={<Preview />} />
            <Route path="qr" element={<QrPoster />} />
            <Route path="gallery" element={<Gallery />} />
            <Route path="team" element={<Team />} />
            <Route path="settings" element={<Settings />} />
            <Route path="help" element={<Help />} />
            <Route path="onboarding" element={<Onboarding />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/business" replace />} />
      </Routes>
    </Suspense>
  );
}
