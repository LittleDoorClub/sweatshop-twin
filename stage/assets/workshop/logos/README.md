# Printer name logos

Each of Gabe's printers carries its own 3D-printed name logo on the front of the print head.
Gabe has the files (Anthony, 19 Dec 2026: Whale can send them).
Anthony, 19 Dec 2026 (summary): Gabe says he has to reslice the logos, so there are no ready logo files; use whichever models in Gabe's Drive look most like the logos in the pictures.
So for now `vampire`, `werewolf` and `bones` use the closest matches from Gabe's Maya Sweatshop Drive folder, each marked "closest match until Gabe reslices" in `logos.json` (`note`).
No match was found for Hawk, Titan-1, Titan-2 or Godzilla-2, so they show no logo yet. Source copies: `gabe-files/2026-12-19_maya-sweatshop/logo-closest-matches/` in the build folder.

To add one: save the model as `<printer id>.glb` (meters or millimeters; it is scaled to `sizeMm`, default 24 mm) and a
square picture `<printer id>.png`, then list it in `logos.json`:

```json
{"vampire": {"model": "vampire.glb", "image": "vampire.png", "sizeMm": 30, "color": "#1b1b1b"}}
```

Printer ids: godzilla-2, titan-1, titan-2, werewolf, vampire, bones, hawk.
Optional: `front` (`x`, `y` or `z`: the model's axis that faces out, when its thinnest side is not the front), `note`, and `across` and `up` (0 to 1) move the logo across and up the front of the print head (default 0.22 and 0.78).
The phone-link host does not serve .glb files, so there a logo model works once it is uploaded as a stored file and listed in `b19/asset-map.js`.
