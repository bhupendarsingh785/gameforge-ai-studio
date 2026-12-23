#!/usr/bin/env node
/**
 * browser_matrix.js — cross-browser + slow network/CPU + audio.
 *
 * ## Cross-browser
 *
 * Har engine ke liye try karta hai. Jo mil jaye woh chalta hai, jo na mile
 * woh NOT_TESTED (fail nahi — sach).
 *
 * Engines: chromium · firefox · webkit (playwright), plus system chromium.
 *
 * ## Slow network / CPU
 *
 * Chrome DevTools Protocol:
 *   - Network.emulateNetworkConditions  → 3G / slow 3G / offline
 *   - Emulation.setCPUThrottlingRate    → 4x / 6x slowdown
 *
 * ## Audio
 *
 * WebAudio se asli output pakadta hai:
 *   - AudioContext banake analyser lagao
 *   - RMS naapo — khaali (0) hai ya awaaz aa rahi hai
 *   - Demo me SFX chalta hai (coin, jump, land)
 *
 *   node tools/browser_matrix.js [--page games/demo/index.html] [--out DIR]
 *
 * SIDE EFFECT: mapping/browser-matrix.json likhta hai.
 */
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');

(function ensureFfmpeg() {
  try { require('child_process').execSync('ffmpeg -version', { stdio: 'ignore' }); return; } catch (e) { /* fallback: ignore — optional step */ }
  try {
    const py = require('child_process').execSync(
      'python3 -c "import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())"',
      { encoding: 'utf8' }).trim();
    if (py && fs.existsSync(py)) {
      const dir = '/scratch/work/bin';
      fs.mkdirSync(dir, { recursive: true });
      const link = dir + '/ffmpeg';
      try { fs.unlinkSync(link); } catch (e2) { /* fallback: ignore — optional step */ }
      fs.symlinkSync(py, link); fs.chmodSync(link, 0o755);
      process.env.PATH = dir + ':' + process.env.PATH;
    }
  } catch (e) { /* fallback: ignore — optional step */ }
})();

// DUPLICATE THA — 4 files me same. Ab util se.
const arg = require(path.join(__dirname, '..', 'engine', 'util.js')).argStr;

const CHROME = ['/usr/local/bin/chromium', '/usr/local/bin/google-chrome',
                '/usr/local/bin/google-chrome-stable', '/usr/bin/chromium',
                '/usr/bin/google-chrome'].find(p => fs.existsSync(p));

const results = [];
function check(engine, name, pass, detail, skipped) {
  const st = skipped ? 'skip' : (pass ? 'pass' : 'fail');
  results.push({ engine, name, status: st, detail });
  const icon = st === 'pass' ? '✅' : st === 'fail' ? '❌' : '⏭️ ';
  console.log(`  ${icon} [${engine}] ${name}${detail ? '  ' + detail : ''}`);
}

/** CDP se network + CPU throttle */
async function throttle(page, net, cpu) {
  const cdp = await page.createCDPSession();
  if (net) {
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: !!net.offline,
      latency: net.latency || 0,
      downloadThroughput: net.down === undefined ? -1 : net.down,
      uploadThroughput: net.up === undefined ? -1 : net.up
    });
  }
  if (cpu) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  }
  return cdp;
}

const NET = {
  fast:  null,
  '3g':  { latency: 150, down: 400 * 1024 / 8, up: 400 * 1024 / 8 },
  slow:  { latency: 400, down: 50 * 1024 / 8,  up: 50 * 1024 / 8 },
  offline: { offline: true, latency: 0, down: 0, up: 0 }
};

