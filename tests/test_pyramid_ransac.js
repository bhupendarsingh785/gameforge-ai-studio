/** test_pyramid_ransac.js — scale pyramid + RANSAC. */
const F = require('../engine/vision/features.js');
const R = require('../engine/vision/ransac.js');
let pass = 0, fail = 0;
function ok(n, c, d) { c ? (pass++, console.log('  ✅', n, d || '')) : (fail++, console.log('  ❌', n, d || '')); }
function rng(s0) { let s = s0 >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

console.log('=== DOWNSCALE ===');
{
  const w = 40, h = 40, px = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) { px[i*4] = i % 255; px[i*4+3] = 255; }
  const d = F.downscale(px, w, h, 0.5);
  ok('aadha size', d.w === 20 && d.h === 20, d.w + 'x' + d.h);
  ok('pixels bane', d.pixels.length === 20 * 20 * 4);
  ok('scale 1 = same', F.downscale(px, w, h, 1).w === w);
}

console.log('\n=== SCALE PYRAMID — octave balance ===');
{
  const w = 160, h = 160, px = new Uint8Array(w * h * 4);
  const r = rng(5);
  for (let i = 0; i < w * h; i++) { const v = 20 + r() * 40; px[i*4]=v; px[i*4+1]=v; px[i*4+2]=v; px[i*4+3]=255; }
  // kuch boxes alag-alag jagah
  for (const b of [[10,10],[100,20],[30,100],[110,110],[70,70]]) {
    for (let y = b[1]; y < b[1] + 18; y++) for (let x = b[0]; x < b[0] + 18; x++) {
      const i = (y * w + x) * 4; px[i]=240; px[i+1]=240; px[i+2]=240;
    }
  }
  const kps = F.detectMultiScale(px, w, h, { maxCorners: 120, threshold: 5e3, levels: 4 });
  const oct = {};
  for (const k of kps) oct[k.octave] = (oct[k.octave] || 0) + 1;
  const levels = Object.keys(oct).length;
  ok('ek se zyada octave', levels >= 2, JSON.stringify(oct));
  // BUG tha: 199/200 octave 0 par. Ab balance hona chahiye.
  const maxShare = Math.max.apply(null, Object.values(oct)) / kps.length;
  ok('koi octave sab nahi le raha', maxShare < 0.85,
     'max share ' + Math.round(maxShare * 100) + '%');
  ok('coords original scale me', kps.every(k => k.x >= 0 && k.x <= w * 1.1));
}

console.log('\n=== RANSAC — outliers hataao ===');
{
  const r = rng(7);
  const pairs = [];
  for (let i = 0; i < 100; i++) {
    const x1 = r() * 100, y1 = r() * 100;
    if (i < 60) pairs.push({ x1, y1, x2: x1 * 1.1 + 5, y2: y1 * 1.1 + 3 });  // inlier
    else pairs.push({ x1, y1, x2: r() * 150, y2: r() * 150 });                // outlier
  }
  const res = R.ransac(pairs, { threshold: 3 });
  ok('inliers mile', res.inliers.length >= 55, res.inliers.length + '/100 (60 asli)');
  ok('outliers hataye', res.outlierCount >= 35, res.outlierCount);
  ok('scale sahi', Math.abs(res.model.scale - 1.1) < 0.05, res.model.scale.toFixed(3));
  ok('iterations kam (adaptive)', res.iterations < 100, res.iterations);
}

console.log('\n=== RANSAC — sab inlier ===');
{
  const pairs = [];
  for (let i = 0; i < 50; i++) pairs.push({ x1: i, y1: i * 2, x2: i * 2 + 10, y2: i * 4 + 5 });
  const res = R.ransac(pairs, { threshold: 2 });
  ok('sab inlier', res.inliers.length === 50, res.inliers.length);
  ok('scale 2', Math.abs(res.model.scale - 2) < 0.05, res.model.scale.toFixed(3));
}

console.log('\n=== RANSAC — sab outlier ===');
{
  const r = rng(11);
  const pairs = [];
  for (let i = 0; i < 40; i++) pairs.push({ x1: r()*100, y1: r()*100, x2: r()*100, y2: r()*100 });
  const res = R.ransac(pairs, { threshold: 0.5, minInliers: 10 });
  ok('bharosa nahi karta', res.model === null || res.inliers.length < 10,
     res.model ? res.inliers.length + ' inliers' : 'null');
}

console.log('\n=== RANSAC — edge ===');
{
  ok('khaali crash nahi', R.ransac([], {}).model === null);
  ok('1 pair crash nahi', R.ransac([{ x1: 0, y1: 0, x2: 1, y2: 1 }], {}).model === null);
  ok('degenerate points', R.ransac([{x1:5,y1:5,x2:6,y2:6},{x1:5,y1:5,x2:7,y2:7}], {}).model === null);
}

console.log('\n=== POORA PIPELINE — pyramid + RANSAC ===');
{
  const w = 200, h = 200;
  const r = rng(3);
  function scene(scale) {
    const px = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i++) { const v = 20 + r() * 30; px[i*4]=v; px[i*4+1]=v; px[i*4+2]=v; px[i*4+3]=255; }
    // TEXTURE zaroori hai — plain white box ke saare descriptor same hote
    // hain aur ratio test sab reject kar deta hai.
    const boxes = [[20,20],[80,30],[140,25],[30,110],[100,120],[150,140],[60,160]];
    for (const b of boxes) {
      const bx = Math.round(b[0] * scale), by = Math.round(b[1] * scale);
      const s = Math.round(20 * scale);
      for (let y = by; y < by + s && y < h; y++) for (let x = bx; x < bx + s && x < w; x++) {
        const i = (y * w + x) * 4;
        // har box me alag pattern — checkerboard offset
        const v = ((Math.floor((x - bx) / 4) + Math.floor((y - by) / 4)) % 2) ? 240 : 60;
        px[i]=v; px[i+1]=v; px[i+2]=v;
      }
    }
    return px;
  }
  const A = scene(1.0), B = scene(1.15);
  const ka = F.detectMultiScale(A, w, h, { maxCorners: 150, threshold: 4e3 });
  const kb = F.detectMultiScale(B, w, h, { maxCorners: 150, threshold: 4e3 });
  const m = F.match(ka, kb, { maxDist: 64, ratio: 0.8 });
  ok('matches mile', m.length > 5, m.length);
  if (m.length > 3) {
    const pairs = m.map(mm => ({ x1: ka[mm.a].x, y1: ka[mm.a].y, x2: kb[mm.b].x, y2: kb[mm.b].y }));
    const res = R.ransac(pairs, { threshold: 6 });
    ok('RANSAC ne inliers nikale', res.inliers.length > 0, res.inliers.length);
    if (res.model) {
      ok('scale ~1.15 mila', Math.abs(res.model.scale - 1.15) < 0.15,
         res.model.scale.toFixed(3));
    }
  }
}

console.log('\n' + '='.repeat(50));
console.log(`${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
