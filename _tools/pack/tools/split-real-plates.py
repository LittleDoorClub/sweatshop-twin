# Moves the real plate list out of the public app bundle (20 Dec 2026).
# Reads the generated real-plates.mjs (make-plates-data.py output, Build 19 stage copy) and writes:
#   <out>/real-jobs/plates.json  - Gabe's real plates, served only to signed-in people (public Worker MEMBERS_ONLY)
#   <out>/real-plates.mjs        - loads that file when signed in (b19/members.mjs); else one made-up practice plate
# The practice plate's numbers come from <out>/practice-jobs/<key>.json (make-practice-plates.mjs).
# Run: python3 -I split-real-plates.py <site real-plates.mjs> <out site root> [site root with practice-jobs/]
# make-plates-data.py also calls split(text, out, site) directly.
import sys, os, re, json
def split(text, out, site=None):
  plates, current = {}, None
  for line in text.splitlines():
      m = re.match(r"\s*'([a-z0-9-]+)': Object\.freeze\(\[", line)
      if m: current = m.group(1); plates[current] = []; continue
      m = re.match(r'\s*p\((\{.*\})\),\s*$', line)
      if m: plates[current].append(json.loads(m.group(1)))
  assert plates and all(plates.values()), 'no plates parsed'
  header = [l for l in text.splitlines() if l.startswith('//')][:5]
  os.makedirs(os.path.join(out, 'real-jobs'), exist_ok=True)
  json.dump(plates, open(os.path.join(out, 'real-jobs', 'plates.json'), 'w'), indent=1, ensure_ascii=False)
  key = 'practice-coasters-x4'
  meta_path = os.path.join(out, 'practice-jobs', key + '.json')
  if not os.path.exists(meta_path) and site: meta_path = os.path.join(site, 'practice-jobs', key + '.json')
  meta = json.load(open(meta_path))
  practice = dict(key=key, folder='practice-jobs', title='Practice coasters', count=4, material='PLA',
                  seconds=meta['estimatedTimeSeconds'], grams=meta['estimatedMaterialGrams'], file='Practice coasters x4.gcode',
                  status='PRACTICE', profileNote='Made-up practice plate (not a shop product) · sign in for Gabe\'s real plates',
                  dataSHA256=meta['dataSHA256'], practice=True)
  js = header + [
   "// Signed in (b19/members.mjs): the list is read from real-jobs/plates.json, which the public Worker serves only to",
   "// signed-in people (Anthony, 20 Dec 2026: \"i do not want them to be publicly available but i want them to be available",
   "// to anyone who signed in\"). Signed out: one made-up practice plate on every printer (practice-jobs/), nothing of Gabe's.",
   "import {HAS_GABE_JOBS} from './b19/edition.mjs';",
   "import {MEMBERS} from './b19/members.mjs';",
   f"const PRACTICE_PLATE = {json.dumps(practice, ensure_ascii=False)};",
   f"const PRACTICE = Object.fromEntries({json.dumps(list(plates))}.map(id => [id, [PRACTICE_PLATE]]));",
   "async function membersPlates() {",
   "  try {",
   "    const reply = await fetch(new URL('./real-jobs/plates.json', import.meta.url), {cache: 'no-cache'});",
   "    if (!reply.ok) throw new Error('status ' + reply.status);",
   "    return await reply.json();",
   "  } catch (error) { console.warn('Real plates not loaded; showing the practice plate:', error.message); return null; }",
   "}",
   "const ALL_PLATES = (MEMBERS && await membersPlates()) || PRACTICE;",
   "// Gabe's sliced keyhole backing R2 runs only in Gabe's copy and on the private claude.ai link, as before",
   "// (Anthony, 19 Dec 2026, summary: run the latest Graboid as practice prints in Gabe's version, not ours).",
   "export const REAL_PLATES = Object.freeze(Object.fromEntries(Object.entries(ALL_PLATES)",
   "  .map(([id, list]) => [id, Object.freeze(list.filter(plate => !plate.gabeOnly || HAS_GABE_JOBS).map(plate => Object.freeze(plate)))])));",
   "export const REAL_PLATE_KEYS = Object.freeze([...new Set(Object.values(REAL_PLATES).flat().map(plate => plate.key))]);",
   "export const realPlatesFor = id => REAL_PLATES[id] ?? [];", ""]
  open(os.path.join(out, 'real-plates.mjs'), 'w').write('\n'.join(js))
  print('plates.json:', {k: len(v) for k, v in plates.items()}, '| practice', practice['seconds'], 's', practice['grams'], 'g')

if __name__ == '__main__':
  split(open(sys.argv[1]).read(), sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None)
