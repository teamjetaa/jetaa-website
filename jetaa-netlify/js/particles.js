/* Jetaa particle engine — draws a 3D shape (a head scan, a photo, a globe…) as tens of
   thousands of lit points with raw WebGL. No libraries.
   Head scan: "Infinite, 3D Head Scan" by Lee Perry-Smith, CC BY 3.0. */

const DPR = Math.min(window.devicePixelRatio || 1, 2);
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
const SMALL = Math.min(innerWidth, innerHeight) < 700;

/* ---------- shapes: each returns { pos, nor, lum } Float32Arrays ---------- */

const rand = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(1234567);

const headMemo = {};
export function headShape(url, count = SMALL ? 30000 : 62000) {
  const k = url + '|' + count;
  return headMemo[k] || (headMemo[k] = loadHead(url, count));
}
async function loadHead(url, count) {
  const d = await (await fetch(url)).json();
  const bin = t => Uint8Array.from(atob(t), c => c.charCodeAt(0)).buffer;
  const P = new Float32Array(bin(d.p));
  const N = new Float32Array(bin(d.n));
  const I = d.u32 ? new Uint32Array(bin(d.i)) : new Uint16Array(bin(d.i));

  // area-weighted triangle sampling → an even skin of points
  const tri = I.length / 3, cum = new Float32Array(tri);
  let total = 0;
  const seen = new Set();
  for (let t = 0; t < tri; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    // the scan repeats some triangles (around the mouth): count each surface once
    const key = [0, 1, 2].map(k => ((P[a + k] + P[b + k] + P[c + k]) * 33).toFixed(0)).join(',');
    if (seen.has(key)) { cum[t] = total; continue; }
    seen.add(key);
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
    const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    total += Math.sqrt(cx * cx + cy * cy + cz * cz) / 2; cum[t] = total;
  }
  // front and back depth of the outer skin on a grid, so the mouth and eye cavities can be dropped
  const G = 0.05, GX = 4.4, GY = 4.1, gw = Math.ceil(2 * GX / G), gh = Math.ceil(2 * GY / G);
  const zMax = new Float32Array(gw * gh).fill(-99), zMin = new Float32Array(gw * gh).fill(99);
  for (let t = 0; t < tri; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const x1 = P[a], y1 = P[a + 1], x2 = P[b], y2 = P[b + 1], x3 = P[c], y3 = P[c + 1];
    const d = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3); if (Math.abs(d) < 1e-9) continue;
    const i0 = Math.max(0, Math.floor((Math.min(x1, x2, x3) + GX) / G)), i1 = Math.min(gw - 1, Math.ceil((Math.max(x1, x2, x3) + GX) / G));
    const j0 = Math.max(0, Math.floor((Math.min(y1, y2, y3) + GY) / G)), j1 = Math.min(gh - 1, Math.ceil((Math.max(y1, y2, y3) + GY) / G));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = i * G - GX, y = j * G - GY;
      const l1 = ((y2 - y3) * (x - x3) + (x3 - x2) * (y - y3)) / d, l2 = ((y3 - y1) * (x - x3) + (x1 - x3) * (y - y3)) / d, l3 = 1 - l1 - l2;
      if (l1 < -0.02 || l2 < -0.02 || l3 < -0.02) continue;
      const z = l1 * P[a + 2] + l2 * P[b + 2] + l3 * P[c + 2], k = j * gw + i;
      if (z > zMax[k]) zMax[k] = z; if (z < zMin[k]) zMin[k] = z;
    }
  }
  const outer = (x, y, z) => {
    if (y < -1.6) return true;                                  // shoulders: keep all
    const i = Math.round((x + GX) / G), j = Math.round((y + GY) / G); if (i < 0 || j < 0 || i >= gw || j >= gh) return true;
    const k = j * gw + i; return z > zMax[k] - 0.18 || z < zMin[k] + 0.18;
  };
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3);
  const S = 1 / 3.97; // the scan spans y ±3.97 → ±1
  for (let i = 0, guard = 0; i < count && guard < count * 4; i++, guard++) {
    const r = rand() * total;
    let lo = 0, hi = tri - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < r) lo = m + 1; else hi = m; }
    let u = rand(), v = rand(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const w = 1 - u - v;
    const a = I[lo * 3] * 3, b = I[lo * 3 + 1] * 3, c = I[lo * 3 + 2] * 3;
    const rx = P[a] * w + P[b] * u + P[c] * v, ry = P[a + 1] * w + P[b + 1] * u + P[c + 1] * v, rz = P[a + 2] * w + P[b + 2] * u + P[c + 2] * v;
    const nzRaw = (P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[b + 1] - P[a + 1]) * (P[c] - P[a]);
    if (!outer(rx, ry, rz) && Math.abs(nzRaw) > 1e-6) { i--; continue; }   // inside the mouth or an eye socket
    pos[i * 3] = rx * S; pos[i * 3 + 1] = ry * S; pos[i * 3 + 2] = rz * S;
    // the scan's stored normals are flipped in places: take the triangle's own normal, turned outward
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
    const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const px = pos[i * 3], py = pos[i * 3 + 1], pz = pos[i * 3 + 2];
    const ox = px, oy = py > 0.05 ? (py - 0.3) : 0, oz = pz + 0.05;   // outward: away from the head's core / body axis
    if (nx * ox + ny * oy + nz * oz < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const l = Math.hypot(nx, ny, nz) || 1;
    nor[i * 3] = nx / l; nor[i * 3 + 1] = ny / l; nor[i * 3 + 2] = nz / l;
  }
  return { pos, nor, lum: null, yMin: -1, yMax: 1 };
}

