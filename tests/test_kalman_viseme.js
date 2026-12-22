/** test_kalman_viseme.js — localization (Kalman) + viseme (lip-sync). */
const { Kalman1D, Kalman2D } = require('../engine/ai/kalman.js');
const V = require('../engine/viseme.js');
let pass = 0, fail = 0;
function ok(n, c, d) { c ? (pass++, console.log('  ✅', n, d || '')) : (fail++, console.log('  ❌', n, d || '')); }

function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

console.log('=== KALMAN 1D — noisy sensor se sach ===');
{
  const r = rng(42);
  const k = new Kalman1D({ x: 0, p: 1, q: 0.01, r: 4 });
  const truth = 10;
  let errRaw = 0, errKal = 0, n = 200;
  for (let i = 0; i < n; i++) {
    const z = truth + (r() - 0.5) * 8;
    errRaw += Math.abs(z - truth);
    k.update(z);
    errKal += Math.abs(k.x - truth);
  }
  errRaw /= n; errKal /= n;
  ok('error kam hua', errKal < errRaw, `${errRaw.toFixed(2)} -> ${errKal.toFixed(2)}`);
  ok('error aadhe se kam', errKal < errRaw * 0.7, (errKal / errRaw * 100).toFixed(0) + '%');
  ok('uncertainty girti', k.p < 1, 'p=' + k.p.toFixed(4));
  ok('sach ke paas', Math.abs(k.x - truth) < 1, 'x=' + k.x.toFixed(2));
}

console.log('\n=== KALMAN 1D — predict ===');
{
  const k = new Kalman1D({ x: 0, p: 1, q: 0.01, r: 1 });
  k.predict(2, 1);          // 2 m/s * 1 s
  ok('predict se x badha', Math.abs(k.x - 2) < 1e-9, k.x);
  const p1 = k.p;
  k.predict(2, 1);
  ok('predict se uncertainty badhi', k.p > p1);
}

console.log('\n=== KALMAN 2D ===');
{
  const r = rng(7);
  const k = new Kalman2D({ r: 1, q: 0.02 });
  for (let i = 0; i < 80; i++) {
    k.predict(0.1);
    k.update(i * 0.1 + (r() - 0.5) * 0.5, 0 + (r() - 0.5) * 0.5);
  }
  ok('x track kiya', k.x > 6, 'x=' + k.x.toFixed(2));
  ok('velocity seekhi', k.vx > 0.5, 'vx=' + k.vx.toFixed(3));
  ok('uncertainty finite', isFinite(k.uncertainty()), k.uncertainty().toFixed(3));
  ok('uncertainty kam', k.uncertainty() < 40, k.uncertainty().toFixed(2));
}

console.log('\n=== VISEME — Hindi ===');
{
  const v = V.fromText('नमस्ते');
  ok('नमस्ते -> 4 viseme', v.length === 4, v.map(x => x.viseme).join('·'));
  ok('halant merge hua (6 akshar, 4 viseme)', v.length < 6);
  const r = V.fromText('राम');
  ok('राम -> 2', r.length === 2, r.map(x => x.viseme).join('·'));
  ok('samay badhta', v[3].start > v[0].start);
  ok('khaali text', V.fromText('').length === 0);
}

console.log('\n=== VISEME — shape ===');
{
  const a = V.shape('a');
  ok('a khulta hai', a.open > 0.7, a.open);
  const u = V.shape('u');
  ok('u round hai', u.round > 0.7, u.round);
  const i = V.shape('i');
  ok('i chaudi hai', i.wide > 0.8, i.wide);
  const pa = V.shape('pa');
  ok('pa me honth band', pa.open < 0.1, pa.open);
  const mix = V.shape('pa', 'a');
  ok('pa+a beech me', mix.open > 0.2 && mix.open < 0.8, mix.open.toFixed(2));
}

console.log('\n=== VISEME — latin fallback ===');
{
  const e = V.fromText('hello');
  ok('latin bhi chale', e.length >= 4, e.map(x => x.viseme).join('·'));
  ok('sab viseme valid', e.every(x => typeof x.viseme === 'string' && x.viseme.length));
}

console.log('\n' + '='.repeat(48));
console.log(`${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
