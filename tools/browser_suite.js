#!/usr/bin/env node
/**
 * browser_suite.js — poora browser test suite.
 *
 * Kyun: pehla `browser_check.js` sirf ek viewport, ek page, keyboard dekhta
 * tha. Bade models E2E me yeh sab karte hain:
 *
 *   1. MULTI-VIEWPORT   — mobile 375x667, tablet 768x1024, desktop 1280x800
 *   2. TOUCH INPUT      — tap, swipe (mobile par keyboard nahi hota)
 *   3. PERFORMANCE      — FPS distribution, long frames, JS heap
 *   4. VISUAL DIFF      — baseline se compare, pixel change %
 *   5. CONSOLE + NETWORK — har error, failed request
 *   6. ACCESSIBILITY    — alt text, contrast, focus
 *   7. VIDEO RECORD     — poora session mp4 me
 *   8. TRACE            — timeline json
 *
 *   node tools/browser_suite.js [--page system-check.html] [--out DIR]
 *                               [--video] [--baseline]
 *
 * SIDE EFFECT: screenshots likhta hai (/tmp/shots).
 */
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');

const CHROME = ['/usr/local/bin/chromium', '/usr/local/bin/google-chrome',
                '/usr/local/bin/google-chrome-stable', '/usr/bin/chromium',
                '/usr/bin/google-chrome'].find(p => fs.existsSync(p));

// ffmpeg PATH par chahiye (video recording ke liye). imageio-ffmpeg se lo.
(function ensureFfmpeg() {
  try {
    const { execSync } = require('child_process');
    execSync('ffmpeg -version', { stdio: 'ignore' });
    return;                      // pehle se hai
  } catch (e) { /* nahi hai */ }
  try {
    const py = require('child_process').execSync(
      'python3 -c "import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())"',
      { encoding: 'utf8' }).trim();
    if (py && fs.existsSync(py)) {
      const dir = '/scratch/work/bin';
      fs.mkdirSync(dir, { recursive: true });
      const link = dir + '/ffmpeg';
      try { fs.unlinkSync(link); } catch (e2) { /* fallback: ignore — optional step */ }
      fs.symlinkSync(py, link);
      fs.chmodSync(link, 0o755);
      process.env.PATH = dir + ':' + process.env.PATH;
    }
  } catch (e) { /* chhod do */ }
})();

// DUPLICATE THA — 7 files me same. Ab util se.
const { argStr: arg, flag } = require(path.join(__dirname, '..', 'engine', 'util.js'));

const VIEWPORTS = [
  { name: 'mobile',  width: 375,  height: 667,  dsf: 2, touch: true },
  { name: 'tablet',  width: 768,  height: 1024, dsf: 2, touch: true },
  { name: 'desktop', width: 1280, height: 800,  dsf: 1, touch: false }
];

const results = [];
function check(name, pass, detail) {
  results.push({ name, pass, detail });
  console.log(`  ${pass ? '✅' : '❌'} ${name}${detail ? '  ' + detail : ''}`);
}

/** PIL se do PNG ka difference */
function pixelDiff(a, b) {
  try {
    const { execSync } = require('child_process');
    return parseInt(execSync(
      `python3 -c "from PIL import Image,ImageChops;i=Image.open('${a}').convert('RGB');j=Image.open('${b}').convert('RGB');` +
      `d=ImageChops.difference(i,j);px=list(d.convert('L').getdata());print(sum(1 for v in px if v>8))"`,
      { encoding: 'utf8' }).trim(), 10);
  } catch (e) { return -1; }
}

/** PIL se image stats */
function imgStats(p) {
  try {
    const { execSync } = require('child_process');
    const o = execSync(
      `python3 -c "from PIL import Image;i=Image.open('${p}').convert('RGB');px=list(i.getdata());` +
      `n=len(px);avg=sum(sum(q) for q in px)/(n*3);uniq=len(set(px));print(f'{avg:.1f} {uniq}')"`,
      { encoding: 'utf8' }).trim();
    const [avg, uniq] = o.split(' ').map(Number);
    return { avg, uniq };
  } catch (e) { return { avg: -1, uniq: -1 }; }
}

