#!/usr/bin/env node
/**
 * browser_check.js — ASLI browser me game chalta hai ya nahi. Exit 0/1.
 *
 * Kyun zaroori: 628 unit test pass the, par asli browser me kya hota hai
 * woh kisi ne nahi dekha. Isne 3 asli bug pakde jo test nahi pakad paaye:
 *   1. headless --screenshot me 0 fps (rAF nahi chalta) — galat naap
 *   2. hunter.plan array nahi Action hai — .map() crash
 *   3. h.plan.length check fail — hunter hamesha frozen
 *   4. walk_to_gun ka precondition galat — gun nahi uthati
 *
 *   node tools/browser_check.js [--shots DIR]
 */
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');

const CHROME = ['/usr/local/bin/chromium', '/usr/local/bin/google-chrome',
                '/usr/bin/chromium', '/usr/bin/google-chrome']
               .find(p => fs.existsSync(p));

// DUPLICATE THA — 4 files me same. Ab util se.
const arg = require(path.join(__dirname, '..', 'engine', 'util.js')).argStr;

(async () => {
  if (!CHROME) { console.log('❌ chromium nahi mila'); process.exit(2); }
  const shots = arg('--shots', '');
  if (shots) fs.mkdirSync(shots, { recursive: true });

  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
           '--allow-file-access-from-files', '--mute-audio']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 800, height: 600 });
  const errs = [];
  page.on('pageerror', e => errs.push('PAGEERROR: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE: ' + m.text()); });

  // DUPLICATE THA — dono browser tools me same. Ab util se.
  const check = require('../engine/util.js').makeChecker();
  const results = check.results;

  console.log('='.repeat(58));
  console.log('BROWSER CHECK — asli Chrome');
  console.log('='.repeat(58));

  await page.goto('file://' + path.resolve('games/demo/index.html'),
                  { waitUntil: 'load', timeout: 20000 });
  await new Promise(r => setTimeout(r, 800));

  // 1. game load hua?
  const g = await page.evaluate(() => typeof window.__game !== 'undefined');
  check('game load hua', g);

  // 2. loop chalta hai? (fps > 0)
  await new Promise(r => setTimeout(r, 700));
  const hud1 = await page.evaluate(() => window.__game.hud);
  check('loop chalta hai (fps>0)', hud1.fps > 10, hud1.fps + ' fps');

  // 3. input kaam karta hai?
  const p0 = await page.evaluate(() => window.__game.player);
  await page.keyboard.down('ArrowRight');
  await new Promise(r => setTimeout(r, 700));
  const p1 = await page.evaluate(() => window.__game.player);
  await page.keyboard.up('ArrowRight');
  check('input chalta hai (right)', p1.x > p0.x + 0.3,
        `x ${p0.x.toFixed(1)} → ${p1.x.toFixed(1)}`);

  // 4. jump kaam karta hai?
  await new Promise(r => setTimeout(r, 400));
  await page.keyboard.down('Space');
  await new Promise(r => setTimeout(r, 120));
  const pj = await page.evaluate(() => window.__game.player);
  await page.keyboard.up('Space');
  check('jump chalta hai', pj.vy < -1 || !pj.onGround, 'vy=' + pj.vy.toFixed(1));

  // 5. dushman hile?
  const e0 = await page.evaluate(() => window.__game.enemies.map(e => e.x));
  await new Promise(r => setTimeout(r, 1200));
  const e1 = await page.evaluate(() => window.__game.enemies.map(e => e.x));
  const moved = e0.some((x, i) => Math.abs(x - e1[i]) > 0.05);
  check('dushman hile', moved, e0.length + ' dushman');

  // ML ENEMY — asli NeuralQ, khelte-khelte seekhta hai.
  // BUG jo pakde: (1) enemy banta hi nahi tha, (2) level reload par
  // counter reset nahi hota tha, (3) continue physics step skip kar
  // raha tha — enemy hilta nahi tha.
  const ml = await page.evaluate(() => {
    const e = window.__game.enemies[0];
    return { isML: !!e.isML, steps: e.mlSteps, eps: e.mlEps };
  });
  check('ML enemy bana', ml.isML === true, JSON.stringify({ isML: ml.isML }));
  check('ML enemy seekha', ml.steps > 10, ml.steps + ' step, eps ' + ml.eps);

  // 6. GOAP hunter chalta hai?
  await new Promise(r => setTimeout(r, 5000));
  const h = await page.evaluate(() => window.__game.hunter);
  check('GOAP hunter chala', h && h.x > 12, h ? 'x=' + h.x.toFixed(1) : 'null');
  check('hunter ne plan banaya', h && h.plan !== null, h ? String(h.plan) : '-');

  // 7. coin collect hota hai? (8 second khelo)
  // JUMP HOLD lamba chahiye — 110ms ka tap 1-tile pit se bahar nahi nikalta
  // (naapa: short tap par player x=19.45 par atak jaata hai). 400ms hold
  // se variable-height jump poora milta hai.
  await page.keyboard.down('ArrowRight');
  for (let i = 0; i < 8; i++) {
    await page.keyboard.down('Space');
    await new Promise(r => setTimeout(r, 400));
    await page.keyboard.up('Space');
    await new Promise(r => setTimeout(r, 500));
  }
  await page.keyboard.up('ArrowRight');
  const hud2 = await page.evaluate(() => window.__game.hud);
  const got = hud2.coins.filter(c => c.taken).length;
  check('coin collect hua', got > 0, got + '/8');

  // 8. koi error?
  check('koi page error nahi', errs.length === 0,
        errs.length ? errs[0].slice(0, 60) : '');

  // 9. screenshot
  if (shots) {
    await page.screenshot({ path: path.join(shots, 'final.png') });
    console.log('  📸 screenshot: ' + path.join(shots, 'final.png'));
  }

  await browser.close();

  const bad = results.filter(r => !r.pass);
  console.log('-'.repeat(58));
  console.log(`  ${results.length - bad.length}/${results.length} pass`);
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.log('❌ ' + e.message); process.exit(1); });
