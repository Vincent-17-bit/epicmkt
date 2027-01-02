// The drawer is its own chunk, loaded on first open. The header heart warms it on hover and focus, so it is usually there by the tap.
let ready = null;
export const loadSavedDrawer = () =>
  import("./SavedDrawer.jsx").then((module) => {
    ready = module.default;
    return module;
  });
/** The drawer itself once its code has arrived: drawn directly, it skips the loading step a lazy component always takes. */
export const readySavedDrawer = () => ready;
