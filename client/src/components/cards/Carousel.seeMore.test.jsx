import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Carousel from "./Carousel.jsx";
import { t } from "../../i18n/index.js";

const GENERIC = /^(see more|more|learn more|click here|read more|view more)$/i;

describe("see-more links say where they go", () => {
  it("shows the text it is given", () => {
    render(
      <MemoryRouter>
        <Carousel id="c" title="T" seeMoreTo="/featured" seeMoreLabel="See more featured businesses" seeMoreText="See more" prevLabel="p" nextLabel="n">
          <div>a</div>
        </Carousel>
      </MemoryRouter>
    );
    expect(screen.getByRole("link", { name: "See more featured businesses" }).textContent).toBe("See more");
  });
  it("keeps the spoken names specific, since the visible words are just See more", () => {
    for (const key of ["home.seeMoreFeatured", "home.seeMoreRecent", "flash.seeAllLabel"]) expect(t(key)).toMatch(/^See more \S+/);
  });
});
