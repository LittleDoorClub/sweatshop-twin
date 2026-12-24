// ask-gabe-live.mjs — "Live" mode for Ask Gabe: real-time voice + Proactive Video over Gemini 4 Live (WebSocket).
// No API key in the browser: requests a single-use ephemeral token from POST /api/ask-gabe/live-token
// locked to gemini-4-live, Puck voice, Proactive Video, Google Search, lookup_shop tool, and Gabe's full brain.
//
// Audio in: mic as 16-bit LE mono PCM at AudioContext sample rate (API resamples).
// Audio out: 24 kHz 16-bit LE mono PCM played in order; barge-in (serverContent.interrupted) stops playback instantly.
// Camera: continuous 1 FPS (1000 ms, 768 px max side, 0.74 JPEG, reused canvas) for instant Gemini-app visual awareness.
// Tools: handles async NON_BLOCKING toolCall (lookup_shop) via read-only POST /api/ask-gabe/live-tool without pausing audio.
// Cost guards: sliding-window compression + automatic pause after 90 s of quiet (under Live's 120 s limit) + 10-min ceiling.

const WS_BASE = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained';
const FRAME_MS = 1000;
const QUIET_SECONDS = 90;
const SPEECH_RMS = 0.015;

function b64FromBytes(bytes) {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(bin);
}

