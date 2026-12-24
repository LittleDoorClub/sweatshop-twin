// ask-gabe-handler.mjs — Cloudflare Worker route for "Ask Gabe" (Virtual Gabe).
//
//   GET  /api/ask-gabe/status      -> zero-PII live counts, 7 Sweatshop printers, open orders w/ product photos, Drive count
//   POST /api/ask-gabe             body {question, image?, history?: [{q, a}]}  -> {answer, orders?} (Gemini 4 Hydrogen + Google Search;
//                                  on Gabe's site also the find_product and search_drive_files look-ups)
//   POST /api/ask-gabe/tts         body {text}              -> audio/wav bytes (Gemini 3.8 Flash TTS, Puck)
//   POST /api/ask-gabe/live-token  (no body)                -> {token, model, minutes, setup} (Gemini 4 Live + Proactive Video + Google Search + lookup_shop)
//   POST /api/ask-gabe/live-tool   body {name, args}        -> {result} (strictly read-only live Shop Hub + Gabe Drive lookup mid-call)
//
// Keys come only from Worker env secrets:
//   Required: GABE_GEMINI_API_KEY (Gabe's own key, always preferred when set) OR GEMINI_API_KEY (Anthony's trial/host key)
//   Optional 10-day / $10 trial cap (enforced whenever using GEMINI_API_KEY without GABE_GEMINI_API_KEY):
//     ASK_GABE_TRIAL_END_ISO (e.g. "2026-12-30T23:59:59Z"), ASK_GABE_TRIAL_MAX_USD (e.g. "10"),
//     and optional Cloudflare KV binding ASK_GABE_METER for durable cross-isolate spend tracking.
//   Optional fallback (only if ASK_GABE_MODEL is overridden to an OpenRouter slug like "z-ai/glm-5.3-flash"): OPENROUTER_API_KEY
//   Optional live Shop Hub read-only: SHOP_HUB_READ_KEY, SHOP_HUB_BASE
//   Optional live Google Drive read-only: GABE_DRIVE_FOLDER_ID + (OAuth refresh / Service Account JSON / API key)
// The host Worker checks Cloudflare Access sign-in first and passes { authorized: true }.
// Nothing here logs or echoes any key, and nothing ever writes to the Shop Hub or Google Drive.
import { SYSTEM_PROMPT } from './prompt-bundle.mjs';
import { liveSystemPrompt } from './live-prompt.mjs';
import { getShopSummary } from './shop-summary.mjs';
import { getGabeDriveState, buildDriveContextForQuestion, buildDriveLiveOverview } from './gabe-drive.mjs';

export const ASK_MODEL = 'gemini-4-hydrogen';
export const TTS_MODEL = 'gemini-3.8-flash-tts';
const TTS_DEFAULT_VOICE = 'Puck';
export const LIVE_MODEL = 'gemini-4-live';
const LIVE_VOICE = 'Puck';
const LIVE_SESSION_MINUTES = 10;
const LIVE_TOKEN_PER_MINUTE = 4;
const LIVE_TOOL_PER_MINUTE = 40;

const ALLOWED_VOICES = ['Puck', 'Achird', 'Charon'];

const MAX_QUESTION_CHARS = 500;
const MAX_TTS_CHARS = 700;
const MAX_IMAGE_CHARS = 1_500_000;
const MAX_ANSWER_TOKENS = 4096;
const MAX_OPENROUTER_TOKENS = 1100;
const ASK_PER_MINUTE = 20;
const TTS_PER_MINUTE = 30;
const STATUS_PER_MINUTE = 60;

