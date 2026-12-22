/** test_audio.js — note physics, SFX, envelope. */
const A = require('../engine/audio.js');
let pass = 0, fail = 0;
function ok(n, c, d) { c ? (pass++, console.log('  ✅', n, d || '')) : (fail++, console.log('  ❌', n, d || '')); }

console.log('=== noteHz — asli physics ===');
{
  // A4 = 440 Hz (concert pitch), semitone = 2^(1/12)
  ok('A4 = 440', A.noteHz('A4') === 440, A.noteHz('A4'));
  ok('A5 = 880 (octave)', Math.abs(A.noteHz('A5') - 880) < 0.01, A.noteHz('A5').toFixed(2));
  ok('A3 = 220', Math.abs(A.noteHz('A3') - 220) < 0.01, A.noteHz('A3').toFixed(2));
  ok('C4 = 261.63', Math.abs(A.noteHz('C4') - 261.626) < 0.01, A.noteHz('C4').toFixed(2));
  ok('C5 = 523.25', Math.abs(A.noteHz('C5') - 523.251) < 0.01, A.noteHz('C5').toFixed(2));
  ok('E4 = 329.63', Math.abs(A.noteHz('E4') - 329.628) < 0.01, A.noteHz('E4').toFixed(2));
  // semitone ratio
  const a4 = A.noteHz('A4'), bb4 = A.noteHz('A#4');
  ok('A#4 = A4 * 2^(1/12)', Math.abs(bb4 / a4 - Math.pow(2, 1 / 12)) < 1e-9,
     (bb4 / a4).toFixed(6));
  // flat
  ok('Bb4 = A#4', Math.abs(A.noteHz('Bb4') - A.noteHz('A#4')) < 0.01);
  // octave = 2x
  ok('har octave 2x', Math.abs(A.noteHz('G6') / A.noteHz('G5') - 2) < 1e-9);
  // galat input
  ok('galat naam -> 440 default', A.noteHz('zzz') === 440);
  ok('khaali -> 440', A.noteHz('') === 440);
}

console.log('\n=== SFX ===');
{
  const keys = Object.keys(A.SFX);
  ok('6 SFX', keys.length === 6, keys.join(','));
  for (const k of ['jump', 'land', 'coin', 'hit', 'win', 'lose']) {
    ok(`SFX.${k} hai`, typeof A.SFX[k] === 'function');
  }
  // Node me AudioContext nahi — crash nahi hona chahiye
  let crashed = false;
  try { for (const k of keys) A.SFX[k](); } catch (e) { crashed = true; }
  ok('bina AudioContext crash nahi', !crashed);
}

console.log('\n=== ensure / beep / noise ===');
{
  ok('ensure() Node me null', A.ensure() === null);
  let crashed = false;
  try {
    A.beep({ note: 'C5', dur: 0.1 });
    A.beep({ freq: 440 });
    A.noise({ dur: 0.1 });
    A.noise();
  } catch (e) { crashed = true; }
  ok('beep/noise bina context crash nahi', !crashed);
}

console.log('\n' + '='.repeat(44));
console.log(`${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
