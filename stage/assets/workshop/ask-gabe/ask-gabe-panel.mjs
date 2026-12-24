// ask-gabe-panel.mjs — "Ask Gabe" phone-first panel for the SWEATSHOP twin (LIVE Printers & Practice Cozy Twin).
// Rebuilt 20 Dec 2026 (Option A + Spot 1 + Visual Order Pick Cards, Anthony approved):
//   - Crisp white "Printers C" surface (#ffffff), hairline borders (#d7e0dc), forest-green CTA (#1d4e3e),
//     emerald status pills (#198868), and Wyze-Cameras-style white live bar.
//   - Uses Anthony's exact settled Build 19 printer thumbnails/logos (device-*.webp + mark-*.webp)
//     and settled packing/order images (assembled-photo.webp, mailer.webp, print-label.webp, label-on-mailer.webp).
//   - Order cards show ACTUAL real product photos for every item in the order with high-contrast yellow
//     bottom-right quantity badges ([×2], [×3], etc.), 4-across visual pick strip for 2–4 products,
//     and an industry-standard "+N more" tap-to-expand tile for orders with 5+ products.
//   - Closed entry = bottom "Gabe" tab inside #workflow (Cozy AF vampire-girl mark), scaling cleanly
//     alongside 4 or 5 existing tabs (including Slice). Identical in Gabe's and Practice editions.
//   - Bulletproof visualViewport keyboard handling for iPhone Safari & Android Chrome.

import { startLive } from './ask-gabe-live.mjs';

export const QUICK_QUESTIONS = [
  { id: 'orders',   label: 'Open orders',  compact: 'Orders',   question: 'How many orders do we have?', img: 'assets/art/assembled-photo.webp', fallbackSub: 'Live shop hub' },
  { id: 'today',    label: 'Ships today',  compact: 'Today',    question: 'What ships today?',           img: 'images/mailer.webp',              fallbackSub: 'Due today' },
  { id: 'labels',   label: 'Needs label',  compact: 'Labels',   question: 'What needs a label?',         img: 'assets/art/print-label.webp',     fallbackSub: 'Hub + ledger' },
  { id: 'printing', label: 'Printing now', compact: 'Printing', question: "What's printing?",            img: 'thumbs/device-titan-2.webp',      fallbackSub: '8 printers' },
];

// Official Cozy AF vampire girl emblem (traced from Graboid backing STL engraving, cozy-logo.svg).
const COZY_LOGO_PATH = 'M58.30,16.96 56.19,16.96 55.49,16.41 54.63,15.13 54.72,13.50 55.11,12.61 55.45,12.29 56.65,12.58 56.92,14.30 57.00,14.49 58.01,14.64 58.14,14.54 58.91,13.08 58.68,11.98 57.89,11.19 57.06,10.45 54.91,9.62 53.34,9.14 50.75,9.50 50.08,8.38 49.19,7.22 47.93,5.99 47.69,5.78 46.41,5.49 46.20,5.46 46.10,5.62 47.33,6.70 48.72,8.24 49.67,9.90 49.73,10.29 49.62,10.39 47.54,11.97 44.61,7.91 44.21,7.63 43.91,7.54 41.21,10.36 40.94,10.42 40.78,10.29 39.29,8.44 37.88,6.85 36.63,7.45 34.28,10.45 34.07,10.45 33.89,10.30 30.98,7.45 27.50,12.15 25.35,9.99 25.35,9.93 26.36,8.12 28.16,6.53 29.23,5.49 33.45,2.81 37.91,1.11 39.75,0.79 43.85,0.58 46.05,0.64 47.15,0.97 50.60,1.65 52.36,2.57 56.13,5.07 57.41,6.23 59.66,8.56 60.46,9.78 61.29,12.37 61.44,13.71 60.91,14.98 60.34,15.82 59.11,16.63 58.30,16.96Z M22.74,15.92 22.60,15.92 22.49,15.85 24.65,11.16 24.80,11.19 25.06,11.37 27.23,13.22 27.38,13.28 27.83,13.04 28.65,12.34 30.89,9.14 33.98,11.67 35.77,10.48 37.54,8.27 37.67,8.22 37.76,8.22 37.92,8.38 40.85,11.79 41.51,11.64 43.91,9.05 44.09,9.05 44.17,9.13 47.21,13.04 47.99,12.89 50.31,11.49 52.34,15.73 52.27,15.86 52.06,15.80 49.24,14.40 46.20,13.39 44.51,12.92 40.08,12.41 37.25,12.23 30.06,12.98 26.49,14.05 22.74,15.92Z M54.97,22.91 54.59,22.70 52.54,21.24 50.31,19.79 48.55,18.98 41.56,17.62 33.48,17.59 27.32,18.66 24.05,20.17 19.95,22.70 19.82,22.51 21.69,17.48 22.83,16.81 25.42,15.53 30.30,14.02 34.52,13.39 39.19,13.42 40.94,13.48 42.49,13.84 46.38,14.43 47.21,14.79 49.41,15.51 51.79,17.05 53.77,19.53 55.05,22.77 54.97,22.91Z M38.74,82.22 34.93,82.01 31.55,81.45 27.71,80.68 27.35,80.65 15.10,80.50 1.72,80.50 0.58,79.98 0.82,79.23 0.92,79.16 6.99,77.73 10.41,75.80 10.63,75.64 11.58,74.51 13.99,72.04 21.01,59.91 25.91,51.29 26.77,49.95 29.36,46.80 29.33,46.62 29.17,46.54 28.72,46.43 28.59,46.56 27.61,47.66 24.99,51.05 24.10,52.36 22.82,53.93 22.11,55.15 17.76,63.57 16.20,66.26 14.43,63.09 14.14,60.92 14.05,58.93 14.32,57.20 15.83,53.10 17.17,49.24 17.32,48.11 18.00,44.84 18.18,38.77 18.21,35.11 16.93,32.38 16.78,30.27 19.55,24.94 20.02,24.14 20.19,23.98 23.25,21.63 25.99,20.47 28.42,19.55 30.33,19.28 34.01,18.36 40.20,18.30 42.40,18.60 46.17,19.31 51.11,21.15 54.68,23.77 55.82,25.18 56.00,26.04 56.42,27.44 57.75,29.43 57.99,30.42 57.99,32.05 56.68,35.08 56.89,47.01 57.34,48.94 57.84,50.63 59.42,54.29 60.43,56.49 60.61,59.40 60.79,60.98 59.92,63.30 58.72,66.20 58.45,66.14 57.58,65.47 54.36,59.31 53.18,56.61 52.25,55.39 49.99,51.23 49.13,49.95 48.12,48.52 46.65,46.99 46.08,46.57 45.37,46.60 45.42,46.89 48.06,50.25 56.06,64.49 60.10,71.53 60.46,72.04 63.71,75.59 67.97,78.00 74.14,79.32 73.99,80.16 73.79,80.35 47.15,80.53 46.41,80.56 43.02,80.94 42.89,80.81 42.89,80.54 43.10,78.02 41.80,75.98 39.78,74.73 39.69,74.73 39.23,75.10 40.35,75.74 41.97,77.84 41.76,80.39 41.73,80.60 40.82,81.51 38.74,82.22Z M38.04,42.25 41.03,41.58 43.20,41.16 46.56,39.05 46.93,38.65 49.34,35.11 49.49,33.63 49.52,31.66 43.44,30.52 39.19,28.47 38.29,27.61 36.06,25.94 34.86,24.53 34.27,23.55 33.31,20.96 33.17,20.72 33.03,20.62 31.65,23.13 30.22,25.57 28.80,27.32 26.13,28.82 25.20,29.17 25.29,32.26 25.61,34.07 26.51,36.87 27.61,38.32 28.62,39.54 28.84,39.74 30.15,40.42 32.70,41.61 34.99,41.97 38.04,42.25Z M30.83,35.48 29.97,34.50 28.75,35.16 28.53,34.19 28.39,33.85 26.98,33.89 27.31,32.05 27.41,31.71 27.56,31.65 29.08,32.69 29.79,33.25 31.55,33.23 33.33,31.89 34.06,31.78 33.82,33.09 31.55,34.47 31.03,35.38 30.83,35.48Z M44.15,35.57 41.13,33.03 40.90,31.99 41.27,31.71 42.84,33.02 44.24,33.20 45.01,32.96 46.95,31.77 47.21,31.77 47.54,31.86 47.59,31.90 47.85,34.10 46.50,33.97 46.23,35.19 46.14,35.19 45.01,34.62 44.15,35.57Z M35.32,39.32 35.07,39.10 33.23,36.21 33.42,35.84 35.89,35.72 39.19,35.72 41.36,35.96 41.51,35.99 41.67,36.18 40.72,37.85 39.81,39.20 39.56,38.98 38.55,37.13 38.50,37.09 37.94,37.09 36.51,37.18 35.32,39.32Z M37.36,66.81 37.98,66.03 38.01,65.20 38.43,62.61 38.70,61.51 43.30,53.07 41.97,51.55 40.26,49.82 40.08,49.82 40.09,49.95 41.13,52.21 41.10,53.84 39.75,54.25 39.60,54.25 38.18,53.74 38.10,53.75 37.79,60.28 37.08,60.34 36.82,59.34 36.64,56.25 36.61,53.70 35.41,54.30 34.37,54.22 34.24,54.11 33.76,53.28 33.88,52.12 34.27,50.93 34.98,49.98 34.99,49.87 34.79,49.79 34.67,49.82 34.00,50.40 32.04,52.60 31.89,53.07 32.07,53.55 34.59,58.69 36.35,62.56 36.67,66.09 37.24,66.75 37.36,66.81Z M30.55,68.71 31.26,67.94 30.56,67.48 29.66,66.60 29.40,66.05 29.58,65.99 32.11,67.12 32.20,67.12 33.21,66.58 33.64,66.24 33.23,63.71 33.23,63.63 33.36,63.58 33.55,63.63 34.67,65.84 35.48,65.26 34.47,61.22 32.60,57.03 31.56,55.09 30.77,54.04 28.41,56.61 25.55,59.94 25.76,62.14 26.06,64.13 27.78,67.40 28.60,68.04 29.85,68.64 30.30,68.72 30.55,68.71Z M45.42,68.71 46.05,68.37 46.40,68.03 46.81,67.55 47.47,66.57 49.31,59.94 44.33,54.07 39.50,63.15 39.35,65.62 39.78,66.02 40.02,66.17 40.64,66.20 41.65,64.21 41.82,64.49 41.64,66.51 42.26,67.28 42.43,67.42 45.49,65.75 45.53,66.00 45.50,66.21 44.76,67.19 44.48,67.48 43.33,68.03 43.65,68.64 45.42,68.71Z M13.01,78.94 23.56,78.79 21.97,77.94 21.24,77.18 20.41,76.02 19.16,71.74 19.09,71.64 18.33,71.21 18.30,70.64 19.31,69.54 21.12,67.28 22.97,65.23 23.76,64.59 23.86,64.76 23.27,66.18 20.59,69.33 20.17,69.93 20.19,69.97 23.55,68.46 25.30,69.77 31.19,71.70 31.35,71.62 31.35,71.53 30.53,69.94 29.82,69.80 27.80,69.02 26.86,68.29 26.18,67.13 24.41,61.50 24.20,61.53 24.01,61.75 18.21,69.01 12.71,76.80 10.09,78.79 10.32,78.95 13.01,78.94Z M51.69,78.97 63.39,78.89 64.46,78.86 64.53,78.79 61.98,76.68 51.72,62.44 51.38,62.12 50.51,61.50 50.35,61.63 50.14,62.73 49.49,64.84 48.63,66.93 46.89,69.08 43.74,70.18 43.01,71.77 43.08,71.91 43.38,71.82 49.32,69.56 51.05,68.52 51.17,68.52 53.37,69.50 54.97,70.30 55.11,70.17 55.05,70.08 52.08,66.54 51.18,64.96 51.12,64.67 51.32,64.74 52.45,65.57 54.42,67.76 55.46,69.04 56.53,71.00 55.66,71.52 55.58,71.62 54.87,74.60 54.39,75.61 53.18,77.06 52.30,77.85 50.65,78.79 50.81,78.98 51.69,78.97Z';

