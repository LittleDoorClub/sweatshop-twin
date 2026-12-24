// gabe-drive.mjs — Full Gabe Google Drive ("Maya Sweatshop") access for Ask Gabe.
//
// Combines two layers in a Cloudflare Worker (zero local disk reads):
//   Layer 1: Complete bundled 677-file catalog + guides + backing measurements + clean slicer profiles
//            (drive-catalog.mjs, synced from Gabe's "Maya Sweatshop" Drive).
//   Layer 2: Optional LIVE read-only Google Drive API v3 sync (strictly GET-only against googleapis.com)
//            when GABE_DRIVE_FOLDER_ID + read-only Google credentials are set as Worker secrets:
//              - OAuth refresh token: GOOGLE_DRIVE_CLIENT_ID + GOOGLE_DRIVE_CLIENT_SECRET + GOOGLE_DRIVE_REFRESH_TOKEN
//              - OR Service Account:  GOOGLE_SERVICE_ACCOUNT_JSON (WebCrypto RS256 JWT)
//              - OR API key:          GABE_DRIVE_API_KEY (for link-viewable folders)
//
// Strictly read-only. Never modifies, uploads, moves, or deletes anything in Google Drive.
// Never exposes LAN IPs, emails, local paths, or credentials.

import { GABE_DRIVE_CATALOG } from './drive-catalog.mjs';

export const DRIVE_CACHE_TTL_MS = 5 * 60_000;
export const DRIVE_STALE_OK_MS = 15 * 60_000;
const DRIVE_FAILED_TTL_MS = 45_000;
const MAX_LIVE_FOLDERS = 90;
const MAX_LIVE_FILES = 1500;

let driveCache = null; // { at, key, ttl, value }
let driveLastGood = null;
let tokenCache = null; // { at, expiresAt, token }