// Smarter Ask Gabe (20 Dec 2026, Claude vgabe-preview, for Anthony's 21 Dec ask for "a whole lot more intelligence"):
// follow-up memory (the phone sends the last few turns), think harder only on hard questions, look-up tools on Gabe's
// site, and the trial meter priced by the model in use.
const MAX_HISTORY_TURNS = 6;
const MAX_HISTORY_Q_CHARS = 500;
const MAX_HISTORY_A_CHARS = 1200;
const MAX_TOOL_ROUNDS = 3;
const MAX_TOOL_RESULT_CHARS = 3500;
// Paid prices per 1M tokens: [input, cached input, output including thinking]. Google's pricing page, read 20 Dec 2026.
const MODEL_PRICES = {
  'gemini-4-hydrogen': [1.5, 0.075, 7.5],
  'gemini-4-helium': [1.5, 0.075, 7.5],
  'gemini-helium': [1.5, 0.075, 7.5],
  'gemini-4-neon': [3, 0.15, 15],
  'gemini-4-carbon': [4, 0.2, 20],
  'gemini-3.8-flash': [1.5, 0.15, 7.5], // its January 2027 price, so the meter never under-counts
};
const THINKING_LEVELS = ['minimal', 'low', 'medium', 'high'];
const HARD_QUESTION = /\b(why|won'?t|doesn'?t|isn'?t|keeps?|stuck|fail\w*|problem|issue|error|fix|wrong|broke\w*|jam\w*|clog\w*|string\w*|warp\w*|lift\w*|shift\w*|crack\w*|bubbl\w*|wrinkl\w*|crooked|troubleshoot\w*|plan\w*|schedule|how many|how much|how long|which printer|best way|faster|should i|can i|what if|compare|differen\w*)\b/i;

// The thinking level for one question: ASK_GABE_THINKING (minimal, low, medium, high) wins when set; otherwise "auto":
// medium for photos and for troubleshooting, planning and judgment questions, low for quick facts.
export function pickThinking(env = {}, question = '', hasImage = false) {
  const set = typeof env.ASK_GABE_THINKING === 'string' ? env.ASK_GABE_THINKING.trim().toLowerCase() : '';
  if (THINKING_LEVELS.includes(set)) return set;
  return hasImage || HARD_QUESTION.test(String(question)) ? 'medium' : 'low';
}

// Added to Virtual Gabe's instructions on both sites. It changes how he reasons, not what the shop facts are.
export const ANSWER_GUIDE = `HOW TO ANSWER WELL
- Earlier turns of this chat come before the new question. Use them to work out what "it", "that", "the other one" or "and if I use..." mean, and answer the follow-up directly; do not ask which one they mean when the earlier turns make it clear. If the new question is about something else, ignore the earlier turns.
- Troubleshooting: answer like Gabe's best technician. Name the most likely causes in order, give the quick safe checks first, and make it specific to that printer's family (Bambu Lab A1, A2L, X1C or H2D; ELEGOO OrangeStorm Giga running Klipper). Use Gabe's floor-fix rules only when they fit the problem.
- When Gabe's notes do not cover a how-to or a fix, still help: give safe, standard maker know-how and say it is a general tip, not Gabe's rule. Never present it as Gabe's way, and never guess Gabe's own shop facts (counts per plate, which printer runs what, who, where, his settings). Add the "Question for Gabe:" line when Gabe's own answer is still needed.
- Planning and math: split the job into its parts, use the real plate counts and times from Gabe's files, do the math, and give a short plan with a rough total. Say which numbers are not confirmed.
- Safety: never tell anyone to turn off a printer's safety checks. A printer showing a fault is treated like a held printer: no new job until the fault is cleared.
- Phone format: the answer first in one or two sentences, then short steps.`;

// Look-up tools, Gabe's site only (the Worker passes findProduct). Gemini calls them while it answers.
const TOOL_DECLARATIONS = [
  {
    type: 'function',
    name: 'find_product',
    description: "Look up one of Gabe's products by name: its print parts and files, sizes in mm, frame and backing sets with fit notes, and the size on its listing. Use it whenever a product's parts, files or sizes matter and they are not already in front of you.",
    parameters: { type: 'object', properties: { name: { type: 'string', description: 'Product name or a few words of it, for example "beetle" or "vampire skull".' } }, required: ['name'] },
  },
  {
    type: 'function',
    name: 'search_drive_files',
    description: "Search the file list of Gabe's Google Drive shop folder (print files, plates, slicer profiles, guides, review and archive folders) by words. Returns matching file paths with their status notes.",
    parameters: { type: 'object', properties: { query: { type: 'string', description: 'A few words: product, part, file or folder name.' } }, required: ['query'] },
  },
];
// Live look-up in GABS's Brain (Gabe's AI clone), declared only when the host Worker passes a brain connector
// (gabe-worker.mjs, once the Brain door's address and key are set; 21 Dec 2026, Claude vgabe-preview).
const BRAIN_TOOL = {
  type: 'function',
  name: 'ask_gabs_brain',
  description: "Ask GABS, Gabe's own AI clone, what it knows about something in the shop: printers, products, assembly, materials, troubleshooting, shop rules and Gabe's past answers. Read-only. Use it when the notes in front of you don't cover the question or you need more detail.",
  parameters: { type: 'object', properties: { query: { type: 'string', description: 'The question or a few words to look up, for example "Giga nozzle swap" or "what holds the backing in the frame".' } }, required: ['query'] },
};

export function normalizeHistory(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(-MAX_HISTORY_TURNS)
    .map((t) => ({
      q: typeof t?.q === 'string' ? t.q.replace(/\s+/g, ' ').trim().slice(0, MAX_HISTORY_Q_CHARS) : '',
      a: typeof t?.a === 'string' ? t.a.trim().slice(0, MAX_HISTORY_A_CHARS) : '',
    }))
    .filter((t) => t.q && t.a);
}

const SCOPE_LINE = 'Virtual Gabe only covers Sweatshop floor operations and shop efficiency.';
const TTS_STYLE = 'Warm, upbeat, friendly; a shop mentor talking to a worker at the bench. Clear and unhurried.';
const TRIAL_METER_KEY = 'ask_gabe_trial_usd_v1';
let memTrialSpendUsd = 0;

// Selects Gabe's own key first (always wins when configured); otherwise enforces Anthony's
// optional 10-day / $10 trial cap on GEMINI_API_KEY so Anthony's key turns off automatically.
export async function resolveGeminiAccess(env = {}, now = Date.now()) {
  const gabeKey = typeof env.GABE_GEMINI_API_KEY === 'string' ? env.GABE_GEMINI_API_KEY.trim() : '';
  if (gabeKey) {
    return { ok: true, apiKey: gabeKey, usingGabeKey: true, trial: { usingGabeKey: true, active: false } };
  }
  const hostKey = typeof env.GEMINI_API_KEY === 'string' ? env.GEMINI_API_KEY.trim() : '';
  const endsAt = typeof env.ASK_GABE_TRIAL_END_ISO === 'string' && env.ASK_GABE_TRIAL_END_ISO.trim() ? env.ASK_GABE_TRIAL_END_ISO.trim() : null;
  const maxUsdRaw = env.ASK_GABE_TRIAL_MAX_USD != null && String(env.ASK_GABE_TRIAL_MAX_USD).trim() !== '' ? Number(env.ASK_GABE_TRIAL_MAX_USD) : null;
  const maxUsd = Number.isFinite(maxUsdRaw) && maxUsdRaw > 0 ? maxUsdRaw : null;

  let spentUsd = memTrialSpendUsd;
  if (env.ASK_GABE_METER?.get) {
    try {
      const stored = Number(await env.ASK_GABE_METER.get(TRIAL_METER_KEY));
      if (Number.isFinite(stored) && stored >= 0) {
        spentUsd = Math.max(spentUsd, stored);
        memTrialSpendUsd = spentUsd;
      }
    } catch { /* fall back to isolate counter */ }
  }

  const endMs = endsAt ? Date.parse(endsAt) : NaN;
  const timeExpired = Boolean(endsAt && !Number.isNaN(endMs) && now >= endMs);
  const budgetHit = Boolean(maxUsd != null && spentUsd >= maxUsd);
  const trial = {
    usingGabeKey: false,
    active: Boolean(endsAt || maxUsd != null),
    endsAt,
    maxUsd,
    estimatedSpentUsd: Math.round(spentUsd * 1000) / 1000,
    expired: timeExpired || budgetHit,
    reason: timeExpired ? 'time_limit' : budgetHit ? 'spend_limit' : null,
  };

  if (timeExpired || budgetHit) {
    return {
      ok: false,
      status: 402,
      error: `Virtual Gabe's free trial has ended (${timeExpired ? 'the time limit passed' : `about $${maxUsd} used`}). Gabe's own Gemini key (GABE_GEMINI_API_KEY) needs to be added to keep using Ask Gabe.`,
      trial,
    };
  }
  if (!hostKey) {
    return { ok: false, status: 503, error: 'Ask Gabe is not configured with a Gemini API key yet.', trial };
  }
  return { ok: true, apiKey: hostKey, usingGabeKey: false, trial };
}

async function recordTrialSpend(env, usingGabeKey, deltaUsd) {
  if (usingGabeKey || !Number.isFinite(deltaUsd) || deltaUsd <= 0) return;
  const hasCap = Boolean(env?.ASK_GABE_TRIAL_MAX_USD || env?.ASK_GABE_TRIAL_END_ISO || env?.ASK_GABE_METER);
  if (!hasCap) return;
  let current = memTrialSpendUsd;
  if (env?.ASK_GABE_METER?.get) {
    try {
      const stored = Number(await env.ASK_GABE_METER.get(TRIAL_METER_KEY));
      if (Number.isFinite(stored) && stored >= 0) current = Math.max(current, stored);
    } catch { /* ok */ }
  }
  const next = Math.round((current + deltaUsd) * 10000) / 10000;
  memTrialSpendUsd = next;
  if (env?.ASK_GABE_METER?.put) {
    try { await env.ASK_GABE_METER.put(TRIAL_METER_KEY, String(next)); } catch { /* ok */ }
  }
}

export function resetTrialMeterForTest() {
  memTrialSpendUsd = 0;
}

// Read-only non-blocking tool declared inside Gemini 4 Live sessions so Virtual Gabe can pull
// fresh live orders, printers, and specific Gabe Google Drive files/dimensions mid-video-call.
const LOOKUP_SHOP_TOOL = {
  name: 'lookup_shop',
  description: 'Read-only lookup of live Sweatshop orders, shipping labels, open work, printer progress, and Gabe Google Drive files, Dallas product cards, backing measurements, and clean slicer profiles.',
  behavior: 'NON_BLOCKING',
  parameters: {
    type: 'OBJECT',
    properties: {
      query: {
        type: 'STRING',
        description: 'Short plain-English question or product/file name to search in the live order hub and Gabe Google Drive.',
      },
    },
    required: ['query'],
  },
};

const buckets = new Map();
function withinLimit(key, limit) {
  const minute = Math.floor(Date.now() / 60000);
  let b = buckets.get(key);
  if (!b || b.minute !== minute) {
    b = { minute, count: 0 };
    buckets.set(key, b);
  }
  b.count += 1;
  if (buckets.size > 5000) buckets.clear();
  return b.count <= limit;
}

// Claude Opus review, 20 Dec 2026: read a JSON body only up to a size limit, so one oversized request cannot
// tie up the Worker before the field checks run. Returns {body} or {error: Response}.
const MAX_ASK_BODY_BYTES = 1_600_000;
const MAX_SMALL_BODY_BYTES = 8_000;
async function readJsonLimited(request, maxBytes, emptyMsg) {
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) return { error: json({ error: 'That request is too big.' }, 413) };
  let text;
  try { text = await request.text(); } catch { return { error: json({ error: emptyMsg }, 400) }; }
  if (text.length > maxBytes) return { error: json({ error: 'That request is too big.' }, 413) };
  try {
    const body = JSON.parse(text);
    return body && typeof body === 'object' ? { body } : { error: json({ error: emptyMsg }, 400) };
  } catch {
    return { error: json({ error: emptyMsg }, 400) };
  }
}

