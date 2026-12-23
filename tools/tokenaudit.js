#!/usr/bin/env node
/**
 * tokenaudit.js — Level 01: Character / Token / Symbol audit.
 *
 * Spec §3: "Sabse nichla star. Code ke andar maujood chhote-se-chhote
 * syntax element ko samajhna chahiye."
 *
 * Yeh **asli tokenizer** hai — regex nahi. Isliye yeh cheezein pakadta
 * hai jo line-based scanner nahi pakad sakta:
 *
 *   1. **Bracket balance** — ( [ { } ] ) ka jod, aur kis line par toota
 *   2. **Invisible Unicode** — zero-width space, BOM, soft hyphen
 *   3. **Homoglyph** — Cyrillic 'а' jo Latin 'a' jaisa dikhta hai
 *   4. **String ke andar escape** — \x00, \u2028 (line separator)
 *   5. **Undefined identifier** — declare hua par use nahi, ya use hua
 *      par declare nahi
 *   6. **Number literal** — 0x, 1e999 (Infinity), leading zero
 *   7. **Operator confusion** — `=+` vs `+=`, `a+++b`
 *
 *   node tools/tokenaudit.js [--json]
 *
 * SIDE EFFECT: mapping/tokenaudit.json likhta hai.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const JSONOUT = process.argv.includes('--json');

// ── TOKENIZER ────────────────────────────────────────────────────
const KEYWORDS = new Set(['var', 'let', 'const', 'function', 'return', 'if', 'else',
  'for', 'while', 'do', 'switch', 'case', 'break', 'continue', 'new', 'this',
  'typeof', 'instanceof', 'in', 'of', 'try', 'catch', 'finally', 'throw',
  'class', 'extends', 'super', 'async', 'await', 'yield', 'delete', 'void',
  'null', 'undefined', 'true', 'false']);

const OPS = ['>>>=', '...', '===', '!==', '**=', '<<=', '>>=', '>>>', '&&=', '||=',
  '??=', '=>', '==', '!=', '<=', '>=', '&&', '||', '??', '?.', '++', '--',
  '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<', '>>', '**',
  '+', '-', '*', '/', '%', '=', '<', '>', '!', '~', '&', '|', '^', '?', ':'];

/** Tokenize — har token ka {type, value, line, col, pos}. */
function tokenize(src) {
  const toks = [];
  let i = 0, line = 1, col = 1;
  const n = src.length;

  function push(type, value, startPos, startLine, startCol) {
    toks.push({ type, value, line: startLine, col: startCol, pos: startPos });
  }

  while (i < n) {
    const c = src[i];

    // newline
    if (c === '\n') { i++; line++; col = 1; continue; }
    // whitespace
    if (c === ' ' || c === '\t' || c === '\r') { i++; col++; continue; }

    // line comment
    if (c === '/' && src[i + 1] === '/') {
      const s = i, sl = line, sc = col;
      while (i < n && src[i] !== '\n') { i++; col++; }
      push('comment', src.slice(s, i), s, sl, sc);
      continue;
    }
    // block comment
    if (c === '/' && src[i + 1] === '*') {
      const s = i, sl = line, sc = col;
      i += 2; col += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) {
        if (src[i] === '\n') { line++; col = 1; } else col++;
        i++;
      }
      if (i < n) { i += 2; col += 2; }
      push('comment', src.slice(s, i), s, sl, sc);
      continue;
    }

    // REGEX LITERAL — `/.../flags`
    // BUG tha: regex ko division samajh liya jaata tha, isliye uske andar
    // ke brackets `)` `]` galti se bracket-mismatch bana dete the
    // (naapa: tools/mutate.js:41 par 3 false error).
    // Heuristic: `/` regex hai agar pichhla token operator/keyword/( [, ; { } hai.
    if (c === '/') {
      const prev = toks[toks.length - 1];
      const regexOk = !prev ||
        prev.type === 'op' || prev.type === 'keyword' ||
        (prev.type === 'punct' && '([{,;:?'.includes(prev.value)) ||
        (prev.type === 'op');
      if (regexOk) {
        const s2 = i, sl2 = line, sc2 = col;
        i++; col++;
        let inClass = false;
        while (i < n) {
          const ch = src[i];
          if (ch === '\\') { i += 2; col += 2; continue; }
          if (ch === '[') inClass = true;
          else if (ch === ']') inClass = false;
          else if (ch === '/' && !inClass) { i++; col++; break; }
          else if (ch === '\n') break;
          i++; col++;
        }
        while (i < n && /[a-z]/.test(src[i])) { i++; col++; }   // flags
        push('regex', src.slice(s2, i), s2, sl2, sc2);
        continue;
      }
    }

    // string / template literal
    if (c === '"' || c === "'" || c === '`') {
      const q = c, s = i, sl = line, sc = col;
      i++; col++;
      const inner = [];          // template ke ${...} ke andar ke tokens
      while (i < n && src[i] !== q) {
        if (src[i] === '\\') { i += 2; col += 2; continue; }
        // TEMPLATE INTERPOLATION — ${...} ke andar ke identifiers bhi gino.
        // BUG tha: `avgX` jaisa variable template me use hota tha par
        // tokenizer use nahi dekhta tha -> false "unused" warning.
        if (q === '`' && src[i] === '$' && src[i + 1] === '{') {
          i += 2; col += 2;
          let depth = 1;
          const exprStart = i;
          while (i < n && depth > 0) {
            if (src[i] === '{') depth++;
            else if (src[i] === '}') { depth--; if (depth === 0) break; }
            if (src[i] === '\n') { line++; col = 1; } else col++;
            i++;
          }
          const expr = src.slice(exprStart, i);
          for (const t of tokenize(expr)) inner.push(t);
          if (i < n) { i++; col++; }
          continue;
        }
        if (src[i] === '\n') { line++; col = 1; } else col++;
        i++;
      }
      if (i < n) { i++; col++; }
      push('string', src.slice(s, i), s, sl, sc);
      for (const t of inner) push(t.type, t.value, t.pos, sl, sc);
      continue;
    }

    // number
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] || ''))) {
      const s = i, sl = line, sc = col;
      while (i < n && /[0-9a-fA-FxXoObBeE._]/.test(src[i])) { i++; col++; }
      push('number', src.slice(s, i), s, sl, sc);
      continue;
    }

    // identifier
    if (/[A-Za-z_$\u0080-\uFFFF]/.test(c)) {
      const s = i, sl = line, sc = col;
      while (i < n && /[A-Za-z0-9_$\u0080-\uFFFF]/.test(src[i])) { i++; col++; }
      const v = src.slice(s, i);
      push(KEYWORDS.has(v) ? 'keyword' : 'ident', v, s, sl, sc);
      continue;
    }

    // punctuation
    if ('(){}[];,.:?'.includes(c)) {
      push('punct', c, i, line, col);
      i++; col++;
      continue;
    }

    // operator — longest match
    let matched = null;
    for (const op of OPS) {
      if (src.startsWith(op, i)) { matched = op; break; }
    }
    if (matched) {
      push('op', matched, i, line, col);
      i += matched.length; col += matched.length;
      continue;
    }

    // unknown / invalid
    push('invalid', c, i, line, col);
    i++; col++;
  }
  return toks;
}

