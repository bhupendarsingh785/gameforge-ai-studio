'use strict';
const assert = require('assert');
const Core = require('../engine/core');

const oldRAF = global.requestAnimationFrame;
const oldPerf = global.performance;
let queue = [];
let clock = 0;
global.requestAnimationFrame = fn => { queue.push(fn); return queue.length; };
global.performance = { now: () => clock };

try {
  let updates = 0, alpha = -1;
  const loop = new Core.Loop(() => updates++, a => { alpha = a; });
  loop.start();
  loop.start(); // idempotent: must not schedule a second frame chain
  assert.strictEqual(queue.length, 1, 'start() twice schedules one RAF');

  let cb = queue.shift();
  clock = 250; // 250 ms stall: capped at 250 ms, but only 8 fixed steps allowed
  cb();
  assert.strictEqual(updates, 8, 'catch-up work is bounded');
  assert.ok(loop.droppedTime > 0.15, 'overload time is accounted instead of accumulating forever');
  assert.ok(alpha >= 0 && alpha < 1, 'render interpolation alpha stays in [0,1)');
  assert.ok(loop.acc < Core.STEP, 'no whole-step backlog remains');

  const stale = queue.shift();
  loop.stop();
  loop.start();
  const newCallback = queue.pop();
  const before = updates;
  stale(); // callback from old generation must be inert
  assert.strictEqual(updates, before, 'stale callback cannot revive old loop');
  loop.stop();
  newCallback();
  assert.strictEqual(updates, before, 'stopped loop does not update');
  console.log('Loop tests: 7/7 pass');
} finally {
  if (oldRAF === undefined) delete global.requestAnimationFrame; else global.requestAnimationFrame = oldRAF;
  if (oldPerf === undefined) delete global.performance; else global.performance = oldPerf;
}
