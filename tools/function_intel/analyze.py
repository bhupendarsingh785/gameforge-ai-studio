#!/usr/bin/env python3
"""Conservative cross-language function/capability inventory and duplicate advisor.

Uses Python's real AST for Python and a lexical, balanced-delimiter scanner for
JavaScript. It never rewrites or merges source. Semantic candidates are advisory.
"""
from __future__ import annotations
import argparse, ast, hashlib, json, re, sys, tokenize
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SKIP = {'.git','node_modules','__pycache__','.venv','venv','dist','build','coverage'}
EXTS = {'.js', '.mjs', '.cjs', '.py'}
STOP = set('function return const let var async await class public private static this self true false null none undefined new if else for while try catch throw import from export default get set length value name type data result error'.split())

def digest(s): return hashlib.sha256(s.encode('utf-8','replace')).hexdigest()
def words(s): return set(x.lower() for x in re.findall(r'[A-Za-z][A-Za-z0-9_]{2,}', s) if x.lower() not in STOP)
def sim(a,b): return len(a&b)/len(a|b) if a and b else 0.0

def py_functions(path, rel, src):
    out=[]
    try: tree=ast.parse(src, filename=rel)
    except (SyntaxError, ValueError) as e:
        return out, {'file':rel,'kind':'python-syntax','line':getattr(e,'lineno',None),'message':str(e)}
    class V(ast.NodeVisitor):
        def __init__(self): self.stack=[]
        def visit_ClassDef(self,n):
            self.stack.append(n.name); self.generic_visit(n); self.stack.pop()
        def visit_FunctionDef(self,n): self.add(n)
        def visit_AsyncFunctionDef(self,n): self.add(n)
        def visit_Lambda(self,n):
            body=ast.get_source_segment(src,n) or ast.dump(n,include_attributes=False)
            args=[a.arg for a in list(n.args.posonlyargs)+list(n.args.args)+list(n.args.kwonlyargs)]
            out.append({'file':rel,'name':f'<lambda@{n.lineno}>','qualified_name':f'<lambda@{n.lineno}>','line':n.lineno,'end_line':getattr(n,'end_lineno',n.lineno),'language':'python','parameters':args,'doc':'','body_hash':digest(ast.dump(ast.Module(body=n.body, type_ignores=[]),include_attributes=False)),'tokens':sorted(words(body)),'body_length':len(body)})
            self.generic_visit(n)
        def add(self,n):
            body=ast.get_source_segment(src,n) or ast.dump(n,include_attributes=False)
            args=[a.arg for a in list(n.args.posonlyargs)+list(n.args.args)+list(n.args.kwonlyargs)]
            doc=ast.get_docstring(n) or ''
            out.append({'file':rel,'name':n.name,'qualified_name':'.'.join(self.stack+[n.name]),'line':n.lineno,'end_line':getattr(n,'end_lineno',n.lineno),'language':'python','parameters':args,'doc':doc[:1000],'body_hash':digest(ast.dump(ast.Module(body=n.body, type_ignores=[]),include_attributes=False)),'tokens':sorted(words(n.name+' '+doc+' '+body)),'body_length':len(body)})
            self.stack.append(n.name); self.generic_visit(n); self.stack.pop()
    V().visit(tree)
    return out,None

# JS lexical masking: comments and string/template contents are replaced by spaces,
# preserving offsets/newlines so braces inside them cannot terminate a function.
def mask_js(s):
    a=list(s); i=0; n=len(s)
    while i<n:
        if s.startswith('//',i):
            j=s.find('\n',i); j=n if j<0 else j
            for k in range(i,j): a[k]=' '
            i=j; continue
        if s.startswith('/*',i):
            j=s.find('*/',i+2); j=n-2 if j<0 else j
            for k in range(i,min(n,j+2)):
                if a[k]!='\n': a[k]=' '
            i=min(n,j+2); continue
        if s[i] in "'\"`":
            q=s[i]; j=i+1
            while j<n:
                if s[j]=='\\': j+=2; continue
                if s[j]==q: j+=1; break
                j+=1
            for k in range(i,min(j,n)):
                if a[k]!='\n': a[k]=' '
            i=j; continue
        i+=1
    return ''.join(a)

