// Inside the Wyze Bulb Cam: boards, chips, LED engine and wiring, built from the FCC internal photos
// (FCC ID 2AUIUWYZECBC). Every part says how sure we are ("basis"). Units: metres.
// Frames: bulb parts in the root frame (origin = E26 tip, body toward -Y); head parts in the head frame
// (+Z = lens direction, +Y = top, origin = head centre).
import * as THREE from 'three';
import {DIM} from './wyze-bulbcam-data.mjs';

const F = 'wyze/fcc/'; // spec-card photos (page-relative): Build 19's page is workshop/index.html, photos in workshop/wyze/fcc/
export const INTERNAL_PARTS = [
  // Inside level: the sub-assemblies.
  {id: 'pwr', parent: 'nose', level: 'inside', name: 'Power and LED driver board', basis: 'read', photo: F + 'power-board-top_transformer-caps-overview_x2.jpg',
    spec: ['Green round board, about 52 mm across, across the bulb at the shoulder (FCC photo)', 'Turns 120 V AC into isolated 5 V for the camera and powers the LEDs (inferred from its parts)', 'Pads read: AC-L, AC-N, LED+, DIM, GND, +5V', 'Tall parts point toward the screw base']},
  {id: 'leds', parent: 'diffuser', level: 'inside', name: 'LED light engine', basis: 'read', photo: F + 'LED-cylinder_2835-LED-array-labels-A_x2.jpg',
    spec: ['8 white faces around the center tube, about 42 mm across and 59 mm long', '12 LEDs per face; labels D37-D60 and D73-D84 read; 96 in all (inferred)', '3000 K warm white, up to 800 lumens (official)', 'Red silicone ring at the camera end']},
  {id: 'tube', parent: 'rod', level: 'inside', name: 'Center tube', basis: 'measured', photo: F + 'IP-006-021.jpg',
    spec: ['White tube about 18 mm wide, through the LED engine', 'Slides out 30 mm to lower the camera (official)', 'Carries the wires down to the camera']},
  {id: 'bulkhead', parent: 'ring', level: 'inside', name: 'Sealed bulkhead', basis: 'inferred', photo: F + 'IP-007-024.jpg',
    spec: ['Gray cap about 53 mm across, filled with clear silicone (FCC photo)', 'Placed at the gray ring (inferred)', 'Keeps water out of the IP65 camera end']},
  {id: 'harness', parent: 'bulbcam', level: 'inside', name: 'Camera power harness', basis: 'read', photo: F + 'IP-007-025.jpg',
    spec: ['About 4 wires with a small white plug come out of the tube (FCC photo)', 'Carries +5 V and ground to the camera', 'The DIM pad means the camera sets the bulb brightness (inferred)']},
  {id: 'acwires', parent: 'e26', level: 'inside', name: 'Line and neutral leads', basis: 'inferred',
    spec: ['From the screw base to the AC-L and AC-N pads (pads read)', 'Wire colors not visible in the photos']},
  {id: 'irboard', parent: 'head', level: 'inside', name: 'IR and status light board', basis: 'read', photo: F + 'IR-LED-board-front_4xIR-LED_D4_x2.jpg',
    spec: ['Silkscreen "XTC-BulbCam_Led_Pcb-V1.4 2024/11/15"', 'About 37 x 37 mm with a 15 mm hole for the lens', 'Just behind the black front glass', '5-pin plug to the main board']},
  {id: 'lensasm', parent: 'lens', level: 'inside', name: 'Lens and IR-cut filter', basis: 'inferred',
    spec: ['2.18 mm F2.2 lens (official)', 'Lens holder screws over the sensor (two screw holes on the lens board, read)', 'IR-cut filter flips for night vision (IRCUTP / IRCUTN pads read)', 'The lens was removed for the FCC photos, so its shape is inferred']},
  {id: 'lensboard', parent: 'head', level: 'inside', name: 'Image sensor board', basis: 'read', photo: F + 'lens-board-front_silkscreen-name-date_x3.jpg',
    spec: ['Silkscreen "BulbCam_Lens_Pcb V1.7", dated 2024.11.20', 'About 41 x 34 mm', '2-lane MIPI camera link: CLK, D0, D1 test points read', 'Power rails read: VCC_1V8, VCC_3V3, VCC_5V']},
  {id: 'flex', parent: 'lensboard', level: 'inside', name: 'Sensor flex cable', basis: 'read', photo: F + 'main-board-top_sensor-FPC-connector_x3.jpg',
    spec: ['Black-taped flex from the sensor board to the main board (FCC photo)']},
  {id: 'mainboard', parent: 'head', level: 'inside', name: 'Main board', basis: 'read', photo: F + 'main-board-top_SoC-Ingenic_x4.jpg',
    spec: ['Silkscreen "BulbCamMain_V1.5", about 43 x 44 mm', 'Front side: Ingenic camera processor and power parts', 'Back side: Wi-Fi 6 / Bluetooth module, microSD slot, SETUP switch', 'Labels read: J4, J8, J10, S1, MICP']},
  {id: 'antenna', parent: 'head', level: 'inside', name: 'Wi-Fi / Bluetooth antenna', basis: 'read', photo: F + 'Antenna-Information_8302883-6.jpg',
    spec: ['Flexible antenna ANTFP1-CC0700B5-A, 12.4 x 29.8 mm, 4.35 dBi (FCC antenna exhibit)', 'On a white plastic bracket; 54 mm coax to the U.FL plug', 'Wi-Fi 6 on 2.4 GHz only; Bluetooth for setup']},
  {id: 'spk', parent: 'speaker', level: 'inside', name: 'Speaker', basis: 'inferred',
    spec: ['Not shown in the FCC photos; about 20 mm size is inferred', '8 ohm, 1.2 W; siren 95 dB (official)']},
  {id: 'micmod', parent: 'mic', level: 'inside', name: 'Microphone', basis: 'inferred',
    spec: ['Not shown in the FCC photos; placed behind the mic hole', '-32 dB digital microphone (official)', '"MICP" pad read on the main board']},

  // Board level: what is on each board.
  {id: 't1', parent: 'pwr', level: 'board', name: 'Transformer T1', basis: 'read', photo: F + 'power-board-top_transformer-caps-overview_x2.jpg', spec: ['"T1" read; yellow-taped flyback transformer', 'Isolates the camera from the 120 V line (inferred)']},
  {id: 'bulkcap', parent: 'pwr', level: 'board', name: 'Bulk capacitor', basis: 'inferred', photo: F + 'power-board-top_bulk-cap-silk-DIM-5V_x3.jpg', spec: ['Purple-top electrolytic', 'Smooths the rectified line voltage (inferred)']},
  {id: 'cap330', parent: 'pwr', level: 'board', name: 'Output capacitor 330 uF 10 V', basis: 'read', photo: F + 'power-board-top_bulk-cap-silk-DIM-5V_x3.jpg', spec: ['"YX 330 10V" read on the blue sleeve', 'Filters the 5 V output']},
  {id: 'ecaps', parent: 'pwr', level: 'board', name: 'Electrolytic capacitors (3)', basis: 'inferred', photo: F + 'power-board-top_bulk-cap-silk-DIM-5V_x3.jpg', spec: ['Black sleeves, silver tops; values unreadable']},
  {id: 'cy2', parent: 'pwr', level: 'board', name: 'Y capacitor CY2', basis: 'read', photo: F + 'power-board-top_fuse-ACL-ACN_x3.jpg', spec: ['"CY2" read; blue disc', 'Cuts electrical noise across the isolation gap']},
  {id: 'mov', parent: 'pwr', level: 'board', name: 'Surge varistor', basis: 'inferred', photo: F + 'power-board-top_Xcap-Ycap-LED-pads_x3.jpg', spec: ['Blue flat disc', 'Clamps voltage spikes (inferred)']},
  {id: 'xcap', parent: 'pwr', level: 'board', name: 'Noise filter part', basis: 'inferred', photo: F + 'power-board-top_Xcap-Ycap-LED-pads_x3.jpg', spec: ['Yellow box next to "L2"', 'X capacitor or choke (unreadable)']},
  {id: 'fuse', parent: 'pwr', level: 'board', name: 'Input fuse', basis: 'inferred', photo: F + 'power-board-top_fuse-ACL-ACN_x3.jpg', spec: ['Brown block between the AC-L and AC-N pads', 'Fuse or X capacitor (unreadable)']},
  {id: 'daughter', parent: 'pwr', level: 'board', name: 'LED driver daughterboard', basis: 'read', photo: F + 'power-board-top_white-daughterboard-SO8_x4.jpg', spec: ['White board about 24 x 11 mm', 'Labels read: U1, ZD1, C18, R5-R9, R12', 'Mounting direction not clear in the photos (inferred)']},
  {id: 'pwrhdr', parent: 'pwr', level: 'board', name: '5-pin harness plug', basis: 'read', photo: F + 'power-board-bottom_5pin-connector_x4.jpg', spec: ['On the underside, toward the LED engine', 'Feeds the LEDs and the camera harness']},
  {id: 'choke', parent: 'pwr', level: 'board', name: 'Ribbed choke', basis: 'inferred', photo: F + 'power-board-bottom_bridge-or-MOSFET-center_x4.jpg', spec: ['Black ribbed part with silver ends', 'Choke or fuse (unknown)']},
  {id: 'ledface', parent: 'leds', level: 'board', name: '2835 LEDs (96)', basis: 'read', photo: F + 'LED-cylinder_2835-LED-array-labels-B_x2.jpg', spec: ['2.8 x 3.5 mm white LEDs, 12 per face', 'Glow when the bulb is on; brightness from the app']},
  {id: 'siliconering', parent: 'leds', level: 'board', name: 'Red silicone ring', basis: 'read', photo: F + 'IP-006-021.jpg', spec: ['Seals the camera end of the LED engine (FCC photo)']},
  {id: 'irled', parent: 'irboard', level: 'board', name: 'IR LEDs D1 D2 D6 D7', basis: 'read', photo: F + 'IR-LED-board-front_4xIR-LED_D4_x2.jpg', spec: ['Designators read', '850 nm, 1 W total (official)', 'Light up for night vision; invisible to the eye except a faint red glow']},
  {id: 'd4', parent: 'irboard', level: 'board', name: 'Status LED D4', basis: 'inferred', photo: F + 'IR-LED-board-front_D4-status-LED_x6.jpg', spec: ['Small clear LED at the top center, where the status light is', 'Red and blue inside (purple = both), inferred from the guide']},
  {id: 'irhdr', parent: 'irboard', level: 'board', name: '5-pin plug', basis: 'read', photo: F + 'IR-LED-board-back_5pin-connector_x4.jpg', spec: ['Pin labels partly readable: VCC, GND, RED?, BLUE?, IR-EN?']},
  {id: 'l1', parent: 'irboard', level: 'board', name: 'Inductor L1', basis: 'read', photo: F + 'IR-LED-board-back_driver-connector_x2.jpg', spec: ['"L1" read; part of the IR LED driver']},
  {id: 'jp2', parent: 'lensboard', level: 'board', name: 'IR-cut plug JP2', basis: 'read', photo: F + 'lens-board-front_2pin-IRcut-connector_x3.jpg', spec: ['"JP2" read; 2 pins to the IR-cut filter coil (inferred)']},
  {id: 'lensfpc', parent: 'lensboard', level: 'board', name: 'Flex socket', basis: 'read', photo: F + 'lens-board-front_FPC-connector_x3.jpg', spec: ['Takes the flex cable to the main board']},
  {id: 'mipi', parent: 'lensboard', level: 'board', name: 'Test points', basis: 'read', photo: F + 'lens-board-back_MIPI-testpoints_x3.jpg', spec: ['Read: SEN_RSTN, MCLKIN, SCK, SDA, CLK_P/N, D0_P/N, D1_P/N', 'Shows a 2-lane MIPI sensor link']},
  {id: 'wifimod', parent: 'mainboard', level: 'board', name: 'Wi-Fi 6 / Bluetooth module', basis: 'official', photo: F + 'main-board-bottom_WiFi-BT-module_x3.jpg', spec: ['Blue module about 15 x 13 mm (FCC photo)', '802.11ax on 2.4 GHz; Bluetooth LE 5.0 (FCC reports)', 'Chip markings unreadable']},
  {id: 'sdslot', parent: 'mainboard', level: 'board', name: 'microSD slot', basis: 'read', photo: F + 'main-board-bottom_microSD-slot_SETUP-button_x2.jpg', spec: ['Push-push socket at the bottom edge, under the door', 'Up to 256 GB (official)']},
  {id: 's1', parent: 'mainboard', level: 'board', name: 'SETUP switch S1', basis: 'read', photo: F + 'main-board-bottom_microSD-slot_SETUP-button_x2.jpg', spec: ['"S1" read; side-press switch next to the microSD slot', 'Hold 10 s to reset (official)']},
  {id: 'ufl', parent: 'mainboard', level: 'board', name: 'U.FL antenna plug', basis: 'read', photo: F + 'main-board-bottom_UFL-antenna-connector_x3.jpg', spec: ['Tiny coax plug for the antenna lead']},
  {id: 'j8', parent: 'mainboard', level: 'board', name: 'Plug J8 (5-pin)', basis: 'read', photo: F + 'main-board-top_J8-5pin-connector_x4.jpg', spec: ['"J8" read', 'Wired to the IR and status board (inferred)']},
  {id: 'j4', parent: 'mainboard', level: 'board', name: 'Plug J4 (2-pin)', basis: 'read', photo: F + 'main-board-bottom_2pin-connector_silk_x3.jpg', spec: ['"J4" read', 'Power in from the bulb, or the speaker (inferred)']},
  {id: 'mainfpc', parent: 'mainboard', level: 'board', name: 'Sensor flex socket', basis: 'read', photo: F + 'main-board-top_sensor-FPC-connector_x3.jpg', spec: ['On the left edge; takes the sensor flex']},
  {id: 'bucks', parent: 'mainboard', level: 'board', name: 'Power converters', basis: 'inferred', photo: F + 'main-board-top_lower-power-section_x4.jpg', spec: ['Shielded coils with small regulator chips', 'Make the processor and memory voltages from 5 V (inferred)']},

  // Chip level.
  {id: 'soc', parent: 'mainboard', level: 'chip', name: 'Camera processor (Ingenic)', basis: 'read', photo: F + 'main-board-top_SoC-Ingenic_x4.jpg',
    spec: ['"Ingenic" logo read; second line blurred, looks like T41 (inferred)', 'About 10 x 10 mm, leads on 4 sides', 'Image processing, H.264/H.265 video, app link']},
  {id: 'sop8top', parent: 'mainboard', level: 'chip', name: '8-pin chip below the processor', basis: 'inferred', photo: F + 'main-board-top_SO8-chip-below-SoC_x4.jpg', spec: ['Marking unreadable', 'Function unknown (low confidence guess: audio amplifier)']},
  {id: 'flash', parent: 'mainboard', level: 'chip', name: 'Firmware flash', basis: 'inferred', photo: F + 'main-board-bottom_SO8-flash_x4.jpg', spec: ['Wide 8-pin chip next to the microSD slot', 'SPI flash that holds the firmware (inferred; marking unreadable)']},
  {id: 'wifiic', parent: 'wifimod', level: 'chip', name: 'Wi-Fi / Bluetooth chip', basis: 'official', photo: F + 'main-board-bottom_WiFi-BT-module_x3.jpg', spec: ['About 6 x 6 mm, marking unreadable', 'Wi-Fi 6 (802.11ax) 2.4 GHz + Bluetooth LE 5.0 (FCC reports)']},
  {id: 'sensor', parent: 'lensboard', level: 'chip', name: 'Image sensor U5', basis: 'official', photo: F + 'lens-board-front_image-sensor-U5_x3.jpg', spec: ['"U5" read; about 6 x 3.5 mm, no marking visible', '1/2.8 inch, 2304 x 1296 (official)']},
  {id: 'ircutdrv', parent: 'lensboard', level: 'chip', name: 'IR-cut driver', basis: 'inferred', photo: F + 'lens-board-back_IRcut-driver-area_x4.jpg', spec: ['6-pin chip next to IRCUTP / IRCUTN', 'Flips the IR-cut filter for day and night (inferred)']},
  {id: 'ldo', parent: 'lensboard', level: 'chip', name: 'Regulator U22', basis: 'inferred', photo: F + 'lens-board-back_regulators-center_x3.jpg', spec: ['"U22" read', 'Makes the sensor voltages (inferred)']},
  {id: 'irdrv', parent: 'irboard', level: 'chip', name: 'IR LED driver U1', basis: 'inferred', photo: F + 'IR-LED-board-back_U1-driver-IC_x4.jpg', spec: ['"U1" read; 6-pin chip with L1', 'Drives the 4 IR LEDs (inferred)']},
  {id: 'pwm', parent: 'pwr', level: 'chip', name: 'Power controller U2', basis: 'inferred', photo: F + 'power-board-bottom_IC-top-right_x4.jpg', spec: ['"U2" read on the underside; marking unreadable', 'Runs the transformer (inferred)']},
  {id: 'rect', parent: 'pwr', level: 'chip', name: 'Rectifier or optocoupler', basis: 'inferred', photo: F + 'power-board-bottom_SO8-right_x4.jpg', spec: ['4-lead part; marking unreadable (low confidence)']},
  {id: 'leddrv', parent: 'daughter', level: 'chip', name: 'LED driver U1', basis: 'inferred', photo: F + 'power-board-top_white-daughterboard-SO8_x4.jpg', spec: ['8-pin chip on the white daughterboard', 'Sets LED current and dimming (inferred)']}
];

