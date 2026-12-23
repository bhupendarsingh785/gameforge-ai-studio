/**
 * decision.js — Decision Intelligence Engine (spec §5).
 *
 * Spec: "System ko apne decisions ke Confidence Score aur asli natije ke
 * beech ka antar bhi naapna hoga." Yeh calibration hai.
 *
 * 8 metrics: Accuracy, Reliability, Reasoning, Research Quality,
 * Risk Awareness, Efficiency, Consistency, Recovery.
 *
 * SIDE EFFECT: mapping/asei-decisions.json likhta hai.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const P = path.join(ROOT, 'mapping', 'asei-decisions.json');

function load() {
  try { return JSON.parse(fs.readFileSync(P, 'utf8')); } catch (e) { return { items: [] }; }
}
function save(d) {
  fs.mkdirSync(path.dirname(P), { recursive: true });
  fs.writeFileSync(P, JSON.stringify(d, null, 1));
}

/** Naya decision — predicted + confidence ke saath. */
function record(action, why, predicted, confidence, meta) {
  const d = load();
  const item = {
    id: d.items.length + 1,
    when: new Date().toISOString(),
    action, why, predicted,
    confidence: Math.max(0, Math.min(1, confidence)),
    meta: meta || {},
    outcome: undefined
  };
  d.items.push(item);
  if (d.items.length > 500) d.items.shift();
  save(d);
  return item;
}

/** Outcome — verify ke baad. */
function outcome(id, actual, correct, evidence) {
  const d = load();
  const it = d.items.find(x => x.id === id);
  if (!it) return null;
  it.outcome = actual;
  it.correct = !!correct;
  it.evidence = evidence || null;
  it.verifiedAt = new Date().toISOString();
  save(d);
  return it;
}

/**
 * CALIBRATION — confidence vs asli accuracy.
 * gap > 0 matlab overconfident.
 */
function calibrate() {
  const d = load();
  const scored = d.items.filter(x => x.correct !== undefined);
  if (!scored.length) {
    return { total: d.items.length, scored: 0, accuracy: null,
             confidence: null, gap: null, verdict: 'abhi naapa nahi' };
  }
  const acc = scored.filter(x => x.correct).length / scored.length;
  const conf = scored.reduce((a, x) => a + x.confidence, 0) / scored.length;
  const gap = conf - acc;
  let verdict;
  if (Math.abs(gap) < 0.10) verdict = 'calibrated';
  else if (gap > 0) verdict = 'overconfident (' + Math.round(gap * 100) + '% zyada)';
  else verdict = 'underconfident (' + Math.round(-gap * 100) + '% kam)';

  const bins = {};
  for (const x of scored) {
    const b = Math.floor(x.confidence * 5) * 20;
    if (!bins[b]) bins[b] = { n: 0, correct: 0 };
    bins[b].n++;
    if (x.correct) bins[b].correct++;
  }
  return {
    total: d.items.length, scored: scored.length,
    accuracy: Math.round(acc * 100),
    confidence: Math.round(conf * 100),
    gap: Math.round(gap * 100),
    verdict,
    bins: Object.keys(bins).sort((a, b) => a - b).map(k => ({
      conf: k + '-' + (+k + 20) + '%',
      n: bins[k].n,
      acc: Math.round(bins[k].correct / bins[k].n * 100)
    }))
  };
}

/** 8 metrics. */
function metrics() {
  const d = load();
  const all = d.items;
  const scored = all.filter(x => x.correct !== undefined);
  if (!scored.length) return { note: 'koi scored decision nahi', total: all.length };

  const accuracy = scored.filter(x => x.correct).length / scored.length;

  const byAction = {};
  for (const x of scored) {
    const k = x.action.split(':')[0];
    if (!byAction[k]) byAction[k] = { n: 0, ok: 0 };
    byAction[k].n++;
    if (x.correct) byAction[k].ok++;
  }
  const rels = Object.values(byAction).map(v => v.ok / v.n);
  const reliability = rels.length ? rels.reduce((a, b) => a + b, 0) / rels.length : 0;

  const reasoning = all.length ? all.filter(x => x.why && x.why.length > 10).length / all.length : 0;
  const researchQuality = all.length ? all.filter(x => x.meta && x.meta.research > 0).length / all.length : 0;
  const riskAwareness = all.length ? all.filter(x => x.meta && x.meta.risk !== undefined).length / all.length : 0;

  const times = all.filter(x => x.meta && x.meta.ms).map(x => x.meta.ms);
  const efficiency = times.length ? 1 / (1 + times.reduce((a, b) => a + b, 0) / times.length / 10000) : 0;

  let consistent = 0, pairs = 0;
  for (const k in byAction) {
    const v = byAction[k];
    if (v.n >= 2) { pairs++; if (v.ok === v.n || v.ok === 0) consistent++; }
  }
  const consistency = pairs ? consistent / pairs : 1;

  let recoveries = 0, fails = 0;
  for (let i = 1; i < scored.length; i++) {
    if (!scored[i - 1].correct) { fails++; if (scored[i].correct) recoveries++; }
  }
  const recovery = fails ? recoveries / fails : 1;

  return {
    total: all.length, scored: scored.length,
    accuracy: Math.round(accuracy * 100),
    reliability: Math.round(reliability * 100),
    reasoning: Math.round(reasoning * 100),
    researchQuality: Math.round(researchQuality * 100),
    riskAwareness: Math.round(riskAwareness * 100),
    efficiency: Math.round(efficiency * 100),
    consistency: Math.round(consistency * 100),
    recovery: Math.round(recovery * 100)
  };
}

module.exports = { record, outcome, calibrate, metrics, load, save, P };
