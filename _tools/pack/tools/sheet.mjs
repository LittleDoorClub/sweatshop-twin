import sharp from 'sharp';
const [out,w,h,...files]=process.argv.slice(2);const W=+w,H=+h;
const imgs=await Promise.all(files.map(f=>sharp(f).resize(W,H).toBuffer()));
await sharp({create:{width:files.length*(W+6),height:H,channels:3,background:'#fff'}}).composite(imgs.map((b,i)=>({input:b,left:i*(W+6),top:0}))).png().toFile(out);
