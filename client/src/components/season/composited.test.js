import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const dirs = ["src", "../ui/src"];
const COMPOSITED = new Set(["transform", "opacity", "translate", "scale", "rotate"]);
const SVG_ONLY = new Set(["shimmer"]);

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith(".css") ? [join(dir, e.name)] : []));

const keyframes = (css) => {
  const found = [];
  for (const m of css.matchAll(/@keyframes\s+([\w-]+)\s*\{/g)) {
    let depth = 1;
    let i = m.index + m[0].length;
    const start = i;
    while (depth && i < css.length) depth += (css[i] === "{") - (css[i] === "}"), i++;
    found.push([m[1], css.slice(start, i - 1)]);
  }
  return found;
};

describe("animations run on the compositor", () => {
  it("only move transform and opacity, apart from the SVG stroke shimmer", () => {
    const bad = [];
    for (const dir of dirs) {
      for (const file of walk(dir)) {
        for (const [name, body] of keyframes(readFileSync(file, "utf8"))) {
          if (SVG_ONLY.has(name)) continue;
          const props = [...body.matchAll(/([\w-]+)\s*:/g)].map((m) => m[1]).filter((p) => !COMPOSITED.has(p) && p !== "animation-timing-function");
          if (props.length) bad.push(`${file}:${name}:${[...new Set(props)].join(",")}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });
});
