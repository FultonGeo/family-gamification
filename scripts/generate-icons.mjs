// Pure Node PNG generator for Family Quest Hub PWA icons (no external image deps)
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function createIconPng(size) {
  const width = size;
  const height = size;
  const raw = Buffer.alloc((width * 4 + 1) * height);

  const cx = width / 2;
  const cy = height / 2;
  const outerR = size * 0.36;
  const innerR = size * 0.16;

  // Star points (5-pointed gold star in warm compass medallion)
  const starPoints = [];
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? size * 0.25 : size * 0.11;
    starPoints.push([cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]);
  }

  function pointInPoly(x, y, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1];
      const xj = poly[j][0], yj = poly[j][1];
      const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < width; x++) {
      const px = rowStart + 1 + x * 4;
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);

      // Deep midnight navy gradient background (#0B1221 -> #16233D)
      const grad = y / height;
      let r = Math.round(11 + grad * 12);
      let g = Math.round(18 + grad * 18);
      let b = Math.round(33 + grad * 28);

      // Subtle warm amber outer halo ring
      if (dist >= outerR - size * 0.025 && dist <= outerR + size * 0.015) {
        r = 245;
        g = 158;
        b = 11;
      } else if (dist < outerR - size * 0.025) {
        // Warm slate-navy inner compass face
        r = 19;
        g = 31;
        b = 54;
        // Subtle compass cardinal ticks
        if (Math.abs(dx) < size * 0.01 && dist > size * 0.27 && dist < size * 0.33) {
          r = 251; g = 191; b = 36;
        }
        if (Math.abs(dy) < size * 0.01 && dist > size * 0.27 && dist < size * 0.33) {
          r = 251; g = 191; b = 36;
        }
      }

      // Crisp 5-point gold star emblem
      if (pointInPoly(x, y, starPoints)) {
        r = 251;
        g = 191;
        b = 36;
      } else if (dist < innerR * 0.4) {
        r = 254;
        g = 243;
        b = 199;
      }

      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const outDir = path.join(process.cwd(), "public", "icons");
fs.mkdirSync(outDir, { recursive: true });
for (const [name, size] of [
  ["icon-192.png", 192],
  ["icon-512.png", 512],
  ["apple-touch-icon.png", 180],
]) {
  fs.writeFileSync(path.join(outDir, name), createIconPng(size));
  console.log(`Generated ${name} (${size}x${size})`);
}
