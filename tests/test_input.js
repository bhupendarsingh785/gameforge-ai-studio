/** Input regression tests with a tiny fake window; no browser dependency. */
const listeners = Object.create(null);
global.window = {
  innerWidth: 900,
  addEventListener(name, fn) { (listeners[name] ||= []).push(fn); }
};
const { Input } = require('../engine/core.js');
const input = new Input();
function emit(name, event) { for (const fn of listeners[name] || []) fn(event); }
function ok(name, condition) {
  if (!condition) { console.error('  ❌', name); process.exitCode = 1; }
  else console.log('  ✅', name);
}
const ev = (pointerId, x) => ({ pointerId, pointerType: 'touch', clientX: x, cancelable: true, preventDefault() {} });
emit('pointerdown', ev(1, 50));
ok('left touch activates left', input.left && !input.right);
emit('pointerdown', ev(2, 850));
ok('second finger can activate right simultaneously', input.left && input.right);
emit('pointerup', ev(1, 50));
ok('releasing left finger keeps right active', !input.left && input.right);
emit('pointerup', ev(2, 850));
ok('releasing final finger clears right', !input.right);
emit('pointerdown', ev(3, 450));
ok('center touch activates jump edge', input.jump && input.jumpPressed);
emit('pointercancel', ev(3, 450));
ok('cancel clears jump', !input.jump);
input.endFrame();
ok('endFrame clears jumpPressed', !input.jumpPressed);
let prevented = false;
emit('keydown', { key: 'ArrowLeft', preventDefault() { prevented = true; } });
ok('keyboard left works', input.left && prevented);
emit('keyup', { key: 'ArrowLeft', preventDefault() {} });
ok('keyboard release clears left', !input.left);
delete global.window;
