// Renders the landscapes behind DAYBOOK: two mountains, six kinds of light each.
//   npm run scenery                       full set into src/assets/scenery
//   node scripts/scenery/render.mjs --terrain day --lights morning --width 1200 --ss 1 --out ./draft
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { terrains } from './world.mjs';
import { lights } from './lights.mjs';
import { buildMassif, buildRange, buildForeground, erode, Field } from './terrain.mjs';
import { survey, project, light } from './draw.mjs';
import { layTrail, trailDistance, projectTrail } from './trail.mjs';

const root = resolve(fileURLToPath(import.meta.url), '../../..');
const cache = join(root, 'node_modules/.cache/daybook-scenery');

/** Erosion is the slow part, so eroded ground is kept between runs. */
export function ground(name) {
  const world = terrains[name];
  const m = world.massif;
  const key = createHash('sha1').update(JSON.stringify(m)).update(readFileSync(join(root, 'scripts/scenery/terrain.mjs'))).digest('hex').slice(0, 12);
  const file = join(cache, `${name}-${key}.bin`);
  let massif;
  if (existsSync(file)) {
    massif = new Field(...m.size, ...m.extent);
    const raw = readFileSync(file);
    massif.h = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4).slice();
  } else {
    massif = erode(buildMassif(m), { droplets: m.droplets, seed: m.seed + 1 });
    mkdirSync(cache, { recursive: true });
    writeFileSync(file, Buffer.from(massif.h.buffer));
  }
  return { massif, range: buildRange(world.range), foreground: buildForeground(world.foreground) };
}

async function work({ terrain, names, first, width, ss, out, quality }) {
  const { default: sharp } = await import('sharp');
  const W = Math.round(width * ss);
  const H = Math.round((width * 9 * ss) / 16);
  const t0 = Date.now();
  const lap = () => `${((Date.now() - t0) / 1000).toFixed(1)}s`;
  const fields = ground(terrain);
  parentPort.postMessage(`${terrain} ground ${lap()}`);
  const world = terrains[terrain];
  const trail = layTrail(world, fields.massif);
  const plan = survey(world, fields, trailDistance(fields.massif, trail));
  const view = project(world, fields, plan, W, H);
  if (names[0] === first) {
    const { points, hidden } = projectTrail(trail, view);
    writeFileSync(join(out, `${terrain}-trail.json`), JSON.stringify(points));
    parentPort.postMessage(`${terrain} trail, ${(hidden * 100).toFixed(0)}% out of sight`);
  }
  parentPort.postMessage(`${terrain} projected ${lap()}`);
  for (const name of names) {
    const rgba = light(world, plan, view, lights[name]);
    let img = sharp(Buffer.from(rgba.buffer), { raw: { width: W, height: H, channels: 4 } });
    if (ss !== 1) img = img.resize(width, Math.round((width * 9) / 16), { kernel: 'lanczos3' });
    await img.webp({ quality, alphaQuality: 90, effort: 5, smartSubsample: true }).toFile(join(out, `${terrain}-${name}.webp`));
    parentPort.postMessage(`${terrain}-${name} done ${lap()}`);
  }
}

if (isMainThread && process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (key, fallback) => {
    const i = process.argv.indexOf(`--${key}`);
    return i > 0 ? process.argv[i + 1] : fallback;
  };
  const width = Number(arg('width', 2240));
  const ss = Number(arg('ss', 1.5));
  const quality = Number(arg('quality', 80));
  const out = resolve(arg('out', join(root, 'src/assets/scenery')));
  mkdirSync(out, { recursive: true });
  const names = arg('lights', Object.keys(lights).join(',')).split(',');
  const which = arg('terrain', 'day,year').split(',');
  const started = Date.now();
  const lanes = Number(arg('lanes', 3));
  // erode first, one worker per mountain, then share the cached ground
  await Promise.all(which.map((terrain) => run({ warm: terrain })));
  const jobs = [];
  for (const terrain of which)
    for (let i = 0; i < Math.min(lanes, names.length); i++) jobs.push({ terrain, names: names.filter((_, j) => j % lanes === i), first: names[0], width, ss, out, quality });
  await Promise.all(jobs.map(run));
  console.log(`done in ${((Date.now() - started) / 1000).toFixed(1)}s -> ${out}`);
} else if (!isMainThread) {
  if (workerData.warm) ground(workerData.warm);
  else await work(workerData);
}

function run(data) {
  return new Promise((ok, fail) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: data });
    w.on('message', (m) => console.log(m));
    w.on('error', fail);
    w.on('exit', (code) => (code ? fail(new Error(`worker exited with ${code}`)) : ok()));
  });
}