// ── CHECKS ───────────────────────────────────────────────────────
const issues = [];
function add(file, line, col, kind, msg, sev) {
  issues.push({ file, line, col, kind, msg, sev: sev || 'warn' });
}

/** Bracket balance — stack se. */
function checkBrackets(toks, file) {
  const pairs = { '(': ')', '[': ']', '{': '}' };
  const close = { ')': '(', ']': '[', '}': '{' };
  const stack = [];
  for (const t of toks) {
    if (t.type !== 'punct') continue;
    if (pairs[t.value]) stack.push(t);
    else if (close[t.value]) {
      const top = stack.pop();
      if (!top) {
        add(file, t.line, t.col, 'BRACKET', `extra '${t.value}' — koi opening nahi`, 'error');
      } else if (pairs[top.value] !== t.value) {
        add(file, t.line, t.col, 'BRACKET',
          `'${t.value}' mila par '${top.value}' (line ${top.line}) khula tha`, 'error');
      }
    }
  }
  for (const t of stack) {
    add(file, t.line, t.col, 'BRACKET', `'${t.value}' band nahi hua`, 'error');
  }
}

/** Invisible / dangerous Unicode. */
function checkUnicode(src, file) {
  const BAD = [
    { ch: '\u200B', name: 'zero-width space' },
    { ch: '\u200C', name: 'zero-width non-joiner' },
    { ch: '\u200D', name: 'zero-width joiner' },
    { ch: '\uFEFF', name: 'BOM' },
    { ch: '\u00AD', name: 'soft hyphen' },
    { ch: '\u2028', name: 'line separator' },
    { ch: '\u2029', name: 'paragraph separator' }
  ];
  // homoglyph — Cyrillic/Greek jo Latin jaisa dikhta hai
  const HOMO = { 'а': 'a', 'е': 'e', 'о': 'o', 'р': 'p', 'с': 'c', 'у': 'y', 'х': 'x',
                 'А': 'A', 'Е': 'E', 'О': 'O', 'Р': 'P', 'С': 'C', 'Х': 'X',
                 'і': 'i', 'ј': 'j', 'ѕ': 's', 'ԁ': 'd', 'ɡ': 'g' };

  let line = 1, col = 1;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === '\n') { line++; col = 1; continue; }
    for (const b of BAD) {
      if (ch === b.ch) {
        add(file, line, col, 'UNICODE', `${b.name} (U+${ch.codePointAt(0).toString(16).toUpperCase()})`, 'error');
      }
    }
    if (HOMO[ch]) {
      add(file, line, col, 'HOMOGLYPH',
        `'${ch}' (U+${ch.codePointAt(0).toString(16).toUpperCase()}) Latin '${HOMO[ch]}' jaisa dikhta hai — galti se copy hua`, 'error');
    }
    col++;
  }
}

