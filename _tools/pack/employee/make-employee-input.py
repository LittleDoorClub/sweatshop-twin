#!/usr/bin/env python3
"""Employee edition of the SWEATSHOP twin: the pack input and its printer-door file.

21 Dec 2026, Claude orders-labels side session, for orchestrator 3. Anthony, 21 Dec 2026 (summary, relayed by orchestrator 3):
the employee version of the app must NOT have the shop's security cameras, and the employee shouldn't even know there are
security cameras; it has the printer cameras, any kind of practice print, and the current orders. Orchestrator 3 also listed
what stays out: the home print farm (Anthony: his and Gabe's versions only, for now), Gabe's shop knowledge, Ask Gabe/admin,
money/SBA and the AI print door; and no real "Send to printer".

The shared site is never changed. This copies it and changes only the copy, then the copy is packed on its own, so the
employee bundle is built without that code (not just hidden in it).

  make-employee-input.py input <site root> <new folder>
      the pack input: Gabe-only files, the security cameras, Ask Gabe, the AI print door and the old /cam/ printer tiles
      left out; a few exact edits (EDITS below). Every edit must match exactly once, or nothing is written.
  make-employee-input.py door <Gabe's b19/printer-door.mjs> <out file>
      the employee's printer-door.mjs: the same door address, shop printers only (no printer at Gabe's house).
"""
import re, shutil, sys
from pathlib import Path

# Left out of the employee pack input, by path under the site root (a folder leaves out everything in it).
LEAVE_OUT = [
    'wall-models/cx5-home.glb', 'gabe-jobs', 'b19/live-adapter.mjs', 'thumbs/graboid-keyhole-r2.png',  # Gabe-only, as in the practice edition
    'b19/printer-door.mjs',          # Gabe's copy lists his house printers; the employee copy is written after the pack (door)
    'wyze',                          # the shop's security cameras (3D camera, live picture, camera screen)
    'b19/bambu-enclosed-screen.mjs',  # these machines are on the owner's home floor only
    'slicing/native-orca-workspace.mjs', # owner desktop is absent from Crew
    'ask-gabe',                      # Ask Gabe / Virtual Gabe
    'print-agent',                   # the AI print door (agent print requests)
    'printer-cams/printer-cams.mjs', # the older printer tiles that went through the security camera link (/cam/)
]
# Replaced in the copy by this folder's employee versions.
REPLACE = {
    'printer-cams/camera-switch.mjs': 'camera-switch.employee.mjs',  # Cameras screen = printer tiles only
    'printer-cams/door-send.mjs': 'door-send.employee.mjs',          # no real "Send to printer" code at all
    'printer-cams/door-control.mjs': 'door-control.employee.mjs',    # no printer controls (Pause / Resume / Stop) at all
    'printer-cams/door-reprint.mjs': 'door-reprint.employee.mjs',    # A1 Reprint: a plain step only, nothing that can send
    'slicing/gabe-settings-card.mjs': 'gabe-settings-card.employee.mjs',  # Gabe's own OrcaSlicer settings: not in this app
}
# Home print farm (home-farm kit, 3D-Builds/2026-12-21_claude_sweatshop-home-farm): when the site has it, its home/ files
# are swapped for that kit's stand-ins (copied next to this script) and the rest of home/ and the home printers' pictures
# are left out, so the employee bundle carries none of its code, names or words.
HOME_STANDINS = {
    'home/site.mjs': 'home-site.employee.mjs',
    'home/home-machines.mjs': 'home-machines.employee.mjs',
    'home/home-models.mjs': 'home-models.employee.mjs',
    'home/home-scene.mjs': 'home-scene.employee.mjs',
    'home/bambu-enclosed.mjs': 'bambu-enclosed.employee.mjs',
}
# 21 Dec 2026 (home-signin kit, 3D-Builds/2026-12-21_claude_sweatshop-home-signin): the room's signed-in-only file and
# the home printers' pictures (now in home/pictures/) are left out too.
HOME_LEAVE_OUT = ['home/cr-30.mjs', 'home/home-scan-data.mjs', 'home/home-scan-room.mjs', 'home/home-stations.mjs', 'home/home-room.mjs',
                  'home/home-overview.mjs',  # 21 Dec 2026 home twin-review kit: the home room's baked overview
                  'home/pictures'] + [
    f'thumbs/device-{i}.webp' for i in ('caveman', 'titan-3', 'james', 'terminator', 'shadow-x1c', 'h2d', 'godzilla-3', 'godzilla-1')]
