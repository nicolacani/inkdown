// Generates build/icon.icns from an inline SVG using @resvg/resvg-js + iconutil.
import { Resvg } from '@resvg/resvg-js';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const buildDir = path.join(root, 'build');
const iconset = path.join(buildDir, 'icon.iconset');

// "Ink on paper": warm paper tile, ink drop, downward chevron in the accent
// orange - the drop is the ink, the chevron is the "down" in Markdown.
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="paper" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fbfaf6"/>
      <stop offset="1" stop-color="#eee7da"/>
    </linearGradient>
    <linearGradient id="ink" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#423b31"/>
      <stop offset="1" stop-color="#171410"/>
    </linearGradient>
    <filter id="blur" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="16"/>
    </filter>
  </defs>
  <rect x="0" y="0" width="1024" height="1024" rx="228" ry="228" fill="url(#paper)"/>
  <rect x="3" y="3" width="1018" height="1018" rx="225" ry="225" fill="none" stroke="#000000" stroke-opacity="0.05" stroke-width="6"/>
  <ellipse cx="512" cy="848" rx="235" ry="30" fill="#000" opacity="0.15" filter="url(#blur)"/>
  <path d="M 512 190
    C 465 320, 277 425, 277 600
    A 235 235 0 1 0 747 600
    C 747 425, 559 320, 512 190 Z" fill="url(#ink)"/>
  <path d="M 402 578 L 512 690 L 622 578" fill="none" stroke="#c4582f"
    stroke-width="60" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

const sizes = [
  ['icon_16x16.png', 16],
  ['icon_16x16@2x.png', 32],
  ['icon_32x32.png', 32],
  ['icon_32x32@2x.png', 64],
  ['icon_128x128.png', 128],
  ['icon_128x128@2x.png', 256],
  ['icon_256x256.png', 256],
  ['icon_256x256@2x.png', 512],
  ['icon_512x512.png', 512],
  ['icon_512x512@2x.png', 1024],
];

fs.rmSync(iconset, { recursive: true, force: true });
fs.mkdirSync(iconset, { recursive: true });

function render(size) {
  const r = new Resvg(SVG, { fitTo: { mode: 'width', value: size } });
  return r.render().asPng();
}

for (const [name, size] of sizes) {
  fs.writeFileSync(path.join(iconset, name), render(size));
}
// Standalone PNG fallback.
fs.writeFileSync(path.join(buildDir, 'icon.png'), render(512));

execFileSync('iconutil', ['-c', 'icns', iconset, '-o', path.join(buildDir, 'icon.icns')]);
console.log('✓ build/icon.icns generated');
