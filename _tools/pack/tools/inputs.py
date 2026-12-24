import os,pathlib,concurrent.futures as cf,shutil
k=pathlib.Path(os.environ['K']);d=pathlib.Path('edit')
def copy(n):
 dst=d/n;dst.parent.mkdir(exist_ok=True,parents=True)
 src=k/('overlay' if n in ['index.html','app-sw.js'] else 'release')/n
 shutil.copyfile(src,dst)
with cf.ThreadPoolExecutor(12) as ex:
 list(ex.map(copy,[p for p in (k/'release/RELEASE_FILES.txt').read_text().splitlines() if not p.startswith('static/')]))
for n in ['pack.mjs','server.mjs','preview.mjs','proof.mjs','test.mjs','prepare.py','editions.sh']:
 shutil.copyfile(k/'tests'/n,n)
print('copy complete')
