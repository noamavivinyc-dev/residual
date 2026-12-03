// Encode test strings with static/qr.js (versions 1-10). Usage: node scripts/qr_cases.js static/qr.js > cases.json
// then decode with Apple CoreImage + Vision: swift scripts/qr_decode.swift cases.json
const QR = require(require('path').resolve(process.argv[2]));
const base = 'https://flashpointopinions.com/0b7c2a8e-91f4-4d2b-a5e3-7c1f9e2d4b6a';
const cases = ['hi', 'https://x.co/abc', 'https://flashpointopinions.com/abc', base,
  base + '?r=room&lang=en', base + '?' + 'q'.repeat(40), base + '?' + 'z'.repeat(60),
  base + '?' + 'y'.repeat(85), base + '?' + 'w'.repeat(112), base + '?' + 'v'.repeat(140), 'Ünïcødé ✓ ' + base, 'https://flashpointopinions.com/' + 'a'.repeat(20), base + '?' + 'u'.repeat(28)];
const out = cases.map(t => { const r = QR.encode(t); return { text: t, version: r.version, mask: r.mask, size: r.size, rows: r.dark.map(row => row.map(v => v ? 1 : 0).join('')) }; });
console.log(JSON.stringify(out));
