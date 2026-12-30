import * as THREE from 'three';
import {
  BUILDING_DEFS,
  SANDBAG_COVER_RADIUS,
  STORM_SHELTER_RADIUS,
  WATCH_POST_INTEL_RADIUS,
} from '../config';
import { groundHeightAt } from '../terrainMath';
import type { BuildingType, MatchSnapshot } from '../types';

const MAX_ORDER_LINES = 64;

const _colMove = new THREE.Color(0xf5f2eb);
const _colDebate = new THREE.Color(0xff7b57);
const _colGather = new THREE.Color(0xf4c84d);
const _colSupport = new THREE.Color(0x7ce0a8);

function getEffectRadiusForBuilding(bt: BuildingType): number {
  if (bt === 'storm_shelter') return STORM_SHELTER_RADIUS;
  if (bt === 'sandbag_ring') return SANDBAG_COVER_RADIUS;
  if (bt === 'watch_post') return WATCH_POST_INTEL_RADIUS;
  if (bt === 'broadcast_tower') return 14.0;
  if (bt === 'tea_stall') return 7.5;
  return 0;
}

/**
 * Lightweight, zero-allocation tactical 3D overlays:
 * - Build placement ghost + true effect-radius preview ring
 * - Animated speech target reticle
 * - Selected building rally point line + pennant beacon
 * - Single-draw-call color-coded order lines for selected units
 */
export class TacticalOverlays {
  private readonly scene: THREE.Scene;

  private readonly ghostGroup = new THREE.Group();
  private readonly ghostMesh: THREE.Mesh;
  private readonly ghostMat: THREE.MeshBasicMaterial;
  private readonly ghostRangeRing: THREE.Mesh;
  private readonly ghostRangeMat: THREE.MeshBasicMaterial;

  private readonly speechGroup = new THREE.Group();
  private readonly speechOuter: THREE.Mesh;
  private readonly speechInner: THREE.Mesh;

  private readonly rallyGroup = new THREE.Group();
  private readonly rallyLine: THREE.Line;
  private readonly rallyPosAttr: THREE.BufferAttribute;
  private readonly rallyFlag: THREE.Group;

