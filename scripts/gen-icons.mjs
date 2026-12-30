/**
 * Generates the PWA icons as real PNG files with no browser dependency.
 * Rasterises the NIGHTFALL AIM LAB brand mark (octagon plate, amber band,
 * reticle) with supersampling and writes standard RGBA PNGs.
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'public/icons');
mkdirSync(outDir, { recursive: true });

/* ---------- PNG encoding ---------- */
const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}
function encodePNG(w, h, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const stride = w * 4 + 1;
  const raw = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * w * 4, (y + 1) * w * 4);
  }
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ---------- helpers ---------- */
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (e0, e1, x) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

function sdRoundRect(px, py, x, y, w, h, r) {
  const cx = x + w / 2, cy = y + h / 2;
  const qx = Math.abs(px - cx) - (w / 2 - r);
  const qy = Math.abs(py - cy) - (h / 2 - r);
  return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r;
}

/* ---------- brand raster (512 design space) ---------- */
const C = {
  amberHi: hex('#ffd98f'),
  amber: hex('#f5a524'),
  amberLo: hex('#d98814'),
  ink: hex('#060b11'),
  plate: hex('#08121c'),
  white: hex('#fbf3e2'),
};

function octagonDistance(u, v) {
  // inside > 0
  return Math.min(
    u - 2,
    62 - u,
    v - 2,
    62 - v,
    (u + v - 10) / Math.SQRT2,
    (54 - u + v) / Math.SQRT2,
    (118 - u - v) / Math.SQRT2,
    (54 - v + u) / Math.SQRT2,
  );
}

function sample(px, py, opt) {
  // returns [r,g,b,a] in 0..255
  let R = 0, G = 0, B = 0, A = 0;

  if (opt.rounded) {
    const d = sdRoundRect(px, py, 0, 0, 512, 512, opt.radius ?? 108);
    const a = clamp01(0.5 - d);
    if (a <= 0) return [0, 0, 0, 0];
    A = a;
  } else {
    A = 1;
  }

  // base gradient
  const t = clamp01((px * 0.55 + py * 0.75) / 520);
  R = mix(19, 5, t);
  G = mix(32, 10, t);
  B = mix(48, 17, t);

  // radial amber glow behind mark
  const gd = Math.hypot(px - 256, py - 238) / 512;
  const ga = Math.pow(clamp01(1 - gd * 1.9), 2.2) * 0.42;
  R += C.amber[0] * ga * 0.8;
  G += C.amber[1] * ga * 0.8;
  B += C.amber[2] * ga * 0.8;
  // teal rim glow bottom right
  const td = Math.hypot(px - 470, py - 500) / 512;
  const ta = Math.pow(clamp01(1 - td * 1.7), 2.5) * 0.3;
  R += 45 * ta;
  G += 196 * ta;
  B += 182 * ta;

  // range grid
  const gx = Math.abs(((px % 32) + 32) % 32 - 16);
  const gy = Math.abs(((py % 32) + 32) % 32 - 16);
  const line = Math.max(smooth(1.5, 0.4, 16 - gx), smooth(1.5, 0.4, 16 - gy));
  // simpler: narrow line near multiples of 32
  const mx = Math.min(px % 32, 32 - (px % 32));
  const my = Math.min(py % 32, 32 - (py % 32));
  const grid = Math.max(smooth(1.4, 0.3, mx), smooth(1.4, 0.3, my));
  R = mix(R, 150, grid * 0.085);
  G = mix(G, 180, grid * 0.085);
  B = mix(B, 205, grid * 0.085);

  // faint horizon accent lines
  if (py > 350 && py < 470) {
    const hz = Math.abs(py - 412);
    const hl = smooth(3, 0.5, hz) * smooth(0, 80, px) * smooth(512, 432, px);
    R = mix(R, 245, hl * 0.07);
    G = mix(G, 165, hl * 0.07);
    B = mix(B, 36, hl * 0.07);
  }

  // inner border on rounded icons
  if (opt.rounded) {
    const d = sdRoundRect(px, py, 12, 12, 488, 488, (opt.radius ?? 108) - 7);
    const st = smooth(1.8, 0.4, Math.abs(d));
    R = mix(R, 255, st * 0.2);
    G = mix(G, 190, st * 0.2);
    B = mix(B, 95, st * 0.2);
  }

  // ---- brand mark ----
  const L = opt.logo;
  const lx = (512 - L) / 2;
  const ly = (512 - L) / 2;
  const lpx = px - lx;
  const lpy = py - ly;
  if (lpx > -4 && lpx < L + 4 && lpy > -4 && lpy < L + 4) {
    const k = 64 / L;
    const u = lpx * k;
    const v = lpy * k;
    const d = octagonDistance(u, v);

    // drop shadow
    const ds = octagonDistance((lpx - 5) * k, (lpy - 10) * k);
    const sh = smooth(0, 9, ds) * 0.55;
    R *= 1 - sh; G *= 1 - sh; B *= 1 - sh;

    if (d > 0) {
      // plate body
      let pr = C.plate[0], pg = C.plate[1], pb = C.plate[2];
      const sheen = clamp01(1 - (u + v) / 96);
      pr += sheen * 10; pg += sheen * 16; pb += sheen * 22;

      // amber top band
      const bandTop = C.amberHi, bandBot = C.amberLo;
      const bt = clamp01(v / 19);
      const br = mix(bandTop[0], bandBot[0], bt);
      const bg = mix(bandTop[1], bandBot[1], bt);
      const bb = mix(bandTop[2], bandBot[2], bt);
      const bandMask = smooth(18.6, 17.6, v);
      pr = mix(pr, br, bandMask);
      pg = mix(pg, bg, bandMask);
      pb = mix(pb, bb, bandMask);

      // notch in the band
      const nd = sdRoundRect(u, v, 26.2, 6.6, 11.6, 6.4, 1.6);
      const nm = smooth(0.7, 0.2, nd);
      pr = mix(pr, C.amberLo[0] * 0.55, nm);
      pg = mix(pg, C.amberLo[1] * 0.55, nm);
      pb = mix(pb, C.amberLo[2] * 0.55, nm);

      // dark divider under band
      const div = smooth(0.9, 0.2, Math.abs(v - 19.6));
      pr = mix(pr, 5, div * 0.85);
      pg = mix(pg, 9, div * 0.85);
      pb = mix(pb, 14, div * 0.85);

      // reticle ring
      const cu = 32, cv = 39.2;
      const dx = u - cu, dy = v - cv;
      const rr = Math.hypot(dx, dy);
      const ring = smooth(1.05, 0.35, Math.abs(rr - 10.6)) * smooth(0, 1.4, v - 19.6);
      // cross hair arms
      const armV = smooth(1.05, 0.35, Math.abs(dx)) * smooth(0, 1.2, v - 22.5) * smooth(53.5, 49.5, v);
      const armH = smooth(1.05, 0.35, Math.abs(dy)) * smooth(0, 1.2, u - 17.5) * smooth(46.5, 43.5, u);
      const arms = Math.max(armV, armH);
      const ret = Math.max(ring, arms) * smooth(0, 1.2, v - 19.8);
      pr = mix(pr, C.amber[0], ret);
      pg = mix(pg, C.amber[1], ret);
      pb = mix(pb, C.amber[2], ret);

      // centre dot
      const dot = smooth(3.0, 2.1, rr);
      pr = mix(pr, C.white[0], dot);
      pg = mix(pg, C.white[1], dot);
      pb = mix(pb, C.white[2], dot);

      // rim stroke
      const rim = smooth(1.25, 0.3, d);
      const rimC = v < 19 ? C.amberHi : [124, 158, 190];
      pr = mix(pr, rimC[0], rim * (v < 19 ? 0.85 : 0.42));
      pg = mix(pg, rimC[1], rim * (v < 19 ? 0.85 : 0.42));
      pb = mix(pb, rimC[2], rim * (v < 19 ? 0.85 : 0.42));

      R = pr; G = pg; B = pb;
    }
  }

  return [R, G, B, A];
}

