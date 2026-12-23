/** test_asei.js — ASEI safety + agents + orchestrator. */
const S = require('../asei/safety.js');
const A = require('../asei/agents/index.js');
let pass = 0, fail = 0;
function ok(n, c, d) { c ? (pass++, console.log('  ✅', n, d || '')) : (fail++, console.log('  ❌', n, d || '')); }

(async () => {

console.log('=== SAFETY — immutable ===');
{
  ok('safety.js khud immutable', S.guard(['asei/safety.js']).ok === false);
  ok('selfguard.py immutable', S.guard(['tools/selfguard.py']).ok === false);
  ok('normal file allowed', S.guard(['engine/physics.js']).ok === true);
  ok('IMMUTABLE list bhari', S.IMMUTABLE.length >= 4, S.IMMUTABLE.length + ' file');
}

console.log('\n=== SAFETY — human approval ===');
{
  ok('rm -rf blocked', S.classify('rm -rf /').safe === false);
  ok('git reset --hard blocked', S.classify('git reset --hard HEAD').safe === false);
  ok('git push --force blocked', S.classify('git push --force').safe === false);
  ok('drop table blocked', S.classify('DROP TABLE users').safe === false);
  ok('npm test allowed', S.classify('npm test').safe === true);
  ok('node script allowed', S.classify('node tests/test_physics.js').safe === true);
}

console.log('\n=== SAFETY — backup + diff ===');
{
  const b = S.backup('unit-test');
  ok('backup bana', b.count > 50, b.count + ' file');
  ok('snapshot me hash hai', Object.keys(b.files).length > 0);
  const d = S.diff(b);
  ok('turant diff khaali', d.changed.length === 0 && d.added.length === 0 && d.removed.length === 0,
     `${d.changed.length}c ${d.added.length}a ${d.removed.length}r`);
}

console.log('\n=== AGENTS — 10 specialist ===');
{
  ok('10 agent hain', A.ALL.length === 10, A.ALL.length + '');
  const names = A.ALL.map(a => a.name);
  for (const n of ['research', 'auditor', 'tester', 'repair', 'learner',
                   'decider', 'security', 'perf', 'architect', 'verifier'])
    ok('agent: ' + n, names.includes(n));
  ok('verifier alag hai (repair se)', names.includes('verifier') && names.includes('repair'));
  ok('har agent ka role hai', A.ALL.every(a => a.role && a.role.length > 5));
}

console.log('\n=== AGENTS — security false positive nahi ===');
{
  // apne aap ko secret na samjhe
  const r = await A.security.run({});
  const issues = r.issues || [];
  ok('apni file ko secret nahi samajhta',
     !issues.some(i => i.includes('asei/agents/index.js')), JSON.stringify(issues));
}

console.log('\n=== AGENTS — architect ===');
{
  const r = await A.architect.run({});
  ok('modules gine', r.modules > 20, r.modules + '');
  ok('bade module bataye', Array.isArray(r.tooBig), r.tooBig.length + ' bade');
}

console.log('\n=== ORCHESTRATOR — files ===');
{
  const fs = require('fs');
  ok('orchestrator.js hai', fs.existsSync(__dirname + '/../asei/orchestrator.js'));
  const src = fs.readFileSync(__dirname + '/../asei/orchestrator.js', 'utf8');
  ok('independent verify call', /A\.verifier\.run/.test(src));
  ok('backup pehle', src.indexOf('S.backup') < src.indexOf('A.ALL'));
  ok('decision log', /asei-decisions/.test(src));
  ok('learn sirf verified', /verified/.test(src));
}

console.log('\n' + '='.repeat(48));
console.log(`${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
})();