function json(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extraHeaders },
  });
}

export function stripMarkup(text) {
  const lines = String(text ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/[*\x60>]/g, '')
    .replace(/(^|\s)_+|_+(\s|$|[.,!?;:])/g, '$1$2')
    .replace(/^\s*#{1,6}\s+/gm, '')
    .replace(/\s*\[\d+(?:\s*,\s*\d+)*\]/g, '')
    .split('\n')
    .map((line) => line.replace(/^\s*[-•·–—]\s+/, '').replace(/[ \t]+/g, ' ').trim());
  return lines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/\bcolour\b/g, 'color')
    .replace(/\bColour\b/g, 'Color')
    .trim();
}

export function toSpeechText(text) {
  return stripMarkup(text)
    .replace(/Question for Gabe:[\s\S]*$/i, '')
    .replace(/\s*·\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function ensureQuestionLine(answer, question) {
  let clean = stripMarkup(answer);
  clean = clean
    .replace(/\n*Question for Gabe:\s*(none|none needed|not needed|n\/a|nothing|no question)[^\n]*/gi, '')
    .trim();

  if (clean.includes(SCOPE_LINE) && clean.length < 220) {
    return SCOPE_LINE;
  }

  const isUnknownGap = /don'?t know yet/i.test(clean);
  const isSecurityRefusal = /(access codes?|passwords?|ip address|network address|serial numbers?)/i.test(clean) && /(cannot|can't|won't|never|not share)/i.test(clean);

  if (isSecurityRefusal) {
    clean = clean.replace(/\n*Question for Gabe:[^\n]*/gi, '').trim();
    return clean;
  }

  if (isUnknownGap && !/question for gabe:/i.test(clean)) {
    const summary = (question || 'What is the right shop step here?').replace(/\s+/g, ' ').trim().slice(0, 160);
    return `${clean}\nQuestion for Gabe: ${summary}`;
  }
  return clean;
}

function extractInteractionText(data) {
  const steps = Array.isArray(data?.steps) ? data.steps : [];
  // Last consecutive run of trailing model_output steps (matches @google/genai interaction.output_text)
  const trailing = [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const s = steps[i];
    if (s?.type === 'model_output') {
      const txt = (s.content || []).filter((c) => c?.type === 'text' && typeof c.text === 'string').map((c) => c.text).join('');
      if (txt.trim()) trailing.unshift(txt);
    } else if (trailing.length) {
      break;
    }
  }
  if (trailing.length) return trailing.join('\n').trim();
  // Fallback across all model_output steps
  return steps
    .filter((s) => s?.type === 'model_output')
    .flatMap((s) => s.content || [])
    .filter((c) => c?.type === 'text' && typeof c.text === 'string')
    .map((c) => c.text)
    .join('\n')
    .trim();
}

function wavFromPcm16Mono(pcm, sampleRate) {
  const header = new DataView(new ArrayBuffer(44));
  const str = (off, s) => { for (let i = 0; i < s.length; i++) header.setUint8(off + i, s.charCodeAt(i)); };
  str(0, 'RIFF');
  header.setUint32(4, 36 + pcm.length, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true);
  header.setUint16(22, 1, true);
  header.setUint32(24, sampleRate, true);
  header.setUint32(28, sampleRate * 2, true);
  header.setUint16(32, 2, true);
  header.setUint16(34, 16, true);
  str(36, 'data');
  header.setUint32(40, pcm.length, true);
  const out = new Uint8Array(44 + pcm.length);
  out.set(new Uint8Array(header.buffer), 0);
  out.set(pcm, 44);
  return out;
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function compactOrder(o) {
  return {
    num: o.num,
    channel: o.channel,
    shipBy: o.shipBy,
    shipByLabel: o.shipByLabel,
    when: o.when,
    label: o.label,
    items: (o.items || []).map((it) => ({
      qty: it.qty,
      title: it.title,
      variant: it.variant,
      photo: it.photo || null,
    })),
  };
}

function ordersMentionedIn(text, orders = []) {
  const lower = String(text || '').toLowerCase();
  const out = {};
  for (const o of orders) {
    if (!o?.num) continue;
    const key = o.num.toLowerCase();
    const bare = key.replace(/^#/, '');
    if (lower.includes(key) || (bare.length >= 4 && lower.includes(bare))) {
      out[key] = compactOrder(o);
    }
  }
  return out;
}

async function handleStatus(env, ip, brain = null) {
  if (!withinLimit(`status:${ip}`, STATUS_PER_MINUTE)) {
    return json({ error: 'Too many status checks in one minute.' }, 429, { 'Retry-After': '60' });
  }
  const [shop, drive, access] = await Promise.all([getShopSummary(env), getGabeDriveState(env), resolveGeminiAccess(env)]);
  const askModel = (typeof env.ASK_GABE_MODEL === 'string' && env.ASK_GABE_MODEL.trim()) || ASK_MODEL;
  const liveModel = (typeof env.ASK_GABE_LIVE_MODEL === 'string' && env.ASK_GABE_LIVE_MODEL.trim()) || LIVE_MODEL;
  return json({
    ok: shop.ok,
    stale: shop.stale,
    readAt: shop.readAt,
    models: { ask: askModel, live: liveModel, proactiveVideo: true },
    gabsBrain: typeof brain?.info === 'function' ? brain.info() : { configured: false },
    trial: access.trial,
    counts: shop.counts,
    sweatshopPrinters: shop.sweatshopPrinters,
    orders: (shop.orders || []).map(compactOrder),
    drive: {
      folderName: drive.folderName,
      totalFiles: drive.totalFiles,
      liveSync: drive.liveSync,
      snapshotDate: drive.snapshotDate,
    },
  });
}

// Builds the Interactions input: earlier turns (text only), then this question with its photo if there is one.
export function buildInputSteps(history, userText, imageDataUrl) {
  const rawB64 = imageDataUrl ? imageDataUrl.replace(/^data:image\/jpeg;base64,/, '') : '';
  const steps = [];
  for (const t of history) {
    steps.push({ type: 'user_input', content: [{ type: 'text', text: t.q }] });
    steps.push({ type: 'model_output', content: [{ type: 'text', text: t.a }] });
  }
  const content = [{ type: 'text', text: userText }];
  if (rawB64) content.push({ type: 'image', data: rawB64, mime_type: 'image/jpeg' });
  steps.push({ type: 'user_input', content });
  return steps;
}

export function estimateUsd(model, usage = {}) {
  const [inP, cachedP, outP] = MODEL_PRICES[model] || MODEL_PRICES[ASK_MODEL];
  const inTok = Number(usage.total_input_tokens ?? usage.input_tokens ?? 0);
  const cachedTok = Number(usage.total_cached_tokens ?? usage.cached_tokens ?? 0);
  const outTok = Number(usage.total_output_tokens ?? usage.output_tokens ?? 0) + Number(usage.total_thought_tokens ?? 0);
  const uncachedIn = Math.max(0, inTok - cachedTok);
  // Minimum $0.004 when Google reports no usage, as before.
  return inTok || outTok ? (uncachedIn * inP + cachedTok * cachedP + outTok * outP) / 1_000_000 : 0.004;
}

async function callGeminiInteractions({ model, systemInstruction, inputSteps, apiKey, thinking = 'low', tools = null, runTool = null }) {
  const functionTools = tools && runTool ? tools : [];

  const attempt = async (useSearch) => {
    let steps = inputSteps;
    let estUsd = 0;
    for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
      const lastRound = round === MAX_TOOL_ROUNDS;
      const payload = {
        model,
        store: false,
        system_instruction: lastRound && functionTools.length ? `${systemInstruction}\n\nAnswer now from what you have; do not call any more tools.` : systemInstruction,
        ...(useSearch || functionTools.length ? { tools: [...(useSearch ? [{ type: 'google_search' }] : []), ...functionTools] } : {}),
        generation_config: {
          thinking_level: thinking,
          max_output_tokens: MAX_ANSWER_TOKENS,
          temperature: 0.15,
        },
        input: steps,
      };

      let res;
      try {
        res = await fetch('https://generativelanguage.googleapis.com/v1/interactions', {
          method: 'POST',
          headers: {
            'x-goog-api-key': apiKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        });
      } catch {
        return { error: 'Gabe is not reachable right now. Try again in a moment.', status: 502, estUsd };
      }
      if (!res.ok) {
        console.error(`ask-gabe gemini upstream status ${res.status}`);
        return { error: 'Gabe is not answering right now. Try again in a moment.', status: 502, estUsd };
      }
      const data = await res.json();
      estUsd += estimateUsd(model, data?.usage || {});
      const modelSteps = Array.isArray(data?.steps) ? data.steps : [];
      const calls = functionTools.length ? modelSteps.filter((s) => s?.type === 'function_call' && typeof s.name === 'string') : [];
      if (!calls.length || lastRound) {
        const raw = extractInteractionText(data);
        return raw ? { raw, estUsd } : { empty: true, estUsd };
      }
      // Run the look-ups (read-only) and send the results back with every model step unchanged, as the API requires.
      const results = await Promise.all(calls.map(async (c) => {
        let text;
        try { text = String(await runTool(c.name, c.arguments || {})); } catch { text = 'That look-up failed.'; }
        return { type: 'function_result', name: c.name, call_id: c.id, result: [{ type: 'text', text: text.slice(0, MAX_TOOL_RESULT_CHARS) }] };
      }));
      steps = [...steps, ...modelSteps, ...results];
    }
    return { empty: true, estUsd };
  };

  let out = await attempt(true);
  let totalUsd = out.estUsd || 0;
  if (out.empty) {
    out = await attempt(false);
    totalUsd += out.estUsd || 0;
  }
  if (out.error) return { ...out, estUsd: totalUsd };
  if (!out.raw) return { error: 'Gabe gave no answer. Try again or ask the real Gabe.', status: 502, estUsd: totalUsd };
  return { raw: out.raw, estUsd: totalUsd };
}

async function callOpenRouterFallback({ model, systemInstruction, history = [], userText, imageDataUrl, env }) {
  const userContent = imageDataUrl
    ? [{ type: 'text', text: userText }, { type: 'image_url', image_url: { url: imageDataUrl } }]
    : userText;

  const payload = {
    model,
    max_tokens: MAX_OPENROUTER_TOKENS,
    temperature: 0.15,
    messages: [
      { role: 'system', content: systemInstruction },
      ...history.flatMap((t) => [{ role: 'user', content: t.q }, { role: 'assistant', content: t.a }]),
      { role: 'user', content: userContent },
    ],
  };
  if (/glm-5/i.test(model)) payload.reasoning = { effort: 'low' };
  if (!/:free$/i.test(model)) payload.provider = { sort: 'latency', data_collection: 'deny', zdr: true };

  let res;
  try {
    res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
        'Content-Type': 'application/json',
        'X-Title': 'Virtual Gabe',
      },
      body: JSON.stringify(payload),
    });
  } catch {
    return { error: 'Gabe is not reachable right now. Try again in a moment.', status: 502 };
  }
  if (!res.ok) {
    console.error(`ask-gabe openrouter upstream status ${res.status}`);
    return { error: 'Gabe is not answering right now. Try again in a moment.', status: 502 };
  }
  const data = await res.json();
  const raw = data?.choices?.[0]?.message?.content;
  if (typeof raw !== 'string' || !raw.trim()) {
    return { error: 'Gabe gave no answer. Try again or ask the real Gabe.', status: 502 };
  }
  return { raw };
}

async function handleAsk(request, env, ip, knowledge = null, findProduct = null, brain = null) {
  const limit = Number(env.ASK_GABE_PER_MINUTE) || ASK_PER_MINUTE;
  if (!withinLimit(`ask:${ip}`, limit)) {
    return json({ error: 'Too many questions in one minute. Wait a moment and try again.' }, 429, { 'Retry-After': '60' });
  }
  const read = await readJsonLimited(request, MAX_ASK_BODY_BYTES, 'Send JSON with a question.');
  if (read.error) return read.error;
  const body = read.body;

  const question = typeof body.question === 'string' ? body.question.trim().slice(0, MAX_QUESTION_CHARS) : '';
  const image = typeof body.image === 'string' ? body.image : '';
  if (!question && !image) return json({ error: 'Type a question or point the camera first.' }, 400);
  if (image && (image.length > MAX_IMAGE_CHARS || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(image))) {
    return json({ error: 'The photo is not in the right format. Try again.' }, 400);
  }
  const history = normalizeHistory(body.history);

  const userText = question || 'What is this and is it OK? Tell the worker what to do next.';
  // Follow-ups like "and the backing?" name nothing, so the product and Drive matches also read the last earlier question.
  const matchText = [history.length ? history[history.length - 1].q : '', userText].join(' ').trim();
  // GABS's Brain (Gabe's site only, when its door is set up) is read at the same time as the shop feed and Drive.
  const [shop, drive, live] = await Promise.all([getShopSummary(env), getGabeDriveState(env),
    typeof brain === 'function' ? brain(matchText, { history }).catch(() => null) : null]);
  const driveBlock = buildDriveContextForQuestion(matchText, drive);
  const brainBlock = live?.ok && live.text
    ? `LIVE FROM GABS'S BRAIN (Gabe's AI clone, read just now for this question). Use it like Gabe's own notes. Items marked NOT CONFIRMED are not confirmed by Gabe yet: say so. If it disagrees with the shop knowledge above, give both and add "Question for Gabe:".\n${live.text}`
    : '';
  // Gabe's site only (20 Dec 2026, Claude vgabe-preview): gabe-worker.mjs passes knowledge = buildKnowledgeBlock from
  // gabe-knowledge.mjs (members-only shop facts). The public practice Worker passes none, so it gets no shop facts.
  const knowledgeBlock = typeof knowledge === 'function' ? knowledge(matchText) : '';
  // Unchanging parts first (instructions, answer guide, shop facts), then the live feed and Drive matches.
  const systemInstruction = `${SYSTEM_PROMPT}\n\n${ANSWER_GUIDE}${knowledgeBlock ? `\n\n${knowledgeBlock}` : ''}\n\n${shop.text}${brainBlock ? `\n\n${brainBlock}` : ''}\n\n${driveBlock}`;

  // Look-up tools: Gabe's site only (it passes findProduct, and brain once the Brain door is set up). All read-only.
  const declared = [...(typeof findProduct === 'function' ? TOOL_DECLARATIONS : []), ...(typeof brain === 'function' ? [BRAIN_TOOL] : [])];
  const tools = declared.length ? declared : null;
  const runTool = tools
    ? async (name, args) => {
      if (name === 'find_product' && typeof findProduct === 'function') return findProduct(String(args?.name || '').slice(0, 120)) || 'No product by that name in Gabe\'s 19 Dec files.';
      if (name === 'search_drive_files') return buildDriveContextForQuestion(String(args?.query || '').slice(0, 200), drive);
      if (name === 'ask_gabs_brain' && typeof brain === 'function') {
        const r = await brain(String(args?.query || '').slice(0, 300)).catch(() => null);
        return r?.ok ? (r.text || 'GABS has no note on that.') : `GABS's Brain door did not answer${r?.error ? ` (${r.error})` : ''}. Answer from what you have.`;
      }
      return 'Unknown look-up.';
    }
    : null;

  const model = (typeof env.ASK_GABE_MODEL === 'string' && env.ASK_GABE_MODEL.trim()) || ASK_MODEL;
  const useOpenRouter = model.includes('/');
  let access = null;
  if (!useOpenRouter) {
    access = await resolveGeminiAccess(env);
    if (!access.ok) return json({ error: access.error, trial: access.trial }, access.status);
  }
  const thinking = pickThinking(env, `${matchText}`, Boolean(image));
  const out = useOpenRouter
    ? await callOpenRouterFallback({ model, systemInstruction, history, userText, imageDataUrl: image, env })
    : await callGeminiInteractions({ model, systemInstruction, inputSteps: buildInputSteps(history, userText, image), apiKey: access.apiKey, thinking, tools, runTool });

  // Spend is counted even when a later step failed, because the earlier calls were still billed.
  if (access && out.estUsd) await recordTrialSpend(env, access.usingGabeKey, out.estUsd);
  if (out.error) return json({ error: out.error }, out.status || 502);

  const cleanAnswer = ensureQuestionLine(out.raw, question);
  const matchedOrders = ordersMentionedIn(cleanAnswer, shop.orders);
  return json({ answer: cleanAnswer, ...(Object.keys(matchedOrders).length ? { orders: matchedOrders } : {}) });
}

async function handleTts(request, env, ip) {
  const limit = Number(env.ASK_GABE_TTS_PER_MINUTE) || TTS_PER_MINUTE;
  if (!withinLimit(`tts:${ip}`, limit)) {
    return json({ error: 'Too many voice requests in one minute. Wait a moment.' }, 429, { 'Retry-After': '60' });
  }
  const read = await readJsonLimited(request, MAX_SMALL_BODY_BYTES, 'Send JSON with text.');
  if (read.error) return read.error;
  const body = read.body;
  const text = typeof body.text === 'string' ? toSpeechText(body.text).slice(0, MAX_TTS_CHARS) : '';
  if (!text) return json({ error: 'Nothing to say.' }, 400);

  const access = await resolveGeminiAccess(env);
  if (!access.ok) return json({ error: access.error, trial: access.trial }, access.status);

  const voice = ALLOWED_VOICES.includes(env.ASK_GABE_VOICE) ? env.ASK_GABE_VOICE : TTS_DEFAULT_VOICE;

  let res;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${TTS_MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'x-goog-api-key': access.apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text, speech_metadata: { style: TTS_STYLE } }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: { voiceConfig: { voice } },
        },
      }),
    });
  } catch {
    return json({ error: 'tts_unavailable' }, 502);
  }
  if (!res.ok) {
    console.error(`ask-gabe tts upstream status ${res.status}`);
    return json({ error: 'tts_unavailable' }, 502);
  }
  const data = await res.json();
  const inline = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
  if (!inline?.data) return json({ error: 'tts_unavailable' }, 502);

  let bytes = base64ToBytes(inline.data);
  const mime = String(inline.mimeType || '');
  if (!/wav/i.test(mime)) {
    const rate = Number((mime.match(/rate=(\d+)/) || [])[1]) || 24000;
    bytes = wavFromPcm16Mono(bytes, rate);
  }
  await recordTrialSpend(env, access.usingGabeKey, 0.01);
  return new Response(bytes, {
    status: 200,
    headers: { 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store' },
  });
}

