// A lumped virtual nozzle and simple sensor interlocks for the commissioning sandbox.
// Temperatures, cooling time and feed load are nominal pending measured calibration.
const roomC = 24;
const coolSeconds = 105;
const heatSeconds = 32;
const nominalSetpointC = { PLA:220, PETG:250 };
const minimumRunBandC = 14;
const cooling = (initial, equilibrium, seconds, responseTime) =>
  equilibrium + (initial - equilibrium) * Math.exp(-seconds / responseTime);

export function createPrintProcess(filament) {
  const setpointC = nominalSetpointC[filament?.toUpperCase()] ?? 220;
  // Playback begins with the saved plate. The proprietary preheat stage is outside the recording.
  let nozzleC = setpointC;
  let virtualFlow = 0;
  let fault = null;

  function advance(stepSeconds, expectedVolumeMm3S) {
    virtualFlow = Math.max(0, expectedVolumeMm3S);
    const filamentHeatLoss = Math.min(6, virtualFlow * .11);
    nozzleC = cooling(nozzleC, setpointC - filamentHeatLoss, stepSeconds, heatSeconds);
  }

  function trip(cause, elapsed, traceTime) {
    if (fault || (cause !== 'jam' && cause !== 'cold')) return false;
    const thermistorC = cause === 'cold' ? nozzleC - 20 : nozzleC;
    const filamentMotion = cause !== 'jam';
    if (thermistorC >= setpointC - minimumRunBandC && filamentMotion) return false;
    fault = {cause, elapsed, traceTime, thermistorC};
    return true;
  }

  function getTelemetry(elapsed) {
    const cooldownSeconds = fault ? Math.max(0, elapsed - fault.elapsed) : 0;
    const estimate = fault ? cooling(fault.thermistorC, roomC, cooldownSeconds, coolSeconds) : nozzleC;
    return {
      fault:fault?.cause ?? null,
      faultStop:Boolean(fault),
      nozzleC:estimate,
      targetNozzleC:fault ? 0 : setpointC,
      filamentSensor:fault?.cause === 'jam' ? 'motion lost' : virtualFlow > 0 && !fault ? 'feeding' : 'idle',
      flowMm3S:fault ? 0 : virtualFlow,
    };
  }

  return {advance, trip, getTelemetry, stopAt:()=>fault?.traceTime};
}
