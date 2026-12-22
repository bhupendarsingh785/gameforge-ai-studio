/** test_forge.js — text se level banta hai, aur theek banta hai? */
const S = require('../forge/spec.js');
let pass = 0, fail = 0;
function ok(n, c, d) { c ? (pass++, console.log('  ✅', n, d || '')) : (fail++, console.log('  ❌', n, d || '')); }

console.log('=== basic ===');
const a = S.forgeSpec('5 platform, 12 coin, 2 dushman, 40 chaudi');
ok('width 40', a.width === 40, a.width);
ok('platform 5', a.counts.platforms === 5, a.counts.platforms);
ok('coin 12', a.counts.coins === 12, a.counts.coins);
ok('dushman 2', a.counts.enemies === 2, a.counts.enemies);
ok('row 12', a.map.length === 12, a.map.length);
ok('sab row same width', new Set(a.map.map(r => r.length)).size === 1);

console.log('\n=== level khelne layak ===');
ok('player hai', a.map.some(r => r.includes('P')));
ok('goal hai', a.map.some(r => r.includes('G')));
ok('zameen hai', a.map[11].includes('#'));
ok('khaai hai', a.map[11].includes('.'));

console.log('\n=== deterministic ===');
const b = S.forgeSpec('5 platform, 12 coin, 2 dushman, 40 chaudi');
ok('same text = same level', JSON.stringify(a.map) === JSON.stringify(b.map));
const c = S.forgeSpec('5 platform, 12 coin, 2 dushman, 40 chaudi', 999);
ok('alag seed = alag level', JSON.stringify(a.map) !== JSON.stringify(c.map));

console.log('\n=== hadd ===');
const big = S.forgeSpec('999 platform, 999 coin, 999 dushman, 9999 chaudi');
ok('width 200 par cap', big.width === 200, big.width);
ok('platform 40 par cap', big.counts.platforms <= 40, big.counts.platforms);
const none = S.forgeSpec('');
ok('khaali text se bhi level bane', none.map.length === 12, none.map.length);

console.log('\n=== default ===');
ok('default width 32', none.width === 32, none.width);
ok('default platform 4', none.counts.platforms === 4, none.counts.platforms);

// honesty — output me status + limits hone chahiye
console.log('\n=== honesty ===');
const h = S.forgeSpec('4 platform, 6 coin');
ok('status hai', typeof h.status === 'string' && h.status.length > 0, h.status);
ok('limits array hai', Array.isArray(h.limits) && h.limits.length > 0,
   h.limits ? h.limits.length + ' limits' : 'nahi');
ok('limits me 3D ka zikr', h.limits.some(l => /3D/i.test(l)));

console.log('\n' + '='.repeat(40));
console.log(`${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
