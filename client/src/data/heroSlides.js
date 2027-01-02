import { faCircleInfo, faCircleQuestion, faHeart, faMagnifyingGlass, faRoute, faStore, faTag, faBolt, faBoxOpen, faPenToSquare, faMoneyBillWave, faBook } from "@fortawesome/free-solid-svg-icons";
import { routes } from "../config/routes.js";
import { TILES } from "./trendingTiles.js";

// The home banner, in order. `tone` picks the colours in HeroBanner.module.css and the words are in i18n under
// home.hero.<id>. Each slide has one button (`to`) and three links: a Trending picture or an icon, each with a link.
const shop = (...ids) =>
  ids.map((id) => {
    const tile = TILES.find((entry) => entry.id === id);
    return { ...tile, to: `/shop/${id}` };
  });
const page = (to, icon, label) => ({ id: label, to, icon, label: `home.hero.link.${label}` });

// `art` names the slide's own composition in HeroBanner.module.css; `flip` puts the art on the left.
const camera = { ...shop("shoes")[0], id: "camera", to: "/products/image", label: "home.hero.link.photo" };

// To use your own picture on a slide, add `image: "https://…"` to it (a direct picture address). The picture replaces
// that slide's drawing and tiles, its colours spread across the slide, and the words and button stay. If the address
// stops working, the drawing comes back.
export const SLIDES = [
  { id: "nearby", art: "stage", tone: "trending", to: "/search", items: shop("phones", "furniture", "shoes") },
  { id: "home", art: "bento", tone: "graphite", to: "/shop/kitchen", items: shop("kitchen", "appliances", "hardware") },
  // A staircase, read left to right: read the guide, check the price, apply.
  { id: "sell", art: "steps", tone: "slate", to: routes.apply, items: [page(routes.sellerGuide, faBook, "guide"), page(routes.pricing, faMoneyBillWave, "pricing"), page(routes.apply, faPenToSquare, "apply")] },
  { id: "about", art: "lens", shine: true, flip: true, tone: "sage", to: routes.howItWorks, items: [{ ...page(routes.howItWorks, faRoute, "how"), picture: "/banner/connect.svg" }, page(routes.about, faCircleInfo, "about"), page(routes.help, faCircleQuestion, "help")] },
  // `picture` is one drawing for the whole art side; `points` is a ticked list in place of the sentence.
  { id: "tech", art: "tech", tone: "ember", to: "/shop/computers", picture: "/banner/tech.svg", points: ["one", "two", "three"], items: [] },
  { id: "featured", art: "lens", shine: true, tone: "stone", to: "/featured", items: [{ ...page("/featured", faStore, "featured"), picture: "/banner/shop.svg" }, page("/search", faMagnifyingGlass, "businesses"), page(routes.categories, faBoxOpen, "categories")] },
  { id: "flash", art: "tags", flip: true, tone: "mauve", to: "/flash", items: [page("/offers", faTag, "offers"), page("/flash", faBolt, "flash"), page("/products", faBoxOpen, "products")] },
  { id: "photo", art: "lens", tone: "mist", to: "/products/image", items: [camera, page("/products", faMagnifyingGlass, "products"), page("/saved", faHeart, "saved")] }
];
