import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const SIZES = [16, 32, 48, 128];
const OUT_DIR = path.resolve(process.cwd(), 'public', 'icons');

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq === 0 ? 0 : clamp01(((px - x1) * dx + (py - y1) * dy) / lenSq);
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  return Math.hypot(px - projX, py - projY);
}

function roundedRectSDF(nx, ny, halfW, halfH, radius) {
  const dx = Math.abs(nx) - halfW + radius;
  const dy = Math.abs(ny) - halfH + radius;
  const outside = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  const inside = Math.min(Math.max(dx, dy), 0);
  return outside + inside - radius;
}

function renderIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const aa = 1.6 / size;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size; // 0..1
      const v = (y + 0.5) / size; // 0..1
      const nx = u - 0.5;
      const ny = v - 0.5;

      // Rounded square background
      const bgSdf = roundedRectSDF(nx, ny, 0.46, 0.46, 0.14);
      const bgAlpha = clamp01(0.5 - bgSdf / aa);

      // Rich indigo -> azure -> teal gradient
      const g = clamp01(u * 0.65 + v * 0.55);
      let r = 59 * (1 - g) + 14 * g; // #3b82f6 -> #0ea5e9 -> #6366f1 mix
      let gr = 82 * (1 - g) + 165 * g;
      let b = 235 * (1 - g) + 233 * g;

      // Subtle top-left radial glow
      const glow = Math.exp(-((u - 0.25) ** 2 + (v - 0.2) ** 2) * 5.0);
      r = Math.min(255, r + glow * 45);
      gr = Math.min(255, gr + glow * 35);
      b = Math.min(255, b + glow * 25);

      // Draw crisp white stylized translation mark:
      // 1) "文" strokes in center-left/center + sparkle in top-right
      const strokeW = size <= 16 ? 0.068 : 0.052;
      let glyphDist = 999;

      // Top dot of 文
      glyphDist = Math.min(glyphDist, distToSegment(u, v, 0.44, 0.24, 0.44, 0.30));
      // Horizontal bar of 文
      glyphDist = Math.min(glyphDist, distToSegment(u, v, 0.23, 0.36, 0.65, 0.36));
      // Left diagonal sweeping right-down
      glyphDist = Math.min(glyphDist, distToSegment(u, v, 0.55, 0.37, 0.27, 0.72));
      // Right diagonal sweeping left-down
      glyphDist = Math.min(glyphDist, distToSegment(u, v, 0.33, 0.39, 0.63, 0.73));

      // AI 4-point sparkle in upper-right corner (0.76, 0.25)
      const sx = u - 0.76;
      const sy = v - 0.25;
      const sparkleR = 0.11;
      const sparkleDist =
        Math.pow(Math.abs(sx), 0.65) + Math.pow(Math.abs(sy), 0.65) - Math.pow(sparkleR, 0.65);

      const glyphAlpha = clamp01(0.5 - (glyphDist - strokeW) / (aa * 1.1));
      const sparkleAlpha = clamp01(0.5 - sparkleDist / (aa * 1.4));
      const fgAlpha = Math.max(glyphAlpha, sparkleAlpha * 0.96);

      // Composite white foreground onto gradient background
      const finalR = Math.round(r * (1 - fgAlpha) + 255 * fgAlpha);
      const finalG = Math.round(gr * (1 - fgAlpha) + 255 * fgAlpha);
      const finalB = Math.round(b * (1 - fgAlpha) + 255 * fgAlpha);
      const finalA = Math.round(bgAlpha * 255);

      const idx = (y * size + x) * 4;
      buf[idx] = finalR;
      buf[idx + 1] = finalG;
      buf[idx + 2] = finalB;
      buf[idx + 3] = finalA;
    }
  }

  return encodePNG(size, size, buf);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
for (const size of SIZES) {
  const png = renderIcon(size);
  const filePath = path.join(OUT_DIR, `icon${size}.png`);
  fs.writeFileSync(filePath, png);
  console.log(`Generated ${filePath}`);
}