/* a photograph as a relief: the subject is lifted off the background, lit by its own tones */
export async function photoShape(url, cols = SMALL ? 150 : 210) {
  const img = new Image(); img.src = url; await img.decode();
  const rows = Math.round(cols * img.naturalHeight / img.naturalWidth);
  const c = document.createElement('canvas'); c.width = cols; c.height = rows;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, cols, rows);
  const d = g.getImageData(0, 0, cols, rows).data;
  // background = everything a flood fill reaches from the top and side edges while the tone
  // changes smoothly (the studio wall is a soft gradient; the person's outline stops it)
  const isBg = new Uint8Array(cols * rows), q = [];
  const seed = (x, y) => { const i = y * cols + x; if (!isBg[i]) { isBg[i] = 1; q.push(i); } };
  for (let x = 0; x < cols; x++) seed(x, 0);
  for (let y = 0; y < rows; y++) { seed(0, y); seed(cols - 1, y); }
  while (q.length) {
    const i = q.pop(), x = i % cols, y = (i / cols) | 0, a = i * 4;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const j = ny * cols + nx, b = j * 4;
      if (isBg[j]) continue;
      if (Math.abs(d[a] - d[b]) + Math.abs(d[a + 1] - d[b + 1]) + Math.abs(d[a + 2] - d[b + 2]) < 10) { isBg[j] = 1; q.push(j); }
    }
  }
  const out = [], nor = [], lum = [];
  const sub = 2; // points per cell edge
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const k = (y * cols + x) * 4, R = d[k], G = d[k + 1], B = d[k + 2];
    const fy = y / rows;
    if (isBg[y * cols + x]) continue;                    // background
    const L = (0.299 * R + 0.587 * G + 0.114 * B) / 255;
    const nx = (x / cols) * 2 - 1, ny = 1 - fy * 2;
    const bulge = Math.max(0, 1 - (nx * nx) / 0.5 - ((ny - 0.2) ** 2) / 1.4);
    for (let s = 0; s < sub; s++) {
      const jx = (rand() - 0.5) / cols * 2, jy = (rand() - 0.5) / rows * 2;
      out.push(nx + jx, (ny + jy) * rows / cols, bulge * 0.35 + L * 0.06);
      nor.push(0, 0, 1);
      lum.push(0.12 + Math.pow(L, 0.85) * 1.05);
    }
  }
  return { pos: new Float32Array(out), nor: new Float32Array(nor), lum: new Float32Array(lum), yMin: -1, yMax: 1, flat: true };
}

/* noise for the planet's land */
const h3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const vnoise = (x, y, z) => {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf), l = (a, b, t) => a + (b - a) * t;
  const c = (a, b, e) => h3(xi + a, yi + b, zi + e);
  return l(l(l(c(0,0,0), c(1,0,0), u), l(c(0,1,0), c(1,1,0), u), v), l(l(c(0,0,1), c(1,0,1), u), l(c(0,1,1), c(1,1,1), u), v), w);
};

