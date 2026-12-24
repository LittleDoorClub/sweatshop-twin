// Wyze Bulb Cam (WYZEC-BC) reference data for the SWEATSHOP twin.
// Every number says where it came from. "measured" = read off the ruler in the FCC external
// photos (2AUIUWYZECBC, SGS report SZCR2412004893AT); "official" = Wyze; "label" = Gabe's unit.
// Units: metres. Origin = tip of the E26 contact. +Y points from the head toward the socket.

export const SOURCES = {
  fccExt: 'FCC 2AUIUWYZECBC External Photos (SGS SZCR2412004893AT), ruler read 19 Dec 2026',
  fccInt: 'FCC 2AUIUWYZECBC Internal Photos (SGS SZCR2412004893AT)',
  label: 'Label on Gabe\'s unit, photo 19 Dec 2026',
  guide: 'Wyze Bulb Cam quick start guide (in the box), photo 19 Dec 2026',
  specs: 'https://support.wyze.com/hc/en-us/articles/37073879474203-Wyze-Bulb-Cam-Tech-Specs',
  intro: 'https://support.wyze.com/hc/en-us/articles/36848775908379-Introducing-Wyze-Bulb-Cam',
  status: 'https://support.wyze.com/hc/en-us/articles/37506741051931-Understanding-Your-Wyze-Bulb-Cam-Status-Light',
  menu: 'https://support.wyze.com/hc/en-us/articles/48638102523291-What-s-on-the-Wyze-Cam-menu-bar',
  reset: 'https://support.wyze.com/hc/en-us/articles/37507624321691-How-do-I-factory-reset-Wyze-Bulb-Cam',
  brightness: 'https://support.wyze.com/hc/en-us/articles/37078902144411-Can-I-change-the-brightness-of-the-bulb',
  lightOff: 'https://support.wyze.com/hc/en-us/articles/37518671255579-My-Wyze-Bulb-Cam-s-light-is-not-turning-off',
  e26: 'ANSI C78.20 / IEC 60061-1 E26 Edison base (26 mm thread, 7 threads per inch)'
};

// Stations from the contact tip, measured on the FCC "Label" exhibit, which is a 1:1 factory
// drawing (research/fcc-and-hardware.md section 3a). Head depth 60 mm and the hinge position are
// inferred so that the lens-down length comes to Wyze's official 210 mm.
export const DIM = {
  overall: .210,            // official 210 mm retracted, 240 mm extended
  extendTravel: .030,       // official 3 cm
  bodyDia: .0604,           // measured 60.4 (official 60)
  screw: {tip: 0, insulator: .0061, shellTop: .0061, shellBottom: .025, skirt: .0264, majorDia: .0258, pitch: .0254 / 7, contactDia: .0067},
  nose: {top: .0264, bottom: .057, topDia: .028, coneEnd: .0437, coneEndDia: .0556},
  diffuser: {top: .0493, bottom: .1242},
  ring: {top: .1242, bottom: .1268, dia: .0595},
  yoke: {top: .1268, bottom: .150, dia: .0594},
  arm: {width: .021, thick: .005, pivotFromTip: .1749, discDia: .0185},
  head: {w: .0493, h: .049, d: .060, radius: .0065, centerAhead: .005, frame: .0028},
  lens: {outerDia: .019, glassDia: .0085, centerUp: .001},
  irLeds: [[-.0145, -.0035], [.0145, -.0035], [-.0065, -.0145], [.0065, -.0145]],
  statusLight: [0, .0155],
  mic: [0, -.0175],
  flap: {w: .026, d: .011}
};

export const IDENTITY = {
  name: 'Wyze Bulb Cam', model: 'WYZEC-BC', fccId: '2AUIUWYZECBC', ic: '25466-WYZECBC',
  input: '120V~ 60Hz 0.19A 15W', madeIn: 'Cambodia', factoryId: 'LAC', dateCode: 'D2626',
  macPrefix: 'F0:C8:8B', gabeName: 'SkyView 1'
};

export const SPECS = {
  resolution: [2304, 1296],
  fovDeg: {diagonal: 166, horizontal: 144, vertical: 82.5, marketing: 160},
  bulb: {lumens: 800, cct: 3000, socket: 'E26', dimmable: 'in app only (no dimmer switch)'},
  tempF: [-4, 122],
  storage: 'microSD up to 256 GB, exFAT or FAT32',
  power: '120V~ 60Hz, 0.19 A, 15 W'
};

// Status light patterns. Meaning = Wyze wording; blink timing is an estimate (not published).
export const STATUS = {
  off: {label: 'Off', meaning: 'No power, or the status light is not lit.', seq: [['#000', 1]]},
  solidRed: {label: 'Solid red', meaning: 'Powered on and initializing, recording an event, or someone is watching the live stream.', seq: [['#ff2a1f', 1]]},
  flashRed: {label: 'Flashing red', meaning: 'Ready to connect.', seq: [['#ff2a1f', .5], ['#000', .5]]},
  flashRedBlue: {label: 'Flashing red and blue', meaning: 'Connection in progress.', seq: [['#ff2a1f', .5], ['#1f6bff', .5]]},
  flashBlue: {label: 'Flashing blue', meaning: 'Connected and finishing setup.', seq: [['#1f6bff', .5], ['#000', .5]]},
  solidBlue: {label: 'Solid blue', meaning: 'Powered and fully connected.', seq: [['#1f6bff', 1]]},
  solidPurple: {label: 'Solid purple', meaning: 'Firmware is updating.', seq: [['#b43cff', 1]]}
};

