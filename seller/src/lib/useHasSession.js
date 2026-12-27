import { useEffect, useState } from "react";
import * as api from "../api/index.js";

/** null while the saved session is being read, then true or false. No session (or an unreadable one) is false. */
export function useHasSession() {
  const [has, setHas] = useState(null);
  useEffect(() => {
    let on = true;
    api.hasSession().then(
      (v) => on && setHas(v),
      () => on && setHas(false),
    );
    return () => { on = false; };
  }, []);
  return has;
}