# Added to the copy (new files the employee app has and the other editions don't).
ADD = {
    'printer-cams/reprint.mjs': 'reprint.employee.mjs',  # the Reprint hook: switched off, and nothing in it can send
}
# Exact edits in the copy: (file, old, new). Each old text must be found exactly once.
EDITS = [
    ('b19/edition.mjs', "let edition = 'practice';", "let edition = 'employee';"),
    # Security cameras: the camera pair, the 3D camera in the shop, its screen and its return address.
    ('mobile.mjs', "import {createCameraPair} from './wyze/camera-pair.mjs';\n", ''),
    ('mobile.mjs', "const pair=createCameraPair(app,()=>openScreen('bulb'));", 'const pair={show(){}};'),
    ('mobile.mjs', "extraFrame().then(()=>import('./wyze/shop-mount.mjs')).then(cam=>cam.mountBulbCamInShop(opened,{app}))\n"
                   "        .catch(error=>console.error('Bulb Cam:',error));\n      ", ''),
    ('mobile.mjs', "bulb:()=>'',", ''),
    ('mobile.mjs', "const cameraPage=['cameras','bulb'].includes(state.screen);", "const cameraPage=state.screen==='cameras';"),
    ('mobile.mjs', "  if(screen==='bulb'){void sceneAction(scene=>{scene.setMode('orbit');scene.clearFocus()});return;}\n", ''),
    ('mobile.mjs', "deviceMode==='orca'&&state.cameraAngle!=='orbit'&&app.dataset.cameraFeed!=='skyview'?", "deviceMode==='orca'&&state.cameraAngle!=='orbit'?"),
    ('mobile.mjs', "import {openNativeOrca} from './slicing/native-orca-workspace.mjs';\n", ''),
    ('mobile.mjs', "import {HAS_LIVE_CONTROLS, IS_GABE}", "import {HAS_LIVE_CONTROLS}"),
    ('mobile.mjs', re.compile(r"^function openOrcaDesktop\(\)\{\n[\s\S]+?^\}\n", re.M), ''),
    ('mobile.mjs', "mountOrcaSlice(app, {openOrcaLogin: openOrcaDesktop});", "mountOrcaSlice(app);"),
    ('mobile.mjs', "const hasPrivateOrcaDesktop = IS_GABE || location.hostname === 'sweatshop-twin.littledoorclub.workers.dev';\n", ''),
    ('mobile.mjs', re.compile(r"^  device:mode=>\{\n[\s\S]+?^  \},leaveDevice,", re.M), "  device:mode=>showDevice(state.printer,mode==='twin-slicer'?'orca':mode),leaveDevice,"),
    ('mobile.mjs', "if (hasPrivateOrcaDesktop && new URLSearchParams(location.search).get('orca') === '1') openOrcaDesktop();\n", ''),
    ('mobile.mjs', "['live','cameras','bulb'].includes(state.screen)", "['live','cameras'].includes(state.screen)"),
    ('mobile.mjs', "'#skyview':'cameras',", ''),
    # Ask Gabe and the AI print door are not in this edition.
    ('mobile.mjs', "      import('./ask-gabe/mount.mjs').then(gabe=>gabe.mountAskGabeIfSignedIn()).catch(error=>console.error('Ask Gabe:',error));\n", ''),
    ('mobile.mjs', re.compile(r"import '\./print-agent/print-requests\.mjs';[^\n]*\n"), ''),
    ('mobile.css', ",#workshop.mobile-flow[data-screen=bulb]{", '{'),
    ('mobile.css', ",#workshop[data-screen=bulb]>.header{", '{'),
    ('mobile.css', "#workshop:is([data-screen=cameras],[data-screen=bulb]) #workflow{", '#workshop[data-screen=cameras] #workflow{'),
    ('mobile.css', re.compile(r"#shopCams\{[^\n]*\}\n"), ''),
    ('mobile.css', re.compile(r"(?:#workshop(?:\.mobile-flow)?\[data-screen=bulb\][^\n]*\n){4}"), ''),
    ('b19/screens.mjs', ",body:has(#bulbcamPanel:not([hidden])) #b19Badges", ''),
    # Sign-in links: the employee app's sign-in is its PIN screen, at any address.
    ('b19/signin-hint.mjs', "export const signinURL = () => '/cam/login?back=' + encodeURIComponent(location.pathname + location.search);",
                            "export const signinURL = () => '/';"),
    ('b19/signin-hint.mjs', "    if (location.hash === '#skyview') history.replaceState(history.state, '', location.pathname + location.search);\n", ''),
    ('orders-live/orders-live.mjs', "camBase = new URL('../cam/', import.meta.url).href.replace(/\\/$/, ''),", "camBase = '',"),
    ('orders-live/orders-live.mjs', "return `${camBase}/login?back=${encodeURIComponent(location.pathname + location.search)}`;", "return '/';"),
    # Home print farm: only the printers in the shop, from the door's live list and from the file alike.
    ('printer-cams/door-link.mjs', ".filter(p => p.name).map(fixSite);", ".filter(p => p.name).map(fixSite).filter(inShop);"),
    ('printer-cams/door-link.mjs', ".filter(x => typeof x.name === 'string' && x.name.trim()).map(fixSite);",
                                   ".filter(x => typeof x.name === 'string' && x.name.trim()).map(fixSite).filter(inShop);"),
    ('printer-cams/door-link.mjs', "if (typeof raw?.name !== 'string' || !raw.name.trim()) continue;",
                                   "if (!link.printers.some(printer => printer.name === raw?.name)) continue;"),
    ('printer-cams/door-link.mjs', " : /^home$/i.test(site) ? \"At Gabe's house\"", ''),
    ('printer-cams/door-cams.mjs', "const title = home ? `At Gabe's house · ${home}` + (other ? `+${other}` : '') : `Not in the 3D shop · ${away.length}`;",
                                   "const title = `Not in the 3D shop · ${away.length}`;"),
    # Printer cameras off the shop network: they say so, without naming anything else (orchestrator 3, 21 Dec 2026:
    # "Build the rest so the cameras say 'needs the shop network' instead of breaking").
    ('printer-cams/door-cams.mjs', "const OFF_TEXT = 'Turn on Tailscale to see the live printers';",
                                   "const OFF_TEXT = 'Printer cameras need the shop network';"),
    ('printer-cams/door-cams.mjs', "const OFF_MORE = \"The printer cameras come from Gabe's own network. Turn on the Tailscale app on this device, then come back here. If the browser asked about devices on your local network, choose Allow.\";",
                                   "const OFF_MORE = \"The printer cameras come from the shop's private network, and this phone isn't on it yet. Everything else in the app works. Gabe can add this phone to the shop network with the Tailscale app.\";"),
    ('printer-cams/door-cams.mjs', "t.chip.textContent = 'Tailscale off'", "t.chip.textContent = 'Offline'"),
    ('printer-cams/door-cams.mjs', "off: 'Tailscale off'", "off: 'needs the shop network'"),
    ('printer-cams/door-cams.mjs', "t.ph.textContent = off ? 'Turn on Tailscale'", "t.ph.textContent = off ? 'Needs the shop network'"),
    ('printer-cams/door-cams.mjs', "`<small>${off ? 'Turn on Tailscale'", "`<small>${off ? 'needs the shop network'"),
    # The Reprint hook (switched off) in each printer's camera view. Since the A1 Reprint kit (21 Dec 2026) it shows the
    # plain step "Clear the plate, then tap Reprint on the A1's own screen." on a finished or failed A1 (text only).
    ('printer-cams/door-cams.mjs', "import {machines} from '../machines.mjs';\n",
                                   "import {machines} from '../machines.mjs';\nimport {reprintSlot, wireReprint} from './reprint.mjs';\n"),
    ('printer-cams/door-cams.mjs', "<p></p></details></div><img alt=",
                                   "<p></p></details></div>${reprintSlot(p.name, link.mode === 'live' ? link.statusOf(p.name) : null, p)}<img alt="),
    ('printer-cams/door-cams.mjs', "  document.body.append(dlg);\n  const img = dlg.querySelector('img'), st",
                                   "  document.body.append(dlg);\n  wireReprint(dlg, p, link);\n  const img = dlg.querySelector('img'), st"),
    ('b19/screens.mjs', "import {createEnclosedScreen} from './bambu-enclosed-screen.mjs';\n", ''),
    ('b19/screens.mjs', "{Giga:createGigaScreen, H2D:createEnclosedScreen, X1C:createEnclosedScreen}[model] ?? createBambuScreen",
                      "model === 'Giga' ? createGigaScreen : createBambuScreen"),
    ('b19/screens.mjs', "(paint area, corner shelves, Bulb Cam), so they never cover", "(paint area, corner shelves), so they never cover"),
    ('mobile.css', "the tabs, the Ask Gabe pill and any open card", "the tabs and any open card"),
    # Practice slicing only: the practice cloud slicer, never Gabe's own route or the shop computer's slicer.
    ('slicing/orca-slice.mjs', "IS_GABE ? '/api/slicer/v1' : ", ''),
    ('slicing/orca-slice.mjs', "apiBase = new URL('../cam/slice', import.meta.url).href,", "apiBase = '',"),
    ('slicing/orca-menu.mjs', "(api.slicerBase || '/api/slicer/v1')", "(api.slicerBase || '')"),
    # No shop link to the real printers in this app (Gabe's shop bridge).
    ('b19/screens.mjs', "if (BRIDGE_URL) import('./live-adapter.mjs').then(", "if (BRIDGE_URL) Promise.reject(new Error('no shop link in this app')).then("),
]


