# Printer monitoring fusion in shadow mode

Run the offline prototype from the repository root with Node.

```sh
node --test _tools/ci/test-monitor-fusion*.mjs
```

## Build 19 source evidence

This prototype starts from Build 19 on `main` at `f7fa2d7`. The sibling `codex/build19-printer-read-fallback` at `09c6508` changes fallback behavior for invalid inventory and status payloads. The prototype has no transport dependency on that change.

| Signal | Source evidence and implications |
| --- | --- |
| Read path | [Door link](../../stage/assets/workshop/printer-cams/door-link.mjs) uses direct door reads first for members and employees, with the app route as fallback. Gabe's Build 19 source tries the app route first, then the direct door. App-local fusion can consume observations from authorized reads. The existing relay can continue to carry only the reads it already serves. |
| Camera | [Live view](../../stage/assets/workshop/printer-cams/printer-live.mjs) requests still images and reads frame headers when available. Its display can fall back to row-level timing and an image tag. The [Gabe relay](../../web-deploy-gabe/door-route.mjs) forwards the image body and selected headers, with no per-image capture header in its output. A display timestamp or successful image load alone cannot bind a particular frame to an active run. |
| Heat and faults | [Door link](../../stage/assets/workshop/printer-cams/door-link.mjs) accepts physical bed and nozzle readings and targets, status, and some alert fields. It uses row age for expiry. The fusion prototype can evaluate the Build 19 temperature field shapes in an offline export when the export includes explicit observation timestamps and run identity. Field availability varies by route and edition. A row's `age_s`, browser receipt time and camera `frame_at` cannot establish the observation time of individual temperature fields. |
| Job mapping | The status row has a reported job title (`subtask`) where available, plus a completion marker (`completion_id`). [The live preview](../../stage/assets/workshop/b19/screen-readings.mjs) can match a unique title for display. An exact active run binding across sources would require a stable run ID and start time confirmed independently of the display title. |
| Motion and vision features | Build 19 exposes `spd_mag` as a reading and has simulated device behavior. The inspected read paths establish neither measured position or vibration nor a camera defect detector. Camera-derived motion and vision can be supplied as labeled observations and assigned the same evidence group. |

The separate `monitor-policy-shadow` revision `9b34c88` gates vision labels on fresh, mapped printing status and accumulates per-job frames. It can emit a counterfactual `would_pause_for_verifier` for repeated labels under rules marked validated in its test fixtures. It supplies neither a detector nor a telemetry fusion implementation. This prototype runs independently and returns only `observe`, `review` or `unavailable`, with `action: null` in every result.

## Replay contract

Import `evaluateFusion` from [evaluate.mjs](evaluate.mjs) and pass an object with `run`, `now`, `sources`, `samples` and `coincidenceMs`. The [synthetic tests](../ci/test-monitor-fusion.mjs) show complete replay inputs.

- `run` is `{printerId, jobId, startedAt}`. Use an authoritative identifier for this print run and its start time. Each sample must repeat this identity and carry a registered `sourceId`, a stable source-local `sampleId`, an observation timestamp `at`, and a `value`. `now`, `at` and `startedAt` are epoch milliseconds on a common timebase. A sample may explicitly mark `stale: true` or provide `value: null` for an unavailable reading.
- `sources` is an explicit registry for one printer. Each source declares `{id, printerId, channel, evidenceGroup, maxAgeMs}`. Register exactly one `job` source and each source expected for coverage. Group derived signals by origin, such as motion and vision from the same camera, or bed, nozzle and fault readings from the same printer feed. Collections should contain a bounded recent replay window.
- The `job` channel uses `{state: 'printing'}` while the run is active. A missing, stale or non-printing job observation blocks findings for that run. The `vision`, `motion` and `anomaly` channels accept `{state: 'normal'}` or `{state: 'anomalous', label}` from an upstream producer. Use explicit normal observations for sources whose coverage is expected. Silence yields missing coverage.
- A `thermal` source also declares `heater` as `bed` or `nozzle`, `maxGapMs`, `deviationC` and `spikeCPerSec`. Use the matching Build 19 `*_temper` and `*_target_temper` fields as the sample value. The last two readings must be distinct, fresh, close enough in time and share a nonzero target. The rules flag absolute deviation from target and absolute change per second. The fixture settings are illustrative and uncalibrated.
- The evaluator rejects unmapped sources, mismatched runs and invalid, pre-run or future timestamps. It reports per-source coverage and retains the latest timestamp and sample ID where available. Exact repeats provide no extra evidence. Conflicting identities or values prevent the affected observations from contributing. A newer unusable reading supersedes an older usable reading.
- With current printing status, a finding can prompt shadow review even when coverage is incomplete. Findings from different channels and evidence groups within `coincidenceMs` are listed as coincident. Coincidence does not establish cause. `observe` means there were no findings among all configured sources at evaluation time.

