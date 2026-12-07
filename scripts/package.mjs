import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const pkg = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'package.json'), 'utf-8')
);
const VERSION = pkg.version || '1.0.0';
const RELEASE_DIR = path.join(ROOT, 'release');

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

function collectFiles(baseDir, currentDir = baseDir, acc = []) {
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      collectFiles(baseDir, fullPath, acc);
    } else {
      const rel = path.relative(baseDir, fullPath).split(path.sep).join('/');
      acc.push({ rel, fullPath });
    }
  }
  return acc;
}

function createZipBuffer(sourceDir) {
  const files = collectFiles(sourceDir);
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const file of files) {
    const raw = fs.readFileSync(file.fullPath);
    const compressed = zlib.deflateRawSync(raw, { level: 9 });
    const nameBuf = Buffer.from(file.rel, 'utf-8');
    const crc = crc32(raw);

    // Local file header (30 bytes + name)
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); // signature
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0x0800, 6); // UTF-8 flag
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt16LE(0, 10); // mod time
    local.writeUInt16LE(0, 12); // mod date
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28); // extra len

    localParts.push(local, nameBuf, compressed);

    // Central directory header (46 bytes + name)
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); // signature
    central.writeUInt16LE(20, 4); // version made by
    central.writeUInt16LE(20, 6); // version needed
    central.writeUInt16LE(0x0800, 8); // UTF-8 flag
    central.writeUInt16LE(8, 10); // deflate
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30); // extra len
    central.writeUInt16LE(0, 32); // comment len
    central.writeUInt16LE(0, 34); // disk start
    central.writeUInt16LE(0, 36); // internal attrs
    central.writeUInt32LE(0, 38); // external attrs
    central.writeUInt32LE(offset, 42);

    centralParts.push(central, nameBuf);
    offset += local.length + nameBuf.length + compressed.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // EOCD signature
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

function main() {
  const chromeDir = path.join(ROOT, 'dist', 'chrome');
  const firefoxDir = path.join(ROOT, 'dist', 'firefox');

  if (!fs.existsSync(chromeDir) || !fs.existsSync(firefoxDir)) {
    console.error('請先執行 npm run build 產生 dist/chrome 與 dist/firefox！');
    process.exit(1);
  }

  fs.mkdirSync(RELEASE_DIR, { recursive: true });

  const chromeZip = path.join(
    RELEASE_DIR,
    `LumiTranslate-AI-v${VERSION}-chrome-edge.zip`
  );
  const firefoxXpi = path.join(
    RELEASE_DIR,
    `LumiTranslate-AI-v${VERSION}-firefox.xpi`
  );

  fs.writeFileSync(chromeZip, createZipBuffer(chromeDir));
  fs.writeFileSync(firefoxXpi, createZipBuffer(firefoxDir));

  console.log(`✓ Chrome / Edge 安裝與上架包 -> ${chromeZip}`);
  console.log(`✓ Firefox 附加元件包 (.xpi)  -> ${firefoxXpi}`);
}

main();
