/** test_planner.js — GOAP + learned utility (utility AI se aage). */
const { State, Action, Planner, Brain } = require('../engine/ai/planner.js');
let pass = 0, fail = 0;
function ok(n, c, d) { c ? (pass++, console.log('  ✅', n, d || '')) : (fail++, console.log('  ❌', n, d || '')); }

const mkActs = () => [
  new Action('pickup_gun', { gunOnGround: true }, { hasGun: true, gunOnGround: false }, { cost: 1 }),
  new Action('shoot', { hasGun: true, enemyAlive: true }, { enemyAlive: false }, { cost: 1 }),
  new Action('punch', { enemyNear: true, enemyAlive: true }, { enemyAlive: false }, { cost: 3 }),
];
const mkState = () => new State({ gunOnGround: true, enemyAlive: true, enemyNear: true });

console.log('=== state ===');
{
  const s = new State({ a: true, b: false });
  ok('has()', s.has('a') && !s.has('b'));
  ok('key stable', s.key() === new State({ b: false, a: true }).key());
  ok('apply effects', s.apply({ c: true }).has('c'));
  ok('apply immutable', !s.has('c'));
  ok('satisfies', s.satisfies({ a: true }));
  ok('satisfies fail', !s.satisfies({ a: false }));
  ok('goalMet', s.goalMet({ a: true, b: false }));
}

console.log('\n=== PLANNING — utility AI yeh nahi kar sakta ===');
{
  const p = new Planner(mkActs());
  const plan = p.plan(mkState(), { enemyAlive: false });
  ok('plan bana', Array.isArray(plan) && plan.length > 0);
  ok('multi-step plan', plan.length === 2, plan.map(a => a.name).join('->'));
  ok('optimal (cost 2, punch 3 nahi)',
     plan.map(a => a.name).join(',') === 'pickup_gun,shoot');
  ok('preconditions respect', plan[1].name === 'shoot' && plan[0].name === 'pickup_gun');
}

console.log('\n=== goal already met ===');
{
  const p = new Planner(mkActs());
  const s = new State({ enemyAlive: false });
  ok('khaali plan', p.plan(s, { enemyAlive: false }).length === 0);
}

console.log('\n=== plan namumkin ===');
{
  const p = new Planner(mkActs());
  const s = new State({ gunOnGround: false, enemyAlive: true, enemyNear: false });
  ok('null return', p.plan(s, { enemyAlive: false }) === null);
  const ex = p.explain(s, { enemyAlive: false });
  ok('explain missing', ex.missing.includes('enemyAlive'));
}

console.log('\n=== LEARNING — static utility AI yeh nahi kar sakta ===');
{
  const acts = mkActs();
  const shoot = acts[1];
  const v0 = shoot.value;
  shoot.learn(false, 0, 0.3);
  ok('fail se value girti', shoot.value < v0, shoot.value.toFixed(3));
  for (let i = 0; i < 10; i++) shoot.learn(false, 0, 0.3);
  ok('bahut fail se ~0', shoot.value < 0.1, shoot.value.toFixed(3));
  ok('kabhi negative nahi', shoot.value >= 0.05);

  const punch = acts[2];
  for (let i = 0; i < 10; i++) punch.learn(true, 1, 0.3);
  ok('success se ~1', punch.value > 0.9, punch.value.toFixed(3));
  ok('successRate naapa', punch.successRate() === 1);
}

console.log('\n=== plan LEARNING se badalta hai ===');
{
  const acts = mkActs();
  const p = new Planner(acts);
  const before = p.plan(mkState(), { enemyAlive: false }).map(a => a.name).join(',');
  for (let i = 0; i < 10; i++) acts[1].learn(false, 0, 0.3);   // shoot fail
  const after = p.plan(mkState(), { enemyAlive: false }).map(a => a.name).join(',');
  ok('shuru me shoot', before === 'pickup_gun,shoot', before);
  ok('fail ke baad punch', after === 'punch', after);
  ok('plan badla', before !== after);
}

console.log('\n=== Brain — plan + learn ===');
{
  const b = new Brain(mkActs(), { alpha: 0.3 });
  b.setGoal({ enemyAlive: false });
  const a1 = b.next(mkState());
  ok('pehla action', a1 && a1.name === 'pickup_gun', a1 && a1.name);
  b.report(true, 1);
  const a2 = b.next(mkState().apply({ gunOnGround: false, hasGun: true }));
  ok('doosra action', a2 && a2.name === 'shoot', a2 && a2.name);
  const v = b.report(false, 0);
  ok('fail report se value girti', v < 1, v.toFixed(3));
  ok('fail par replan', b.plan_ === null);
}

console.log('\n=== edge ===');
{
  const p = new Planner([]);
  ok('khaali actions -> null', p.plan(new State({ a: 1 }), { b: 1 }) === null);
  const b = new Brain([]);
  ok('khaali brain -> null', b.next(new State({})) === null);
  b.setGoal(null);
  ok('goal null -> null', b.next(new State({})) === null);

  // bekaar action (kuch nahi badalta) infinite loop na kare
  const acts = [new Action('noop', {}, {})];
  const p2 = new Planner(acts, { maxNodes: 100 });
  ok('noop se hang nahi', p2.plan(new State({ a: 1 }), { b: 1 }) === null);
}

console.log('\n' + '='.repeat(46));
console.log(`${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
