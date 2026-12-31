// Height fields: art-directed ridge networks, fractal detail, then hydraulic erosion.
import { makeNoise, rng, smooth } from './noise.mjs';

/** A square-ish grid of heights over a rectangle of the world. */
export class Field {
  constructor(nx, nz, x0, x1, z0, z1) {
    Object.assign(this, { nx, nz, x0, x1, z0, z1 });
    this.h = new Float32Array(nx * nz);
    this.dx = (x1 - x0) / (nx - 1);
    this.dz = (z1 - z0) / (nz - 1);
  }
  fill(fn) {
    for (let j = 0; j < this.nz; j++) {
      const z = this.z0 + j * this.dz;
      for (let i = 0; i < this.nx; i++) this.h[j * this.nx + i] = fn(this.x0 + i * this.dx, z);
    }
    return this;
  }
}

/** Bilinear sample of any grid-shaped array that belongs to a field. */
export function sample(field, data, x, z) {
  let u = (x - field.x0) / field.dx;
  let v = (z - field.z0) / field.dz;
  if (u < 0) u = 0;
  else if (u > field.nx - 1.001) u = field.nx - 1.001;
  if (v < 0) v = 0;
  else if (v > field.nz - 1.001) v = field.nz - 1.001;
  const i = u | 0;
  const j = v | 0;
  const fu = u - i;
  const fv = v - j;
  const k = j * field.nx + i;
  const a = data[k] + (data[k + 1] - data[k]) * fu;
  const b = data[k + field.nx] + (data[k + field.nx + 1] - data[k + field.nx]) * fu;
  return a + (b - a) * fv;
}

/** Height below a crest line at distance t: steep at the arete, easing into talus. */
const falloff = (t, k) => (k * t) / (1 + 0.13 * t);

/** The upper envelope of every ridge line in the network. */
function ridgeHeight(ridges, x, z) {
  let best = -9;
  let second = -9;
  for (const ridge of ridges) {
    const pts = ridge.pts;
    const k = ridge.k ?? 1.2;
    let localBest = -9;
    for (let s = 0; s < pts.length - 1; s++) {
      const a = pts[s];
      const b = pts[s + 1];
      const vx = b[0] - a[0];
      const vz = b[1] - a[1];
      const len2 = vx * vx + vz * vz;
      let t = ((x - a[0]) * vx + (z - a[1]) * vz) / len2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = a[0] + vx * t - x;
      const pz = a[1] + vz * t - z;
      const h = a[2] + (b[2] - a[2]) * t - falloff(Math.sqrt(px * px + pz * pz), k);
      if (h > localBest) localBest = h;
    }
    if (localBest > best) {
      second = best;
      best = localBest;
    } else if (localBest > second) second = localBest;
  }
  // soft maximum so buttresses blend instead of intersecting like planes
  const d = best - second;
  const w = 0.09;
  return d < w ? best + ((w - d) * (w - d)) / (4 * w) : best;
}

export function buildMassif(cfg) {
  const { size, extent, ridges, seed, detail = 1 } = cfg;
  const field = new Field(...size, ...extent);
  const n = makeNoise(seed);
  field.fill((x, z) => {
    const wx = x + 0.2 * n.fbm(x * 1.1 + 7, z * 1.1, 4) + 0.045 * n.fbm(x * 5 + 3, z * 5, 3);
    const wz = z + 0.2 * n.fbm(x * 1.1 - 11, z * 1.1 + 5, 4) + 0.045 * n.fbm(x * 5 - 8, z * 5 + 2, 3);
    let h = ridgeHeight(ridges, wx, wz);
    // valley floor, settling to the level of the foreground at the near edge
    const near = smooth(extent[2] + 1.6, extent[2], z);
    const base = (0.05 + 0.34 * n.ridged(x * 0.42 + 3, z * 0.42, 4)) * (1 - 0.8 * near) + 0.07 * n.fbm(x * 1.3, z * 1.3, 4) + 0.1 * near;
    // rise out of the foothills without a visible seam
    h -= 0.9 * near;
    const d = h - base;
    h = d > 0.35 ? h : d < -0.35 ? base : base + ((d + 0.35) * (d + 0.35)) / 1.4;
    const up = smooth(0.25, 1.9, h);
    const crag = n.ridged(x * 1.7 + 21, z * 1.7 - 4, 6) - 0.45;
    const fine = n.ridged(x * 5.2 - 9, z * 5.2 + 13, 4) - 0.45;
    return h + detail * (crag * (0.07 + 0.34 * up) + fine * (0.015 + 0.075 * up));
  });
  return field;
}

