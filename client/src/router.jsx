import { createBrowserRouter } from "react-router-dom";
import { trackResults } from "./lib/resultsMemory.js";
import { routeObjects } from "./routeObjects.jsx";

export const router = createBrowserRouter(routeObjects);

router.subscribe((state) => trackResults(state.location));