def fail(msg):
    raise SystemExit('make-employee-input: ' + msg)


def make_input(site, out):
    site, out = Path(site).resolve(), Path(out)
    home = (site / 'home' / 'site.mjs').is_file()
    replace = {**REPLACE, **(HOME_STANDINS if home else {})}
    leave_out = LEAVE_OUT + (HOME_LEAVE_OUT if home else [])
    if out.exists():
        fail(f'{out} already exists')
    for need in ['index.html', 'mobile.mjs', 'b19/edition.mjs'] + list(replace):
        if not (site / need).is_file():
            fail(f'{site} has no {need}')
    here = Path(__file__).resolve().parent
    texts = {}
    for name, old, new in EDITS:   # check every edit before writing anything
        s = texts.get(name)
        if s is None:
            s = (site / name).read_text()
        n = len(old.findall(s)) if hasattr(old, 'findall') else s.count(old)
        if n != 1:
            fail(f'{name}: expected the edit anchor once, found it {n} times: {getattr(old, "pattern", old)[:90]!r}')
        texts[name] = old.sub(new, s, count=1) if hasattr(old, 'sub') else s.replace(old, new, 1)

    def skip(rel):
        p = rel.as_posix()
        return (rel.name == '.DS_Store' or rel.name.startswith('._') or rel.name.endswith('.orig') or
                any(p == x or p.startswith(x + '/') for x in leave_out))

    for f in sorted(site.rglob('*')):
        rel = f.relative_to(site)
        if f.is_file() and not skip(rel):
            d = out / rel
            d.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(f, d)
    for rel, src in replace.items():
        shutil.copyfile(here / src, out / rel)
    for rel, src in ADD.items():
        if (out / rel).exists():
            fail(f'{rel} already exists in the site; the employee copy would overwrite it')
        shutil.copyfile(here / src, out / rel)
    for name, s in texts.items():
        (out / name).write_text(s)
    for x in leave_out:
        if (out / x).exists():
            fail(f'{x} is still in the employee input')
    print(f'employee pack input OK: {sum(1 for p in out.rglob("*") if p.is_file())} files, {len(EDITS)} edits, '
          f'{len(replace)} files replaced, {len(ADD)} added, left out: {", ".join(leave_out)}')


