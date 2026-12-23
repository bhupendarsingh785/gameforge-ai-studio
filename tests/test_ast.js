/** test_ast.js — scope-aware analyzer. */
const A = require('../engine/ast.js');
let pass = 0, fail = 0;
function ok(n, c, d) { c ? (pass++, console.log('  ✅', n, d || '')) : (fail++, console.log('  ❌', n, d || '')); }

console.log('=== TOKENIZER ===');
{
  const t = A.tokenize('var x = 1;');
  ok('tokens bane', t.length > 0, t.length + '');
  ok('var keyword', t[0].t === 'kw' && t[0].v === 'var');
  ok('x identifier', t[1].t === 'id' && t[1].v === 'x');
  ok('string handle', A.tokenize('"a{b}"').length === 1);
  ok('comment handle', A.tokenize('// hi\nvar x').some(x => x.t === 'comment'));
  ok('template handle', A.tokenize('`a${x}b`').length === 1);
}

console.log('\n=== SCOPE TREE ===');
{
  const src = 'function f(){ var a = 1; if (a) { var b = 2; } }';
  const toks = A.tokenize(src);
  const root = A.buildScopes(toks);
  ok('root scope', root.kind === 'module');
  ok('function scope bana', root.children.length === 1);
  ok('block scope bana', root.children[0].children.length >= 1);
}

console.log('\n=== REASSIGN DETECTION ===');
{
  // wahi case jo production toda tha
  const src = 'function f(){ var l = 1, r = 2, s = 3; s = l; }';
  const r = A.analyzeFile(src);
  const l = r.find(x => x.name === 'l');
  const s = r.find(x => x.name === 's');
  ok('l safe', l && l.safeToConst === true);
  ok('s NOT safe (reassign)', s && s.safeToConst === false);
}

console.log('\n=== SCOPE ISOLATION ===');
{
  // alag function me same naam — alag variables
  const src = 'function a(){ var x = 1; x = 2; } function b(){ var x = 3; }';
  const r = A.analyzeFile(src);
  const xs = r.filter(v => v.name === 'x');
  ok('do x mile', xs.length === 2, xs.length + '');
  ok('ek reassigned', xs.filter(v => v.reassigned).length === 1);
  ok('ek safe', xs.filter(v => v.safeToConst).length === 1);
}

console.log('\n=== ++ / -- ===');
{
  const r1 = A.analyzeFile('function f(){ var i = 0; i++; }');
  ok('i++ detected', r1[0].safeToConst === false);
  const r2 = A.analyzeFile('function f(){ var i = 0; ++i; }');
  ok('++i detected', r2[0].safeToConst === false);
  const r3 = A.analyzeFile('function f(){ var i = 0; return i; }');
  ok('plain use safe', r3[0].safeToConst === true);
}

console.log('\n=== += / -= ===');
{
  const r = A.analyzeFile('function f(){ var n = 0; n += 1; }');
  ok('+= detected', r[0].safeToConst === false);
}

console.log('\n=== property access NOT reassign ===');
{
  const r = A.analyzeFile('function f(){ var o = {}; o.x = 1; return o; }');
  ok('o.x reassign nahi hai', r[0].safeToConst === true);
}

console.log('\n=== == / === not reassign ===');
{
  const r = A.analyzeFile('function f(){ var a = 1; if (a == 1) return true; return false; }');
  ok('== reassign nahi', r[0].safeToConst === true);
  const r2 = A.analyzeFile('function f(){ var a = 1; if (a === 1) return true; return false; }');
  ok('=== reassign nahi', r2[0].safeToConst === true);
}

console.log('\n=== ARROW FUNCTION ===');
{
  const r = A.analyzeFile('var f = (x) => { var y = x; return y; };');
  ok('arrow ke andar var mile', r.some(v => v.name === 'y'));
}

console.log('\n=== ASLI FILE — jps.js ===');
{
  const fs = require('fs');
  const src = fs.readFileSync(__dirname + '/../engine/ai/jps.js', 'utf8');
  const r = A.analyzeFile(src);
  ok('vars mile', r.length > 20, r.length + '');
  const s = r.find(v => v.name === 's' && v.line >= 70 && v.line <= 85);
  ok('jps ka s NOT safe', s && s.safeToConst === false, s ? 'line ' + s.line : 'nahi mila');
}

console.log('\n' + '='.repeat(48));
console.log(`${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
