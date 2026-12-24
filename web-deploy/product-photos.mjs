// product-photos.mjs — AUTO-GENERATED from Gabe's public Cozy AF storefront catalog (42 products).
// Used by shop-summary.mjs so every open order item carries its real product photo URL (zero PII).
// Resolution order:
//   1. Live Hub item photo (it.img from /api/data, allowlisted cdn.shopify.com / i.etsystatic.com)
//   2. Feed-wide photo index across all open/recent Hub items (matching lid/pid/title+variant/title)
//   3. Bundled 42-product Cozy AF catalog + shop alias rules (keeps magnets separate from framed plaques)

export const PHOTO_HOSTS = new Set(['cdn.shopify.com', 'i.etsystatic.com']);

export function sanitizePhotoUrl(raw) {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s.startsWith('https://')) return null;
  try {
    const u = new URL(s);
    if (!PHOTO_HOSTS.has(u.hostname) || u.username || u.password || u.port) return null; // exact host, no login or port (Claude Opus review, 20 Dec 2026)
    if (u.hostname === 'cdn.shopify.com' && !u.searchParams.has('width')) {
      u.searchParams.set('width', '240');
    }
    return u.toString();
  } catch {
    return null;
  }
}

export const CATALOG_PHOTOS = [{"t":"Beetle Wall Art","h":"beetle-wall-art-framed-rhinoceros-beetle-gothic-insect-decor-black-beetle-in-ornate-oval-frame","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/47271_0_uwhf.jpg?v=1797190567&width=240"},{"t":"Vampire & Werewolf Framed Skull Set","h":"vampire-werewolf-framed-skull-set-pair-of-framed-skull-wall-art-gothic-horror-decor","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/pair-hero-green-wall.jpg?v=1797043621&width=240"},{"t":"Pyramid Head Magnet Set","h":"pyramid-head-magnet-set-silent-hill","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/01-fridge-front-clean.jpg?v=1796874522&width=240"},{"t":"Jester Mood","h":"jester-mood","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/jester-closeup.jpg?v=1796059169&width=240"},{"t":"Moth Man of Mayhem","h":"moth-man-of-mayhem","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/mothman-held.jpg?v=1796056006&width=240"},{"t":"Pyramid Head Wall Art Set","h":"pyramid-head-wall-art-set-the-executioner-the-great-knife-silent-hill-gothic-frames-the-set","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/44417_6_r4by.jpg?v=1795587562&width=240"},{"t":"Great Knife Wall Art","h":"great-knife-wall-art-pyramid-head-sword-in-gothic-frame-silent-hill-decor-the-great-knife","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/il_fullxfull.8969894451_kgyh.jpg?v=1795903774&width=240"},{"t":"Zhdun Wall Art","h":"homunculus-loxodontus-framed-zhdun-wall-art-the-waiting-one-in-a-gold-frame-gothic-meme-decor","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/il_1140xN.8890634720_9ya9.jpg?v=1795118917&width=240"},{"t":"Blob Fridge Magnet — The Patient One","h":"blob-fridge-magnet-the-patient-one-funny-creature-magnet-weird-kitchen-decor","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/il_1140xN.8938164159_t0b6.jpg?v=1795116334&width=240"},{"t":"Pyramid Head Wall Art","h":"pyramid-head-wall-art-framed-silent-hill-decor-gothic-horror-wall-art-the-executioner","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/pyramid-head-main-held.jpg?v=1795049321&width=240"},{"t":"Gothic Spine Table Lamp — Gold","h":"gothic-spine-table-lamp-gold","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/il_1140xN.8871123974_4hpl_cbc3c4ec-ca5d-4962-b395-082aada88767.jpg?v=1794872115&width=240"},{"t":"Graboid Wall Art","h":"tremors-graboid-wall-art","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/il_1140xN.7161997113_1yq3.jpg?v=1794873416&width=240","v":[["keepsake only","https://cdn.shopify.com/s/files/1/0793/0898/0466/files/graboid-keepsake-framed-20261211.jpg?v=1797026025&width=240"],["keepsake + magnet","https://cdn.shopify.com/s/files/1/0793/0898/0466/files/graboid-pair-default-20261211.jpg?v=1797026025&width=240"]]},{"t":"Carnivorous Plant Decor","h":"spooky-wall-art","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/il_1140xN.8573737486_9w6r.jpg?v=1794871894&width=240"},{"t":"Tremors Fridge Magnet","h":"tremors-graboid-realistic-refrigerator-magnet","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/graboid-action-figure-kevin-bacon.jpg?v=1797529576&width=240","v":[["single magnet","https://cdn.shopify.com/s/files/1/0793/0898/0466/files/graboid-magnet-20261211.jpg?v=1797026027&width=240"]]},{"t":"Rubik's Cube Holder","h":"phantom-rubiks-cube-holdercube-included","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/etsy-4584762749-1-mirror-20261001.jpg?v=1790853810&width=240"},{"t":"Moo Deng the Venerable","h":"realistic-moodeng-the-pygmy-hippo","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/0f94b19f-il_fullxfull.7138380631_tsng.jpg?v=1763174428&width=240"},{"t":"Carnivorous Plant Sculpture","h":"scary-carnivorous-plant","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/30b9cce8-il_fullxfull.4849308091_5rxf.jpg?v=1763174424&width=240"},{"t":"Homunculus Loxodontus","h":"homunculus-loxodontus-meme-figure-margriet-breevoot-sculpture","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/il_1140xN.8905851705_4yeo.jpg?v=1794871625&width=240"},{"t":"Valve Stem Caps","h":"dick-valve-caps-5","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/36800077-il_fullxfull.4792801363_cdld.jpg?v=1763174424&width=240"},{"t":"Skull Tire Valve Caps with Bows, Set of 4","h":"skull-tire-valve-caps-with-black-bows-set-of-4-handmade-gothic-car-accessories","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/il_1140xN.8660428766_pka6.jpg?v=1794873439&width=240"},{"t":"Raven Figurine","h":"edgar-allan-dough-fat-raven-figurine","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/il_1140xN.8604884916_96mh.jpg?v=1794872092&width=240"},{"t":"Siren Wall Art","h":"the-siren-in-gold-frame","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/siren-black-felt-closeup.jpg?v=1797186019&width=240"},{"t":"Cat Skull Wall Art","h":"feline-art-piece","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/il_1140xN.8909418945_byll.jpg?v=1794872080&width=240"},{"t":"Hippo Wall Art","h":"the-gilded-gasp-one-of-one-framed-hippo-wall-relic","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/il_fullxfull.8922126656_wmr9.jpg?v=1796067798&width=240"},{"t":"Spine Floor Lamp","h":"spine-floor-lamp","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/il_1140xN.8919554423_9sms.jpg?v=1794872104&width=240"},{"t":"Rabbit Skull Hair Fork","h":"rabbit-skull-hair-pin-gothic-bunny-hair-fork-handmade-resin-hair-accessory-dark-cottagecore-hair-pin-oddity-hair-comb","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/rabbit_skull_hairpin_worn_gothic.jpg?v=1790233808&width=240"},{"t":"Skull Sculpture","h":"3d-printed-skull-with-cowboy-hat-gothic-western-home-decor-skull-sculpture-desk-shelf-art-unique-gift-sweatshop-engineer","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/il_1140xN.7938941519_7vjn.jpg?v=1794872057&width=240"},{"t":"Ghost Ring Dish","h":"phantom-trinket-holder","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/il_fullxfull.6796767980_tw52.jpg?v=1765321784&width=240"},{"t":"Rib Cage Lamp","h":"ribcage-floor-lamp","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/il_fullxfull.8920517461_h1l0.jpg?v=1795208144&width=240","v":[["gold","https://cdn.shopify.com/s/files/1/0793/0898/0466/files/il_1140xN.8572239158_ruyu.jpg?v=1794871588&width=240"]]},{"t":"Fairy Door","h":"tiny-dungeon-castle-door","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/il_1140xN.7546754725_n494.jpg?v=1794872126&width=240"},{"t":"Fairy Wall Art","h":"the-pondering-goth-fairy","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/il_1140xN.7113966988_8ex1_4957b7f8-2852-420d-8c34-480b482bcd88.jpg?v=1794871577&width=240"},{"t":"Anatomical Heart Decor","h":"the-magnetic-heart-vessel-trinket-holder","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/a5f130e1-il_fullxfull.7133016178_p7e9.jpg?v=1763174428&width=240"},{"t":"Framed Skull Wall Art","h":"raven-skull-replica-in-gothic-ornate-frame","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/raven1.jpg?v=1797002744&width=240"},{"t":"Medusa Wall Art","h":"medusa-in-ornate-snake-pattern-frame","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/il_1140xN.8573733970_58i0.jpg?v=1794872138&width=240"},{"t":"Spine Table Lamp","h":"spine-table-lamp","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/il_1140xN.8871321290_dnz2.jpg?v=1794871727&width=240"},{"t":"Anatomical Heart Art","h":"gothic-anatomical-heart-wall-art-red-or-black-heart-in-ornate-frame","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/il_1140xN.8861436504_i960.jpg?v=1794871598&width=240","v":[["red","https://cdn.shopify.com/s/files/1/0793/0898/0466/files/il_1140xN.7186243343_ekqh.jpg?v=1794871597&width=240"],["red + black pair","https://cdn.shopify.com/s/files/1/0793/0898/0466/files/il_1140xN.7138269180_tqmb.jpg?v=1794871599&width=240"]]},{"t":"Spine Wall Art","h":"crimson-reliquary-the-baroque-spine","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/il_1140xN.8905844179_fnsz.jpg?v=1794873426&width=240"},{"t":"Squid Wall Art","h":"baroque-giant-squid-wall-sculpture-sea-monster-frame-art","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/il_1140xN.8909405827_65a4_daa625f7-f7ea-4974-be0c-a8a4a6533f89.jpg?v=1794872164&width=240"},{"t":"Spine Wall Art","h":"beauty-of-spines-gothic-spine-wall-art-in-ornate-black-frame","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/etsy-4360066113-1-mirror-20261001.jpg?v=1790853640&width=240"},{"t":"Octopus Wall Art","h":"baroque-octopus-wall-sculpture-gothic-nautical-frame-art-dark-ocean-decor","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/a0792430-il_fullxfull.7228262222_5r0w.jpg?v=1763174427&width=240"},{"t":"Werewolf Skull Replica","h":"anatomically-correct-werewolf-skull-in-gothic-frame-horror-collectors-art","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/etsy-4368412420-8679523939-mirror-20261006.jpg?v=1791282355&width=240","v":[["both framed skulls","https://cdn.shopify.com/s/files/1/0793/0898/0466/files/pair-hero-green-wall_d2a69423-c2ff-477c-ba46-9b15040f7fa1.jpg?v=1797287737&width=240"]]},{"t":"Vampire Skull Replica","h":"anatomically-correct-vampire-skull-in-gothic-frame-horror-collectors-art","u":"https://cdn.shopify.com/s/files/1/0793/0898/0466/files/il_fullxfull.8872500388_t9xs.jpg?v=1795208144&width=240"}];