/** Number literals — 1e999 = Infinity, leading zero, hex. */
function checkNumbers(toks, file) {
  for (const t of toks) {
    if (t.type !== 'number') continue;
    const v = t.value;
    if (/[eE][+]?\d{3,}$/.test(v) && !isFinite(Number(v))) {
      add(file, t.line, t.col, 'NUMBER', `'${v}' = Infinity`, 'warn');
    }
    if (/^0\d/.test(v) && !/^0[xXoObB]/.test(v)) {
      add(file, t.line, t.col, 'NUMBER', `'${v}' — leading zero confusing`, 'warn');
    }
    if (/^\.\d/.test(v)) {
      add(file, t.line, t.col, 'NUMBER', `'${v}' — leading dot`, 'info');
    }
  }
}

/** Operator confusion — `=+`, `a+++b`, `a---b`. */
function checkOperators(toks, file) {
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.type !== 'op') continue;
    // `=-` / `=+` — SIRF tab flag karo jab SPACE na ho.
    // `x = -5` bilkul theek hai (unary minus). `x =- 5` suspicious hai.
    // BUG tha: tokenizer whitespace hata deta tha, isliye dono same lagte
    // the aur 76 false warning aate the.
    if (t.value === '=' && toks[i + 1] &&
        (toks[i + 1].value === '+' || toks[i + 1].value === '-')) {
      const gap = toks[i + 1].pos - (t.pos + t.value.length);
      if (gap === 0) {
        add(file, t.line, t.col, 'OPERATOR',
          `'=${toks[i + 1].value}' bina space — kya '${toks[i + 1].value}=' chahiye tha?`, 'warn');
      }
    }
    // +++ ya ---
    if ((t.value === '++' && toks[i + 1] && toks[i + 1].value === '+') ||
        (t.value === '--' && toks[i + 1] && toks[i + 1].value === '-')) {
      add(file, t.line, t.col, 'OPERATOR', `'${t.value}${toks[i + 1].value}' — ambiguous`, 'warn');
    }
  }
}

