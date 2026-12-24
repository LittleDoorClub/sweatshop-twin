#!/usr/bin/env python3
"""Scan a packed employee edition for anything it must not have (21 Dec 2026, Claude orders-labels side session).

  scan-employee.py <employee folder> [<Gabe's b19/printer-door.mjs>]

<employee folder> is the deploy-ready folder: the Worker files (*.mjs, wrangler.jsonc) and workshop/ (every served file).
Every file's content is read, with gzip payloads decoded first. The scan fails on any hit of:
  - the shop's security cameras: their names, files, screens and routes (orchestrator 3 relaying Anthony, 21 Dec 2026:
    the employee shouldn't even know there are security cameras);
  - the parts orchestrator 3 listed as not in the employee edition: Ask Gabe, Gabe's shop knowledge, the AI print door,
    Gabe's own slicer route, the shop link adapter, money/SBA, and Gabe's house (the home print farm);
  - with Gabe's printer-door.mjs given: any of his house printers' names (by the door's own list), and the door's address
    anywhere but workshop/b19/printer-door.mjs.
Prints each hit with its file and a little text around it. Exit 0 = clean.
"""
import gzip
import re, sys
from pathlib import Path

# (label, pattern, also in binary files). Binary files (models, pictures, packed data) are only checked for the long names;
# short words like "SBA" turn up by chance in compressed bytes.
CHECKS = [
    ('security cameras', rb'wyze|sky ?view|bulb ?cam|security[ -]?cam|\bshop ?cams?\b|camera-pair|#bulbcampanel|data-camera-feed|camerafeed', True),
    ('security camera routes', rb"/cam/(?:status|frame|stream|hls|login|slice|2\b)|['\"`]/cam['\"`/?]|\.\./cam/|/cam\?", False),
    ('Ask Gabe', rb'ask-gabe|askgabe|ask gabe|virtual gabe', True),
    ("Gabe's shop knowledge", rb'gabe brain addendum|gabe-knowledge|buildknowledgeblock', True),
    ('AI print door', rb'print-requests|print-agent|/print/jobs|agent_keys|sweatshop-print-agent', True),
    ("Gabe's slicer route", rb"""['"`(]/api/(?:slicer/v1|orca-workspace)""", False),
    ('shop link adapter', rb'live-adapter|"bearer"', False),
    ('money / SBA', rb'\bsba\b|payroll|\brevenue\b|\bprofit\b', False),
    # "Gabe's House Lamp" is a product folder's name, not his house.
    ("Gabe's house", rb"gabe(?:'|\\u2019|\xe2\x80\x99)s house(?! lamp)|gabes house|home print|print farm", True),
]
BINARY = re.compile(r'\.(?:gz|bin|glb|webp|png|jpe?g|ktx2|wasm|ico|woff2?|mp4|webm|apk|zip)$', re.I)




def main():
    if len(sys.argv) not in (2, 3):
        raise SystemExit(__doc__)
    root = Path(sys.argv[1]).resolve()
    if not (root / 'workshop' / 'index.html').is_file():
        raise SystemExit(f'{root} has no workshop/index.html')
    checks = [(label, re.compile(p, re.I), binary) for label, p, binary in CHECKS]
    door_file = root / 'workshop' / 'b19' / 'printer-door.mjs'
    if len(sys.argv) == 3:
        gabe = Path(sys.argv[2]).read_text()
        fixes = dict(re.findall(r"'([^']+)': '([^']+)'", gabe.split('export const SITE_FIXES', 1)[1])) if 'export const SITE_FIXES' in gabe else {}
        house = [n for n, site in re.findall(r"\{name: '([^']+)', family: '[^']+', site: '([^']+)'\}", gabe)
                 if fixes.get(n, site).lower() != 'sweatshop']
        if house:
            # Door names as written in code or JSON ('Caveman', "Caveman", >Caveman<). Names only, never their sites.
            checks.append(("Gabe's house printers", re.compile(
                rb"""(?<=['"`>])(?:""" + b'|'.join(re.escape(n.encode()) for n in house) + rb""")(?=['"`<])"""), True))
        host = re.findall(r"https://([^/'\"]+)", gabe)
        if host:
            checks.append(("printer door address outside b19/printer-door.mjs", re.compile(re.escape(host[0].encode()), re.I), True))
    hits, files = [], 0
    for f in sorted(root.rglob('*')):
        if not f.is_file() or 'node_modules' in f.parts or '.wrangler' in f.parts:
            continue
        files += 1
        data = f.read_bytes()
        rel = f.relative_to(root).as_posix()
        binary = bool(BINARY.search(f.name))
        if data.startswith(b'\x1f\x8b'):
            try:
                data = gzip.decompress(data)
            except (OSError, EOFError) as error:
                hits.append(f'invalid gzip payload: {rel}: {error}')
                continue
        for label, rx, in_binary in checks:
            if binary and not in_binary:
                continue
            if label.startswith('printer door address') and f == door_file:
                continue
            for m in rx.finditer(data):
                a, b = max(0, m.start() - 50), min(len(data), m.end() + 50)
                ctx = data[a:b].decode('utf-8', 'replace').replace('\n', ' ')
                hits.append(f'{label}: {rel}: …{ctx}…')
                if sum(1 for h in hits if h.startswith(label + ': ' + rel)) >= 3:
                    break
    for h in hits:
        print('HIT', h)
    print(f'scanned {files} files in {root}: ' + ('CLEAN' if not hits else f'{len(hits)} hit(s)'))
    sys.exit(1 if hits else 0)


if __name__ == '__main__':
    main()