function bytesFromB64(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function startLive({
  tokenEndpoint = '/api/ask-gabe/live-token',
  toolEndpoint = '/api/ask-gabe/live-tool',
  onCaption = () => {},
  onState = () => {},
  onMedia = () => {},
  videoEl = null,
  signal,
} = {}) {
  onState('starting');
  const tokRes = await fetch(tokenEndpoint, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
    signal,
  });
  const tok = await tokRes.json().catch(() => ({}));
  if (!tokRes.ok || !tok.token) throw new Error(tok.error || 'Live is not available right now.');

  const micStream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    video: false,
  });

  function checkCanceled(...streams) {
    if (!signal?.aborted) return;
    streams.forEach(stream => stream?.getTracks().forEach(track => track.stop()));
    signal.throwIfAborted();
  }

  checkCanceled(micStream);
  let camStream = null;
  try {
    camStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 960 }, height: { ideal: 720 } },
      audio: false,
    });
  } catch {
    camStream = null;
  }

  checkCanceled(micStream, camStream);
  let screenStream = null;
  function showVideo() {
    const source = screenStream || camStream;
    if (videoEl && videoEl.srcObject !== source) {
      videoEl.srcObject = source;
      videoEl.muted = true;
      videoEl.playsInline = true;
      if (source) videoEl.play().catch(() => {});
    }
    onMedia({mic: !micMuted, camera: Boolean(camStream) && !camPaused && !screenStream, screen: Boolean(screenStream)});
  }

  const AC = window.AudioContext || window.webkitAudioContext;
  let inCtx;
  try { inCtx = new AC({ sampleRate: 16000 }); } catch { inCtx = new AC(); }
  let outCtx;
  try { outCtx = new AC({ sampleRate: 24000 }); } catch { outCtx = new AC(); }
  await inCtx.resume().catch(() => {});
  await outCtx.resume().catch(() => {});

  const micSource = inCtx.createMediaStreamSource(micStream);
  const proc = inCtx.createScriptProcessor(4096, 1, 1);
  const mute = inCtx.createGain();
  mute.gain.value = 0;
  micSource.connect(proc);
  proc.connect(mute);
  mute.connect(inCtx.destination);

  // Reusable canvas for 1 FPS camera frames (avoids mobile GC churn).
  const frameCanvas = document.createElement('canvas');
  const frameCtx = frameCanvas.getContext('2d');

  let ws = null;
  let ready = false;
  let stopped = false;
  let micMuted = false;
  let camPaused = false;
  let lastActive = Date.now();
  const playing = [];
  const canceledCalls = new Set();
  let nextAt = 0;
  let frameTimer = null;
  let quietTimer = null;
  let maxTimer = null;
  let youLine = '';
  let gabeLine = '';
  if (signal?.aborted) {
    inCtx.close().catch(() => {});
    outCtx.close().catch(() => {});
    checkCanceled(micStream, camStream);
  }
  showVideo();

  function stopPlayback() {
    while (playing.length) {
      try { playing.pop().stop(); } catch { /* already ended */ }
    }
    nextAt = 0;
  }

  function send(obj) {
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(obj));
  }

  proc.onaudioprocess = (ev) => {
    if (!ready || micMuted) return;
    const input = ev.inputBuffer.getChannelData(0);
    let sum = 0;
    for (let i = 0; i < input.length; i++) sum += input[i] * input[i];
    if (Math.sqrt(sum / input.length) > SPEECH_RMS) lastActive = Date.now();
    const pcm = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i]));
      pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    send({
      realtimeInput: {
        audio: {
          data: b64FromBytes(new Uint8Array(pcm.buffer)),
          mimeType: `audio/pcm;rate=${inCtx.sampleRate}`,
        },
      },
    });
  };

  function playPcm24(b64) {
    const bytes = bytesFromB64(b64);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const n = Math.floor(bytes.byteLength / 2);
    if (!n) return;
    const buf = outCtx.createBuffer(1, n, 24000);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < n; i++) ch[i] = view.getInt16(i * 2, true) / 0x8000;
    const src = outCtx.createBufferSource();
    src.buffer = buf;
    src.connect(outCtx.destination);
    const at = Math.max(outCtx.currentTime, nextAt);
    src.start(at);
    nextAt = at + buf.duration;
    playing.push(src);
    src.onended = () => {
      const i = playing.indexOf(src);
      if (i >= 0) playing.splice(i, 1);
    };
  }

  function sendFrame() {
    if (!ready || !videoEl?.videoWidth || videoEl.readyState < 2 || !frameCtx || (!screenStream && (!camStream || camPaused)) || (!screenStream && videoEl.srcObject !== camStream)) return;
    if (screenStream && videoEl.srcObject !== screenStream) return;
    const edge = screenStream ? 1280 : 768;
    const scale = Math.min(1, edge / Math.max(videoEl.videoWidth, videoEl.videoHeight));
    const w = Math.max(1, Math.round(videoEl.videoWidth * scale));
    const h = Math.max(1, Math.round(videoEl.videoHeight * scale));
    if (frameCanvas.width !== w || frameCanvas.height !== h) {
      frameCanvas.width = w;
      frameCanvas.height = h;
    }
    frameCtx.drawImage(videoEl, 0, 0, w, h);
    const jpeg = frameCanvas.toDataURL('image/jpeg', 0.74).split(',')[1];
    send({ realtimeInput: { video: { data: jpeg, mimeType: 'image/jpeg' } } });
  }

  async function runToolCalls(functionCalls) {
    const responses = [];
    for (const fc of functionCalls) {
      if (!fc?.id || canceledCalls.has(fc.id)) continue;
      onCaption('tool', 'Checking shop & Drive…');
      let result = 'Shop lookup did not respond.';
      try {
        const res = await fetch(toolEndpoint, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: fc.name, args: fc.args || {} }),
        });
        const data = await res.json().catch(() => ({}));
        result = res.ok && typeof data.result === 'string' ? data.result : (data.error || result);
      } catch {
        result = 'Shop lookup could not connect right now.';
      }
      if (!stopped && !canceledCalls.has(fc.id)) {
        responses.push({ id: fc.id, name: fc.name, response: { result } });
      }
    }
    if (!stopped && responses.length) {
      send({ toolResponse: { functionResponses: responses } });
    }
  }

  function cleanup(reason, kind = 'status') {
    if (stopped) return;
    stopped = true;
    clearInterval(frameTimer);
    clearTimeout(quietTimer);
    clearTimeout(maxTimer);
    stopPlayback();
    try { proc.disconnect(); micSource.disconnect(); } catch { /* ok */ }
    micStream.getTracks().forEach((t) => t.stop());
    camStream?.getTracks().forEach(track => track.stop());
    screenStream?.getTracks().forEach(track => track.stop());
    signal?.removeEventListener('abort', cancel);
    if (videoEl) videoEl.srcObject = null;
    try { if (ws && ws.readyState < WebSocket.CLOSING) ws.close(1000); } catch { /* ok */ }
    inCtx.close().catch(() => {});
    outCtx.close().catch(() => {});
    onState('stopped');
    if (reason) onCaption(kind, reason);
  }

  function watchQuiet() {
    clearTimeout(quietTimer);
    quietTimer = setTimeout(() => {
      if (Date.now() - lastActive >= QUIET_SECONDS * 1000) {
        cleanup('Live paused after 90 seconds of quiet. Tap Live to start again.');
      } else {
        watchQuiet();
      }
    }, 5000);
  }

  const cancel = () => cleanup('');
  signal?.addEventListener('abort', cancel, {once: true});
  ws = new WebSocket(`${WS_BASE}?access_token=${encodeURIComponent(tok.token)}`);
  ws.onopen = () => {
    send({ setup: tok.setup });
  };
  ws.onmessage = async (ev) => {
    const text = typeof ev.data === 'string' ? ev.data : await ev.data.text();
    let msg;
    try { msg = JSON.parse(text); } catch { return; }
    if (msg.setupComplete) {
      ready = true;
      onState('live');
      onCaption('status', camStream
        ? 'Gemini 4 Live watching your camera. Talk any time — or point at a part.'
        : 'Gemini 4 Live voice on (no camera). Talk any time.');
      sendFrame();
      frameTimer = setInterval(sendFrame, FRAME_MS);
      watchQuiet();
      maxTimer = setTimeout(() => cleanup(`Live ended after ${tok.minutes} minutes. Tap Live to keep going.`), tok.minutes * 60000);
      return;
    }
    if (msg.error) { cleanup(`Live error: ${msg.error.message || 'unknown'}`, 'err'); return; }
    if (msg.goAway) { cleanup('Live session ending. Tap Live to start a fresh one.'); return; }

    if (msg.toolCallCancellation?.ids) {
      for (const id of msg.toolCallCancellation.ids) canceledCalls.add(id);
    }
    if (msg.toolCall?.functionCalls?.length) {
      lastActive = Date.now();
      runToolCalls(msg.toolCall.functionCalls);
      return;
    }

    const sc = msg.serverContent;
    if (!sc) return;
    lastActive = Date.now();
    if (sc.interrupted) stopPlayback();
    for (const part of sc.modelTurn?.parts || []) {
      if (part.inlineData?.data) playPcm24(part.inlineData.data);
    }
    if (sc.inputTranscription?.text) {
      youLine += sc.inputTranscription.text;
      onCaption('you', youLine.trim());
    }
    if (sc.outputTranscription?.text) {
      gabeLine += sc.outputTranscription.text;
      onCaption('gabe', gabeLine.trim());
    }

    // Gemini 4 Live background reasoning lifecycle: track interactionStatus (IN_PROGRESS vs IDLE)
    if (sc.interactionStatus === 'IN_PROGRESS' && !gabeLine) {
      onCaption('thinking', '');
    } else if (sc.interactionStatus === 'IDLE' || (sc.turnComplete && !sc.interactionStatus)) {
      youLine = '';
      gabeLine = '';
      onCaption('turn', '');
    }
  };
  ws.onerror = () => cleanup('Live connection failed. Check signal and try again.', 'err');
  ws.onclose = (ev) => {
    if (!stopped && ev.code !== 1000) cleanup(`Live closed (code ${ev.code}). Tap Live to try again.`, 'err');
    else cleanup('');
  };

  function stopSharing() {
    const sharing = screenStream;
    if (!sharing) return;
    screenStream = null;
    sharing.getTracks().forEach(track => track.stop());
    camStream?.getVideoTracks().forEach(track => { track.enabled = !camPaused; });
    showVideo();
  }

  return {
    stop: () => cleanup('Live stopped.'),
    stopSharing,
    async shareScreen() {
      if (!ready || stopped || screenStream) return;
      const stream = await navigator.mediaDevices.getDisplayMedia({video: true, audio: false});
      const track = stream.getVideoTracks()[0];
      if (stopped || !track) {
        stream.getTracks().forEach(item => item.stop());
        return;
      }
      screenStream = stream;
      track.addEventListener('ended', stopSharing, {once: true});
      camStream?.getVideoTracks().forEach(item => { item.enabled = false; });
      lastActive = Date.now();
      showVideo();
    },
    setMuted: (muted) => {
      micMuted = Boolean(muted);
      micStream.getAudioTracks().forEach((t) => { t.enabled = !micMuted; });
      if (micMuted) send({ realtimeInput: { audioStreamEnd: true } });
      showVideo();
    },
    setCameraPaused: (paused) => {
      camPaused = Boolean(paused);
      camStream?.getVideoTracks().forEach(track => { track.enabled = !camPaused && !screenStream; });
      showVideo();
    },
    get running() { return !stopped; },
    get hasCamera() { return Boolean(camStream); },
    get muted() { return micMuted; },
    get cameraPaused() { return camPaused; },
  };
}
