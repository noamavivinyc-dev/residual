# Pitch: slides, script and the public site

- `script.py` is the 3-minute script. It feeds the slides' speaker notes, `/script`, and `docs/PITCH-SCRIPT.md`.
- `build.py` writes the slides for the claude.ai deck (`project/`), local previews (`out/render/`) and the hosted
  deck and script page (`out/site/`). The QR code opens whatever `qr_url.txt` says.
- `assemble.py` builds `out/vercel-site/`: the old research demo (from the Kimi checkout, moved to `/research`)
  plus the slides (`/`), script (`/script`), phone page (`/scan`, with the real run's numbers baked in) and a
  view-only copy of the demo (`/demo`: the run up to the draft, no File button, none of the room's written answers).
  Rerun it and redeploy after the pitch to show the filed story.
  It needs the server running on port 8877, and only copies allowlisted, nonsecret files.
- `serve_site.py` serves that folder on port 8892 with the same security headers as Vercel.

```
python3 build.py && python3 assemble.py && cp out/site/PITCH-SCRIPT.md ../docs/
cd out/vercel-site && vercel deploy --prod
```
