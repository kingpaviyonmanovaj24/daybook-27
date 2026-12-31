// The way up: a switchback path laid over the climbing spur, in world space.
import { sample } from './terrain.mjs';
import { clamp, smooth } from './noise.mjs';

/** Walks the spur from the trailhead and swings left and right of its crest. */
export function layTrail(world, massif) {
  const { turns, swing } = world.trail;
  const spur = world.trail.spur.map((p) => [...p]);
  // finish on the true high point, wherever erosion left it
  const last = spur.at(-1);
  let best = -1;
  for (let j = 0; j < massif.nz; j++)
    for (let i = 0; i < massif.nx; i++) {
      const x = massif.x0 + i * massif.dx;
      const z = massif.z0 + j * massif.dz;
      const h = massif.h[j * massif.nx + i];
      if (h > best && Math.hypot(x - last[0], z - last[1]) < 0.5) {
        best = h;
        spur[spur.length - 1] = [x, z];
      }
    }
  const lengths = [0];
  for (let i = 1; i < spur.length; i++) lengths.push(lengths[i - 1] + Math.hypot(spur[i][0] - spur[i - 1][0], spur[i][1] - spur[i - 1][1]));
  const total = lengths.at(-1);
  const at = (t) => {
    const d = clamp(t) * total;
    let i = 1;
    while (i < lengths.length - 1 && lengths[i] < d) i++;
    const f = (d - lengths[i - 1]) / (lengths[i] - lengths[i - 1]);
    const a = spur[i - 1];
    const b = spur[i];
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  };
  const raw = [];
  const N = 900;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const [x0, z0] = at(t - 0.02);
    const [x1, z1] = at(t + 0.02);
    const [x, z] = at(t);
    const len = Math.hypot(x1 - x0, z1 - z0) || 1;
    // hairpins tighten as the mountain narrows
    const phase = Math.pow(t, 0.86) * turns;
    const wave = Math.asin(0.965 * Math.sin(phase * Math.PI)) / Math.asin(0.965);
    const reach = (swing[0] + (swing[1] - swing[0]) * Math.pow(t, 0.75)) * smooth(0, 0.05, t) * smooth(1, 0.955, t);
    raw.push([x + ((z1 - z0) / len) * wave * reach, z - ((x1 - x0) / len) * wave * reach]);
  }
  return raw.map(([x, z]) => [x, z, sample(massif, massif.h, x, z)]);
}

/** Distance from every nearby cell to the trail, so trees keep clear and the ground can show wear. */
export function trailDistance(massif, trail, reach = 0.12) {
  const out = new Float32Array(massif.h.length).fill(9);
  const { nx, nz, x0, z0, dx, dz } = massif;
  const ri = Math.ceil(reach / dx);
  const rj = Math.ceil(reach / dz);
  for (let s = 1; s < trail.length; s++) {
    const [ax, az] = trail[s - 1];
    const [bx, bz] = trail[s];
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (dx * 0.6)));
    for (let q = 0; q < steps; q++) {
      const x = ax + ((bx - ax) * q) / steps;
      const z = az + ((bz - az) * q) / steps;
      const ci = Math.round((x - x0) / dx);
      const cj = Math.round((z - z0) / dz);
      for (let j = Math.max(0, cj - rj); j <= Math.min(nz - 1, cj + rj); j++)
        for (let i = Math.max(0, ci - ri); i <= Math.min(nx - 1, ci + ri); i++) {
          const d = Math.hypot(x0 + i * dx - x, z0 + j * dz - z);
          const k = j * nx + i;
          if (d < out[k]) out[k] = d;
        }
    }
  }
  return out;
}

/** Trail points on the picture plane: [x, y] in a 1600 x 900 frame, plus how near they are. */
export function projectTrail(trail, view, count = 180) {
  const { cam, W, H, bare } = view;
  const pts = trail.map(([x, z, y]) => {
    const px = cam.cx + (cam.f * x) / z;
    const py = cam.cy - (cam.f * (y - cam.y)) / z;
    const d = bare[clamp(Math.round(py), 0, H - 1) * W + clamp(Math.round(px), 0, W - 1)];
    return { x: (px / W) * 1600, y: (py / H) * 900, z, y3: y, seen: d === 0 || d > z - 0.12 };
  });
  // light smoothing removes the jitter of rough ground without cutting hairpins
  const soft = pts.map((p, i) => {
    let sx = 0;
    let sy = 0;
    let w = 0;
    for (let k = -4; k <= 4; k++) {
      const q = pts[clamp(i + k, 0, pts.length - 1)];
      const g = Math.exp(-(k * k) / 7);
      sx += q.x * g;
      sy += q.y * g;
      w += g;
    }
    return { ...p, x: sx / w, y: sy / w };
  });
  const len = [0];
  for (let i = 1; i < soft.length; i++) len.push(len[i - 1] + Math.hypot(soft[i].x - soft[i - 1].x, soft[i].y - soft[i - 1].y));
  const total = len.at(-1);
  const out = [];
  let j = 1;
  for (let i = 0; i < count; i++) {
    const d = (i / (count - 1)) * total;
    while (j < len.length - 1 && len[j] < d) j++;
    const f = clamp((d - len[j - 1]) / (len[j] - len[j - 1] || 1));
    const a = soft[j - 1];
    const b = soft[j];
    out.push([+(a.x + (b.x - a.x) * f).toFixed(1), +(a.y + (b.y - a.y) * f).toFixed(1), +(a.z + (b.z - a.z) * f).toFixed(2)]);
  }
  return { points: out, hidden: pts.filter((p) => !p.seen).length / pts.length };
}
