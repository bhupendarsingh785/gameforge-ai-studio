/** test_sprite.js — insan ke naap, drawing calls, props. */
const S = require('../engine/sprite.js');
let pass = 0, fail = 0;
function ok(n, c, d) { c ? (pass++, console.log('  ✅', n, d || '')) : (fail++, console.log('  ❌', n, d || '')); }

/** Fake canvas context — sirf calls ginta hai */
function fakeCtx() {
  const calls = [];
  const c = {
    fillStyle: '', strokeStyle: '', lineWidth: 0, lineCap: '',
    calls,
    _log(m) { calls.push(m); },
    beginPath() { this._log('beginPath'); },
    ellipse() { this._log('ellipse'); },
    arc() { this._log('arc'); },
    fill() { this._log('fill'); },
    stroke() { this._log('stroke'); },
    moveTo() { this._log('moveTo'); },
    lineTo() { this._log('lineTo'); },
    fillRect() { this._log('fillRect'); },
    save() { this._log('save'); },
    restore() { this._log('restore'); },
    closePath() { this._log('closePath'); }
  };
  return c;
}

console.log('=== RATIO — insan ke asli naap ===');
{
  // Research: head = 1/7.5 of total height (standard human proportion)
  ok('headH = 1/7.5', Math.abs(S.RATIO.headH - 1 / 7.5) < 1e-9, S.RATIO.headH.toFixed(4));
  ok('legLen = 0.47', S.RATIO.legLen === 0.47);
  ok('armLen = 0.42', S.RATIO.armLen === 0.42);
  ok('shoulderW ~ 0.45/1.70', Math.abs(S.RATIO.shoulderW - 0.45 / 1.70) < 1e-9);
  // hisse jode 1 se kam ho
  const used = S.RATIO.headH + S.RATIO.legLen;
  ok('head + leg < 1 (dhad ke liye jagah)', used < 1, used.toFixed(3));
}

console.log('\n=== humanSpec ===');
{
  const d = S.humanSpec();
  ok('default height 1.70', d.h === 1.7, d.h);
  ok('sab rang hain', ['body', 'shirt', 'pants', 'hair'].every(k => typeof d[k] === 'string'));
  const c = S.humanSpec({ shirt: '#ff0000', h: 1.4 });
  ok('override chalta', c.shirt === '#ff0000' && c.h === 1.4);
  ok('baaki default rehte', c.body === d.body && c.hair === d.hair);
  ok('khaali object crash nahi', S.humanSpec({}).h === 1.7);
}

console.log('\n=== drawHuman ===');
{
  const g = fakeCtx();
  S.drawHuman(g, S.humanSpec(), 64, 100, 200, { facing: 1 });
  ok('drawing calls hue', g.calls.length > 10, g.calls.length + ' call');
  ok('sir bana (ellipse)', g.calls.includes('ellipse'));
  ok('aankh bani (arc)', g.calls.includes('arc'));
  ok('dhad bana (fillRect)', g.calls.includes('fillRect'));
  ok('haath/pair bane (stroke)', g.calls.includes('stroke'));

  // facing -1 se crash nahi
  const g2 = fakeCtx();
  let crashed = false;
  try { S.drawHuman(g2, S.humanSpec(), 64, 0, 0, { facing: -1, walkPhase: 1.5 }); }
  catch (e) { crashed = true; }
  ok('facing -1 + walkPhase crash nahi', !crashed);

  // st khaali
  const g3 = fakeCtx();
  crashed = false;
  try { S.drawHuman(g3, S.humanSpec(), 64, 0, 0); } catch (e) { crashed = true; }
  ok('state khaali ho to bhi chale', !crashed);

  // height badalne se calls badalte nahi (proportion)
  const g4 = fakeCtx(), g5 = fakeCtx();
  S.drawHuman(g4, S.humanSpec({ h: 1.0 }), 64, 0, 0, {});
  S.drawHuman(g5, S.humanSpec({ h: 2.0 }), 64, 0, 0, {});
  ok('height se calls same', g4.calls.length === g5.calls.length);
}

console.log('\n=== drawCoin / drawPlatform ===');
{
  const g = fakeCtx();
  S.drawCoin(g, 64, 10, 20, 0);
  ok('coin bana', g.calls.includes('ellipse') && g.calls.includes('stroke'));
  const g2 = fakeCtx();
  S.drawCoin(g2, 64, 0, 0);          // phase khaali
  ok('coin bina phase crash nahi', g2.calls.length > 0);

  const g3 = fakeCtx();
  S.drawPlatform(g3, 64, { x: 0, y: 10, w: 3, h: 2 });
  ok('platform bana (2 fillRect)', g3.calls.filter(c => c === 'fillRect').length === 2);
  const g4 = fakeCtx();
  S.drawPlatform(g4, 64, { x: 0, y: 10, w: 3, h: 2 }, '#fff');
  ok('platform custom top colour', g4.calls.length === 2);
}

console.log('\n' + '='.repeat(44));
console.log(`${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
