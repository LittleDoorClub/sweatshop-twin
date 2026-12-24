import {HOME_MODELS} from './home/home-models.mjs'; // HOME FARM (21 Dec 2026)
// A deterministic lumped-axis approximation for offline replay.
// Mass and drive limits are nominal until measured on the installed printers.
export const axisStepSeconds = 1 / 120;

const settings = {
  Giga: [
    {massKg:.92,maxSpeedMmS:300,maxAccelMmS2:3900},
    {massKg:2.14,maxSpeedMmS:300,maxAccelMmS2:2900},
    {massKg:5.80,maxSpeedMmS:16,maxAccelMmS2:1100},
  ],
  A1: [
    {massKg:.39,maxSpeedMmS:500,maxAccelMmS2:9000},
    {massKg:.85,maxSpeedMmS:500,maxAccelMmS2:7000},
    {massKg:1.30,maxSpeedMmS:20,maxAccelMmS2:1600},
  ],
  ...HOME_MODELS.axis, // HOME FARM (21 Dec 2026): the two home-only printer models
  A2L: [
    {massKg:.51,maxSpeedMmS:500,maxAccelMmS2:8500},
    {massKg:1.24,maxSpeedMmS:500,maxAccelMmS2:5800},
    {massKg:1.84,maxSpeedMmS:20,maxAccelMmS2:1400},
  ],
};
const frequency = 45;
const clamp = (value, bound) => Math.max(-bound, Math.min(bound, value));

export function createAxisController(model, initial, workspace) {
  const axes = settings[model].map((config, axis) => ({
    ...config, position:initial[axis], speed:0, force:0, limit:workspace[axis],
  }));

  function advance(target, feed) {
    for (let index = 0; index < axes.length; index++) {
      const axis = axes[index];
      const error = target[index] - axis.position;
      const requested = frequency * frequency * error + 2 * frequency * (feed[index] - axis.speed);
      const bounded = clamp(requested, axis.maxAccelMmS2);
      const speed = clamp(axis.speed + bounded * axisStepSeconds, axis.maxSpeedMmS);
      const next = axis.position + speed * axisStepSeconds;
      axis.position = Math.max(0, Math.min(axis.limit, next));
      const stop = axis.position !== next;
      axis.force = axis.massKg * ((stop ? 0 : speed) - axis.speed) * .001 / axisStepSeconds;
      axis.speed = stop ? 0 : speed;
    }
    return axes;
  }

  return {advance};
}