// Exact settled Build 19 printer thumbnails & circular marks (Printers C standard).
const PRINTER_MEDIA = {
  vampire:      { model: 'A1',   device: 'thumbs/device-vampire.webp',    mark: 'thumbs/mark-vampire.webp',  darkMark: false },
  werewolf:     { model: 'A1',   device: 'thumbs/device-werewolf.webp',   mark: 'thumbs/mark-werewolf.webp', darkMark: false },
  bones:        { model: 'A1',   device: 'thumbs/device-bones.webp',      mark: 'thumbs/mark-bones.webp',    darkMark: true  },
  hawk:         { model: 'A1',   device: 'thumbs/device-hawk.webp',       mark: 'thumbs/mark-hawk.webp',     darkMark: true  },
  'titan-1':    { model: 'A2L',  device: 'thumbs/device-titan-1.webp',    mark: null,                        darkMark: false },
  'titan-2':    { model: 'A2L',  device: 'thumbs/device-titan-2.webp',    mark: null,                        darkMark: false },
  'titan-4':    { model: 'A2L',  device: 'thumbs/device-titan-4.webp',    mark: null,                        darkMark: false },
  'godzilla-2': { model: 'Giga', device: 'thumbs/device-godzilla-2.webp', mark: null,                        darkMark: false },
};

const ICONS = {
  mic:   `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v4M8 21h8"/></svg>`,
  cam:   `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3"/></svg>`,
  vol:   `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>`,
  stop:  `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2.5"/></svg>`,
  close: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>`,
  wave:  `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 12v0M8 8v8M12 5v14M16 9v6M20 12v0"/></svg>`,
  mute:  `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="2" y1="2" x2="22" y2="22"/><path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V5a3 3 0 0 0-5.94-.6"/><path d="M19 10v2a7 7 0 0 1-.11 1.23M12 19v3M8 22h8"/></svg>`,
};

function cozyLogoSvg(size = 18) {
  return `<svg viewBox="0 0 74.75 95.80" width="${size}" height="${Math.round(size * 1.18)}" style="display:block;flex:none" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${COZY_LOGO_PATH}"/></svg>`;
}