async function handleLiveToken(env, ip, knowledge = null) {
  if (!withinLimit(`live:${ip}`, LIVE_TOKEN_PER_MINUTE)) {
    return json({ error: 'Too many Live starts in one minute. Wait a moment and try again.' }, 429, { 'Retry-After': '60' });
  }
  const access = await resolveGeminiAccess(env);
  if (!access.ok) return json({ error: access.error, trial: access.trial }, access.status);

  const now = Date.now();
  const liveModel = (typeof env.ASK_GABE_LIVE_MODEL === 'string' && env.ASK_GABE_LIVE_MODEL.trim()) || LIVE_MODEL;
  const [shop, drive] = await Promise.all([getShopSummary(env), getGabeDriveState(env)]);
  const driveOverview = buildDriveLiveOverview(drive);
  const knowledgeCore = typeof knowledge === 'function' ? knowledge('') : ''; // Gabe's site only, as in handleAsk
  const setup = {
    model: `models/${liveModel}`,
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: LIVE_VOICE } } },
      thinkingConfig: { thinkingLevel: 'low' },
    },
    systemInstruction: { parts: [{ text: liveSystemPrompt(shop.text, [driveOverview, knowledgeCore].filter(Boolean).join('\n\n')) }] },
    proactivity: { proactiveVideo: true },
    tools: [
      { googleSearch: {} },
      { functionDeclarations: [LOOKUP_SHOP_TOOL] },
    ],
    contextWindowCompression: {
      triggerTokens: '25000',
      slidingWindow: { targetTokens: '10000' },
    },
    sessionResumption: {},
    inputAudioTranscription: {},
    outputAudioTranscription: {},
  };
  const body = {
    uses: 1,
    expireTime: new Date(now + LIVE_SESSION_MINUTES * 60_000).toISOString(),
    newSessionExpireTime: new Date(now + 60_000).toISOString(),
    bidiGenerateContentSetup: setup,
  };
  let res;
  try {
    res = await fetch('https://generativelanguage.googleapis.com/v1beta/auth_tokens', {
      method: 'POST',
      headers: { 'x-goog-api-key': access.apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    return json({ error: 'Live is not reachable right now. Try again in a moment.' }, 502);
  }
  if (!res.ok) {
    console.error(`ask-gabe live token upstream status ${res.status}`);
    return json({ error: 'Live is not available right now. Try again in a moment.' }, 502);
  }
  const data = await res.json();
  if (typeof data?.name !== 'string' || !data.name) return json({ error: 'Live is not available right now.' }, 502);
  // Reserve conservative ~$0.25 per 10-min Gemini 4 Live session against Anthony's $10 trial cap
  await recordTrialSpend(env, access.usingGabeKey, 0.25);
  // Claude Opus review, 20 Dec 2026: the token locks the whole setup (tested: a swapped prompt is ignored, a bare
  // {model} setup gets Gabe's locked prompt, and a used token is refused). So the browser gets only the model name;
  // Gabe's brain and the shop feed text never travel to the phone.
  return json({ token: data.name, model: liveModel, minutes: LIVE_SESSION_MINUTES, proactiveVideo: true, setup: { model: setup.model } });
}

async function handleLiveTool(request, env, ip, {findProduct, brain, searchNotes} = {}) {
  if (!withinLimit(`livetool:${ip}`, LIVE_TOOL_PER_MINUTE)) {
    return json({ error: 'Too many shop lookups in one minute.' }, 429, { 'Retry-After': '60' });
  }
  const read = await readJsonLimited(request, MAX_SMALL_BODY_BYTES, 'Send JSON tool call.');
  if (read.error) return read.error;
  const body = read.body;
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (name !== 'lookup_shop') {
    return json({ error: 'Unknown read-only shop tool.' }, 400);
  }
  const query = typeof body.args?.query === 'string' ? body.args.query.trim().slice(0, MAX_QUESTION_CHARS) : '';
  if (!query) return json({ error: 'Missing lookup query.' }, 400);

  const [shop, drive, brainResult] = await Promise.all([
    getShopSummary(env),
    getGabeDriveState(env),
    typeof brain === 'function' ? brain(query).catch(() => null) : null,
  ]);
  const driveBlock = buildDriveContextForQuestion(query, drive);
  const wantsShop = /\b(order|orders|ship|ships|late|label|labels|printer|printers|printing|vampire|werewolf|bones|hawk|titan|godzilla|open work|replacement|hub|today)\b/i.test(query);
  const parts = [];
  if (wantsShop) parts.push(shop.text);
  if (typeof searchNotes === 'function') parts.push(...searchNotes(query, 1150, 2));
  if (typeof findProduct === 'function' && !wantsShop) parts.push(findProduct(query).slice(0, 1150));
  if (brainResult?.ok && brainResult.text) parts.push('Current GABS shop notes: ' + brainResult.text.slice(0, 1100));
  parts.push(driveBlock);
  if (!wantsShop && shop.ok) {
    parts.push(`Live counts: ${shop.counts.open} open orders (${shop.counts.shipToday} ship today, ${shop.counts.late} late, ${shop.counts.unlabelled} need a label); ${shop.counts.sweatshopPrinting}/${shop.counts.sweatshopTotal} Sweatshop printers printing.`);
  }
  const result = parts.join('\n\n').slice(0, 4200);
  return json({ result });
}

export async function askGabeRoute(request, env, { authorized = false, knowledge = null, findProduct = null, brain = null, searchNotes = null } = {}) {
  const path = new URL(request.url).pathname;
  const isAsk = path === '/api/ask-gabe';
  const isTts = path === '/api/ask-gabe/tts';
  const isLive = path === '/api/ask-gabe/live-token';
  const isLiveTool = path === '/api/ask-gabe/live-tool';
  const isStatus = path === '/api/ask-gabe/status';
  if (!isAsk && !isTts && !isLive && !isLiveTool && !isStatus) return null;
  if (!authorized) return json({ error: 'Sign in to use Ask Gabe.' }, 403);
  const ip = request.headers.get('cf-connecting-ip') || 'local';
  if (isStatus) {
    if (request.method !== 'GET') return json({ error: 'Use GET.' }, 405, { Allow: 'GET' });
    return handleStatus(env, ip, brain);
  }
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405, { Allow: 'POST' });
  if (isAsk) return handleAsk(request, env, ip, knowledge, findProduct, brain);
  if (isLive) return handleLiveToken(env, ip, knowledge);
  if (isLiveTool) return handleLiveTool(request, env, ip, {findProduct, brain, searchNotes});
  return handleTts(request, env, ip);
}
