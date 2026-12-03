import html as H, json, pathlib, re, subprocess
import script

here = pathlib.Path(__file__).parent
proj = here / 'project'
js = (here / 'embed.js').read_text()
assert '</' not in js and not re.search(r'<[A-Za-z!/?]', js) and not re.search(r'&[A-Za-z#]', js)


CFGS = []


def embed(cfg):
    CFGS.append(cfg)
    page = ('<style>html,body{margin:0;height:100%;overflow:hidden;background:transparent}'
            'canvas{display:block;width:100%;height:100%}</style><canvas id="c"></canvas>'
            '<script>var CFG=' + json.dumps(cfg, separators=(',', ':')) + ';\n' + js + '</script>')
    assert len(page.encode()) <= 16000, len(page.encode())
    return ('<x-embed style="position:absolute; left:0px; top:0px; width:1920px; height:1080px;">'
            + page + '</x-embed>')


# What the room's QR code opens: the hosted phone page (which opens the survey), or the survey itself.
# Without it the QR spot stays a dashed placeholder.
ROOM = (here / 'qr_url.txt').read_text().strip() if (here / 'qr_url.txt').exists() else ''
assert not ROOM or re.fullmatch(r'https://(flashpointopinions\.com/[0-9a-fA-F-]{36}|[a-z0-9-]+\.vercel\.app/scan)', ROOM), ROOM
SITE = 'https://residual-research.vercel.app'
QR_JS = str(here.parent / 'static' / 'qr.js')


def qr(left, top, size, wait, cls='rise d3'):
    if not ROOM:
        return f'<div class="pin qr-box {cls}" style="{pin(left, top, size, size)}"><p class="qr-wait">{wait}</p></div>'
    svg = subprocess.run(['node', '-e', 'process.stdout.write(require(process.argv[1]).svg(process.argv[2]))', QR_JS, ROOM],
                         check=True, capture_output=True, text=True).stdout
    assert svg.startswith('<svg') and '<script' not in svg
    return f'<div class="pin qr-live {cls}" style="{pin(left, top, size, size)}">{svg}</div>'


def pin(left, top, width, height=None):
    s = f'left:{left}px; top:{top}px; width:{width}px;'
    if height: s += f' height:{height}px;'
    return s


cover = f'''<section id="cover" data-transition="fade">
{embed({"mode": "word", "text": "Legwork", "box": {"x": 128, "y": 140, "w": 1040, "h": 280}, "n": 2600})}
<h1 class="pin display rise d1" style="{pin(128, 500, 1040)}">An AI reporter<br>that goes and asks.</h1>
<p class="pin lead rise d2" style="{pin(128, 740, 960)}">It reads the local news, finds a story nobody asked students about, writes down a guess, then goes and asks them.</p>
{qr(1312, 140, 480, 'The room’s QR code goes here once its survey is live.')}
<p class="pin qr-h rise d4" style="{pin(1312, 660, 480)}">Scan now. You’re the last round of reporting.</p>
<p class="pin small rise d5" style="{pin(1312, 800, 480)}">Three questions, under a minute.<br>No names.</p>
<aside>{H.escape(script.notes("cover"), quote=False)}</aside>
</section>
'''

cols = [128 + round(i * 342.4) for i in range(5)]
steps = [
    ('Reads', 'Every local story this month. Last night: 18 from 13 outlets.'),
    ('Picks', 'The one where nobody asked the people it affects.'),
    ('Guesses', 'Writes down what it expects them to say, then locks it.'),
    ('Asks', 'Tests its questions on simulated people, then asks real ones.'),
    ('Writes', 'The story, from what people said. Every quote checked.'),
]
step_html = []
for i, (h, p) in enumerate(steps):
    cls = ' blue' if i == 4 else ''
    step_html.append(f'<h3 class="pin step-h{cls} rise d{min(i + 1, 5)}" style="{pin(cols[i], 440, 294)}">{h}</h3>')
    step_html.append(f'<p class="pin small rise d{min(i + 1, 5)}" style="{pin(cols[i], 680, 294)}">{p}</p>')
