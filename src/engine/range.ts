import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mulberry32 } from '../lib/storage';

export const PLAYER_Z = 4.2;
export const EYE_Y = 1.68;
export const FLOOR_MIN_Z = -35;
export const FLOOR_MAX_Z = 9;
export const FLOOR_LEN = FLOOR_MAX_Z - FLOOR_MIN_Z;
export const FLOOR_CENTER_Z = (FLOOR_MIN_Z + FLOOR_MAX_Z) / 2;
export const ROOM_HALF_W = 11;
export const CEIL_Y = 7.4;

export interface RangeBuild {
  group: THREE.Group;
  colliders: THREE.Object3D[];
  cover: THREE.Group;
  update: (dt: number, t: number) => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function texFromCanvas(c: HTMLCanvasElement, aniso = 8): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}

function concreteCanvas(size: number, base: [number, number, number], seed: number): HTMLCanvasElement {
  const [c, x] = makeCanvas(size, size);
  const rnd = mulberry32(seed);
  x.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
  x.fillRect(0, 0, size, size);
  // soft cloudy blotches
  for (let i = 0; i < 38; i++) {
    const px = rnd() * size;
    const py = rnd() * size;
    const r = 40 + rnd() * 150;
    const light = rnd() > 0.5;
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, light ? 'rgba(160,180,200,0.07)' : 'rgba(0,0,0,0.16)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(px - r, py - r, r * 2, r * 2);
  }
  // grain
  for (let i = 0; i < 5200; i++) {
    const v = rnd() > 0.5 ? 255 : 0;
    x.fillStyle = `rgba(${v},${v},${v},${0.018 + rnd() * 0.035})`;
    const s = 1 + rnd() * 2;
    x.fillRect(rnd() * size, rnd() * size, s, s);
  }
  // fine cracks
  x.strokeStyle = 'rgba(0,0,0,0.22)';
  for (let i = 0; i < 7; i++) {
    let px = rnd() * size;
    let py = rnd() * size;
    x.lineWidth = 0.7 + rnd();
    x.beginPath();
    x.moveTo(px, py);
    for (let k = 0; k < 9; k++) {
      px += (rnd() - 0.5) * 40;
      py += 10 + rnd() * 26;
      x.lineTo(px, py);
    }
    x.stroke();
  }
  return c;
}

