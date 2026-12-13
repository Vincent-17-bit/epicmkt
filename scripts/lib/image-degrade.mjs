import sharp from "sharp";

export const SIZE = 448;
const WHITE = { r: 255, g: 255, b: 255 };

export async function square(buffer) {
  return sharp(buffer).rotate().flatten({ background: WHITE }).resize(SIZE, SIZE, { fit: "contain", background: WHITE }).removeAlpha().png().toBuffer();
}

const svg = (body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}">${body}</svg>`);

async function overlay(input, body) {
  return sharp(input).composite([{ input: svg(body) }]).png().toBuffer();
}

async function jpeg(input, quality) {
  return sharp(input).jpeg({ quality }).toBuffer();
}

export const DEGRADATIONS = {
  clean: async (input) => input,
  dim: async (input) => sharp(input).linear(0.3, 0).modulate({ saturation: 0.8 }).png().toBuffer(),
  glare: (input) =>
    overlay(
      input,
      `<defs><radialGradient id="g" cx="68%" cy="30%" r="38%"><stop offset="0" stop-color="#fff" stop-opacity="0.95"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#g)"/>`
    ),
  blur: async (input) => sharp(input).blur(7).png().toBuffer(),
  compress: async (input) => {
    const small = await sharp(input).resize(120, 120).jpeg({ quality: 18 }).toBuffer();
    return sharp(small).resize(SIZE, SIZE).png().toBuffer();
  },
  rotate15: async (input) => sharp(input).rotate(15, { background: WHITE }).resize(SIZE, SIZE, { fit: "cover" }).png().toBuffer(),
  rotate45: async (input) => sharp(input).rotate(45, { background: WHITE }).resize(SIZE, SIZE, { fit: "contain", background: WHITE }).png().toBuffer(),
  rotate90: async (input) => sharp(input).rotate(90).png().toBuffer(),
  crop: async (input) => {
    const side = Math.round(SIZE * 0.77);
    return sharp(input).extract({ left: 0, top: 0, width: side, height: side }).resize(SIZE, SIZE).png().toBuffer();
  },
  occlude: (input) => overlay(input, `<rect x="${SIZE * 0.38}" y="${SIZE * 0.4}" width="${SIZE * 0.5}" height="${SIZE * 0.45}" fill="#5a5148"/>`),
  clutter: async (input) => {
    const inner = Math.round(SIZE * 0.55);
    const product = await sharp(input).resize(inner, inner).png().toBuffer();
    const noise = await sharp({ create: { width: SIZE, height: SIZE, channels: 3, background: { r: 150, g: 130, b: 110 }, noise: { type: "gaussian", mean: 128, sigma: 40 } } })
      .blur(1.5)
      .png()
      .toBuffer();
    return sharp(noise).composite([{ input: product, left: Math.round(SIZE * 0.3), top: Math.round(SIZE * 0.35) }]).png().toBuffer();
  },
  screenshot: async (input) => {
    const photo = await sharp(input).resize(360, 360).png().toBuffer();
    const frame = await sharp({ create: { width: 390, height: 640, channels: 3, background: { r: 245, g: 245, b: 245 } } })
      .composite([
        { input: photo, left: 15, top: 140 },
        { input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="390" height="120"><rect width="390" height="120" fill="#202020"/><circle cx="40" cy="60" r="22" fill="#888"/><rect x="80" y="45" width="160" height="14" fill="#bbb"/></svg>`), left: 0, top: 0 },
        { input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="390" height="140"><rect width="390" height="140" fill="#ffffff"/><rect x="20" y="30" width="250" height="12" fill="#999"/><rect x="20" y="60" width="180" height="12" fill="#ccc"/></svg>`), left: 0, top: 500 }
      ])
      .png()
      .toBuffer();
    return jpeg(await sharp(frame).resize(300).png().toBuffer(), 35);
  }
};

export async function degrade(buffer, name) {
  const fn = DEGRADATIONS[name];
  if (!fn) throw new Error(`unknown degradation ${name}`);
  return fn(await square(buffer));
}
