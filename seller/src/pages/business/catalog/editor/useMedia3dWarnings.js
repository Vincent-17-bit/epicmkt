import { useQuery } from "@tanstack/react-query";
import * as api from "../../../../api/index.js";
import { media3dWarnings } from "./checks/media3d.js";

// The 3D problems of a saved item, as quality-panel rows. Shares its query with the 3D section, so one fetch serves both and an upload there refreshes this list.
export function useMedia3dWarnings(itemId, options) {
  const q = useQuery({ queryKey: ["media3d", itemId], queryFn: () => api.getItemMedia3d(itemId), enabled: Boolean(itemId) });
  return media3dWarnings(q.data?.issues ?? [], options);
}
