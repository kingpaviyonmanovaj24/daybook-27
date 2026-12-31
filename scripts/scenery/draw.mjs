// Projects the height fields to the picture plane once, then lights that picture for each time of day.
import { makeNoise, rng, clamp, smooth, mix } from './noise.mjs';
import { sample, gradients, openness, shadows, Field } from './terrain.mjs';

/** Everything about a landscape that does not depend on the light. */
export function survey(world, fields, trailDist) {
  const n = makeNoise(world.massif.seed);
  const list = [fields.foreground, fields.massif, fields.range];
  const layers = list.map((f, i) => {
    const patch = new Float32Array(f.h.length);
    const mist = new Float32Array(f.h.length);
    for (let j = 0; j < f.nz; j++)
      for (let q = 0; q < f.nx; q++) {
        const x = f.x0 + q * f.dx;
        const z = f.z0 + j * f.dz;
        patch[j * f.nx + q] = n.fbm(x * 1.7, z * 1.7 + 9, 4);
        mist[j * f.nx + q] = i === 2 ? 0.5 : n.fbm(x * 0.55 + 31, z * 0.8, 4) * 0.5 + 0.5;
      }
    return { f, ...gradients(f), open: openness(f), patch, mist };
  });
  return { layers, n, trailDist };
}

/** Visible depth per pixel, walking each column of the picture front to back; then the forest. */
export function project(world, fields, plan, W, H) {
  const cam = { y: world.camera.height, cx: W * world.camera.center, cy: H * world.camera.horizon, f: W * world.camera.focal };
  const depth = new Float32Array(W * H);
  for (let px = 0; px < W; px++) {
    const slope = (px + 0.5 - cam.cx) / cam.f;
    let top = H;
    for (const field of [fields.foreground, fields.massif, fields.range]) {
      let z = field.z0 + 1e-3;
      let py0 = cam.cy - (cam.f * (sample(field, field.h, slope * z, z) - cam.y)) / z;
      let z0 = z;
      const end = field.z1 - 1e-3;
      while (z < end && top > 0) {
        z += z * 0.0013;
        if (z > end) z = end;
        const py = cam.cy - (cam.f * (sample(field, field.h, slope * z, z) - cam.y)) / z;
        if (py < top) {
          const to = Math.max(0, Math.ceil(py - 0.5));
          for (let y = Math.min(H, Math.ceil(top - 0.5)) - 1; y >= to; y--) {
            const t = py0 > py ? clamp((py0 - y - 0.5) / (py0 - py)) : 1;
            depth[y * W + px] = z0 + (z - z0) * t;
          }
          top = py;
        }
        py0 = py;
        z0 = z;
      }
    }
  }
  const view = { depth, bare: depth.slice(), cam, W, H };
  plant(world, fields, plan, view);
  return view;
}

/** Conifers, far to near. Each pixel remembers its tree and how much light it catches. */
function plant(world, fields, plan, view) {
  const { depth, cam, W, H } = view;
  const { n, layers, trailDist } = plan;
  const rand = rng(world.massif.seed + 5);
  const trees = [];
  const add = (layer, count, z0, z1, tall, cover) => {
    const field = layer.f;
    for (let i = 0; i < count; i++) {
      const z = z0 + (z1 - z0) * Math.sqrt(rand());
      const x = ((rand() * W * 1.04 - W * 0.02 - cam.cx) * z) / cam.f;
      const keep = rand();
      const y = sample(field, field.h, x, z);
      const steep = Math.hypot(sample(field, layer.gx, x, z), sample(field, layer.gz, x, z));
      const chance = cover(x, y, z, sample(field, layer.patch, x, z)) * smooth(1.6, 0.9, steep);
      if (keep > chance) continue;
      trees.push([x, y, z, tall * (0.55 + 0.75 * rand()) * (0.75 + 0.5 * chance), rand()]);
    }
  };
  add(layers[1], 130000, fields.massif.z0, 11.6, 0.05, (x, y, z, p) => {
    if (sample(fields.massif, trailDist, x, z) < 0.05) return 0;
    return smooth(world.treeline + 0.1, world.treeline - 0.4, y + p * 0.6) * smooth(-0.16, 0.05, n.fbm(x * 0.9 + 40, z * 0.9, 4) + 0.03);
  });
  add(layers[0], 5200, 1.7, fields.foreground.z1, 0.115, (x, y, z) => smooth(-0.26, 0.2, n.fbm(x * 1.4 + 12, z * 1.4, 3) + 0.1 * Math.abs(x)));
  trees.sort((a, b) => b[2] - a[2]);

  const id = new Int32Array(W * H);
  const across = new Int8Array(W * H);
  const down = new Uint8Array(W * H);
  trees.forEach(([x, y, z, h, r], t) => {
    const hp = (cam.f * h) / z;
    const bx = cam.cx + (cam.f * x) / z;
    const by = cam.cy - (cam.f * (y - cam.y)) / z + hp * 0.04;
    if (by - hp > H || by < 0 || bx < -hp || bx > W + hp) return;
    const zt = z * 0.9975;
    const tiers = 5 + Math.floor(r * 4);
    const girth = 0.17 + 0.07 * ((r * 7.3) % 1);
    const y0 = Math.max(0, Math.floor(by - hp));
    const y1 = Math.min(H - 1, Math.floor(by));
    for (let py = y0; py <= y1; py++) {
      const v = (py + 0.5 - (by - hp)) / hp;
      if (v <= 0 || v > 1) continue;
      const saw = (v * tiers + r) % 1;
      const w = hp * girth * Math.pow(v, 0.82) * (0.58 + 0.42 * saw) * (0.9 + 0.2 * (((py * 7919 + ((r * 1e4) | 0)) % 13) / 13));
      const xa = Math.max(0, Math.ceil(bx - w - 0.5));
      const xb = Math.min(W - 1, Math.floor(bx + w - 0.5));
      for (let px = xa; px <= xb; px++) {
        const k = py * W + px;
        if (depth[k] !== 0 && depth[k] < zt) continue;
        depth[k] = z;
        id[k] = t + 1;
        across[k] = w > 0 ? ((px + 0.5 - bx) / w) * 120 : 0;
        down[k] = clamp(0.24 * (1 - v) + 0.2 * saw) * 255;
      }
    }
  });
  Object.assign(view, { trees, id, across, down });
}

