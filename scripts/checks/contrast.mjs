// Measures text contrast in all six environments against the real scenery behind the glass.
// npm run contrast
import { readFileSync } from 'node:fs';
import sharp from 'sharp';

const css = readFileSync(new URL('../../src/styles/themes.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const block = (selector) => {
  const at = css.indexOf(`${selector} {`);
  if (at < 0) throw new Error(`themes.css has no ${selector}`);
  const body = css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at));
  return Object.fromEntries(body.split(';').map((l) => l.trim()).filter((l) => l.startsWith('--')).map((l) => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()]));
};
const color = (v) => {
  if (v.startsWith('#')) {
    const h = v.length === 4 ? [...v.slice(1)].map((c) => c + c).join('') : v.slice(1);
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(1);
  }
  const n = v.match(/[\d.]+/g).map(Number);
  return [n[0], n[1], n[2], n[3] ?? 1];
};
const over = (top, under, a = top[3] ?? 1) => [0, 1, 2].map((i) => top[i] * a + under[i] * (1 - a));
const lin = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
/** What backdrop-filter does to the scenery: saturate(1.3), then brightness(lift). */
const filtered = ([r, g, b], lift) => {
  const l = 0.213 * r + 0.715 * g + 0.072 * b;
  return [r, g, b].map((c) => Math.max(0, Math.min(255, Math.max(0, Math.min(255, l + (c - l) * 1.3)) * lift)));
};
const W = 320;
const H = 180;

/** The stops of .scene-veil in scene.css. */
const VEIL = [[0.24, 1], [0.32, 0.9], [0.43, 0.64], [0.55, 0.32], [0.67, 0.1], [0.8, 0]];
const veilAt = (x) => {
  const i = VEIL.findIndex(([at]) => x <= at);
  if (i < 1) return i < 0 ? 0 : 1;
  const [[a, from], [b, to]] = [VEIL[i - 1], VEIL[i]];
  return from + ((to - from) * (x - a)) / (b - a);
};