def js_functions(rel,src):
    m=mask_js(src); out=[]; seen=set()
    # Function declarations, assigned function/arrow expressions, and class/object methods.
    pats=[
      (r'\b(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(([^)]*)\)\s*\{','decl'),
      (r'\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?function\s*\*?\s*\(([^)]*)\)\s*\{','assigned-function'),
      (r'\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?\(([^)]*)\)\s*=>\s*\{','arrow'),
      (r'\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?([A-Za-z_$][\w$]*)\s*=>\s*\{','arrow'),
      (r'(?m)(?:^|[,;{}]\s*)(?:async\s+)?([A-Za-z_$][\w$]*)\s*\(([^()]*)\)\s*\{','method')]
    for pat,kind in pats:
      for z in re.finditer(pat,m):
        start=z.start(); brace=m.find('{',z.start(),z.end())
        if brace<0: continue
        depth=0; end=None
        for i in range(brace,len(m)):
          if m[i]=='{': depth+=1
          elif m[i]=='}':
            depth-=1
            if depth==0: end=i+1; break
        if end is None: continue
        name=z.group(1)
        if name in STOP: continue
        key=(name,brace)
        if key in seen: continue
        seen.add(key)
        body=src[brace:end]
        # identifiers in body + name; do not treat this as behavioral proof.
        params=re.sub(r'\s+',' ',z.group(2) or '').strip()
        line=src.count('\n',0,start)+1
        out.append({'file':rel,'name':name,'qualified_name':name,'line':line,'end_line':src.count('\n',0,end)+1,'language':'javascript','parameters':[x.strip().split('=')[0].strip() for x in params.split(',') if x.strip()],'doc':'','body_hash':digest(re.sub(r'\s+',' ',body).strip()),'tokens':sorted(words(name+' '+body)),'body_length':len(body),'extractor':kind})
    # Expression-bodied arrows (e.g. const f = x => x * 2).
    expr_pat=r'\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\(([^)]*)\)|([A-Za-z_$][\w$]*))\s*=>\s*([^;\n]+)'
    for z in re.finditer(expr_pat,m):
        name=z.group(1); start=z.start(); body=z.group(4).strip(); key=(name,z.start(4))
        if name in STOP or key in seen: continue
        seen.add(key); params=(z.group(2) if z.group(2) is not None else z.group(3)) or ''
        out.append({'file':rel,'name':name,'qualified_name':name,'line':src.count('\n',0,start)+1,'end_line':src.count('\n',0,z.end())+1,'language':'javascript','parameters':[x.strip() for x in params.split(',') if x.strip()],'doc':'','body_hash':digest(re.sub(r'\s+',' ',body).strip()),'tokens':sorted(words(name+' '+body)),'body_length':len(body),'extractor':'arrow-expression'})
    return out

def scan():
    functions=[]; errors=[]; scanned=0
    for p in sorted(ROOT.rglob('*')):
        if not p.is_file() or p.suffix not in EXTS or any(x in SKIP for x in p.parts): continue
        # Keep the scanner focused on project source, not generated or vendored artifacts.
        rel=p.relative_to(ROOT).as_posix()
        if rel.startswith(('games/','examples/','knowledge/github-collected/')): continue
        try: src=p.read_text(encoding='utf-8')
        except (UnicodeError,OSError) as e:
            errors.append({'file':rel,'kind':'read','message':str(e)}); continue
        scanned+=1
        if p.suffix=='.py':
            fs,err=py_functions(p,rel,src); functions.extend(fs)
            if err: errors.append(err)
        else: functions.extend(js_functions(rel,src))
    return functions,errors,scanned