const CSS = `
/* Bottom tab bar integration (Spot 1): adapts cleanly for 5 tabs or 6 tabs when Slice is mounted */
#workflow:has(> .tab-gabe) { display: grid !important; grid-template-columns: repeat(5, minmax(0, 1fr)) !important; }
#workflow:has(> .tab-slice):has(> .tab-gabe) {
  grid-template-columns: repeat(6, minmax(0, 1fr)) !important;
  gap: 3px !important;
  padding-inline: 5px !important;
}
#workflow:has(> .tab-slice):has(> .tab-gabe) .tab {
  font-size: 0.63rem !important;
  padding: 4px 1px !important;
  gap: 1px !important;
}
#workflow .tab-gabe {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
}
#workflow .tab-gabe svg { width: 17px; height: 20px; flex: none; }

/* Root overlay container (Option A: Clean White Printers-C Surface) */
.ag-root {
  --ag-bg: #ffffff;
  --ag-soft: #f3f6f5;
  --ag-band: #f7f9f8;
  --ag-line: #d7e0dc;
  --ag-line-soft: #e6ece9;
  --ag-ink: #111c17;
  --ag-muted: #52665d;
  --ag-forest: #1d4e3e;
  --ag-forest-hi: #163d30;
  --ag-em: #198868;
  --ag-em-bg: #e9f6f0;
  --ag-em-ink: #146c51;
  --ag-amber: #b45309;
  --ag-amber-bg: #fef3c7;
  --ag-red: #c53030;
  --ag-red-bg: #fee2e2;
  --ag-qty-hi: #facc15;
  --ag-qty-one: #fef08a;
  position: fixed; left: 0; right: 0; top: 0; height: 100dvh;
  z-index: 9000; pointer-events: none;
  font: 15px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
  color: var(--ag-ink);
  -webkit-font-smoothing: antialiased;
}
.ag-root * { box-sizing: border-box; }
.ag-root button {
  font-family: inherit; cursor: pointer; touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
}
.ag-root button:focus-visible, .ag-root input:focus-visible {
  outline: 2px solid var(--ag-forest); outline-offset: 2px;
}
.ag-root [hidden] { display: none !important; }

.ag-float-pill {
  pointer-events: auto;
  position: absolute; right: 12px; bottom: 76px;
  height: 44px; padding: 0 14px 0 9px; border-radius: 999px;
  background: #ffffff; color: #111c17; border: 1.5px solid #d4dfda;
  box-shadow: 0 6px 20px rgba(17,28,23,.26);
  display: inline-flex; align-items: center; gap: 8px;
  font-size: 13.5px; font-weight: 800;
}
.ag-float-pill-ico {
  width: 28px; height: 28px; border-radius: 50%;
  background: var(--ag-forest); color: #ffffff;
  display: grid; place-items: center;
}

/* Sheet shell */
.ag-sheet {
  pointer-events: auto;
  position: absolute; left: 0; right: 0;
  bottom: var(--ag-bottom, 62px);
  background: var(--ag-bg);
  color: var(--ag-ink);
  border-top: 1px solid var(--ag-line);
  border-radius: 18px 18px 0 0;
  box-shadow: 0 -10px 30px rgba(17, 28, 23, 0.22);
  display: flex; flex-direction: column;
  overflow: hidden;
  max-height: calc(100% - var(--ag-top, 53px) - var(--ag-bottom, 62px));
}
.ag-sheet[data-mode="answer"],
.ag-sheet[data-mode="live"] {
  top: var(--ag-top, 53px);
  bottom: var(--ag-bottom, 62px);
  max-height: none;
  border-radius: 0;
  border-top: 0;
  box-shadow: none;
}
.ag-root[data-kb="1"] .ag-sheet {
  top: 0; bottom: 0; max-height: 100%; border-radius: 0; border-top: 0;
}

@media (min-width: 830px) {
  .ag-sheet {
    left: auto; right: 14px; width: min(420px, calc(100vw - 28px));
    border: 1px solid var(--ag-line); border-radius: 16px;
    bottom: calc(var(--ag-bottom, 62px) + 8px);
    box-shadow: 0 12px 36px rgba(17, 28, 23, 0.24);
  }
  .ag-sheet[data-mode="answer"],
  .ag-sheet[data-mode="live"] {
    top: calc(var(--ag-top, 53px) + 8px);
    bottom: calc(var(--ag-bottom, 62px) + 8px);
    border-radius: 16px;
    border: 1px solid var(--ag-line);
  }
}

.ag-grab { width: 36px; height: 4px; border-radius: 99px; background: #cfd9d4; margin: 7px auto 2px; flex: none; }
.ag-sheet[data-mode="answer"] .ag-grab,
.ag-sheet[data-mode="live"] .ag-grab,
.ag-root[data-kb="1"] .ag-grab { display: none; }

/* Header */
.ag-head {
  flex: none; display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 8px 12px 9px;
  border-bottom: 1px solid var(--ag-line-soft);
  background: var(--ag-bg);
}
.ag-sheet[data-mode="idle"] .ag-head { border-bottom: 0; padding-top: 4px; padding-bottom: 6px; }
.ag-id { display: flex; align-items: center; gap: 8px; min-width: 0; }
.ag-avatar {
  width: 34px; height: 34px; border-radius: 50%; flex: none;
  background: #ffffff; border: 1.5px solid #d4dfda; color: var(--ag-forest);
  display: grid; place-items: center; box-shadow: 0 1px 3px rgba(17, 28, 23, 0.06);
}
.ag-id-text { min-width: 0; }
.ag-title { font-size: 15.5px; font-weight: 820; color: var(--ag-ink); line-height: 1.1; white-space: nowrap; }
.ag-status-pill {
  display: inline-flex; align-items: center; gap: 5px; margin-top: 2px;
  font-size: 11px; font-weight: 730; color: var(--ag-em-ink);
  background: var(--ag-em-bg); padding: 2px 8px; border-radius: 999px;
  white-space: nowrap; max-width: 175px; overflow: hidden; text-overflow: ellipsis;
}
.ag-status-pill[data-tone="warn"] { background: var(--ag-amber-bg); color: var(--ag-amber); }
.ag-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--ag-em); flex: none; display: inline-block; }
.ag-dot.amber { background: #d97706; }
.ag-dot.slate { background: #74877e; }
.ag-dot.red { background: var(--ag-red); }

.ag-head-r { display: flex; align-items: center; gap: 6px; flex: none; }
.ag-seg {
  display: inline-flex; background: #edf2ef; padding: 2px; border-radius: 9px;
  border: 1px solid #dae3df;
}
.ag-seg button {
  border: 0; background: transparent; color: #4d6057;
  padding: 5px 10px; border-radius: 7px; font-size: 12px; font-weight: 760; min-height: 30px;
}
.ag-seg button[aria-pressed="true"] {
  background: #ffffff; color: var(--ag-ink); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.09);
}
.ag-close {
  width: 34px; height: 34px; border-radius: 9px; flex: none;
  background: var(--ag-soft); border: 1px solid var(--ag-line); color: #24362e;
  display: grid; place-items: center; padding: 0;
}

/* Idle 2x2 settled-image cards */
.ag-idle { padding: 4px 12px 10px; display: flex; flex-direction: column; gap: 9px; }
.ag-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.ag-qcard {
  background: #ffffff; border: 1px solid var(--ag-line); border-radius: 12px;
  padding: 8px 9px; display: flex; align-items: center; gap: 9px; text-align: left;
  min-height: 60px; color: var(--ag-ink); box-shadow: 0 1px 2px rgba(17, 28, 23, 0.04);
}
.ag-qcard:active { background: #f3f7f5; transform: scale(0.99); }
.ag-qthumb {
  width: 42px; height: 42px; border-radius: 9px; flex: none;
  background: #f2f5f4; border: 1px solid #e1e8e5;
  display: grid; place-items: center; overflow: hidden; padding: 2px;
}
.ag-qthumb img { width: 100%; height: 100%; object-fit: contain; display: block; }
.ag-qmeta { min-width: 0; flex: 1; }
.ag-qmeta strong {
  display: block; font-size: 13.2px; font-weight: 790; color: var(--ag-ink);
  line-height: 1.15; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.ag-qmeta small {
  display: flex; align-items: center; gap: 4px; margin-top: 2px;
  font-size: 11px; font-weight: 650; color: var(--ag-muted);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}

/* Scrollable Answer Body */
.ag-body {
  flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  padding: 12px 12px 12px;
  display: flex; flex-direction: column; gap: 10px;
}
.ag-eyebrow { font-size: 11px; font-weight: 800; letter-spacing: 0.055em; text-transform: uppercase; color: #5b7066; }
.ag-ans-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.ag-headline { font-size: 19.5px; font-weight: 830; color: var(--ag-ink); letter-spacing: -0.02em; line-height: 1.2; flex: 1; min-width: 0; }
.ag-listen {
  display: inline-flex; align-items: center; gap: 5px; flex: none;
  padding: 6px 11px; border-radius: 999px; min-height: 32px;
  background: var(--ag-em-bg); border: 1px solid #c5e3d6; color: var(--ag-forest);
  font-size: 12px; font-weight: 760;
}
.ag-listen[data-playing="1"] { background: var(--ag-forest); color: #ffffff; border-color: var(--ag-forest); }
.ag-rows { display: flex; flex-direction: column; gap: 8px; }
.ag-sec-lbl { font-size: 11px; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase; color: var(--ag-muted); margin-top: 4px; }

/* Printers-C style printer card inside answers */
.ag-item-card {
  background: #ffffff; border: 1px solid var(--ag-line); border-radius: 12px;
  padding: 9px 10px; display: flex; align-items: center; gap: 10px;
  box-shadow: 0 1px 2px rgba(17, 28, 23, 0.03);
}
.ag-item-art {
  position: relative; width: 46px; height: 46px; border-radius: 9px; flex: none;
  background: #f4f7f6; border: 1px solid #e2e9e6;
  display: grid; place-items: center; padding: 2px;
}
.ag-item-art img.ag-dev { width: 100%; height: 100%; object-fit: contain; display: block; }
.ag-item-art img.ag-mark {
  position: absolute; top: -4px; right: -4px; width: 22px; height: 22px;
  border-radius: 50%; background: #ffffff; border: 1px solid #d6dfdc;
  padding: 1px; object-fit: contain; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.14);
}
.ag-item-art img.ag-mark.dark { background: #3b4745; border-color: #ffffff; padding: 2px; }
.ag-item-main { flex: 1; min-width: 0; }
.ag-item-main strong { display: block; font-size: 14px; font-weight: 790; color: var(--ag-ink); line-height: 1.2; }
.ag-item-main small { display: block; font-size: 12.2px; color: var(--ag-muted); margin-top: 2px; line-height: 1.3; word-break: break-word; }

/* ========================================================
   VISUAL ORDER PICK-LIST CARD (Real Product Photos + Yellow [×N] Badge)
   ======================================================== */
.ag-ord-card {
  background: #ffffff; border: 1px solid var(--ag-line); border-radius: 13px;
  padding: 9px 10px 10px; display: flex; flex-direction: column; gap: 8px;
  box-shadow: 0 1px 3px rgba(17, 28, 23, 0.04);
}
.ag-ord-card[data-when="late"] { border-color: #eab0b0; }
.ag-ord-head {
  display: flex; align-items: flex-start; justify-content: space-between; gap: 6px;
}
.ag-ord-id { display: flex; align-items: baseline; gap: 6px; min-width: 0; flex-wrap: wrap; }
.ag-ord-id strong { font-size: 14px; font-weight: 840; color: var(--ag-ink); letter-spacing: -0.01em; line-height: 1.25; }
.ag-ord-id span { font-size: 11.5px; font-weight: 650; color: var(--ag-muted); white-space: nowrap; }
.ag-ord-pills { display: flex; align-items: center; gap: 4px; flex: none; }
.ag-ord-less {
  align-self: flex-start;
  border: 1px solid #cfe0d8; background: var(--ag-soft); color: var(--ag-forest);
  border-radius: 999px; font-size: 11.5px; font-weight: 780; padding: 4px 11px;
  display: inline-flex; align-items: center; gap: 4px; margin-top: 2px;
}
.ag-ord-less:active { background: #e3ece8; }

/* Single-product order row: crisp 66x66 product photo on left + title on right */
.ag-ord-single { display: flex; align-items: center; gap: 10px; }
.ag-ord-single-info { flex: 1; min-width: 0; }
.ag-ord-single-info strong { display: block; font-size: 13.8px; font-weight: 760; color: var(--ag-ink); line-height: 1.25; }
.ag-ord-single-info small { display: block; font-size: 12px; color: var(--ag-muted); margin-top: 2px; line-height: 1.3; }

/* Multi-product pick grid: 4 real product photos across, wraps cleanly when expanded */
.ag-prod-grid {
  display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px;
}
.ag-prod-tile {
  display: flex; flex-direction: column; gap: 3px; min-width: 0;
}
.ag-prod-thumb {
  position: relative; width: 100%; aspect-ratio: 1 / 1;
  border-radius: 10px; overflow: hidden;
  background: #f2f5f4; border: 1px solid #d9e2de;
}
.ag-ord-single .ag-prod-thumb { width: 64px; height: 64px; flex: none; }
.ag-prod-thumb img {
  width: 100%; height: 100%; object-fit: cover; display: block;
}
.ag-prod-thumb img.contain { object-fit: contain; padding: 4px; }

/* Quantity badges: quiet half-size white "1" for single items so big bright yellow "×2 / ×3" pops instantly */
.ag-qty-badge {
  position: absolute; right: 3px; bottom: 3px;
  display: inline-flex; align-items: center; justify-content: center;
  min-width: 17px; height: 16px; padding: 0 4px;
  border-radius: 5px;
  background: rgba(255, 255, 255, 0.93); color: #3c4f46;
  border: 1px solid rgba(17, 28, 23, 0.18);
  font-size: 9.5px; font-weight: 780; line-height: 1;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.18);
  letter-spacing: -0.01em;
}
.ag-qty-badge[data-multi="1"] {
  background: var(--ag-qty-hi); color: #0f150e;
  min-width: 28px; height: 24px; padding: 0 6.5px;
  border-radius: 6px;
  border: 2px solid #ffffff;
  font-size: 13px; font-weight: 900;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.38);
  letter-spacing: -0.02em;
}
.ag-prod-cap {
  font-size: 10.5px; font-weight: 680; color: #364940; line-height: 1.18;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
  overflow: hidden; text-align: left;
}

/* "+N more" tap-to-expand 4th tile (Amazon / Shopify / Warehouse pick-list standard) */
.ag-more-tile {
  position: relative; width: 100%; aspect-ratio: 1 / 1;
  border-radius: 10px; overflow: hidden; padding: 0;
  border: 1.5px solid var(--ag-forest); background: #1a2d25;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  color: #ffffff;
}
.ag-more-tile img {
  position: absolute; inset: 0; width: 100%; height: 100%;
  object-fit: cover; opacity: 0.35; filter: blur(1px);
}
.ag-more-overlay {
  position: relative; z-index: 1; text-align: center; padding: 4px;
}
.ag-more-overlay b { display: block; font-size: 15px; font-weight: 900; line-height: 1.05; color: #facc15; text-shadow: 0 1px 3px rgba(0,0,0,0.5); }
.ag-more-overlay small { display: block; margin-top: 2px; font-size: 10px; font-weight: 760; color: #ffffff; }

/* Status pills */
.ag-pill {
  display: inline-flex; align-items: center; gap: 4px; flex: none;
  padding: 3px 8px; border-radius: 999px; font-size: 11px; font-weight: 800; white-space: nowrap;
}
.ag-pill.green { background: var(--ag-em-bg); color: var(--ag-em-ink); }
.ag-pill.amber { background: var(--ag-amber-bg); color: var(--ag-amber); }
.ag-pill.red   { background: var(--ag-red-bg); color: var(--ag-red); }
.ag-pill.slate { background: #eef2f0; color: #4c5f56; }

/* Plain readable prose lines */
.ag-prose { font-size: 15px; line-height: 1.46; color: #192821; margin: 0; word-break: break-word; }
.ag-step { display: flex; gap: 8px; align-items: flex-start; font-size: 14.8px; line-height: 1.44; color: #192821; }
.ag-step-num {
  width: 22px; height: 22px; border-radius: 50%; flex: none;
  background: var(--ag-em-bg); color: var(--ag-forest);
  font-size: 12px; font-weight: 850; display: grid; place-items: center; margin-top: 1px;
}
.ag-callout {
  background: #fef9e7; border: 1px solid #f0d88b; border-radius: 11px;
  padding: 9px 11px; font-size: 13.5px; line-height: 1.4; color: #5b4108;
}
.ag-callout b { color: #3d2b03; }
.ag-err { background: var(--ag-red-bg); border: 1px solid #f5b8b8; border-radius: 11px; padding: 10px 12px; font-size: 14px; font-weight: 650; color: #8b1d1d; }
.ag-thinking { display: flex; align-items: center; gap: 8px; font-size: 14.5px; font-weight: 700; color: var(--ag-muted); padding: 8px 2px; }
.ag-spinner { width: 16px; height: 16px; border-radius: 50%; border: 2.5px solid #d7e0dc; border-top-color: var(--ag-forest); animation: agSpin .8s linear infinite; }
@keyframes agSpin { to { transform: rotate(360deg); } }

.ag-snap-bar { display: flex; align-items: center; gap: 9px; background: #f4f7f6; border: 1px solid var(--ag-line); border-radius: 11px; padding: 6px 8px; }
.ag-snap-bar img { width: 48px; height: 36px; border-radius: 6px; object-fit: cover; flex: none; }
.ag-snap-bar span { flex: 1; font-size: 12.5px; font-weight: 680; color: var(--ag-muted); }
.ag-snap-bar button { border: 1px solid var(--ag-line); background: #fff; color: var(--ag-ink); border-radius: 7px; padding: 4px 8px; font-size: 11.5px; font-weight: 750; }

/* Sticky footer */
.ag-foot {
  flex: none; padding: 8px 12px 10px;
  border-top: 1px solid var(--ag-line-soft); background: #ffffff;
  display: flex; flex-direction: column; gap: 7px;
}
.ag-sheet[data-mode="idle"] .ag-foot { border-top: 0; padding-top: 0; }
.ag-root[data-kb="1"] .ag-mini-chips { display: none; }

.ag-mini-chips { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; }
.ag-mini-chip {
  height: 30px; padding: 0 4px; border-radius: 999px;
  background: var(--ag-soft); border: 1px solid var(--ag-line);
  font-size: 11.5px; font-weight: 740; color: #24362e;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.ag-mini-chip:active { background: #e3ece8; }

.ag-composer {
  display: flex; align-items: center; gap: 5px;
  background: var(--ag-soft); border: 1px solid #cfd9d4;
  border-radius: 13px; padding: 4px 5px;
}
.ag-ico-btn {
  width: 36px; height: 36px; border-radius: 9px; flex: none;
  background: #ffffff; border: 1px solid var(--ag-line); color: var(--ag-forest);
  display: grid; place-items: center; padding: 0;
}
.ag-ico-btn[data-listening="1"] { background: var(--ag-red); border-color: var(--ag-red); color: #ffffff; }
.ag-input {
  flex: 1; min-width: 0; border: 0; background: transparent;
  color: var(--ag-ink); font-size: 16px; line-height: 1.25; padding: 6px 4px; outline: none;
}
.ag-input::placeholder { color: #677a71; font-size: 14px; }
.ag-send {
  height: 36px; padding: 0 13px; border-radius: 10px; flex: none;
  border: 0; background: var(--ag-forest); color: #ffffff; font-size: 13.5px; font-weight: 780;
}
.ag-send:active { background: var(--ag-forest-hi); }
.ag-send:disabled { opacity: 0.55; cursor: wait; }

/* Live mode */
.ag-live-wrap { flex: 1; min-height: 0; display: flex; flex-direction: column; background: #ffffff; }
.ag-cam-stage { position: relative; flex: 0 0 44%; min-height: 150px; background: #111815; overflow: hidden; display: grid; place-items: center; }
.ag-cam-stage[data-sharing] video { object-fit: contain; }
.ag-cam-stage video, .ag-cam-stage img.ag-cam-poster { width: 100%; height: 100%; object-fit: cover; display: block; }
.ag-cam-empty { color: #c7d6cd; font-size: 13.5px; font-weight: 650; text-align: center; padding: 12px; }
.ag-cam-bar {
  height: 42px; flex: none; background: var(--ag-band); border-bottom: 1px solid #dde4e1;
  padding: 0 13px; display: flex; align-items: center; justify-content: space-between; gap: 8px;
}
.ag-cam-bar-l {
  display: flex; align-items: center; gap: 7px; font-size: 13.5px; font-weight: 760; color: #1a2923;
  min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.ag-cam-bar-l svg { color: var(--ag-forest); flex: none; }
.ag-live-sheet { flex: 1; min-height: 0; padding: 12px 13px 11px; display: flex; flex-direction: column; justify-content: space-between; gap: 10px; }
.ag-live-scroll { flex: 1; min-height: 0; overflow-y: auto; }
.ag-live-tag { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 820; color: var(--ag-em); text-transform: uppercase; letter-spacing: 0.055em; margin-bottom: 5px; }
.ag-live-text { font-size: 17px; font-weight: 700; line-height: 1.36; color: var(--ag-ink); }
.ag-live-you { font-size: 12.5px; color: var(--ag-muted); margin-bottom: 5px; }
.ag-live-btns { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 5px; flex: none; }
.ag-lbtn {
  height: 44px; border-radius: 11px; background: var(--ag-soft); border: 1px solid var(--ag-line);
  color: var(--ag-ink); font-size: 12.5px; font-weight: 760;
  display: inline-flex; align-items: center; justify-content: center; gap: 5px; padding: 0 6px; white-space: nowrap;
}
.ag-lbtn[aria-pressed="true"] { background: #dce8e2; border-color: var(--ag-forest); color: var(--ag-forest); }
.ag-lbtn.end { background: var(--ag-red); border-color: var(--ag-red); color: #ffffff; }

@media (max-width: 374px), (max-height: 670px) {
  .ag-head { padding: 6px 10px 7px; }
  .ag-title { font-size: 14.5px; }
  .ag-idle { padding: 3px 10px 8px; gap: 7px; }
  .ag-grid { gap: 6px; }
  .ag-qcard { padding: 7px 7px; gap: 7px; min-height: 54px; }
  .ag-qthumb { width: 36px; height: 36px; }
  .ag-qmeta strong { font-size: 12.2px; }
  .ag-qmeta small { font-size: 10.5px; }
  .ag-headline { font-size: 17.5px; }
  .ag-body { padding: 10px 10px; gap: 8px; }
  .ag-ord-card { padding: 8px 9px; gap: 7px; }
  .ag-ord-single .ag-prod-thumb { width: 58px; height: 58px; }
  .ag-prod-grid { gap: 5px; }
  .ag-prod-cap { font-size: 10px; }
  .ag-foot { padding: 6px 10px 8px; gap: 5px; }
  .ag-mini-chip { font-size: 10.8px; height: 28px; }
  .ag-cam-stage { flex-basis: 38%; min-height: 125px; }
  .ag-live-text { font-size: 15.5px; }
  .ag-lbtn { font-size: 12px; padding-inline: 3px; }
  .ag-lbtn svg { display: none; }
}
`;

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'html') node.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children) {
    if (c == null) continue;
    node.append(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

export function mountAskGabe({
  workflowBar = null,
  bottomOffset = 62,
  headerHeight = 53,
  endpoint = '/api/ask-gabe',
  ttsEndpoint = '/api/ask-gabe/tts',
  liveTokenEndpoint = '/api/ask-gabe/live-token',
  liveToolEndpoint = '/api/ask-gabe/live-tool',
  statusEndpoint = '/api/ask-gabe/status',
  assetBase = null,
} = {}) {
  const baseHref = assetBase
    ? (assetBase.endsWith('/') ? assetBase : `${assetBase}/`)
    : new URL('../', import.meta.url).href;
  const asset = (rel) => `${baseHref}${rel.replace(/^\/+/, '')}`;

  if (!document.getElementById('ag-panel-css')) {
    document.head.append(el('style', { id: 'ag-panel-css' }, CSS));
  }

  let mode = 'closed';
  let lastQuestion = '';
  let lastAnswer = '';
  // Follow-up memory (20 Dec 2026, Claude vgabe-preview): the last few questions and answers go with each new question,
  // so "and the backing?" still means the product just asked about. It starts fresh after 15 quiet minutes.
  const THREAD_MAX = 6;
  const THREAD_IDLE_MS = 15 * 60 * 1000;
  let thread = [];
  let threadAt = 0;
  let pendingImage = null;
  let busy = false;
  let audioEl = null;
  let audioUrl = null;
  let playingTts = false;
  let liveSession = null;
  let liveStartup = null;
  let liveSharing = false;
  let liveMuted = false;
  let liveCamOff = false;
  let liveCaptionGabe = 'Point the camera at any printer, part, or label and ask.';
  let liveCaptionYou = '';
  let liveBadgeText = 'Listening';
  let shopStatus = null;
  let prevCurrentTab = null;

  // Map of zero-PII structured orders (keyed by lowercased "#1190" / "1190" / "marketplace order 1")
  // Populated from GET /api/ask-gabe/status and POST /api/ask-gabe { orders }.
  const orderMap = new Map();
  function ingestOrders(listOrMap) {
    if (!listOrMap) return;
    const arr = Array.isArray(listOrMap) ? listOrMap : Object.values(listOrMap);
    for (const o of arr) {
      if (!o?.num) continue;
      const key = String(o.num).toLowerCase().trim();
      orderMap.set(key, o);
      const bare = key.replace(/^#/, '');
      if (bare) orderMap.set(bare, o);
    }
  }
  function lookupOrder(token) {
    const k = String(token || '').toLowerCase().trim();
    return orderMap.get(k) || orderMap.get(k.replace(/^#/, '')) || null;
  }

  const root = el('div', { class: 'ag-root', 'data-kb': '0' });
  root.style.setProperty('--ag-bottom', `${bottomOffset}px`);
  root.style.setProperty('--ag-top', `${headerHeight}px`);

  const fileInput = el('input', {
    type: 'file', accept: 'image/*', capture: 'environment', hidden: true,
    'aria-label': 'Take shop photo',
  });

  // Closed entry: Spot 1 (#workflow bottom tab)
  let navTab = null;
  let floatPill = null;
  const wf = workflowBar || document.getElementById('workflow');
  if (wf && !wf.querySelector('.tab-gabe')) {
    navTab = el('button', {
      type: 'button',
      class: 'tab tab-gabe',
      'aria-haspopup': 'dialog',
      'aria-expanded': 'false',
      'aria-current': 'false',
      html: `${cozyLogoSvg(16)}<span class="word">Gabe</span>`,
    });
    navTab.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (mode === 'closed') open('idle');
      else close();
    });
    wf.append(navTab);

    wf.addEventListener('click', (ev) => {
      const btn = ev.target?.closest?.('button.tab');
      if (btn && btn !== navTab && mode !== 'closed') {
        prevCurrentTab = btn;
        close({ restoreTab: false });
      }
    }, true);
  } else {
    floatPill = el('button', {
      type: 'button',
      class: 'ag-float-pill',
      'aria-label': 'Open Ask Gabe',
      html: `<span class="ag-float-pill-ico">${cozyLogoSvg(15)}</span><span>Ask Gabe</span>`,
    });
    floatPill.addEventListener('click', () => open('idle'));
    root.append(floatPill);
  }

  const sheet = el('section', {
    class: 'ag-sheet',
    role: 'dialog',
    'aria-label': 'Ask Gabe shop assistant',
    'data-mode': 'idle',
    hidden: true,
  });

  const grab = el('div', { class: 'ag-grab', 'aria-hidden': 'true' });

  const statusPill = el('span', { class: 'ag-status-pill', html: '<i class="ag-dot"></i>Live shop &amp; Drive' });
  const chatSegBtn = el('button', { type: 'button', 'aria-pressed': 'true' }, 'Chat');
  const liveSegBtn = el('button', { type: 'button', 'aria-pressed': 'false' }, 'Live');
  const closeBtn = el('button', { type: 'button', class: 'ag-close', 'aria-label': 'Close Ask Gabe', html: ICONS.close });

  const head = el('div', { class: 'ag-head' },
    el('div', { class: 'ag-id' },
      el('span', { class: 'ag-avatar', html: cozyLogoSvg(18) }),
      el('div', { class: 'ag-id-text' },
        el('div', { class: 'ag-title' }, 'Ask Gabe'),
        statusPill
      )
    ),
    el('div', { class: 'ag-head-r' },
      el('div', { class: 'ag-seg', role: 'group', 'aria-label': 'Ask Gabe mode' }, chatSegBtn, liveSegBtn),
      closeBtn
    )
  );

  const idleWrap = el('div', { class: 'ag-idle' });
  const qCardSubs = {};
  const qGrid = el('div', { class: 'ag-grid' },
    ...QUICK_QUESTIONS.map((q) => {
      const sub = el('small', { html: `<i class="ag-dot"></i>${escapeHtml(q.fallbackSub)}` });
      qCardSubs[q.id] = sub;
      const btn = el('button', { type: 'button', class: 'ag-qcard' },
        el('span', { class: 'ag-qthumb' }, el('img', { src: asset(q.img), alt: '' })),
        el('span', { class: 'ag-qmeta' }, el('strong', {}, q.label), sub)
      );
      btn.addEventListener('click', () => ask(q.question));
      return btn;
    })
  );
  idleWrap.append(qGrid);

  const bodyWrap = el('div', { class: 'ag-body', hidden: true });

  const liveVideo = el('video', { autoplay: true, muted: true, playsinline: true });
  const livePoster = el('img', { class: 'ag-cam-poster', alt: 'Shop camera preview', hidden: true });
  const liveCamEmpty = el('div', { class: 'ag-cam-empty', hidden: true }, 'Starting rear camera…');
  const liveCamStage = el('div', { class: 'ag-cam-stage' }, liveVideo, livePoster, liveCamEmpty);
  const liveCamPill = el('span', { class: 'ag-status-pill', html: '<i class="ag-dot"></i>Listening' });
  const liveSource = el('span', {}, 'Rear camera');
  const liveCamBar = el('div', { class: 'ag-cam-bar' },
    el('span', { class: 'ag-cam-bar-l' }, liveSource),
    liveCamPill
  );
  const liveTagEl = el('div', { class: 'ag-live-tag', html: `${ICONS.wave}<span>Gemini 4 Live · Puck voice</span>` });
  const liveYouEl = el('div', { class: 'ag-live-you', hidden: true });
  const liveTextEl = el('div', { class: 'ag-live-text' }, liveCaptionGabe);
  const muteBtn = el('button', { type: 'button', class: 'ag-lbtn', 'aria-pressed': 'false', html: `${ICONS.mute}<span>Mute</span>` });
  const camToggleBtn = el('button', { type: 'button', class: 'ag-lbtn', 'aria-pressed': 'false', html: `${ICONS.cam}<span>Cam off</span>` });
  const shareBtn = el('button', {type: 'button', class: 'ag-lbtn', 'aria-pressed': 'false', disabled: true}, 'Share screen');
  const endLiveBtn = el('button', { type: 'button', class: 'ag-lbtn end' }, 'End Live');
  const liveWrap = el('div', { class: 'ag-live-wrap', hidden: true },
    liveCamStage,
    liveCamBar,
    el('div', { class: 'ag-live-sheet' },
      el('div', { class: 'ag-live-scroll' }, liveTagEl, liveYouEl, liveTextEl),
      el('div', { class: 'ag-live-btns' }, muteBtn, camToggleBtn, shareBtn, endLiveBtn)
    )
  );

  const miniChips = el('div', { class: 'ag-mini-chips', hidden: true },
    ...QUICK_QUESTIONS.map((q) => {
      const c = el('button', { type: 'button', class: 'ag-mini-chip' }, q.compact);
      c.addEventListener('click', () => ask(q.question));
      return c;
    })
  );
  const snapBar = el('div', { class: 'ag-snap-bar', hidden: true });
  const camBtn = el('button', { type: 'button', class: 'ag-ico-btn', 'aria-label': 'Point camera and ask', title: 'Point camera', html: ICONS.cam });
  const input = el('input', {
    type: 'text', class: 'ag-input', placeholder: 'Ask Gabe anything...',
    autocomplete: 'off', enterkeyhint: 'send', 'aria-label': 'Ask Gabe a question',
  });
  const micBtn = el('button', { type: 'button', class: 'ag-ico-btn', 'aria-label': 'Hold to talk', title: 'Hold to talk', html: ICONS.mic });
  // type 'submit' (20 Dec 2026, Claude vgabe-preview): it was type 'button', so tapping Ask never submitted the form and
  // only the keyboard's Enter key sent a question (Anthony, 20 Dec 2026: pressing Ask "doesn't send at all").
  const sendBtn = el('button', { type: 'submit', class: 'ag-send' }, 'Ask');
  const composer = el('form', { class: 'ag-composer' }, camBtn, input, micBtn, sendBtn);
  const foot = el('div', { class: 'ag-foot' }, miniChips, snapBar, composer);

  sheet.append(grab, head, idleWrap, bodyWrap, liveWrap, foot);
  root.append(sheet, fileInput);
  document.body.append(root);

  function measureOffsets() {
    const wfEl = wf || document.getElementById('workflow');
    const hdrEl = document.querySelector('#workshop > .header, header.header');
    const b = Math.round(wfEl?.getBoundingClientRect?.().height || bottomOffset);
    const t = Math.round(hdrEl?.getBoundingClientRect?.().height || headerHeight);
    root.style.setProperty('--ag-bottom', `${b}px`);
    root.style.setProperty('--ag-top', `${t}px`);
  }

  function applyViewport() {
    measureOffsets();
    const vv = window.visualViewport;
    if (!vv) {
      root.style.top = '0px';
      root.style.height = '100dvh';
      root.setAttribute('data-kb', '0');
      return;
    }
    const kbHeight = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    const kbOpen = kbHeight > 85 || (document.activeElement === input && vv.height < window.innerHeight - 60);
    root.style.top = `${Math.round(vv.offsetTop)}px`;
    root.style.height = `${Math.round(vv.height)}px`;
    root.setAttribute('data-kb', kbOpen ? '1' : '0');
  }
  window.visualViewport?.addEventListener('resize', applyViewport);
  window.visualViewport?.addEventListener('scroll', applyViewport);
  window.addEventListener('resize', applyViewport);
  input.addEventListener('focus', () => setTimeout(applyViewport, 60));
  input.addEventListener('blur', () => setTimeout(applyViewport, 120));

  async function refreshStatus() {
    try {
      const res = await fetch(statusEndpoint, { credentials: 'same-origin', cache: 'no-store' });
      if (!res.ok) return;
      const st = await res.json();
      applyShopStatus(st);
    } catch { /* silent fallback */ }
  }

  function applyShopStatus(st) {
    if (!st || typeof st !== 'object') return;
    shopStatus = st;
    if (st.orders) ingestOrders(st.orders);
    const c = st.counts || {};
    const drv = st.drive || {};
    if (st.ok) {
      const filesTxt = drv.totalFiles ? ` · ${drv.totalFiles} Drive` : '';
      statusPill.setAttribute('data-tone', st.stale ? 'warn' : 'ok');
      statusPill.innerHTML = `<i class="ag-dot ${st.stale ? 'amber' : ''}"></i>Live shop${filesTxt}`;
      if (qCardSubs.orders) qCardSubs.orders.innerHTML = `<i class="ag-dot"></i>${c.open ?? 0} open`;
      if (qCardSubs.today) {
        const due = c.shipToday ?? 0;
        const late = c.late ?? 0;
        qCardSubs.today.innerHTML = `<i class="ag-dot ${due || late ? 'amber' : ''}"></i>${due} due${late ? ` · ${late} late` : ''}`;
      }
      if (qCardSubs.labels) {
        const need = c.unlabelled ?? 0;
        qCardSubs.labels.innerHTML = `<i class="ag-dot ${need ? 'amber' : ''}"></i>${need} waiting`;
      }
      if (qCardSubs.printing) {
        const active = c.sweatshopPrinting ?? 0;
        const total = c.sweatshopTotal ?? 7;
        qCardSubs.printing.innerHTML = `<i class="ag-dot"></i>${active} of ${total} active`;
      }
    } else if (drv.totalFiles) {
      statusPill.setAttribute('data-tone', 'warn');
      statusPill.innerHTML = `<i class="ag-dot amber"></i>Hub locked · ${drv.totalFiles} Drive`;
    }
  }

  function stopAudio() {
    playingTts = false;
    if (audioEl) { try { audioEl.pause(); audioEl.currentTime = 0; } catch {} audioEl = null; }
    if (audioUrl) { try { URL.revokeObjectURL(audioUrl); } catch {} audioUrl = null; }
    try { window.speechSynthesis?.cancel(); } catch {}
    const btn = bodyWrap.querySelector('.ag-listen');
    if (btn) { btn.setAttribute('data-playing', '0'); btn.innerHTML = `${ICONS.vol} Listen`; }
  }

  async function speak(text, listenBtn) {
    if (!text) return;
    if (playingTts) { stopAudio(); return; }
    stopAudio();
    playingTts = true;
    if (listenBtn) { listenBtn.setAttribute('data-playing', '1'); listenBtn.innerHTML = `${ICONS.stop} Stop`; }
    try {
      const res = await fetch(ttsEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text.slice(0, 680) }),
      });
      if (!res.ok) throw new Error('tts');
      const blob = await res.blob();
      if (!playingTts) return;
      audioUrl = URL.createObjectURL(blob);
      audioEl = new Audio(audioUrl);
      audioEl.onended = () => stopAudio();
      audioEl.onerror = () => stopAudio();
      await audioEl.play();
    } catch {
      if (!playingTts) return;
      if ('speechSynthesis' in window) {
        const u = new SpeechSynthesisUtterance(text.replace(/Question for Gabe:[\s\S]*$/i, '').slice(0, 500));
        u.onend = () => stopAudio();
        u.onerror = () => stopAudio();
        window.speechSynthesis.speak(u);
      } else {
        stopAudio();
      }
    }
  }

  // --- Printer card renderer (Printers C thumbnails + circular logos) ---
  function matchPrinterKey(line) {
    const m = line.match(/^(Vampire|Werewolf|Bones|Hawk|Titan-1|Titan-2|Titan-4|Godzilla-2)\b/i);
    return m ? m[1].toLowerCase() : null;
  }

  function renderPrinterCard(line, key) {
    const meta = PRINTER_MEDIA[key];
    const parts = line.split(/\s*·\s*/);
    const name = parts[0] || key;
    const rest = parts.slice(1).join(' · ') || 'Status unknown';
    const pctMatch = rest.match(/(\d{1,3})%/);
    const isPrinting = /printing|running|preparing/i.test(rest);
    const isError = /fail|error|pause/i.test(rest);
    const pillClass = isError ? 'red' : isPrinting ? 'green' : 'slate';
    const dotClass = isError ? 'red' : isPrinting ? '' : 'slate';
    const pillLabel = pctMatch ? `${pctMatch[1]}%` : isPrinting ? 'Printing' : isError ? 'Attention' : /idle|ready|finish/i.test(rest) ? 'Ready' : 'Status';
    const subParts = parts.slice(1).filter((p) => !/^(printing|running|idle|ready)\s*\d*%?$/i.test(p.trim()));
    const subtitle = `${meta.model} · ${subParts.length ? subParts.join(' · ') : rest}`;

    const art = el('div', { class: 'ag-item-art' },
      el('img', { class: 'ag-dev', src: asset(meta.device), alt: name }),
      meta.mark ? el('img', { class: `ag-mark${meta.darkMark ? ' dark' : ''}`, src: asset(meta.mark), alt: '' }) : null
    );
    return el('div', { class: 'ag-item-card' },
      art,
      el('div', { class: 'ag-item-main' }, el('strong', {}, name), el('small', {}, subtitle)),
      el('span', { class: `ag-pill ${pillClass}`, html: `<i class="ag-dot ${dotClass}"></i>${escapeHtml(pillLabel)}` })
    );
  }

  // --- Visual Order Pick-List Card (Actual Product Photos + Yellow Bottom-Right [×N] Qty Badge) ---
  function buildProductThumb(item) {
    const qty = Math.max(1, Number(item.qty) || 1);
    const wrap = el('div', { class: 'ag-prod-thumb' });
    const img = el('img', {
      alt: item.title || 'Product',
      draggable: 'false',
      decoding: 'async',
      referrerpolicy: 'no-referrer',
    });
    const fallbackSrc = asset('assets/art/assembled-photo.webp');
    img.addEventListener('error', () => {
      if (img.src !== fallbackSrc) {
        img.src = fallbackSrc;
        img.classList.add('contain');
      }
    }, { once: true });
    if (item.photo && /^https:\/\//.test(item.photo)) {
      img.src = item.photo;
    } else {
      img.src = fallbackSrc;
      img.classList.add('contain');
    }
    const badge = el('span', {
      class: 'ag-qty-badge',
      'data-multi': qty > 1 ? '1' : '0',
      'aria-label': `Quantity ${qty}`,
    }, qty > 1 ? `×${qty}` : '1');
    wrap.append(img, badge);
    return wrap;
  }

  function parseFallbackItemsFromLine(parts) {
    const rawItems = parts.slice(1).filter((p) => !/^(Etsy|Shopify|TikTok|Marketplace|label\s+(yes|no)|no label|has label|.*ship by.*)$/i.test(p.trim())).join('; ');
    const chunks = rawItems.split(/\s*;\s*/).filter(Boolean);
    if (!chunks.length) return [{ qty: 1, title: parts.slice(1).join(' · ') || 'Order item', variant: '', photo: null }];
    return chunks.map((c) => {
      const m = c.match(/^(.*?)\s*[x×](\d+)\s*$/i);
      return { qty: m ? Number(m[2]) : 1, title: (m ? m[1] : c).trim(), variant: '', photo: null };
    });
  }

  function renderOrderCard(line, { startExpanded = false, forceLate = false } = {}) {
    const parts = line.split(/\s*·\s*/);
    const rawNum = parts[0] || 'Order';
    const numMatch = rawNum.match(/(#\d+|Marketplace order \d+|ow-\d+)/i);
    const numKey = numMatch ? numMatch[1] : rawNum;
    const structured = lookupOrder(numKey);

    const fullLower = line.toLowerCase();
    const channel = structured?.channel || (parts.find((p) => /^(Etsy|Shopify|TikTok|Marketplace)$/i.test(p.trim())) || '');
    const when = forceLate ? 'late' : (structured?.when || (/\blate\b/i.test(fullLower) ? 'late' : /\btoday\b/i.test(fullLower) ? 'today' : 'later'));
    const hasLabel = structured ? structured.label === 'yes' : /\blabel\s+yes\b|\bhas label\b|\blabel ok\b/i.test(fullLower);
    const items = structured?.items?.length ? structured.items : parseFallbackItemsFromLine(parts);
    const totalPcs = items.reduce((s, it) => s + (Number(it.qty) || 1), 0);

    const card = el('article', { class: 'ag-ord-card', 'data-when': when, 'data-order': numKey });
    let expanded = Boolean(startExpanded);

    function draw() {
      card.innerHTML = '';
      // Header bar
      const metaParts = [channel];
      if (items.length > 1) metaParts.push(`${items.length} products · ${totalPcs} pcs`);
      else if (structured?.shipByLabel && when !== 'today' && when !== 'late') metaParts.push(structured.shipByLabel);

      const pills = el('div', { class: 'ag-ord-pills' });
      if (when === 'late') pills.append(el('span', { class: 'ag-pill red' }, 'Late'));
      else if (when === 'today') pills.append(el('span', { class: 'ag-pill green' }, 'Today'));
      pills.append(el('span', { class: `ag-pill ${hasLabel ? 'green' : 'amber'}` }, hasLabel ? 'Label OK' : 'No label'));

      card.append(
        el('div', { class: 'ag-ord-head' },
          el('div', { class: 'ag-ord-id' },
            el('strong', {}, structured?.num || numKey),
            metaParts.filter(Boolean).length ? el('span', {}, metaParts.filter(Boolean).join(' · ')) : null
          ),
          pills
        )
      );

      // Case 1: Single product -> sleek horizontal photo + details row
      if (items.length === 1) {
        const it = items[0];
        card.append(
          el('div', { class: 'ag-ord-single' },
            buildProductThumb(it),
            el('div', { class: 'ag-ord-single-info' },
              el('strong', {}, it.title),
              it.variant ? el('small', {}, it.variant) : (structured?.shipByLabel ? el('small', {}, `Ship by ${structured.shipByLabel}`) : null)
            )
          )
        );
        return;
      }

      // Case 2 (2–4 products) & Case 3 (5+ products with "+N more" 4th tile -> tap to expand)
      const grid = el('div', { class: 'ag-prod-grid' });
      const collapse = !expanded && items.length > 4;
      const shown = collapse ? items.slice(0, 3) : items;

      for (const it of shown) {
        grid.append(
          el('div', { class: 'ag-prod-tile', title: `${it.qty}× ${it.title}${it.variant ? ` (${it.variant})` : ''}` },
            buildProductThumb(it),
            el('span', { class: 'ag-prod-cap' }, it.title)
          )
        );
      }

      if (collapse) {
        const hiddenCount = items.length - 3;
        const nextItem = items[3];
        const moreBtn = el('button', {
          type: 'button',
          class: 'ag-more-tile',
          'aria-label': `Show ${hiddenCount} more products in order ${structured?.num || numKey}`,
        },
          nextItem?.photo && /^https:\/\//.test(nextItem.photo)
            ? el('img', { src: nextItem.photo, alt: '', referrerpolicy: 'no-referrer' })
            : null,
          el('div', { class: 'ag-more-overlay' },
            el('b', {}, `+${hiddenCount}`),
            el('small', {}, `All ${items.length}`)
          )
        );
        moreBtn.addEventListener('click', () => { expanded = true; draw(); });
        grid.append(
          el('div', { class: 'ag-prod-tile' },
            moreBtn,
            el('span', { class: 'ag-prod-cap', style: 'color:#1d4e3e;font-weight:780' }, 'Tap to view')
          )
        );
      }
      card.append(grid);
      if (expanded && items.length > 4) {
        const lessBtn = el('button', { type: 'button', class: 'ag-ord-less' }, `Show less (${items.length} products)`);
        lessBtn.addEventListener('click', () => { expanded = false; draw(); });
        card.append(lessBtn);
      }
    }

    draw();
    return card;
  }

  function renderAnswerView(question, answer, { error = null, loading = false, autoSpeak = false, expandOrder = null } = {}) {
    bodyWrap.innerHTML = '';
    if (question) {
      bodyWrap.append(el('div', { class: 'ag-eyebrow' }, `You asked · ${question}`));
    }
    if (loading) {
      bodyWrap.append(el('div', { class: 'ag-thinking' }, el('span', { class: 'ag-spinner' }), 'Checking shop data & Gabe’s notes…'));
      return;
    }
    if (error) {
      bodyWrap.append(el('div', { class: 'ag-err' }, error));
      return;
    }

    const lines = String(answer || '').split('\n').map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return;

    let headline = lines[0];
    let rest = lines.slice(1);
    if (rest.length === 0 && headline.length > 95) {
      const sm = headline.match(/^(.+?[.!?])\s+(.+)$/);
      if (sm && sm[1].length >= 18) {
        headline = sm[1];
        rest = [sm[2]];
      }
    }
    const listenBtn = el('button', { type: 'button', class: 'ag-listen', 'data-playing': '0', html: `${ICONS.vol} Listen` });
    listenBtn.addEventListener('click', () => speak(answer, listenBtn));

    bodyWrap.append(
      el('div', { class: 'ag-ans-top' },
        el('div', { class: 'ag-headline' }, headline),
        listenBtn
      )
    );

    const listWrap = el('div', { class: 'ag-rows' });
    for (const line of rest) {
      if (/^Question for Gabe:/i.test(line)) {
        const qText = line.replace(/^Question for Gabe:\s*/i, '');
        listWrap.append(el('div', { class: 'ag-callout', html: `<b>Question for Gabe:</b> ${escapeHtml(qText)}` }));
        continue;
      }
      if (/^(Other printers|Sweatshop printers|Open work|Replacements|Ready to print|Late|Ships today)/i.test(line) && line.endsWith(':')) {
        listWrap.append(el('div', { class: 'ag-sec-lbl' }, line.replace(/:$/, '')));
        continue;
      }
      const pKey = matchPrinterKey(line);
      if (pKey && line.includes('·')) {
        listWrap.append(renderPrinterCard(line, pKey));
        continue;
      }
      if (/^(?:Late:\s*|\d+\.\s*)?(#\d+|Marketplace order \d+|ow-\d+)/i.test(line) && line.includes('·')) {
        const wasLate = /^Late:\s*/i.test(line);
        const cleanedLine = line.replace(/^(?:Late:\s*|\d+\.\s*)/i, '');
        const shouldExpand = Boolean(expandOrder && cleanedLine.toLowerCase().includes(String(expandOrder).toLowerCase()));
        listWrap.append(renderOrderCard(cleanedLine, { startExpanded: shouldExpand, forceLate: wasLate }));
        continue;
      }
      const stepMatch = line.match(/^(\d+)\.\s+(.*)$/);
      if (stepMatch) {
        listWrap.append(el('div', { class: 'ag-step' },
          el('span', { class: 'ag-step-num' }, stepMatch[1]),
          el('span', {}, stepMatch[2])
        ));
        continue;
      }
      if (/^(CONFLICT|UNCLEAR|REVIEW ONLY|NOT OK)\b/i.test(line)) {
        listWrap.append(el('div', { class: 'ag-callout' }, line));
        continue;
      }
      listWrap.append(el('p', { class: 'ag-prose' }, line));
    }
    if (listWrap.childNodes.length) bodyWrap.append(listWrap);
    bodyWrap.scrollTop = 0;

    if (autoSpeak) speak(answer, listenBtn);
  }

  function setMode(next) {
    mode = next;
    const isOpen = next !== 'closed';
    sheet.hidden = !isOpen;
    if (floatPill) floatPill.hidden = isOpen;

    if (navTab) {
      navTab.setAttribute('aria-expanded', String(isOpen));
      navTab.setAttribute('aria-current', String(isOpen));
    }

    if (isOpen) {
      sheet.setAttribute('data-mode', next);
      idleWrap.hidden = next !== 'idle';
      bodyWrap.hidden = next !== 'answer';
      liveWrap.hidden = next !== 'live';
      foot.hidden = next === 'live';
      miniChips.hidden = next !== 'answer';
      chatSegBtn.setAttribute('aria-pressed', String(next !== 'live'));
      liveSegBtn.setAttribute('aria-pressed', String(next === 'live'));
      input.placeholder = next === 'answer' ? 'Ask a follow-up...' : 'Ask Gabe anything...';
      applyViewport();
    }
  }

  function open(target = null) {
    if (navTab && wf && mode === 'closed') {
      const cur = wf.querySelector('.tab[aria-current="true"]:not(.tab-gabe)');
      if (cur) {
        prevCurrentTab = cur;
        cur.setAttribute('aria-current', 'false');
      }
    }
    const next = target || (lastAnswer ? 'answer' : 'idle');
    setMode(next);
    if (!shopStatus) refreshStatus();
  }

  function stopLive() {
    liveStartup?.abort();
    liveStartup = null;
    liveSession?.stop();
    liveSession = null;
  }

  function close({ restoreTab = true } = {}) {
    stopAudio();
    stopLive();
    root.setAttribute('data-kb', '0');
    input.blur();
    setMode('closed');
    if (restoreTab && prevCurrentTab && navTab) {
      prevCurrentTab.setAttribute('aria-current', 'true');
    }
  }

  function renderSnapBar() {
    snapBar.innerHTML = '';
    if (!pendingImage) { snapBar.hidden = true; return; }
    snapBar.hidden = false;
    const clear = el('button', { type: 'button' }, 'Remove');
    clear.addEventListener('click', () => { pendingImage = null; renderSnapBar(); });
    snapBar.append(el('img', { src: pendingImage, alt: 'Shop photo' }), el('span', {}, 'Photo ready to send'), clear);
  }

  async function ask(questionText, { image = null, autoSpeak = false } = {}) {
    if (busy) return;
    const q = String(questionText ?? '').trim();
    const img = image || pendingImage;
    if (!q && !img) return;
    stopAudio();
    stopLive();
    busy = true;
    sendBtn.disabled = true;
    lastQuestion = q || 'What is this and is it OK?';
    pendingImage = null;
    renderSnapBar();
    input.value = '';
    setMode('answer');
    renderAnswerView(lastQuestion, '', { loading: true });
    if (Date.now() - threadAt > THREAD_IDLE_MS) thread = [];

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q, ...(img ? { image: img } : {}), ...(thread.length ? { history: thread } : {}) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.answer) {
        throw new Error(data.error || 'Gabe is not answering right now. Try again.');
      }
      if (data.orders) ingestOrders(data.orders);
      lastAnswer = data.answer;
      thread = [...thread, { q: lastQuestion.slice(0, 500), a: String(lastAnswer).slice(0, 1200) }].slice(-THREAD_MAX);
      threadAt = Date.now();
      renderAnswerView(lastQuestion, lastAnswer, { autoSpeak });
    } catch (err) {
      renderAnswerView(lastQuestion, '', { error: err.message || 'Could not reach Ask Gabe.' });
    } finally {
      busy = false;
      sendBtn.disabled = false;
    }
  }

  composer.addEventListener('submit', (ev) => { ev.preventDefault(); ask(input.value); });

  camBtn.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    try {
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, 900 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(bmp.width * scale));
      c.height = Math.max(1, Math.round(bmp.height * scale));
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      bmp.close?.();
      const jpeg = c.toDataURL('image/jpeg', 0.8);
      if (input.value.trim()) ask(input.value.trim(), { image: jpeg });
      else ask('What is this and is it OK?', { image: jpeg });
    } catch {
      renderAnswerView('Camera check', '', { error: 'Could not read that photo. Try again.' });
      setMode('answer');
    }
  });

  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recog = null;
  let heardText = '';
  function startHoldMic() {
    if (!SR) {
      setMode('answer');
      renderAnswerView('Voice input', '', { error: 'Voice dictation is not available in this browser. Type your question or tap Live.' });
      return;
    }
    stopAudio();
    heardText = '';
    recog = new SR();
    recog.lang = 'en-US';
    recog.interimResults = true;
    recog.continuous = false;
    micBtn.setAttribute('data-listening', '1');
    input.placeholder = 'Listening... release to send';
    recog.onresult = (e) => {
      heardText = Array.from(e.results).map((r) => r[0]?.transcript || '').join(' ').trim();
      if (heardText) input.value = heardText;
    };
    recog.onerror = () => stopHoldMic(false);
    recog.onend = () => stopHoldMic(true);
    try { recog.start(); } catch { stopHoldMic(false); }
  }
  function stopHoldMic(shouldSend) {
    micBtn.setAttribute('data-listening', '0');
    input.placeholder = mode === 'answer' ? 'Ask a follow-up...' : 'Ask Gabe anything...';
    const r = recog;
    recog = null;
    if (r) { try { r.stop(); } catch {} }
    if (shouldSend && heardText) {
      const spoken = heardText;
      heardText = '';
      ask(spoken, { autoSpeak: true });
    }
  }
  micBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); startHoldMic(); });
  micBtn.addEventListener('pointerup', () => stopHoldMic(true));
  micBtn.addEventListener('pointercancel', () => stopHoldMic(false));

  function updateLiveUI() {
    liveCamPill.innerHTML = `<i class="ag-dot ${liveMuted ? 'amber' : ''}"></i>${escapeHtml(liveBadgeText)}`;
    liveTextEl.textContent = liveCaptionGabe;
    if (liveCaptionYou) { liveYouEl.hidden = false; liveYouEl.textContent = `You: ${liveCaptionYou}`; }
    else liveYouEl.hidden = true;
    muteBtn.setAttribute('aria-pressed', String(liveMuted));
    muteBtn.innerHTML = `${ICONS.mute}<span>${liveMuted ? 'Unmute' : 'Mute'}</span>`;
    camToggleBtn.disabled = liveSharing;
    shareBtn.setAttribute('aria-pressed', String(liveSharing));
    shareBtn.textContent = liveSharing ? 'Stop share' : 'Share screen';
    camToggleBtn.setAttribute('aria-pressed', String(liveCamOff));
    camToggleBtn.innerHTML = `${ICONS.cam}<span>${liveCamOff ? 'Cam on' : 'Cam off'}</span>`;
  }

  async function enterLive() {
    stopAudio();
    stopLive();
    const startup = new AbortController();
    liveStartup = startup;
    liveSharing = false;
    shareBtn.disabled = true;
    liveMuted = false;
    liveCamOff = false;
    liveBadgeText = 'Starting…';
    liveCaptionGabe = 'Connecting to Gabe Live…';
    liveCaptionYou = '';
    livePoster.hidden = true;
    liveVideo.hidden = false;
    liveCamEmpty.hidden = false;
    liveCamEmpty.textContent = 'Starting rear camera…';
    setMode('live');
    updateLiveUI();

    try {
      const session = await startLive({
        signal: startup.signal,
        tokenEndpoint: liveTokenEndpoint,
        toolEndpoint: liveToolEndpoint,
        videoEl: liveVideo,
        onState: (s) => {
          if (s === 'live') { liveBadgeText = 'Listening'; shareBtn.disabled = false; }
          else if (s === 'starting') liveBadgeText = 'Connecting';
          else if (s === 'stopped') { liveBadgeText = 'Paused'; shareBtn.disabled = true; liveSharing = false; }
          updateLiveUI();
        },
        onMedia: ({camera, screen}) => {
          if (screen !== liveSharing) {
            liveCaptionGabe = screen ? 'I can see your screen. Tell me what you’re working on.' :
              camera ? 'Back on your camera. Point it at what you want to show me.' : 'Screen sharing ended. Voice is still on.';
          }
          liveSharing = screen;
          liveCamStage.toggleAttribute('data-sharing', screen);
          liveSource.textContent = screen ? 'Sharing screen' : camera ? 'Rear camera' : 'Voice only';
          liveVideo.hidden = !(camera || screen);
          liveCamEmpty.hidden = camera || screen;
          liveCamEmpty.textContent = liveCamOff ? 'Camera paused (voice still on)' : 'Voice only';
          updateLiveUI();
        },
        onCaption: (kind, text) => {
          if (kind === 'you') liveCaptionYou = text;
          else if (kind === 'gabe') { liveBadgeText = 'Speaking'; liveCaptionGabe = text; }
          else if (kind === 'tool') { liveBadgeText = 'Checking shop'; if (text) liveCaptionGabe = text; }
          else if (kind === 'thinking') { liveBadgeText = 'Thinking'; }
          else if (kind === 'status' && text) liveCaptionGabe = text;
          else if (kind === 'err' && text) { liveBadgeText = 'Error'; liveCaptionGabe = text; }
          else if (kind === 'turn') liveBadgeText = liveMuted ? 'Muted' : 'Listening';
          updateLiveUI();
        },
      });
      if (startup.signal.aborted) session.stop();
      else liveSession = session;
    } catch (err) {
      if (startup.signal.aborted) return;
      liveBadgeText = 'Offline';
      liveCaptionGabe = err.message || 'Live is not available right now. Use Chat or Hold to talk.';
      liveCamEmpty.hidden = false;
      liveCamEmpty.textContent = 'Camera off';
      updateLiveUI();
    }
  }

  function exitLiveToChat() {
    stopLive();
    setMode(lastAnswer ? 'answer' : 'idle');
  }

  chatSegBtn.addEventListener('click', () => { if (mode === 'live') exitLiveToChat(); });
  liveSegBtn.addEventListener('click', () => { if (mode !== 'live') enterLive(); });
  muteBtn.addEventListener('click', () => {
    liveMuted = !liveMuted;
    liveBadgeText = liveMuted ? 'Muted' : 'Listening';
    liveSession?.setMuted?.(liveMuted);
    updateLiveUI();
  });
  camToggleBtn.addEventListener('click', () => {
    liveCamOff = !liveCamOff;
    liveSession?.setCameraPaused?.(liveCamOff);
    updateLiveUI();
  });
  shareBtn.addEventListener('click', async () => {
    if (!liveSession?.running) return;
    if (liveSharing) { liveSession.stopSharing(); return; }
    if (typeof navigator.mediaDevices?.getDisplayMedia !== 'function') {
      liveCaptionGabe = 'Screen sharing needs a supported desktop browser. You can still use the camera here.';
      updateLiveUI();
      return;
    }
    shareBtn.disabled = true;
    const session = liveSession;
    try { await session.shareScreen(); }
    catch (error) {
      if (liveSession !== session) return;
      liveCaptionGabe = error.name === 'NotAllowedError' ? 'Screen sharing canceled.' : 'Could not share that screen. Try another tab or window.';
      updateLiveUI();
    } finally {
      if (liveSession === session && session.running) shareBtn.disabled = false;
    }
  });
  window.addEventListener('pagehide', stopLive);
  endLiveBtn.addEventListener('click', exitLiveToChat);
  closeBtn.addEventListener('click', () => close());
  window.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && mode !== 'closed') close(); });

  return {
    open,
    close,
    ask,
    enterLive,
    applyShopStatus,
    ingestOrders,
    applyViewport,
    setPreviewAnswer(q, a, opts = {}) {
      lastQuestion = q;
      lastAnswer = a;
      open('answer');
      renderAnswerView(q, a, opts);
    },
    setPreviewLive({ posterSrc = null, caption = '', badge = 'Listening', you = '' } = {}) {
      open('live');
      if (posterSrc) {
        livePoster.src = posterSrc;
        livePoster.hidden = false;
        liveVideo.hidden = true;
        liveCamEmpty.hidden = true;
      }
      liveBadgeText = badge;
      liveCaptionGabe = caption || liveCaptionGabe;
      liveCaptionYou = you;
      updateLiveUI();
    },
    setPreviewKeyboard(kbHeight = 300) {
      if (mode === 'closed') open('answer');
      root.style.top = '0px';
      root.style.height = `${Math.max(260, window.innerHeight - kbHeight)}px`;
      root.setAttribute('data-kb', '1');
      input.value = 'Where is the thick glue?';
    },
    get mode() { return mode; },
    root,
    sheet,
    tab: navTab,
  };
}
