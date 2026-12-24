// Employee edition (21 Dec 2026, Claude orders-labels side session): takes the comments out of every served source file
// the pack copied next to the bundle (the bundle itself is already minified). Code is unchanged: esbuild removes only
// comments and spacing (no renaming, no rewriting). HTML files lose their <!-- --> comments.
//   node strip-comments.mjs <TOOLS folder with node_modules/esbuild> <folder or file> ...   (static/ under a folder is skipped)
import {createRequire} from 'node:module';
import {readdirSync, readFileSync, writeFileSync, statSync} from 'node:fs';
import {join, relative} from 'node:path';
const [tools, ...paths] = process.argv.slice(2);
if (!tools || !paths.length) { console.error('usage: node strip-comments.mjs <TOOLS> <folder or file> ...'); process.exit(2); }
let root = '';
const {transformSync} = createRequire(join(tools, 'package.json'))('esbuild');
let js = 0, css = 0, html = 0;
const walk = d => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else one(p); } };
function one(p) {
  const rel = relative(root, p);
  if (rel.startsWith('static/')) return;
  if (/\.(mjs|js)$/.test(p)) {
    const out = transformSync(readFileSync(p, 'utf8'), {loader: 'js', minifyWhitespace: true, legalComments: 'none', target: 'esnext', sourcefile: rel}).code;
    writeFileSync(p, out); js++;
  } else if (/\.css$/.test(p)) {
    writeFileSync(p, transformSync(readFileSync(p, 'utf8'), {loader: 'css', minifyWhitespace: true, legalComments: 'none', sourcefile: rel}).code); css++;
  } else if (/\.html$/.test(p)) {
    const s = readFileSync(p, 'utf8'), t = s.replace(/<!--[\s\S]*?-->/g, '');
    if (t !== s) { writeFileSync(p, t); html++; }
  }
}
for (const p of paths) { if (statSync(p).isDirectory()) { root = p; walk(p); } else { root = join(p, '..'); one(p); } }
console.log(`comments removed: ${js} script files, ${css} style files, ${html} pages`);
