// npm run icons: draws the home-screen icons (a counter on the tactics board).
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync } from 'node:fs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('..', import.meta.url).pathname;
const font = readFileSync(`${root}fonts/archivo-latin-wdth-normal.woff2`).toString('base64');

// Full bleed, with everything inside the middle 80% so a round mask can't cut it.
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">
  <rect width="512" height="512" fill="#1D6A45"/>
  <path fill="#19603E" d="M0 0h512v102H0zM0 205h512v102H0zM0 410h512v102H0z"/>
  <g fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="9">
    <path d="M0 256h512M150 0v70h212V0M150 512v-70h212v70"/><circle cx="256" cy="256" r="190"/>
  </g>
  <circle cx="256" cy="268" r="150" fill="#000" opacity=".3"/>
  <circle cx="256" cy="256" r="150" fill="#FFDD2E"/>
  <circle cx="256" cy="256" r="117" fill="#fff"/>
  <text x="256" y="300" text-anchor="middle" font-family="A" font-size="124" font-weight="900" font-stretch="125%" fill="#0F211A">XI</text>
</svg>`;

mkdirSync(`${root}icons`, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, size] of [['icon-192', 192], ['icon-512', 512], ['apple-touch-icon', 180]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>@font-face{font-family:A;src:url(data:font/woff2;base64,${font});font-weight:100 900;font-stretch:62% 125%}body{margin:0;height:100vh}svg{display:block}</style>${svg}`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${root}icons/${name}.png` });
}
await browser.close();
