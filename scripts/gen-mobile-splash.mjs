#!/usr/bin/env node
// Generates the Mochi-branded Capacitor splash images for every Android
// density bucket. Run after `npx cap add android` (which restores the default
// Capacitor splash) or whenever the brand mark changes.

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const root = path.resolve(import.meta.dirname, '..');
const resDir = path.join(root, 'mochi', 'android', 'app', 'src', 'main', 'res');

const SIZES = [
  ['drawable', 480, 320],
  ['drawable-land-mdpi', 480, 320],
  ['drawable-land-hdpi', 800, 480],
  ['drawable-land-xhdpi', 1280, 720],
  ['drawable-land-xxhdpi', 1600, 960],
  ['drawable-land-xxxhdpi', 1920, 1280],
  ['drawable-port-mdpi', 320, 480],
  ['drawable-port-hdpi', 480, 800],
  ['drawable-port-xhdpi', 720, 1280],
  ['drawable-port-xxhdpi', 960, 1600],
  ['drawable-port-xxxhdpi', 1280, 1920]
];

function splashSvg(width, height) {
  const scale = Math.max(0.7, Math.min(2.4, Math.min(width, height) / 480));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="#090b10"/>
  <g transform="translate(${width / 2} ${height / 2}) scale(${scale})">
    <g transform="translate(-48 -48) scale(3)">
      <defs>
        <linearGradient id="mochiSplashGradient" x1="4" y1="3" x2="28" y2="29" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#22d3ee"/>
          <stop offset="100%" stop-color="#0ea5e9"/>
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="28" height="28" rx="8" fill="url(#mochiSplashGradient)" fill-opacity="0.16" stroke="url(#mochiSplashGradient)" stroke-width="1.6"/>
      <path d="M16 7.5L23.5 11.8V20.2L16 24.5L8.5 20.2V11.8L16 7.5Z" fill="url(#mochiSplashGradient)" fill-opacity="0.28" stroke="url(#mochiSplashGradient)" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M8.5 11.8L16 16L23.5 11.8M16 16V24.5" stroke="url(#mochiSplashGradient)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="16" cy="16" r="2.1" fill="#ffffff"/>
    </g>
    <text x="0" y="82" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="30" font-weight="700" letter-spacing="8" fill="#fff6e7">MOCHI</text>
  </g>
</svg>`;
}

for (const [bucket, width, height] of SIZES) {
  const dir = path.join(resDir, bucket);
  fs.mkdirSync(dir, { recursive: true });
  const target = path.join(dir, 'splash.png');
  await sharp(Buffer.from(splashSvg(width, height))).png().toFile(target);
  console.log(`${bucket}: ${width}x${height}`);
}
