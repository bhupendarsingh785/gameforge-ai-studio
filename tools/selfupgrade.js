#!/usr/bin/env node
/**
 * selfupgrade.js — Chromium se khud ko naapo, kamzori dhoondho, upgrade plan banao.
 *
 * ## Kyun
 *
 * Abhi tak main test chalata tha aur **khud** faisla karta tha ki kya
 * upgrade karna hai. Yeh tool woh faisla **naap** se karta hai:
 *
 *   1. Chromium kholo, har page chalao
 *   2. Har suite ka score naapo (pass %, fps, memory, errors)
 *   3. Sabse kamzor cheez dhoondho
 *   4. Upgrade plan likho (machine-readable)
 *   5. Rate track karo — pichhle run se behtar ya kharab?
 *
 * ## Output
 *
 * `mapping/selfupgrade.json` — poora snapshot + weakest + plan
 * `mapping/upgrade-history.json` — har run ka score, rate dikhane ke liye
 *
 *   node tools/selfupgrade.js [--headless] [--json]
 */
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');

const CHROME = ['/usr/local/bin/chromium', '/usr/local/bin/google-chrome',
                '/usr/local/bin/google-chrome-stable', '/usr/bin/chromium',
                '/usr/bin/google-chrome'].find(p => fs.existsSync(p));
