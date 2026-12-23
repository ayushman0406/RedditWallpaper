// Draws the app icon and writes the AppIcon set.  node Art/icon.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const out = path.join(__dirname, '../RedditWallpaper/Assets.xcassets/AppIcon.appiconset');
// The macOS icon grid: an 824pt rounded square on a 1024pt canvas.
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
<defs>
 <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2B1B6B"/><stop offset=".42" stop-color="#B02E86"/><stop offset=".72" stop-color="#FF7A59"/><stop offset="1" stop-color="#FFC371"/></linearGradient>
 <linearGradient id="sun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF6D6"/><stop offset="1" stop-color="#FFC766"/></linearGradient>
 <linearGradient id="h1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8E2F7F"/><stop offset="1" stop-color="#5A1F6E"/></linearGradient>
 <linearGradient id="h2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4B1C66"/><stop offset="1" stop-color="#2A1150"/></linearGradient>
 <linearGradient id="h3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#24104A"/><stop offset="1" stop-color="#120730"/></linearGradient>
 <radialGradient id="halo"><stop offset="0" stop-color="#FFE3A0" stop-opacity=".85"/><stop offset="1" stop-color="#FFB070" stop-opacity="0"/></radialGradient>
 <linearGradient id="edge" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".3" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#fff" stop-opacity=".12"/></linearGradient>
 <clipPath id="c"><path d="M285 100H739C872 100 924 152 924 285V739C924 872 872 924 739 924H285C152 924 100 872 100 739V285C100 152 152 100 285 100Z"/></clipPath>
 <filter id="s" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="12" stdDeviation="14" flood-opacity=".34"/></filter>
</defs>
<path filter="url(#s)" d="M285 100H739C872 100 924 152 924 285V739C924 872 872 924 739 924H285C152 924 100 872 100 739V285C100 152 152 100 285 100Z" fill="#2B1B6B"/>
<g clip-path="url(#c)">
 <rect width="1024" height="1024" fill="url(#sky)"/>
 <circle cx="512" cy="452" r="400" fill="url(#halo)"/>
 <circle cx="512" cy="452" r="196" fill="url(#sun)"/>
 <path d="M458 362C458 344 476 334 491 343L632 431C647 440 647 464 632 473L491 561C476 570 458 560 458 542Z" fill="#C93A7E"/>
 <path d="M60 690C190 560 300 600 420 672S690 730 800 610C860 548 930 560 980 600V960H60Z" fill="url(#h1)"/>
 <path d="M60 760C200 690 330 690 470 752S760 800 980 690V960H60Z" fill="url(#h2)"/>
 <path d="M60 850C240 780 420 800 580 842S850 860 980 806V960H60Z" fill="url(#h3)"/>
</g>
<path d="M285 103H739C870 103 921 154 921 285V739C921 870 870 921 739 921H285C154 921 103 870 103 739V285C103 154 154 103 285 103Z" fill="none" stroke="url(#edge)" stroke-width="6"/>
</svg>`;
(async () => {
  const b = await chromium.launch();
  const images = [];
  for (const [pt, scale] of [[16, 1], [16, 2], [32, 1], [32, 2], [128, 1], [128, 2], [256, 1], [256, 2], [512, 1], [512, 2]]) {
    const px = pt * scale, file = `icon_${pt}x${pt}${scale === 2 ? '@2x' : ''}.png`;
    const p = await b.newPage({ viewport: { width: px, height: px } });
    await p.setContent(`<style>body{margin:0}svg{display:block;width:${px}px;height:${px}px}</style>${svg}`);
    await p.screenshot({ path: path.join(out, file), omitBackground: true });
    images.push({ filename: file, idiom: 'mac', scale: `${scale}x`, size: `${pt}x${pt}` });
    await p.close();
  }
  fs.writeFileSync(path.join(out, 'Contents.json'), JSON.stringify({ images, info: { author: 'xcode', version: 1 } }, null, 2) + '\n');
  await b.close();
})();