function floorCanvas(aniso: number): HTMLCanvasElement {
  const W = 1024;
  const H = 2048;
  const [c, x] = makeCanvas(W, H);
  const rnd = mulberry32(7707);
  x.fillStyle = '#171d25';
  x.fillRect(0, 0, W, H);
  // subtle long strips
  for (let i = 0; i < 80; i++) {
    const py = rnd() * H;
    const r = 80 + rnd() * 220;
    const g = x.createRadialGradient(rnd() * W, py, 0, W / 2, py, r * 2.2);
    const bright = rnd() > 0.55;
    g.addColorStop(0, bright ? 'rgba(120,150,180,0.07)' : 'rgba(0,0,0,0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(0, py - r, W, r * 2);
  }
  for (let i = 0; i < 9000; i++) {
    const v = rnd() > 0.5 ? 255 : 0;
    x.fillStyle = `rgba(${v},${v},${v},${0.015 + rnd() * 0.035})`;
    x.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  const pxX = (wx: number) => ((wx + ROOM_HALF_W) / (ROOM_HALF_W * 2)) * W;
  const pxZ = (wz: number) => ((wz - FLOOR_MIN_Z) / FLOOR_LEN) * H;

  // lane seams
  x.strokeStyle = 'rgba(0,0,0,0.42)';
  x.lineWidth = 3;
  for (const lx of [-7.33, -3.67, 0, 3.67, 7.33]) {
    x.beginPath();
    x.moveTo(pxX(lx), 0);
    x.lineTo(pxX(lx), H);
    x.stroke();
  }
  x.strokeStyle = 'rgba(150,170,190,0.09)';
  x.lineWidth = 1.5;
  for (const lx of [-7.33, -3.67, 0, 3.67, 7.33]) {
    x.beginPath();
    x.moveTo(pxX(lx) + 3, 0);
    x.lineTo(pxX(lx) + 3, H);
    x.stroke();
  }
  // lane guide dashed accents
  x.strokeStyle = 'rgba(126,160,190,0.16)';
  x.lineWidth = 3;
  x.setLineDash([18, 26]);
  for (const lx of [-5.5, 5.5]) {
    x.beginPath();
    x.moveTo(pxX(lx), pxZ(FLOOR_MAX_Z));
    x.lineTo(pxX(lx), pxZ(FLOOR_MIN_Z));
    x.stroke();
  }
  x.setLineDash([]);

  // distance markers
  const distances = [5, 10, 15, 20, 25, 30, 35];
  for (const d of distances) {
    const wz = PLAYER_Z - d;
    const cy = pxZ(wz);
    x.strokeStyle = d % 10 === 0 ? 'rgba(210,224,238,0.24)' : 'rgba(210,224,238,0.11)';
    x.lineWidth = d % 10 === 0 ? 3 : 2;
    x.setLineDash(d % 10 === 0 ? [] : [10, 16]);
    x.beginPath();
    x.moveTo(pxX(-9.6), cy);
    x.lineTo(pxX(9.6), cy);
    x.stroke();
    x.setLineDash([]);
    if (d % 10 === 0) {
      x.font = '700 34px Arial, Helvetica, sans-serif';
      x.fillStyle = 'rgba(220,232,244,0.5)';
      x.textBaseline = 'bottom';
      x.textAlign = 'left';
      x.fillText(`${d}M`, pxX(-10.4), cy - 8);
      x.textAlign = 'right';
      x.fillText(`${d}M`, pxX(10.4), cy - 8);
      x.fillStyle = 'rgba(245,165,36,0.75)';
      x.fillRect(pxX(-8.8), cy - 5, 36, 5);
      x.fillRect(pxX(8.3), cy - 5, 36, 5);
    }
  }

  // Firing line with hazard stripe block
  const fireY = pxZ(PLAYER_Z);
  const stripeTop = pxZ(PLAYER_Z + 1.5);
  const stripeBot = pxZ(PLAYER_Z + 2.05);
  x.save();
  x.beginPath();
  x.rect(pxX(-9.3), stripeTop, pxX(9.3) - pxX(-9.3), stripeBot - stripeTop);
  x.clip();
  x.fillStyle = '#d89122';
  x.fillRect(pxX(-9.3), stripeTop, pxX(9.3) - pxX(-9.3), stripeBot - stripeTop);
  x.fillStyle = '#11151a';
  for (let sx = -100; sx < W + 100; sx += 46) {
    x.beginPath();
    x.moveTo(sx, stripeBot);
    x.lineTo(sx + 23, stripeBot);
    x.lineTo(sx + 23 + 70, stripeTop);
    x.lineTo(sx + 70, stripeTop);
    x.closePath();
    x.fill();
  }
  x.restore();
  x.strokeStyle = 'rgba(245,165,36,0.9)';
  x.lineWidth = 7;
  x.beginPath();
  x.moveTo(pxX(-10.6), fireY);
  x.lineTo(pxX(10.6), fireY);
  x.stroke();
  x.strokeStyle = 'rgba(255,255,255,0.12)';
  x.lineWidth = 2;
  x.beginPath();
  x.moveTo(pxX(-10.6), fireY + 5);
  x.lineTo(pxX(10.6), fireY + 5);
  x.stroke();

  // stencil labels
  x.save();
  x.font = '900 92px "Arial Black", Impact, Arial, sans-serif';
  x.fillStyle = 'rgba(170,195,220,0.10)';
  x.textAlign = 'center';
  x.fillText('NIGHTFALL', pxX(0), pxZ(-4.0));
  x.font = '700 30px Arial, Helvetica, sans-serif';
  x.fillStyle = 'rgba(200,218,236,0.22)';
  x.fillText('RANGE 07  ·  PRECISION WING', pxX(0), pxZ(-4.0) + 44);
  x.restore();

  // lane numbers near firing line
  x.font = '800 46px Arial, Helvetica, sans-serif';
  x.textAlign = 'center';
  x.fillStyle = 'rgba(210,224,238,0.30)';
  const laneCenters = [-9, -5.5, -1.85, 1.85, 5.5, 9];
  laneCenters.forEach((lx, i) => {
    x.fillText(String(i + 1).padStart(2, '0'), pxX(lx), fireY + 66);
  });

  // scuffs and tire marks
  for (let i = 0; i < 24; i++) {
    x.strokeStyle = `rgba(0,0,0,${0.05 + rnd() * 0.1})`;
    x.lineWidth = 2 + rnd() * 5;
    const sx = rnd() * W;
    const sy = pxZ(2) + rnd() * (H - pxZ(2));
    x.beginPath();
    x.moveTo(sx, sy);
    x.quadraticCurveTo(sx + (rnd() - 0.5) * 160, sy + (rnd() - 0.5) * 60, sx + (rnd() - 0.5) * 220, sy + (rnd() - 0.5) * 90);
    x.stroke();
  }
  return c;
}

function signCanvas(
  w: number,
  h: number,
  title: string,
  sub: string,
  accent: string,
  opts: { align?: 'left' | 'center'; kicker?: string; hazard?: boolean; bg?: string; bigNumber?: string } = {},
): HTMLCanvasElement {
  const [c, x] = makeCanvas(w, h);
  const bg = opts.bg || '#0a1017';
  x.fillStyle = bg;
  x.fillRect(0, 0, w, h);
  // faint grid
  x.strokeStyle = 'rgba(120,150,180,0.055)';
  x.lineWidth = 1;
  for (let gx = 0; gx < w; gx += 48) {
    x.beginPath();
    x.moveTo(gx, 0);
    x.lineTo(gx, h);
    x.stroke();
  }
  for (let gy = 0; gy < h; gy += 48) {
    x.beginPath();
    x.moveTo(0, gy);
    x.lineTo(w, gy);
    x.stroke();
  }
  // accent edge
  x.fillStyle = accent;
  x.fillRect(0, 0, 8, h);
  if (opts.hazard) {
    const hy = h - 26;
    x.fillStyle = accent;
    x.fillRect(8, hy, w - 8, 26);
    x.fillStyle = '#0a0d11';
    for (let sx = -30; sx < w + 30; sx += 44) {
      x.beginPath();
      x.moveTo(sx, hy + 26);
      x.lineTo(sx + 22, hy + 26);
      x.lineTo(sx + 46, hy);
      x.lineTo(sx + 24, hy);
      x.closePath();
      x.fill();
    }
  }
  const left = 44;
  const center = opts.align === 'center';
  x.textAlign = center ? 'center' : 'left';
  const tx = center ? w / 2 : left;
  if (opts.kicker) {
    x.font = '700 28px Arial, Helvetica, sans-serif';
    x.fillStyle = accent;
    x.fillText(opts.kicker, tx, 62);
  }
  x.font = `900 ${Math.round(h * 0.34)}px "Arial Black", Impact, Arial, sans-serif`;
  x.fillStyle = '#e6edf5';
  x.fillText(title, tx, opts.kicker ? h * 0.5 : h * 0.46);
  x.font = '600 26px Arial, Helvetica, sans-serif';
  x.fillStyle = 'rgba(190,208,226,0.66)';
  x.fillText(sub, tx, h * 0.72);
  if (opts.bigNumber) {
    x.font = `900 ${Math.round(h * 0.7)}px "Arial Black", Impact, Arial, sans-serif`;
    x.fillStyle = 'rgba(255,255,255,0.06)';
    x.textAlign = 'right';
    x.fillText(opts.bigNumber, w - 30, h * 0.86);
  }
  // corner ticks
  x.strokeStyle = accent;
  x.lineWidth = 3;
  x.beginPath();
  x.moveTo(w - 60, 24);
  x.lineTo(w - 24, 24);
  x.lineTo(w - 24, 60);
  x.stroke();
  return c;
}

function hazardTexture(aniso: number): THREE.CanvasTexture {
  const [c, x] = makeCanvas(256, 64);
  x.fillStyle = '#e0a021';
  x.fillRect(0, 0, 256, 64);
  x.fillStyle = '#101418';
  for (let sx = -70; sx < 300; sx += 64) {
    x.beginPath();
    x.moveTo(sx, 64);
    x.lineTo(sx + 32, 64);
    x.lineTo(sx + 76, 0);
    x.lineTo(sx + 44, 0);
    x.closePath();
    x.fill();
  }
  const t = texFromCanvas(c, aniso);
  return t;
}

function ribbedBackstopTexture(aniso: number): THREE.CanvasTexture {
  const [c, x] = makeCanvas(1024, 512);
  x.fillStyle = '#0c1117';
  x.fillRect(0, 0, 1024, 512);
  for (let y = 0; y < 512; y += 26) {
    const g = x.createLinearGradient(0, y, 0, y + 26);
    g.addColorStop(0, '#1b2530');
    g.addColorStop(0.45, '#0e141b');
    g.addColorStop(1, '#06090c');
    x.fillStyle = g;
    x.fillRect(0, y, 1024, 26);
  }
  x.fillStyle = 'rgba(0,0,0,0.32)';
  for (let vx = 0; vx < 1024; vx += 256) x.fillRect(vx, 0, 5, 512);
  // stencils
  x.font = '900 180px "Arial Black", Impact, Arial, sans-serif';
  x.textAlign = 'center';
  x.fillStyle = 'rgba(150,175,200,0.09)';
  x.fillText('07', 512, 320);
  x.font = '700 30px Arial, Helvetica, sans-serif';
  x.fillStyle = 'rgba(245,165,36,0.55)';
  x.fillText('BACKSTOP // LIVE RANGE', 512, 380);
  return texFromCanvas(c, aniso);
}

export function buildRange(maxAniso = 8): RangeBuild {
  const group = new THREE.Group();
  group.name = 'range';
  const colliders: THREE.Object3D[] = [];

  /* ───────────── materials ───────────── */
  const concreteTile = texFromCanvas(concreteCanvas(512, [34, 42, 52], 1234), maxAniso);
  concreteTile.wrapS = concreteTile.wrapT = THREE.RepeatWrapping;
  concreteTile.repeat.set(10, 2.6);

  const floorTex = texFromCanvas(floorCanvas(maxAniso), maxAniso);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.4,
    metalness: 0.34,
    envMapIntensity: 0.55,
    color: 0xbfc7d1,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_HALF_W * 2, FLOOR_LEN), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, FLOOR_CENTER_Z);
  floor.receiveShadow = true;
  group.add(floor);
  colliders.push(floor);

  const wallMat = new THREE.MeshStandardMaterial({
    map: concreteTile,
    color: 0x8892a0,
    roughness: 0.82,
    metalness: 0.18,
    envMapIntensity: 0.3,
  });
  const ceilMat = new THREE.MeshStandardMaterial({ color: 0x0b1016, roughness: 0.9, metalness: 0.2 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x1a222c, roughness: 0.38, metalness: 0.82, envMapIntensity: 0.9 });
  const steelDarkMat = new THREE.MeshStandardMaterial({ color: 0x0d1218, roughness: 0.44, metalness: 0.78, envMapIntensity: 0.8 });
  const oliveMat = new THREE.MeshStandardMaterial({ color: 0x2c342e, roughness: 0.62, metalness: 0.32, envMapIntensity: 0.45 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0c2631,
    emissive: 0x0a3644,
    emissiveIntensity: 0.55,
    roughness: 0.15,
    metalness: 0.55,
    transparent: true,
    opacity: 0.86,
  });
  const warmStrip = new THREE.MeshBasicMaterial({ color: 0xffe7c6, toneMapped: false });
  const coolStrip = new THREE.MeshBasicMaterial({ color: 0xbfe5ff, toneMapped: false });
  const amberStrip = new THREE.MeshBasicMaterial({ color: 0xffa834, toneMapped: false });
  const tealStrip = new THREE.MeshBasicMaterial({ color: 0x3cd9f2, toneMapped: false });
  const redBeacon = new THREE.MeshBasicMaterial({ color: 0xff3b30, toneMapped: false });
  const hazardTex = hazardTexture(maxAniso);
  const hazardMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.55, metalness: 0.25 });

  /* ───────────── shell: walls, ceiling, back wall ───────────── */
  const len = FLOOR_LEN;
  const wallH = 8.2;
  for (const side of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.6, wallH, len), wallMat);
    w.position.set(side * (ROOM_HALF_W + 0.3), wallH / 2, FLOOR_CENTER_Z);
    w.receiveShadow = true;
    group.add(w);
    colliders.push(w);
    // lower kick plate
    const kick = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.9, len - 0.2), steelDarkMat);
    kick.position.set(side * (ROOM_HALF_W - 0.04), 0.45, FLOOR_CENTER_Z);
    kick.receiveShadow = true;
    group.add(kick);
    // top rail conduit
    const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, len - 0.5, 8), steelMat);
    conduit.rotation.x = Math.PI / 2;
    conduit.position.set(side * (ROOM_HALF_W - 0.22), 7.15, FLOOR_CENTER_Z);
    group.add(conduit);
  }
  // ceiling
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_HALF_W * 2 + 2, len + 2), ceilMat);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(0, CEIL_Y, FLOOR_CENTER_Z);
  group.add(ceil);

  // back wall / backstop
  const backMat = new THREE.MeshStandardMaterial({
    map: ribbedBackstopTexture(maxAniso),
    roughness: 0.72,
    metalness: 0.35,
    color: 0xaab4bf,
  });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_HALF_W * 2 + 1.2, 4.4), backMat);
  back.position.set(0, 3.6, FLOOR_MIN_Z + 0.05);
  back.receiveShadow = true;
  group.add(back);
  colliders.push(back);
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(ROOM_HALF_W * 2 + 1.2, 8.2, 0.5), wallMat);
  backWall.position.set(0, 4.1, FLOOR_MIN_Z - 0.22);
  backWall.receiveShadow = true;
  group.add(backWall);
  // angled ballistic baffles at back
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(ROOM_HALF_W * 1.85, 0.16, 1.7), steelMat);
    b.position.set(0, 5.6 + i * 0.5, FLOOR_MIN_Z + 0.75 + i * 0.12);
    b.rotation.x = -0.52;
    b.castShadow = true;
    group.add(b);
  }
  const backHazard = new THREE.Mesh(new THREE.BoxGeometry(ROOM_HALF_W * 2, 0.34, 0.2), hazardMat);
  backHazard.position.set(0, 0.86, FLOOR_MIN_Z + 0.18);
  group.add(backHazard);
  const backRedBar = new THREE.Mesh(new THREE.BoxGeometry(ROOM_HALF_W * 2 - 3, 0.07, 0.08), redBeacon);
  backRedBar.position.set(0, 6.35, FLOOR_MIN_Z + 0.35);
  group.add(backRedBar);

  /* ───────────── wall structure & lights ───────────── */
  for (const side of [-1, 1]) {
    for (const d of [2, 8, 14, 20, 26, 32, 37]) {
      const wz = PLAYER_Z - d;
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.38, wallH - 0.3, 0.55), steelDarkMat);
      pil.position.set(side * (ROOM_HALF_W - 0.2), (wallH - 0.3) / 2, wz);
      pil.castShadow = true;
      pil.receiveShadow = true;
      group.add(pil);
      const stripMat = side < 0 ? amberStrip : tealStrip;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.035, 2.4, 0.055), stripMat);
      strip.position.set(side * (ROOM_HALF_W - 0.41), 2.9, wz);
      group.add(strip);
    }
    // horizontal decorative beams on walls
    for (const h of [3.6, 6.35]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, len - 1), steelMat);
      rail.position.set(side * (ROOM_HALF_W - 0.17), h, FLOOR_CENTER_Z);
      group.add(rail);
    }
  }

  // ceiling trusses
  for (const d of [0.5, 6.5, 12.5, 18.5, 24.5, 30.5, 35.5]) {
    const wz = PLAYER_Z - d;
    const truss = new THREE.Mesh(new THREE.BoxGeometry(ROOM_HALF_W * 2, 0.3, 0.22), steelDarkMat);
    truss.position.set(0, CEIL_Y - 0.42, wz);
    group.add(truss);
    const truss2 = new THREE.Mesh(new THREE.BoxGeometry(ROOM_HALF_W * 2, 0.12, 0.42), steelDarkMat);
    truss2.position.set(0, CEIL_Y - 0.28, wz);
    group.add(truss2);
  }
  // ceiling conduits along z
  for (const cx of [-8.2, 8.2, -2.6, 2.6]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, len - 1.4, 8), steelMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(cx, CEIL_Y - 0.55, FLOOR_CENTER_Z);
    group.add(pipe);
  }

  // linear pendant lights
  const fixtures: { x: number; z: number; cool?: boolean; dim?: boolean }[] = [];
  for (const d of [1.2, 6.8, 12.4, 18, 23.6, 29.2, 34]) {
    fixtures.push({ x: 0, z: PLAYER_Z - d });
    if (d < 32) {
      fixtures.push({ x: -5.8, z: PLAYER_Z - d, cool: true, dim: true });
      fixtures.push({ x: 5.8, z: PLAYER_Z - d, cool: true, dim: true });
    }
  }
  const fixtureW = 3.1;
  for (const f of fixtures) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(fixtureW, 0.13, 0.42), steelDarkMat);
    housing.position.set(f.x, 6.25, f.z);
    group.add(housing);
    const lampMat = f.cool ? coolStrip : warmStrip;
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(fixtureW - 0.22, 0.035, 0.27), lampMat);
    lamp.position.set(f.x, 6.17, f.z);
    group.add(lamp);
    if (f.dim) continue;
    // suspension cables
    for (const ox of [-1.2, 1.2]) {
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.95, 5), steelDarkMat);
      cable.position.set(f.x + ox, 6.75, f.z);
      group.add(cable);
    }
  }

  // volumetric light cones (very subtle, purely visual)
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffdfb4,
    transparent: true,
    opacity: 0.021,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  for (const [bz, bh] of [
    [2.6, 5.9],
    [-3.2, 5.9],
    [-9.0, 5.9],
    [-15.0, 5.9],
    [-21.0, 5.7],
  ] as [number, number][]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(2.6, bh, 24, 1, true), beamMat);
    cone.position.set(0, 6.15 - bh / 2, bz);
    group.add(cone);
  }

  /* ───────────── signs ───────────── */
  const addSign = (
    canvas: HTMLCanvasElement,
    w: number,
    h: number,
    pos: [number, number, number],
    rotY: number,
    basic = false,
  ) => {
    const map = texFromCanvas(canvas, maxAniso);
    const mat = basic
      ? new THREE.MeshBasicMaterial({ map, toneMapped: true })
      : new THREE.MeshStandardMaterial({
          map,
          emissiveMap: map,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 0.42,
          roughness: 0.55,
          metalness: 0.15,
        });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(...pos);
    mesh.rotation.y = rotY;
    group.add(mesh);
    // thin frame
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, h + 0.12, 0.06), steelDarkMat);
    frame.position.set(pos[0], pos[1], pos[2]);
    frame.rotation.y = rotY;
    frame.translateZ(-0.045);
    group.add(frame);
    return mesh;
  };

  // left wall hero sign
  addSign(
    signCanvas(1024, 336, 'NIGHTFALL', 'AIM LAB  //  BAY 07  //  PRECISION WING', '#f5a524', {
      kicker: 'TACTICAL TRAINING FACILITY',
      hazard: false,
      bigNumber: '07',
    }),
    6.2,
    2.03,
    [-ROOM_HALF_W + 0.045, 4.65, -2.4],
    Math.PI / 2,
  );
  // right wall sign
  addSign(
    signCanvas(1024, 300, 'TRAIN. ADAPT.', 'CONTROL IS EVERYTHING  //  36 LIVE DRILLS', '#3cd9f2', {
      kicker: 'RANGE CONTROL',
      bigNumber: '36',
      hazard: true,
    }),
    5.8,
    1.7,
    [ROOM_HALF_W - 0.045, 4.7, -3.8],
    -Math.PI / 2,
  );
  // left window bank (range control booth)
  for (let i = 0; i < 3; i++) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.7, 1.55), glassMat);
    win.position.set(-ROOM_HALF_W + 0.12, 2.65, -8.2 - i * 2.1);
    group.add(win);
    const wframe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.9, 1.72), steelDarkMat);
    wframe.position.set(-ROOM_HALF_W + 0.05, 2.65, -8.2 - i * 2.1);
    group.add(wframe);
    win.position.x = -ROOM_HALF_W + 0.15;
  }
  // right wall second sign
  addSign(
    signCanvas(768, 256, 'HOLD THE LINE', 'BREATHE  ·  FOCUS  ·  FIRE', '#f5a524', {
      kicker: 'BAY INSTRUCTION',
      bigNumber: '01',
    }),
    4.0,
    1.35,
    [ROOM_HALF_W - 0.045, 4.3, -12.6],
    -Math.PI / 2,
  );
  // left wall deep sign
  addSign(
    signCanvas(768, 256, 'NO MISSES', 'EVERY SHOT IS DATA  ·  USE IT', '#3cd9f2', {
      kicker: 'RANGE 07',
      bigNumber: '36',
      hazard: true,
    }),
    3.8,
    1.27,
    [-ROOM_HALF_W + 0.045, 4.3, -16.2],
    Math.PI / 2,
  );

  // hanging distance signs along the right side of the hall
  for (const d of [10, 20, 30]) {
    const cz = PLAYER_Z - d;
    const can = signCanvas(384, 180, `${d}M`, 'RANGE MARKER', '#f5a524', { align: 'center', bg: '#0a0f15' });
    const map = texFromCanvas(can, maxAniso);
    const mat = new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, toneMapped: true });
    for (const sx of [-8.7, 8.7]) {
      const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 0.53), mat);
      plaque.position.set(sx, 5.15, cz);
      group.add(plaque);
      const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.75, 5), steelDarkMat);
      hanger.position.set(sx, 6.1, cz);
      group.add(hanger);
      const backer = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.62, 0.05), steelDarkMat);
      backer.position.set(sx, 5.15, cz - 0.035);
      group.add(backer);
    }
  }

  // back wall giant label
  const backSignCan = signCanvas(1024, 220, 'NIGHTFALL // RANGE 07', 'KEEP IT TIGHT  ·  STAY LETHAL', '#f5a524', {
    align: 'center',
    kicker: 'PRECISION WING',
    bg: '#0c1219',
    hazard: true,
  });
  addSign(backSignCan, 8.2, 1.76, [0, 7.65, FLOOR_MIN_Z + 0.36], 0, true).visible = false;
  // A visible stencil plate high on the side of back wall
  const plume = addSign(backSignCan, 6.2, 1.33, [-6.4, 6.1, FLOOR_MIN_Z + 0.34], 0, true);
  plume.renderOrder = 2;

  /* ───────────── foreground props ───────────── */
  const makeCrate = (w: number, h: number, d: number, label: string, hazard = false) => {
    const g = new THREE.Group();
    const bodyMat = hazard ? hazardMat : oliveMat;
    const body = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, 0.04), bodyMat);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    // lid
    const lid = new THREE.Mesh(new THREE.BoxGeometry(w * 0.98, 0.055, d * 0.98), steelDarkMat);
    lid.position.y = h / 2 + 0.012;
    lid.castShadow = true;
    g.add(lid);
    // corner ribs
    for (const sx of [-1, 1]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.055, h * 0.98, d * 1.015), steelDarkMat);
      rib.position.x = sx * (w / 2 - 0.035);
      rib.castShadow = true;
      g.add(rib);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(w * 0.18, 0.04, 0.08), steelMat);
      handle.position.set(sx * w * 0.22, h / 2 + 0.055, 0);
      g.add(handle);
    }
    // stencil label
    const can = signCanvas(384, 140, label, 'NIGHTFALL LOGISTICS', '#e2a233', { kicker: 'RANGE SUPPLY', bg: '#1c211d' });
    const map = texFromCanvas(can, maxAniso);
    const lbl = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.62, h * 0.36), new THREE.MeshStandardMaterial({ map, roughness: 0.7 }));
    lbl.position.set(0, 0.02, d / 2 + 0.006);
    g.add(lbl);
    return g;
  };

  const crateA = makeCrate(1.15, 0.56, 0.66, '5.56 MM', false);
  crateA.position.set(-4.5, 0.28, 2.35);
  crateA.rotation.y = 0.28;
  group.add(crateA);
  colliders.push(crateA);
  const crateB = makeCrate(0.95, 0.48, 0.6, '9 MM', true);
  crateB.position.set(-4.25, 0.8, 2.45);
  crateB.rotation.y = -0.12;
  group.add(crateB);
  const crateC = makeCrate(1.25, 0.6, 0.7, '7.62 MM', false);
  crateC.position.set(4.6, 0.3, 1.9);
  crateC.rotation.y = -0.36;
  group.add(crateC);
  colliders.push(crateC);
  const crateD = makeCrate(0.8, 0.4, 0.55, 'AMMO', true);
  crateD.position.set(4.85, 0.8, 1.95);
  crateD.rotation.y = 0.22;
  group.add(crateD);
  // gun case on the floor
  const caseBody = new THREE.Mesh(new RoundedBoxGeometry(1.5, 0.2, 0.62, 3, 0.05), steelDarkMat);
  caseBody.position.set(3.05, 0.1, 3.45);
  caseBody.rotation.y = 0.18;
  caseBody.castShadow = true;
  caseBody.receiveShadow = true;
  group.add(caseBody);
  const caseStrip = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.025, 0.045), amberStrip);
  caseStrip.position.set(3.05, 0.212, 3.45);
  caseStrip.rotation.y = 0.18;
  group.add(caseStrip);
  // barrier posts near firing line edges (low)
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.18, 0.09), steelMat);
    post.position.set(sx * 2.8, 0.59, 4.25);
    post.castShadow = true;
    group.add(post);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.82, 1.6), glassMat);
    glass.position.set(sx * 2.8, 0.76, 3.6);
    group.add(glass);
  }
  // spent brass shells visual floor decals near firing line? small cubes with brass mat
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc9a04a, metalness: 0.95, roughness: 0.3, envMapIntensity: 1.2 });
  const rndBrass = mulberry32(99);
  for (let i = 0; i < 20; i++) {
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.045, 6), brassMat);
    sh.rotation.x = Math.PI / 2;
    sh.rotation.z = rndBrass() * Math.PI;
    sh.position.set((rndBrass() - 0.5) * 3.6, 0.013, 3.0 + rndBrass() * 1.2);
    group.add(sh);
  }

  /* ───────────── beacon lights ───────────── */
  for (const sx of [-6.5, 6.5]) {
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), redBeacon);
    beacon.position.set(sx, 5.55, FLOOR_MIN_Z + 0.45);
    group.add(beacon);
  }

  /* ───────────── dust motes ───────────── */
  const dustCount = 260;
  const dustPos = new Float32Array(dustCount * 3);
  const dustSeed = new Float32Array(dustCount);
  const drnd = mulberry32(5522);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (drnd() - 0.5) * 19;
    dustPos[i * 3 + 1] = 0.5 + drnd() * 5.7;
    dustPos[i * 3 + 2] = 6 - drnd() * 30;
    dustSeed[i] = drnd() * 10;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xffe7c8,
    size: 0.028,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
    toneMapped: false,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  group.add(dust);
  const dustBase = dustPos.slice();

  /* ───────────── peek-shot cover (hidden unless needed) ───────────── */
  const cover = new THREE.Group();
  cover.name = 'peek-cover';
  cover.visible = false;
  const coverW = 2.25;
  const coverH = 3.5;
  const coverZ = PLAYER_Z - 11.6;
  const coverBody = new THREE.Mesh(new THREE.BoxGeometry(coverW, coverH, 0.34), steelMat);
  coverBody.position.set(0, coverH / 2, coverZ);
  coverBody.castShadow = true;
  coverBody.receiveShadow = true;
  cover.add(coverBody);
  const coverTrim = new THREE.Mesh(new THREE.BoxGeometry(coverW + 0.12, 0.22, 0.46), hazardMat);
  coverTrim.position.set(0, coverH - 0.15, coverZ);
  cover.add(coverTrim);
  const coverStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, coverH - 0.3, 0.38), amberStrip);
  coverStripe.position.set(coverW / 2 - 0.06, coverH / 2, coverZ);
  cover.add(coverStripe);
  const coverStripe2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, coverH - 0.3, 0.38), amberStrip);
  coverStripe2.position.set(-coverW / 2 + 0.06, coverH / 2, coverZ);
  cover.add(coverStripe2);
  // side post feet
  for (const sx of [-1, 1]) {
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, 0.8), steelDarkMat);
    foot.position.set(sx * (coverW / 2 - 0.05), 0.09, coverZ);
    cover.add(foot);
  }
  // hazard sign on cover
  const coverCan = signCanvas(512, 200, 'COVER', 'PEEK FROM THE EDGE', '#f5a524', { align: 'center', kicker: 'LIVE DRILL', bg: '#0d131a' });
  const coverLabel = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 0.59),
    new THREE.MeshBasicMaterial({ map: texFromCanvas(coverCan, maxAniso), toneMapped: true }),
  );
  coverLabel.position.set(0, 1.72, coverZ + 0.18);
  cover.add(coverLabel);

  /* ───────────── lights ───────────── */
  const hemi = new THREE.HemisphereLight(0xa9c4e0, 0x121820, 1.0);
  group.add(hemi);
  const ambient = new THREE.AmbientLight(0x39485a, 0.85);
  group.add(ambient);
  const dir = new THREE.DirectionalLight(0xa9c2df, 1.15);
  dir.position.set(-5, 10, 5);
  group.add(dir);

  const key = new THREE.SpotLight(0xffe3bd, 2300, 44, 0.86, 0.85, 1.5);
  key.position.set(-2.4, 6.15, 3.2);
  key.target.position.set(0, 1.2, -9);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 40;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.025;
  group.add(key, key.target);

  const mid = new THREE.SpotLight(0xd6e6ff, 1950, 42, 0.92, 0.9, 1.5);
  mid.position.set(2.2, 6.15, -7.6);
  mid.target.position.set(0, 1.4, -15);
  group.add(mid, mid.target);

  const far = new THREE.SpotLight(0xffe0b6, 2100, 46, 0.96, 0.95, 1.5);
  far.position.set(0, 6.15, -18);
  far.target.position.set(0, 1.6, -23);
  group.add(far, far.target);

  const orangeFill = new THREE.PointLight(0xff9b3d, 80, 15, 2);
  orangeFill.position.set(-8.6, 4.4, -2.2);
  group.add(orangeFill);
  const tealFill = new THREE.PointLight(0x3fd7f0, 68, 15, 2);
  tealFill.position.set(8.6, 4.2, -6.5);
  group.add(tealFill);
  const redFill = new THREE.PointLight(0xff3b2e, 34, 10, 2);
  redFill.position.set(0, 5.4, FLOOR_MIN_Z + 1.2);
  group.add(redFill);

  /* ───────────── animation ───────────── */
  const update = (_dt: number, t: number) => {
    // slow floating dust
    const attr = dustGeo.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < dustCount; i++) {
      const s = dustSeed[i];
      arr[i * 3] = dustBase[i * 3] + Math.sin(t * 0.11 + s) * 0.42;
      arr[i * 3 + 1] = dustBase[i * 3 + 1] + Math.sin(t * 0.16 + s * 1.7) * 0.3;
      arr[i * 3 + 2] = dustBase[i * 3 + 2] + Math.cos(t * 0.09 + s * 0.6) * 0.35;
    }
    attr.needsUpdate = true;
    // gentle beacon pulse
    redFill.intensity = 32 + Math.sin(t * 2.1) * 8;
    (redBeacon as THREE.MeshBasicMaterial).color.setRGB(1, 0.23 + Math.sin(t * 2.1) * 0.05, 0.18);
  };

  return { group, colliders, cover, update };
}