def analyze():
    fs,errors,scanned=scan()
    # TEST HELPERS chhod do — `ok()`, `rng()` har test file me apne aap ka
    # hota hai. Woh duplicate nahi, standalone test design hai.
    # Python visitor methods (`visit_X`) aur lambdas bhi chhod do —
    # woh by-design same naam ke hote hain, duplicate nahi.
    def is_excluded(f):
        p = f['file']
        if p.startswith('tests/') or '/tests/' in p: return True
        n = f['name']
        if n.startswith('visit_') or n.startswith('<lambda@'): return True
        return False
    fs_main = [f for f in fs if not is_excluded(f)]
    exact=defaultdict(list)
    for f in fs_main: exact[f['body_hash']].append(f)
    exact_groups=[v for v in exact.values() if len(v)>1]
    near=[]; semantic=[]
    # Candidate pairs are only compared within a coarse token-count bucket to avoid quadratic blowups.
    buckets=defaultdict(list)
    for f in fs_main: buckets[len(f['tokens'])//8].append(f)
    seen=set()
    for group in buckets.values():
      for i,a in enumerate(group):
       for b in group[i+1:]:
        if a['body_hash']==b['body_hash']: continue
        k=tuple(sorted((a['file']+':'+str(a['line']),b['file']+':'+str(b['line']))))
        if k in seen: continue
        seen.add(k); score=sim(set(a['tokens']),set(b['tokens']))
        if score>=.78: near.append({'similarity':round(score,3),'reason':'identifier/token overlap; advisory only','a':a,'b':b})
        elif score>=.48 and (a['name']!=b['name']): semantic.append({'similarity':round(score,3),'reason':'shared domain vocabulary; inspect contracts and behavior','a':a,'b':b})
    near.sort(key=lambda x:x['similarity'],reverse=True); semantic.sort(key=lambda x:x['similarity'],reverse=True)
    # Name collisions are informational, not duplicate verdicts.
    names=defaultdict(list)
    for f in fs_main: names[f['name']].append(f)
    name_groups=[v for v in names.values() if len(v)>1]
    return {'schema_version':'1.0','functions':len(fs),'files_scanned':scanned,'languages':{'javascript':sum(f['language']=='javascript' for f in fs),'python':sum(f['language']=='python' for f in fs)},'exact_groups':[[{k:f[k] for k in ('file','name','line','language')} for f in g] for g in exact_groups],'near_candidates':[{k:v for k,v in x.items() if k in ('similarity','reason')}|{'a':brief(x['a']),'b':brief(x['b'])} for x in near[:250]],'semantic_candidates':[{k:v for k,v in x.items() if k in ('similarity','reason')}|{'a':brief(x['a']),'b':brief(x['b'])} for x in semantic[:500]],'name_collisions':[[brief(f) for f in g] for g in name_groups],'errors':errors,'policy':{'automatic_merge':False,'automatic_delete':False,'semantic_matches_are_advisory':True}},fs

def brief(f): return {k:f[k] for k in ('file','name','qualified_name','line','language','parameters','body_hash')}
def main():
    ap=argparse.ArgumentParser(); ap.add_argument('--json',action='store_true'); ap.add_argument('--before'); ap.add_argument('--output'); args=ap.parse_args()
    report,fs=analyze(); mapping=ROOT/'mapping'; mapping.mkdir(exist_ok=True)
    (mapping/'function-intelligence.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')
    # Stable inventory, useful to downstream tooling; no source code is copied.
    (mapping/'function-index.json').write_text(json.dumps([brief(f)|{'doc':f['doc'],'body_length':f['body_length']} for f in fs],indent=2,ensure_ascii=False)+'\n')
    (mapping/'duplicate.json').write_text(json.dumps({'when':__import__('datetime').datetime.now(__import__('datetime').timezone.utc).isoformat(),'functions':report['functions'],'exact':report['exact_groups'],'near':report['near_candidates'][:50],'semantic':report['semantic_candidates'][:100],'total':len(report['exact_groups'])+len(report['near_candidates'])},indent=2,ensure_ascii=False)+'\n')
    if args.before:
        q=words(args.before); exact=[f for f in fs if f['name'].lower()==args.before.lower()]
        cand=[]
        for f in fs:
            score=sim(q,set(f['tokens']))
            if score>=.25 or f in exact: cand.append({'similarity':round(score,3),'function':brief(f)})
        cand.sort(key=lambda x:(x['function']['name'] not in [f['name'] for f in exact],-x['similarity']))
        result={'query':args.before,'exact_name_matches':[brief(f) for f in exact],'candidates':cand[:30],'decision':'REVIEW_EXISTING_CAPABILITY' if cand else 'NO_CANDIDATE_FOUND','warning':'No candidate found is not proof that the capability does not exist.'}
        print(json.dumps(result,indent=2,ensure_ascii=False) if args.json else f"{result['decision']}: {len(cand)} candidate(s). See mapping/function-intelligence.json")
        return 0 if not exact and not cand else 1
    if args.json: print(json.dumps(report,indent=2,ensure_ascii=False))
    else:
        print(f"Function Intelligence: {report['functions']} functions in {report['files_scanned']} files")
        print(f"JS {report['languages']['javascript']} | Python {report['languages']['python']}")
        print(f"Exact groups {len(report['exact_groups'])} | Near candidates {len(report['near_candidates'])} | Semantic candidates {len(report['semantic_candidates'])} | Name collisions {len(report['name_collisions'])} | Parse/read errors {len(report['errors'])}")
        print('Reports: mapping/function-intelligence.json, mapping/function-index.json')
        if report['errors']: print('Review errors: '+str(len(report['errors'])))
    return 2 if report['errors'] else 0
if __name__=='__main__': sys.exit(main())