function render(size, opt) {
  const SS = opt.ss ?? (size >= 512 ? 2 : 3);
  const buf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const px = ((x + (sx + 0.5) / SS) / size) * 512;
          const py = ((y + (sy + 0.5) / SS) / size) * 512;
          const c = sample(px, py, opt);
          r += c[0] * c[3];
          g += c[1] * c[3];
          b += c[2] * c[3];
          a += c[3];
        }
      }
      const i = (y * size + x) * 4;
      const aa = a / (SS * SS);
      const inv = a > 0 ? 1 / a : 0;
      buf[i] = Math.round(Math.min(255, Math.max(0, r * inv)));
      buf[i + 1] = Math.round(Math.min(255, Math.max(0, g * inv)));
      buf[i + 2] = Math.round(Math.min(255, Math.max(0, b * inv)));
      buf[i + 3] = Math.round(clamp01(aa) * 255);
    }
  }
  return encodePNG(size, size, buf);
}

const targets = [
  { name: 'icon-512.png', size: 512, opt: { rounded: true, radius: 108, logo: 356 } },
  { name: 'icon-192.png', size: 192, opt: { rounded: true, radius: 108, logo: 356 } },
  { name: 'icon-maskable-512.png', size: 512, opt: { rounded: false, logo: 286, ss: 2 } },
  { name: 'apple-touch-icon.png', size: 180, opt: { rounded: false, logo: 330, ss: 3 } },
];

for (const t of targets) {
  const png = render(t.size, t.opt);
  writeFileSync(resolve(outDir, t.name), png);
  console.log(`${t.name}: ${png.length} bytes`);
}
