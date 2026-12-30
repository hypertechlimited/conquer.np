import * as THREE from 'three';
import { groundHeightAt } from '../terrainMath';
import type { MatchSnapshot } from '../types';

interface PooledRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  life: number;
  maxScale: number;
}

interface ConfettiSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  rz: number;
  age: number;
  life: number;
}

interface OrbSlot {
  active: boolean;
  sx: number;
  sy: number;
  sz: number;
  tx: number;
  ty: number;
  tz: number;
  arcH: number;
  age: number;
  life: number;
}

interface DustSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vy: number;
  scale: number;
  age: number;
  life: number;
}

export interface UnitSpringState {
  tiltX: number;
  tiltZ: number;
  velX: number;
  velZ: number;
  squash: number;
}

const RING_POOL_SIZE = 32;
const CONFETTI_CAP = 180;
const ORB_CAP = 64;
const DUST_CAP = 72;

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _color = new THREE.Color();
const _hiddenScale = new THREE.Vector3(0, 0, 0);
const _hiddenPos = new THREE.Vector3(0, -1000, 0);

function hideInstance(mesh: THREE.InstancedMesh, index: number): void {
  _mat4.compose(_hiddenPos, _quat.identity(), _hiddenScale);
  mesh.setMatrixAt(index, _mat4);
}

/**
 * Zero-allocation 3D particle & ring FX manager.
 * Uses InstancedMesh pools for confetti, projectile orbs, and dust puffs
 * (3 draw calls total) plus a fixed pre-allocated pool for alpha-fading rings.
 */
export class SceneFxManager {
  private readonly scene: THREE.Scene;

  private readonly sharedRingGeo = new THREE.RingGeometry(0.75, 1.0, 32);
  private readonly rings: PooledRing[] = [];

  private readonly confettiGeo = new THREE.BoxGeometry(0.32, 0.22, 0.08);
  private readonly confettiMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  private readonly confettiMesh: THREE.InstancedMesh;
  private readonly confettiSlots: ConfettiSlot[] = [];
  private confettiCursor = 0;

  private readonly orbGeo = new THREE.SphereGeometry(0.28, 8, 8);
  private readonly orbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  private readonly orbMesh: THREE.InstancedMesh;
  private readonly orbSlots: OrbSlot[] = [];
  private orbCursor = 0;

  private readonly dustGeo = new THREE.DodecahedronGeometry(0.32, 0);
  private readonly dustMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  private readonly dustMesh: THREE.InstancedMesh;
  private readonly dustSlots: DustSlot[] = [];
  private dustCursor = 0;

  readonly unitSprings = new Map<string, UnitSpringState>();

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    // Pre-allocate ring pool (no scene.add/remove or material churn at runtime)
    for (let i = 0; i < RING_POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.sharedRingGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.rings.push({ mesh, mat, active: false, age: 0, life: 1, maxScale: 1 });
    }

    // Instanced confetti pool
    this.confettiMesh = new THREE.InstancedMesh(this.confettiGeo, this.confettiMat, CONFETTI_CAP);
    this.confettiMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.confettiMesh.frustumCulled = false;
    for (let i = 0; i < CONFETTI_CAP; i++) {
      this.confettiSlots.push({
        active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, age: 0, life: 1,
      });
      hideInstance(this.confettiMesh, i);
      this.confettiMesh.setColorAt(i, _color.setHex(0xffffff));
    }
    this.confettiMesh.instanceMatrix.needsUpdate = true;
    if (this.confettiMesh.instanceColor) this.confettiMesh.instanceColor.needsUpdate = true;
    scene.add(this.confettiMesh);

    // Instanced projectile orb pool
    this.orbMesh = new THREE.InstancedMesh(this.orbGeo, this.orbMat, ORB_CAP);
    this.orbMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.orbMesh.frustumCulled = false;
    for (let i = 0; i < ORB_CAP; i++) {
      this.orbSlots.push({
        active: false, sx: 0, sy: 0, sz: 0, tx: 0, ty: 0, tz: 0, arcH: 1, age: 0, life: 1,
      });
      hideInstance(this.orbMesh, i);
      this.orbMesh.setColorAt(i, _color.setHex(0xffffff));
    }
    this.orbMesh.instanceMatrix.needsUpdate = true;
    if (this.orbMesh.instanceColor) this.orbMesh.instanceColor.needsUpdate = true;
    scene.add(this.orbMesh);