  private readonly orderLines: THREE.LineSegments;
  private readonly orderPosAttr: THREE.BufferAttribute;
  private readonly orderColAttr: THREE.BufferAttribute;

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    // Build ghost + live effect-radius ring
    this.ghostMat = new THREE.MeshBasicMaterial({
      color: 0x3ad17c,
      transparent: true,
      opacity: 0.44,
    });
    this.ghostMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.3, 1.8, 12),
      this.ghostMat
    );
    this.ghostMesh.position.y = 0.9;
    this.ghostGroup.add(this.ghostMesh);

    this.ghostRangeMat = new THREE.MeshBasicMaterial({
      color: 0x3ad17c,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    this.ghostRangeRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.0, 48), this.ghostRangeMat);
    this.ghostRangeRing.rotation.x = -Math.PI / 2;
    this.ghostRangeRing.position.y = 0.24;
    this.ghostGroup.add(this.ghostRangeRing);
    this.ghostGroup.visible = false;
    scene.add(this.ghostGroup);

    // Speech target reticle (pulsing outer + crisp inner ring)
    this.speechOuter = new THREE.Mesh(
      new THREE.RingGeometry(11.6, 12.6, 48),
      new THREE.MeshBasicMaterial({
        color: 0xf4c84d,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
      })
    );
    this.speechOuter.rotation.x = -Math.PI / 2;
    this.speechInner = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.65, 24),
      new THREE.MeshBasicMaterial({
        color: 0xff8b66,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      })
    );
    this.speechInner.rotation.x = -Math.PI / 2;
    this.speechGroup.add(this.speechOuter, this.speechInner);
    this.speechGroup.visible = false;
    scene.add(this.speechGroup);

    // Selected building rally line & flag marker
    const rallyGeo = new THREE.BufferGeometry();
    this.rallyPosAttr = new THREE.BufferAttribute(new Float32Array(6), 3);
    rallyGeo.setAttribute('position', this.rallyPosAttr);
    this.rallyLine = new THREE.Line(
      rallyGeo,
      new THREE.LineBasicMaterial({ color: 0xf4c84d, transparent: true, opacity: 0.72 })
    );
    this.rallyFlag = new THREE.Group();
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 2.2, 6),
      new THREE.MeshBasicMaterial({ color: 0xf5f2eb })
    );
    pole.position.y = 1.1;
    const pennant = new THREE.Mesh(
      new THREE.ConeGeometry(0.55, 1.2, 4),
      new THREE.MeshBasicMaterial({ color: 0xf4c84d })
    );
    pennant.rotation.z = -Math.PI / 2;
    pennant.position.set(0.55, 1.85, 0);
    const base = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.82, 20),
      new THREE.MeshBasicMaterial({ color: 0xf4c84d, side: THREE.DoubleSide, transparent: true, opacity: 0.75, depthWrite: false })
    );
    base.rotation.x = -Math.PI / 2;
    base.position.y = 0.22;
    this.rallyFlag.add(pole, pennant, base);
    this.rallyGroup.add(this.rallyLine, this.rallyFlag);
    this.rallyGroup.visible = false;
    scene.add(this.rallyGroup);

    // Single-draw-call selected unit order lines
    const orderGeo = new THREE.BufferGeometry();
    this.orderPosAttr = new THREE.BufferAttribute(new Float32Array(MAX_ORDER_LINES * 6), 3);
    this.orderColAttr = new THREE.BufferAttribute(new Float32Array(MAX_ORDER_LINES * 6), 3);
    orderGeo.setAttribute('position', this.orderPosAttr);
    orderGeo.setAttribute('color', this.orderColAttr);
    orderGeo.setDrawRange(0, 0);
    this.orderLines = new THREE.LineSegments(
      orderGeo,
      new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.56 })
    );
    this.orderLines.frustumCulled = false;
    scene.add(this.orderLines);
  }

  update(
    snap: MatchSnapshot | null,
    selectedUnitIds: Set<string>,
    selectedBuildingId: string | null,
    buildMode: BuildingType | null,
    buildValid: boolean,
    speechTargetMode: 's1' | 's2' | null,
    pointerX: number,
    pointerZ: number,
    elapsed: number
  ): void {
    // 1. Build placement ghost + live effect radius preview
    this.ghostGroup.visible = Boolean(buildMode);
    if (buildMode) {
      const def = BUILDING_DEFS[buildMode];
      const footprint = Math.max(0.7, def.radius / 2.2);
      this.ghostMesh.scale.set(footprint, 1, footprint);
      const colHex = buildValid ? 0x3ad17c : 0xe84c3d;
      this.ghostMat.color.setHex(colHex);
      const effR = getEffectRadiusForBuilding(buildMode);
      if (effR > 0) {
        this.ghostRangeRing.visible = true;
        this.ghostRangeRing.scale.set(effR, effR, 1);
        this.ghostRangeMat.color.setHex(colHex);
        this.ghostRangeMat.opacity = 0.2 + Math.sin(elapsed * 3.5) * 0.06;
      } else {
        this.ghostRangeRing.visible = false;
      }
      this.ghostGroup.position.set(pointerX, groundHeightAt(pointerX, pointerZ), pointerZ);
    }

    // 2. Speech target reticle
    this.speechGroup.visible = Boolean(speechTargetMode);
    if (speechTargetMode) {
      this.speechGroup.position.set(pointerX, groundHeightAt(pointerX, pointerZ) + 0.35, pointerZ);
      const pulse = 0.96 + Math.sin(elapsed * 4.2) * 0.04;
      this.speechOuter.scale.set(pulse, pulse, 1);
      this.speechInner.rotation.z = elapsed * 1.4;
    }

    if (!snap) {
      this.rallyGroup.visible = false;
      this.orderLines.geometry.setDrawRange(0, 0);
      return;
    }

    // 3. Selected building rally beacon & connector line
    const selB = selectedBuildingId
      ? snap.buildings.find((b) => b.id === selectedBuildingId) ?? null
      : null;
    if (selB && BUILDING_DEFS[selB.type].trains.length > 0) {
      const bx = selB.x;
      const bz = selB.z;
      const rx = selB.rallyX;
      const rz = selB.rallyZ;
      if (Math.hypot(rx - bx, rz - bz) > 1.2) {
        this.rallyGroup.visible = true;
        this.rallyPosAttr.setXYZ(0, bx, groundHeightAt(bx, bz) + 0.65, bz);
        this.rallyPosAttr.setXYZ(1, rx, groundHeightAt(rx, rz) + 0.55, rz);
        this.rallyPosAttr.needsUpdate = true;
        this.rallyFlag.position.set(rx, groundHeightAt(rx, rz), rz);
        this.rallyFlag.rotation.y = Math.sin(elapsed * 3.0) * 0.14;
      } else {
        this.rallyGroup.visible = false;
      }
    } else {
      this.rallyGroup.visible = false;
    }

    // 4. Selected unit active order lines
    let lineCount = 0;
    if (selectedUnitIds.size > 0) {
      for (const id of selectedUnitIds) {
        if (lineCount >= MAX_ORDER_LINES) break;
        const u = snap.units.find((un) => un.id === id);
        if (!u || u.state === 'idle' || u.targetX === null || u.targetZ === null) continue;
        const dist = Math.hypot(u.targetX - u.x, u.targetZ - u.z);
        if (dist < 1.1) continue;

        const c =
          u.state === 'debating'
            ? _colDebate
            : u.state === 'gathering' || u.state === 'returning'
            ? _colGather
            : u.state === 'building' || u.escortConvoyId
            ? _colSupport
            : _colMove;

        const vi = lineCount * 2;
        this.orderPosAttr.setXYZ(vi, u.x, groundHeightAt(u.x, u.z) + 0.42, u.z);
        this.orderPosAttr.setXYZ(vi + 1, u.targetX, groundHeightAt(u.targetX, u.targetZ) + 0.36, u.targetZ);
        this.orderColAttr.setXYZ(vi, c.r, c.g, c.b);
        this.orderColAttr.setXYZ(vi + 1, c.r, c.g, c.b);
        lineCount++;
      }
    }
    this.orderLines.geometry.setDrawRange(0, lineCount * 2);
    if (lineCount > 0) {
      this.orderPosAttr.needsUpdate = true;
      this.orderColAttr.needsUpdate = true;
    }
  }

  dispose(): void {
    this.scene.remove(this.ghostGroup);
    this.ghostMesh.geometry.dispose();
    this.ghostMat.dispose();
    this.ghostRangeRing.geometry.dispose();
    this.ghostRangeMat.dispose();

    this.scene.remove(this.speechGroup);
    this.speechOuter.geometry.dispose();
    (this.speechOuter.material as THREE.Material).dispose();
    this.speechInner.geometry.dispose();
    (this.speechInner.material as THREE.Material).dispose();

    this.scene.remove(this.rallyGroup);
    this.rallyLine.geometry.dispose();
    (this.rallyLine.material as THREE.Material).dispose();
    this.rallyFlag.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
    });

    this.scene.remove(this.orderLines);
    this.orderLines.geometry.dispose();
    (this.orderLines.material as THREE.Material).dispose();
  }
}
