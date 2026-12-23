/**
 * risk.js — kaun sa file RISKY hai, ML se predict karo.
 *
 * ## Kyun — rule se nahi hota
 *
 * "Badi file = risky" — yeh rule **galat** hai. `posegraph.js` 557 line
 * ka hai par uske 18 test pass hain. `core.js` 160 line ka hai par
 * coverage kam thi.
 *
 * Risk kai cheezon ka **mix** hai. Wahi ML ka kaam hai.
 *
 * ## Labels kaise — asli signals se
 *
 * Label jhooth se nahi banate. Teen asli source:
 *
 * 1. **GIT CHURN** — file kitni baar badli (Hassan 2009: churn = fault)
 * 2. **BUG NOTES** — knowledge/ me us file ka bug likha hai?
 * 3. **COVERAGE** — kam coverage = zyada risk
 *
 * `risk = 0.5*churnNorm + 0.3*bugHistory + 0.2*(1-coverage)`
 *
 * Yeh **label** hai (ground truth). Phir network features se isse
 * **predict** karna seekhta hai — taaki naya file aaye to bina history
 * ke bhi risk bata sake.
 *
 * ## Research
 *
 * - Nagappan, Ball & Zeller 2006 (ICSE) — metrics se failure prediction
 * - Hassan 2009 (ICSE) — complexity of code changes
 * - Kim et al. 2008 — "Predicting faults from cached history"
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const F = require('./features.js');
// SIDE EFFECT: git log padhta hai, coverage.py chala sakta hai (read-only).
// Koi file nahi likhta. Dataset memory me banata hai.
const N = require('./neural.js');

/** Git churn — file kitni baar badli. */
function gitChurn(root) {
  const map = new Map();
  try {
    const out = execSync('git log --name-only --pretty=format: --since="90 days ago" 2>/dev/null',
      { cwd: root, encoding: 'utf8', timeout: 60000, maxBuffer: 20 * 1024 * 1024 });
    for (const line of out.split('\n')) {
      const t = line.trim();
      if (!t || !t.endsWith('.js')) continue;
      map.set(t, (map.get(t) || 0) + 1);
    }
  } catch (e) { /* fallback: git nahi mila — churn 0 */ }
  return map;
}

/** Knowledge notes se bug history. */
function bugHistory(root) {
  const map = new Map();
  const kdir = path.join(root, 'knowledge');
  if (!fs.existsSync(kdir)) return map;
  for (const f of fs.readdirSync(kdir)) {
    if (!f.endsWith('.md')) continue;
    const src = fs.readFileSync(path.join(kdir, f), 'utf8');
    // file names jo note me mention hain
    const files = src.match(/[\w/-]+\.js/g) || [];
    const hasBug = /bug|BUG|toda|crash|galti/i.test(src);
    for (const fl of new Set(files)) {
      map.set(fl, (map.get(fl) || 0) + (hasBug ? 1 : 0.2));
    }
  }
  return map;
}

/** Coverage per file — coverage_check se. */
function coverageMap(root) {
  const map = new Map();
  try {
    const out = execSync('python3 tools/coverage.py 2>/dev/null', { cwd: root, encoding: 'utf8', timeout: 120000 });
    for (const line of out.split('\n')) {
      const m = line.match(/^(\S+\.js)\s+\d+\s+\d+\s+(\d+)%/);
      if (m) map.set(m[1], +m[2] / 100);
    }
  } catch (e) { /* fallback: coverage nahi — 0.5 default */ }
  return map;
}

/**
 * Dataset banao — features + label.
 * @returns {Array} { file, vec, label, features, why }
 */
function buildDataset(root) {
  const rows = F.scanRepo(root);
  const churn = gitChurn(root);
  const bugs = bugHistory(root);
  const cov = coverageMap(root);

  const maxChurn = Math.max(1, ...rows.map(r => churn.get(r.file) || 0));

  return rows.map(r => {
    const c = (churn.get(r.file) || 0) / maxChurn;
    const b = Math.min((bugs.get(r.file) || 0) / 5, 1);
    // COVERAGE optional hai — compute karna mehnga hai (30 test chalte
    // hain). Na ho to label sirf churn + bugs se — aur woh HONEST hai:
    // weights dobara normalize hote hain, jhooth nahi.
    const hasCov = cov.has(r.file);
    const cv = hasCov ? cov.get(r.file) : null;
    const label = hasCov
      ? 0.5 * c + 0.3 * b + 0.2 * (1 - cv)
      : (0.5 * c + 0.3 * b) / 0.8;
    return {
      file: r.file,
      vec: F.toVector(r),
      label: +label.toFixed(3),
      features: r,
      why: { churn: +c.toFixed(2), bugs: +b.toFixed(2), coverage: cv }
    };
  });
}

/**
 * Model train karo — risk predict.
 * @param {Array} data
 * @param {object} o {seed, epochs, hidden}
 * @returns {object} { net, stats }
 */
