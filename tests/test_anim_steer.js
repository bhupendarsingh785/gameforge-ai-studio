/** test_anim_steer.js — animation + steering. */
const A = require('../engine/anim.js');
const S = require('../engine/ai/steer.js');
let pass = 0, fail = 0;
function ok(n, c, d) { c ? (pass++, console.log('  ✅', n, d || '')) : (fail++, console.log('  ❌', n, d || '')); }

console.log('=== clip ===');
{
  const c = new A.Clip('t', [{ dur: 0.1 }, { dur: 0.2 }, { dur: 0.3 }], true);
  ok('total 0.6', Math.abs(c.total - 0.6) < 1e-9, c.total);
  ok('t=0.05 -> frame 0', c.frameAt(0.05) === 0);
  ok('t=0.15 -> frame 1', c.frameAt(0.15) === 1);
  ok('t=0.45 -> frame 2', c.frameAt(0.45) === 2);
  ok('t=0.65 -> frame 0 (loop)', c.frameAt(0.65) === 0);
  const nl = new A.Clip('n', [{ dur: 0.1 }, { dur: 0.1 }], false);
  ok('non-loop done', nl.done(0.25) === true);
  ok('non-loop last frame par ruke', nl.frameAt(0.5) === 1, nl.frameAt(0.5));
  ok('khaali clip crash nahi', new A.Clip('e', [], true).frameAt(1) === 0);
}

console.log('\n=== animator ===');
{
  const an = new A.Animator(A.playerClips(), 'idle');
  ok('idle se shuru', an.current === 'idle');
  ok('walk par jaata', an.play('walk') === true && an.current === 'walk');
  ok('same clip par reset nahi', an.play('walk') === false);
  ok('restart force', an.play('walk', true) === true);
  an.play('jump'); an.time = 0.6; an.update(0.01);
  ok('non-loop khatam -> idle', an.current === 'idle', an.current);
  ok('anjaan clip ignore', an.play('nope') === false);
}

console.log('\n=== clipFor ===');
{
  ok('khada -> idle', A.clipFor({ vx: 0, onGround: true }) === 'idle');
  ok('chalta -> walk', A.clipFor({ vx: 2, onGround: true }) === 'walk');
  ok('hawa me -> jump', A.clipFor({ vx: 0, onGround: false }) === 'jump');
  ok('attack priority', A.clipFor({ vx: 2, onGround: true, attacking: true }) === 'attack');
}

console.log('\n=== seek/arrive ===');
{
  const sk = S.seek({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 10, y: 0 }, 2);
  ok('seek x=2', Math.abs(sk.x - 2) < 1e-9, sk.x.toFixed(2));
  ok('seek y=0', Math.abs(sk.y) < 1e-9);
  const far = S.arrive({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 10, y: 0 }, 2, 2);
  const near = S.arrive({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 }, 2, 2);
  ok('arrive door = maxSpeed', Math.abs(far.x - 2) < 1e-9, far.x.toFixed(2));
  ok('arrive paas = dheema', near.x < far.x, near.x.toFixed(2) + ' < ' + far.x.toFixed(2));
  ok('arrive target par ruke', Math.abs(S.arrive({ x: 5, y: 0 }, { x: 1, y: 0 },
     { x: 5, y: 0 }, 2, 2).x + 1) < 1e-9);
}

console.log('\n=== path follower ===');
{
  const pf = new S.PathFollower({ radius: 0.6, maxSpeed: 2 });
  pf.setPath([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }]);
  let pos = { x: 0.5, y: 0.5 }, steps = 0;
  while (!pf.done && steps < 300) {
    const r = pf.step(pos, { x: 0, y: 0 }, 1 / 60, 1);
    pos.x += r.vx / 60; pos.y += r.vy / 60; steps++;
  }
  ok('path poora hua', pf.done, steps + ' step');
  ok('300 step se kam', steps < 300, steps);
  ok('goal ke paas pahuncha', Math.abs(pos.x - 2.5) < 1.2, pos.x.toFixed(2));

  // RADIUS ke bina gol ghoomta hai — radius ke saath nahi
  const tight = new S.PathFollower({ radius: 0.01, maxSpeed: 2 });
  tight.setPath([{ x: 0, y: 0 }]);
  let p2 = { x: 1.0, y: 0.9 }, s2 = 0;
  while (!tight.done && s2 < 600) {
    const r = tight.step(p2, { x: 0, y: 0 }, 1 / 60, 1);
    p2.x += r.vx / 60; p2.y += r.vy / 60; s2++;
  }
  ok('chhota radius zyada step leta', s2 > steps, s2 + ' vs ' + steps);

  ok('khaali path done', new S.PathFollower({}).done === true);
}

console.log('\n' + '='.repeat(44));
console.log(`${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
