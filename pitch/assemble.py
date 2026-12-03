"""Assemble the residual-research Vercel site: the old research demo (moved to /research) plus Legwork's
slides (/), script (/script), phone page (/scan) and a view-only copy of the demo (/demo).
Only allowlisted, nonsecret files go in."""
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

# The demo, view-only: the stage with the run baked in. Filing needs the presenter's laptop, so it is off here.
# Only what the stage shows goes in: the run's log (time, step, message), its dollar totals and caps, and what each
# step produced. No receipts, wallet or payment records. Real people's written answers stay out too; the filed
# story's checked quotes are the only words of theirs that get published.
def keep(d, keys):
    return {k: d[k] for k in keys if k in (d or {})}
def rows(rs, drop=()):
    return [{'answers': {k: v for k, v in (r.get('answers') or {}).items() if k not in drop}} for r in rs or []]
room = a.get('room') or {}
open_room = {q['label'] for q in (room.get('questionnaire') or {}).get('questions', []) if q.get('type') == 'open'}
demo = {'id': a['id'], 'status': a.get('status'), 'rehearsal': bool(a.get('rehearsal')),
        **keep(a, ('created_at', 'beat', 'audience', 'expect_sha256', 'spent', 'limits')),
        'events': [keep(e, ('at', 'stage', 'message')) for e in a.get('events', [])],
        'sources': [keep(s, ('id', 'title', 'url', 'domain')) for s in a.get('sources', [])],
        'pick': a['pick'], 'expect': keep(a['expect'], ('questions', 'written_at')), 'gaps': a.get('gaps', []),
        'surprise': {'finding': (a.get('surprise') or {}).get('finding', '')},
        'waves': [{'rows': rows(w.get('rows')), 'questionnaire': w.get('questionnaire') or {'questions': []}} for w in a.get('waves', [])],
        'draft': a['draft'], 'filed': a.get('filed'),
        'room': {**keep(room, ('public_url', 'scan_url', 'questionnaire', 'comparison')), 'rows': rows(room.get('rows'), open_room)}}
assert not demo['rehearsal'] and demo['room']['public_url'].startswith('https://flashpointopinions.com/')
blob = json.dumps(demo, ensure_ascii=False).replace('<', '\\u003c')
page = (REPO / 'static/stage.html').read_text()
assert page.count(slot) == 1 and page.count('href="/assignments"') == 1
page = page.replace(slot, f'<script type="application/json" id="data">{blob}</script>')
(pub / 'demo.html').write_text(page.replace('href="/assignments" aria-label="Legwork: all assignments"', 'href="/" aria-label="Legwork: the slides"'))
for name in ('stage.js', 'stage.css', 'qr.js'):
    shutil.copy2(REPO / 'static' / name, pub / name)

# Real class survey: publish only safe study metadata and aggregates, never raw answers or receipts.
class_study = json.load(urllib.request.urlopen('http://127.0.0.1:8877/api/atlas/a9828d8b45f5'))
class_study = {k:v for k,v in class_study.items() if k not in ('wallet','busy','provider_reply')}
assert class_study.get('public_url','').startswith('https://flashpointopinions.com/')
blob = json.dumps(class_study,ensure_ascii=False).replace('<','\\u003c')
demo_page = (pub / 'demo.html').read_text().replace('<script src="/qr.js"></script>', '<script type="application/json" id="atlas-study">'+blob+'</script>\n<script src="/qr.js"></script>')
(pub / 'demo.html').write_text(demo_page)
shutil.copytree(REPO / 'static/assets/maps',pub / 'assets/maps',dirs_exist_ok=True)
# The old phone landing URL now opens the class survey directly.
survey=class_study['public_url']
(pub / 'scan.html').write_text('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Legwork class survey</title><link rel="stylesheet" href="/scan.css"></head><body><main><h1>What should come first?</h1><p>Amherst and Belchertown. Four short questions, anonymous and voluntary.</p><p><a href="'+survey+'">Open the live survey</a></p><p>Independent student prototype, not an official town survey.</p></main></body></html>')

cfg = json.loads((OUT / 'vercel.json').read_text())
cfg['rewrites'] = [{'source': '/research', 'destination': '/research.html'},
                   {'source': '/scan', 'destination': '/scan.html'},
                   {'source': '/script', 'destination': '/script.html'},
                   {'source': '/demo', 'destination': '/demo.html'}]
(OUT / 'vercel.json').write_text(json.dumps(cfg, indent=2) + '\n')
for bad in ('.env', 'workspace.sqlite3', 'wallet.py', 'legwork.py', 'server.py', 'flashpoint.py', 'legwork.js'):
    assert not list(OUT.rglob(bad)), bad
# Link the folder to the Vercel project, so `vercel deploy --prod` from it goes to residual-research.
(OUT / '.vercel').mkdir()
(OUT / '.vercel' / 'project.json').write_text(json.dumps({'projectId': 'prj_ero65MCviEZKEGXXFUUMzRgq6CFE',
                                                          'orgId': 'team_i6ajxLrEarUaNWFe6cXUw6T7', 'projectName': 'residual-research'}))
print('\n'.join(sorted(str(p.relative_to(OUT)) for p in OUT.rglob('*') if p.is_file())))
