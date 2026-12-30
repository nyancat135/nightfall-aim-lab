import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { WeaponDef } from '../types';
import { WEAPONS } from '../data/weapons';

const TOP_Y = 0.055;

interface NormInfo {
  len: number;
  minZ: number;
  maxZ: number;
  topY: number;
  minY: number;
  maxY: number;
  halfW: number;
}

interface BakedPart {
  geo: THREE.BufferGeometry;
  mat: THREE.MeshStandardMaterial;
}

interface NormModel {
  info: NormInfo;
  parts: BakedPart[];
  singleMat?: THREE.MeshStandardMaterial;
  original: THREE.Group;
}

export interface RigUpdateParams {
  adsT: number;
  swayX: number;
  swayY: number;
  bobX: number;
  bobY: number;
  jumpTilt: number;
  lowReady: number;
  reloading: boolean;
  reloadProgress: number;
  time: number;
  moving: number;
}

function bakeParts(template: THREE.Group): BakedPart[] {
  template.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(template.matrixWorld).invert();
  const out: BakedPart[] = [];
  template.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh) return;
    const mesh = o as THREE.Mesh;
    const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    const rel = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld);
    g.applyMatrix4(rel);
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') g.deleteAttribute(key);
    }
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    out.push({ geo: g, mat: mat as THREE.MeshStandardMaterial });
  });
  return out;
}