how = f'''<section id="how" data-transition="fade">
{embed({"mode": "pipe", "x0": 0, "x1": 1920, "y": 590, "spread": 60, "nodes": [c + 8 for c in cols], "blueAt": 3, "k": 900, "n": 1300})}
<h2 class="pin head rise" style="{pin(128, 128, 1560)}">Local news rarely has time to ask the people a story is about. Legwork does the asking.</h2>
{chr(10).join(step_html)}
<p class="pin note rise d5" style="{pin(128, 880, 1200)}">Gray is everything before anyone answers. Blue is real people’s answers.</p>
<aside>{H.escape(script.notes("how"), quote=False)}</aside>
</section>
'''

centers = [1011, 1234, 1457, 1680]
bars = [{"x": c - 54, "y": 360, "w": 108, "h": 480} for c in centers]
labels = ['A lot', 'Some', 'Little or none', 'Not sure']
bar_html = '\n'.join(f'<p class="pin bar-l" style="{pin(c - 110, 862, 220)}">{l}</p>' for c, l in zip(centers, labels))
guess = f'''<section id="guess" data-transition="fade">
{embed({"mode": "bars", "bars": bars, "step": 6, "per": 144, "dx": 950, "dgap": 88, "dy": 232, "ans": [0, 1, 0, 2, 1, 0, 3, 1, 2, 0], "guess": [.08, .22, .52, .18], "fly": 1.0, "loop": 9, "n": 1800})}
<p class="pin small" style="{pin(128, 128, 700)}">Last night: Hampshire College is closing.</p>
<h2 class="pin display rise" style="{pin(128, 196, 700)}">Its guess was off by 40 points.</h2>
<p class="pin lead rise d1" style="{pin(128, 460, 690)}">Before asking, it wrote down that 3 in 10 students would feel the closure. In a test run, 7 of 10 simulated students said they would.</p>
<p class="pin lead rise d2" style="{pin(128, 650, 690)}">So it asked the same ten a follow-up: 5 of 10 named harder scheduling.</p>
<p class="pin note rise d3" style="{pin(128, 800, 690)}">Simulated answers test the questions. The story is filed only from real ones.</p>
<p class="pin note" style="{pin(909, 128, 860)}">Each cluster is one simulated student. Dashed boxes are its locked guess.</p>
{bar_html}
<aside>{H.escape(script.notes("guess"), quote=False)}</aside>
</section>
'''

close = f'''<section id="close" data-transition="fade">
{embed({"mode": "field", "blue": .4, "ramp": 9000, "n": 1600})}
<h2 class="pin display rise" style="{pin(128, 160, 1150)}">A reporter that goes and asks, on every story.</h2>
<p class="pin stat-n rise d1" style="{pin(128, 540, 280)}">18</p>
<p class="pin stat-l rise d1" style="{pin(128, 650, 280)}">local stories read</p>
<p class="pin stat-n rise d2" style="{pin(448, 540, 280)}">2</p>
<p class="pin stat-l rise d2" style="{pin(448, 650, 280)}">rounds of questions</p>
<p class="pin stat-n rise d3" style="{pin(768, 540, 340)}">$2.70</p>
<p class="pin stat-l rise d3" style="{pin(768, 650, 340)}">to report the story</p>
<p class="pin lead rise d4" style="{pin(128, 800, 1200)}">Every quote is checked word for word against the answer it came from.</p>
{qr(1392, 160, 400, 'Room QR code')}
<p class="pin qr-h rise d4" style="{pin(1392, 600, 400)}">Still time to answer.</p>
<aside>{H.escape(script.notes("close"), quote=False)}</aside>
</section>
'''

slides = {'cover': cover, 'how': how, 'guess': guess, 'close': close}
for sid, html in slides.items():
    (proj / 'slides' / f'{sid}.html').write_text(html)
    print(sid, len(html.encode()))

idx = json.loads((proj / 'deck.json').read_text())
idx['order'] = list(slides)
idx['sections'] = {
    's1': {'description': 'What Legwork is, and the room scans in to answer.', 'start': 'cover'},
    's2': {'description': 'How it works, in five steps.', 'start': 'how'},
    's3': {'description': 'Last night’s run: its locked guess was off by 40 points.', 'start': 'guess'},
    's4': {'description': 'What it cost, and the close.', 'start': 'close'},
}
idx['faces'] = {'geist': idx['faces']['geist']}
(proj / 'deck.json').write_text(json.dumps(idx, ensure_ascii=False, indent=2) + '\n')

