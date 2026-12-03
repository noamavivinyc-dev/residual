"""Assemble the residual-research Vercel site: the old research demo (moved to /research) plus Legwork's
slides (/), script (/script) and phone page (/scan). Only allowlisted, nonsecret files go in."""
import json, shutil, subprocess, sys, urllib.request
from pathlib import Path

HERE = Path(__file__).parent
OUT = HERE / 'out' / 'vercel-site'
OLD = Path('/Users/noamavivi/Library/Mobile Documents/com~apple~CloudDocs/Documents/kimi/tasks/2026-12-02/16-25-28-73bc5b30/Sideways')
REPO = HERE.parent
LEGWORK = HERE / 'out' / 'site'
RUN = '5999989b7f90'

if OUT.exists():
    shutil.rmtree(OUT)
subprocess.run([sys.executable, '-I', str(OLD / 'scripts/build_hosted_research.py'), '--output', str(OUT)], check=True)
pub = OUT / 'public'
(pub / 'index.html').rename(pub / 'research.html')

for name in ('index.html', 'script.html', 'script.css'):
    shutil.copy2(LEGWORK / name, pub / name)
shutil.copytree(LEGWORK / 'deck', pub / 'deck')

# The phone page, with only the data it shows baked in: no API behind it on Vercel.
a = json.load(urllib.request.urlopen(f'http://127.0.0.1:8877/api/legwork/{RUN}'))
g = a['gaps'][0]
data = {'gaps': [{k: g[k] for k in ('n', 'counts', 'expected_top')}],
        'pick': {'chosen': 0, 'candidates': [{'headline': a['pick']['candidates'][a['pick'].get('chosen') or 0]['headline']}]},
        'room': {'public_url': a['room']['public_url']}, 'rehearsal': bool(a.get('rehearsal'))}
assert data['room']['public_url'].startswith('https://flashpointopinions.com/') and not data['rehearsal']
blob = json.dumps(data, ensure_ascii=False).replace('<', '\\u003c')
page = (REPO / 'static/scan.html').read_text()
slot = '<script type="application/json" id="data"></script>'
assert page.count(slot) == 1
(pub / 'scan.html').write_text(page.replace(slot, f'<script type="application/json" id="data">{blob}</script>'))
for name in ('scan.js', 'scan.css'):
    shutil.copy2(REPO / 'static' / name, pub / name)

cfg = json.loads((OUT / 'vercel.json').read_text())
cfg['rewrites'] = [{'source': '/research', 'destination': '/research.html'},
                   {'source': '/scan', 'destination': '/scan.html'},
                   {'source': '/script', 'destination': '/script.html'}]
(OUT / 'vercel.json').write_text(json.dumps(cfg, indent=2) + '\n')
for bad in ('.env', 'workspace.sqlite3', 'wallet.py', 'legwork.py', 'server.py', 'stage.js'):
    assert not list(OUT.rglob(bad)), bad
# Link the folder to the Vercel project, so `vercel deploy --prod` from it goes to residual-research.
(OUT / '.vercel').mkdir()
(OUT / '.vercel' / 'project.json').write_text(json.dumps({'projectId': 'prj_ero65MCviEZKEGXXFUUMzRgq6CFE',
                                                          'orgId': 'team_i6ajxLrEarUaNWFe6cXUw6T7', 'projectName': 'residual-research'}))
print('\n'.join(sorted(str(p.relative_to(OUT)) for p in OUT.rglob('*') if p.is_file())))
