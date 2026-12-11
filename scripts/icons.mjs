// One-off icon/screenshot generator: node scripts/icons.mjs
import sharp from "sharp";
import { mkdirSync, writeFileSync } from "node:fs";

const mark = (scale = 1) => `
<g transform="translate(${256 - 256 * scale} ${256 - 256 * scale}) scale(${scale})">
  <circle cx="246" cy="262" r="136" fill="#fff" mask="url(#m)"/>
  <circle cx="356" cy="150" r="14" fill="#fff"/>
  <circle cx="392" cy="214" r="7" fill="#fff" opacity=".7"/>
</g>`;
const svg = (rx, scale) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3b40b8"/><stop offset="1" stop-color="#171a55"/></linearGradient>
<mask id="m"><rect width="512" height="512" fill="#fff"/><circle cx="322" cy="226" r="124" fill="#000"/></mask></defs>
<rect width="512" height="512" rx="${rx}" fill="url(#g)"/>${mark(scale)}</svg>`;

mkdirSync("public/icons", { recursive: true });
writeFileSync("public/icon.svg", svg(116, 1));
const png = (s, out, rx, sc) => sharp(Buffer.from(svg(rx, sc))).resize(s, s).png().toFile(out);
await png(192, "public/icons/icon-192.png", 116, 1);
await png(512, "public/icons/icon-512.png", 116, 1);
await png(512, "public/icons/maskable-512.png", 0, 0.78);
await png(180, "public/icons/apple-touch-icon.png", 0, 0.86);

const shot = (w, h) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f7f7fb"/><stop offset="1" stop-color="#e6e7f3"/></linearGradient>
<linearGradient id="c" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a2e86"/><stop offset="1" stop-color="#0f1140"/></linearGradient></defs>
<rect width="${w}" height="${h}" fill="url(#b)"/>
<text x="${w / 2}" y="${h * 0.09}" font-size="${w * 0.1}" text-anchor="middle" font-family="cursive" fill="#0b0b14">Nyx</text>
<rect x="${w * 0.07}" y="${h * 0.14}" width="${w * 0.86}" height="${h * 0.34}" rx="${w * 0.06}" fill="url(#c)"/>
<text x="${w * 0.12}" y="${h * 0.38}" font-size="${w * 0.07}" font-weight="800" font-family="sans-serif" fill="#fff">Your music, anywhere</text>
<g fill="#fff" opacity=".9">${[0, 1, 2].map((i) => `<rect x="${w * 0.07}" y="${h * (0.54 + i * 0.1)}" width="${w * 0.86}" height="${h * 0.075}" rx="${w * 0.03}"/>`).join("")}</g>
</svg>`;
await sharp(Buffer.from(shot(540, 960))).png().toFile("public/icons/shot-home.png");
await sharp(Buffer.from(shot(1280, 720))).png().toFile("public/icons/shot-wide.png");
console.log("icons ok");