def make_door(src, out):
    s = Path(src).read_text()
    base = re.findall(r"export const DOOR_BASE = '(https://[^']+)';", s)
    if len(base) != 1:
        fail('DOOR_BASE not found once in ' + str(src))
    fixes = dict(re.findall(r"'([^']+)': '([^']+)'", s.split('export const SITE_FIXES', 1)[1])) if 'export const SITE_FIXES' in s else {}
    rows = re.findall(r"\{name: '([^']+)', family: '([^']+)', site: '([^']+)'\}", s)
    if not rows:
        fail('no printers found in ' + str(src))
    shop = [(n, f) for n, f, site in rows if fixes.get(n, site).lower() == 'sweatshop']
    if not shop:
        fail('no shop printers in ' + str(src))
    lines = ',\n'.join(f"  {{name: '{n}', family: '{f}', site: 'Sweatshop'}}" for n, f in shop)
    Path(out).write_text(
        "// Printer door for the employee app (written by _tools/pack/employee/make-employee-input.py from Gabe's copy).\n"
        "// Same door address as Gabe's app; the printer list is the shop's printers only. Read only: the app only GETs\n"
        "// printers, status and cam/<name> here. Nothing starts, stops or queues a print.\n"
        f"export const DOOR_BASE = '{base[0]}';\n"
        f"export const DOOR_PRINTERS = [\n{lines},\n];\n"
        # Site fixes of the shop printers (21 Dec 2026, member-tailscale kit): the employee app reads the door's own list,
        # which puts Titan-4 at "Medusa"; Gabe's printer-door.mjs says it is in the shop (Gabe, 20 Dec 2026, in its comment).
        "export const SITE_FIXES = {" + ', '.join(f"'{n}': 'Sweatshop'" for n, _ in shop if n in fixes) + "};\n")
    print(f'employee printer door OK: {len(shop)} shop printers ({len(rows) - len(shop)} others left out)')


if __name__ == '__main__':
    if len(sys.argv) == 4 and sys.argv[1] == 'input':
        make_input(sys.argv[2], sys.argv[3])
    elif len(sys.argv) == 4 and sys.argv[1] == 'door':
        make_door(sys.argv[2], sys.argv[3])
    else:
        fail('usage: make-employee-input.py input <site root> <new folder> | door <printer-door.mjs> <out file>')
