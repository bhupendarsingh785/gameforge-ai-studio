#!/usr/bin/env node
/**
 * risk.js — ML se risky files batao. Audit ko prioritize karo.
 *
 *   node asei/risk.js [--json] [--top 10]
 *
 * SIDE EFFECT: mapping/risk.json likhta hai.
 */
'use strict';
const path = require('path');
const fs = require('fs');
const R = require(path.join(process.cwd(), 'engine', 'ml', 'risk.js'));

const JSONOUT = process.argv.includes('--json');
const ti = process.argv.indexOf('--top');
const TOP = ti > 0 ? +process.argv[ti + 1] : 10;

const data = R.buildDataset(process.cwd());
const model = R.trainAuto(data, {});

const ranked = data.map(d => ({
  file: d.file,
  predicted: +model.predict(d.vec).toFixed(3),
  actual: d.label,
  why: d.why
})).sort((a, b) => b.predicted - a.predicted);

const report = {
  when: new Date().toISOString(),
  model: model.kind,
  stats: model.stats,
  files: data.length,
  top: ranked.slice(0, TOP)
};

fs.mkdirSync(path.join(process.cwd(), 'mapping'), { recursive: true });
fs.writeFileSync(path.join(process.cwd(), 'mapping', 'risk.json'),
  JSON.stringify(report, null, 1));

if (JSONOUT) {
  console.log(JSON.stringify(report, null, 1));
} else {
  console.log('='.repeat(66));
  console.log(`RISK PREDICTION — ${model.kind} model, ${data.length} file`);
  console.log('='.repeat(66));
  console.log(`  MAE ${model.stats.mae} · rankAcc ${model.stats.rankAcc}`);
  console.log(`\n  -- sabse RISKY ${TOP} --`);
  for (const r of report.top) {
    console.log(`  ${r.predicted.toFixed(3)}  ${r.file.padEnd(32)}` +
                ` (churn ${r.why.churn}, bugs ${r.why.bugs}, cov ${r.why.coverage})`);
  }
  console.log('\n  mapping/risk.json');
}