const STOP = new Set(['the', 'and', 'for', 'with', 'in', 'of', 'a', 'an', 'to', 'by', 'on', 'set', 'art', 'wall', 'decor', 'gothic', 'framed', 'ornate', 'frame', '3d', 'printed', 'handmade', 'cozy', 'af']);

function norm(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function wordSet(s) {
  return new Set(norm(s).split(' ').filter((w) => w.length >= 2 && !STOP.has(w)));
}

const INDEXED_CATALOG = CATALOG_PHOTOS.map((c) => ({
  ...c,
  normTitle: norm(c.t),
  words: wordSet(`${c.t} ${c.h.replace(/-/g, ' ')}`),
}));

// High-precision shop alias overrides (keeps magnets separate from framed wall art & single skulls separate from pairs)
const ALIAS_RULES = [
  [/\bgraboid\b.*\bmagnet\b|\btremors\b.*\bmagnet\b/i, (c) => /tremors fridge magnet/i.test(c.t)],
  [/\bgraboid\b|\btremor/i, (c) => /graboid wall art/i.test(c.t)],
  [/\bpyramid head\b.*\bmagnet\b/i, (c) => /pyramid head magnet/i.test(c.t)],
  [/\bpyramid head\b.*(?:\bset\b|\bgreat knife\b|\bpair\b|\bboth\b)/i, (c) => /pyramid head wall art set/i.test(c.t)],
  [/\bgreat knife\b|\bgreat sword\b/i, (c) => /great knife/i.test(c.t)],
  [/\bpyramid head\b/i, (c) => /^pyramid head wall art$/i.test(c.t)],
  [/\brib\s*cage\b/i, (c) => /rib cage lamp/i.test(c.t)],
  [/\bhouse spine\b|\bfloor lamp\b|\blampshade holder\b/i, (c) => /spine floor lamp/i.test(c.t)],
  [/\bspine table lamp\b|\bdesk lamp\b/i, (c) => /spine table lamp/i.test(c.t)],
  [/\baudrey\b|\bcarnivorous plant\b/i, (c) => /carnivorous plant/i.test(c.t)],
  [/\bskull\b.*\bvalve/i, (c) => /skull tire valve/i.test(c.t)],
  [/\bvalve cap|\bvalve stem/i, (c) => /valve/i.test(c.t)],
  [/(?:\bvampire\b.*\bwerewolf\b|\bwerewolf\b.*\bvampire\b)/i, (c) => /vampire.*werewolf/i.test(c.t)],
  [/\bvampire\b.*\bskull\b/i, (c) => /vampire skull replica/i.test(c.t)],
  [/\bwerewolf\b.*\bskull\b/i, (c) => /werewolf skull replica/i.test(c.t)],
  [/\brabbit skull\b|\bhair fork\b/i, (c) => /rabbit skull/i.test(c.t)],
  [/\bcat skull\b/i, (c) => /cat skull/i.test(c.t)],
  [/\braven\b.*\bskull\b/i, (c) => /raven-skull/i.test(c.h)],
  [/\bmoth man\b|\bmothman\b/i, (c) => /moth man/i.test(c.t)],
  [/\bjester\b/i, (c) => /jester/i.test(c.t)],
  [/\bbeetle\b/i, (c) => /beetle/i.test(c.t)],
  [/\bsiren\b/i, (c) => /siren/i.test(c.t)],
  [/\bmoo deng\b/i, (c) => /moo deng/i.test(c.t)],
  [/\bhippo\b/i, (c) => /hippo wall art/i.test(c.t)],
  [/\bblob\b.*\bmagnet\b/i, (c) => /blob fridge magnet/i.test(c.t)],
  [/\bzhdun\b|\bblob\b/i, (c) => /zhdun/i.test(c.t)],
  [/\braven\b/i, (c) => /raven figurine/i.test(c.t)],
  [/\bsquid\b/i, (c) => /squid/i.test(c.t)],
  [/\boctopus\b|\bkraken\b/i, (c) => /octopus|kraken/i.test(c.t)],
  [/\bheart\b/i, (c) => /anatomical heart art/i.test(c.t)],
  [/\bmedusa\b/i, (c) => /medusa/i.test(c.t)],
  [/\bfairy door\b|\bcastle door\b/i, (c) => /fairy door/i.test(c.t)],
  [/\bfairy\b/i, (c) => /fairy wall art/i.test(c.t)],
  [/\bghost\b.*\bdish\b|\btrinket\b/i, (c) => /ghost ring dish/i.test(c.t)],
  [/\brubik/i, (c) => /rubik/i.test(c.t)],
];

export function matchCatalogPhoto(title, variant = '') {
  const full = `${title || ''} ${variant || ''}`.trim();
  if (!full) return null;
  const nt = norm(title);
  const nv = norm(variant);

  // 1. Exact title match (with variant photo check)
  for (const c of INDEXED_CATALOG) {
    if (nt && c.normTitle === nt) {
      if (nv && c.v) {
        const vm = c.v.find(([vt]) => nv.includes(vt) || vt.includes(nv));
        if (vm) return vm[1];
      }
      return c.u;
    }
  }

  // 2. High-precision shop alias rules (with variant photo check)
  for (const [re, pred] of ALIAS_RULES) {
    if (re.test(full)) {
      const hit = INDEXED_CATALOG.find(pred);
      if (hit) {
        if (nv && hit.v) {
          const vm = hit.v.find(([vt]) => nv.includes(vt) || vt.includes(nv));
          if (vm) return vm[1];
        }
        return hit.u;
      }
    }
  }

  // 3. Token overlap fallback
  const mine = wordSet(title);
  if (!mine.size) return null;
  let best = null;
  let bestScore = 0;
  for (const c of INDEXED_CATALOG) {
    let shared = 0;
    for (const w of mine) if (c.words.has(w)) shared += 1;
    const score = shared / Math.max(1, Math.min(mine.size, c.words.size));
    if (shared >= 1 && score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best && bestScore >= 0.5 ? best.u : null;
}

export function buildFeedPhotoIndex(data) {
  const byId = new Map();
  const byTitleVariant = new Map();
  const byTitle = new Map();
  const all = [];
  for (const leg of ['shopify', 'etsy', 'marketplace']) {
    for (const o of Array.isArray(data?.[leg]?.orders) ? data[leg].orders : []) {
      for (const it of Array.isArray(o?.items) ? o.items : []) {
        const url = sanitizePhotoUrl(it?.img || it?.photo);
        if (!url) continue;
        const t = norm(it.title);
        const v = norm(it.variant);
        for (const id of [it.lid && `l${it.lid}`, it.pid && `p${it.pid}`]) {
          if (id && !byId.has(id)) byId.set(id, url);
        }
        if (t && !byTitleVariant.has(`${t}|${v}`)) byTitleVariant.set(`${t}|${v}`, url);
        if (t && !byTitle.has(t)) { byTitle.set(t, url); all.push({ w: wordSet(it.title), url }); }
      }
    }
  }
  return { byId, byTitleVariant, byTitle, all };
}

export function resolveItemPhoto(it, feedIndex) {
  const own = sanitizePhotoUrl(it?.img || it?.photo);
  if (own) return own;
  if (feedIndex) {
    for (const id of [it?.lid && `l${it.lid}`, it?.pid && `p${it.pid}`]) {
      if (id && feedIndex.byId.has(id)) return feedIndex.byId.get(id);
    }
    const t = norm(it?.title);
    const v = norm(it?.variant);
    if (feedIndex.byTitleVariant.has(`${t}|${v}`)) return feedIndex.byTitleVariant.get(`${t}|${v}`);
    if (feedIndex.byTitle.has(t)) return feedIndex.byTitle.get(t);
    const mine = wordSet(it?.title);
    let best = null;
    let bestScore = 0;
    for (const cand of feedIndex.all) {
      let shared = 0;
      for (const w of mine) if (cand.w.has(w)) shared += 1;
      const score = shared / Math.max(1, mine.size, cand.w.size);
      if (shared >= 2 && score > bestScore) { best = cand.url; bestScore = score; }
    }
    if (best && bestScore >= 0.6) return best;
  }
  return matchCatalogPhoto(it?.title, it?.variant);
}
