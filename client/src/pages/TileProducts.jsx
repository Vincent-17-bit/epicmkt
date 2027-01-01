import { useMemo } from "react";
import { useParams } from "react-router-dom";
import { TILES } from "../data/trendingTiles.js";
import { usePageTitle } from "../hooks/usePageTitle.js";
import { useNoindex } from "../hooks/useRouteSeo.js";
import { t } from "../i18n/index.js";
import HomeProducts from "../components/home/HomeProducts.jsx";
import NotFound from "./NotFound.jsx";

function Tile({ tile }) {
  const title = t(tile.label);
  usePageTitle(title);
  const scope = useMemo(() => ({ types: tile.types, departments: tile.departments ?? [] }), [tile]);
  return <HomeProducts scope={scope} title={title} emptyText={t("home.trendEmpty").replace("{name}", title)} />;
}

/** /shop/phones: only the products of one Trending tile (data/trendingTiles.js), on the home page's own grid and cards. */
export default function TileProducts() {
  const { tile: id } = useParams();
  const tile = TILES.find((x) => x.id === id);
  useNoindex(!tile);
  return tile ? <Tile key={tile.id} tile={tile} /> : <NotFound />;
}
