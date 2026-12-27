import fs from "node:fs";
import path from "node:path";

const src = path.join(process.cwd(), "node_modules", "maplibre-gl", "dist", "maplibre-gl-worker.mjs");
const outDir = path.join(process.cwd(), "public");
const dest = path.join(outDir, "maplibre-gl-worker.mjs");

if (!fs.existsSync(src)) {
  console.error("MapLibre worker not found at:", src);
  process.exit(1);
}
fs.mkdirSync(outDir, { recursive: true });
fs.copyFileSync(src, dest);
console.log("Copied maplibre-gl-worker.mjs to public/");
