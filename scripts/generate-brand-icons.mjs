import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const publicDir = path.resolve('public');

// Core luxury emblem paths in a 64x64 coordinate space
const EMBLEM_CORE = `
  <circle cx="32" cy="32" r="21.5" stroke="#FAF7EE" stroke-opacity="0.2" stroke-width="1" />
  <path
    d="M 32 7.5 V 11.2 M 56.5 32 H 52.8 M 32 56.5 V 52.8 M 7.5 32 H 11.2"
    stroke="#FAF7EE"
    stroke-opacity="0.42"
    stroke-width="1.25"
    stroke-linecap="round"
  />
  <circle cx="30.5" cy="30.5" r="14.5" stroke="#FAF7EE" stroke-width="2.8" />
  <path
    d="M 25.5 39 V 22.5 H 36.2 M 25.5 30.5 H 33.2"
    stroke="#FAF7EE"
    stroke-width="3.1"
    stroke-linecap="round"
    stroke-linejoin="round"
  />
  <path
    d="M 40.9 40.9 L 49.2 49.2"
    stroke="#F95C4B"
    stroke-width="3.6"
    stroke-linecap="round"
  />
  <circle cx="36.6" cy="30.5" r="2.3" fill="#F95C4B" />
`;

// 1. Standard 512x512 luxury glass squircle icon SVG
const icon512Svg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512" fill="none">
  <defs>
    <linearGradient id="bg" x1="32" y1="32" x2="480" y2="480" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#3E4637" />
      <stop offset="55%" stop-color="#31372B" />
      <stop offset="100%" stop-color="#23281F" />
    </linearGradient>
    <linearGradient id="sheen" x1="16" y1="16" x2="368" y2="384" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FAF7EE" stop-opacity="0.18" />
      <stop offset="100%" stop-color="#FAF7EE" stop-opacity="0" />
    </linearGradient>
    <linearGradient id="rim" x1="16" y1="16" x2="496" y2="496" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FAF7EE" stop-opacity="0.28" />
      <stop offset="100%" stop-color="#FAF7EE" stop-opacity="0.06" />
    </linearGradient>
  </defs>
  <rect x="16" y="16" width="480" height="480" rx="128" fill="url(#bg)" />
  <path d="M 144 16 H 368 L 144 496 H 144 C 73.3 496 16 438.7 16 368 V 144 C 16 73.3 73.3 16 144 16 Z" fill="url(#sheen)" />
  <rect x="22" y="22" width="468" height="468" rx="122" stroke="url(#rim)" stroke-width="10" />
  <g transform="scale(8)">
    ${EMBLEM_CORE}
  </g>
</svg>
`;

// 2. Maskable 512x512 icon SVG (Full-bleed Obsidian canvas with 20% safe-zone padding)
const maskable512Svg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512" fill="none">
  <defs>
    <linearGradient id="m-bg" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#3E4637" />
      <stop offset="55%" stop-color="#31372B" />
      <stop offset="100%" stop-color="#23281F" />
    </linearGradient>
    <linearGradient id="m-sheen" x1="0" y1="0" x2="360" y2="380" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FAF7EE" stop-opacity="0.14" />
      <stop offset="100%" stop-color="#FAF7EE" stop-opacity="0" />
    </linearGradient>
  </defs>
  <rect width="512" height="512" fill="url(#m-bg)" />
  <polygon points="0,0 368,0 144,512 0,512" fill="url(#m-sheen)" />
  <g transform="translate(76.8, 76.8) scale(5.6)">
    ${EMBLEM_CORE}
  </g>
</svg>
`;

