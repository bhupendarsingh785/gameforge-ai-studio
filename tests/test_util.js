/** test_util.js — shared helpers (duplicate se bachne ke liye). */
const U = require('../engine/util.js');
let pass = 0, fail = 0;
function ok(n, c, d) { c ? (pass++, console.log('  ✅', n, d || '')) : (fail++, console.log('  ❌', n, d || '')); }

console.log('=== key ===');
{
  ok('key(1,2)', U.key(1, 2) === '1,2');
  ok('key(0,0)', U.key(0, 0) === '0,0');
  ok('key(-5,3)', U.key(-5, 3) === '-5,3');
  ok('alag coords alag key', U.key(1, 2) !== U.key(2, 1));
}

console.log('\n=== wrap ===');
{
  ok('wrap(0)', Math.abs(U.wrap(0)) < 1e-12);
  ok('wrap(π) = π', Math.abs(U.wrap(Math.PI) - Math.PI) < 1e-12);
  ok('wrap(3π) = π', Math.abs(U.wrap(3 * Math.PI) - Math.PI) < 1e-9, U.wrap(3 * Math.PI).toFixed(6));
  // -3π -> -π (sahi hai — -π aur π same angle hain)
  ok('wrap(-3π) = -π', Math.abs(U.wrap(-3 * Math.PI) + Math.PI) < 1e-9, U.wrap(-3*Math.PI).toFixed(6));
  ok('wrap(4)', Math.abs(U.wrap(4) - (4 - 2 * Math.PI)) < 1e-9);
  ok('range -π..π', [-10, -3, 0, 3, 10].every(v => {
    const w = U.wrap(v); return w >= -Math.PI - 1e-9 && w <= Math.PI + 1e-9;
  }));
}

console.log('\n=== makeRng ===');
{
  const r1 = U.makeRng(42), r2 = U.makeRng(42);
  const a = [r1(), r1(), r1()], b = [r2(), r2(), r2()];
  ok('same seed = same sequence', a.every((v, i) => v === b[i]));
  const r3 = U.makeRng(43);
  ok('alag seed = alag', r3() !== a[0]);
  ok('range 0..1', Array.from({ length: 100 }, () => U.makeRng(7)()).every(v => v >= 0 && v < 1));
  const r4 = U.makeRng(1);
  const vals = Array.from({ length: 200 }, () => r4());
  ok('200 values 0..1', vals.every(v => v >= 0 && v < 1));
}

console.log('\n=== fnv1a ===');
{
  ok('fnv1a("") = basis', U.fnv1a('') === 2166136261);
  ok('same input same hash', U.fnv1a('abc') === U.fnv1a('abc'));
  ok('alag input alag hash', U.fnv1a('abc') !== U.fnv1a('abd'));
  ok('32-bit', U.fnv1a('test') >= 0 && U.fnv1a('test') <= 0xFFFFFFFF);
}

console.log('\n=== walkDir ===');
{
  const path = require('path');
  const ROOT = path.join(__dirname, '..');
  const files = U.walkDir(path.join(ROOT, 'engine'));
  ok('engine files mile', files.length > 5, files.length + '');
  ok('sab .js', files.every(f => f.endsWith('.js')));
  ok('galat dir khaali', U.walkDir('/nonexistent-xyz').length === 0);
  const onlyAi = U.walkDir(path.join(ROOT, 'engine', 'ai'));
  ok('subfolder bhi', onlyAi.length > 3, onlyAi.length + '');
}

console.log('\n=== makeChecker ===');
{
  const check = U.makeChecker();
  ok('check function hai', typeof check === 'function');
  check('test1', true, 'detail');
  check('test2', false);
  ok('results bane', check.results.length === 2, check.results.length + '');
  ok('pass flag sahi', check.results[0].pass === true && check.results[1].pass === false);
  ok('return value', check('test3', true) === true);
}

console.log('\n' + '='.repeat(48));
console.log(`${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