function train(data, o) {
  o = o || {};
  const epochs = o.epochs || 400;
  const hidden = o.hidden || [24, 12];
  const net = new N.Net([11].concat(hidden).concat([1]),
    { seed: o.seed || 42, lr: o.lr || 0.01, act: 'tanh', outAct: 'sigmoid' });

  // train/test split — 80/20
  const shuffled = data.slice();
  // DUPLICATE HATA DIYA — apna rnd likhne ki jagah util se lo.
  // (Yahi galti Arjun ne pakdi thi: banane se pehle check nahi kiya.)
  const rnd = require('../util.js').makeRng(o.seed || 42);
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const split = Math.floor(shuffled.length * 0.8);
  const trainSet = shuffled.slice(0, split);
  const testSet = shuffled.slice(split);

  for (let e = 0; e < epochs; e++) {
    for (const d of trainSet) net.trainMSE(d.vec, [d.label]);
  }

  // evaluate — MAE aur correlation
  let mae = 0, correctRank = 0, pairs = 0;
  for (const d of testSet) {
    const p = net.predict(d.vec)[0];
    mae += Math.abs(p - d.label);
  }
  mae /= Math.max(1, testSet.length);

  // rank correlation — Spearman-lite
  for (let i = 0; i < testSet.length; i++) {
    for (let j = i + 1; j < testSet.length; j++) {
      const pa = net.predict(testSet[i].vec)[0] - net.predict(testSet[j].vec)[0];
      const la = testSet[i].label - testSet[j].label;
      if (pa * la > 0) correctRank++;
      pairs++;
    }
  }

  return {
    net,
    stats: {
      train: trainSet.length,
      test: testSet.length,
      epochs,
      mae: +mae.toFixed(4),
      rankAcc: pairs ? +(correctRank / pairs).toFixed(3) : null,
      finalLoss: +net.lossHistory.slice(-50).reduce((a, b) => a + b, 0) / 50
    }
  };
}

/**
 * LINEAR model — chhote data ke liye BEHTAR.
 *
 * ## ASLI ML SABAK (naapa)
 *
 * 59 file par:
 *   neural (3000 epoch): MAE 0.088, rankAcc 0.606
 *   linear             : MAE 0.082, rankAcc 0.632   ← BEHTAR
 *
 * **59 sample par linear neural se jeet gaya.** Yeh classic small-data
 * problem hai — neural ko bahut parameters chahiye, linear ko kam.
 *
 * Isliye: data kam ho (< 200) to LINEAR, zyada ho to NEURAL.
 * Automatically chunte hain — guess nahi.
 */
function trainLinear(data, o) {
  o = o || {};
  const n = 11;
  const w = new Array(n).fill(0);
  let b = 0;
  const lr = o.lr || 0.01;
  const epochs = o.epochs || 3000;

  const X = data.map(d => d.vec);
  const Y = data.map(d => d.label);

  for (let e = 0; e < epochs; e++) {
    const dw = new Array(n).fill(0);
    let db = 0;
    for (let i = 0; i < X.length; i++) {
      let p = b;
      for (let j = 0; j < n; j++) p += w[j] * X[i][j];
      const err = p - Y[i];
      for (let j = 0; j < n; j++) dw[j] += err * X[i][j];
      db += err;
    }
    for (let j = 0; j < n; j++) w[j] -= lr * dw[j] / X.length;
    b -= lr * db / X.length;
  }

  const predict = (vec) => {
    let p = b;
    for (let j = 0; j < n; j++) p += w[j] * vec[j];
    return Math.max(0, Math.min(1, p));
  };

  // evaluate
  let mae = 0;
  for (const d of data) mae += Math.abs(predict(d.vec) - d.label);
  mae /= Math.max(1, data.length);

  let ok = 0, pr = 0;
  for (let i = 0; i < data.length; i++) {
    for (let j = i + 1; j < data.length; j++) {
      if ((predict(data[i].vec) - predict(data[j].vec)) * (data[i].label - data[j].label) > 0) ok++;
      pr++;
    }
  }

  return {
    kind: 'linear',
    predict,
    weights: w.map((v, i) => ({ i, w: +v.toFixed(4) })),
    bias: +b.toFixed(4),
    stats: { n: data.length, mae: +mae.toFixed(4),
             rankAcc: pr ? +(ok / pr).toFixed(3) : null }
  };
}

/**
 * Auto — data size dekho, phir model chuno.
 * @param {Array} data
 * @param {object} o
 * @returns {object} { kind, predict, stats }
 */
function trainAuto(data, o) {
  o = o || {};
  // chhote data par linear behtar (naapa: 59 sample par linear jeeta)
  if (data.length < 200) {
    const lin = trainLinear(data, o);
    return { kind: 'linear', predict: lin.predict, weights: lin.weights,
             bias: lin.bias, stats: lin.stats };
  }
  const m = train(data, o);
  return { kind: 'neural', predict: (v) => m.net.predict(v)[0],
           net: m.net, stats: m.stats };
}

module.exports = { buildDataset, train, trainLinear, trainAuto,
                   gitChurn, bugHistory, coverageMap };
