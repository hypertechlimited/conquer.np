import * as THREE from 'three';
import { HUB_FLATS, TERRAIN_D, TERRAIN_W, groundHeightAt } from '../terrainMath';
import type { HeatmapLens, MatchSnapshot } from '../types';

export class HeatmapOverlay {
  private readonly heatCanvas: HTMLCanvasElement;
  private readonly heatCtx: CanvasRenderingContext2D;
  private readonly heatTex: THREE.CanvasTexture;
  private readonly heatGeo: THREE.BufferGeometry;
  private readonly heatMat: THREE.MeshBasicMaterial;
  private readonly heatMesh: THREE.Mesh;
  private readonly beaconGeo: THREE.CylinderGeometry;
  private readonly beaconVisuals = new Map<string, { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }>();
  private redrawAccum = 0;
  private lastLens: HeatmapLens = 'off';

  constructor(scene: THREE.Scene, terrainGeo: THREE.PlaneGeometry) {
    this.heatCanvas = document.createElement('canvas');
    this.heatCanvas.width = 256;
    this.heatCanvas.height = 192;
    this.heatCtx = this.heatCanvas.getContext('2d')!;
    this.heatTex = new THREE.CanvasTexture(this.heatCanvas);
    this.heatTex.colorSpace = THREE.SRGBColorSpace;
    this.heatTex.minFilter = THREE.LinearFilter;
    this.heatTex.magFilter = THREE.LinearFilter;

    this.heatGeo = terrainGeo.clone();
    const hPos = this.heatGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < hPos.count; i++) {
      hPos.setY(i, hPos.getY(i) + 0.16);
    }
    this.heatMat = new THREE.MeshBasicMaterial({
      map: this.heatTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.heatMesh = new THREE.Mesh(this.heatGeo, this.heatMat);
    this.heatMesh.visible = false;
    scene.add(this.heatMesh);

    this.beaconGeo = new THREE.CylinderGeometry(1.1, 1.55, 1, 14, 1, true);
    for (const h of HUB_FLATS) {
      const bMat = new THREE.MeshBasicMaterial({
        color: 0x4cd97b,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      });
      const bMesh = new THREE.Mesh(this.beaconGeo, bMat);
      bMesh.position.set(h.x, groundHeightAt(h.x, h.z), h.z);
      bMesh.visible = false;
      scene.add(bMesh);
      this.beaconVisuals.set(h.id, { mesh: bMesh, mat: bMat });
    }
  }

  private worldToHeatX(wx: number): number {
    return ((wx + TERRAIN_W / 2) / TERRAIN_W) * this.heatCanvas.width;
  }

  private worldToHeatY(wz: number): number {
    return ((wz + TERRAIN_D / 2) / TERRAIN_D) * this.heatCanvas.height;
  }

  update(snap: MatchSnapshot | null, lens: HeatmapLens, visible: boolean, dt: number): void {
    const show = Boolean(snap) && visible && lens !== 'off';
    this.heatMesh.visible = show;
    for (const bObj of this.beaconVisuals.values()) {
      bObj.mesh.visible = show;
    }
    if (!show || !snap) return;

    const lensChanged = lens !== this.lastLens;
    this.redrawAccum += dt;
    if (lensChanged || this.redrawAccum > 0.16) {
      this.lastLens = lens;
      this.redrawAccum = 0;
      this.redraw(snap, lens);
    }
    const pulse = 0.28 + Math.sin(performance.now() * 0.0032) * 0.08;
    for (const bObj of this.beaconVisuals.values()) {
      bObj.mat.opacity = pulse;
    }
  }

  private redraw(snap: MatchSnapshot, lens: HeatmapLens): void {
    const ctx = this.heatCtx;
    ctx.clearRect(0, 0, this.heatCanvas.width, this.heatCanvas.height);
    if (lens === 'off') return;

    ctx.fillStyle = lens === 'turnout' ? 'rgba(18, 22, 48, 0.42)' : 'rgba(17, 24, 32, 0.28)';
    ctx.fillRect(0, 0, this.heatCanvas.width, this.heatCanvas.height);

    for (const p of snap.provinces) {
      const cx = this.worldToHeatX(p.x);
      const cy = this.worldToHeatY(p.z);
      const rad = lens === 'weather' ? 32 : 34;

      let inner = 'rgba(76, 217, 123, 0.88)';
      let mid = 'rgba(76, 217, 123, 0.36)';

      if (lens === 'sentiment') {
        if (p.contested || p.sentiment < 38) {
          inner = 'rgba(232, 76, 61, 0.92)';
          mid = 'rgba(232, 76, 61, 0.38)';
        } else if (p.sentiment < 62) {
          inner = 'rgba(244, 200, 77, 0.88)';
          mid = 'rgba(244, 200, 77, 0.35)';
        } else {
          inner = 'rgba(64, 209, 126, 0.9)';
          mid = 'rgba(64, 209, 126, 0.36)';
        }
      } else if (lens === 'turnout') {
        const t = p.turnout / 100;
        const r = Math.round(68 + t * 184);
        const g = Math.round(74 + t * 136);
        const b = Math.round(190 - t * 118);
        inner = `rgba(${r}, ${g}, ${b}, 0.92)`;
        mid = `rgba(${r}, ${g}, ${b}, 0.34)`;
      } else if (lens === 'logistics') {
        if (p.supplyStatus === 'cut') {
          inner = 'rgba(232, 76, 61, 0.92)';
          mid = 'rgba(232, 76, 61, 0.36)';
        } else if (p.supplyStatus === 'low') {
          inner = 'rgba(244, 200, 77, 0.88)';
          mid = 'rgba(244, 200, 77, 0.32)';
        } else {
          inner = 'rgba(124, 224, 168, 0.88)';
          mid = 'rgba(124, 224, 168, 0.3)';
        }
      } else if (snap.weather === 'monsoon') {
        inner = p.bonusType === 'defense' ? 'rgba(124, 224, 168, 0.82)' : 'rgba(92, 168, 240, 0.86)';
        mid = p.bonusType === 'defense' ? 'rgba(124, 224, 168, 0.25)' : 'rgba(92, 168, 240, 0.32)';
      } else if (snap.weather === 'heatwave') {
        inner = p.belt === 'terai' ? 'rgba(235, 114, 62, 0.88)' : 'rgba(244, 200, 77, 0.65)';
        mid = p.belt === 'terai' ? 'rgba(235, 114, 62, 0.34)' : 'rgba(244, 200, 77, 0.22)';
      } else {
        inner = 'rgba(244, 200, 77, 0.62)';
        mid = 'rgba(244, 200, 77, 0.2)';
      }

      const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, rad);
      grad.addColorStop(0, inner);
      grad.addColorStop(0.55, mid);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();

      const bObj = this.beaconVisuals.get(p.id);
      if (bObj) {
        const val = lens === 'turnout' ? p.turnout : lens === 'logistics' ? p.garrisonSupplies : p.sentiment;
        const hScale = 2.5 + (val / 100) * 14;
        bObj.mesh.scale.set(1, hScale, 1);
        bObj.mesh.position.y = groundHeightAt(p.x, p.z) + hScale / 2;
        bObj.mat.color.set(
          lens === 'sentiment'
            ? p.contested || p.sentiment < 38
              ? '#e84c3d'
              : p.sentiment < 62
              ? '#f4c84d'
              : '#40d17e'
            : lens === 'turnout'
            ? '#f4c84d'
            : lens === 'logistics'
            ? p.supplyStatus === 'cut'
              ? '#e84c3d'
              : p.supplyStatus === 'low'
              ? '#f4c84d'
              : '#7ce0a8'
            : '#6cb8ff'
        );
      }
    }

    if (lens === 'weather' || lens === 'turnout' || lens === 'logistics') {
      for (const b of snap.buildings) {
        if (b.progress < 1) continue;
        const tx = this.worldToHeatX(b.x);
        const ty = this.worldToHeatY(b.z);
        if (b.type === 'broadcast_tower') {
          ctx.strokeStyle = 'rgba(108, 184, 255, 0.85)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(tx, ty, 20, 0, Math.PI * 2);
          ctx.stroke();
        } else if (lens === 'logistics' && b.type === 'watch_post') {
          ctx.strokeStyle = 'rgba(108, 184, 255, 0.9)';
          ctx.setLineDash([4, 3]);
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(tx, ty, 26, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (lens === 'logistics' && b.type === 'sandbag_ring') {
          ctx.strokeStyle = 'rgba(76, 217, 123, 0.9)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(tx, ty, 9, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    this.heatTex.needsUpdate = true;
  }

  dispose(): void {
    this.heatTex.dispose();
    this.heatGeo.dispose();
    this.heatMat.dispose();
    this.beaconGeo.dispose();
    for (const bObj of this.beaconVisuals.values()) {
      bObj.mat.dispose();
    }
    this.beaconVisuals.clear();
  }
}
