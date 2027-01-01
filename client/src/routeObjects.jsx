import { Navigate } from "react-router-dom";
import Layout from "./components/layout/Layout.jsx";
import Home from "./pages/Home.jsx";
import NotFound from "./pages/NotFound.jsx";
import RouteError from "./pages/RouteError.jsx";
import { routes } from "./config/routes.js";

export const routeObjects = [
  {
    path: routes.apply,
    lazy: async () => ({ Component: (await import("./pages/seller-apply/PublicSellerLayout.jsx")).default }),
    errorElement: <RouteError />,
    children: [
      { index: true, lazy: async () => ({ Component: (await import("./pages/seller-apply/BecomeASeller.jsx")).default }) },
      { path: "status", lazy: async () => ({ Component: (await import("./pages/seller-apply/status/CheckStatus.jsx")).default }) }
    ]
  },
  {
    path: "/",
    element: <Layout />,
    children: [
      {
        errorElement: <RouteError />,
        children: [
          { index: true, element: <Home /> },
          { path: "c/:slug", element: <Home /> },
          { path: "search", element: <Home /> },
          // The home page with the Saved drawer open (links, an app shortcut). Closing it goes to / with replace; not indexed.
          { path: "saved", element: <Home /> },
          { path: "products", lazy: async () => ({ Component: (await import("./pages/ProductSearch.jsx")).default }) },
          { path: "products/image", lazy: async () => ({ Component: (await import("./pages/ImageSearch.jsx")).default }) },
          { path: "flash", lazy: async () => ({ Component: (await import("./pages/FlashSales.jsx")).default }) },
          { path: "offers", lazy: async () => ({ Component: (await import("./pages/Offers.jsx")).default }) },
          { path: "featured", lazy: async () => ({ Component: (await import("./pages/Featured.jsx")).default }) },
          // The products behind one Trending tile on the home page.
          { path: "shop/:tile", lazy: async () => ({ Component: (await import("./pages/TileProducts.jsx")).default }) },
          { path: "d/:department", lazy: async () => ({ Component: (await import("./pages/Department.jsx")).default }) },
          { path: "d/:department/:type", lazy: async () => ({ Component: (await import("./pages/Department.jsx")).default }) },
          { path: "b/:slug", lazy: async () => ({ Component: (await import("./pages/Business.jsx")).default }) },
          { path: "b/:slug/i/:itemId", lazy: async () => ({ Component: (await import("./pages/ItemPage.jsx")).default }) },
          // The seller editor's live preview (see pages/PreviewItem.jsx): the real item page, filled by the editor. Not indexed.
          { path: "preview/item", lazy: async () => ({ Component: (await import("./pages/PreviewItem.jsx")).default }) },
          { path: "s/:shortcode", lazy: async () => ({ Component: (await import("./pages/ShortLink.jsx")).default }) },
          { path: "categories", lazy: async () => ({ Component: (await import("./pages/Categories.jsx")).default }) },
          { path: "about", lazy: async () => ({ Component: (await import("./pages/About.jsx")).default }) },
          { path: "contact", lazy: async () => ({ Component: (await import("./pages/Contact.jsx")).default }) },
          { path: "help", lazy: async () => ({ Component: (await import("./pages/Help.jsx")).default }) },
          { path: "faq", lazy: async () => ({ Component: (await import("./pages/Faq.jsx")).default }) },
          { path: "how-it-works", lazy: async () => ({ Component: (await import("./pages/HowItWorks.jsx")).default }) },
          { path: "report-a-problem", lazy: async () => ({ Component: (await import("./pages/ReportProblem.jsx")).default }) },
          { path: "suggest-a-business", lazy: async () => ({ Component: (await import("./pages/SuggestBusiness.jsx")).default }) },
          { path: "sell", lazy: async () => ({ Component: (await import("./pages/Sell.jsx")).default }) },
          { path: "pricing", lazy: async () => ({ Component: (await import("./pages/Pricing.jsx")).default }) },
          { path: "seller-guide", lazy: async () => ({ Component: (await import("./pages/SellerGuide.jsx")).default }) },
          // The old "Registration opens soon" page. Applying happens at /become-a-seller (Vercel also answers this path with a 301).
          { path: "sell/register", element: <Navigate to={routes.apply} replace /> },
          { path: "privacy", lazy: async () => ({ Component: (await import("./pages/Privacy.jsx")).default }) },
          { path: "terms", lazy: async () => ({ Component: (await import("./pages/Terms.jsx")).default }) },
          { path: "cookies", lazy: async () => ({ Component: (await import("./pages/Cookies.jsx")).default }) },
          { path: "offline", lazy: async () => ({ Component: (await import("./pages/OfflinePage.jsx")).default }) },
          ...(import.meta.env.DEV
            ? [{ path: "styleguide", lazy: async () => ({ Component: (await import("./pages/Styleguide.jsx")).default }) }]
            : []),
          { path: "*", element: <NotFound /> }
        ]
      }
    ]
  }
];