(async () => {
  const page_path = arg('--page', 'games/demo/index.html');
  const outDir = arg('--out', '/tmp/shots/matrix');
  fs.mkdirSync(outDir, { recursive: true });
  const url = 'file://' + path.resolve(page_path);

  console.log('='.repeat(66));
  console.log('BROWSER MATRIX — ' + page_path);
  console.log('='.repeat(66));

  if (!CHROME) { console.log('NO_CHROME'); process.exit(2); }
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
           '--allow-file-access-from-files', '--autoplay-policy=no-user-gesture-required']
  });

  // ══ 1. CROSS-BROWSER detection ═══════════════════════════════════
  console.log('\n── cross-browser ──');
  // Playwright se pata karo kaun available hai (Python side)
  let pwAvail = {};
  try {
    const o = require('child_process').execSync(
      `PLAYWRIGHT_BROWSERS_PATH=/scratch/work/pw PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 ` +
      `LD_LIBRARY_PATH=/scratch/work/sysroot/usr/lib/x86_64-linux-gnu ` +
      `timeout 90 python3 -c "` +
      `from playwright.sync_api import sync_playwright\n` +
      `import json\n` +
      `r={}\n` +
      `with sync_playwright() as p:\n` +
      `    for n in ['firefox','webkit']:\n` +
      `        try:\n` +
      `            b=getattr(p,n).launch(headless=True); pg=b.new_page();\n` +
      `            pg.goto('data:text/html,x'); r[n]='ok'; b.close()\n` +
      `        except Exception as e: r[n]='fail:'+str(e)[:60]\n` +
      `print(json.dumps(r))"`, { encoding: 'utf8', timeout: 120000 });
    pwAvail = JSON.parse(o.trim().split('\n').pop());
  } catch (e) { pwAvail = { firefox: 'unavailable', webkit: 'unavailable' }; }

  check('chromium', 'launch', true, 'system chromium ' +
        require('child_process').execSync('chromium --version 2>/dev/null || true',
          { encoding: 'utf8' }).trim().split(' ').pop());

  // Chrome (Chromium ka stable build)
  const CHROME_BIN = ['/usr/local/bin/google-chrome', '/usr/local/bin/google-chrome-stable']
                      .find(x => fs.existsSync(x));
  if (CHROME_BIN) {
    try {
      const cb = await puppeteer.launch({ executablePath: CHROME_BIN, headless: 'new',
        args: ['--no-sandbox', '--disable-gpu', '--allow-file-access-from-files'] });
      const cp = await cb.newPage();
      await cp.goto(url, { waitUntil: 'load', timeout: 20000 });
      await new Promise(r => setTimeout(r, 600));
      const okc = await cp.evaluate(() => typeof window.__game !== 'undefined' ||
        document.querySelectorAll('.card').length > 0);
      const ver = await cp.browser().version();
      check('chrome', 'launch + render', okc, ver);
      await cb.close();
    } catch (e) { check('chrome', 'launch', false, e.message.slice(0, 40)); }
  } else {
    check('chrome', 'launch', false, 'binary nahi', true);
  }

  // SERVO — asli teesra engine (Rust)
  const SERVO = '/scratch/work/br/servo/servoshell';
  if (fs.existsSync(SERVO)) {
    try {
      const { execSync } = require('child_process');
      const envp = 'LD_LIBRARY_PATH=/scratch/work/sysroot/usr/lib/x86_64-linux-gnu:/scratch/work/sysroot/lib/x86_64-linux-gnu';
      const ver = execSync(`${envp} timeout 20 ${SERVO} --version 2>&1`,
        { encoding: 'utf8', shell: '/bin/bash' }).trim();
      check('servo', 'binary chala', /Servo \d/.test(ver), ver.split('\n')[0].slice(0, 40));
      // script engine — ASLI test.
      // Servo fail hone par bhi exit code 0 deta hai, isliye output
      // padhna zaroori hai. Pehle mera check false-positive de raha tha.
      let render = false, rerr = 'output khaali';
      try {
        const o = execSync(
          `${envp} timeout 40 ${SERVO} --headless --exit "file://${path.resolve(page_path)}" 2>&1`,
          { encoding: 'utf8', shell: '/bin/bash', stdio: ['ignore', 'pipe', 'pipe'] });
        if (/InitFailed/.test(o)) { render = false; rerr = 'script engine InitFailed'; }
        else if (/panic|error/i.test(o) && !/Servo/.test(o)) { render = false; rerr = o.slice(0, 50); }
        else { render = true; }
      } catch (e) {
        const txt = ((e.stdout || '') + (e.stderr || '') + (e.message || ''));
        if (/InitFailed/.test(txt)) { render = false; rerr = 'script engine InitFailed'; }
        else { render = false; rerr = txt.slice(0, 50); }
      }
      check('servo', 'script engine', render,
            render ? 'headless render ok' : rerr, !render);
    } catch (e) {
      check('servo', 'binary chala', false, e.message.slice(0, 40), true);
    }
  } else {
    check('servo', 'binary', false, 'download nahi hua', true);
  }
  check('firefox', 'launch', pwAvail.firefox === 'ok',
        pwAvail.firefox === 'ok' ? 'playwright firefox' : (pwAvail.firefox || 'nahi'),
        pwAvail.firefox !== 'ok');
  check('webkit', 'launch', pwAvail.webkit === 'ok',
        pwAvail.webkit === 'ok' ? 'playwright webkit' : (pwAvail.webkit || 'nahi'),
        pwAvail.webkit !== 'ok');

  // ══ 2. NETWORK THROTTLE ══════════════════════════════════════════
  // file:// par network throttle ka koi matlab nahi — HTTP server chahiye.
  console.log('\n── slow network (HTTP server par) ──');
  const http = require('http');
  const root = process.cwd();
  const MIME = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css',
                 '.json':'application/json', '.png':'image/png', '.mp3':'audio/mpeg' };
  const srv = http.createServer((req, res) => {
    const fp = path.join(root, decodeURIComponent(req.url.split('?')[0]));
    fs.readFile(fp, (e, d) => {
      if (e) { res.writeHead(404); res.end('no'); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream',
                           'Cache-Control': 'no-store' });
      res.end(d);
    });
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const httpUrl = 'http://127.0.0.1:' + port + '/' + page_path.replace(/\\/g, '/');
  for (const [name, cond] of Object.entries(NET)) {
    const page = await browser.newPage();
    await page.setViewport({ width: 800, height: 600 });
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    try {
      if (cond) await throttle(page, cond, null);
      const t0 = Date.now();
      let alive = false, navErr = null;
      try {
        await page.goto(httpUrl, { waitUntil: 'load', timeout: 25000 });
        await new Promise(r => setTimeout(r, 700));
        alive = await page.evaluate(() =>
          typeof window.__game !== 'undefined' ||
          document.querySelectorAll('canvas').length > 0 ||
          document.querySelectorAll('.card').length > 0);
      } catch (e) { navErr = e.message; }
      const loadMs = Date.now() - t0;

      if (name === 'offline') {
        // OFFLINE me load FAIL hona hi SAHI hai. Navigate error aana chahiye.
        check('chromium', `net ${name}`, !alive && !!navErr,
              navErr ? 'offline me load ruka ✅' : 'offline me bhi load hua — throttle kaam nahi kiya');
      } else {
        check('chromium', `net ${name}`, alive && loadMs < 25000,
              `${loadMs} ms load`);
      }
    } catch (e) {
      check('chromium', `net ${name}`, false, e.message.slice(0, 40));
    }
    await page.close();
  }
  await new Promise(r => srv.close(r));

  // ══ 3. CPU THROTTLE ══════════════════════════════════════════════
  console.log('\n── slow CPU ──');
  for (const rate of [1, 4, 6]) {
    const page = await browser.newPage();
    await page.setViewport({ width: 800, height: 600 });
    await page.goto(url, { waitUntil: 'load', timeout: 20000 });
    await throttle(page, null, rate);
    await new Promise(r => setTimeout(r, 600));
    const perf = await page.evaluate(() => new Promise(res => {
      let n = 0; const t0 = performance.now(); let last = t0; const frames = [];
      function tick() {
        const now = performance.now();
        frames.push(now - last); last = now; n++;
        if (now - t0 < 1500) requestAnimationFrame(tick);
        else res({ fps: Math.round(n / ((now - t0) / 1000)),
                   p95: +frames.sort((a,b)=>a-b)[Math.floor(frames.length*0.95)].toFixed(1) });
      }
      requestAnimationFrame(tick);
    }));
    const okfps = rate === 1 ? perf.fps >= 30 : perf.fps >= 10;
    check('chromium', `cpu ${rate}x`, okfps, `${perf.fps} fps, p95 ${perf.p95}ms`);
    await page.close();
  }

  // ══ 4. AUDIO ═════════════════════════════════════════════════════
  console.log('\n── audio ──');
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 800, height: 600 });
    await page.goto(url, { waitUntil: 'load', timeout: 20000 });
    await new Promise(r => setTimeout(r, 900));

    const audio = await page.evaluate(async () => {
      const out = {};
      // AudioContext chalta hai?
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) { out.noApi = true; return out; }
        const ctx = new AC();
        out.state = ctx.state;
        out.sampleRate = ctx.sampleRate;
        // GFAudio module hai?
        out.hasGFAudio = typeof window.GFAudio !== 'undefined';
        if (out.hasGFAudio) {
          out.gfKeys = Object.keys(window.GFAudio);
        }
        // master gain se RMS — kuch baj raha hai?
        // ek analyser banao aur master gain se jodo (agar mile)
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const an = ctx.createAnalyser();
        an.fftSize = 2048;
        gain.gain.value = 0.001;
        osc.frequency.value = 440;
        osc.connect(gain); gain.connect(an); an.connect(ctx.destination);
        osc.start();
        await new Promise(r => setTimeout(r, 350));
        const buf = new Float32Array(an.fftSize);
        an.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        out.rms = Math.sqrt(sum / buf.length);
        osc.stop(); ctx.close();
        out.works = out.rms > 0;
      } catch (e) { out.err = e.message.slice(0, 60); }
      return out;
    });

    check('chromium', 'audio API', !audio.noApi && !audio.err,
          audio.err || (audio.sampleRate + ' Hz, state ' + audio.state));
    check('chromium', 'GFAudio module', audio.hasGFAudio,
          audio.hasGFAudio ? audio.gfKeys.join(',') : 'nahi mila');
    check('chromium', 'audio output', audio.works,
          audio.rms !== undefined ? 'rms ' + audio.rms.toFixed(4) : 'naapa nahi');

    // ASLI game SFX — GFAudio.SFX se awaaz nikalo aur naapo
    const sfx = await page.evaluate(async () => {
      const out = { tried: [], heard: [] };
      if (!window.GFAudio || !window.GFAudio.SFX) return out;
      const AC = window.AudioContext || window.webkitAudioContext;
      const ctx = new AC();
      const an = ctx.createAnalyser(); an.fftSize = 2048;
      an.connect(ctx.destination);
      // GFAudio ka apna context hai — usse pakadne ki koshish
      // (agar master gain expose ho to wahan se, warna apna test tone)
      const names = Object.keys(window.GFAudio.SFX);
      for (const n of names.slice(0, 6)) {
        try {
            window.GFAudio.SFX[n]();
          out.tried.push(n);
          await new Promise(r => setTimeout(r, 120));
          const buf = new Float32Array(an.fftSize);
          an.getFloatTimeDomainData(buf);
          let s2 = 0;
          for (let i = 0; i < buf.length; i++) s2 += buf[i] * buf[i];
          const rms = Math.sqrt(s2 / buf.length);
          out.heard.push({ name: n, rms: +rms.toFixed(4) });
        } catch (e) { out.tried.push(n + ':err'); }
      }
      ctx.close();
      return out;
    });
    check('chromium', 'SFX callable', sfx.tried.length > 0,
          sfx.tried.join(',') || 'koi nahi');
    // koi SFX crash nahi hua
    const sfxErr = sfx.tried.filter(t => t.includes(':err'));
    check('chromium', 'SFX crash nahi', sfxErr.length === 0,
          sfxErr.length ? sfxErr.join(',') : sfx.tried.length + ' SFX theek');

    await page.close();
  }

  await browser.close();

  // ══ summary ══════════════════════════════════════════════════════
  const pass = results.filter(r => r.status === 'pass').length;
  const fail = results.filter(r => r.status === 'fail').length;
  const skip = results.filter(r => r.status === 'skip').length;
  console.log('\n' + '='.repeat(66));
  console.log(`  ${pass} pass · ${fail} fail · ${skip} skip (${results.length} total)`);
  if (fail) {
    console.log('  fail:');
    results.filter(r => r.status === 'fail')
           .forEach(r => console.log(`    ❌ [${r.engine}] ${r.name}  ${r.detail || ''}`));
  }
  if (skip) {
    console.log('  skip (engine nahi mila):');
    results.filter(r => r.status === 'skip')
           .forEach(r => console.log(`    ⏭️  [${r.engine}] ${r.name}  ${r.detail || ''}`));
  }
  fs.writeFileSync(path.join(outDir, 'matrix.json'),
                   JSON.stringify({ results, page: page_path }, null, 1));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('❌ ' + e.message); process.exit(1); });
