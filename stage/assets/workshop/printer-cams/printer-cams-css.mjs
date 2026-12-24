// Generated from printer-cams.css by tools/css-to-mjs.mjs. Edit the .css, then rerun.
const CSS = `/* Printer camera tiles (20 Dec 2026, Claude). Phone first: two across, 16:9 pictures, 44 px touch targets. */
.pcam { --pc-bg: #1d2428; --pc-card: #2a343a; --pc-text: #eef2f3; --pc-dim: #a7b3b8; --pc-live: #19b36b; --pc-bad: #c4473d; color: var(--pc-text); font: 14px/1.3 system-ui, -apple-system, 'Segoe UI', sans-serif; background: var(--pc-bg); border-radius: 10px; padding: 10px; box-sizing: border-box; }
.pcam * { box-sizing: border-box; }
.pcam-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 8px; }
.pcam-link { font-size: 12px; color: var(--pc-dim); } .pcam-link[data-state=up] { color: #6ee7a8; } .pcam-link[data-state=signin] { color: #ffd37a; }
.pcam-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
@media (min-width: 720px) { .pcam-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
.pcam-tile { appearance: none; border: 1px solid #3b4a52; background: var(--pc-card); color: inherit; border-radius: 10px; padding: 0; text-align: left; cursor: pointer; overflow: hidden; font: inherit; min-height: 44px; display: block; width: 100%; }
.pcam-pic { display: block; position: relative; aspect-ratio: 16 / 9; background: #11171a; }
.pcam-pic img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.pcam-ph { position: absolute; inset: 0; display: grid; place-items: center; text-align: center; padding: 8px; font-size: 12px; color: var(--pc-dim); } .pcam-ph a { color: #ffd37a; }
.pcam-cap { display: grid; grid-template-columns: 1fr auto; grid-template-areas: 'n c' 'm c'; align-items: center; gap: 0 6px; padding: 6px 8px; }
.pcam-cap b { grid-area: n; font-size: 14px; } .pcam-cap small { grid-area: m; color: var(--pc-dim); font-size: 11px; }
.pcam-chip { grid-area: c; font-style: normal; font-size: 11px; padding: 3px 8px; border-radius: 99px; background: #46535a; color: #dfe7ea; }
.pcam-tile[data-state=live] .pcam-chip { background: var(--pc-live); color: #04140d; font-weight: 700; } .pcam-tile[data-state=bad] .pcam-chip { background: #5b2a27; color: #ffd9d5; } .pcam-tile[data-state=wake] .pcam-chip { background: #6b5a1d; color: #fff1b8; }
.pcam-zoom { position: fixed; inset: 0; z-index: 9999; background: rgba(8, 12, 14, .94); display: grid; grid-template-rows: auto 1fr; padding: env(safe-area-inset-top, 0) 8px 8px; }
.pcam-zoom-bar { display: flex; align-items: center; gap: 8px; padding: 8px 4px; color: #eef2f3; font: 15px system-ui, sans-serif; } .pcam-zoom-bar small { color: #a7b3b8; flex: 1; }
.pcam-zoom-bar button { appearance: none; border: 0; background: #2f3b41; color: #fff; width: 44px; height: 44px; border-radius: 10px; font-size: 18px; }
.pcam-zoom img { width: 100%; height: 100%; object-fit: contain; min-height: 0; }

.pcam [hidden], .pcam-pic [hidden] { display: none !important; }
`;
export function injectCss(doc = document) {
  if (doc.getElementById('pcam-css')) return;
  const s = doc.createElement('style'); s.id = 'pcam-css'; s.textContent = CSS; doc.head.append(s);
}