export function globeShape(count = SMALL ? 26000 : 52000) {
  const pos = [], nor = [];
  const ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2, r = Math.sqrt(1 - y * y), t = ga * i;
    const x = Math.cos(t) * r, z = Math.sin(t) * r;
    const land = vnoise(x * 2.4 + 5, y * 2.4 + 1, z * 2.4 + 3) * 0.7 + vnoise(x * 6, y * 6, z * 6) * 0.3;
    if (land < 0.46 && rand() > 0.12) continue;
    const k = 0.82 * (land > 0.46 ? 1 + (land - 0.46) * 0.12 : 1);
    pos.push(x * k, y * k, z * k); nor.push(x, y, z);
  }
  for (let i = 0; i < 2600; i++) {                       // orbit ring
    const a = (i / 2600) * Math.PI * 2, R = 1.25 + (rand() - 0.5) * 0.03;
    pos.push(Math.cos(a) * R, (rand() - 0.5) * 0.02, Math.sin(a) * R); nor.push(0, 1, 0);
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), lum: null, yMin: -1, yMax: 1 };
}

export function torusShape(count = SMALL ? 26000 : 48000) {
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3);
  const R = 0.72, r = 0.3;
  for (let i = 0; i < count; i++) {
    const u = rand() * Math.PI * 2, v = rand() * Math.PI * 2;
    const cx = Math.cos(u), sx = Math.sin(u), cv = Math.cos(v), sv = Math.sin(v);
    pos.set([(R + r * cv) * cx, r * sv, (R + r * cv) * sx], i * 3);
    nor.set([cv * cx, sv, cv * sx], i * 3);
  }
  return { pos, nor, lum: null, yMin: -0.4, yMax: 0.4 };
}

export function waveShape(cols = SMALL ? 150 : 240) {
  const rows = Math.round(cols * 0.5), pos = [], nor = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = (i / (cols - 1)) * 2 - 1, z = (j / (rows - 1)) * 2 - 1;
    const y = Math.sin(x * 4 + z * 2) * 0.08 + Math.cos(z * 5 - x * 1.5) * 0.06 + (vnoise(x * 3, 0, z * 3) - 0.5) * 0.12;
    pos.push(x * 1.6, y, z * 0.8);
    nor.push(-Math.cos(x * 4 + z * 2) * 0.3, 1, Math.sin(z * 5 - x * 1.5) * 0.3);
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), lum: null, yMin: -0.2, yMax: 0.2, wave: true };
}

/* a brain sculpted as a signed-distance field: two hemispheres split by the midline
   fissure, temporal lobes under the lateral fissure, folded gyri pressed into the
   surface, a ridged cerebellum and the stem. Points are dropped on the surface and
   pulled onto it; every point carries reg = [region id, path t, kind, shade].
   Regions: 1 frontal, 2 temporal, 3 occipital, 4 parietal, 5 hippocampus, 6 cerebellum.
   Kind: 0 surface, 1 fibre, 2 inner haze. */
