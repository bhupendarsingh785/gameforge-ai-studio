/**
 * browser_test.js — ASLI browser me test. Har second screenshot + state.
 *
 * Kyun: headless `--screenshot` ek hi frame leta hai, rAF nahi chalta.
 * Isliye demo me "0 fps" dikh raha tha — loop chala hi nahi.
 * 628 test pass the par asli game nahi chala.
 *
 * Yeh tool: puppeteer se asli Chrome, page zinda rehta hai, har second
 * screenshot + JS state padhta hai.
 *
 *   node tools/browser_test.js games/demo/index.html
 *   node tools/browser_test.js games/robot-lab/index.html --seconds 6
 */
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');

const CHROME = ['/usr/local/bin/chromium', '/usr/local/bin/google-chrome',
                '/usr/local/bin/google-chrome-stable', '/usr/bin/chromium',
                '/usr/bin/google-chrome'].find(p => fs.existsSync(p));

function arg(name, def) {
  const i = process.argv.indexOf(name);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : def;
}

(async () => {
  const file = process.argv[2] || 'games/demo/index.html';
  const seconds = parseInt(arg('--seconds', '5'), 10);
  const outDir = arg('--out', '/tmp/shots/run');
  fs.mkdirSync(outDir, { recursive: true });

  if (!CHROME) { console.log('❌ chrome nahi mila'); process.exit(1); }

  const url = 'file://' + path.resolve(file);
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
           '--window-size=800,600', '--allow-file-access-from-files']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 800, height: 600 });

  const errors = [];
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });

  await page.goto(url, { waitUntil: 'load', timeout: 20000 });

  // globals check
  const globals = await page.evaluate(() =>
    Object.keys(window).filter(k => /^GF/.test(k)));

  console.log('═'.repeat(62));
  console.log('BROWSER TEST — ' + file);
  console.log('═'.repeat(62));
  console.log('globals: ' + (globals.length ? globals.join(', ') : '❌ koi nahi'));

  // INPUT simulation — kya game input leta hai?
  const inputTest = arg('--input', '');
  if (inputTest) {
    await page.focus('body').catch(() => { /* fallback: focus fail ho to bhi test chale */ });
    const keys = inputTest.split(',');
    for (const k of keys) {
      const [key, ms] = k.split(':');
      await page.keyboard.down(key);
      await new Promise(r => setTimeout(r, parseInt(ms || '400', 10)));
      await page.keyboard.up(key);
    }
    await new Promise(r => setTimeout(r, 200));
  }

  const frames = [];
  for (let s = 0; s < seconds; s++) {
    await new Promise(r => setTimeout(r, 1000));
    const shot = path.join(outDir, `f${s}.png`);
    await page.screenshot({ path: shot });

    // page se state padho — jo bhi mile
    const state = await page.evaluate(() => {
      const out = {};
      // FPS text HUD se
      const hud = document.body.innerText.split('\n').filter(Boolean);
      out.hud = hud.slice(0, 3);
      // canvas non-blank?
      const cv = document.querySelector('canvas');
      if (cv) {
        out.canvas = cv.width + 'x' + cv.height;
        try {
          const g = cv.getContext('2d');
          const d = g.getImageData(0, 0, cv.width, cv.height).data;
          let nonBlank = 0, sum = 0;
          for (let i = 0; i < d.length; i += 4 * 97) {
            if (d[i] + d[i+1] + d[i+2] > 30) nonBlank++;
            sum += d[i] + d[i+1] + d[i+2];
          }
          out.nonBlankPct = Math.round(nonBlank / (d.length / (4 * 97)) * 100);
          out.avgBright = Math.round(sum / (d.length / (4 * 97)) / 3);
        } catch (e) { out.canvasErr = e.message; }
      }
      return out;
    });
    frames.push({ s, shot, state });
    const hud = (state.hud || []).join(' | ').slice(0, 60);
    console.log(`  t=${s}s  canvas=${state.canvas || '-'}  ink=${state.nonBlankPct || 0}%  HUD: ${hud}`);
  }

  // frames compare — kuch badla?
  const { execSync } = require('child_process');
  let changed = 0;
  for (let i = 1; i < frames.length; i++) {
    try {
      const r = execSync(
        `python3 -c "from PIL import Image,ImageChops;import sys;a=Image.open('${frames[i-1].shot}').convert('RGB');b=Image.open('${frames[i].shot}').convert('RGB');d=ImageChops.difference(a,b);print(sum(d.convert('L').getdata()))"`,
        { encoding: 'utf8' }).trim();
      if (parseInt(r, 10) > 1000) changed++;
      frames[i].pixDiff = parseInt(r, 10);
    } catch (e) { frames[i].pixDiff = -1; }
  }

  console.log('─'.repeat(62));
  console.log(`frames badle: ${changed}/${frames.length - 1}`);
  if (errors.length) {
    console.log('❌ errors:');
    errors.slice(0, 5).forEach(e => console.log('   ' + e.slice(0, 100)));
  } else {
    console.log('✅ koi page error nahi');
  }
  console.log('screenshots: ' + outDir);

  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch(e => { console.log('❌ ' + e.message); process.exit(1); });