# local preview: one page per slide, embeds as iframes
css = (proj / 'deck.css').read_text()
out = here / 'out' / 'render'
out.mkdir(parents=True, exist_ok=True)
for f in out.glob('*.html'): f.unlink()
for i, sid in enumerate(slides, 1):
    html = re.sub(r'<aside>.*?</aside>', '', slides[sid], flags=re.S)
    def to_iframe(m):
        inner = m.group(2).replace('&', '&amp;').replace('"', '&quot;')
        return f'<iframe sandbox="allow-scripts" style="{m.group(1)} border:0;" srcdoc="{inner}"></iframe>'
    html = re.sub(r'<x-embed style="([^"]*)">(.*?)</x-embed>', to_iframe, html, flags=re.S)
    doc = f'''<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@300..800&display=block">
<style>html,body{{margin:0;padding:0;background:#333}} section{{position:relative;width:1920px;height:1080px;overflow:hidden}}
{css}</style></head><body>{html}</body></html>'''
    (out / f'{i:02d}-{sid}.html').write_text(doc)

# ---------- the hosted copy: residual-research.vercel.app ----------
# Strict CSP there (script-src 'self'; style-src 'self'), so no inline scripts or style attributes:
# pins become classes, each embed becomes a canvas the deck script drives, and the notes stay hidden until N.
site = here / 'out' / 'site'
(site / 'deck').mkdir(parents=True, exist_ok=True)
embed_js = js
for a, b in [("(function(){\nvar C = CFG, cv = document.getElementById('c'), x = cv.getContext('2d');",
              "window.LegworkEmbed = function(C, cv){\nvar x = cv.getContext('2d'), alive = true;"),
             ("W = innerWidth; H = innerHeight;", "W = 1920; H = 1080;"),
             ("addEventListener('resize', size);\n", ""),
             ("function tick(now){\n  requestAnimationFrame(tick);", "function tick(now){\n  if (!alive) return;\n  requestAnimationFrame(tick);"),
             ("requestAnimationFrame(tick);\n})();", "requestAnimationFrame(tick);\nreturn function(){ alive = false; };\n};")]:
    assert embed_js.count(a) == 1, a
    embed_js = embed_js.replace(a, b)
(site / 'deck' / 'embed.js').write_text('/* Legwork deck: the dot field behind each slide. LegworkEmbed(config, canvas) starts it and returns stop(). */\n' + embed_js)

rules, sections = [], []
for sid, cfg in zip(slides, CFGS):
    s = re.sub(r'<x-embed style="[^"]*">.*?</x-embed>',
               lambda m: f'<canvas class="emb" aria-hidden="true" data-cfg="{H.escape(json.dumps(cfg, separators=(",", ":")))}"></canvas>',
               slides[sid], count=1, flags=re.S)
    n = 0
    def to_class(m):
        global n
        n += 1
        rules.append(f'.x-{sid}-{n} {{ {m.group(2)} }}')
        return f'class="{m.group(1)} x-{sid}-{n}"'
    s = re.sub(r'class="([^"]*)" style="([^"]*)"', to_class, s)
    assert ' style=' not in s and '<script' not in s, sid
    sections.append(s.replace('<aside>', '<aside class="notes">', 1))

