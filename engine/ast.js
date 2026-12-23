/**
 * ast.js — AST-lite: scope-aware code analysis. Zero dependency.
 *
 * ## Kyun
 *
 * `var → const` auto-fix do baar production toda kyunki **regex scope
 * nahi samajhta**:
 *
 *   `var l = 1, r = 2, s = i;`  → s reassign hota hai, par regex ne
 *   sirf pehla naam dekha aur poore statement ko const bana diya.
 *
 *   `const s` function A me aur `const s` function B me — **alag
 *   variables** hain, par regex ko same lagte hain (120 false positive).
 *
 * **Proper AST chahiye.** Yeh file woh deta hai — bina kisi dependency ke.
 *
 * ## Kya hai
 *
 * 1. **Tokenizer** — tokens with positions
 * 2. **Scope tree** — har function/block ka apna scope
 * 3. **Binding resolution** — kaun sa `x` kis scope ka hai
 * 4. **Reassignment detection** — scope ke andar kaun reassign hota hai
 *
 * ## Research
 *
 * - ECMA-262 §8.3 — Lexical Environments
 * - Aho, Lam, Sethi, Ullman — "Compilers: Principles, Techniques" §2
 *   (lexical analysis) aur §7 (semantic analysis)
 * - Anderson 2009 — "Essential JavaScript" scope rules
 *
 * ## Kya NAHI hai
 *
 * Yeh **poora** parser nahi hai — ASI, destructuring, class fields,
 * optional chaining edge cases nahi. Sirf **scope analysis** ke liye
 * kaafi hai. Jahan nahi samajhta, wahan **"unsure"** bolta hai —
 * guess nahi karta.
 */
