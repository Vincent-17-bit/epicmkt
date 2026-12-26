import { render, screen } from "@testing-library/react";
import { test, expect } from "vitest";
import FeaturedRows from "./FeaturedRows.jsx";

const rows = [
  { id: "new", title: "New arrivals", items: [{ id: "a", name: "A" }] },
  { id: "popular", title: "Popular", items: [{ id: "b", name: "B" }] }
];

test("New arrivals cards ask for no save heart; Popular cards are left as they were", () => {
  const seen = {};
  render(<FeaturedRows rows={rows} renderCard={(svc, extra) => { seen[svc.id] = extra; return <span>{svc.id}</span>; }} onSeeAll={() => {}} />);
  expect(seen.a.save).toBe(false);
  expect(seen.b.save).toBeUndefined();
});