viewer_css = '''@font-face { font-family: 'Geist'; src: url(/assets/geist-sans.woff2) format('woff2'); font-weight: 100 900; font-display: swap; }
html, body { margin: 0; height: 100%; background: #0B0B0B; overflow: hidden; -webkit-font-smoothing: antialiased; }
.deck { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; transform-origin: 0 0; }
.deck section { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; overflow: hidden;
  opacity: 0; visibility: hidden; transition: opacity .45s ease, visibility 0s linear .45s; }
.deck section.on { opacity: 1; visibility: visible; transition: opacity .45s ease; }
.deck section:not(.on) .rise { animation: none; }
.emb { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; }
.deck aside { display: none; }
body.show-notes .deck section.on aside { display: block; position: absolute; left: 0; right: 0; bottom: 0; z-index: 5;
  max-height: 46%; overflow: auto; padding: 36px 128px 44px; background: rgba(11, 11, 11, .95);
  border-top: 1px solid #3A3A38; color: #EDEDEC; font-size: 26px; line-height: 1.5; }
.hint { position: fixed; left: 0; right: 0; bottom: 16px; margin: 0; text-align: center; pointer-events: none;
  font: 13px/1.4 Geist, ui-sans-serif, system-ui, sans-serif; color: #8A8A87; transition: opacity .6s ease; }
.hint a { color: inherit; pointer-events: auto; }
.hint.gone { opacity: 0; }
@media (prefers-reduced-motion: reduce) { .deck section, .deck section.on { transition: none; } }
'''
(site / 'deck' / 'deck.css').write_text(viewer_css + '\n' + (proj / 'deck.css').read_text() + '\n/* pinned positions */\n' + '\n'.join(rules) + '\n')
(site / 'deck' / 'deck.js').write_text((here / 'viewer.js').read_text())
(site / 'index.html').write_text(f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0B0B0B">
<title>Legwork: an AI reporter that goes and asks</title>
<meta name="description" content="Legwork reads the local news, writes down what it expects people to say, then goes and asks them.">
<link rel="icon" href="/assets/residual.svg">
<link rel="stylesheet" href="/deck/deck.css">
</head>
<body>
<main class="deck" id="deck" aria-live="polite">
{chr(10).join(sections)}
</main>
<p class="hint" id="hint">Arrow keys or tap to move. N shows the script. <a href="/script">Full script</a></p>
<script src="/deck/embed.js"></script>
<script src="/deck/deck.js"></script>
</body>
</html>
''')

# the script page and its markdown copy
def para(t): return '<p>' + H.escape(t, quote=False) + '</p>'
parts = []
for p in script.PARTS:
    body = []
    if 'steps' in p:
        body.append('<ol class="steps">' + ''.join(
            f'<li><h3>{H.escape(n)}</h3><p class="say">“{H.escape(s, quote=False)}”</p><p class="do">{H.escape(d, quote=False)}</p></li>'
            for n, s, d in p['steps']) + '</ol>')
    else:
        body.append('<div class="say">' + ''.join(para(('“' if i == 0 else '') + t + ('”' if i == len(p['say']) - 1 else '')) for i, t in enumerate(p['say'])) + '</div>')
        body.append('<div class="do">' + ''.join(para(t) for t in p['do']) + '</div>')
    parts.append(f'<section class="part{" backup" if p["slide"] == "guess" else ""}"><header><h2>{H.escape(p["title"])}</h2>'
                 f'<p class="time">{H.escape(p["time"])}</p></header>{"".join(body)}</section>')
qa = ''.join(f'<dt>{H.escape(q)}</dt><dd>{H.escape(a, quote=False)}</dd>' for q, a in script.QUESTIONS)
fb = ''.join(f'<li>{H.escape(f, quote=False)}</li>' for f in script.FALLBACKS)
(site / 'script.html').write_text(f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0B0B0B">
<title>Legwork: the 3-minute pitch script</title>
<link rel="icon" href="/assets/residual.svg">
<link rel="stylesheet" href="/script.css">
</head>
<body>
<main class="sheet">
<h1>The 3-minute pitch</h1>
<p class="lede">Slides 1, 2 and 4 bracket a live demo of the product. Slide 3 is the backup if the demo fails. <a href="/">Open the slides</a></p>
{chr(10).join(parts)}
<section class="part"><header><h2>Likely questions</h2></header><dl>{qa}</dl></section>
<section class="part"><header><h2>If something breaks</h2></header><ul class="fallbacks">{fb}</ul></section>
</main>
</body>
</html>
''')
(site / 'script.css').write_text((here / 'script.css').read_text())
(site / 'PITCH-SCRIPT.md').write_text(script.markdown(SITE + '/', ROOM or SITE + '/scan'))
print('site', site)