// 3. Apple Touch Icon 180x180 SVG (Full-bleed rounded iOS surface)
const appleTouchSvg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180" width="180" height="180" fill="none">
  <defs>
    <linearGradient id="a-bg" x1="10" y1="10" x2="170" y2="170" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#3E4637" />
      <stop offset="55%" stop-color="#31372B" />
      <stop offset="100%" stop-color="#23281F" />
    </linearGradient>
    <linearGradient id="a-sheen" x1="0" y1="0" x2="128" y2="140" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FAF7EE" stop-opacity="0.18" />
      <stop offset="100%" stop-color="#FAF7EE" stop-opacity="0" />
    </linearGradient>
    <linearGradient id="a-rim" x1="4" y1="4" x2="176" y2="176" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FAF7EE" stop-opacity="0.28" />
      <stop offset="100%" stop-color="#FAF7EE" stop-opacity="0.06" />
    </linearGradient>
  </defs>
  <rect width="180" height="180" rx="40" fill="url(#a-bg)" />
  <path d="M 44 0 H 128 L 44 180 H 40 C 17.9 180 0 162.1 0 140 V 40 C 0 17.9 17.9 0 40 0 Z" fill="url(#a-sheen)" />
  <rect x="2" y="2" width="176" height="176" rx="38" stroke="url(#a-rim)" stroke-width="2" />
  <g transform="translate(8, 8) scale(2.5625)">
    ${EMBLEM_CORE}
  </g>
</svg>
`;

async function buildIcons() {
  console.log('Generating luxury glass brand assets in', publicDir);

  await sharp(Buffer.from(appleTouchSvg))
    .resize(180, 180)
    .png()
    .toFile(path.join(publicDir, 'apple-touch-icon.png'));
  console.log('Created apple-touch-icon.png (180x180)');

  await sharp(Buffer.from(icon512Svg))
    .resize(192, 192)
    .png()
    .toFile(path.join(publicDir, 'pwa-192x192.png'));
  console.log('Created pwa-192x192.png (192x192)');

  await sharp(Buffer.from(icon512Svg))
    .resize(512, 512)
    .png()
    .toFile(path.join(publicDir, 'pwa-512x512.png'));
  console.log('Created pwa-512x512.png (512x512)');

  await sharp(Buffer.from(maskable512Svg))
    .resize(512, 512)
    .png()
    .toFile(path.join(publicDir, 'pwa-maskable-512x512.png'));
  console.log('Created pwa-maskable-512x512.png (512x512 maskable)');

  await sharp(Buffer.from(icon512Svg))
    .resize(32, 32)
    .png()
    .toFile(path.join(publicDir, 'favicon-32x32.png'));
  console.log('Created favicon-32x32.png (32x32)');

  await sharp(Buffer.from(icon512Svg))
    .resize(48, 48)
    .png()
    .toFile(path.join(publicDir, 'favicon-48x48.png'));
  console.log('Created favicon-48x48.png (48x48)');

  const buf16 = await sharp(Buffer.from(icon512Svg)).resize(16, 16).png().toBuffer();
  const buf32 = await sharp(Buffer.from(icon512Svg)).resize(32, 32).png().toBuffer();

  const icoHeader = Buffer.alloc(6);
  icoHeader.writeUInt16LE(0, 0);
  icoHeader.writeUInt16LE(1, 2);
  icoHeader.writeUInt16LE(2, 4);

  const dirEntry16 = Buffer.alloc(16);
  dirEntry16.writeUInt8(16, 0);
  dirEntry16.writeUInt8(16, 1);
  dirEntry16.writeUInt8(0, 2);
  dirEntry16.writeUInt8(0, 3);
  dirEntry16.writeUInt16LE(1, 4);
  dirEntry16.writeUInt16LE(32, 6);
  dirEntry16.writeUInt32LE(buf16.length, 8);
  dirEntry16.writeUInt32LE(6 + 16 + 16, 12);

  const dirEntry32 = Buffer.alloc(16);
  dirEntry32.writeUInt8(32, 0);
  dirEntry32.writeUInt8(32, 1);
  dirEntry32.writeUInt8(0, 2);
  dirEntry32.writeUInt8(0, 3);
  dirEntry32.writeUInt16LE(1, 4);
  dirEntry32.writeUInt16LE(32, 6);
  dirEntry32.writeUInt32LE(buf32.length, 8);
  dirEntry32.writeUInt32LE(6 + 16 + 16 + buf16.length, 12);

  const icoBuffer = Buffer.concat([icoHeader, dirEntry16, dirEntry32, buf16, buf32]);
  fs.writeFileSync(path.join(publicDir, 'favicon.ico'), icoBuffer);
  console.log('Created favicon.ico with 16x16 and 32x32 PNG frames');
}

buildIcons().catch((err) => {
  console.error('Error generating icons:', err);
  process.exit(1);
});
