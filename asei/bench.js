#!/usr/bin/env node
/** bench.js — auto loop ka halka benchmark (performance). */
'use strict';
const P = require('../engine/physics.js');
const S = require('../engine/spatial.js');
const N = require('../engine/ml/neural.js');

const out = [];

// physics broad-phase
{
  const b = new P.Body({ x: 0, y: 0, w: 1, h: 1 });
  const solids = [];
  for (let i = 0; i < 400; i++) solids.push(new P.Box(i * 2, 5, 1, 1));
  const h = new S.SpatialHash(4); h.build(solids);
  const t = Date.now();
  for (let k = 0; k < 3000; k++) b.step(1 / 120, solids, h);
  out.push({ name: 'physics 3000 step', ms: Date.now() - t });
}

// neural forward
{
  const net = new N.Net([16, 64, 64, 8], { seed: 1 });
  const x = new Array(16).fill(0.5);
  const t = Date.now();
  for (let k = 0; k < 10000; k++) net.forward(x);
  out.push({ name: 'neural 10000 forward', ms: Date.now() - t });
}

// neural train
{
  const net = new N.Net([8, 32, 4], { seed: 2, lr: 0.01 });
  const t = Date.now();
  for (let k = 0; k < 2000; k++) net.trainMSE(new Array(8).fill(0.3), new Array(4).fill(0.5));
  out.push({ name: 'neural 2000 train', ms: Date.now() - t });
}

let ok = true;
out.forEach(o => { if (o.ms > 5000) ok = false; });
if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ results: out, ok }, null, 1));
} else {
  console.log(out.map(o => `${o.name}: ${o.ms}ms`).join(' | '));
  console.log(ok ? '\n  ✅ sab benchmark pass' : '\n  ❌ kuch dheema hai');
}
process.exit(ok ? 0 : 1);