export const BRAIN_ANCHORS = {
  1: [0.2, 0.18, 0.84], 2: [0.66, -0.3, 0.22], 3: [0.16, 0.06, -0.86],
  4: [0.26, 0.6, -0.2], 5: [0.33, -0.22, 0.04], 6: [0.16, -0.48, -0.62],
};
export function brainShape(count = SMALL ? 34000 : 72000) {
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
  const smax = (a, b, k) => -smin(-a, -b, k);
  const ell = (x, y, z, c, r) => {
    const px = (x - c[0]) / r[0], py = (y - c[1]) / r[1], pz = (z - c[2]) / r[2];
    const k0 = Math.hypot(px, py, pz), k1 = Math.hypot(px / r[0], py / r[1], pz / r[2]);
    return k0 * (k0 - 1) / (k1 || 1e-6);
  };
  // gyri: sulcus lines where a warped noise crosses its middle value
  const fold = (x, y, z) => {
    const wx = x + (vnoise(x * 2.2 + 4, y * 2.2, z * 2.2) - 0.5) * 0.5;
    const wy = y + (vnoise(x * 2.2, y * 2.2 + 9, z * 2.2) - 0.5) * 0.5;
    const wz = z + (vnoise(x * 2.2, y * 2.2, z * 2.2 + 2) - 0.5) * 0.5;
    const v = vnoise(wx * 5.2 + 1, wy * 5.2 + 3, wz * 5.2 + 5) * 0.8 + vnoise(wx * 11 + 7, wy * 11, wz * 11 + 1) * 0.2;
    return sm(0.7, 0.9, 1 - Math.abs(2 * v - 1));              // 1 inside a sulcus line
  };
  // the cerebrum of one hemisphere, without folds
  const hemi = (x, y, z) => {
    const sd = x < 0 ? -1 : 1, ax = Math.abs(x);
    // dome: higher at the back-top, longer at the front; flatter bottom
    let d = ell(ax, y, z, [0.35, 0.12, -0.02], [0.37, 0.56, 0.94]);
    d = smin(d, ell(ax, y, z, [0.3, 0.02, 0.42], [0.33, 0.42, 0.52]), 0.12);   // frontal pole
    d = smin(d, ell(ax, y, z, [0.28, 0.04, -0.6], [0.3, 0.4, 0.34]), 0.12);    // occipital pole
    d = smax(d, -(y + 0.3 - 0.18 * Math.max(0, -z - 0.2)), 0.1);                // flat floor over the cerebellum and orbit
    // temporal lobe hanging below the lateral fissure
    const t = ell(ax, y, z, [0.43, -0.3, 0.1], [0.29, 0.22, 0.5]);
    // lateral (Sylvian) fissure: a slanted cut on the outer face, rising toward the back
    const fiss = Math.abs((y + 0.08) - (-z * 0.32)) - 0.018;
    let c = smin(d, t, 0.05);
    if (ax > 0.22 && z > -0.42) c = smax(c, -fiss + 0.0 - Math.max(0, 0.36 - ax) * 0.5, 0.02);
    // midline fissure between the hemispheres
    c = smax(c, 0.03 - ax, 0.02);
    return { d: c, tem: t < d - 0.02 ? 1 : 0, sd };
  };
  const cbl = (x, y, z) => {
    const ax = Math.abs(x);
    let d = ell(ax, y, z, [0.24, -0.46, -0.56], [0.3, 0.2, 0.3]);
    d = smax(d, 0.015 - ax, 0.02);
    return d;
  };
  const stem = (x, y, z) => {
    const t = Math.max(0, Math.min(1, (y + 0.3) / -0.7));
    const cx = 0, cy = -0.3 - 0.7 * t, cz = -0.22 - 0.1 * t;
    return Math.hypot(x - cx, y - cy, z - cz) - (0.13 - 0.03 * t);
  };
  // smooth shape first (cheap); the folds are pressed in afterwards along the normal
  const field = (x, y, z) => {
    const h = hemi(x, y, z), dc = cbl(x, y, z), ds = stem(x, y, z);
    let d = h.d, part = h.tem ? 'tem' : 'cer';
    if (dc < d) { d = dc; part = 'cbl'; }
    if (ds < d) { d = ds; part = 'stem'; }
    return { d, part };
  };
  const pos = [], nor = [], reg = [];
  const seeds = [
    { c: [0.35, 0.1, 0], r: [0.42, 0.6, 1.0], w: 0.72 },
    { c: [0.43, -0.3, 0.1], r: [0.32, 0.25, 0.52], w: 0.16 },
    { c: [0.24, -0.46, -0.56], r: [0.33, 0.23, 0.33], w: 0.08 },
    { c: [0, -0.62, -0.27], r: [0.14, 0.38, 0.14], w: 0.04 },
  ];
  const e = 0.004, D = (x, y, z) => field(x, y, z).d;
  for (let m = 0, guard = 0; m < count && guard < count * 4; guard++) {
    let u = rand(), q = seeds[0];
    for (const s of seeds) { if (u < s.w) { q = s; break; } u -= s.w; }
    const uz = rand() * 2 - 1, ph = rand() * Math.PI * 2, rr = Math.sqrt(1 - uz * uz);
    const sd = q.c[0] === 0 ? 1 : (rand() < 0.5 ? -1 : 1);
    let x = sd * q.c[0] + q.r[0] * rr * Math.cos(ph), y = q.c[1] + q.r[1] * uz, z = q.c[2] + q.r[2] * rr * Math.sin(ph);
    let gx = 0, gy = 0, gz = 0, f = 1;
    for (let it = 0; it < 5 && Math.abs(f) > 0.0015; it++) {
      f = D(x, y, z);
      gx = D(x + e, y, z) - f; gy = D(x, y + e, z) - f; gz = D(x, y, z + e) - f;
      const gl = Math.hypot(gx, gy, gz) || 1;
      gx /= gl; gy /= gl; gz /= gl;
      x -= gx * f; y -= gy * f; z -= gz * f;
    }
    const r = field(x, y, z);
    if (Math.abs(r.d) > 0.006) continue;
    let sh = 0.8;
    if (r.part === 'cer' || r.part === 'tem') {
      const fo = fold(x, y, z);
      if (fo > 0.4 && rand() < 0.85) continue;                // leave the grooves nearly empty
      x -= gx * 0.05 * fo; y -= gy * 0.05 * fo; z -= gz * 0.05 * fo;
      sh = 1.1 - 1.0 * fo;
    } else if (r.part === 'cbl') {
      const folia = sm(0.55, 1, Math.sin((y + 0.46) * 70 + (z + 0.56) * 18 + vnoise(x * 5, y * 5, z * 5) * 4));
      x -= gx * 0.012 * folia; y -= gy * 0.012 * folia; z -= gz * 0.012 * folia;
      sh = 0.35 + 0.65 * (1 - folia);
    }
    const below = y + 0.1 < -z * 0.32 && z > -0.5 && Math.abs(x) > 0.16;   // under the lateral fissure
    const region = r.part === 'cbl' ? 6 : r.part === 'stem' ? 0 : (r.part === 'tem' || below) ? 2
      : z > 0.38 ? 1 : z < -0.5 ? 3 : y > 0.28 ? 4 : 0;
    pos.push(x, y, z); nor.push(gx, gy, gz); reg.push(region, 0, 0, sh); m++;
  }
  const inside = (x, y, z) => D(x, y, z) < -0.03;
  // hippocampus: a curled tube deep in each temporal lobe
  const hip = SMALL ? 1100 : 2200;
  for (const sd of [-1, 1]) for (let m = 0; m < hip; m++) {
    const u = rand(), a = rand() * Math.PI * 2;
    const P = t => [sd * (0.34 - 0.05 * t), -0.3 + 0.2 * t * t, 0.32 - 0.72 * t];
    const p0 = P(u), p1 = P(Math.min(1, u + 0.01) + (u > 0.99 ? -0.02 : 0));
    let T = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]]; const tl = Math.hypot(...T) || 1; T = T.map(v => v / tl);
    let A = [0, T[2], -T[1]]; const al = Math.hypot(...A) || 1; A = A.map(v => v / al);
    const B = [T[1] * A[2] - T[2] * A[1], T[2] * A[0] - T[0] * A[2], T[0] * A[1] - T[1] * A[0]];
    const rt = 0.065 * (1 - 0.35 * u), ca = Math.cos(a), sa = Math.sin(a);
    const N = [ca * A[0] + sa * B[0], ca * A[1] + sa * B[1], ca * A[2] + sa * B[2]];
    pos.push(p0[0] + rt * N[0], p0[1] + rt * N[1], p0[2] + rt * N[2]); nor.push(...N); reg.push(5, 0, 0, 1);
  }
  // faint haze inside the cerebrum, so flying close still shows depth
  const haze = SMALL ? 1200 : 2600;
  for (let m = 0, g = 0; m < haze && g < haze * 8; g++) {
    const x = (rand() * 2 - 1) * 0.75, y = rand() * 1.1 - 0.45, z = (rand() * 2 - 1) * 0.9;
    if (!inside(x, y, z)) continue;
    pos.push(x, y, z); nor.push(0, 0, 1); reg.push(0, 0, 2, 1); m++;
  }
  // fibres: strands from the brain stem out to every region; pulses travel along t
  const S = [0, -0.46, -0.22], per = SMALL ? 120 : 240;
  const ends = Object.entries(BRAIN_ANCHORS).map(([id, a]) => [Number(id), a]);
  for (const [id, a] of [...ends, ...[1, 2, 3, 4].map(id => [id, [-BRAIN_ANCHORS[id][0], BRAIN_ANCHORS[id][1], BRAIN_ANCHORS[id][2]]])]) {
    for (let st = 0; st < 4; st++) {
      const C = [a[0] * 0.35 + (rand() - 0.5) * 0.16, 0.06 + (rand() - 0.5) * 0.16, a[2] * 0.3 + (rand() - 0.5) * 0.16];
      for (let m = 0; m < per; m++) {
        const t = m / (per - 1), w = 1 - t;
        const x = w * w * S[0] + 2 * w * t * C[0] + t * t * a[0];
        const y = w * w * S[1] + 2 * w * t * C[1] + t * t * a[1];
        const z = w * w * S[2] + 2 * w * t * C[2] + t * t * a[2];
        pos.push(x + (rand() - 0.5) * 0.008, y + (rand() - 0.5) * 0.008, z + (rand() - 0.5) * 0.008); nor.push(0, 0, 1); reg.push(id, t, 1, 1);
      }
    }
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), reg: new Float32Array(reg), lum: null, yMin: -1.1, yMax: 0.7 };
}

