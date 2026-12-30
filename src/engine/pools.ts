import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);

function holeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(0,0,0,0.98)');
  g.addColorStop(0.3, 'rgba(6,8,10,0.95)');
  g.addColorStop(0.55, 'rgba(50,56,62,0.55)');
  g.addColorStop(1, 'rgba(80,86,94,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  x.strokeStyle = 'rgba(120,128,138,0.35)';
  x.lineWidth = 2;
  x.beginPath();
  x.arc(32, 32, 8, 0, Math.PI * 2);
  x.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

interface Tracer {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

export class EffectsPool {
  private scene: THREE.Scene;
  private group = new THREE.Group();

  // tracers
  private tracers: Tracer[] = [];
  private tracerIdx = 0;

  // bullet holes
  private holes: THREE.Mesh[] = [];
  private holeIdx = 0;

  // particles
  private pMax = 240;
  private pPos: Float32Array;
  private pCol: Float32Array;
  private pVel: Float32Array;
  private pLife: Float32Array;
  private pMaxLife: Float32Array;
  private pIdx = 0;
  private pGeo: THREE.BufferGeometry;

  // muzzle flash light
  private flashLight: THREE.PointLight;

  constructor(scene: THREE.Scene, camera: THREE.Camera) {
    this.scene = scene;
    scene.add(this.group);

    // ── tracers ──
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true);
    for (let i = 0; i < 14; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffd27a,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(cyl, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.tracers.push({ mesh, mat, life: 0, maxLife: 0.07 });
    }

    // ── bullet holes ──
    const hMat = new THREE.MeshBasicMaterial({
      map: holeTexture(),
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    });
    const hGeo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 72; i++) {
      const m = new THREE.Mesh(hGeo, hMat);
      m.visible = false;
      this.group.add(m);
      this.holes.push(m);
    }

    // ── particles ──
    this.pPos = new Float32Array(this.pMax * 3);
    this.pCol = new Float32Array(this.pMax * 3);
    this.pVel = new Float32Array(this.pMax * 3);
    this.pLife = new Float32Array(this.pMax);
    this.pMaxLife = new Float32Array(this.pMax);
    for (let i = 0; i < this.pMax; i++) {
      this.pPos[i * 3 + 1] = -1000;
      this.pCol[i * 3] = 1;
      this.pCol[i * 3 + 1] = 1;
      this.pCol[i * 3 + 2] = 1;
    }
    this.pGeo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(this.pPos, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    const colAttr = new THREE.BufferAttribute(this.pCol, 3);
    colAttr.setUsage(THREE.DynamicDrawUsage);
    this.pGeo.setAttribute('position', posAttr);
    this.pGeo.setAttribute('color', colAttr);
    const pMat = new THREE.PointsMaterial({
      size: 0.08,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      sizeAttenuation: true,
    });
    const points = new THREE.Points(this.pGeo, pMat);
    points.frustumCulled = false;
    this.group.add(points);

    // ── muzzle light ──
    this.flashLight = new THREE.PointLight(0xffc98a, 0, 3.2, 2);
    this.flashLight.position.set(0.14, -0.06, -0.7);
    camera.add(this.flashLight);

    // camera-mounted fill lights so the first-person weapon and gloves stay readable
    const gunFill = new THREE.PointLight(0xffe9d2, 2.6, 4.2, 2);
    gunFill.position.set(0.45, 0.32, 0.28);
    camera.add(gunFill);
    const gunRim = new THREE.PointLight(0x6fc9ff, 1.5, 3.6, 2);
    gunRim.position.set(-0.42, 0.05, 0.1);
    camera.add(gunRim);
  }

  spawnTracer(from: THREE.Vector3, to: THREE.Vector3, color: number, width = 0.012): void {
    const t = this.tracers[this.tracerIdx % this.tracers.length];
    this.tracerIdx += 1;
    const dir = new THREE.Vector3().subVectors(to, from);
    const len = dir.length();
    if (len < 0.05) return;
    dir.normalize();
    t.mesh.position.copy(from).addScaledVector(dir, len * 0.5);
    t.mesh.quaternion.setFromUnitVectors(UP, dir);
    t.mesh.scale.set(width, len, width);
    t.mat.color.setHex(color);
    t.mat.opacity = 0.8;
    t.life = 0.07;
    t.maxLife = 0.07;
    t.mesh.visible = true;
  }

  spawnHole(point: THREE.Vector3, normal: THREE.Vector3, scale = 0.075): void {
    const h = this.holes[this.holeIdx % this.holes.length];
    this.holeIdx += 1;
    h.position.copy(point).addScaledVector(normal, 0.012);
    const look = new THREE.Vector3().copy(h.position).add(normal);
    h.lookAt(look);
    h.rotateZ(Math.random() * Math.PI * 2);
    const s = scale * (0.85 + Math.random() * 0.4);
    h.scale.set(s, s, 1);
    h.visible = true;
  }

  spawnParticles(origin: THREE.Vector3, color: THREE.ColorRepresentation, count = 10, speed = 2.2): void {
    const base = new THREE.Color(color);
    const light = base.clone().lerp(new THREE.Color(0xffffff), 0.35);
    for (let k = 0; k < count; k++) {
      const i = this.pIdx % this.pMax;
      this.pIdx += 1;
      this.pPos[i * 3] = origin.x + (Math.random() - 0.5) * 0.08;
      this.pPos[i * 3 + 1] = origin.y + (Math.random() - 0.5) * 0.08;
      this.pPos[i * 3 + 2] = origin.z + (Math.random() - 0.5) * 0.08;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const sp = speed * (0.25 + Math.random() * 0.85);
      this.pVel[i * 3] = Math.sin(phi) * Math.cos(theta) * sp;
      this.pVel[i * 3 + 1] = Math.cos(phi) * sp + 0.45;
      this.pVel[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * sp;
      const c = Math.random() > 0.45 ? base : light;
      this.pCol[i * 3] = c.r;
      this.pCol[i * 3 + 1] = c.g;
      this.pCol[i * 3 + 2] = c.b;
      this.pLife[i] = 0.3 + Math.random() * 0.28;
      this.pMaxLife[i] = this.pLife[i];
    }
    (this.pGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.pGeo.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
  }

  flash(intensity = 11): void {
    this.flashLight.intensity = intensity;
  }

  clearTransient(): void {
    for (const t of this.tracers) {
      t.life = 0;
      t.mesh.visible = false;
    }
    for (const h of this.holes) h.visible = false;
    for (let i = 0; i < this.pMax; i++) {
      this.pLife[i] = 0;
      this.pPos[i * 3 + 1] = -1000;
    }
    (this.pGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    this.flashLight.intensity = 0;
  }

  update(dt: number): void {
    // tracers
    for (const t of this.tracers) {
      if (t.life > 0) {
        t.life -= dt;
        if (t.life <= 0) {
          t.mesh.visible = false;
        } else {
          const p = t.life / t.maxLife;
          t.mat.opacity = p * 0.82;
          t.mesh.scale.x = 0.012 * (0.5 + p * 0.5);
          t.mesh.scale.z = 0.012 * (0.5 + p * 0.5);
        }
      }
    }
    // particles
    let moved = false;
    for (let i = 0; i < this.pMax; i++) {
      if (this.pLife[i] > 0) {
        this.pLife[i] -= dt;
        if (this.pLife[i] <= 0) {
          this.pPos[i * 3 + 1] = -1000;
        } else {
          this.pVel[i * 3 + 1] -= 5.5 * dt;
          this.pPos[i * 3] += this.pVel[i * 3] * dt;
          this.pPos[i * 3 + 1] += this.pVel[i * 3 + 1] * dt;
          this.pPos[i * 3 + 2] += this.pVel[i * 3 + 2] * dt;
        }
        moved = true;
      }
    }
    if (moved) (this.pGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    if (this.flashLight.intensity > 0) {
      this.flashLight.intensity *= Math.exp(-dt * 42);
      if (this.flashLight.intensity < 0.05) this.flashLight.intensity = 0;
    }
  }
}
