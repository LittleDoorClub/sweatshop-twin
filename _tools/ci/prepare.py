"""Assemble either Worker with local files. No remote calls or deployment."""
from pathlib import Path
import sys,shutil,hashlib,json,re
root=Path(__file__).resolve().parent.parent
site=root/'stage/assets/workshop'
def transfer(src,out,omit=()):
 for f in src.rglob('*'):
  rel=f.relative_to(src)
  if f.is_file() and f.name!='.DS_Store' and not f.name.startswith('._') and not f.name.endswith('.orig') and str(rel) not in omit and rel.parts[0] not in omit:
   d=out/rel;d.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(f,d)
def files(dir):return sorted(str(p.relative_to(dir)) for p in dir.rglob('*') if p.is_file() and not p.name.startswith(('.DS_Store','._')))
def main(action,out,owner):
 if out.exists():raise SystemExit('Output path already exists')
 if action in ('before','source'):
  fp=json.loads((root/'results/baseline.json').read_text())
  for n,h in fp.items():
   f=root/'baseline-overrides'/n
   if not f.exists(): f=site/n
   if hashlib.sha256(f.read_bytes()).hexdigest()!=h:raise ValueError('Baseline mismatch for '+n)
   d=out/n;d.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(f,d)
  if action=='source':transfer(root/'source-overrides',out)
  return
 if action not in ('practice','gabe'):raise ValueError('Use before / source / practice / gabe')
 gabe=action=='gabe'
 w=owner/('web-deploy-gabe' if gabe else 'web-deploy')
 dest=out/'workshop'
 omit=['RELEASE_FILES.txt']
 if not gabe:omit+=['gabe-jobs','b19/live-adapter.mjs','thumbs/graboid-keyhole-r2.png']
 transfer(site,dest,omit)
 transfer(w/'well-known',dest/'.well-known')
 for f in ['wrangler.jsonc','ask-gabe-handler.mjs','prompt-bundle.mjs','live-prompt.mjs','shop-summary.mjs','orders-live-handler.mjs','gabe-worker.mjs' if gabe else 'public-worker.mjs']:
  shutil.copyfile(w/f,out/f)
 ed=dest/'b19/edition.mjs'
 assert "let edition = 'practice';" in ed.read_text()
 if gabe:
  transfer(w/'app-download',dest/'app')
  ed.write_text(ed.read_text().replace("let edition = 'practice';","let edition = 'gabe';"))
  worker=out/'gabe-worker.mjs';s=worker.read_text()
  tag="headers.delete('Access-Control-Allow-Origin');"
  assert s.count(tag)==1 and s.index('if (!(await signedInEmail(request, env)))')<s.index(tag)
  names=files(dest/'static')
  assert all(re.search('-[a-f0-9]{16}[.][a-zA-Z0-9]+$',p) for p in names)
  s='const sharedShopAssets = new Set('+json.dumps(['/static/'+f for f in names])+');\n'+s
  worker.write_text(s.replace(tag,tag+"""\n    // Authenticated path. Only public hashed assets shared by both editions.
    if (asset.status===200 && sharedShopAssets.has(path) && !/html/i.test(headers.get('Content-Type')||'')) headers.set('Cache-Control','private, max-age=31536000, immutable');"""))
 else:
  assert not any((dest/x).exists() for x in omit)
  assert not any('keyhole' in x for x in files(dest/'static'))
 for f in ['assetlinks.json','apple-app-site-association']:assert (dest/'.well-known'/f).is_file()
 rows=files(dest)
 assert len(rows)<=20000 and all((dest/p).stat().st_size<=25*1024*1024 for p in rows)
 print(action,len(rows),max((dest/p).stat().st_size for p in rows),'bytes largest file')
if __name__=='__main__':main(sys.argv[1],Path(sys.argv[2]),Path(sys.argv[3]) if len(sys.argv)>3 else root.parent/'2026-12-18_claude_sweatshop-build19-tappable')
