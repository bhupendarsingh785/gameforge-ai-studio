/**
 * features.js — code se ML features nikaalo.
 *
 * ## Kyun
 *
 * Arjun: *"Poore system ka bhi ML hona chahiye taki system kamjor na rahe."*
 *
 * ML ko kaam chahiye jisme woh **behtar** ho rule se. Code ka **risk**
 * predict karna wahi hai: "is file me bug hone ki sambhavna kitni hai?"
 *
 * Rule se yeh nahi hota — kyunki risk kai cheezon ka **mix** hai:
 * size, complexity, test coverage, kitni baar badla, kitne branch.
 *
 * ## Features (11)
 *
 * | # | feature | kyun |
 * |---|---|---|
 * | 1 | LOC | badi file = zyada jagah bug |
 * | 2 | functions | zyada function = zyada interaction |
 * | 3 | branches | if/for/while/?: — har branch ek raasta |
 * | 4 | maxNesting | gehri nesting = samajhna mushkil |
 * | 5 | tryCatch | error handling kitni |
 * | 6 | asyncOps | async = race condition ka risk |
 * | 7 | globals | `var` at top level = leak |
 * | 8 | magicNumbers | bina naam ke number = jadoo |
 * | 9 | comments | comment ratio — kam = samajhna mushkil |
 * | 10 | hasTest | test hai ya nahi |
 * | 11 | dupScore | duplicate code ka hissa |
 *
 * ## Research
 *
 * - **Halstead 1977** — Software Science (operators/operands)
 * - **McCabe 1976** — Cyclomatic Complexity
 * - **Nagappan, Ball & Zeller 2006** — "Mining metrics to predict
 *   component failures" (ICSE) — metrics se bug prediction
 * - **Hassan 2009** — "Predicting faults using the complexity of code
 *   changes" (ICSE)
 */
'use strict';
const fs = require('fs');
const path = require('path');

/** Ek file ke features. */
function fileFeatures(src, rel, hasTest) {
  const lines = src.split('\n');
  const loc = lines.filter(l => l.trim() && !/^\s*(\/\/|\*|\/\*)/.test(l)).length;

  const fns = (src.match(/^\s*(?:function\s+\w+|\w+\s*[:=]\s*(?:async\s*)?function|\w+\s*=\s*\([^)]*\)\s*=>)/gm) || []).length;
  const branches = (src.match(/\b(if|else\s+if|for|while|case|catch|\?)\b/g) || []).length;
  const tryCatch = (src.match(/\btry\s*\{/g) || []).length;
  const asyncOps = (src.match(/\b(async|await|Promise|setTimeout|setInterval)\b/g) || []).length;
  const comments = (src.match(/^\s*(\/\/|\*)/gm) || []).length;
  const magic = (src.match(/[^.\w]\d{2,}(?![\w.])/g) || []).length;

  // max nesting — brace depth ka max
  let depth = 0, maxNesting = 0;
  for (const ch of src) {
    if (ch === '{') { depth++; if (depth > maxNesting) maxNesting = depth; }
    else if (ch === '}') depth = Math.max(0, depth - 1);
  }

  // top-level var (module scope leak)
  const globals = (src.match(/^(?:var|let)\s+\w+/gm) || []).length;

  // duplicate — same line 3+ baar
  const lineCount = new Map();
  for (const l of lines) {
    const t = l.trim();
    if (t.length < 20) continue;
    lineCount.set(t, (lineCount.get(t) || 0) + 1);
  }
  let dupLines = 0;
  for (const [, c] of lineCount) if (c > 2) dupLines += c;
  const dupScore = loc ? dupLines / loc : 0;

  return {
    loc, fns, branches, maxNesting, tryCatch, asyncOps,
    globals, magic,
    commentRatio: loc ? +(comments / loc).toFixed(2) : 0,
    hasTest: hasTest ? 1 : 0,
    dupScore: +dupScore.toFixed(2),
    // derived — McCabe-lite
    complexity: branches + fns
  };
}

/** Feature vector — ML ke liye number array. */
function toVector(f) {
  return [
    Math.min(f.loc / 500, 2),
    Math.min(f.fns / 30, 2),
    Math.min(f.branches / 100, 2),
    Math.min(f.maxNesting / 8, 2),
    Math.min(f.tryCatch / 10, 2),
    Math.min(f.asyncOps / 20, 2),
    Math.min(f.globals / 5, 2),
    Math.min(f.magic / 50, 2),
    f.commentRatio,
    f.hasTest,
    f.dupScore
  ];
}

/**
 * Repo ki saari files ke features.
 * @param {string} root
 * @returns {Array} { file, ...features }
 */
function scanRepo(root) {
  const out = [];
  const tests = [];
  const tdir = path.join(root, 'tests');
  if (fs.existsSync(tdir)) {
    for (const f of fs.readdirSync(tdir)) if (f.endsWith('.js')) tests.push(f);
  }
  const testText = tests.map(f => {
    try { return fs.readFileSync(path.join(tdir, f), 'utf8'); } catch (e) { return ''; }
  }).join('\n');

  function walk(dir) {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (['node_modules', '.git', '__pycache__'].includes(e.name)) continue;
      const fp = path.join(dir, e.name);
      if (e.isDirectory()) { walk(fp); continue; }
      if (!e.name.endsWith('.js')) continue;
      const rel = path.relative(root, fp);
      if (/ml\/(bench|train)\.js/.test(rel)) continue;   // CLI
      const src = fs.readFileSync(fp, 'utf8');
      const base = rel.replace(/^engine\//, '').replace(/\.js$/, '');
      const hasTest = testText.includes(base) || testText.includes(rel);
      const f = fileFeatures(src, rel, hasTest);
      out.push({ file: rel, ...f });
    }
  }
  for (const d of ['engine', 'asei', 'forge', 'tools']) walk(path.join(root, d));
  return out;
}

module.exports = { fileFeatures, toVector, scanRepo };
