import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";

const root = resolve(import.meta.dirname, "..");
const srcLogo = resolve(root, "build/gad-logo.webp");
const outDir = resolve(root, "build");
const publicDir = resolve(root, "public");

mkdirSync(outDir, { recursive: true });
mkdirSync(publicDir, { recursive: true });

// Compose GAD logo onto a crisp dark rounded-feeling square canvas for Windows taskbar/desktop visibility
// Wait: gad-logo.webp is black mark on white; keeping white rounded tile with subtle dark rim reads razor-sharp on Windows dark taskbar
async function buildBaseSquare(size) {
  const pad = Math.round(size * 0.08);
  const inner = size - pad * 2;
  const logoBuf = await sharp(srcLogo)
    .resize(inner, inner, { fit: "contain", background: { r: 255, g: 255, b: 255, alpha: 1 } })
    .png()
    .toBuffer();

  return sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    },
  })
    .composite([{ input: logoBuf, left: pad, top: pad }])
    .png()
    .toBuffer();
}

// Build multi-resolution PNG-encoded ICO (supported natively by Windows Vista+)
function encodeIco(pngBuffers, sizes) {
  const count = pngBuffers.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // ICO type
  header.writeUInt16LE(count, 4);

  const entries = [];
  let offset = 6 + count * 16;
  for (let i = 0; i < count; i++) {
    const size = sizes[i];
    const buf = pngBuffers[i];
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(buf.length, 8);
    entry.writeUInt32LE(offset, 12);
    entries.push(entry);
    offset += buf.length;
  }
  return Buffer.concat([header, ...entries, ...pngBuffers]);
}

const icon512 = await buildBaseSquare(512);
writeFileSync(resolve(outDir, "icon.png"), icon512);
writeFileSync(resolve(publicDir, "gad-logo.png"), icon512);

const icoSizes = [16, 32, 48, 64, 128, 256];
const icoPngs = await Promise.all(icoSizes.map((s) => buildBaseSquare(s)));
writeFileSync(resolve(outDir, "icon.ico"), encodeIco(icoPngs, icoSizes));

console.log("Generated build/icon.ico, build/icon.png, and public/gad-logo.png");