    // Instanced dust puff pool
    this.dustMesh = new THREE.InstancedMesh(this.dustGeo, this.dustMat, DUST_CAP);
    this.dustMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.dustMesh.frustumCulled = false;
    for (let i = 0; i < DUST_CAP; i++) {
      this.dustSlots.push({
        active: false, x: 0, y: 0, z: 0, vy: 1, scale: 0.6, age: 0, life: 0.7,
      });
      hideInstance(this.dustMesh, i);
      this.dustMesh.setColorAt(i, _color.setHex(0xd8c8a8));
    }
    this.dustMesh.instanceMatrix.needsUpdate = true;
    if (this.dustMesh.instanceColor) this.dustMesh.instanceColor.needsUpdate = true;
    scene.add(this.dustMesh);
  }

  spawnRing(x: number, z: number, colorHex: string, maxScale: number, life: number): void {
    // Prefer an inactive slot; otherwise recycle the oldest active ring
    let slot = this.rings.find((r) => !r.active);
    if (!slot) {
      slot = this.rings.reduce((oldest, cur) =>
        cur.age / cur.life > oldest.age / oldest.life ? cur : oldest
      );
    }
    slot.active = true;
    slot.age = 0;
    slot.life = Math.max(0.05, life);
    slot.maxScale = maxScale;
    slot.mat.color.set(colorHex);
    slot.mat.opacity = 0.85;
    slot.mesh.position.set(x, groundHeightAt(x, z) + 0.35, z);
    slot.mesh.scale.set(0.6, 0.6, 1);
    slot.mesh.visible = true;
  }

  spawnConfettiBurst(x: number, z: number, colorHex: string, count = 20): void {
    const palette = [colorHex, '#f4c84d', '#f5f2eb', '#e86a42'];
    const baseY = groundHeightAt(x, z) + 2.8;
    for (let i = 0; i < count; i++) {
      const idx = this.confettiCursor;
      this.confettiCursor = (this.confettiCursor + 1) % CONFETTI_CAP;
      const s = this.confettiSlots[idx];
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.32;
      const speed = 2.8 + Math.random() * 4.4;
      s.active = true;
      s.x = x;
      s.y = baseY;
      s.z = z;
      s.vx = Math.cos(angle) * speed;
      s.vy = 6.5 + Math.random() * 4.8;
      s.vz = Math.sin(angle) * speed;
      s.rx = Math.random() * Math.PI;
      s.rz = Math.random() * Math.PI;
      s.age = 0;
      s.life = 1.4 + Math.random() * 0.6;
      this.confettiMesh.setColorAt(idx, _color.set(palette[i % palette.length]));
    }
    if (this.confettiMesh.instanceColor) this.confettiMesh.instanceColor.needsUpdate = true;
  }

  spawnProjectileOrb(sx: number, sz: number, tx: number, tz: number, colorHex: string): void {
    const idx = this.orbCursor;
    this.orbCursor = (this.orbCursor + 1) % ORB_CAP;
    const o = this.orbSlots[idx];
    const d = Math.hypot(tx - sx, tz - sz);
    o.active = true;
    o.sx = sx;
    o.sy = groundHeightAt(sx, sz) + 1.45;
    o.sz = sz;
    o.tx = tx;
    o.ty = groundHeightAt(tx, tz) + 1.25;
    o.tz = tz;
    o.arcH = Math.min(4.8, 1.4 + d * 0.22);
    o.age = 0;
    o.life = Math.max(0.24, Math.min(0.55, d * 0.042));
    this.orbMesh.setColorAt(idx, _color.set(colorHex));
    if (this.orbMesh.instanceColor) this.orbMesh.instanceColor.needsUpdate = true;
  }

  spawnDustPuff(x: number, z: number, colorHex = 0xd8c8a8): void {
    const idx = this.dustCursor;
    this.dustCursor = (this.dustCursor + 1) % DUST_CAP;
    const d = this.dustSlots[idx];
    d.active = true;
    d.x = x + (Math.random() - 0.5) * 0.5;
    d.y = groundHeightAt(x, z) + 0.22;
    d.z = z + (Math.random() - 0.5) * 0.5;
    d.vy = 0.95 + Math.random() * 0.7;
    d.scale = 0.55 + Math.random() * 0.42;
    d.age = 0;
    d.life = 0.55 + Math.random() * 0.35;
    this.dustMesh.setColorAt(idx, _color.setHex(colorHex));
    if (this.dustMesh.instanceColor) this.dustMesh.instanceColor.needsUpdate = true;
  }

  impulseUnitsNear(
    snap: MatchSnapshot,
    x: number,
    z: number,
    radius: number,
    strength: number
  ): void {
    for (const u of snap.units) {
      const dx = u.x - x;
      const dz = u.z - z;
      const d = Math.hypot(dx, dz);
      if (d < radius) {
        let sp = this.unitSprings.get(u.id);
        if (!sp) {
          sp = { tiltX: 0, tiltZ: 0, velX: 0, velZ: 0, squash: 0 };
          this.unitSprings.set(u.id, sp);
        }
        const nx = d > 0.05 ? dx / d : 1;
        const nz = d > 0.05 ? dz / d : 0;
        const falloff = 1 - d / radius;
        sp.velX += nz * strength * falloff;
        sp.velZ -= nx * strength * falloff;
        sp.squash = Math.min(0.32, sp.squash + 0.24 * falloff);
      }
    }
  }

  update(dt: number): void {
    // 1. Pooled expanding rings (ease-out expansion & smooth alpha fade)
    for (let i = 0; i < RING_POOL_SIZE; i++) {
      const r = this.rings[i];
      if (!r.active) continue;
      r.age += dt;
      const t = r.age / r.life;
      if (t >= 1) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const ease = 1 - (1 - t) * (1 - t);
      const s = 0.5 + ease * r.maxScale;
      r.mesh.scale.set(s, s, 1);
      r.mat.opacity = (1 - t) * 0.85;
    }

    // 2. Instanced confetti physics
    let confettiDirty = false;
    for (let i = 0; i < CONFETTI_CAP; i++) {
      const c = this.confettiSlots[i];
      if (!c.active) continue;
      confettiDirty = true;
      c.age += dt;
      if (c.age >= c.life) {
        c.active = false;
        hideInstance(this.confettiMesh, i);
        continue;
      }
      c.vy -= 14 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.z += c.vz * dt;
      const floorY = groundHeightAt(c.x, c.z) + 0.14;
      if (c.y < floorY) {
        c.y = floorY;
        c.vy = Math.abs(c.vy) * 0.42;
        c.vx *= 0.72;
        c.vz *= 0.72;
      }
      c.rx += dt * 7;
      c.rz += dt * 5;
      const fade = c.age > c.life * 0.75 ? 1 - (c.age - c.life * 0.75) / (c.life * 0.25) : 1;
      _pos.set(c.x, c.y, c.z);
      _euler.set(c.rx, 0, c.rz);
      _quat.setFromEuler(_euler);
      _scale.setScalar(fade);
      _mat4.compose(_pos, _quat, _scale);
      this.confettiMesh.setMatrixAt(i, _mat4);
    }
    if (confettiDirty) this.confettiMesh.instanceMatrix.needsUpdate = true;

    // 3. Instanced projectile orbs
    let orbDirty = false;
    _quat.identity();
    for (let i = 0; i < ORB_CAP; i++) {
      const o = this.orbSlots[i];
      if (!o.active) continue;
      orbDirty = true;
      o.age += dt;
      const t = o.age / o.life;
      if (t >= 1) {
        o.active = false;
        hideInstance(this.orbMesh, i);
        continue;
      }
      const x = o.sx + (o.tx - o.sx) * t;
      const z = o.sz + (o.tz - o.sz) * t;
      const y = o.sy + (o.ty - o.sy) * t + Math.sin(t * Math.PI) * o.arcH;
      _pos.set(x, y, z);
      _scale.setScalar(0.82 + Math.sin(t * Math.PI) * 0.7);
      _mat4.compose(_pos, _quat, _scale);
      this.orbMesh.setMatrixAt(i, _mat4);
    }
    if (orbDirty) this.orbMesh.instanceMatrix.needsUpdate = true;

    // 4. Instanced dust puffs (swell then contract to zero)
    let dustDirty = false;
    for (let i = 0; i < DUST_CAP; i++) {
      const d = this.dustSlots[i];
      if (!d.active) continue;
      dustDirty = true;
      d.age += dt;
      const t = d.age / d.life;
      if (t >= 1) {
        d.active = false;
        hideInstance(this.dustMesh, i);
        continue;
      }
      d.y += d.vy * dt;
      d.scale *= 1 + dt * 1.1;
      const envelope = Math.sin(t * Math.PI);
      _pos.set(d.x, d.y, d.z);
      _scale.setScalar(d.scale * envelope);
      _mat4.compose(_pos, _quat, _scale);
      this.dustMesh.setMatrixAt(i, _mat4);
    }
    if (dustDirty) this.dustMesh.instanceMatrix.needsUpdate = true;
  }

  clearTransient(): void {
    for (const r of this.rings) {
      r.active = false;
      r.mesh.visible = false;
    }
    for (let i = 0; i < CONFETTI_CAP; i++) {
      this.confettiSlots[i].active = false;
      hideInstance(this.confettiMesh, i);
    }
    this.confettiMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < ORB_CAP; i++) {
      this.orbSlots[i].active = false;
      hideInstance(this.orbMesh, i);
    }
    this.orbMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < DUST_CAP; i++) {
      this.dustSlots[i].active = false;
      hideInstance(this.dustMesh, i);
    }
    this.dustMesh.instanceMatrix.needsUpdate = true;
    this.unitSprings.clear();
  }

  dispose(): void {
    for (const r of this.rings) {
      this.scene.remove(r.mesh);
      r.mat.dispose();
    }
    this.rings.length = 0;
    this.sharedRingGeo.dispose();

    this.scene.remove(this.confettiMesh);
    this.confettiGeo.dispose();
    this.confettiMat.dispose();

    this.scene.remove(this.orbMesh);
    this.orbGeo.dispose();
    this.orbMat.dispose();

    this.scene.remove(this.dustMesh);
    this.dustGeo.dispose();
    this.dustMat.dispose();

    this.unitSprings.clear();
  }
}
