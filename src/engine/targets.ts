import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export type TargetKind = 'orb' | 'board' | 'sentry' | 'plate' | 'boss';

export interface FadeEntry {
  mat: THREE.Material & { opacity: number };
  base: number;
}

export interface Target {
  id: number;
  kind: TargetKind;
  root: THREE.Group;
  /** Effective world-space radius used by tracking math and scoring. */
  radius: number;
  /** Base visual root scale (excluding pop-in / death animation and dynamic radius changes). */
  visualScale: number;
  hitMeshes: THREE.Mesh[];
  alive: boolean;
  dying: boolean;
  dieT: number;
  dieDur: number;
  age: number;
  solid: boolean;
  accent: number;
  data: Record<string, any>;
  halo?: THREE.Sprite;
  haloBaseOpacity?: number;
  fade?: FadeEntry[];
  popTime?: number;
}

function glowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.16, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.36, 'rgba(255,255,255,0.32)');
  g.addColorStop(0.68, 'rgba(255,255,255,0.08)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class TargetFactory {
  private seq = 0;
  private glowTex = glowTexture();
  private sphere = new THREE.SphereGeometry(1, 28, 20);
  private sphereLow = new THREE.SphereGeometry(1, 16, 12);
  private torus = new THREE.TorusGeometry(1, 0.03, 8, 44);
  private torusThin = new THREE.TorusGeometry(1, 0.014, 6, 40);
  private disc = new THREE.CircleGeometry(1, 56);
  private plane = new THREE.PlaneGeometry(1, 1);
  private torsoGeo = new RoundedBoxGeometry(0.64, 1.02, 0.13, 3, 0.085);
  private headGeo = new THREE.SphereGeometry(1, 24, 18);
  private postGeo = new THREE.CylinderGeometry(0.034, 0.046, 0.95, 10);
  private baseGeo = new THREE.CylinderGeometry(0.25, 0.3, 0.06, 18);
  private armorGeo: THREE.CylinderGeometry;
  private smallBox = new THREE.BoxGeometry(1, 1, 1);

  constructor() {
    this.armorGeo = new THREE.CylinderGeometry(1, 1, 0.22, 8);
    this.armorGeo.rotateX(Math.PI / 2);
  }

  private nextId(): number {
    this.seq += 1;
    return this.seq;
  }

  private halo(color: THREE.ColorRepresentation, opacity = 0.55): THREE.Sprite {
    const mat = new THREE.SpriteMaterial({
      map: this.glowTex,
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const s = new THREE.Sprite(mat);
    s.scale.setScalar(4.4);
    return s;
  }

  private baseTarget(kind: TargetKind, root: THREE.Group): Target {
    return {
      id: this.nextId(),
      kind,
      root,
      radius: 0.3,
      visualScale: 1,
      hitMeshes: [],
      alive: true,
      dying: false,
      dieT: 0,
      dieDur: 0.2,
      age: 0,
      solid: true,
      accent: 0xffffff,
      data: {},
    };
  }

  orb(radius: number, accent: THREE.ColorRepresentation, opts: { fade?: boolean; haloOpacity?: number } = {}): Target {
    const color = new THREE.Color(accent);
    const hex = color.getHex();
    const root = new THREE.Group();
    const coreColor = color.clone().lerp(new THREE.Color(0xffffff), 0.42);

    const coreMat = new THREE.MeshStandardMaterial({
      color: coreColor,
      emissive: color,
      emissiveIntensity: 2.1,
      roughness: 0.22,
      metalness: 0.25,
    });
    const shellMat = new THREE.MeshStandardMaterial({
      color: color.clone().multiplyScalar(0.42),
      emissive: color,
      emissiveIntensity: 0.7,
      roughness: 0.1,
      metalness: 0.35,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const wireMat = new THREE.MeshBasicMaterial({
      color,
      wireframe: true,
      transparent: true,
      opacity: 0.13,
      depthWrite: false,
      toneMapped: false,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const ringMat2 = ringMat.clone();
    ringMat2.opacity = 0.42;

    const core = new THREE.Mesh(this.sphere, coreMat);
    core.scale.setScalar(0.57);
    const shell = new THREE.Mesh(this.sphere, shellMat);
    shell.scale.setScalar(0.97);
    const wire = new THREE.Mesh(this.sphereLow, wireMat);
    wire.scale.setScalar(1.01);
    const ring = new THREE.Mesh(this.torus, ringMat);
    ring.scale.setScalar(1.26);
    ring.rotation.set(1.12, 0.35, 0.15);
    const ring2 = new THREE.Mesh(this.torusThin, ringMat2);
    ring2.scale.setScalar(1.44);
    ring2.rotation.set(-0.7, 0.85, 0.4);

    const halo = this.halo(color, opts.haloOpacity ?? 0.52);
    halo.scale.setScalar(4.5);

    root.add(halo, core, shell, wire, ring, ring2);
    root.scale.setScalar(radius);

    const t = this.baseTarget('orb', root);
    t.radius = radius;
    t.visualScale = radius;
    t.accent = hex;
    t.halo = halo;
    t.haloBaseOpacity = halo.material.opacity;
    t.hitMeshes = [shell];
    shell.userData.zone = 'target';
    shell.userData.targetRef = t;
    t.data.mats = { coreMat, shellMat, wireMat, ringMat, ringMat2 };
    t.data.rings = [ring, ring2];
    t.data.core = core;

    if (opts.fade) {
      for (const m of [coreMat, shellMat, wireMat, ringMat, ringMat2]) m.transparent = true;
      t.fade = [
        { mat: coreMat, base: 1 },
        { mat: shellMat, base: 0.36 },
        { mat: wireMat, base: 0.13 },
        { mat: ringMat, base: 0.8 },
        { mat: ringMat2, base: 0.42 },
      ];
    }
    return t;
  }

  board(
    accent: THREE.ColorRepresentation,
    opts: { headOnly?: boolean; scale?: number; decoyColor?: boolean } = {},
  ): Target {
    const color = new THREE.Color(accent);
    const root = new THREE.Group();
    const bodyColor = new THREE.Color(0x222b36);
    const torsoMat = new THREE.MeshStandardMaterial({
      color: bodyColor,
      emissive: color,
      emissiveIntensity: 0.1,
      metalness: 0.55,
      roughness: 0.38,
      envMapIntensity: 0.9,
    });
    const headMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x2c3642),
      emissive: color,
      emissiveIntensity: 0.5,
      metalness: 0.5,
      roughness: 0.3,
      envMapIntensity: 1,
    });
    const trimMat = new THREE.MeshBasicMaterial({ color, toneMapped: false });
    const headRingMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const steel = new THREE.MeshStandardMaterial({ color: 0x202832, metalness: 0.85, roughness: 0.42 });

    const torso = new THREE.Mesh(this.torsoGeo, torsoMat);
    torso.position.y = 0;
    const head = new THREE.Mesh(this.headGeo, headMat);
    head.scale.setScalar(0.17);
    head.position.set(0, 0.77, 0);

    // neck
    const neck = new THREE.Mesh(this.smallBox, steel);
    neck.scale.set(0.12, 0.1, 0.1);
    neck.position.set(0, 0.57, 0);

    // shoulder / side accents
    for (const sx of [-1, 1]) {
      const side = new THREE.Mesh(this.smallBox, trimMat);
      side.scale.set(0.025, 0.68, 0.02);
      side.position.set(sx * 0.33, -0.04, 0.068);
      root.add(side);
    }
    // chest core
    const chestGlow = new THREE.Mesh(this.disc, trimMat);
    chestGlow.scale.setScalar(0.105);
    chestGlow.position.set(0, 0.08, 0.072);
    const chestRingMat = headRingMat.clone();
    const chestRing = new THREE.Mesh(this.torusThin, chestRingMat);
    chestRing.scale.setScalar(0.18);
    chestRing.position.set(0, 0.08, 0.074);
    const chestHalo = this.halo(color, 0.5);
    chestHalo.scale.setScalar(0.9);
    chestHalo.position.set(0, 0.08, 0.09);

    // head ring
    const headRing = new THREE.Mesh(this.torusThin, headRingMat);
    headRing.scale.setScalar(0.205);
    headRing.position.set(0, 0.77, 0.03);

    // post + base
    const post = new THREE.Mesh(this.postGeo, steel);
    post.position.set(0, -0.97, -0.02);
    const base = new THREE.Mesh(this.baseGeo, steel);
    base.position.set(0, -1.45, -0.02);

    root.add(torso, head, neck, chestGlow, chestRing, chestHalo, headRing, post, base);

    const scale = opts.scale ?? 0.95;
    root.scale.setScalar(scale);

    const t = this.baseTarget('board', root);
    t.radius = 0.42 * scale;
    t.visualScale = scale;
    t.accent = color.getHex();
    t.halo = chestHalo;
    t.haloBaseOpacity = 0.5;
    t.hitMeshes = [torso, head];
    torso.userData.zone = opts.headOnly ? 'body' : 'target';
    head.userData.zone = opts.headOnly ? 'head' : 'target';
    torso.userData.targetRef = t;
    head.userData.targetRef = t;
    t.data.mats = { torsoMat, headMat, trimMat, chestRingMat, headRingMat, steel };
    t.data.head = head;
    t.data.torso = torso;
    t.data.post = post;
    t.data.base = base;
    return t;
  }

  sentry(accent: THREE.ColorRepresentation, R = 0.56): Target {
    const color = new THREE.Color(accent);
    const root = new THREE.Group();
    const armorMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x28323e),
      emissive: color,
      emissiveIntensity: 0.12,
      metalness: 0.82,
      roughness: 0.3,
      envMapIntensity: 1.0,
    });
    const trimMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const weakMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xfff3dc),
      emissive: color,
      emissiveIntensity: 2.6,
      roughness: 0.16,
      metalness: 0.1,
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x11161d, metalness: 0.8, roughness: 0.4 });

    const armor = new THREE.Mesh(this.armorGeo, armorMat);
    armor.scale.set(R, R, 1);
    const outerRing = new THREE.Mesh(this.torus, trimMat);
    outerRing.scale.setScalar(R * 1.04);
    outerRing.position.z = 0.02;
    const innerRing = new THREE.Mesh(this.torusThin, trimMat.clone());
    innerRing.scale.setScalar(R * 0.68);
    innerRing.position.z = 0.13;
    // armor spokes
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const spoke = new THREE.Mesh(this.smallBox, darkMat);
      spoke.scale.set(R * 0.36, R * 0.06, 0.07);
      spoke.position.set(Math.cos(a) * R * 0.52, Math.sin(a) * R * 0.52, 0.12);
      spoke.rotation.z = a;
      root.add(spoke);
    }
    const weakR = R * 0.17;
    const weak = new THREE.Mesh(this.sphere, weakMat);
    weak.scale.setScalar(weakR);
    weak.position.set(0, 0, 0.15);
    const weakHalo = this.halo(color, 0.75);
    weakHalo.scale.setScalar(weakR * 7.5);
    weakHalo.position.set(0, 0, 0.19);
    const back = new THREE.Mesh(this.armorGeo, darkMat);
    back.scale.set(R * 1.06, R * 1.06, 0.6);
    back.position.z = -0.09;

    root.add(back, armor, outerRing, innerRing, weak, weakHalo);
    const t = this.baseTarget('sentry', root);
    t.radius = R;
    t.visualScale = 1;
    t.accent = color.getHex();
    t.halo = weakHalo;
    t.haloBaseOpacity = 0.75;
    t.hitMeshes = [weak, armor];
    weak.userData.zone = 'weak';
    armor.userData.zone = 'armor';
    weak.userData.targetRef = t;
    armor.userData.targetRef = t;
    t.data = { mats: { armorMat, trimMat, weakMat, darkMat }, outerRing, innerRing, weak, weakHalo, weakR, spin: 0 };
    return t;
  }

  plate(radius: number, accent: THREE.ColorRepresentation): Target {
    const color = new THREE.Color(accent);
    const root = new THREE.Group();
    const discMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x10161e),
      emissive: color,
      emissiveIntensity: 0.22,
      metalness: 0.55,
      roughness: 0.4,
      envMapIntensity: 0.8,
      side: THREE.DoubleSide,
    });
    const disc = new THREE.Mesh(this.disc, discMat);
    disc.scale.setScalar(radius);
    const ring1Mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    const ring2Mat = ring1Mat.clone();
    ring2Mat.opacity = 0.55;
    const ring3Mat = ring1Mat.clone();
    ring3Mat.opacity = 0.38;
    const ring1 = new THREE.Mesh(this.torusThin, ring1Mat);
    ring1.scale.setScalar(radius * 0.3);
    const ring2 = new THREE.Mesh(this.torusThin, ring2Mat);
    ring2.scale.setScalar(radius * 0.6);
    const ring3 = new THREE.Mesh(this.torus, ring3Mat);
    ring3.scale.setScalar(radius);
    // center dot
    const dotMat = new THREE.MeshBasicMaterial({ color, toneMapped: false, side: THREE.DoubleSide });
    const dot = new THREE.Mesh(this.disc, dotMat);
    dot.scale.setScalar(radius * 0.07);
    dot.position.z = 0.012;
    // tick marks
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const tick = new THREE.Mesh(this.smallBox, dotMat);
      tick.scale.set(radius * 0.025, radius * 0.14, 0.012);
      tick.position.set(Math.cos(a) * radius * 1.1, Math.sin(a) * radius * 1.1, 0.01);
      tick.rotation.z = a + Math.PI / 2;
      root.add(tick);
    }
    const halo = this.halo(color, 0.22);
    halo.scale.setScalar(radius * 3.6);
    halo.position.z = -0.02;
    root.add(halo, disc, ring1, ring2, ring3, dot);
    disc.renderOrder = 1;

    const t = this.baseTarget('plate', root);
    t.radius = radius;
    t.visualScale = 1;
    t.accent = color.getHex();
    t.halo = halo;
    t.haloBaseOpacity = 0.22;
    t.hitMeshes = [disc];
    disc.userData.zone = 'plate';
    disc.userData.targetRef = t;
    t.data = {
      visual: { discMat, ring1Mat, ring2Mat, ring3Mat, dotMat, halo, color: color.clone(), active: true },
      rings: [ring1, ring2, ring3],
      lastHitAge: 99,
    };
    return t;
  }

  boss(accent: THREE.ColorRepresentation): Target {
    const color = new THREE.Color(accent);
    const root = new THREE.Group();
    const coreMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x1c2530),
      emissive: color,
      emissiveIntensity: 0.35,
      metalness: 0.82,
      roughness: 0.26,
      envMapIntensity: 1.1,
    });
    const bandMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x2e3946),
      emissive: color,
      emissiveIntensity: 0.14,
      metalness: 0.9,
      roughness: 0.28,
      envMapIntensity: 1.1,
    });
    const weakMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xfff1d6),
      emissive: color,
      emissiveIntensity: 2.8,
      roughness: 0.15,
      metalness: 0.1,
    });
    const trimMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });

    const core = new THREE.Mesh(this.sphere, coreMat);
    core.scale.setScalar(0.64);
    const band1 = new THREE.Mesh(this.torus, bandMat);
    band1.scale.setScalar(0.84);
    band1.rotation.set(1.1, 0.3, 0.1);
    const band2 = new THREE.Mesh(this.torusThin, bandMat);
    band2.scale.setScalar(0.95);
    band2.rotation.set(-0.7, 0.9, 0.35);
    const trim = new THREE.Mesh(this.torus, trimMat);
    trim.scale.setScalar(1.03);
    trim.rotation.set(0.25, 0.1, 0.2);
    const coreHalo = this.halo(color, 0.35);
    coreHalo.scale.setScalar(3.4);

    root.add(coreHalo, core, band1, band2, trim);
    core.userData.zone = 'armor';
    const t = this.baseTarget('boss', root);
    t.radius = 0.64;
    t.visualScale = 1;
    t.accent = color.getHex();
    t.halo = coreHalo;
    t.haloBaseOpacity = 0.35;
    t.hitMeshes = [core];
    core.userData.targetRef = t;

    const weakNodes: { mesh: THREE.Mesh; halo: THREE.Sprite; angle: number; flash: number }[] = [];
    const weakR = 0.17;
    for (let i = 0; i < 3; i++) {
      const wm = new THREE.Mesh(this.sphere, weakMat);
      wm.scale.setScalar(weakR);
      wm.userData.zone = 'weak';
      wm.userData.targetRef = t;
      const h = this.halo(0xffd27a, 0.85);
      h.scale.setScalar(weakR * 8);
      root.add(wm, h);
      t.hitMeshes.push(wm);
      weakNodes.push({ mesh: wm, halo: h, angle: (i / 3) * Math.PI * 2, flash: 0 });
    }
    t.data = {
      mats: { coreMat, bandMat, weakMat, trimMat },
      weakNodes,
      weakR,
      core,
      band1,
      band2,
      trim,
    };
    return t;
  }
}

export const TARGET_COLORS = {
  gold: 0xfbbf24,
  amber: 0xf5a524,
  cyan: 0x38bdf8,
  teal: 0x2dd4bf,
  mint: 0x34d399,
  rose: 0xfb7185,
  violet: 0xa78bfa,
  orange: 0xfb923c,
  red: 0xf87171,
  white: 0xe2e8f0,
  gray: 0x64748b,
};

export function hexToRgbNumber(hex: string): number {
  return parseInt(hex.replace('#', ''), 16) || 0x38bdf8;
}