/** Sun shadows at half resolution: soft enough that nothing is lost. */
function softShade(field, sun, softness) {
  const half = new Field(Math.ceil(field.nx / 2), Math.ceil(field.nz / 2), field.x0, field.x1, field.z0, field.z1);
  for (let j = 0; j < half.nz; j++) for (let i = 0; i < half.nx; i++) half.h[j * half.nx + i] = sample(field, field.h, half.x0 + i * half.dx, half.z0 + j * half.dz);
  return { f: half, data: shadows(half, sun, softness) };
}

export function light(world, plan, view, L) {
  const { depth, cam, W, H, trees, id, across, down } = view;
  const { layers, n, trailDist } = plan;
  const shade = [softShade(layers[0].f, L.sun, 5), softShade(layers[1].f, L.sun, 9), null];
  const out = new Uint8ClampedArray(W * H * 4);
  const [sx, sy, sz] = L.sun;
  const side = sx < 0 ? -1 : 1;
  const { snow, treeline } = world;
  const z1 = layers[0].f.z1;
  const z2 = layers[1].f.z1;
  const gx = L.glow.at[0] * W;
  const gy = L.glow.at[1] * H;
  const gs = 2.2 / (L.glow.size * W) ** 2;
  const c = new Float64Array(3);
  const { haze, hazeHigh, ground, glow, rock, alpine, forest } = L;
  const worn = L.trail;

  // colour through distance haze, valley mist and the glow around the sun
  const air = (y, z, m, px, py) => {
    let f;
    if (z >= z2) f = clamp(0.58 + (z - z2) * 0.0105 + 0.22 * Math.exp(-Math.max(0, y) / 1.6));
    else f = clamp((1 - Math.exp(-Math.max(0, z - 4.2) * 0.052 * L.fog)) * (0.5 + 0.72 * Math.exp(-Math.max(0, y - 0.1) / 0.95)));
    const lie = smooth(0.92, 0.12, y - (m - 0.5) * 0.9) * smooth(4.4, 7.4, z);
    f = 1 - (1 - f) * (1 - lie * L.mist * (0.35 + 0.65 * m));
    const g = Math.exp(-((px - gx) ** 2 + (py - gy) ** 2) * gs) * glow.gain;
    const hi = clamp((y - 0.4) / 2.6);
    const gg = g > 1 ? 1 : g;
    const low = py > H * 0.86 ? smooth(0.86, 1, py / H) * 0.8 : 0;
    for (let i = 0; i < 3; i++) {
      let v = c[i];
      v += (mix(mix(haze[i], hazeHigh[i], hi), glow.color[i], gg) - v) * f;
      v += (glow.color[i] - v) * g * 0.2;
      c[i] = low ? v + (ground[i] - v) * low : v;
    }
  };

  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const k = py * W + px;
      const z = depth[k];
      if (z === 0) continue;
      const which = z < z1 ? 0 : z < z2 ? 1 : 2;
      const p = layers[which];
      if (id[k]) {
        const [tx, ty, tz, th, r] = trees[id[k] - 1];
        const s = shade[which] ? sample(shade[which].f, shade[which].data, tx, tz) : 1;
        const e = clamp((0.14 + (0.44 * across[k] * side) / 120 + down[k] / 255) * (0.8 + 0.36 * ((r * 13.7) % 1)) * (0.45 + 0.55 * s) + 0.08);
        for (let i = 0; i < 3; i++) c[i] = mix(forest[0][i] * 0.86, forest[1][i], e);
        air(ty + th * 0.5, tz, sample(p.f, p.mist, tx, tz), px, py);
      } else {
        const x = ((px + 0.5 - cam.cx) / cam.f) * z;
        const y = sample(p.f, p.f.h, x, z);
        let dx = sample(p.f, p.gx, x, z);
        let dz = sample(p.f, p.gz, x, z);
        const steep = Math.sqrt(dx * dx + dz * dz);
        if (which === 1 && steep > 0.5) {
          const q = 0.24 * smooth(0.5, 1.5, steep);
          dx += q * n.noise(x * 26, z * 26 + y * 18);
          dz += q * n.noise(x * 26 + 50, z * 26 - y * 18);
        }
        const inv = 1 / Math.sqrt(dx * dx + dz * dz + 1);
        const ndl = Math.max(0, (-dx * sx + sy - dz * sz) * inv);
        const open = sample(p.f, p.open, x, z);
        const lit = shade[which] ? sample(shade[which].f, shade[which].data, x, z) : 0.9;
        const e = clamp(L.key * ndl * lit + L.fill * (open - 0.34) * (0.5 + 0.5 * inv));
        const patch = sample(p.f, p.patch, x, z);
        const line = which === 2 ? snow.line + 0.1 : snow.line;
        const stick = smooth(snow.slope[0], snow.slope[1], steep + patch * 0.5 - 0.5 * smooth(line + 0.5, line + 1.3, y));
        const white = smooth(line - snow.spread, line + snow.spread, y + patch * 0.95 - (open - 0.62) * 0.5) * stick;
        const wood = smooth(treeline + 0.22, treeline - 0.3, y + patch * 0.5) * smooth(1.7, 1.0, steep);
        const strata = white < 0.9 && steep > 0.6 ? 0.5 + 0.5 * n.noise(x * 1.1, y * 15 + z * 2.2 + patch * 2.4) : 0.5;
        const grass = smooth(1.2, 0.72, steep) * 0.85;
        const path = which === 1 ? smooth(0.019, 0.007, sample(p.f, trailDist, x, z)) * 0.5 : 0;
        for (let i = 0; i < 3; i++) {
          const rk = mix(rock[0][i], rock[1][i], clamp(e * (0.8 + 0.3 * strata)));
          const land = mix(mix(rk, mix(alpine[0][i], alpine[1][i], e), grass), mix(forest[0][i], forest[1][i], clamp(e * 0.92)), wood);
          let v = mix(land, mix(L.snow[0][i], L.snow[1][i], clamp(e * 1.12)), white);
          if (path) v = mix(v, worn[i], path);
          c[i] = v;
        }
        air(y, z, sample(p.f, p.mist, x, z), px, py);
      }
      const o = k * 4;
      out[o] = c[0];
      out[o + 1] = c[1];
      out[o + 2] = c[2];
      out[o + 3] = 255;
    }
  }
  clouds(view, L, out, n);
  return out;
}

