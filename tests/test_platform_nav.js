/** test_platform_nav.js — platformer A* (jump links). */
const { PlatformNav } = require('../engine/ai/platform_nav.js');
let pass = 0, fail = 0;
function ok(n, c, d) { c ? (pass++, console.log('  ✅', n, d || '')) : (fail++, console.log('  ❌', n, d || '')); }

function mk(gapW, W) {
  W = W || 16;
  const g = [];
  for (let y = 0; y < 8; y++) g.push(new Array(W).fill(0));
  for (let x = 0; x < W; x++) g[7][x] = 1;
  if (gapW) for (let x = 4; x < 4 + gapW; x++) g[7][x] = 0;
  return g;
}

console.log('=== grid basics ===');
{
  const nav = new PlatformNav(mk(0));
  ok('fits khuli jagah', nav.fits(1, 6) === true);
  ok('fits deewar me nahi', nav.fits(1, 7) === false);
  ok('grounded zameen par', nav.grounded(1, 6) === true);
  ok('grounded hawa me nahi', nav.grounded(1, 3) === false);
  ok('bahar = deewar', nav.solid(-1, 0) === true && nav.solid(99, 0) === true);
}

console.log('\n=== jump range (physics se) ===');
{
  // jumpV 5.4, walkV 4.2 -> air time 2*5.4/9.81 = 1.10 s -> 4.6 m
  const expect = 4.2 * (2 * 5.4 / 9.81);
  ok('theoretical range ~4.6 m', Math.abs(expect - 4.62) < 0.1, expect.toFixed(2) + ' m');

  for (const w of [2, 3, 4]) {
    const p = new PlatformNav(mk(w)).findPath(1, 6, 14, 6);
    ok(`gap ${w} paar hota`, p !== null && p.length > 0);
  }
  for (const w of [5, 6, 8]) {
    const p = new PlatformNav(mk(w)).findPath(1, 6, 14, 6);
    ok(`gap ${w} paar NAHI hota`, p === null);
  }
}

console.log('\n=== khaai me girna ===');
{
  const nav = new PlatformNav(mk(10));
  const land = nav.simulate(3, 6, 4.2);
  ok('chaudi khaai me girna = null', land === null,
     '(bug tha: khaai me utarna gin raha tha)');
}

console.log('\n=== deewar ===');
{
  const g = mk(0);
  for (let y = 0; y < 7; y++) g[y][6] = 1;
  const nav = new PlatformNav(g);
  ok('poori deewar paar nahi', nav.findPath(1, 6, 10, 6) === null);
}

console.log('\n=== path quality ===');
{
  const nav = new PlatformNav(mk(3));
  const p = nav.findPath(1, 6, 14, 6);
  ok('path mila', p !== null);
  ok('start chhoda', !p.some(s => s.x === 1 && s.y === 6));
  ok('goal aaya', p.some(s => s.x === 14 && s.y === 6));
  ok('jump link use hua', p.some(s => s.kind.startsWith('jump')),
     p.filter(s => s.kind.startsWith('jump')).length + ' jump');
  ok('kinds valid', p.every(s => ['walk', 'fall', 'jump', 'jumpMove'].includes(s.kind)));
  ok('khaai ke andar nahi utra',
     !p.some(s => s.y === 7 && mk(3)[7][s.x] === 0));
}

console.log('\n=== edge case ===');
{
  const nav = new PlatformNav(mk(0));
  ok('same jagah khaali', nav.findPath(1, 6, 1, 6).length === 0);
  ok('deewar par start null', nav.findPath(1, 7, 5, 6) === null);
  ok('khaali grid crash nahi', new PlatformNav([]).findPath(0, 0, 0, 0) === null);
}

console.log('\n=== performance ===');
{
  const g = [];
  for (let y = 0; y < 20; y++) g.push(new Array(60).fill(0));
  for (let x = 0; x < 60; x++) g[19][x] = 1;
  for (let x = 10; x < 14; x++) g[19][x] = 0;
  for (let x = 30; x < 33; x++) g[19][x] = 0;
  const nav = new PlatformNav(g);
  const t0 = Date.now();
  const p = nav.findPath(1, 18, 55, 18);
  const ms = Date.now() - t0;
  ok('60x20 level path < 500ms', ms < 500, ms + 'ms, ' + (p && p.length) + ' step');
  ok('path mila', p !== null);
}

console.log('\n' + '='.repeat(44));
console.log(`${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
