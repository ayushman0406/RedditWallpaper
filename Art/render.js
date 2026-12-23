// Renders the scenes to stills and 4K HEVC loops.
//   node Art/render.js still <scene|all> <outDir> [p] [width]
//   node Art/render.js loop  <scene|all> <outDir> [seconds] [fps] [width] [crf]
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

async function openPage(width) {
  const browser = await chromium.launch();
  const height = Math.round(width * 9 / 16);
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  await page.setContent(`<canvas id="c" width="${width}" height="${height}"></canvas>`);
  await page.addScriptTag({ path: path.join(__dirname, 'scenes.js') });
  await page.evaluate(() => {
    const canvas = document.getElementById('c');
    const c = canvas.getContext('2d', { willReadFrequently: true });
    // A fixed grain hides banding in the gradients and costs the encoder nothing.
    const grain = document.createElement('canvas'); grain.width = grain.height = 256;
    const g = grain.getContext('2d'), d = g.createImageData(256, 256), r = rng(4242);
    for (let i = 0; i < d.data.length; i += 4) { const v = r() > 0.5 ? 255 : 0; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 3 + r() * 3; }
    g.putImageData(d, 0, 0);
    window.frame = (name, p, type, q) => {
      c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      c.clearRect(0, 0, canvas.width, canvas.height);
      c.save(); c.scale(canvas.width / W, canvas.height / H); scenes[name].draw(c, p % 1); c.restore();
      c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = c.createPattern(grain, 'repeat'); c.fillRect(0, 0, canvas.width, canvas.height);
      return canvas.toDataURL(type, q).split(',')[1];
    };
  });
  return { browser, page };
}

(async () => {
  const [mode, which, outDir, a, b, w, crf] = process.argv.slice(2);
  fs.mkdirSync(outDir, { recursive: true });
  const width = Number(mode === 'still' ? b : w) || 3840;
  const { browser, page } = await openPage(width);
  const names = which === 'all' ? await page.evaluate(() => Object.keys(scenes)) : which.split(',');
  for (const name of names) {
    if (mode === 'still') {
      const data = await page.evaluate(([n, p]) => frame(n, p, 'image/jpeg', 0.92), [name, Number(a) || 0]);
      fs.writeFileSync(path.join(outDir, `${name}.jpg`), Buffer.from(data, 'base64'));
      continue;
    }
    const seconds = Number(a) || 12, fps = Number(b) || 30, total = Math.round(seconds * fps);
    const out = path.join(outDir, `${name}.mp4`);
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
      '-an', '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p10le', '-c:v', 'libx265', '-preset', 'medium', '-crf', String(crf || 25),
      '-x265-params', 'log-level=error:pools=2:keyint=60:colorprim=bt709:transfer=bt709:colormatrix=bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
      '-tag:v', 'hvc1', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
    for (let i = 0; i < total; i++) {
      const data = await page.evaluate(([n, p]) => frame(n, p, 'image/jpeg', 0.95), [name, i / total]);
      if (!ff.stdin.write(Buffer.from(data, 'base64'))) await new Promise(r => ff.stdin.once('drain', r));
    }
    ff.stdin.end();
    await new Promise((res, rej) => ff.on('close', code => (code ? rej(new Error(`ffmpeg ${code}`)) : res())));
    console.log(name, (fs.statSync(out).size / 1e6).toFixed(1), 'MB');
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