The pure evaluator has no polling, storage, external API, command path or dependencies. It evaluates upstream labels and two-point thermal heuristics. Detector accuracy, timestamp alignment, source identity, run linkage, provider field coverage and live connections require validation with representative read-only captures. The browser integration leaves the direct-read precedence and relay behavior intact.

## App-local opt-in

In the existing signed-in Gabe edition, add `monitorFusion=1` to the page query, then open a printer's live view. The view labels the detector unvalidated. The default, practice and employee editions do not enable this integration. It evaluates only data already received by the existing door link, with no added status or image requests. Results remain in memory and are advisory.

An inventory entry and its status row must both supply the same stable `printer_id` and match the selected name without ambiguity. The status row must be current and printing. Its optional `monitor_fusion` object must contain `version: 1` and the `run`, `sources` and `samples` in the replay contract. The app supplies evaluation time and a five-second coincidence interval. It uses the explicit source timestamps and rejects mismatched run, printer and source IDs, future or missing timestamps, and oversized input windows. This is a consumer contract exercised with synthetic responses. The inspected Build 19 response lacks this metadata and the current fallback relay does not forward it. Legacy labels, row ages and display frame times cannot substitute for it. The live view displays unavailable in these cases and never starts a detector or sends a printer command.

## Saved Build 19 replay audit

The tracked [Titan-2 status response](../../stage/assets/api/titan-2/status.json) contains only `{"connection":"waiting"}` and matches the copy in the bundled Build 18 source archive byte for byte. The route identifies Titan-2. The payload supplies no observation timestamp, temperatures, active print-run ID, or run start. The [saved owner check](../../stage/verification/deployed-owner.json) records the same waiting state. Its `checkedAt` timestamps the browser check. The [signed-out check](../../stage/verification/deployed-signed-out.json) records a redirect for the status route. The [combined-stage check](../../stage/verification/combined-owner-stage.json) records a simulation of `backings-batch` with elapsed source seconds and commanded coordinates. Those fields identify a replay asset and its progress.

An offline admission check used the printer identity from the route and passed zero observations to `evaluateFusion`. The result was `mode: shadow`, `decision: unavailable`, `reason: invalid_context`, `coverage: incomplete`, and `action: null`, with zero findings. All 12 synthetic tests passed separately.

The repository, its GitHub release and Actions artifact lists, workspace attachments, and targeted Drive search yielded no replayable Build 19 print run. Real-data verification remains open for event timestamps on a common clock, source-to-printer association, stable run ID and start time across sources, and measured thermal, camera, motion, and fault observations. An existing capture needs those fields for the channels it supplies. A capture with partial coverage can still be evaluated once its active printing status and run identity are established.

## Active-print capture attempt

The existing Build 19 app route returned Cloudflare Access login redirects (HTTP 302) for read-only `GET /door/print/printers` and `GET /door/print/status`. The environment proxy denied the connection to the configured direct door (HTTP 403 during CONNECT, before a printer-door response). The shared browser failed to initialize on two attempts, leaving any signed-in session unverified.

No inventory rows, active-print reports or frames were obtained. With zero admitted observations and no authoritative run context, the offline evaluator returned `unavailable` / `invalid_context`, incomplete coverage, zero findings and `action: null`. Source clocks, source-to-printer association and active print-run ID and start time remain unverified. The 12 synthetic checks passed. This execution provides no detector or hardware validation.