/* ---------- renderer ---------- */

const VS = `
attribute vec3 aPos; attribute vec3 aNor; attribute vec2 aSeed; attribute vec4 aReg;
uniform mat3 uRot; uniform float uDist, uF, uAspect, uTime, uSize, uDpr, uAssemble, uQuant, uUseLum, uDust, uYMin, uYMax, uWave, uFade;
uniform vec2 uOffset, uMouse, uRes; uniform vec3 uColA, uColB, uHi; uniform float uW[7]; uniform float uFocus, uCull;
varying vec4 vCol;
float h(float n){ return fract(sin(n) * 43758.5453); }
void main(){
  float s = aSeed.x;
  vec3 p = aPos;
  if (uWave > 0.5) p.y += sin(p.x * 3.0 + uTime * 0.6) * 0.05 + cos(p.z * 4.0 + uTime * 0.4) * 0.04;
  p += aNor * sin(uTime * 1.4 + s * 60.0) * 0.004;
  // the bottom of the bust breaks into drifting dust
  float low = clamp((uDust - p.y) / 0.5, 0.0, 1.0);
  float drift = fract(uTime * 0.05 + s);
  p += vec3((h(s * 7.0) - 0.5) * 0.9, -0.35 - h(s * 9.0) * 0.4, (h(s * 3.0) - 0.5) * 0.5) * low * drift;
  // assemble: points fly in from a cloud
  vec3 sc = (vec3(h(s * 11.0), h(s * 13.0), h(s * 17.0)) - 0.5) * vec3(7.0, 5.0, 4.0);
  float a = clamp(uAssemble * 1.7 - h(s * 5.0) * 0.7, 0.0, 1.0); a = a * a * (3.0 - 2.0 * a);
  p = mix(sc, p, a);
  vec3 r = uRot * p;
  vec3 n = normalize(uRot * aNor);
  float z = max(uDist - r.z, 0.2);
  vec2 ndc = vec2(r.x * uF / z / uAspect, r.y * uF / z) + uOffset;
  vec2 px = (ndc * 0.5 + 0.5) * uRes;
  vec2 mp = (uMouse * 0.5 + 0.5) * uRes;
  vec2 d = px - mp; float dl = length(d); float rr = 90.0 * uDpr;
  float push = max(0.0, rr - dl) / rr; px += d / max(dl, 1.0) * push * push * rr * 0.6;
  if (uQuant > 0.0) px = floor(px / uQuant + 0.5) * uQuant;
  gl_Position = vec4(px / uRes * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = min(max(1.0, uSize * uDpr * uF / z), 40.0 * uDpr);
  vec3 L = normalize(vec3(-0.45, 0.55, 0.75));
  float diff = max(dot(n, L), 0.0);
  float rim = pow(1.0 - abs(n.z), 2.5);
  float lit = mix(0.14 + 0.95 * diff + 0.45 * rim, aSeed.y, uUseLum) * aReg.w;
  float hgt = clamp((aPos.y - uYMin) / (uYMax - uYMin), 0.0, 1.0);
  vec3 col = mix(uColB, uColA, smoothstep(0.0, 0.42, hgt));
  float front = clamp(r.z * 0.5 + 0.6, 0.0, 1.0);
  float alpha = 0.8 * clamp(lit, 0.0, 1.2) * (0.15 + 0.85 * front) * (1.0 - low * (0.4 + drift * 0.6)) * mix(0.35, 1.0, a) * uFade;
  // brain regions: the active one glows orange and sparkles, the rest step back
  int idx = int(aReg.x + 0.5); float w = 0.0;
  for (int i = 1; i < 7; i++) { if (i == idx) w = uW[i]; }
  float tw = step(0.975, h(s * 41.0 + floor(uTime * 7.0))) * w;
  col = mix(col, uHi, w * 0.9) + tw * vec3(0.35, 0.2, 0.08);
  alpha *= mix(1.0, 0.2, uFocus * (1.0 - w)) * (1.0 + w * 0.7) + tw * 0.4;
  if (aReg.z > 0.5 && aReg.z < 1.5) {               // fibre: a pulse runs from the stem to the region
    float ph = fract(uTime * 0.42 - aReg.y + float(idx) * 0.17 + h(s * 3.0) * 0.06);
    float pulse = 1.0 - smoothstep(0.0, 0.07, ph);
    float on = max(w, 1.0 - uFocus) * 0.6 + w * 0.4;
    col = mix(uColA * 0.8, uHi, max(pulse, w * 0.6));
    alpha = (0.07 + 0.08 * w + pulse * 0.85 * on) * uFade;
  }
  if (aReg.z > 1.5) alpha *= 0.3;                     // inner haze
  if (aReg.z < 0.5) {                                 // far side of a solid shape steps back
    float facing = dot(n, normalize(vec3(0.0, 0.0, uDist) - r));
    alpha *= mix(1.0, 0.06 + 0.94 * smoothstep(-0.2, 0.25, facing), uCull);
  }
  alpha *= step(0.3, uDist - r.z);                    // nothing behind the camera
  vCol = vec4(col * min(lit, 1.25), alpha);
}`;
const FS = `
precision mediump float;
varying vec4 vCol;
void main(){
  vec2 c = gl_PointCoord - 0.5;
  if (max(abs(c.x), abs(c.y)) > 0.44) discard;
  gl_FragColor = vec4(vCol.rgb * vCol.a, vCol.a);
}`;