/** Clouds in the open sky, drawn on a receding plane so they flatten towards the horizon. */
function clouds(view, L, out, n) {
  const { depth, cam, W, H } = view;
  const { lit, dark, cover, alpha } = L.cloud;
  const side = L.sun[0] < 0 ? -1 : 1;
  const gs = 2.2 / (L.glow.size * W) ** 2;
  // computed on a coarse grid and interpolated: clouds have no hard edges to lose
  const q = 3;
  const cw = Math.ceil(W / q) + 2;
  const ch = Math.ceil(cam.cy / q) + 2;
  const A = new Float32Array(cw * ch);
  const E = new Float32Array(cw * ch);
  for (let j = 0; j < ch; j++) {
    const up = Math.max(0, (cam.cy - j * q) / H);
    const dist = 1 / (up + 0.085);
    const thin = smooth(0.0, 0.08, up) * smooth(0.5, 0.26, up);
    for (let i = 0; i < cw; i++) {
      const u = ((i * q - cam.cx) / W) * dist * 1.5;
      const v = dist * 1.12;
      const warp = n.fbm(u * 0.7 + 3, v * 0.7, 3);
      const d = n.fbm(u * 0.92 + warp * 0.9 + 11, v * 1.7 + warp * 0.5, 6) + 0.5;
      const a = smooth(1.06 - cover, 1.36 - cover, d) * thin * alpha;
      A[j * cw + i] = a;
      if (a > 0.004) E[j * cw + i] = clamp(0.62 + (d - n.fbm((u + side * 0.16) * 0.92 + warp * 0.9 + 11, (v + 0.05) * 1.7 + warp * 0.5, 5) - 0.5) * 2.1);
    }
  }
  for (let py = 0; py < cam.cy; py++) {
    const j = Math.floor(py / q);
    const fj = py / q - j;
    for (let px = 0; px < W; px++) {
      const k = py * W + px;
      if (depth[k] !== 0) continue;
      const i = Math.floor(px / q);
      const fi = px / q - i;
      const m = j * cw + i;
      const lerp = (D) => mix(mix(D[m], D[m + 1], fi), mix(D[m + cw], D[m + cw + 1], fi), fj);
      const a = lerp(A);
      if (a <= 0.004) continue;
      const e = lerp(E);
      const g = clamp(Math.exp(-((px - L.glow.at[0] * W) ** 2 + (py - L.glow.at[1] * H) ** 2) * gs) * L.glow.gain) * 0.7;
      for (let s = 0; s < 3; s++) out[k * 4 + s] = mix(mix(dark[s], lit[s], e), L.glow.color[s], g);
      out[k * 4 + 3] = a * 255;
    }
  }
}
