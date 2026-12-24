from pathlib import Path
import os,hashlib,shutil
k=Path(os.environ['V']);root=k/'release'
s=Path('preview.mjs').read_text().replace('9433','9435').replace("n==='index.html'","n==='twin/index.html'").replace("if(n==='phone'||req.url==='/')return send(200,fs.readFileSync(job+'/tests/phone.html'),types.html);","").replace("if(n==='report'&&fs.existsSync(job+'/REPORT.html'))return send(200,fs.readFileSync(job+'/REPORT.html'),types.html);","")
(k/'tests/preview.mjs').write_text(s)
for name in ['fleet.png','taps.json','capture.log','access.log','proof.log','pack.log','editions.log']:
 if Path(name).exists():shutil.copy(name,k/'results')
for name in ['gallery.py','inputs.py','publish-local.py']:shutil.copy(name,k/'tests')
names=sorted(str(f.relative_to(root)) for f in root.rglob('*') if f.is_file() and not f.name.startswith(('._','.DS_Store')) and f.name!='RELEASE_FILES.txt')
h=hashlib.sha256()
for n in names:
 assert not any(a in n for a in ['gabe-jobs','live-adapter','keyhole','..'])
 h.update(n.encode()+b'\0'+Path(n).read_bytes() if n.startswith('twin/') else n.encode()+b'\0'+(root/n).read_bytes())
(root/'RELEASE_FILES.txt').write_text('\n'.join(names)+'\n')
(k/'results/hash.txt').write_text(h.hexdigest()+'\n')
print(len(names),h.hexdigest())
