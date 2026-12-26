import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const tokens = readFileSync(resolve(process.cwd(), "src/styles/tokens.css"), "utf8");
const block = (selector) => {
  let out = "";
  let from = 0;
  while ((from = tokens.indexOf(selector, from)) !== -1) {
    const open = tokens.indexOf("{", from);
    let depth = 1;
    let i = open + 1;
    while (depth && i < tokens.length) depth += (tokens[i] === "{") - (tokens[i] === "}"), i++;
    out += tokens.slice(open + 1, i - 1);
    from = i;
  }
  return out;
};
const read = (css, name) => new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(css)?.[1];
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, share) => a.map((v, i) => v * share + b[i] * (1 - share));
const lum = (c) => {
  const [r, g, b] = c.map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const themes = { light: block(":root"), dark: block('[data-theme="dark"]') };
const tones = { delivery: "go", overseas: "ship", pickup: "primary-pressed" };

describe("fulfilment pill text is readable in every tone and theme", () => {
  for (const [theme, css] of Object.entries(themes)) {
    for (const [way, token] of Object.entries(tones)) {
      it(`${way} in the ${theme} theme is at least 4.5 to 1 on its tint`, () => {
        const tone = rgb(read(css, token));
        const text = rgb(read(css, "text"));
        for (const surfaceName of ["surface", "bg"]) {
          const surface = rgb(read(css, surfaceName));
          const background = mix(tone, surface, 0.12);
          const ink = mix(tone, text, 0.55);
          expect(ratio(ink, background)).toBeGreaterThanOrEqual(4.5);
        }
      });
    }
  }
});