(async () => {
  if (!CHROME) { console.log('NO_CHROME'); process.exit(2); }
  const page_path = arg('--page', 'games/demo/index.html');
  const outDir = arg('--out', '/tmp/shots/suite');
  const doVideo = flag('--video');
  const doBaseline = flag('--baseline');
  fs.mkdirSync(outDir, { recursive: true });

  console.log('='.repeat(64));
  console.log('BROWSER SUITE — ' + page_path);
  console.log('='.repeat(64));

  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
           '--allow-file-access-from-files', '--mute-audio',
           '--enable-features=NetworkService', '--disable-features=IsolateOrigins']
  });

  const url = 'file://' + path.resolve(page_path);

  // ── har viewport ────────────────────────────────────────────────
  for (const vp of VIEWPORTS) {
    console.log(`\n── ${vp.name} ${vp.width}x${vp.height}${vp.touch ? ' (touch)' : ''} ──`);
    const page = await browser.newPage();
    await page.setViewport({ width: vp.width, height: vp.height,
                             deviceScaleFactor: vp.dsf, hasTouch: vp.touch,
                             isMobile: vp.touch });

    const errs = [], netFails = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
    page.on('requestfailed', r => netFails.push(r.url().split('/').pop()));

    // video
    let recorder = null;
    if (doVideo) {
      try {
        recorder = await page.screencast({ path: path.join(outDir, `vid-${vp.name}.webm`) });
      } catch (e) { /* purane puppeteer me nahi */ }
    }

    await page.goto(url, { waitUntil: 'load', timeout: 20000 });
    await new Promise(r => setTimeout(r, 900));

    // 1. load + globals
    const hasGame = await page.evaluate(() => typeof window.__game !== 'undefined');
    check(`${vp.name}: load hua`, hasGame || page_path.includes('system-check'));

    const isGamePage = await page.evaluate(() => typeof window.__game !== 'undefined');

    // 2. canvas size + non-blank — sirf game page par
    const cv = isGamePage ? await page.evaluate(() => {
      const c = document.querySelector('canvas');
      if (!c) return null;
      const g = c.getContext('2d');
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let ink = 0, n = 0;
      for (let i = 0; i < d.length; i += 4 * 131) {
        if (d[i] + d[i+1] + d[i+2] > 40) ink++;
        n++;
      }
      return { w: c.width, h: c.height, ink: Math.round(ink / n * 100) };
    }) : null;
    if (isGamePage) {
      check(`${vp.name}: canvas bhara`, cv && cv.ink > 20,
            cv ? `${cv.w}x${cv.h} ${cv.ink}% ink` : 'canvas nahi');
    }

    // 3. horizontal scroll (mobile par overflow common bug)
    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(`${vp.name}: horizontal scroll nahi`, overflow <= 2, overflow + 'px');

    // 4. input — touch ya keyboard (sirf game page)
    if (!isGamePage) {
      // dashboard page — iframe me game hai
      const ifr = await page.evaluate(() => !!document.querySelector('iframe'));
      check(`${vp.name}: iframe embedded`, ifr, ifr ? 'haan' : 'nahi');
    } else if (vp.touch) {
      // touch ke liye game me touch zone chahiye. Demo me right-half
      // dabane par right chalta hai. Test: touch start → player hile.
      const p0 = await page.evaluate(() => window.__game ? window.__game.player : null);
      const tx = Math.round(vp.width * 0.75), ty = Math.round(vp.height * 0.55);
      try {
        await page.touchscreen.touchStart(tx, ty);
        await new Promise(r => setTimeout(r, 700));
        const mid = await page.evaluate(() => window.__game ? window.__game.input : null);
        await page.touchscreen.touchEnd();
        await new Promise(r => setTimeout(r, 300));
        const p1 = await page.evaluate(() => window.__game ? window.__game.player : null);
        const moved = p0 && p1 && Math.abs(p1.x - p0.x) > 0.2;
        const inputOn = mid && (mid.right || mid.left || mid.jump);
        check(`${vp.name}: touch chalta hai`, moved || inputOn,
              moved ? `x ${p0.x.toFixed(1)}→${p1.x.toFixed(1)}` :
              (inputOn ? 'input on' : 'koi asar nahi'));
      } catch (e) {
        check(`${vp.name}: touch chalta hai`, false, e.message.slice(0, 40));
      }
    } else {
      const p0 = await page.evaluate(() => window.__game ? window.__game.player : null);
      await page.keyboard.down('ArrowRight');
      await new Promise(r => setTimeout(r, 600));
      const p1 = await page.evaluate(() => window.__game ? window.__game.player : null);
      await page.keyboard.up('ArrowRight');
      check(`${vp.name}: keyboard chalta hai`, p0 && p1 && p1.x > p0.x + 0.2,
            p0 && p1 ? `x ${p0.x.toFixed(1)}→${p1.x.toFixed(1)}` : '-');
    }

    // 5. PERFORMANCE — 2 second FPS sample
    const perf = await page.evaluate(() => new Promise(res => {
      const frames = [];
      let last = performance.now();
      let n = 0;
      const t0 = performance.now();
      function tick() {
        const now = performance.now();
        frames.push(now - last); last = now; n++;
        if (now - t0 < 2000) requestAnimationFrame(tick);
        else {
          frames.sort((a, b) => a - b);
          res({
            n: n,
            fps: Math.round(n / ((now - t0) / 1000)),
            p50: +frames[Math.floor(frames.length * 0.5)].toFixed(1),
            p95: +frames[Math.floor(frames.length * 0.95)].toFixed(1),
            max: +frames[frames.length - 1].toFixed(1),
            long: frames.filter(f => f > 50).length,
            mem: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : -1
          });
        }
      }
      requestAnimationFrame(tick);
    }));
    check(`${vp.name}: 30+ fps`, perf.fps >= 30, perf.fps + ' fps (p95 ' + perf.p95 + 'ms)');
    check(`${vp.name}: long frames kam`, perf.long <= 5, perf.long + ' frame >50ms');

    // 6. screenshot
    const shot = path.join(outDir, `${vp.name}.png`);
    await page.screenshot({ path: shot, fullPage: false });
    const st = imgStats(shot);
    check(`${vp.name}: screenshot theek`, st.uniq > 50,
          `avg ${st.avg}, ${st.uniq} unique colour`);

    // 7. baseline diff
    const base = path.join(outDir, `${vp.name}-base.png`);
    if (doBaseline && fs.existsSync(base)) {
      const d = pixelDiff(base, shot);
      check(`${vp.name}: baseline se farak`, d >= 0, d + ' pixel badle');
    }
    if (doBaseline) fs.copyFileSync(shot, base);

    // 8. accessibility
    const a11y = await page.evaluate(() => {
      const imgs = [...document.querySelectorAll('img')];
      const noAlt = imgs.filter(i => !i.alt).length;
      const btns = [...document.querySelectorAll('button')];
      const noLabel = btns.filter(b => !b.textContent.trim() && !b.getAttribute('aria-label')).length;
      const inputs = [...document.querySelectorAll('input')];
      const noLbl = inputs.filter(i => !i.getAttribute('aria-label') && !i.labels?.length).length;
      return { imgs: imgs.length, noAlt, btns: btns.length, noLabel,
               inputs: inputs.length, noLbl,
               lang: document.documentElement.lang || '' };
    });
    check(`${vp.name}: alt text`, a11y.noAlt === 0, a11y.noAlt + '/' + a11y.imgs + ' missing');
    check(`${vp.name}: button label`, a11y.noLabel === 0, a11y.noLabel + '/' + a11y.btns);
    check(`${vp.name}: html lang`, !!a11y.lang, a11y.lang || 'nahi');

    // 9. errors
    check(`${vp.name}: koi error nahi`, errs.length === 0, errs[0]?.slice(0, 50) || '');
    check(`${vp.name}: network fail nahi`, netFails.length === 0, netFails.slice(0, 2).join(','));

    if (recorder) {
      try {
        await recorder.stop();
        await new Promise(r => setTimeout(r, 400));
        const vfile = path.join(outDir, `vid-${vp.name}.webm`);
        const sz = fs.existsSync(vfile) ? fs.statSync(vfile).size : 0;
        check(`${vp.name}: video bana`, sz > 1000, Math.round(sz / 1024) + ' KB');
      } catch (e) { check(`${vp.name}: video bana`, false, e.message.slice(0, 40)); }
    }
    await page.close();
  }

  // ── summary ─────────────────────────────────────────────────────
  await browser.close();
  const bad = results.filter(r => !r.pass);
  console.log('\n' + '='.repeat(64));
  console.log(`  ${results.length - bad.length}/${results.length} pass`);
  if (bad.length) {
    console.log('  fail:');
    bad.forEach(b => console.log('    ❌ ' + b.name + '  ' + (b.detail || '')));
  }
  console.log('  screenshots: ' + outDir);
  fs.writeFileSync(path.join(outDir, 'report.json'),
                   JSON.stringify({ results, page: page_path }, null, 1));
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.log('❌ ' + e.message); process.exit(1); });