// How see-through each kind of part is at each detail level.
const ROLE_OPACITY = {inside: {}, board: {struct: .3}, chip: {struct: .1, pcb: .35, comp: .3, label: .5}};

export function buildInternals({shell, head, yoke}) {
  const parts = new Map(), mats = [];
  const M = (role, o) => { const m = new THREE.MeshStandardMaterial(o); m.userData.role = role; m.userData.baseOpacity = o.opacity ?? 1; mats.push(m); return m; };
  const mat = {
    pcbGreen: M('pcb', {color: 0x1d6a3c, roughness: .88}), pcbBlack: M('pcb', {color: 0x121315, roughness: .92}), pcbWhite: M('pcb', {color: 0xeeeeea, roughness: .8}),
    ledPcb: M('pcb', {color: 0xf3f3ef, roughness: .6}), moduleBlue: M('comp', {color: 0x22489a, roughness: .5}),
    chip: M('chip', {color: 0x1b1b1e, roughness: .42}), pin: M('comp', {color: 0xcfd2d4, metalness: .9, roughness: .3}),
    metal: M('comp', {color: 0xc6cacd, metalness: .85, roughness: .32}), gold: M('comp', {color: 0xd4af37, metalness: .9, roughness: .3}),
    header: M('comp', {color: 0xf1eee4, roughness: .6}), ferrite: M('comp', {color: 0x2b2b2d, roughness: .7}), tape: M('comp', {color: 0xe6c133, roughness: .6}),
    capBlack: M('comp', {color: 0x18181a, roughness: .4}), capPurple: M('comp', {color: 0x5a3e8e, roughness: .4}), capBlue: M('comp', {color: 0x2a5dbd, roughness: .4}),
    capTop: M('comp', {color: 0xb9bcc0, metalness: .8, roughness: .35}), disc: M('comp', {color: 0x2f6fd0, roughness: .5}),
    yellowBox: M('comp', {color: 0xe0bd40, roughness: .5}), brown: M('comp', {color: 0x7a4a2a, roughness: .6}),
    ledBody: M('comp', {color: 0xf2e6c4, roughness: .4}), phosphor: M('comp', {color: 0xf0b432, roughness: .45, emissive: 0xffb84a, emissiveIntensity: 0}),
    irLed: M('comp', {color: 0x2a1512, roughness: .25, emissive: 0x8a0d06, emissiveIntensity: 0}),
    statusLed: M('comp', {color: 0xdedede, roughness: .2, emissive: 0x000000, emissiveIntensity: 2}),
    silicone: M('struct', {color: 0xc0302a, roughness: .7}), tube: M('struct', {color: 0xf0f0ec, roughness: .5, transparent: true, opacity: .55}),
    potGrey: M('struct', {color: 0x8a8f93, roughness: .6}), potClear: M('struct', {color: 0xd8e6ea, roughness: .1, transparent: true, opacity: .5}),
    bracket: M('struct', {color: 0xf2f2ee, roughness: .6}), holder: M('struct', {color: 0x131315, roughness: .55}),
    glass: M('struct', {color: 0x22384e, roughness: .05, metalness: .3}), flexAmber: M('comp', {color: 0xc5862c, roughness: .45}),
    coax: M('struct', {color: 0x80848a, roughness: .5}), speaker: M('struct', {color: 0x232325, roughness: .5}), cone: M('struct', {color: 0x3c3c40, roughness: .85}),
    red: M('struct', {color: 0xc6281e, roughness: .5}), black: M('struct', {color: 0x161616, roughness: .5}), white: M('struct', {color: 0xeeeeea, roughness: .5}),
    tapeBlack: M('struct', {color: 0x0d0d0d, roughness: .8}), rubber: M('struct', {color: 0x2a2a2a, roughness: .9})
  };

  const box = (w, l, h, m) => new THREE.Mesh(new THREE.BoxGeometry(w, l, h), m);
  const cylZ = (r, h, m, seg = 24) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), m); c.rotation.x = Math.PI / 2; return c; };
  const group = (...kids) => { const g = new THREE.Group(); kids.forEach(k => g.add(k)); return g; };
  const tag = (obj, id) => { obj.traverse(o => { o.userData.partId ??= id; o.userData.internal = true; }); parts.set(id, (parts.get(id) || []).concat(obj)); return obj; };
  // Place a part built "base at z = 0, growing +z" on the top (+z) or bottom (-z) face of a board of thickness t.
  const top = (obj, x, y, t) => { obj.position.set(x, y, t / 2); return obj; };
  const bottom = (obj, x, y, t) => { obj.rotation.x = Math.PI; obj.position.set(x, y, -t / 2); return obj; };

  function pinSet(list, sx, sy, sz) {
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(sx, sy, sz), mat.pin, list.length), o = new THREE.Object3D();
    list.forEach(([x, y, z], i) => { o.position.set(x, y, z); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
    return im;
  }
  // Chip with gull-wing leads: 2 sides (SOP/SOT) or 4 sides (QFP). Base at z = 0.
  function ic(w, l, h, {sides = 2, per = 4, text = null} = {}) {
    const g = new THREE.Group(), body = box(w, l, h, mat.chip); body.position.z = h / 2 + .0001; g.add(body);
    const a = [], b = [], z = .0001;
    for (let i = 0; i < per; i++) {
      const t = per > 1 ? (i - (per - 1) / 2) * (l * .8 / (per - 1)) : 0; a.push([-(w / 2 + .0003), t, z], [w / 2 + .0003, t, z]);
      if (sides === 4) { const u = per > 1 ? (i - (per - 1) / 2) * (w * .8 / (per - 1)) : 0; b.push([u, -(l / 2 + .0003), z], [u, l / 2 + .0003, z]); }
    }
    g.add(pinSet(a, .0007, Math.min(.0003, l / per * .5), .00018));
    if (b.length) g.add(pinSet(b, Math.min(.0003, w / per * .5), .0007, .00018));
    if (text) { const lb = silk(w * .9, l * .5, [[text, 0, 0, l * .22]], {ink: '#c9c9c9', role: 'chip'}); lb.position.z = h + .00012; g.add(lb); }
    return g;
  }
  const blockUp = (w, l, h, m) => { const b = box(w, l, h, m); b.position.z = h / 2; return group(b); };
  function ecap(r, h, m) { const c = cylZ(r, h, m); c.position.z = h / 2; const t = cylZ(r * .9, .0003, mat.capTop); t.position.z = h + .00015; return group(c, t); }
  function discPart(r, t, m) { // radial disc standing on two legs, face toward +x
    const d = new THREE.Mesh(new THREE.CylinderGeometry(r, r, t, 24), m); d.rotation.z = Math.PI / 2; d.position.z = r + .0015;
    const legs = [-.4, .4].map(k => { const l = box(.0004, .0004, .0018, mat.pin); l.position.set(0, k * r, .0009); return l; });
    return group(d, ...legs);
  }
  function header(n, {pitch = .002, h = .006, w = .0045} = {}) {
    const hous = box(n * pitch + .0016, w, h, mat.header); hous.position.z = h / 2;
    const pins = pinSet(Array.from({length: n}, (_, i) => [(i - (n - 1) / 2) * pitch, 0, h - .0012]), .0005, .0005, .0026);
    return group(hous, pins);
  }
  function rrShape(w, h, r, notch) {
    const s = new THREE.Shape(), x = w / 2, y = h / 2;
    s.moveTo(-x + r, -y);
    if (notch) { s.lineTo(-notch[0] / 2, -y); s.lineTo(-notch[0] / 2, -y + notch[1]); s.lineTo(notch[0] / 2, -y + notch[1]); s.lineTo(notch[0] / 2, -y); }
    s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y);
    s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
    return s;
  }
  function pcb(shape, t, m, hole) {
    if (hole) { const p = new THREE.Path(); p.absarc(hole[0], hole[1], hole[2], 0, Math.PI * 2, true); shape.holes.push(p); }
    const g = new THREE.ExtrudeGeometry(shape, {depth: t, bevelEnabled: false, curveSegments: 14}); g.translate(0, 0, -t / 2);
    return new THREE.Mesh(g, m);
  }
  // Silkscreen / chip-marking decal: items [text, x, y, size] in metres, centred on (0,0).
  function silk(w, h, items, {ink = '#f1f1ea', role = 'label'} = {}) {
    const c = document.createElement('canvas'), k = 512 / Math.max(w, h); c.width = Math.ceil(w * k); c.height = Math.ceil(h * k);
    const g = c.getContext('2d'); g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const [t, x, y, s] of items) { g.font = `600 ${Math.max(8, s * k)}px Helvetica, Arial`; g.fillText(t, (x + w / 2) * k, (h / 2 - y) * k); }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const m = new THREE.MeshBasicMaterial({map: tex, transparent: true, depthWrite: false, alphaTest: .02}); m.userData.role = role; m.userData.baseOpacity = 1; m.userData.decal = true; mats.push(m);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); mesh.raycast = () => {};
    return mesh;
  }
  function wire(points, m, r = .00045) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    return new THREE.Mesh(new THREE.TubeGeometry(curve, points.length * 10, r, 6, false), m);
  }

  // ===================== Bulb section (root frame) =====================
  const bulb = new THREE.Group(); bulb.name = 'Bulb internals'; shell.add(bulb);

  // Power board: across the bulb at the shoulder; local +Z points to the screw base.
  const PT = .0016, pwr = new THREE.Group(); pwr.name = 'Power board'; pwr.position.y = -.0475; pwr.rotation.x = -Math.PI / 2; bulb.add(pwr);
  {
    const s = new THREE.Shape(); const N = 120;
    for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, near = x => Math.abs(Math.atan2(Math.sin(a - x), Math.cos(a - x))) < .13; const r = near(0) || near(Math.PI) ? .0232 : .026; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(r, 0); }
    pwr.add(pcb(s, PT, mat.pcbGreen));
    const tsilk = silk(.05, .05, [['AC-L', -.0175, .0045, .0018], ['AC-N', -.0175, -.002, .0018], ['T1', .0, .0045, .0024], ['CY2', -.0125, -.0195, .0016], ['L2', .019, .0105, .0016], ['DIM  GND  +5V', .0, .0215, .0017], ['LED+', .0205, -.0115, .0016]]);
    tsilk.position.z = PT / 2 + .00006; pwr.add(tsilk);
    const bsilk = silk(.05, .05, [['U2', .006, .0125, .0018], ['B025', -.012, -.012, .0016]]); bsilk.rotation.x = Math.PI; bsilk.position.z = -PT / 2 - .00006; pwr.add(bsilk);
    // Transformer: ferrite core ends + yellow-taped winding.
    const t1 = group(); const tp = box(.013, .013, .0105, mat.tape); tp.position.z = .00525; t1.add(tp);
    for (const sx of [-1, 1]) { const f = box(.003, .013, .011, mat.ferrite); f.position.set(sx * .008, 0, .0055); t1.add(f); }
    const fbar = box(.019, .004, .0025, mat.ferrite); fbar.position.set(0, 0, .0098); t1.add(fbar);
    { const q = document.createElement('canvas'); q.width = q.height = 64; const g = q.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#111';
      for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) if ((i * 5 + j * 7 + i * j) % 3 || (i < 3 && j < 3) || (i > 5 && j < 3) || (i < 3 && j > 5)) g.fillRect(5 + i * 6, 5 + j * 6, 6, 6);
      const qt = new THREE.CanvasTexture(q); const st = new THREE.Mesh(new THREE.PlaneGeometry(.007, .007), new THREE.MeshStandardMaterial({map: qt, roughness: .7})); st.position.z = .01056; st.raycast = () => {}; t1.add(st); }
    pwr.add(tag(top(t1, 0, -.004, PT), 't1'));
    // Daughterboard standing on edge, with its LED driver chip and zener.
    const dau = group(blockUp(.024, .001, .011, mat.pcbWhite));
    const ld = tag(ic(.0039, .0049, .0015, {per: 4}), 'leddrv'); ld.rotation.x = -Math.PI / 2; ld.position.set(-.004, .0005, .006); dau.add(ld);
    const zd = new THREE.Mesh(new THREE.CylinderGeometry(.0007, .0007, .0034, 12), mat.brown); zd.rotation.z = Math.PI / 2; zd.position.set(.006, .0012, .004); dau.add(zd);
    pwr.add(tag(top(dau, 0, .0075, PT), 'daughter'));
    pwr.add(tag(top(ecap(.004, .009, mat.capPurple), -.008, .015, PT), 'bulkcap'));
    pwr.add(tag(group(top(ecap(.00315, .007, mat.capBlack), .009, .0155, PT), top(ecap(.00315, .007, mat.capBlack), -.016, -.005, PT), top(ecap(.00315, .007, mat.capBlack), .016, -.006, PT)), 'ecaps'));
    pwr.add(tag(top(ecap(.00315, .007, mat.capBlue), 0, -.017, PT), 'cap330'));
    pwr.add(tag(top(discPart(.0035, .0028, mat.disc), -.010, -.014, PT), 'cy2'));
    pwr.add(tag(top(discPart(.0035, .0032, mat.disc), .011, -.0145, PT), 'mov'));
    pwr.add(tag(top(blockUp(.008, .004, .006, mat.yellowBox), .018, .004, PT), 'xcap'));
    pwr.add(tag(top(blockUp(.003, .006, .004, mat.brown), -.019, .006, PT), 'fuse'));
    // Underside: controller, rectifier/opto, choke, harness plug.
    pwr.add(tag(bottom(ic(.0039, .0049, .0015, {per: 4}), .006, .008, PT), 'pwm'));
    pwr.add(tag(bottom(ic(.0044, .0047, .0022, {per: 2}), -.008, .006, PT), 'rect'));
    const ch = new THREE.Mesh(new THREE.CylinderGeometry(.0013, .0013, .0045, 14), mat.ferrite); ch.rotation.z = Math.PI / 2; ch.position.z = .0014;
    const caps = [-1, 1].map(k => { const c = new THREE.Mesh(new THREE.CylinderGeometry(.00135, .00135, .0008, 14), mat.metal); c.rotation.z = Math.PI / 2; c.position.set(k * .0026, 0, .0014); return c; });
    pwr.add(tag(bottom(group(ch, ...caps), 0, -.008, PT), 'choke'));
    pwr.add(tag(bottom(header(5), 0, -.016, PT), 'pwrhdr'));
  }
  tag(pwr, 'pwr');
  // Line and neutral leads up to the screw base (colors not visible: drawn red/black).
  const toRoot = (x, y, z) => [x, -.0475 + z, -y]; // power-board local -> root frame
  bulb.add(tag(group(
    wire([toRoot(-.021, .0045, .0008), toRoot(-.017, .003, .010), toRoot(-.008, .0015, .022), toRoot(0, 0, .044)], mat.red, .0005),
    wire([toRoot(-.021, -.002, .0008), toRoot(-.016, -.002, .012), toRoot(-.0115, -.001, .026)], mat.black, .0005)), 'acwires'));

  // LED engine: 8 faces x 12 LEDs (2835) around the centre tube.
  const eng = new THREE.Group(); eng.name = 'LED engine'; bulb.add(eng);
  const AP = .021, engTop = -.060, engBot = -.119, circ = AP / Math.cos(Math.PI / 8);
  const prism = new THREE.Mesh(new THREE.CylinderGeometry(circ, circ, engTop - engBot, 8), mat.ledPcb); prism.position.y = (engTop + engBot) / 2; eng.add(prism);
  const ledBodies = new THREE.InstancedMesh(new THREE.BoxGeometry(.0028, .0035, .0008), mat.ledBody, 96);
  const ledDots = new THREE.InstancedMesh(new THREE.BoxGeometry(.0025, .0031, .00025), mat.phosphor, 96);
  {
    const o = new THREE.Object3D(); let k = 0;
    for (let f = 0; f < 8; f++) {
      const phi = Math.PI / 8 + f * Math.PI / 4, n = new THREE.Vector3(Math.sin(phi), 0, Math.cos(phi)), t = new THREE.Vector3(Math.cos(phi), 0, -Math.sin(phi));
      for (let j = 0; j < 6; j++) for (const u of [-.0045, .0045]) {
        const y = engTop - .0065 - j * .0092;
        o.rotation.set(0, phi, 0);
        o.position.copy(n).multiplyScalar(AP + .0004).addScaledVector(t, u).setY(y); o.updateMatrix(); ledBodies.setMatrixAt(k, o.matrix);
        o.position.copy(n).multiplyScalar(AP + .0009).addScaledVector(t, u).setY(y); o.updateMatrix(); ledDots.setMatrixAt(k, o.matrix); k++;
      }
    }
  }
  eng.add(tag(group(ledBodies, ledDots), 'ledface'));
  const sil = new THREE.Mesh(new THREE.CylinderGeometry(.0165, .0165, .003, 40), mat.silicone); sil.position.y = engBot - .0015; eng.add(tag(sil, 'siliconering'));
  tag(eng, 'leds');

  // Centre tube, sealed bulkhead, and the camera harness inside the tube.
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(.009, .009, .0742, 32, 1, true), mat.tube); tube.position.y = -.050 - .0371; bulb.add(tag(tube, 'tube'));
  const pot = group(new THREE.Mesh(new THREE.CylinderGeometry(.0265, .0265, .004, 48), mat.potGrey), new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, .0012, 40), mat.potClear));
  pot.children[1].position.y = .0024; pot.position.y = -.1245; bulb.add(tag(pot, 'bulkhead'));
  const hw = [[-.0012, mat.red], [-.0004, mat.black], [.0004, mat.white], [.0012, mat.white]];
  bulb.add(tag(group(...hw.map(([dx, m]) => wire([[dx, -.0545, .016], [dx * .8, -.057, .010], [dx * .6, -.0605, .003], [dx * .5, -.066, 0], [dx * .5, -.1215, 0]], m, .00042))), 'harness'));

  // ===================== Swivel (yoke frame) =====================
  const yk = new THREE.Group(); yk.name = 'Yoke wiring'; yoke.add(yk);
  const pivotY = -(DIM.arm.pivotFromTip - DIM.ring.bottom);
  yk.add(tag(wire([[0, -.001, 0], [-.010, -.010, 0], [-.022, -.022, 0], [-.0265, -.036, 0], [-.0255, pivotY, 0]], mat.white, .0011), 'harness'));

  // ===================== Camera head (head frame) =====================
  const hd = new THREE.Group(); hd.name = 'Head internals'; head.add(hd);
  const BT = .001;
  // IR + status ring board, right behind the front glass.
  const ir = new THREE.Group(); ir.name = 'IR ring board'; ir.position.z = .0265; hd.add(ir);
  ir.add(pcb(rrShape(.037, .037, .005, [.0062, .0042]), BT, mat.pcbBlack, [0, DIM.lens.centerUp, .0075]));
  {
    const ls = DIM.irLeds.map(([x, y]) => { const b = box(.0035, .0028, .0012, mat.ledBody); b.position.z = .0006; const d = new THREE.Mesh(new THREE.SphereGeometry(.00115, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat.irLed); d.rotation.x = Math.PI / 2; d.position.z = .0012; return top(group(b, d), x, y, BT); });
    ir.add(tag(group(...ls), 'irled'));
    const s = box(.0016, .0016, .0006, mat.statusLed); s.position.z = .0003;
    ir.add(tag(top(group(s), DIM.statusLight[0], DIM.statusLight[1], BT), 'd4'));
    ir.add(tag(bottom(ic(.0016, .0029, .0011, {per: 3}), .009, .011, BT), 'irdrv'));
    ir.add(tag(bottom(blockUp(.004, .004, .002, mat.ferrite), .0135, .0045, BT), 'l1'));
    ir.add(tag(bottom(header(5, {h: .005}), -.0095, -.0125, BT), 'irhdr'));
    const bs = silk(.034, .006, [['XTC-BulbCam_Led_Pcb-V1.4  2024/11/15', 0, 0, .0016]]); bs.rotation.y = Math.PI; bs.position.set(0, .013, -BT / 2 - .00006); ir.add(bs);
    const fs = silk(.034, .03, [['D1', -.0145, -.0003, .0014], ['D2', .0145, -.0003, .0014], ['D6', -.0065, -.0112, .0014], ['D7', .0065, -.0112, .0014], ['D4', .0028, .0155, .0012]]); fs.position.z = BT / 2 + .00006; ir.add(fs);
  }
  tag(ir, 'irboard');

  // Lens holder, lens barrel and IR-cut actuator (lens itself not in the photos: inferred shape).
  const LY = DIM.lens.centerUp;
  const lensA = group();
  { const h = box(.014, .014, .0075, mat.holder); h.position.set(0, LY, .016 + .00375);
    const bar = cylZ(.0055, .005, mat.holder, 32); bar.position.set(0, LY, .0235 + .0025);
    const g = new THREE.Mesh(new THREE.SphereGeometry(.0042, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2.8), mat.glass); g.rotation.x = Math.PI / 2; g.position.set(0, LY, .0276);
    const act = box(.005, .004, .005, mat.holder); act.position.set(.0095, LY + .002, .0195);
    lensA.add(h, bar, g, act, wire([[.0095, LY - .0001, .017], [.012, -.004, .0172], [.0145, -.0085, .0172]], mat.red, .0002)); }
  hd.add(tag(lensA, 'lensasm'));

  // Image sensor board.
  const lb = new THREE.Group(); lb.name = 'Sensor board'; lb.position.set(0, LY, .0155); hd.add(lb);
  lb.add(pcb(rrShape(.041, .034, .002), BT, mat.pcbBlack));
  {
    const frame = box(.0115, .0115, .00015, mat.gold); frame.position.z = .000075; lb.add(top(group(frame), 0, 0, BT));
    const die = box(.006, .0035, .0009, mat.chip); die.position.z = .00045; const dieGlass = box(.0044, .0026, .00005, mat.glass); dieGlass.position.z = .00093;
    lb.add(tag(top(group(die, dieGlass), 0, 0, BT), 'sensor'));
    lb.add(tag(top(header(2, {h: .005}), .0145, -.0105, BT), 'jp2'));
    const fpcS = blockUp(.0035, .012, .0016, mat.ferrite); lb.add(tag(top(fpcS, -.0175, 0, BT), 'lensfpc'));
    lb.add(tag(bottom(ic(.0016, .0029, .0011, {per: 3}), .011, -.004, BT), 'ircutdrv'));
    lb.add(tag(bottom(ic(.0016, .0029, .0011, {per: 3}), .006, .008, BT), 'ldo'));
    const tps = []; for (let i = 0; i < 10; i++) tps.push([-.0125 + i * .0028, -.0125, .00004]);
    const tp = new THREE.InstancedMesh(new THREE.CylinderGeometry(.0006, .0006, .00008, 12).rotateX(Math.PI / 2), mat.gold, tps.length);
    tps.forEach(([x, y, z], i) => tp.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, y, z)));
    lb.add(tag(bottom(group(tp), 0, 0, BT), 'mipi'));
    const fs = silk(.03, .006, [['BulbCam_Lens_Pcb V1.7   2024.11.20', 0, 0, .0016]]); fs.rotation.z = Math.PI; fs.position.set(0, -.0145, BT / 2 + .00006); lb.add(fs);
    const bs = silk(.03, .005, [['CLK  D0  D1  SDA  SCK  MCLKIN', 0, 0, .0013]]); bs.rotation.y = Math.PI; bs.position.set(0, -.0105, -BT / 2 - .00006); lb.add(bs);
  }
  tag(lb, 'lensboard');
  // Black-taped flex from the sensor board down to the main board.
  const fx = box(.0005, .0095, .0155, mat.tapeBlack); fx.position.set(-.0212, LY, .0085); hd.add(tag(fx, 'flex'));

  // Main board: front (+z) = processor side, back (-z) = Wi-Fi, microSD, SETUP.
  const MT = .0012, mb = new THREE.Group(); mb.name = 'Main board'; mb.position.z = -.0015; hd.add(mb);
  mb.add(pcb(rrShape(.043, .044, .003), MT, mat.pcbBlack));
  {
    mb.add(tag(top(ic(.010, .010, .0012, {sides: 4, per: 16, text: 'Ingenic'}), -.003, .004, MT), 'soc'));
    mb.add(tag(top(ic(.0039, .0049, .0015, {per: 4}), -.003, -.0075, MT), 'sop8top'));
    const bk = group(top(blockUp(.004, .004, .002, mat.ferrite), .012, -.011, MT), top(blockUp(.004, .004, .002, mat.ferrite), .0165, -.005, MT),
      top(ic(.002, .002, .0008, {per: 3}), .0115, -.0065, MT), top(ic(.002, .002, .0008, {per: 3}), .0165, -.0105, MT));
    mb.add(tag(bk, 'bucks'));
    mb.add(tag(top(header(5), .005, .0175, MT), 'j8'));
    mb.add(tag(top(blockUp(.0035, .012, .0016, mat.ferrite), -.0185, LY, MT), 'mainfpc'));
    // Back side.
    const wm = group(blockUp(.015, .013, .0008, mat.moduleBlue));
    const qfn = ic(.006, .006, .0009, {sides: 4, per: 10}); qfn.position.set(-.002, .001, .0008); wm.add(tag(qfn, 'wifiic'));
    const xt = box(.0032, .0025, .0008, mat.metal); xt.position.set(.0045, .0035, .0012); wm.add(xt);
    const sm = ic(.0016, .0029, .0009, {per: 3}); sm.position.set(.0045, -.003, .0008); wm.add(sm);
    mb.add(tag(bottom(wm, .009, .008, MT), 'wifimod'));
    const u = new THREE.Mesh(new THREE.CylinderGeometry(.0012, .0013, .0012, 20), mat.gold); u.rotation.x = Math.PI / 2; u.position.z = .0006;
    mb.add(tag(bottom(group(u), .0195, .0035, MT), 'ufl'));
    const sd = blockUp(.014, .015, .0018, mat.metal); mb.add(tag(bottom(sd, -.006, -.0135, MT), 'sdslot'));
    const sw = group(blockUp(.004, .003, .002, mat.metal)); const nub = box(.0012, .0012, .001, mat.ferrite); nub.position.set(0, -.002, .001); sw.add(nub);
    mb.add(tag(bottom(sw, .009, -.0195, MT), 's1'));
    mb.add(tag(bottom(ic(.0053, .0053, .0018, {per: 4}), -.013, .010, MT), 'flash'));
    mb.add(tag(bottom(header(2, {h: .004}), -.016, .0175, MT), 'j4'));
    const ts = silk(.04, .04, [['BulbCamMain_V1.5', .006, -.0185, .0018], ['J8', .005, .0135, .0014], ['MICP', -.016, -.017, .0012]]); ts.position.z = MT / 2 + .00006; mb.add(ts);
    const bs = silk(.04, .04, [['S1', -.009, .016, .0014], ['J4', .016, -.0135, .0014], ['J10', .004, -.003, .0014]]); bs.rotation.y = Math.PI; bs.position.z = -MT / 2 - .00006; mb.add(bs);
  }
  for (const [x, y] of [[-.0185, .0185], [.0185, -.0185]]) for (const z of [1, -1]) { const r = new THREE.Mesh(new THREE.RingGeometry(.0009, .0017, 24), mat.gold); r.position.set(x, y, z * (MT / 2 + .00005)); if (z < 0) r.rotation.y = Math.PI; r.raycast = () => {}; mb.add(r); }
  tag(mb, 'mainboard');

  // FPC antenna on its white bracket, coax to the U.FL plug.
  const an = group(); { const br = box(.0018, .030, .0125, mat.bracket); br.position.set(.0197, 0, -.0102);
    const fp = box(.0002, .0298, .0124, mat.ferrite); fp.position.set(.0187, 0, -.0102);
    const as = silk(.026, .004, [['ANTFP1-CC0700B5-A', 0, 0, .0016]], {ink: '#ecece8'}); as.rotation.y = -Math.PI / 2; as.rotation.x = 0; as.rotateZ(Math.PI / 2); as.position.set(.0185, 0, -.0102);
    an.add(br, fp, as, wire([[.0195, .0035, -.0034], [.021, .0075, -.0055], [.0205, .012, -.0072], [.0189, .0135, -.0085]], mat.coax, .00055)); }
  hd.add(tag(an, 'antenna'));

  // Speaker behind the back grille; microphone behind the mic hole (both inferred).
  const spk = group(); { const b = cylZ(.010, .0045, mat.speaker, 36); b.position.set(0, .011, -.0253); const c = cylZ(.0085, .0003, mat.cone, 36); c.position.set(0, .011, -.0277);
    spk.add(b, c, wire([[.004, .004, -.0235], [.002, -.001, -.0095], [-.006, .014, -.0058]], mat.red, .0003), wire([[.005, .0045, -.0235], [.003, -.0005, -.0095], [-.005, .0145, -.0058]], mat.black, .0003)); }
  hd.add(tag(spk, 'spk'));
  const mic = group(); { const boot = cylZ(.0026, .0016, mat.rubber, 20); boot.position.set(0, DIM.mic[1], .0268); const cap = cylZ(.0019, .0017, mat.metal, 20); cap.position.set(0, DIM.mic[1], .0269); mic.add(boot, cap); }
  hd.add(tag(mic, 'micmod'));
  // Wires: J8 to the IR board, and the bulb harness from the hinge to J4.
  hd.add(tag(group(...[-.0016, -.0008, 0, .0008, .0016].map((d, i) => wire([[.005 + d, .0175, .0055], [.002 + d, .0198, .010], [-.008 + d, .0198, .0175], [-.012 + d, .009, .0205], [-.0095 + d, -.0125, .0207]], [mat.red, mat.black, mat.white, mat.white, mat.white][i], .00028))), 'j8'));
  hd.add(tag(wire([[-.0228, 0, -DIM.head.centerAhead], [-.020, .010, -.008], [-.016, .0175, -.0063]], mat.white, .001), 'harness'));

  // ===================== State =====================
  const roots = [bulb, yk, hd];
  const api = {
    parts, roots,
    setVisible(v) { roots.forEach(r => { r.visible = v; }); },
    setLevel(level) {
      api.setVisible(level !== 'outside');
      const op = ROLE_OPACITY[level]; if (!op) return;
      for (const m of mats) {
        const o = (op[m.userData.role] ?? 1) * m.userData.baseOpacity;
        m.transparent = o < 1 || Boolean(m.userData.decal); m.opacity = o; m.depthWrite = o >= 1 && !m.userData.decal; m.needsUpdate = true;
      }
      mat.chip.emissive.set(level === 'chip' ? 0x5a4410 : 0x000000);
    },
    setBulb(level) { mat.phosphor.emissiveIntensity = level * 2.4; },
    setIR(on) { mat.irLed.emissiveIntensity = on ? 1.4 : 0; },
    setStatus(css) { mat.statusLed.emissive.set(css === '#000' ? 0x000000 : css); }
  };
  return api;
}
