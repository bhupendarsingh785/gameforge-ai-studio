/** test_utility.js — utility AI (score-based decision). */
const { Action, Brain, CURVES } = require('../engine/ai/utility.js');
let pass = 0, fail = 0;
function ok(n, c, d) { c ? (pass++, console.log('  ✅', n, d || '')) : (fail++, console.log('  ❌', n, d || '')); }

console.log('=== curves ===');
{
  ok('linear(0.5) = 0.5', CURVES.linear(0.5) === 0.5);
  ok('quad(0.5) = 0.25', CURVES.quad(0.5) === 0.25);
  ok('cubic(0.5) = 0.125', CURVES.cubic(0.5) === 0.125);
  ok('inv(0.2) = 0.8', Math.abs(CURVES.inv(0.2) - 0.8) < 1e-9);
  ok('logistic(0.5) = 0.5', Math.abs(CURVES.logistic(0.5) - 0.5) < 1e-6);
  ok('logistic tez badhta', CURVES.logistic(0.6) > 0.7);
  ok('step(0.6) = 1', CURVES.step(0.6) === 1);
  ok('step(0.4) = 0', CURVES.step(0.4) === 0);
}

console.log('\n=== action score ===');
{
  const a = new Action('t', [{ score: () => 0.5, curve: 'quad' }], 2);
  ok('0.5 quad * 2 = 0.5', Math.abs(a.score({}) - 0.5) < 1e-9, a.score({}));
  const b = new Action('z', [{ score: () => 0 }], 1);
  ok('0 consideration -> 0 score', b.score({}) === 0);
  const c = new Action('n', [{ score: () => NaN }], 1);
  ok('NaN -> 0 (crash nahi)', c.score({}) === 0);
  const d = new Action('c', [{ score: () => 5 }], 1);
  ok('1 se zyada clamp', d.score({}) <= 1, d.score({}));
}

console.log('\n=== faisla ===');
{
  const mk = () => new Brain([
    new Action('eat', [{ score: w => w.hunger, curve: 'quad' }], 1),
    new Action('fight', [{ score: w => 1 - w.enemyDist / 20 }], 0.6),
    new Action('flee', [{ score: w => 1 - w.health, curve: 'quad' }], 1.5)
  ]);
  ok('bhookh zyada -> eat', mk().pick({ hunger: 0.9, enemyDist: 10, health: 1 }).name === 'eat');
  ok('dushman paas -> fight', mk().pick({ hunger: 0.1, enemyDist: 2, health: 1 }).name === 'fight');
  ok('health kam -> flee', mk().pick({ hunger: 0.9, enemyDist: 10, health: 0.1 }).name === 'flee');
}

console.log('\n=== histeresis ===');
{
  const b = new Brain([
    new Action('a', [{ score: () => 0.5 }], 1),
    new Action('b', [{ score: () => 0.55 }], 1)
  ], { bonus: 0.1 });
  b.pick({});                        // b jeeta
  const first = b.current.name;
  ok('pehle b jeeta', first === 'b', first);
  // ab b ko bonus milega, a nahi -> b hi rahega
  const second = b.pick({}).name;
  ok('histeresis se stable', second === 'b', second);
}

console.log('\n=== edge ===');
{
  const b = new Brain([]);
  ok('khaali brain crash nahi', b.pick({}) === null);
  const c = new Brain([new Action('x', [{ score: () => { throw new Error('boom'); } }], 1)]);
  ok('crashing scorer -> 0', c.pick({}).name === 'x');
  ok('crash par score 0', c.lastScores.x === 0);
  ok('kabhi NaN nahi', Object.values(c.lastScores).every(isFinite));
}

console.log('\n' + '='.repeat(44));
console.log(`${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
