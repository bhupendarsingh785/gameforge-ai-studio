/** Regression tests for edge cases in the current 2D foundation. */
const { forgeSpec } = require('../forge/spec.js');
let pass = 0, fail = 0;
function ok(name, condition) {
  if (condition) { pass++; console.log('  ✅', name); }
  else { fail++; console.error('  ❌', name); }
}
const empty = forgeSpec('');
ok('empty prompt uses bounded defaults', empty.width === 32 && empty.map.length === 12);
const huge = forgeSpec('999999 platform, 999999 coin, 999999 enemy, 999999 width');
ok('hostile huge numbers are clamped', huge.width === 200 && huge.counts.platforms <= 40 && huge.counts.coins <= 200 && huge.counts.enemies <= 30);
const nonString = forgeSpec(null);
ok('null prompt is safe', nonString.map.length === 12);
const seededA = forgeSpec('4 platform 8 coin', 123);
const seededB = forgeSpec('4 platform 8 coin', 123);
ok('explicit seed is deterministic', JSON.stringify(seededA.map) === JSON.stringify(seededB.map));
ok('map rows are rectangular', new Set(seededA.map.map(row => row.length)).size === 1);
console.log(`Regression tests: ${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