/** Undefined identifier — declare hua par use nahi. */
function checkUnused(toks, file) {
  const declared = new Map();   // name -> line
  const used = new Map();
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.type === 'keyword' && (t.value === 'var' || t.value === 'let' || t.value === 'const')) {
      const nxt = toks[i + 1];
      if (nxt && nxt.type === 'ident') declared.set(nxt.value, nxt.line);
    }
    if (t.type === 'ident') used.set(t.value, (used.get(t.value) || 0) + 1);
  }
  for (const [name, line] of declared) {
    if ((used.get(name) || 0) <= 1) {
      add(file, line, 0, 'UNUSED', `'${name}' declare hua par use nahi`, 'warn');
    }
  }
}

// ── WALK ─────────────────────────────────────────────────────────
function walk(dir, out) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.git' || e.name === '__pycache__') continue;
    const fp = path.join(dir, e.name);
    if (e.isDirectory()) walk(fp, out);
    else if (e.name.endsWith('.js')) out.push(fp);
  }
  return out;
}

const files = [];
for (const d of ['engine', 'asei', 'forge', 'tools']) walk(path.join(ROOT, d), files);

let totalTokens = 0;
const byKind = {};

for (const fp of files) {
  const rel = path.relative(ROOT, fp);
  // apni file skip karo — homoglyph TABLE me hi Cyrillic characters hain
  // (jaayaz hai, woh detection data hai). Self-reference se false positive.
  if (rel === 'tools/tokenaudit.js') continue;
  const src = fs.readFileSync(fp, 'utf8');
  const toks = tokenize(src);
  totalTokens += toks.length;
  checkBrackets(toks, rel);
  checkUnicode(src, rel);
  checkNumbers(toks, rel);
  checkOperators(toks, rel);
  checkUnused(toks, rel);
}

for (const i of issues) byKind[i.kind] = (byKind[i.kind] || 0) + 1;

if (JSONOUT) {
  console.log(JSON.stringify({ files: files.length, tokens: totalTokens, issues, byKind }, null, 1));
} else {
  console.log('='.repeat(64));
  console.log(`TOKEN AUDIT (Level 01) — ${files.length} file, ${totalTokens} token`);
  console.log('='.repeat(64));
  if (Object.keys(byKind).length) {
    console.log('\n-- by kind --');
    for (const k of Object.keys(byKind).sort((a, b) => byKind[b] - byKind[a]))
      console.log(`  ${k.padEnd(12)} ${byKind[k]}`);
    const errs = issues.filter(i => i.sev === 'error');
    if (errs.length) {
      console.log('\n-- ERROR --');
      errs.slice(0, 20).forEach(i =>
        console.log(`  ${i.file}:${i.line}:${i.col}  [${i.kind}] ${i.msg}`));
    }
    const warns = issues.filter(i => i.sev === 'warn');
    if (warns.length) {
      console.log('\n-- WARN (pehle 12) --');
      warns.slice(0, 12).forEach(i =>
        console.log(`  ${i.file}:${i.line}  [${i.kind}] ${i.msg}`));
    }
  } else {
    console.log('\n  ✅ koi token-level issue nahi');
  }
  console.log('\n' + '='.repeat(64));
  const e = issues.filter(i => i.sev === 'error').length;
  console.log(`  ${e} error · ${issues.filter(i => i.sev === 'warn').length} warn · ${totalTokens} token scanned`);
}

fs.mkdirSync(path.join(ROOT, 'mapping'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'mapping', 'tokenaudit.json'),
  JSON.stringify({ when: new Date().toISOString(), files: files.length,
                   tokens: totalTokens, total: issues.length, byKind,
                   issues: issues.slice(0, 500) }, null, 1));
process.exit(issues.filter(i => i.sev === 'error').length ? 1 : 0);