const hex = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };

export class Field {
  constructor(canvas, shape, opts = {}) {
    this.c = canvas; this.shape = shape;
    this.o = Object.assign({
      size: 0.0062, quant: 0, colA: '#f6f1ea', colB: '#e8741c', dust: -0.62, fov: 32,
      view: { yaw: 0, pitch: 0, dist: 5.2, x: 0, y: 0, zoom: 1 }, spin: 0, follow: 0.35, assemble: true,
    }, opts);
    this.view = Object.assign({}, this.o.view); this.target = Object.assign({}, this.o.view);
    this.mouse = [9, 9]; this.mt = [9, 9]; this.tilt = [0, 0];
    this.assemble = this.o.assemble && !REDUCE ? 0 : 1; this.fade = 1; this.live = true; this.t0 = performance.now();
    const gl = this.gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false, alpha: true });
    if (!gl) { canvas.classList.add('no-gl'); this.dead = true; return; }
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const pr = this.pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
    const n = shape.pos.length / 3; this.n = n;
    const seed = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { seed[i * 2] = rand(); seed[i * 2 + 1] = shape.lum ? shape.lum[i] : 0; }
    const attr = (name, data, size) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); const l = gl.getAttribLocation(pr, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0); };
    attr('aPos', shape.pos, 3); attr('aNor', shape.nor, 3); attr('aSeed', seed, 2);
    let reg = shape.reg; if (!reg) { reg = new Float32Array(n * 4); for (let i = 0; i < n; i++) reg[i * 4 + 3] = 1; }
    attr('aReg', reg, 4);
    this.weights = new Float32Array(7); this.focus = 0;
    this.u = {}; for (const k of ['uRot','uDist','uF','uAspect','uTime','uSize','uDpr','uAssemble','uQuant','uUseLum','uDust','uYMin','uYMax','uOffset','uMouse','uRes','uColA','uColB','uWave','uFade','uHi','uW','uFocus','uCull']) this.u[k] = gl.getUniformLocation(pr, k);
    gl.uniform3fv(this.u.uColA, hex(this.o.colA)); gl.uniform3fv(this.u.uColB, hex(this.o.colB)); gl.uniform3fv(this.u.uHi, hex(this.o.hi || '#ff8a2a'));
    gl.uniform1f(this.u.uUseLum, shape.lum ? 1 : 0); gl.uniform1f(this.u.uYMin, shape.yMin); gl.uniform1f(this.u.uYMax, shape.yMax);
    gl.uniform1f(this.u.uWave, shape.wave ? 1 : 0); gl.uniform1f(this.u.uDpr, DPR);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.resize(); this._rs = () => this.resize(); addEventListener('resize', this._rs);
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.dead = true; canvas.classList.add('no-gl'); });
    const onMove = e => { const r = canvas.getBoundingClientRect(); this.mt = [((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1)]; this.tilt = [(e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1]; };
    addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', () => { this.mt = [9, 9]; });
    canvas.classList.add('is-on');
    Field.all.push(this);
    new IntersectionObserver(([e]) => { this.live = e.isIntersecting; }, { rootMargin: '120px' }).observe(canvas);
  }
  resize() {
    const r = this.c.getBoundingClientRect();
    this.w = Math.max(1, r.width); this.h = Math.max(1, r.height);
    this.c.width = Math.round(this.w * DPR); this.c.height = Math.round(this.h * DPR);
    this.gl.viewport(0, 0, this.c.width, this.c.height);
  }
  set(v) { Object.assign(this.target, v); }
  /* where a model-space point lands on the canvas, in CSS pixels (null when behind the camera) */
  project([x, y, z]) {
    const c = this.cur; if (!c) return null;
    const rx = c.cy * x + c.sy * z, ry = c.sp * c.sy * x + c.cp * y - c.sp * c.cy * z, rz = -c.cp * c.sy * x + c.sp * y + c.cp * c.cy * z;
    const zz = c.dist - rz; if (zz < 0.3) return null;
    const nx = rx * c.f / zz / c.aspect + c.x, ny = ry * c.f / zz + c.y;
    return { x: (nx * 0.5 + 0.5) * this.w, y: (1 - (ny * 0.5 + 0.5)) * this.h };
  }
  jump(v) { Object.assign(this.target, v); Object.assign(this.view, v); }
  frame(now) {
    if (this.dead || !this.live || document.hidden) return;
    if (this.fade <= 0.002) { if (!this.blank) { this.gl.clearColor(0, 0, 0, 0); this.gl.clear(this.gl.COLOR_BUFFER_BIT); this.blank = true; } return; }
    this.blank = false;
    const gl = this.gl, u = this.u, v = this.view, T = this.target, o = this.o;
    const t = (now - this.t0) / 1000;
    for (const k in T) v[k] += (T[k] - v[k]) * 0.08;
    if (this.assemble < 1) { this.a0 = this.a0 || now; this.assemble = Math.min(1, (now - this.a0) / 2800); }
    this.mouse[0] += (this.mt[0] - this.mouse[0]) * 0.2; this.mouse[1] += (this.mt[1] - this.mouse[1]) * 0.2;
    const yaw = v.yaw + (REDUCE ? 0 : Math.sin(t * 0.25) * o.spin) + this.tilt[0] * o.follow;
    const pitch = v.pitch + this.tilt[1] * o.follow * 0.35;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    // R = Rx(pitch) * Ry(yaw), column-major
    gl.uniformMatrix3fv(u.uRot, false, [cy, sp * sy, -cp * sy, 0, cp, sp, sy, -sp * cy, cp * cy]);
    const f = 1 / Math.tan((o.fov * Math.PI / 180) / 2);
    gl.uniform1f(u.uF, f * v.zoom); gl.uniform1f(u.uDist, v.dist); gl.uniform1f(u.uAspect, this.w / this.h);
    gl.uniform1f(u.uTime, REDUCE ? 0 : t); gl.uniform1f(u.uSize, o.size * this.h); gl.uniform1f(u.uAssemble, this.assemble);
    gl.uniform1f(u.uQuant, o.quant * DPR); gl.uniform1f(u.uDust, o.dust); gl.uniform1f(u.uFade, this.fade);
    gl.uniform1fv(u.uW, this.weights); gl.uniform1f(u.uFocus, this.focus); gl.uniform1f(u.uCull, this.o.cull || 0);
    this.cur = { cy, sy, cp, sp, f: f * v.zoom, dist: v.dist, x: v.x, y: v.y, aspect: this.w / this.h };
    gl.uniform2f(u.uOffset, v.x, v.y); gl.uniform2f(u.uMouse, this.mouse[0], this.mouse[1]); gl.uniform2f(u.uRes, this.c.width, this.c.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, this.n);
  }
}
Field.all = [];
const loop = now => { for (const f of Field.all) f.frame(now); requestAnimationFrame(loop); };
requestAnimationFrame(loop);