const arg = (n, d) => { const i = process.argv.indexOf(n);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const flag = (n) => process.argv.includes(n);
const ROOT = process.cwd();
const MAPDIR = path.join(ROOT, 'mapping');

function load(f, def) {
  try { return JSON.parse(fs.readFileSync(path.join(MAPDIR, f), 'utf8')); }
  catch (e) { return def; }
}
function save(f, o) {
  fs.mkdirSync(MAPDIR, { recursive: true });
  fs.writeFileSync(path.join(MAPDIR, f), JSON.stringify(o, null, 1));
}

// ── naap ────────────────────────────────────────────────────────────
const report = { when: new Date().toISOString(), pages: [], suites: [],
                 perf: {}, weak: [], plan: [], score: 0 };

(async () => {
  if (!CHROME) { console.log('NO_CHROME'); process.exit(2); }
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
           '--allow-file-access-from-files', '--mute-audio']
  });

  // ── 1. har page kholo ───────────────────────────────────────────
  const PAGES = [
    { name: 'demo',       file: 'games/demo/index.html' },
    { name: 'robot-lab',  file: 'games/robot-lab/index.html' },
    { name: 'system-check', file: 'system-check.html' },
    { name: 'system-test',  file: 'system-test.html' }
  ];

  for (const P of PAGES) {
    const fp = path.join(ROOT, P.file);
    if (!fs.existsSync(fp)) { report.pages.push({ ...P, ok: false, err: 'file nahi' }); continue; }
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });

    let ok = false, detail = '';
    try {
      const t0 = Date.now();
      await page.goto('file://' + fp, { waitUntil: 'load', timeout: 20000 });
      const loadMs = Date.now() - t0;
      await new Promise(r => setTimeout(r, P.name === 'system-test' ? 2500 : 1200));

      // page-specific score
      if (P.name === 'system-test') {
        const r = await page.evaluate(() => window.__result);
        if (r) {
          ok = r.failed === 0;
          detail = `${r.passed}/${r.total}`;
          report.suites = r.suites || [];
        } else { detail = 'result nahi'; }
      } else if (P.name === 'system-check') {
        const r = await page.evaluate(() => ({
          ok: document.getElementById('p-ok').textContent,
          bad: document.getElementById('p-bad').textContent,
          cards: document.querySelectorAll('#grid .card').length
        }));
        ok = !r.bad || r.bad.startsWith('0');
        detail = `${r.cards} module, ${r.ok}`;
      } else if (P.name === 'demo') {
        const g = await page.evaluate(() => typeof window.__game !== 'undefined');
        const hud = await page.evaluate(() => window.__game ? window.__game.hud.fps : 0);
        ok = g && hud > 20;
        detail = `${hud} fps`;
        // perf sample
        const perf = await page.evaluate(() => new Promise(res => {
          const f = []; let last = performance.now(); const t0 = performance.now(); let n = 0;
          function tick() {
            const now = performance.now(); f.push(now - last); last = now; n++;
            if (now - t0 < 1500) requestAnimationFrame(tick);
            else { f.sort((a, b) => a - b);
              res({ fps: Math.round(n / ((now - t0) / 1000)),
                    p95: +f[Math.floor(f.length * 0.95)].toFixed(1),
                    max: +f[f.length - 1].toFixed(1),
                    long: f.filter(x => x > 50).length }); }
          }
          requestAnimationFrame(tick);
        }));
        report.perf.demo = perf;
      } else if (P.name === 'robot-lab') {
        const r = await page.evaluate(() => ({
          panels: document.querySelectorAll('.card').length,
          stats: [...document.querySelectorAll('.stat')].map(e => e.textContent.slice(0, 40))
        }));
        ok = r.panels >= 5;
        detail = `${r.panels} panel`;
        report.perf['robot-lab'] = r.stats;
      }
      report.pages.push({ ...P, ok, detail, loadMs, errors: errs.length });
    } catch (e) {
      report.pages.push({ ...P, ok: false, err: e.message.slice(0, 60) });
    }
    await page.close();
  }

  // ── 2. suites ka score ──────────────────────────────────────────
  const suiteScores = report.suites.map(s => ({
    name: s.name, p: s.p, n: s.n,
    pct: s.n ? Math.round(s.p / s.n * 100) : 0
  }));

  // ── 3. kamzori dhoondho ─────────────────────────────────────────
  const weak = [];
  for (const s of suiteScores) if (s.pct < 100) weak.push({ kind: 'suite', name: s.name, pct: s.pct, detail: `${s.p}/${s.n}` });
  for (const p of report.pages) if (!p.ok) weak.push({ kind: 'page', name: p.name, pct: 0, detail: p.err || p.detail || 'fail' });
  if (report.perf.demo) {
    if (report.perf.demo.fps < 55) weak.push({ kind: 'perf', name: 'demo fps', pct: Math.round(report.perf.demo.fps / 60 * 100), detail: report.perf.demo.fps + ' fps' });
    if (report.perf.demo.long > 3) weak.push({ kind: 'perf', name: 'long frames', pct: 100 - report.perf.demo.long * 10, detail: report.perf.demo.long + ' frame >50ms' });
  }
  report.weak = weak.sort((a, b) => a.pct - b.pct);

  // ── 4. upgrade plan ─────────────────────────────────────────────
  for (const w of report.weak.slice(0, 5)) {
    if (w.kind === 'suite') report.plan.push({
      target: w.name, why: `suite ${w.pct}% (${w.detail})`,
      action: `tests/test_*.js me ${w.name} ke liye assertion badhao`,
      priority: 100 - w.pct
    });
    else if (w.kind === 'page') report.plan.push({
      target: w.name, why: `page fail: ${w.detail}`,
      action: `${w.name} page ke errors theek karo`,
      priority: 100
    });
    else report.plan.push({
      target: w.name, why: w.detail,
      action: `performance sudharo: ${w.name}`,
      priority: 60
    });
  }

  // ── 4b. MUTATION — test asli me pakadte hain? ──────────────────
  let mutScore = null, mutDetail = '';
  try {
    const { execSync } = require('child_process');
    const out = execSync('node tools/mutate.js --max 6 2>&1',
      { cwd: ROOT, encoding: 'utf8', timeout: 240000 });
    const m = out.match(/MUTATION SCORE (\d+)%/);
    if (m) { mutScore = +m[1]; mutDetail = out.match(/(\d+\/\d+) mutant killed/)?.[1] || ''; }
  } catch (e) {
    const out = (e.stdout || '') + (e.stderr || '');
    const m = out.match(/MUTATION SCORE (\d+)%/);
    if (m) { mutScore = +m[1]; mutDetail = out.match(/(\d+\/\d+) mutant killed/)?.[1] || ''; }
  }
  if (mutScore !== null) {
    report.mutation = { score: mutScore, detail: mutDetail };
    if (mutScore < 70) report.weak.push({
      kind: 'mutation', name: 'test quality', pct: mutScore,
      detail: `${mutDetail} mutant killed — test kamzor`
    });
    if (mutScore < 70) report.plan.push({
      target: 'tests', why: `mutation score ${mutScore}% — test code ke badlav nahi pakadte`,
      action: 'surviving mutations ke liye exact-value assertion likho',
      priority: 100 - mutScore
    });
  }

  // ── 5. score ────────────────────────────────────────────────────
  const pageScore = report.pages.length
    ? report.pages.filter(p => p.ok).length / report.pages.length * 100 : 0;
  const suiteScore = suiteScores.length
    ? suiteScores.reduce((a, s) => a + s.pct, 0) / suiteScores.length : 0;
  const perfScore = report.perf.demo
    ? Math.min(100, report.perf.demo.fps / 60 * 100) : 50;
  // MUTATION sabse important — test pass hona kaafi nahi, unhe kuch
  // PAKADNA bhi chahiye. Isliye 30% weight.
  const mScore = mutScore !== null ? mutScore : 50;
  report.score = Math.round(pageScore * 0.2 + suiteScore * 0.3 +
                            perfScore * 0.2 + mScore * 0.3);

  // ── 6. history + rate ───────────────────────────────────────────
  const hist = load('upgrade-history.json', { runs: [] });
  const prev = hist.runs.length ? hist.runs[hist.runs.length - 1] : null;
  hist.runs.push({ when: report.when, score: report.score,
                   pages: pageScore, suites: Math.round(suiteScore),
                   perf: Math.round(perfScore) });
  if (hist.runs.length > 100) hist.runs.shift();
  save('upgrade-history.json', hist);

  const delta = prev ? report.score - prev.score : 0;
  report.rate = { prev: prev ? prev.score : null, delta,
                  trend: hist.runs.length >= 3
                    ? (hist.runs[hist.runs.length - 1].score - hist.runs[0].score) : 0 };

  save('selfupgrade.json', report);
  await browser.close();

  // ── print ───────────────────────────────────────────────────────
  if (flag('--json')) { console.log(JSON.stringify(report, null, 1)); process.exit(0); }

  console.log('='.repeat(64));
  console.log('SELF UPGRADE — Chromium se khud ko naapa');
  console.log('='.repeat(64));
  console.log('\n-- pages --');
  for (const p of report.pages)
    console.log(`  ${p.ok ? '✅' : '❌'} ${p.name.padEnd(14)} ${p.detail || p.err || ''}`);
  if (report.perf.demo)
    console.log(`     perf: ${report.perf.demo.fps} fps, p95 ${report.perf.demo.p95}ms, ${report.perf.demo.long} long`);
  console.log('\n-- suites --');
  for (const s of suiteScores)
    console.log(`  ${s.pct === 100 ? '✅' : '⚠️ '} ${s.name.padEnd(22)} ${s.p}/${s.n}  ${s.pct}%`);

  console.log('\n-- score --');
  console.log(`  pages ${Math.round(pageScore)}%  ·  suites ${Math.round(suiteScore)}%  ·  perf ${Math.round(perfScore)}%` +
    (mutScore !== null ? `  ·  mutation ${mutScore}%` : ''));
  console.log(`  SCORE: ${report.score}/100` + (delta ? `  (${delta > 0 ? '+' : ''}${delta} pichhle se)` : ''));
  if (report.rate.trend) console.log(`  trend: ${report.rate.trend > 0 ? '+' : ''}${report.rate.trend} (${hist.runs.length} run)`);

  if (report.weak.length) {
    console.log('\n-- kamzor --');
    report.weak.slice(0, 6).forEach(w => console.log(`  ⚠️  ${w.name.padEnd(22)} ${w.pct}%  ${w.detail}`));
  }
  if (report.plan.length) {
    console.log('\n-- upgrade plan --');
    report.plan.forEach((p, i) => console.log(`  ${i + 1}. [${p.priority}] ${p.target}: ${p.action}`));
  }
  console.log('\n  mapping/selfupgrade.json');
  process.exit(report.weak.some(w => w.pct === 0) ? 1 : 0);
})().catch(e => { console.log('❌ ' + e.message); process.exit(1); });