/** Ranges far behind the peak; haze does most of the work here. */
export function buildRange(cfg) {
  const { size, extent, seed, height, freq, shape } = cfg;
  const field = new Field(size, size, ...extent);
  const n = makeNoise(seed);
  return field.fill((x, z) => {
    const wx = x + 1.2 * n.fbm(x * 0.12, z * 0.12, 3);
    const r = n.ridged(wx * freq, z * freq, 7, 2.07, 0.52);
    return Math.pow(r, 1.25) * height * shape(x, z) * smooth(extent[2] - 0.5, extent[2] + 7, z);
  });
}

/** Rolling forested ground close to the viewer. */
export function buildForeground(cfg) {
  const { size, extent, seed, shape } = cfg;
  const field = new Field(size, size, ...extent);
  const n = makeNoise(seed);
  return field.fill((x, z) => shape(x, z, n) + 0.035 * n.fbm(x * 3.1, z * 3.1, 4));
}

/** Droplet erosion: each drop runs downhill, cutting gullies and leaving fans. */
export function erode(field, { droplets, seed, radius = 3, lifetime = 48, strength = 0.3 }) {
  const { nx, nz, h } = field;
  let max = 0;
  for (let i = 0; i < h.length; i++) if (h[i] > max) max = h[i];
  const inv = 1 / max;
  for (let i = 0; i < h.length; i++) h[i] *= inv;
  const rand = rng(seed);
  const off = [];
  const wt = [];
  let sum = 0;
  for (let dz = -radius; dz <= radius; dz++)
    for (let dx = -radius; dx <= radius; dx++) {
      const w = radius - Math.hypot(dx, dz);
      if (w > 0) {
        off.push(dz * nx + dx);
        wt.push(w);
        sum += w;
      }
    }
  for (let i = 0; i < wt.length; i++) wt[i] /= sum;
  const pad = radius + 2;
  for (let d = 0; d < droplets; d++) {
    let px = pad + rand() * (nx - 2 * pad - 1);
    let pz = pad + rand() * (nz - 2 * pad - 1);
    let dirx = 0;
    let dirz = 0;
    let speed = 1;
    let water = 1;
    let sediment = 0;
    for (let life = 0; life < lifetime; life++) {
      const ix = px | 0;
      const iz = pz | 0;
      const k = iz * nx + ix;
      const fx = px - ix;
      const fz = pz - iz;
      const h00 = h[k];
      const h10 = h[k + 1];
      const h01 = h[k + nx];
      const h11 = h[k + nx + 1];
      const gx = (h10 - h00) * (1 - fz) + (h11 - h01) * fz;
      const gz = (h01 - h00) * (1 - fx) + (h11 - h10) * fx;
      const old = h00 * (1 - fx) * (1 - fz) + h10 * fx * (1 - fz) + h01 * (1 - fx) * fz + h11 * fx * fz;
      dirx = dirx * 0.06 - gx * 0.94;
      dirz = dirz * 0.06 - gz * 0.94;
      const len = Math.hypot(dirx, dirz);
      if (len < 1e-9) break;
      dirx /= len;
      dirz /= len;
      px += dirx;
      pz += dirz;
      if (px < pad || px > nx - pad - 1 || pz < pad || pz > nz - pad - 1) break;
      const jx = px | 0;
      const jz = pz | 0;
      const m = jz * nx + jx;
      const ex = px - jx;
      const ez = pz - jz;
      const now = h[m] * (1 - ex) * (1 - ez) + h[m + 1] * ex * (1 - ez) + h[m + nx] * (1 - ex) * ez + h[m + nx + 1] * ex * ez;
      const dh = now - old;
      const cap = Math.max(-dh * speed * water * 4, 0.0004);
      if (sediment > cap || dh > 0) {
        const drop = dh > 0 ? Math.min(dh, sediment) : (sediment - cap) * 0.3;
        sediment -= drop;
        h[k] += drop * (1 - fx) * (1 - fz);
        h[k + 1] += drop * fx * (1 - fz);
        h[k + nx] += drop * (1 - fx) * fz;
        h[k + nx + 1] += drop * fx * fz;
      } else {
        const cut = Math.min((cap - sediment) * strength, -dh);
        for (let b = 0; b < off.length; b++) h[k + off[b]] -= cut * wt[b];
        sediment += cut;
      }
      speed = Math.sqrt(Math.max(0.01, speed * speed - dh * 4));
      water *= 0.985;
    }
  }
  for (let i = 0; i < h.length; i++) h[i] *= max;
  return field;
}

