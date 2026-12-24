// Shop coordinates are meters. Shelf and case dimensions are photo estimates.
export const shelves = Object.freeze([1.86, 1.63, 1.35, 1.00, .63, .30]);

export const hutchBins = Object.freeze([
  [
    [-.43,.14,.131,.21,0xba8a26,'Partly obscured yellow'],
    [-.26,.16,.133,.22,0x91b7a4,'Mint green'],
    [-.08,.16,.145,.23,0xa6a63b,'Yellow-green'],
    [.10,.16,.141,.23,0xb2633a,'Orange'],
    [.28,.16,.135,.22,0xc9a250,'Gold'],
    [.44,.13,.138,.22,0x2c302e,'Black basket']
  ],
  [
    [-.44,.14,.124,.20,0x587b99,'Partly obscured blue'],
    [-.27,.16,.136,.22,0x8d5465,'Wine'],
    [-.09,.17,.14,.23,0xc7922c,'Orange'],
    [.10,.17,.14,.22,0xa499bb,'Lavender'],
    [.29,.16,.14,.23,0xcb5c8c,'Pink'],
    [.45,.13,.13,.21,0xb6863c,'Amber']
  ],
  [
    [-.43,.15,.13,.22,0x8b78a1,'Lavender'],
    [-.25,.15,.13,.22,0x793843,'Burgundy'],
    [-.07,.16,.13,.24,0x8b8059,'Tan and olive'],
    [.11,.17,.16,.25,0xbc7685,'Pink skull-front',true],
    [.30,.16,.15,.22,0x387aa4,'Blue'],
    [.34,.14,.13,.22,0x753640,'Raised burgundy skull-front',true,.147,-.084]
  ],
  [
    [-.43,.17,.144,.265,0x385149,'Dark green'],
    [-.32,.15,.142,.19,0x82743b,'Partially hidden olive',false,.015,-.116],
    [-.12,.26,.153,.250,0x8db8a4,'Mint-green worktop bin'],
    [.17,.24,.167,.252,0xc0a046,'Yellow worktop bin'],
    [.21,.22,.154,.19,0x536d61,'Partially hidden teal',false,.052,-.105],
    [.424,.14,.25,.29,0x343a37,'Upright dark basket']
  ],
  [
    [-.36,.25,.20,.33,0x343934,'Black basket'],
    [.03,.26,.18,.33,0x455c52,'Dark green basket'],
    [.29,.17,.19,.25,0x666a3d,'Partially hidden yellow-green']
  ],
  [
    [-.34,.28,.20,.33,0x343934,'Black basket'],
    [0,.30,.20,.36,0x363835,'Black basket']
  ]
]);

export const stations = Object.freeze({
  pick: {eye:[7.36,1.56,-3.83], target:[7.66,1.38,-4.84], fov:48, mobileFov:65, asset:'bin-3-4'},
  assemble: {eye:[4.91,1.62,-1.95], target:[5.25,.96,-.60], fov:57, mobileFov:68, asset:'felt-workbench'},
  scan: {eye:[6.40,1.60,-1.99], target:[6.20,.98,-.55], fov:61, mobileFov:74, asset:'felt-workbench'},
  label: {eye:[6.87,1.52,-3.65], target:[6.53,1.20,-4.80], fov:50, mobileFov:68, asset:'label-console'},
  tv: {eye:[6.64,1.64,-3.48], target:[6.81,1.67,-4.56], fov:46, mobileFov:60, asset:'workflow-tv'},
  hutch: {eye:[7.45,1.62,-3.62], target:[7.58,1.30,-4.85], fov:55, mobileFov:71},
  packing: {eye:[5.92,1.53,-2.35], target:[5.98,.75,-.60], fov:58, mobileFov:70},
  planned: {eye:[6.16,1.63,-2.67], target:[6.72,1.375,-.56], mobileTargetY:1.65, fov:71, mobileFov:82}
});

// Poses projected from the registered F34D ARKit capture, selected by the source RGB frame.
export const photoPoses = Object.freeze({
  '000000': {eye:[6.932,1.653,-3.025], target:[7.152,1.581,-3.998], up:[.034,.997,-.066], fov:73.77},
  '000040': {eye:[6.679,1.540,-2.949], target:[6.530,1.164,-3.864], up:[-.052,.927,-.372], fov:73.76},
  '000675': {eye:[5.936,1.261,-1.894], target:[6.037,.506,-1.246], up:[.108,.655,.748], fov:73.40},
  '000875': {eye:[6.268,1.293,-1.883], target:[7.078,.712,-1.805], up:[.583,.812,.008], fov:73.56}
});