async function check(phase) {
  const tone = ['morning', 'afternoon', 'evening'].includes(phase) ? 'light' : 'dark';
  const t = { ...block(`:is(:root, .lit)[data-tone='${tone}']`), ...block(`:is(:root, .lit)[data-phase='${phase}']`) };
  const c = Object.fromEntries(Object.entries(t).filter(([, v]) => /^(#|rgb)/.test(v)).map(([k, v]) => [k, color(v)]));
  const stops = [...t['--sky'].matchAll(/(#[0-9a-f]{6}) (\d+)%/gi)].map((m) => [color(m[1]), +m[2] / 100]);
  const skyAt = (y) => {
    const i = Math.max(1, stops.findIndex((s) => s[1] >= y));
    const [a, b] = y >= stops.at(-1)[1] ? [stops.at(-1), stops.at(-1)] : [stops[i - 1], stops[i]];
    const k = b[1] === a[1] ? 0 : (y - a[1]) / (b[1] - a[1]);
    return [0, 1, 2].map((n) => a[0][n] + (b[0][n] - a[0][n]) * k);
  };
  const result = {};
  const note = (key, value, where) => {
    if (!result[key] || value < result[key][0]) result[key] = [value, where];
  };
  for (const mode of ['day', 'year']) {
    const { data } = await sharp(new URL(`../../src/assets/scenery/${mode}-${phase}.webp`, import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')).resize(W, H).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const veil = c['--veil'];
    const base = [];
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        let p = over([data[i], data[i + 1], data[i + 2]], skyAt(y / H), data[i + 3] / 255);
        if (y / H > 0.86) p = over(c['--ground'], p, (y / H - 0.86) / 0.14);
        p = over(veil, p, veil[3] * veilAt(x / W));
        base.push(p);
      }
    // the ground runs on below the picture on tall windows
    const spots = [];
    for (let y = 4; y < H - 4; y += 3)
      for (let x = 4; x < W - 4; x += 4) {
        const sum = [0, 0, 0];
        let n = 0;
        for (let dy = -4; dy <= 4; dy += 2) for (let dx = -4; dx <= 4; dx += 2, n++) base[(y + dy) * W + x + dx].forEach((v, k) => (sum[k] += v));
        spots.push({ x: x / W, y: y / H, soft: sum.map((v) => v / n), sharp: base[y * W + x] });
      }
    spots.push({ x: 0.5, y: 1.1, soft: c['--ground'].slice(0, 3), sharp: c['--ground'].slice(0, 3) });
    for (const s of spots)
      for (const quiet of [false, true]) {
        const scene = quiet ? over(c['--wash'], s.soft) : s.soft;
        const behind = filtered(scene, Number(t['--lift']));
        for (const [name, glass] of [['glass', c['--glass']], ['glass top', c['--glass-top']]]) {
          const panel = over(glass, behind);
          const at = `${mode} ${name}${quiet ? ' quiet' : ''} @${s.x.toFixed(2)},${s.y.toFixed(2)}`;
          for (const ink of ['--ink', '--ink-2', '--ink-3', '--phase-accent', '--danger']) {
            note(ink, ratio(c[ink], panel), at);
            // small hints sit in resting fields; text and labels also on hovered and selected ones
            const deep = ink === '--ink' || ink === '--ink-2';
            note(`${ink} on ${deep ? 'well-2' : 'well'}`, ratio(c[ink], over(c[deep ? '--well-2' : '--well'], panel)), at);
          }
          note('button', ratio(c['--phase-on-accent'], c['--phase-accent']), '');
          for (const mark of ['--sage', '--blue', '--amber', '--rose', '--clay', '--stone', '--phase-accent']) note(`mark ${mark}`, ratio(c[mark], panel), `${mode} ${name}`);
        }
        // words set straight on the landscape: the hero on Today, headings elsewhere
        const near = quiet ? over(c['--wash'], s.sharp) : s.sharp;
        if ((quiet && s.y < 0.24 && s.x > 0.08 && s.x < 0.66) || (!quiet && s.y > 0.06 && s.y < 0.5 && s.x > 0.17 && s.x < 0.42)) {
          note(`sky-ink${quiet ? ' heading' : ' hero'}`, ratio(c['--sky-ink'], near), `${mode} @${s.x.toFixed(2)},${s.y.toFixed(2)}`);
          note(`sky-ink-2${quiet ? ' heading' : ' hero'}`, ratio(c['--sky-ink-2'], near), `${mode} @${s.x.toFixed(2)},${s.y.toFixed(2)}`);
        }
      }
  }
  const solid = over(c['--solid'], c['--ground']);
  for (const ink of ['--ink', '--ink-2', '--ink-3', '--phase-accent', '--danger']) note(`${ink} solid`, ratio(c[ink], over(c['--well'], solid)), 'dialogs');
  note('paper', ratio(c['--paper-ink'], c['--paper']), '');
  note('paper hint', ratio(over(c['--paper-ink'], c['--paper'], 0.68), c['--paper']), '');
  return [phase, result];
}

const all = await Promise.all(['dawn', 'morning', 'afternoon', 'evening', 'night', 'midnight'].map(check));
const keys = Object.keys(all[0][1]);
console.log('lowest ratio'.padEnd(24), ...all.map(([p]) => p.padStart(10)));
let low = 0;
for (const k of keys) {
  const need = /^mark|hero|heading$/.test(k) && !k.includes('ink-2') ? 3 : 4.5;
  const cells = all.map(([, r]) => {
    const bad = r[k][0] < need;
    if (bad) low++;
    return `${r[k][0].toFixed(2)}${bad ? '*' : ' '}`.padStart(10);
  });
  console.log(k.padEnd(24), ...cells);
}
if (process.argv.includes('--where')) for (const [p, r] of all) for (const [k, [v, w]] of Object.entries(r)) if (v < 4.5 && !/^mark/.test(k)) console.log(p, k, v.toFixed(2), w);
console.log(low ? `\n${low} below target (* : text 4.5, large headings and marks 3)` : '\nEverything meets its target.');
process.exitCode = low ? 1 : 0;
