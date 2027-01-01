// Renders the PNG app icons from public/icons/icon.svg.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const dir = new URL("../public/icons/", import.meta.url);
const svg = readFileSync(new URL("icon.svg", dir), "utf8");
// iOS and Android apply their own corner mask, so those icons fill the square.
const square = svg.replace('rx="112" ', "");
const maskable = square.replace('viewBox="0 0 512 512"', 'viewBox="-64 -64 640 640"');

const render = (source, size, file) =>
  sharp(Buffer.from(source), { density: 300 })
    .resize(size, size)
    .flatten(file.startsWith("icon-1") || file === "icon-512.png" ? false : { background: "#0f1e36" })
    .png()
    .toFile(fileURLToPath(new URL(file, dir)));

await Promise.all([
  render(svg, 192, "icon-192.png"),
  render(svg, 512, "icon-512.png"),
  render(maskable, 512, "icon-maskable-512.png"),
  render(square, 180, "apple-touch-icon.png"),
]);
