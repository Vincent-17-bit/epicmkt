import { useEffect, useState } from "react";
import { pastHero } from "./storeShell.js";

export default function usePastHero() {
  const [past, setPast] = useState(false);

  useEffect(() => {
    const read = () => {
      const hero = document.getElementById("store-hero");
      const bar = document.getElementById("store-tabs");
      const offset = bar ? parseFloat(getComputedStyle(bar).top) || 0 : 0;
      setPast(pastHero(hero?.getBoundingClientRect().bottom, offset));
    };
    read();
    window.addEventListener("scroll", read, { passive: true });
    window.addEventListener("resize", read);
    return () => {
      window.removeEventListener("scroll", read);
      window.removeEventListener("resize", read);
    };
  }, []);

  return past;
}
