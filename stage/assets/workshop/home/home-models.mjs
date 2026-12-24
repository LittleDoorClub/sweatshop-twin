// The two printer models at Gabe's house that the shop doesn't have, Bambu Lab H2D and X1 Carbon (21 Dec 2026): what the
// app's shared files need to know about them, kept here so those files name no home printer or model themselves.
// Sources: Bambu Lab's spec pages (build volume, top speed, acceleration, nozzle and bed temperatures); the cloud slicer's
// printer types (2026-12-20_claude_sweatshop-cloud-slicer/container/shop_printers.json: x1c-0.4, h2d-0.8).
// Masses in `axis` are nominal (Bambu does not publish them), as for the shop's printers.
export const HOME_MODELS = {
  // b19/printer-device.mjs MODEL: touchscreen and device data. Shadow X1C has an AMS on top; no AMS was seen on the H2D.
  device: {
    X1C: {bed: [256, 256, 256], nozzleMax: 300, bedMax: 110, ams: 'AMS', slots: 4, nozzle: 0.4},
    H2D: {bed: [350, 320, 325], nozzleMax: 350, bedMax: 120, ams: null, slots: 0, nozzle: 0.8},
  },
  // axis-controller.mjs settings (X, Y, Z): X1 Carbon 500 mm/s, H2D 1000 mm/s, 20 m/s² both.
  axis: {
    X1C: [{massKg: .45, maxSpeedMmS: 500, maxAccelMmS2: 20000}, {massKg: .90, maxSpeedMmS: 500, maxAccelMmS2: 20000}, {massKg: 1.60, maxSpeedMmS: 30, maxAccelMmS2: 1500}],
    H2D: [{massKg: .60, maxSpeedMmS: 1000, maxAccelMmS2: 20000}, {massKg: 1.20, maxSpeedMmS: 1000, maxAccelMmS2: 20000}, {massKg: 2.40, maxSpeedMmS: 30, maxAccelMmS2: 1500}],
  },
  bedMm: {X1C: [256, 256], H2D: [350, 320]},   // b19/screens.mjs: plate size for the screen's motion
  fixedPlate: {X1C: true, H2D: true},          // replayed like the Giga: fixed plate, moving gantry (simulation.mjs, screens.mjs)
  catalog: {X1C: 'x1c-04', H2D: 'h2d-08'},     // slicing/orca-slice.mjs: the cloud slicer's printer type
  slice: {                                     // OrcaSlicer type, used when the slicing engine lists the catalog key above
    X1C: {key: 'x1c-04', label: 'Bambu Lab X1 Carbon', short: 'X1C', nozzle: 0.4, layer: 0.2, bed: [256, 256], maxZ: 256},
    H2D: {key: 'h2d-08', label: 'Bambu Lab H2D', short: 'H2D', nozzle: 0.8, layer: 0.4, bed: [325, 320], maxZ: 325},
  },
};