function cleanStr(s) {
  return String(s || '')
    .replace(/\b(?:192\.168|10\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}\b/g, '[redacted-lan]')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[redacted-email]')
    .replace(/\/Users\/[^\s"'`)]+/g, '[local-path]')
    .replace(/[A-Z]:\\Users\\[^\s"'`)]+/gi, '[local-path]')
    .trim();
}

function base64Url(bytes) {
  let bin = '';
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function mintServiceAccountToken(saJson, fetchImpl) {
  const sa = typeof saJson === 'string' ? JSON.parse(saJson) : saJson;
  if (!sa?.client_email || !sa?.private_key) throw new Error('service account JSON missing client_email or private_key');
  const nowSec = Math.floor(Date.now() / 1000);
  const enc = new TextEncoder();
  const header = base64Url(enc.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const claim = base64Url(enc.encode(JSON.stringify({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/drive.readonly',
    aud: sa.token_uri || 'https://oauth2.googleapis.com/token',
    iat: nowSec,
    exp: nowSec + 3600,
  })));
  const signingInput = `${header}.${claim}`;
  const pem = sa.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(signingInput));
  const assertion = `${signingInput}.${base64Url(new Uint8Array(sig))}`;

  const res = await fetchImpl(sa.token_uri || 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`service-account token HTTP ${res.status}`);
  const j = await res.json();
  if (!j.access_token) throw new Error('missing access_token');
  return { token: j.access_token, expiresIn: Number(j.expires_in || 3500) };
}

async function mintOAuthToken(env, fetchImpl) {
  const res = await fetchImpl('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.GOOGLE_DRIVE_CLIENT_ID,
      client_secret: env.GOOGLE_DRIVE_CLIENT_SECRET,
      refresh_token: env.GOOGLE_DRIVE_REFRESH_TOKEN,
      grant_type: 'refresh_token',
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`oauth refresh HTTP ${res.status}`);
  const j = await res.json();
  if (!j.access_token) throw new Error('oauth refresh missing access_token');
  return { token: j.access_token, expiresIn: Number(j.expires_in || 3500) };
}

async function getDriveAuth(env, fetchImpl, now) {
  if (tokenCache && now < tokenCache.expiresAt - 60_000) {
    return { headers: { Authorization: `Bearer ${tokenCache.token}` }, keyParam: '' };
  }
  if (env.GOOGLE_DRIVE_REFRESH_TOKEN && env.GOOGLE_DRIVE_CLIENT_ID && env.GOOGLE_DRIVE_CLIENT_SECRET) {
    const minted = await mintOAuthToken(env, fetchImpl);
    tokenCache = { at: now, expiresAt: now + minted.expiresIn * 1000, token: minted.token };
    return { headers: { Authorization: `Bearer ${minted.token}` }, keyParam: '' };
  }
  if (env.GOOGLE_SERVICE_ACCOUNT_JSON) {
    const minted = await mintServiceAccountToken(env.GOOGLE_SERVICE_ACCOUNT_JSON, fetchImpl);
    tokenCache = { at: now, expiresAt: now + minted.expiresIn * 1000, token: minted.token };
    return { headers: { Authorization: `Bearer ${minted.token}` }, keyParam: '' };
  }
  if (env.GABE_DRIVE_API_KEY) {
    return { headers: {}, keyParam: `&key=${encodeURIComponent(env.GABE_DRIVE_API_KEY)}` };
  }
  return null;
}

// Strictly READ-ONLY recursive walk of Gabe's shared Drive folder (GET /drive/v3/files only).
async function listLiveFolder(rootId, auth, fetchImpl) {
  const queue = [{ id: rootId, prefix: '' }];
  const found = [];
  let foldersVisited = 0;
  let printIndexFileId = null;

  while (queue.length && foldersVisited < MAX_LIVE_FOLDERS && found.length < MAX_LIVE_FILES) {
    const batch = queue.splice(0, 5);
    foldersVisited += batch.length;
    await Promise.all(
      batch.map(async ({ id, prefix }) => {
        let pageToken = '';
        let pages = 0;
        do {
          pages += 1;
          const q = `'${id.replace(/'/g, "\\'")}' in parents and trashed = false`;
          const url =
            `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}` +
            `&fields=${encodeURIComponent('nextPageToken,files(id,name,mimeType,modifiedTime,size)')}` +
            `&pageSize=200&supportsAllDrives=true&includeItemsFromAllDrives=true` +
            (pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '') +
            auth.keyParam;
          const res = await fetchImpl(url, { method: 'GET', headers: auth.headers, signal: AbortSignal.timeout(8000) });
          if (!res.ok) throw new Error(`drive list HTTP ${res.status}`);
          const data = await res.json();
          for (const f of Array.isArray(data.files) ? data.files : []) {
            const name = cleanStr(f.name || '');
            if (!name) continue;
            const rel = prefix ? `${prefix}/${name}` : name;
            if (f.mimeType === 'application/vnd.google-apps.folder') {
              queue.push({ id: f.id, prefix: rel });
            } else {
              if (/00 PRINT INDEX/i.test(name) && f.mimeType === 'application/vnd.google-apps.document') {
                printIndexFileId = f.id;
              }
              found.push({
                path: rel,
                mod: String(f.modifiedTime || '').slice(0, 10),
                mime: f.mimeType || '',
              });
            }
          }
          pageToken = data.nextPageToken || '';
        } while (pageToken && pages < 5 && found.length < MAX_LIVE_FILES);
      })
    );
  }

  let livePrintIndex = null;
  if (printIndexFileId && auth.headers.Authorization) {
    try {
      const expUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(printIndexFileId)}/export?mimeType=text/plain&supportsAllDrives=true`;
      const r = await fetchImpl(expUrl, { method: 'GET', headers: auth.headers, signal: AbortSignal.timeout(8000) });
      if (r.ok) livePrintIndex = cleanStr(await r.text()).slice(0, 7000);
    } catch {}
  }

  return { found, livePrintIndex };
}

function buildBundledState(note = null) {
  return {
    liveSync: false,
    stale: false,
    source: `bundled-${GABE_DRIVE_CATALOG.snapshotDate}`,
    snapshotDate: GABE_DRIVE_CATALOG.snapshotDate,
    folderName: GABE_DRIVE_CATALOG.folderName,
    totalFiles: GABE_DRIVE_CATALOG.totalFiles,
    liveAddedCount: 0,
    topFolders: GABE_DRIVE_CATALOG.topFolders,
    docs: GABE_DRIVE_CATALOG.docs,
    files: GABE_DRIVE_CATALOG.files,
    note,
  };
}

export async function getGabeDriveState(env = {}, { now = Date.now(), fetchImpl = fetch } = {}) {
  const folderId = String(env.GABE_DRIVE_FOLDER_ID || env.GOOGLE_DRIVE_FOLDER_ID || '').trim();
  const hasCreds = Boolean(
    (env.GOOGLE_DRIVE_REFRESH_TOKEN && env.GOOGLE_DRIVE_CLIENT_ID && env.GOOGLE_DRIVE_CLIENT_SECRET) ||
    env.GOOGLE_SERVICE_ACCOUNT_JSON ||
    env.GABE_DRIVE_API_KEY
  );
  if (!folderId || !hasCreds) {
    return buildBundledState(null);
  }

  const cacheKey = `${folderId}:${env.GOOGLE_DRIVE_CLIENT_ID ? 'oauth' : env.GOOGLE_SERVICE_ACCOUNT_JSON ? 'sa' : 'key'}`;
  if (driveCache && driveCache.key === cacheKey && now - driveCache.at < driveCache.ttl) {
    return driveCache.value;
  }

  try {
    const auth = await getDriveAuth(env, fetchImpl, now);
    if (!auth) return buildBundledState(null);
    const { found, livePrintIndex } = await listLiveFolder(folderId, auth, fetchImpl);

    // Merge live files cleanly on top of bundled 677-file catalog so curated status labels stay intact
    const byPath = new Map();
    for (const tuple of GABE_DRIVE_CATALOG.files) {
      byPath.set(tuple[0].toLowerCase(), [...tuple]);
    }
    let liveAddedCount = 0;
    for (const f of found) {
      const k = f.path.toLowerCase();
      if (byPath.has(k)) {
        const cur = byPath.get(k);
        if (f.mod && f.mod > cur[3]) cur[3] = f.mod;
      } else {
        liveAddedCount += 1;
        const top = f.path.split('/')[0] || '';
        const status = /90 Review|Do Not Print/i.test(f.path)
          ? 'REVIEW ONLY'
          : /99 Archive/i.test(f.path)
          ? 'ARCHIVE'
          : /Ready to print/i.test(f.path)
          ? 'READY (LIVE DRIVE)'
          : 'LIVE DRIVE (NEW)';
        const prod = top === '01 Products' ? (f.path.split('/')[1] || '') : '';
        byPath.set(k, [f.path, status, prod, f.mod || '', 'synced live from Gabe Google Drive']);
      }
    }

    const mergedFiles = [...byPath.values()];
    const topFolders = {};
    for (const tuple of mergedFiles) {
      const top = tuple[0].split('/')[0] || '(root)';
      topFolders[top] = (topFolders[top] || 0) + 1;
    }

    const value = {
      liveSync: true,
      stale: false,
      source: 'live-google-drive',
      snapshotDate: new Date(now).toISOString().slice(0, 10),
      folderName: GABE_DRIVE_CATALOG.folderName,
      totalFiles: mergedFiles.length,
      liveAddedCount,
      topFolders,
      docs: {
        ...GABE_DRIVE_CATALOG.docs,
        ...(livePrintIndex ? { printIndex: livePrintIndex } : {}),
      },
      files: mergedFiles,
      note: null,
    };
    driveLastGood = { at: now, key: cacheKey, value };
    driveCache = { at: now, key: cacheKey, ttl: DRIVE_CACHE_TTL_MS, value };
    return value;
  } catch (err) {
    if (driveLastGood && driveLastGood.key === cacheKey && now - driveLastGood.at < DRIVE_STALE_OK_MS) {
      const staleVal = { ...driveLastGood.value, stale: true, note: `live sync hiccup (${err.message}); using recent cache` };
      driveCache = { at: now, key: cacheKey, ttl: DRIVE_FAILED_TTL_MS, value: staleVal };
      return staleVal;
    }
    const fallback = buildBundledState(`live Drive sync unavailable (${err.message}); using complete ${GABE_DRIVE_CATALOG.snapshotDate} Drive snapshot`);
    driveCache = { at: now, key: cacheKey, ttl: DRIVE_FAILED_TTL_MS, value: fallback };
    return fallback;
  }
}

const STOP = new Set([
  'is', 'in', 'it', 'on', 'at', 'to', 'of', 'or', 'by', 'do', 'my', 'me', 'we', 'an', 'as', 'be', 'if', 'so', 'up', 'no', 'go',
  'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'her', 'was', 'one', 'our', 'out', 'has', 'any', 'yes',
  'what', 'which', 'where', 'when', 'how', 'does', 'this', 'that', 'with', 'from', 'have', 'into', 'here', 'just',
  'gabe', 'gabes', 'shop', 'about', 'there', 'their', 'they', 'them', 'will', 'would', 'should', 'size', 'find', 'list',
  'could', 'please', 'tell', 'show', 'give', 'need', 'needs', 'want', 'file', 'files', 'drive', 'check', 'latest',
  'google', 'folder', 'print', 'printing', 'model', 'models', 'part', 'parts', 'use', 'using', 'current', 'right', 'now',
]);

function tokenize(q) {
  return String(q || '')
    .toLowerCase()
    .replace(/['’]s\b/g, '')
    .replace(/[^a-z0-9.+_-]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP.has(w));
}

function scoreTuple(tuple, tokens, fullQueryLower) {
  const [p, status, product, , reason] = tuple;
  const pathLower = `${p} ${product}`.toLowerCase();
  const metaLower = `${status} ${reason}`.toLowerCase();
  let s = 0;
  if (fullQueryLower.length >= 5 && pathLower.includes(fullQueryLower)) s += 14;
  for (const t of tokens) {
    const wordRe = new RegExp(`(?<![a-z0-9])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9])`);
    if (pathLower.includes(t)) {
      s += t.length >= 5 ? 8 : 5;
      if (wordRe.test(pathLower)) s += 3;
    } else if (metaLower.includes(t)) {
      s += t.length >= 5 ? 2 : 1;
    }
  }
  return s;
}

// Builds a focused, bounded GABE GOOGLE DRIVE context block tailored to the exact question.
export function buildDriveContextForQuestion(question, driveState = null) {
  const st = driveState || buildBundledState();
  const q = String(question || '').trim();
  const ql = q.toLowerCase();
  const tokens = tokenize(q);

  const lines = [];
  const folderSummary = Object.entries(st.topFolders)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([k, v]) => `${k} (${v})`)
    .join(', ');

  lines.push(
    `GABE GOOGLE DRIVE ("${st.folderName}", ${st.totalFiles} files total · ` +
    `${st.liveSync ? `LIVE read-only Drive sync${st.stale ? ' (cached)' : ''}${st.liveAddedCount ? `, +${st.liveAddedCount} new` : ''}` : `full ${st.snapshotDate} mirror; live API ready when Drive secrets are set`})`
  );
  lines.push(`Top folders: ${folderSummary}`);

  // Always check if the question touches Drive files, products, folders, lamps, backings, profiles, or guides
  const wantsReady = /ready to print|ready folder|approved plate|approved file/i.test(ql);
  const wantsReview = /90 review|do not print|review only|decorative circular|blocked/i.test(ql);
  const wantsBacking = /backing|keyhole|cutout|cut x|solid floor|crimson|reliquary|measurement/i.test(ql);
  const wantsDallas = /dallas|death moth|hair fork|deathbloom|death blossom|cat skull|cowboy skull|dead outlaw/i.test(ql);
  const wantsProfile = /profile|tablet|slicer|nozzle|layer height|infill|wall loop|clean\.json|pla temp|bed temp/i.test(ql);
  const wantsPrintIndex = /print index|start here|pyramid head|great knife|great sword|jester girl|graboid keepsake|revision d|r3|r2/i.test(ql);
  const wantsLamps = /lamp|spine|pelvis|bulb holder|shade|pole/i.test(ql);

  const scored = [];
  for (const tuple of st.files) {
    const [p, status] = tuple;
    let sc = scoreTuple(tuple, tokens, ql);
    if (wantsReady && /^ready to print/i.test(p)) sc += 12;
    if (wantsReview && /^90 review/i.test(p)) sc += 12;
    if (wantsLamps && /^06 lamps/i.test(p)) sc += 6;
    if (sc >= 4.5) {
      if (!/archive|old/i.test(ql)) {
        if (/CURRENT|READY/i.test(status)) sc += 1.5;
        if (/ARCHIVE/i.test(status)) sc -= 1.0;
      }
      scored.push({ sc, tuple });
    }
  }
  scored.sort((a, b) => b.sc - a.sc || a.tuple[0].localeCompare(b.tuple[0]));

  // Authoritative Drive docs come FIRST so they are never truncated by long file match lists!
  const docParts = [];
  if (wantsDallas) {
    docParts.push(`DALLAS PRODUCT CARDS (Gabe Drive Google Doc):\n${st.docs.dallasCards.slice(0, 1600)}`);
  }
  if (wantsBacking) {
    const bLines = st.docs.backingMeasurements.split('\n');
    const matched = tokens.length
      ? bLines.filter((l) => tokens.some((t) => l.toLowerCase().includes(t)))
      : bLines;
    const chosen = matched.length ? matched.slice(0, 14) : bLines.slice(0, 12);
    docParts.push(`BACKING MEASUREMENTS (Gabe Drive CSV):\n${chosen.join('\n')}`);
  }
  if (wantsProfile) {
    docParts.push(`TABLET & SLICER PROFILES (Gabe Drive):\n${st.docs.tabletProfiles.slice(0, 800)}\n${st.docs.slicerProfiles.slice(0, 600)}`);
  }
  if (wantsPrintIndex && !wantsDallas) {
    const sections = st.docs.printIndex.split(/\n(?=##+ )/);
    const hits = sections.filter((sec) => tokens.some((t) => sec.toLowerCase().includes(t)));
    const excerpt = (hits.length ? hits.join('\n') : st.docs.printIndex).slice(0, 1400);
    docParts.push(`00 PRINT INDEX (Gabe Drive Google Doc):\n${excerpt}`);
  }

  for (const part of docParts) lines.push(part);

  if (scored.length) {
    lines.push(`Matching files in Gabe's Drive (top ${Math.min(12, scored.length)} of ${scored.length} matches):`);
    for (const { tuple: [p, status, , mod, reason] } of scored.slice(0, 12)) {
      lines.push(`${p} · [${status}]${mod ? ` · ${mod}` : ''}${reason ? ` · ${reason}` : ''}`);
    }
  } else if (/google drive|drive|folder|how many files|catalog|library|stl|3mf|gcode/i.test(ql)) {
    const readyFiles = st.files.filter(([p]) => /^Ready to print/i.test(p));
    const reviewFiles = st.files.filter(([p]) => /^90 Review/i.test(p));
    lines.push(`Ready to print! (${readyFiles.length} files): ${readyFiles.map(([p]) => p.split('/').pop()).join(', ')}`);
    if (reviewFiles.length) {
      lines.push(`90 Review - Do Not Print (${reviewFiles.length} files): ${reviewFiles.slice(0, 8).map(([p]) => p.split('/').pop()).join(', ')}`);
    }
  }

  const out = lines.join('\n');
  return out.length > 4600 ? `${out.slice(0, 4599)}…` : out;
}

export function buildDriveLiveOverview(driveState = null) {
  const st = driveState || buildBundledState();
  const readyFiles = st.files.filter(([p]) => /^Ready to print/i.test(p)).map(([p]) => p.split('/').pop());
  return [
    `GABE GOOGLE DRIVE ("${st.folderName}"): ${st.totalFiles} files indexed (${st.liveSync ? 'live read-only Google Drive sync' : `${st.snapshotDate} full mirror`}).`,
    `Ready to print! folder: ${readyFiles.join(', ') || 'none'}.`,
    `Dallas product cards: Death Moth hair fork (49.39 x 42.59 x 3.29 mm), DeathBloom charm (31.60 x 35.00 x 4.00 mm; do not confuse with Death Blossom hair pin), Cat Skull Frame (skull and frame separate; backing is Review/Exclude), Cowboy Skull (skull and hat separate).`,
    `90 Review - Do Not Print contains review-only files (such as Titan-2-Decorative-Circular-Frame-587-FLOOR-Review-Only.gcode.3mf) that must NOT be printed without Gabe's OK.`,
  ].join('\n');
}

export function clearGabeDriveCache() {
  driveCache = null;
  driveLastGood = null;
  tokenCache = null;
}