// Component tree. level: outside | inside | board | chip. "basis" says how sure we are.
// Boards and chips (inside/board/chip levels) live in wyze-bulbcam-internals.mjs.
export const PARTS = [
  {id: 'bulbcam', parent: null, level: 'outside', name: 'Wyze Bulb Cam (WYZEC-BC)', basis: 'label',
    spec: ['2K camera and 800 lm LED bulb in one, 0.84 lb (official)', 'E26 socket, 120 V~ 60 Hz, 0.19 A, 15 W (label)', '60 mm wide; 210 mm long, 240 mm with the rod pulled out (official)', 'Camera part IP65, bulb part UL damp (official)', 'Gabe\'s unit is named "SkyView 1" in the Wyze app']},
  {id: 'e26', parent: 'bulbcam', level: 'outside', name: 'E26 screw base', basis: 'measured',
    spec: ['Edison E26 thread, 26 mm, 7 threads per inch', 'Center contact and screw shell carry the 120 V', 'Not for dimmer switches or timers (quick start guide)']},
  {id: 'nose', parent: 'bulbcam', level: 'outside', name: 'Tapered shoulder', basis: 'measured', spec: ['White cone, 28 to 60 mm wide over 31 mm (1:1 drawing)', 'CAUTION text engraved on it (drawing)']},
  {id: 'diffuser', parent: 'bulbcam', level: 'outside', name: 'LED light diffuser', basis: 'measured',
    spec: ['Frosted cylinder, 74.9 mm long, 60.4 mm wide (1:1 drawing)', 'Up to 800 lumens, 3000 K warm white, 25,000 h (official)', 'Dimmed only in the app: Bulb Settings > Brightness Level']},
  {id: 'ring', parent: 'bulbcam', level: 'outside', name: 'Gray trim ring', basis: 'measured', spec: ['2.6 mm gray band (1:1 drawing)', 'Sealed bulkhead between bulb and camera, silicone potted (FCC photo, inferred)']},
  {id: 'rod', parent: 'bulbcam', level: 'outside', name: 'Telescopic rod', basis: 'official',
    spec: ['White tube about 18 mm wide (FCC photo)', 'Pull the camera down 3 cm: 210 to 240 mm overall (official)', 'For deep sconces: up to 20 cm from socket to sconce edge (official)']},
  {id: 'yoke', parent: 'bulbcam', level: 'outside', name: 'Swivel mount (rotate)', basis: 'official',
    spec: ['Turns by hand around the bulb axis (no motors, official)', '"WYZE" engraved on the side']},
  {id: 'arm', parent: 'yoke', level: 'outside', name: 'Tilt arms and hinge caps', basis: 'measured',
    spec: ['Two 5 mm side walls hold the head (1:1 drawing)', 'Round hinge caps about 18.5 mm (FCC photo)', 'Tilts by hand from lens-down to lens-level']},
  {id: 'head', parent: 'bulbcam', level: 'outside', name: 'Camera head', basis: 'measured', spec: ['49.3 x 49 mm back face (1:1 drawing), about 60 mm deep (inferred)', 'Black glass front, matte white housing, IP65']},
  {id: 'lens', parent: 'head', level: 'outside', name: 'Camera lens', basis: 'official',
    spec: ['2.18 mm, F2.2 (official)', '144° wide, 82.5° tall, 166° corner to corner (official); marketed as 160°', '1/2.8 in sensor, 2304 x 1296, 20 fps day / 15 fps night', 'WDR and color night vision']},
  {id: 'status', parent: 'head', level: 'outside', name: 'Status light', basis: 'official', spec: Object.values(STATUS).slice(1).map(s => s.label + ': ' + s.meaning)},
  {id: 'ir', parent: 'head', level: 'outside', name: 'IR lights (4)', basis: 'official', spec: ['4 x 850 nm infrared LEDs, 1 W (official)', 'Behind the black front glass', 'Settings > Advanced Settings > Night Vision IR Lights']},
  {id: 'mic', parent: 'head', level: 'outside', name: 'Microphone', basis: 'guide', spec: ['Pinhole under the lens', '-32 dB digital mic, two-way audio (official)']},
  {id: 'speaker', parent: 'head', level: 'outside', name: 'Speaker grille', basis: 'measured', spec: ['Dot field about 35 x 19 mm on the back (1:1 drawing)', 'Speaker 8 ohm 1.2 W; siren 95 dB at 4 in (official)']},
  {id: 'label', parent: 'head', level: 'outside', name: 'Rating label', basis: 'label',
    spec: ['Model WYZEC-BC, made in Cambodia', 'Input 120V~ 60Hz 0.19A 15W', 'IC 25466-WYZECBC, FCC ID 2AUIUWYZECBC', 'Factory ID LAC, date code D2626', 'Laser engraved, Pantone Cool Gray 7 (drawing)']},
  {id: 'flap', parent: 'head', level: 'outside', name: 'SETUP button and microSD slot', basis: 'guide',
    spec: ['Under the head, behind a rounded door (guide drawing, FCC photo)', 'Hold SETUP 10 s with power on = factory reset: solid red, then flashing red (Wyze help)', 'microSD up to 256 GB exFAT (8 to 32 GB FAT32)']}
];
