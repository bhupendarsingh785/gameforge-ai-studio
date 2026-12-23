/** bench.js — acceptance ke liye physics benchmark. */
const P = require('../engine/physics.js');
const S = require('../engine/spatial.js');
const b = new P.Body({ x: 0, y: 0, w: 1, h: 1 });
const solids = [];
for (let i = 0; i < 400; i++) solids.push(new P.Box(i * 2, 5, 1, 1));
const h = new S.SpatialHash(4); h.build(solids);
const t = Date.now();
for (let k = 0; k < 3000; k++) b.step(1 / 120, solids, h);
console.log(Date.now() - t);