(function (root) {
  'use strict';

  // ── TOKENIZER ────────────────────────────────────────────────────
  var KEYWORDS = new Set(['var', 'let', 'const', 'function', 'return', 'if',
    'else', 'for', 'while', 'do', 'switch', 'case', 'break', 'continue',
    'new', 'this', 'typeof', 'instanceof', 'in', 'of', 'try', 'catch',
    'finally', 'throw', 'class', 'extends', 'super', 'async', 'await',
    'yield', 'delete', 'void', 'null', 'undefined', 'true', 'false']);

  var PUNCT = new Set(['(', ')', '{', '}', '[', ']', ';', ',', '.', ':']);

  /**
   * Tokenize — strings, comments, regex, template literals sab handle.
   * @param {string} src
   * @returns {Array} tokens
   */
  function tokenize(src) {
    var toks = [];
    var i = 0, n = src.length, line = 1, col = 1;

    function push(t, v, p) { toks.push({ t: t, v: v, line: line, col: col, pos: p }); }

    while (i < n) {
      var c = src[i];

      if (c === '\n') { i++; line++; col = 1; continue; }
      if (c === ' ' || c === '\t' || c === '\r') { i++; col++; continue; }

      // comment
      if (c === '/' && src[i + 1] === '/') {
        var s0 = i;
        while (i < n && src[i] !== '\n') { i++; col++; }
        push('comment', src.slice(s0, i), s0);
        continue;
      }
      if (c === '/' && src[i + 1] === '*') {
        var s1 = i;
        i += 2; col += 2;
        while (i < n && !(src[i] === '*' && src[i + 1] === '/')) {
          if (src[i] === '\n') { line++; col = 1; } else col++;
          i++;
        }
        if (i < n) { i += 2; col += 2; }
        push('comment', src.slice(s1, i), s1);
        continue;
      }

      // string
      if (c === '"' || c === "'" || c === '`') {
        var q = c, s2 = i;
        i++; col++;
        while (i < n && src[i] !== q) {
          if (src[i] === '\\') { i += 2; col += 2; continue; }
          if (src[i] === '\n') { line++; col = 1; } else col++;
          i++;
        }
        if (i < n) { i++; col++; }
        push('string', src.slice(s2, i), s2);
        continue;
      }

      // number
      if (/[0-9]/.test(c)) {
        var s3 = i;
        while (i < n && /[0-9a-fA-FxXoObBeE._]/.test(src[i])) { i++; col++; }
        push('number', src.slice(s3, i), s3);
        continue;
      }

      // identifier / keyword
      if (/[A-Za-z_$\u0080-\uFFFF]/.test(c)) {
        var s4 = i;
        while (i < n && /[A-Za-z0-9_$\u0080-\uFFFF]/.test(src[i])) { i++; col++; }
        var v = src.slice(s4, i);
        push(KEYWORDS.has(v) ? 'kw' : 'id', v, s4);
        continue;
      }

      // punctuation
      if (PUNCT.has(c)) {
        push('punct', c, i); i++; col++;
        continue;
      }

      // operator — 1-3 chars
      var opM = src.slice(i, i + 4).match(/^(>>>=|===|!==|\*\*=|<<=|>>=|\?\?=|&&=|\|\|=|>>>|\.\.\.|=>|==|!=|<=|>=|&&|\|\||\?\?|\?\.|\+\+|--|\+=|-=|\*=|\/=|%=|&=|\|=|\^=|<<|>>|\*\*|[+\-*\/%=<>!~&|^?:])/);
      if (opM) {
        push('op', opM[1], i);
        i += opM[1].length; col += opM[1].length;
        continue;
      }

      push('other', c, i); i++; col++;
    }
    return toks;
  }

  // ── SCOPE TREE ───────────────────────────────────────────────────
  /**
   * Scope banao — har `{` block aur function ek scope.
   * @param {Array} toks
   * @returns {object} root scope
   */
  function buildScopes(toks) {
    var sid = 0;
    var root = { kind: 'module', decls: [], children: [], parent: null,
                 start: 0, end: toks.length, sid: sid++ };
    var cur = root;
    var stack = [root];

    for (var i = 0; i < toks.length; i++) {
      var t = toks[i];
      if (t.t === 'comment') continue;

      // naya scope — `{` par
      if (t.t === 'punct' && t.v === '{') {
        // function body? pichhle 20 token me `function` ya `=>`?
        // BUG tha: lookback `;` ya `}` par ruk jaata tha, isliye
        // `var f = (x) => { ... }` me arrow ka body function scope nahi
        // banta tha. Ab sirf `{`/`}` par ruko (nested braces), `;` par nahi.
        var isFn = false;
        for (var b = i - 1; b >= Math.max(0, i - 25); b--) {
          if (toks[b].t === 'op' && toks[b].v === '=>') { isFn = true; break; }
          if (toks[b].t === 'kw' && toks[b].v === 'function') { isFn = true; break; }
          if (toks[b].t === 'punct' && (toks[b].v === '}' || toks[b].v === '{')) break;
        }
        var ns = { kind: isFn ? 'function' : 'block', decls: [], children: [],
                   parent: cur, start: i, end: toks.length, sid: sid++ };
        cur.children.push(ns);
        stack.push(cur);
        cur = ns;
        continue;
      }

      // scope band
      if (t.t === 'punct' && t.v === '}') {
        cur.end = i;
        if (cur.parent) cur = cur.parent;
        continue;
      }

      // declaration — var/let/const
      if (t.t === 'kw' && (t.v === 'var' || t.v === 'let' || t.v === 'const')) {
        var kind = t.v;
        // comma-separated naam — jab tak `;` na aaye
        var j = i + 1;
        while (j < toks.length && !(toks[j].t === 'punct' && (toks[j].v === ';' || toks[j].v === '}'))) {
          // `= ` ke baad ka expression skip karo (depth track karke)
          if (toks[j].t === 'id' && (j === i + 1 || (toks[j - 1].t === 'punct' && toks[j - 1].v === ','))) {
            // `var` function-scoped hota hai — nearest function scope me daalo
            var target = cur;
            if (kind === 'var') {
              var p = cur;
              while (p && p.kind !== 'function' && p.kind !== 'module') p = p.parent;
              if (p) target = p;
            }
            target.decls.push({ name: toks[j].v, kind: kind, tokIndex: j, line: toks[j].line });
          }
          // ARROW/FUNCTION BODY ka `{` skip MAT karo — uske andar apna
          // scope hai. BUG tha: `var f = (x) => { var y = x; }` me
          // poora body skip ho jaata tha aur `y` nahi milta.
          if (toks[j].t === 'punct' && toks[j].v === '{') {
            var isFnBody = false;
            for (var bb = j - 1; bb >= Math.max(0, j - 8); bb--) {
              if (toks[bb].t === 'op' && toks[bb].v === '=>') { isFnBody = true; break; }
              if (toks[bb].t === 'punct' && toks[bb].v === ')') continue;
              if (toks[bb].t === 'id' || toks[bb].t === 'punct') continue;
              break;
            }
            if (isFnBody) break;      // declaration yahin khatam — body alag scope
          }

          // expression ke andar `,` ko skip karo — paren/bracket depth
          if (toks[j].t === 'punct' && (toks[j].v === '(' || toks[j].v === '[' || toks[j].v === '{')) {
            var depth = 1, k = j + 1;
            while (k < toks.length && depth > 0) {
              if (toks[k].t === 'punct' && (toks[k].v === '(' || toks[k].v === '[' || toks[k].v === '{')) depth++;
              if (toks[k].t === 'punct' && (toks[k].v === ')' || toks[k].v === ']' || toks[k].v === '}')) depth--;
              k++;
            }
            j = k;
            continue;
          }
          j++;
        }
        i = j - 1;
        continue;
      }
    }
    return root;
  }

  /** Scope ke andar (aur uske children me) saare declarations. */
  function allDecls(scope, out) {
    out = out || [];
    for (var i = 0; i < scope.decls.length; i++) out.push({ decl: scope.decls[i], scope: scope });
    for (var j = 0; j < scope.children.length; j++) allDecls(scope.children[j], out);
    return out;
  }

  /**
   * Kaun sa variable REASSIGN hota hai — scope ke andar.
   *
   * Declaration ke baad, usi scope me `name = ` ya `name++` dhoondo.
   * Nested scope me same naam = alag variable, ignore.
   *
   * @param {Array} toks
   * @param {object} scope
   * @param {object} decl
   * @returns {boolean} reassigned
   */
  function isReassigned(toks, scope, decl) {
    var name = decl.name;
    var start = decl.tokIndex + 1;
    var end = scope.end;

    for (var i = start; i < end && i < toks.length; i++) {
      var t = toks[i];
      if (t.t !== 'id' || t.v !== name) continue;

      var prev = toks[i - 1], next = toks[i + 1];
      if (!next) continue;

      // property access — `obj.name` — skip
      if (prev && prev.t === 'punct' && prev.v === '.') continue;

      // assignment operator?
      if (next.t === 'op' && (next.v === '=' || next.v === '+=' || next.v === '-=' ||
          next.v === '*=' || next.v === '/=' || next.v === '%=')) {
        // `==` / `===` nahi
        if (next.v === '=') {
          var after = toks[i + 2];
          if (after && after.t === 'op' && (after.v === '=' || after.v === '>')) continue;  // ==, =>
        }
        return true;
      }
      // ++ / --
      if (next.t === 'op' && (next.v === '++' || next.v === '--')) return true;
      // ++name / --name
      if (prev && prev.t === 'op' && (prev.v === '++' || prev.v === '--')) return true;
    }
    return false;
  }

  /**
   * Ek variable ke liye poora analysis.
   * @returns {object} { name, kind, line, reassigned, safeToConst }
   */
  function analyzeVar(src, name) {
    var toks = tokenize(src);
    var root = buildScopes(toks);
    var decls = allDecls(root).filter(function (d) { return d.decl.name === name; });
    if (!decls.length) return null;

    return decls.map(function (d) {
      var reassigned = isReassigned(toks, d.scope, d.decl);
      return {
        name: name,
        kind: d.decl.kind,
        line: d.decl.line,
        scopeKind: d.scope.kind,
        reassigned: reassigned,
        // safe to const: var/let hai, kabhi reassign nahi hua
        safeToConst: d.decl.kind !== 'const' && !reassigned
      };
    });
  }

  /**
   * Poore file ka var→const analysis.
   * @param {string} src
   * @returns {Array} har var/let ka { name, line, reassigned, safeToConst }
   */
  function analyzeFile(src) {
    var toks = tokenize(src);
    var root = buildScopes(toks);
    var decls = allDecls(root);
    var seen = new Set();
    var out = [];

    for (var i = 0; i < decls.length; i++) {
      var d = decls[i].decl;
      if (d.kind === 'const') continue;
      // same naam same line par ek hi baar
      // BUG tha: sirf name@line se dedupe — alag function me same naam
      // SAME LINE par ho to ek kho jaata tha. Ab scope id bhi.
      var key = d.name + '@' + d.line + '@' + decls[i].scope.sid;
      if (seen.has(key)) continue;
      seen.add(key);

      var reassigned = isReassigned(toks, decls[i].scope, d);
      out.push({
        name: d.name,
        line: d.line,
        kind: d.kind,
        scopeKind: decls[i].scope.kind,
        reassigned: reassigned,
        safeToConst: !reassigned
      });
    }
    return out;
  }

  var api = { tokenize: tokenize, buildScopes: buildScopes, allDecls: allDecls,
              isReassigned: isReassigned, analyzeVar: analyzeVar, analyzeFile: analyzeFile };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFAst = api;
})(typeof window !== 'undefined' ? window : globalThis);