function splitGeometryByHeight(geo: THREE.BufferGeometry, threshold: number): { body: THREE.BufferGeometry; slide: THREE.BufferGeometry } {
  const pos = geo.getAttribute('position');
  const nor = geo.getAttribute('normal');
  const uv = geo.getAttribute('uv');
  const bp: number[] = [];
  const bn: number[] = [];
  const bu: number[] = [];
  const sp: number[] = [];
  const sn: number[] = [];
  const su: number[] = [];
  for (let i = 0; i + 2 < pos.count; i += 3) {
    const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const isSlide = cy > threshold;
    const P = isSlide ? sp : bp;
    const N = isSlide ? sn : bn;
    const U = isSlide ? su : bu;
    for (let k = 0; k < 3; k++) {
      const j = i + k;
      P.push(pos.getX(j), pos.getY(j), pos.getZ(j));
      if (nor) N.push(nor.getX(j), nor.getY(j), nor.getZ(j));
      if (uv) U.push(uv.getX(j), uv.getY(j));
    }
  }
  const make = (p: number[], n: number[], u: number[]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    if (n.length) g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    else g.computeVertexNormals();
    if (u.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
    g.computeBoundingSphere();
    return g;
  };
  return { body: make(bp, bn, bu), slide: make(sp, sn, su) };
}

function flashTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  x.translate(64, 64);
  const g = x.createRadialGradient(0, 0, 0, 0, 0, 60);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, 'rgba(255,236,172,0.95)');
  g.addColorStop(0.45, 'rgba(255,170,64,0.55)');
  g.addColorStop(1, 'rgba(255,120,20,0)');
  x.fillStyle = g;
  for (let i = 0; i < 7; i++) {
    x.save();
    x.rotate((i / 7) * Math.PI * 2 + (i % 2) * 0.22);
    x.beginPath();
    x.moveTo(0, -5);
    x.lineTo(54 + (i % 3) * 5, 0);
    x.lineTo(0, 5);
    x.closePath();
    x.fillStyle = i % 2 === 0 ? 'rgba(255,246,214,0.95)' : 'rgba(255,190,96,0.8)';
    x.fill();
    x.restore();
  }
  x.beginPath();
  x.arc(0, 0, 17, 0, Math.PI * 2);
  x.fillStyle = 'rgba(255,252,236,1)';
  x.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class WeaponRig {
  readonly root = new THREE.Group();
  private weaponGroup = new THREE.Group();
  private gunModel = new THREE.Group();
  private handsRoot = new THREE.Group();
  private leftAssembly = new THREE.Group();
  private rightAssembly = new THREE.Group();
  private boltPiece: THREE.Object3D | null = null;
  private pumpPiece: THREE.Object3D | null = null;
  private slideMesh: THREE.Mesh | null = null;
  private muzzle = new THREE.Object3D();
  private flash: THREE.Sprite;
  private models = new Map<string, NormModel>();
  private def: WeaponDef | null = null;
  private info: NormInfo | null = null;
  private leftBase = new THREE.Vector3();
  private rightBase = new THREE.Vector3();
  private boltBase = new THREE.Vector3();
  private pumpBase = new THREE.Vector3();
  private boltCycle = 0.1;

  // animation state
  private kick = 0;
  private kickRoll = 0;
  private flashTimer = 0;
  private boltTime = 9;
  private previewMode = false;

  private gloveMat = new THREE.MeshStandardMaterial({ color: 0x1b2026, roughness: 0.84, metalness: 0.06, envMapIntensity: 0.5 });
  private glovePad = new THREE.MeshStandardMaterial({ color: 0x2b333d, roughness: 0.58, metalness: 0.16, envMapIntensity: 0.6 });
  private gloveAccent = new THREE.MeshStandardMaterial({ color: 0x3c4753, roughness: 0.62, metalness: 0.12, envMapIntensity: 0.5 });
  private sleeveMat = new THREE.MeshStandardMaterial({ color: 0x2b332e, roughness: 0.94, metalness: 0.03, envMapIntensity: 0.35 });
  private sleeveBand = new THREE.MeshStandardMaterial({ color: 0x1c231f, roughness: 0.9, metalness: 0.05 });
  private cuffMat = new THREE.MeshStandardMaterial({ color: 0x11161b, roughness: 0.8, metalness: 0.1 });
  private boltMat = new THREE.MeshStandardMaterial({ color: 0x7a8591, roughness: 0.3, metalness: 0.92, envMapIntensity: 1.4 });
  private pumpMat = new THREE.MeshStandardMaterial({ color: 0x171b20, roughness: 0.62, metalness: 0.32, envMapIntensity: 0.8 });

  constructor(camera: THREE.Camera) {
    camera.add(this.root);
    this.root.visible = false;
    this.root.add(this.weaponGroup);
    this.weaponGroup.add(this.gunModel, this.handsRoot);
    this.handsRoot.add(this.leftAssembly, this.rightAssembly);
    const flashMat = new THREE.SpriteMaterial({
      map: flashTexture(),
      color: 0xffd9a0,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
      toneMapped: false,
    });
    this.flash = new THREE.Sprite(flashMat);
    this.flash.visible = false;
    this.weaponGroup.add(this.flash);
  }

  loadFromGltf(scene: THREE.Object3D): void {
    scene.updateMatrixWorld(true);
    for (const def of WEAPONS) {
      const src = scene.getObjectByName(def.nodeName);
      if (!src) {
        console.warn(`[Nightfall] weapon node not found: ${def.nodeName}`);
        continue;
      }
      const clone = src.clone(true);
      const wp = new THREE.Vector3();
      const wq = new THREE.Quaternion();
      const ws = new THREE.Vector3();
      src.matrixWorld.decompose(wp, wq, ws);
      clone.position.copy(wp);
      clone.quaternion.copy(wq);
      clone.scale.copy(ws);
      clone.traverse((o) => {
        if (!(o as THREE.Mesh).isMesh) return;
        const mesh = o as THREE.Mesh;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const cloned = mats.map((m) => {
          const mm = (m as THREE.MeshStandardMaterial).clone();
          if (mm.map) {
            mm.map.colorSpace = THREE.SRGBColorSpace;
            mm.map.anisotropy = 8;
            mm.map.needsUpdate = true;
          }
          mm.metalness = Math.min(0.55, Math.max(0.26, mm.metalness || 0.32));
          mm.roughness = Math.max(0.34, Math.min(0.6, mm.roughness ?? 0.5));
          mm.envMapIntensity = 1.45;
          mm.side = THREE.FrontSide;
          mm.needsUpdate = true;
          return mm;
        });
        mesh.material = Array.isArray(mesh.material) ? cloned : cloned[0];
      });
      const holder = new THREE.Group();
      holder.add(clone);
      const inner = new THREE.Group();
      inner.rotation.y = -Math.PI / 2;
      inner.add(holder);
      const template = new THREE.Group();
      template.add(inner);
      template.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(template);
      const c = box.getCenter(new THREE.Vector3());
      inner.position.set(-c.x, TOP_Y - box.max.y, -c.z);
      template.updateMatrixWorld(true);
      const box2 = new THREE.Box3().setFromObject(template);
      const info: NormInfo = {
        len: box2.max.z - box2.min.z,
        minZ: box2.min.z,
        maxZ: box2.max.z,
        topY: box2.max.y,
        minY: box2.min.y,
        maxY: box2.max.y,
        halfW: (box2.max.x - box2.min.x) / 2,
      };
      const parts = bakeParts(template);
      const single = parts.length === 1 ? parts[0].mat.clone() : undefined;
      this.models.set(def.id, { info, parts, singleMat: single, original: template });
    }
  }

  hasModel(id: string): boolean {
    return this.models.has(id);
  }

  getInfo(def: WeaponDef): NormInfo | null {
    return this.models.get(def.id)?.info ?? null;
  }

  getMuzzleWorld(out: THREE.Vector3): THREE.Vector3 {
    this.root.updateWorldMatrix(true, true);
    return this.muzzle.getWorldPosition(out);
  }

  setWeapon(def: WeaponDef): void {
    const model = this.models.get(def.id);
    this.def = def;
    this.info = model?.info ?? null;
    this.kick = 0;
    this.flashTimer = 0;
    this.boltTime = 9;
    this.slideMesh = null;
    this.boltPiece = null;
    this.pumpPiece = null;
    this.gunModel.clear();
    this.handsRoot.clear();
    this.handsRoot.add(this.leftAssembly, this.rightAssembly);
    this.leftAssembly.clear();
    this.rightAssembly.clear();
    if (!model || !this.info) return;
    const info = this.info;
    const matProto = model.singleMat || (model.parts[0]?.mat ? (model.parts[0].mat as THREE.MeshStandardMaterial).clone() : new THREE.MeshStandardMaterial({ color: 0x333b45 }));
    if (model.singleMat) {
      // add a subtle metallic sheen, keep the Nightfall texture intact
      matProto.envMapIntensity = 1.45;
    }

    if (def.slide?.mode === 'splitTop' && model.parts.length === 1) {
      const geo = model.parts[0].geo;
      const threshold = info.topY - (def.id === 'deagle' ? 0.036 : def.id === 'minizi' ? 0.034 : 0.027);
      const split = splitGeometryByHeight(geo, threshold);
      const body = new THREE.Mesh(split.body, matProto);
      const slideMat = matProto.clone();
      slideMat.color.multiplyScalar(1.06);
      slideMat.metalness = Math.max(0.5, slideMat.metalness);
      slideMat.roughness = Math.min(0.36, slideMat.roughness);
      const slide = new THREE.Mesh(split.slide, slideMat);
      body.frustumCulled = false;
      slide.frustumCulled = false;
      this.gunModel.add(body, slide);
      this.slideMesh = slide;
    } else {
      model.parts.forEach((p, i) => {
        const m = new THREE.Mesh(p.geo, i === 0 ? matProto : (p.mat as THREE.MeshStandardMaterial).clone());
        m.frustumCulled = false;
        this.gunModel.add(m);
      });
    }

    this.muzzle.position.set(0, -0.004, info.minZ - 0.015);
    this.gunModel.add(this.muzzle);

    // ── bolt / charging handle / pump overlay ──
    if (def.slide?.mode === 'bolt') {
      const g = new THREE.Group();
      const isSniper = def.id === 'awp';
      const side = -1; // camera-facing side of the model
      const x = side * (info.halfW + 0.002);
      const y = info.topY - (isSniper ? 0.04 : 0.03);
      const z = info.len * (isSniper ? 0.14 : 0.07);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(isSniper ? 0.014 : 0.012, isSniper ? 0.014 : 0.012, isSniper ? 0.075 : 0.052, 10), this.boltMat);
      bar.rotation.z = Math.PI / 2;
      bar.position.x = side * (isSniper ? 0.036 : 0.026);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(isSniper ? 0.026 : 0.02, 12, 10), this.boltMat);
      knob.position.x = side * (isSniper ? 0.08 : 0.055);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.036, 0.065), this.boltMat);
      base.position.x = -side * 0.004;
      g.add(base, bar, knob);
      g.position.set(x, y, z);
      this.boltBase.set(x, y, z);
      this.boltPiece = g;
      this.gunModel.add(g);
      this.boltCycle = isSniper ? Math.min(0.78, (60 / def.rpm) * 0.62) : def.id === 'm249' ? 0.11 : 0.09;
    } else if (def.slide?.mode === 'pump') {
      const g = new THREE.Group();
      const lx = def.hands.left ? def.hands.left[0] : 0;
      const ly = def.hands.left ? def.hands.left[1] : -0.06;
      const lz = def.hands.left ? def.hands.left[2] : -0.3;
      const pump = new THREE.Mesh(new RoundedBoxGeometry(0.095, 0.085, 0.26, 3, 0.035), this.pumpMat);
      for (let i = 0; i < 4; i++) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 0.012), this.pumpMat);
        rib.position.z = -0.09 + i * 0.06;
        g.add(rib);
      }
      // keep the overlay aligned around the fore-end
      g.add(pump);
      g.position.set(lx, ly - 0.005, lz + 0.015);
      this.pumpBase.copy(g.position);
      this.pumpPiece = g;
      this.gunModel.add(g);
      this.boltCycle = Math.min(0.5, (60 / def.rpm) * 0.72);
    }

    // ── hands & forearms ──
    const rightRot = new THREE.Euler(def.hands.longGun ? -0.34 : -0.18, 0.16, 0.18);
    const leftRot = new THREE.Euler(0.38, -0.35, -0.28);
    const rightHand = this.buildHand(true);
    rightHand.rotation.copy(rightRot);
    const rightWrist = new THREE.Vector3(0, -0.022, 0.072).applyEuler(rightRot);
    const rElbow = def.hands.longGun ? new THREE.Vector3(0.26, -0.3, 0.34) : new THREE.Vector3(0.22, -0.3, 0.26);
    this.addForearm(this.rightAssembly, rightWrist, rElbow);
    this.rightAssembly.add(rightHand);
    this.rightBase.set(def.hands.right[0], def.hands.right[1], def.hands.right[2]);
    this.rightAssembly.position.copy(this.rightBase);

    if (def.hands.left) {
      const leftHand = this.buildHand(false);
      leftHand.rotation.copy(leftRot);
      const leftWrist = new THREE.Vector3(0, -0.02, 0.07).applyEuler(leftRot);
      const lElbow = def.id === 'awp' ? new THREE.Vector3(-0.34, -0.31, 0.5) : new THREE.Vector3(-0.34, -0.32, 0.36);
      this.addForearm(this.leftAssembly, leftWrist, lElbow);
      this.leftAssembly.add(leftHand);
      this.leftBase.set(def.hands.left[0], def.hands.left[1], def.hands.left[2]);
      this.leftAssembly.position.copy(this.leftBase);
    }

    this.flash.position.set(0, -0.002, info.minZ - 0.09);
    this.weaponGroup.scale.setScalar(def.view.scale);
  }

  private buildHand(isRight: boolean): THREE.Group {
    const g = new THREE.Group();
    const palm = new THREE.Mesh(new RoundedBoxGeometry(0.075, 0.088, 0.096, 3, 0.024), this.gloveMat);
    g.add(palm);
    const pad = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.026, 0.07, 3, 0.012), this.glovePad);
    pad.position.set(0, 0.05, 0.004);
    g.add(pad);
    const knuckle = new THREE.Mesh(new RoundedBoxGeometry(0.068, 0.022, 0.03, 3, 0.01), this.gloveAccent);
    knuckle.position.set(0, 0.037, -0.042);
    g.add(knuckle);
    // four curled fingers
    for (let i = 0; i < 4; i++) {
      const fx = -0.027 + i * 0.018;
      const prox = new THREE.Mesh(new RoundedBoxGeometry(0.0165, 0.058, 0.034, 3, 0.008), this.gloveMat);
      prox.position.set(fx, -0.022, -0.06);
      prox.rotation.x = -0.5;
      g.add(prox);
      const dist = new THREE.Mesh(new RoundedBoxGeometry(0.0155, 0.052, 0.03, 3, 0.007), this.gloveMat);
      dist.position.set(fx, -0.058, -0.067);
      dist.rotation.x = 0.72;
      g.add(dist);
      const tip = new THREE.Mesh(new RoundedBoxGeometry(0.0145, 0.04, 0.028, 3, 0.007), this.glovePad);
      tip.position.set(fx, -0.074, -0.034);
      tip.rotation.x = 1.2;
      g.add(tip);
    }
    // thumb
    const sx = isRight ? -1 : 1;
    const thumb = new THREE.Mesh(new RoundedBoxGeometry(0.026, 0.068, 0.032, 3, 0.01), this.gloveMat);
    thumb.position.set(sx * 0.052, -0.006, -0.024);
    thumb.rotation.set(0.45, 0, sx * 0.72);
    g.add(thumb);
    // cuff
    const cuff = new THREE.Mesh(new RoundedBoxGeometry(0.096, 0.102, 0.062, 3, 0.02), this.cuffMat);
    cuff.position.set(0, -0.01, 0.082);
    g.add(cuff);
    const strap = new THREE.Mesh(new RoundedBoxGeometry(0.102, 0.024, 0.058, 3, 0.008), this.gloveAccent);
    strap.position.set(0, 0.018, 0.084);
    g.add(strap);
    return g;
  }

  private addForearm(assembly: THREE.Group, wrist: THREE.Vector3, elbow: THREE.Vector3): void {
    const dir = new THREE.Vector3().subVectors(elbow, wrist);
    const dist = dir.length();
    if (dist < 0.02) return;
    dir.normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const radius = 0.047;
    const len = Math.max(0.04, dist - radius * 1.4);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(radius, len, 5, 12), this.sleeveMat);
    arm.position.copy(wrist).addScaledVector(dir, dist * 0.5);
    arm.quaternion.copy(q);
    assembly.add(arm);
    // cuff ring at the wrist
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.009, radius + 0.012, 0.075, 14), this.cuffMat);
    cuff.position.copy(wrist).addScaledVector(dir, 0.05);
    cuff.quaternion.copy(q);
    assembly.add(cuff);
    // sleeve band
    const band = new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.007, radius + 0.007, 0.055, 14), this.sleeveBand);
    band.position.copy(wrist).addScaledVector(dir, 0.17);
    band.quaternion.copy(q);
    assembly.add(band);
    // elbow cap
    const cap = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.02, 12, 8), this.sleeveMat);
    cap.position.copy(elbow);
    assembly.add(cap);
  }

  setPreview(on: boolean): void {
    this.previewMode = on;
    this.root.visible = on || this.root.visible;
    this.handsRoot.visible = !on;
  }

  show(on: boolean): void {
    this.root.visible = on;
  }

  resetVisible(def: WeaponDef): void {
    this.setWeapon(def);
    this.root.visible = true;
  }

  onFire(def: WeaponDef): void {
    this.kick = 1;
    this.kickRoll = (Math.random() - 0.5) * 0.8;
    this.flashTimer = 0.055;
    this.flash.material.rotation = Math.random() * Math.PI * 2;
    this.flash.scale.setScalar((0.16 + Math.random() * 0.075) * def.muzzleScale);
    this.boltTime = 0;
  }

  onReloadStart(): void {
    this.boltTime = 0;
  }

  private static ease(t: number): number {
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }

  update(dt: number, p: RigUpdateParams): void {
    const def = this.def;
    const info = this.info;
    if (!def || !info) return;
    if (this.previewMode) {
      this.root.visible = true;
      this.handsRoot.visible = false;
      const t = p.time;
      this.weaponGroup.position.set(0.0, -0.01 + Math.sin(t * 1.1) * 0.008, -1.74);
      this.weaponGroup.rotation.set(0.07, Math.PI / 2 + 0.16 + Math.sin(t * 0.32) * 0.1, -0.035);
      this.weaponGroup.scale.setScalar(Math.min(0.86, Math.max(0.68, def.view.scale * 0.9)));
      this.flash.visible = false;
      return;
    }
    this.handsRoot.visible = true;
    this.kick *= Math.exp(-dt * 16);
    if (this.flashTimer > 0) this.flashTimer -= dt;
    this.flash.visible = this.flashTimer > 0;
    this.boltTime += dt;

    const ads = p.adsT;
    const adsEase = ads * ads * (3 - 2 * ads);
    const scale = def.view.scale;
    const baseRot = def.view.rot || [0, -0.035, 0];
    const adsY = def.view.adsY ?? -(info.topY * scale) + 0.01;
    const px = THREE.MathUtils.lerp(def.view.pos[0], 0, adsEase);
    const py = THREE.MathUtils.lerp(def.view.pos[1], adsY, adsEase);
    const pz = THREE.MathUtils.lerp(def.view.pos[2], def.view.adsZ, adsEase);

    const swayMul = 1 - ads * 0.72;
    const bobMul = 1 - ads * 0.78;

    // reload dip
    let rel = 0;
    if (p.reloading) {
      const rp = THREE.MathUtils.clamp(p.reloadProgress, 0, 1);
      rel = Math.sin(Math.PI * Math.min(1, rp * 1.04));
      rel = Math.pow(rel, 0.75);
    }
    const low = p.lowReady;
    const k = this.kick * def.recoil.kick;

    this.weaponGroup.scale.setScalar(scale);
    this.weaponGroup.position.set(
      px + p.swayX * swayMul + p.bobX * bobMul - low * 0.07,
      py + p.swayY * swayMul + p.bobY * bobMul + k * 0.012 - low * 0.14 - rel * 0.18,
      pz + k * 0.06 * (1 - ads * 0.25) + rel * 0.02,
    );
    this.weaponGroup.rotation.set(
      THREE.MathUtils.degToRad(baseRot[0]) * (1 - adsEase) - p.bobY * 1.2 * bobMul + k * 0.085 * (1 - ads * 0.35) - p.swayY * 1.0 * swayMul - low * 0.15 - rel * 0.48 - p.jumpTilt * 0.06,
      THREE.MathUtils.degToRad(baseRot[1]) * (1 - adsEase) + p.swayX * 1.35 * swayMul + k * 0.012 * this.kickRoll - ads * 0.015 + rel * 0.16,
      THREE.MathUtils.degToRad(baseRot[2]) * (1 - adsEase) + p.swayX * 1.7 * swayMul + k * 0.055 * this.kickRoll + rel * 0.28 + low * 0.06,
    );

    // flash follows muzzle
    this.flash.position.set(0, -0.002, info.minZ - 0.085);

    // ── bolt / slide / pump animation ──
    let pumpCurve = 0;
    if (this.boltPiece || this.slideMesh) {
      const cycle = this.boltCycle;
      const raw = THREE.MathUtils.clamp(this.boltTime / cycle, 0, 1);
      let curve: number;
      if (raw < 0.24) curve = 1 - Math.pow(1 - raw / 0.24, 2);
      else if (raw < 0.62) curve = 1;
      else curve = 1 - RigUpdateParams_ease((raw - 0.62) / 0.38);
      if (this.slideMesh) {
        this.slideMesh.position.z = def.slide!.travel * curve;
      } else if (this.boltPiece) {
        this.boltPiece.position.z = this.boltBase.z + def.slide!.travel * curve;
        const lift = def.id === 'awp' ? 0.95 : 0.35;
        this.boltPiece.rotation.z = -lift * curve;
      }
    }
    if (this.pumpPiece) {
      const raw = THREE.MathUtils.clamp(this.boltTime / this.boltCycle, 0, 1);
      if (raw < 0.2) pumpCurve = 1 - Math.pow(1 - raw / 0.2, 2);
      else if (raw < 0.58) pumpCurve = 1;
      else pumpCurve = 1 - RigUpdateParams_ease((raw - 0.58) / 0.42);
      this.pumpPiece.position.z = this.pumpBase.z + def.slide!.travel * pumpCurve;
    }

    // ── hands ──
    this.leftAssembly.position.copy(this.leftBase);
    if (p.reloading) {
      this.leftAssembly.position.y -= rel * 0.26;
      this.leftAssembly.position.z += rel * 0.05;
      this.leftAssembly.position.x -= rel * 0.02;
    }
    if (this.pumpPiece) {
      this.leftAssembly.position.z += def.slide!.travel * pumpCurve;
    }
    if (def.id === 'awp' && this.boltTime < this.boltCycle) {
      const raw = this.boltTime / this.boltCycle;
      const op = Math.sin(Math.PI * THREE.MathUtils.clamp(raw / 0.92, 0, 1));
      this.leftAssembly.position.y -= op * 0.07;
      this.leftAssembly.position.z += op * 0.035;
      this.leftAssembly.position.x -= op * 0.025;
    }
    this.rightAssembly.position.copy(this.rightBase);
    if (p.reloading) {
      this.rightAssembly.position.y -= rel * 0.04;
    }
  }
}

function RigUpdateParams_ease(t: number): number {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  return 1 - Math.pow(1 - c, 3);
}