/** Slope vectors (dh/dx, dh/dz) for shading. */
export function gradients(field) {
  const { nx, nz, h, dx, dz } = field;
  const gx = new Float32Array(nx * nz);
  const gz = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) {
    const jm = j > 0 ? j - 1 : j;
    const jp = j < nz - 1 ? j + 1 : j;
    for (let i = 0; i < nx; i++) {
      const im = i > 0 ? i - 1 : i;
      const ip = i < nx - 1 ? i + 1 : i;
      const k = j * nx + i;
      gx[k] = (h[j * nx + ip] - h[j * nx + im]) / ((ip - im) * dx);
      gz[k] = (h[jp * nx + i] - h[jm * nx + i]) / ((jp - jm) * dz);
    }
  }
  return { gx, gz };
}

function blur(src, nx, nz, r) {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const w = 1 / (2 * r + 1);
  for (let j = 0; j < nz; j++) {
    let acc = 0;
    const row = j * nx;
    for (let i = -r; i <= r; i++) acc += src[row + Math.min(nx - 1, Math.max(0, i))];
    for (let i = 0; i < nx; i++) {
      tmp[row + i] = acc * w;
      acc += src[row + Math.min(nx - 1, i + r + 1)] - src[row + Math.max(0, i - r)];
    }
  }
  for (let i = 0; i < nx; i++) {
    let acc = 0;
    for (let j = -r; j <= r; j++) acc += tmp[Math.min(nz - 1, Math.max(0, j)) * nx + i];
    for (let j = 0; j < nz; j++) {
      out[j * nx + i] = acc * w;
      acc += tmp[Math.min(nz - 1, j + r + 1) * nx + i] - tmp[Math.max(0, j - r) * nx + i];
    }
  }
  return out;
}

/** Openness: how much sky each point sees, from height differences at three scales. */
export function openness(field) {
  const { nx, nz, h, dx } = field;
  const out = new Float32Array(h.length).fill(0.62);
  for (const [r, w] of [
    [3, 0.5],
    [10, 0.75],
    [34, 0.9],
  ]) {
    const b = blur(blur(h, nx, nz, r), nx, nz, r);
    const s = w / (r * dx * 1.6);
    for (let i = 0; i < h.length; i++) {
      const d = (h[i] - b[i]) * s;
      out[i] += d > 0.3 ? 0.3 : d < -0.34 ? -0.34 : d;
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = out[i] < 0.12 ? 0.12 : out[i] > 1.12 ? 1.12 : out[i];
  return out;
}

/** Soft sun shadows by marching each cell towards the light. */
export function shadows(field, sun, softness = 9) {
  const { nx, nz, h, dx, dz } = field;
  const out = new Float32Array(h.length);
  const flat = Math.hypot(sun[0], sun[2]) || 1e-6;
  const sx = sun[0] / flat;
  const sz = sun[2] / flat;
  const rise = sun[1] / flat;
  const step = Math.min(dx, dz) * 1.6;
  let max = 0;
  for (let i = 0; i < h.length; i++) if (h[i] > max) max = h[i];
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const y0 = h[j * nx + i] + 0.006;
      let lit = 1;
      let t = step * 1.5;
      for (let s = 0; s < 170; s++) {
        const u = i + (sx * t) / dx;
        const v = j + (sz * t) / dz;
        if (u < 0 || v < 0 || u >= nx - 1 || v >= nz - 1) break;
        const y = y0 + rise * t;
        if (y > max) break;
        const iu = u | 0;
        const iv = v | 0;
        const k = iv * nx + iu;
        const fu = u - iu;
        const a = h[k] + (h[k + 1] - h[k]) * fu;
        const b = h[k + nx] + (h[k + nx + 1] - h[k + nx]) * fu;
        const gap = y - (a + (b - a) * (v - iv));
        const c = 0.5 + (softness * gap) / t;
        if (c < lit) {
          lit = c;
          if (lit <= 0) {
            lit = 0;
            break;
          }
        }
        t += step * (1 + s * 0.035);
      }
      out[j * nx + i] = lit > 1 ? 1 : lit * lit * (3 - 2 * lit);
    }
  return out;
}
