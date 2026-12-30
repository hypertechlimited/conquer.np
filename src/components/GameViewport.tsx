import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { gameAudio } from '../game/audio';
import { BUILDING_DEFS, STORM_SHELTER_RADIUS } from '../game/config';
import { createFactionFlagTexture } from '../game/flags';
import {
  createBuildingModel,
  createPrayerFlagGarland,
  createProvinceHubModel,
  createResourceNodeModel,
  createSupplyConvoyModel,
  createSuspensionBridge,
  createTrenchSegmentModel,
  createUnitModel,
  disposeModelResources,
  setNightEmissiveIntensity,
  setUnitFireArcVolleyMode,
  type ConvoyVisualHandle,
  type ProvinceHubHandle,
  type UnitVisualHandle,
} from '../game/models';
import {
  BRIDGE_CROSSINGS,
  HUB_FLATS,
  PLAYABLE_HALF_D,
  PLAYABLE_HALF_W,
  TERRAIN_D,
  TERRAIN_W,
  groundHeightAt,
  isOnRiver,
} from '../game/terrainMath';
import { createProceduralTextures } from '../game/textures';
import type { BuildingType, CommandPayload, HeatmapLens, MatchSnapshot, ProvinceId } from '../game/types';

export interface SelectionSummary {
  unitIds: string[];
  buildingId: string | null;
  unitCounts: Record<string, number>;
  buildingType: BuildingType | null;
  hasVolunteers: boolean;
}

export interface CameraTargetRef {
  x: number;
  z: number;
}

export type CameraMode = 'free' | 'follow' | 'director';

interface GameViewportProps {
  mode: 'menu' | 'playing';
  snapshotRef: React.MutableRefObject<MatchSnapshot | null>;
  selfFactionId: string;
  buildMode: BuildingType | null;
  speechTargetMode: 's1' | 's2' | null;
  heatmapLens: HeatmapLens;
  cameraMode: CameraMode;
  paused: boolean;
  cameraJumpRef: React.MutableRefObject<CameraTargetRef | null>;
  onCommand: (cmd: CommandPayload) => void;
  onSelectionChange: (sel: SelectionSummary) => void;
  onCancelModes: () => void;
  onStepLocalSim?: (dt: number) => void;
  onProvinceLabels?: (
    labels: Array<{
      id: ProvinceId;
      name: string;
      capital: string;
      bonusLabel: string;
      seatsValue: number;
      ownerColor: string | null;
      ownerName: string | null;
      loyalty: number;
      sentiment: number;
      turnout: number;
      moodLabel: string;
      contested: boolean;
      stormEffect: 'none' | 'blizzard' | 'flash_flood';
      sheltered: boolean;
      garrisonSupplies: number;
      supplyStatus: 'full' | 'low' | 'cut';
      sx: number;
      sy: number;
      visible: boolean;
    }>
  ) => void;
  onCameraRect?: (rect: { x: number; z: number; spanX: number; spanZ: number }) => void;
  onSpottedLabels?: (
    labels: Array<{
      id: string;
      label: string;
      factionColor: string;
      sx: number;
      sy: number;
      visible: boolean;
    }>
  ) => void;
}

const _vec3 = new THREE.Vector3();
const _vec3b = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _color = new THREE.Color();

interface ActiveRingFx {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  life: number;
  maxScale: number;
}

interface ActiveConfetti {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
}

interface ActiveProjectileOrb {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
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

interface ActiveDustPuff {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vy: number;
  age: number;
  life: number;
}

interface UnitSpringState {
  tiltX: number;
  tiltZ: number;
  velX: number;
  velZ: number;
  squash: number;
}

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const GameViewport: React.FC<GameViewportProps> = ({
  mode,
  snapshotRef,
  selfFactionId,
  buildMode,
  speechTargetMode,
  heatmapLens,
  cameraMode,
  paused,
  cameraJumpRef,
  onCommand,
  onSelectionChange,
  onCancelModes,
  onStepLocalSim,
  onProvinceLabels,
  onCameraRect,
  onSpottedLabels,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);

  const propsRef = useRef({
    mode,
    selfFactionId,
    buildMode,
    speechTargetMode,
    heatmapLens,
    cameraMode,
    paused,
    onCommand,
    onSelectionChange,
    onCancelModes,
    onStepLocalSim,
    onProvinceLabels,
    onCameraRect,
    onSpottedLabels,
  });
  propsRef.current = {
    mode,
    selfFactionId,
    buildMode,
    speechTargetMode,
    heatmapLens,
    cameraMode,
    paused,
    onCommand,
    onSelectionChange,
    onCancelModes,
    onStepLocalSim,
    onProvinceLabels,
    onCameraRect,
    onSpottedLabels,
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xcde0ef);
    scene.fog = new THREE.FogExp2(0xcde0ef, 0.0056);

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.8, 320);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    let contextLost = false;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const onContextRestored = () => {
      contextLost = false;
      renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

    // Mandatory studio environment map on every device
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const textures = createProceduralTextures(renderer.capabilities.getMaxAnisotropy());

    // 3-Point Warm Golden-Hour / Cool Alpine Sky Rig
    const hemi = new THREE.HemisphereLight(0xd9eeff, 0x7b6a52, 0.92);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffe6bd, 2.05);
    sun.position.set(48, 72, 42);
    sun.castShadow = !isSoftwareGl;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 190;
    sun.shadow.camera.left = -74;
    sun.shadow.camera.right = 74;
    sun.shadow.camera.top = 56;
    sun.shadow.camera.bottom = -56;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    scene.add(sun);

    const rim = new THREE.DirectionalLight(0x8ec0f0, 0.65);
    rim.position.set(-55, 36, -52);
    scene.add(rim);

    // --- NEPAL 3D DIORAMA TERRAIN ---
    const segW = 128;
    const segD = 96;
    const terrainGeo = new THREE.PlaneGeometry(TERRAIN_W, TERRAIN_D, segW, segD);
    terrainGeo.rotateX(-Math.PI / 2);

    const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(posAttr.count * 3);
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const y = groundHeightAt(x, z);
      posAttr.setY(i, y);

      if (y > 9.4) {
        _color.setHex(0xf1f5f9); // Glacial snow caps
      } else if (y > 6.8) {
        _color.setHex(0x8f99a3).lerp(new THREE.Color(0xe6edf4), (y - 6.8) / 2.6);
      } else if (y > 4.4) {
        _color.setHex(0x6c7c63).lerp(new THREE.Color(0x8d8e8a), (y - 4.4) / 2.4);
      } else if (isOnRiver(x, z)) {
        _color.setHex(0x7ca2a8); // Sandy riverbed bank
      } else if (z > 13) {
        // Golden fertile Terai plains
        const patch = Math.sin(x * 0.21) * Math.cos(z * 0.23) * 0.06;
        _color.setHex(0x9cb35b).offsetHSL(patch * 0.2, patch * 0.4, patch * 0.5);
      } else {
        // Terraced emerald Pahad mid-hills
        const stepTint = ((Math.floor(y / 0.42) % 2) === 0 ? 0.04 : -0.025);
        _color.setHex(0x5f8f53).offsetHSL(0, 0, stepTint);
      }

      // Subtle warm dirt courtyard around Province Hubs
      for (let h = 0; h < HUB_FLATS.length; h++) {
        const d = Math.hypot(x - HUB_FLATS[h].x, z - HUB_FLATS[h].z);
        if (d < 8.6) {
          const blend = 1 - Math.max(0, Math.min(1, (d - 4.2) / 4.4));
          _color.lerp(new THREE.Color(0xcab596), blend * 0.72);
        }
      }

      colors[i * 3] = _color.r;
      colors[i * 3 + 1] = _color.g;
      colors[i * 3 + 2] = _color.b;
    }
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: textures.terrainGrain,
      normalMap: textures.terrainNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: textures.terrainRoughness,
      roughness: 0.94,
      metalness: 0.02,
    });
    terrainMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vTerrainWorldNormal;
varying vec3 vTerrainWorldPos;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
vTerrainWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vTerrainWorldNormal;
varying vec3 vTerrainWorldPos;`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
float slopeUp = clamp(vTerrainWorldNormal.y, 0.0, 1.0);
float cliffMask = smoothstep(0.84, 0.62, slopeUp);
vec3 cliffCol = vec3(0.42, 0.41, 0.40);
diffuseColor.rgb = mix(diffuseColor.rgb, cliffCol, cliffMask * 0.68);
float snowLedge = smoothstep(5.8, 8.6, vTerrainWorldPos.y) * smoothstep(0.68, 0.9, slopeUp);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.95, 0.98), snowLedge * 0.48);`
        );
    };
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    scene.add(terrainMesh);

    // --- TOGGLEABLE 3D VOTER SENTIMENT HEATMAP OVERLAY ---
    const heatCanvas = document.createElement('canvas');
    heatCanvas.width = 256;
    heatCanvas.height = 192;
    const heatCtx = heatCanvas.getContext('2d')!;
    const heatTex = new THREE.CanvasTexture(heatCanvas);
    heatTex.colorSpace = THREE.SRGBColorSpace;
    heatTex.minFilter = THREE.LinearFilter;
    heatTex.magFilter = THREE.LinearFilter;

    const heatGeo = terrainGeo.clone();
    const hPos = heatGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < hPos.count; i++) {
      hPos.setY(i, hPos.getY(i) + 0.16);
    }
    const heatMat = new THREE.MeshBasicMaterial({
      map: heatTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const heatMesh = new THREE.Mesh(heatGeo, heatMat);
    heatMesh.visible = false;
    scene.add(heatMesh);

    // 3D Sentiment Beacon Pillars above each Province Hub
    const beaconVisuals = new Map<string, { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }>();
    for (const h of HUB_FLATS) {
      const bMat = new THREE.MeshBasicMaterial({
        color: 0x4cd97b,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      });
      const bMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.55, 1, 14, 1, true), bMat);
      bMesh.position.set(h.x, groundHeightAt(h.x, h.z), h.z);
      bMesh.visible = false;
      scene.add(bMesh);
      beaconVisuals.set(h.id, { mesh: bMesh, mat: bMat });
    }

    // Dynamic Monsoon 3D Rain Particles
    const rainCount = 480;
    const rainPositions = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      rainPositions[i * 3] = (Math.random() - 0.5) * 140;
      rainPositions[i * 3 + 1] = Math.random() * 44;
      rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
    const rainMat = new THREE.PointsMaterial({
      color: 0xc2e2ff,
      size: 0.52,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    });
    const rainPoints = new THREE.Points(rainGeo, rainMat);
    rainPoints.visible = false;
    scene.add(rainPoints);

    // Swirling Blizzard 3D Snow Particles (Foxhole alpine grit)
    const snowCount = 520;
    const snowPositions = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      snowPositions[i * 3] = (Math.random() - 0.5) * 140;
      snowPositions[i * 3 + 1] = Math.random() * 44;
      snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
    const snowMat = new THREE.PointsMaterial({
      color: 0xeef6ff,
      size: 0.72,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    const snowPoints = new THREE.Points(snowGeo, snowMat);
    snowPoints.visible = false;
    scene.add(snowPoints);

    // Rolling Northern Storm Front Wall / Alpine Squall Mist
    const stormFrontGroup = new THREE.Group();
    const stormMistMat = new THREE.MeshBasicMaterial({
      color: 0x7c97ad,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const stormWallGeo = new THREE.PlaneGeometry(165, 28);
    const stormMistWall = new THREE.Mesh(stormWallGeo, stormMistMat);
    stormMistWall.position.set(0, 14, -46);
    stormFrontGroup.add(stormMistWall);
    const stormBandGeo = new THREE.PlaneGeometry(165, 20);
    const stormBandMesh = new THREE.Mesh(stormBandGeo, stormMistMat);
    stormBandMesh.position.set(0, 9, -28);
    stormFrontGroup.add(stormBandMesh);
    stormFrontGroup.visible = false;
    scene.add(stormFrontGroup);

    // Ground Storm Zone Tint Rings around each Province Hub (active blizzard / flash flood)
    const stormZoneRingGeo = new THREE.RingGeometry(11.6, 14.5, 48);
    const stormZoneVisuals = new Map<string, { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }>();
    for (const h of HUB_FLATS) {
      const szMat = new THREE.MeshBasicMaterial({
        color: 0x8fc9ff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });
      const szMesh = new THREE.Mesh(stormZoneRingGeo, szMat);
      szMesh.rotation.x = -Math.PI / 2;
      szMesh.position.set(h.x, groundHeightAt(h.x, h.z) + 0.24, h.z);
      szMesh.visible = false;
      scene.add(szMesh);
      stormZoneVisuals.set(h.id, { mesh: szMesh, mat: szMat });
    }

    // Dynamic Day-Night + Severe Himalayan Weather Palettes
    const skyClear = new THREE.Color(0xcde0ef);
    const skyDawn = new THREE.Color(0xe6b899);
    const skyDusk = new THREE.Color(0x524c6f);
    const skyNight = new THREE.Color(0x132032);
    const skyMonsoon = new THREE.Color(0x617688);
    const skyHeat = new THREE.Color(0xe6cfb1);
    const skyBlizzard = new THREE.Color(0x889dad);
    const skyFlood = new THREE.Color(0x4a6375);

    const sunClear = new THREE.Color(0xffe6bd);
    const sunDawn = new THREE.Color(0xffb57d);
    const sunNight = new THREE.Color(0x7ba4d8);
    const sunMonsoon = new THREE.Color(0xb0c7dc);
    const sunHeat = new THREE.Color(0xffcfa0);
    const sunBlizzard = new THREE.Color(0xcce2f5);
    const sunFlood = new THREE.Color(0x9bc0d9);

    const hemiSkyDay = new THREE.Color(0xd9eeff);
    const hemiGroundDay = new THREE.Color(0x7b6a52);
    const hemiSkyNight = new THREE.Color(0x304a6d);
    const hemiGroundNight = new THREE.Color(0x1e252e);

    const tmpTargetSky = new THREE.Color();
    const tmpTargetSun = new THREE.Color();
    const tmpHemiSky = new THREE.Color();
    const tmpHemiGround = new THREE.Color();

    let heatRedrawAccum = 0;
    let ambienceAccum = 0;
    let lightningFlash = 0;
    let nextLightningSec = 6 + Math.random() * 8;
    let curNightFactor = 0;

    function worldToHeatX(wx: number): number {
      return ((wx + TERRAIN_W / 2) / TERRAIN_W) * heatCanvas.width;
    }
    function worldToHeatY(wz: number): number {
      return ((wz + TERRAIN_D / 2) / TERRAIN_D) * heatCanvas.height;
    }

    function redrawHeatmap(snap: MatchSnapshot, lens: HeatmapLens): void {
      heatCtx.clearRect(0, 0, heatCanvas.width, heatCanvas.height);
      if (lens === 'off') return;

      // Subtle dark base scrim so glowing zones pop clearly on sunlit snow/grass
      heatCtx.fillStyle = lens === 'turnout' ? 'rgba(18, 22, 48, 0.42)' : 'rgba(17, 24, 32, 0.28)';
      heatCtx.fillRect(0, 0, heatCanvas.width, heatCanvas.height);

      for (const p of snap.provinces) {
        const cx = worldToHeatX(p.x);
        const cy = worldToHeatY(p.z);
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
        } else {
          // Weather & defense lens
          if (snap.weather === 'monsoon') {
            inner = p.bonusType === 'defense' ? 'rgba(124, 224, 168, 0.82)' : 'rgba(92, 168, 240, 0.86)';
            mid = p.bonusType === 'defense' ? 'rgba(124, 224, 168, 0.25)' : 'rgba(92, 168, 240, 0.32)';
          } else if (snap.weather === 'heatwave') {
            inner = p.belt === 'terai' ? 'rgba(235, 114, 62, 0.88)' : 'rgba(244, 200, 77, 0.65)';
            mid = p.belt === 'terai' ? 'rgba(235, 114, 62, 0.34)' : 'rgba(244, 200, 77, 0.22)';
          } else {
            inner = 'rgba(244, 200, 77, 0.62)';
            mid = 'rgba(244, 200, 77, 0.2)';
          }
        }

        const grad = heatCtx.createRadialGradient(cx, cy, 2, cx, cy, rad);
        grad.addColorStop(0, inner);
        grad.addColorStop(0.55, mid);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        heatCtx.fillStyle = grad;
        heatCtx.beginPath();
        heatCtx.arc(cx, cy, rad, 0, Math.PI * 2);
        heatCtx.fill();

        const bObj = beaconVisuals.get(p.id);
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

      // Overlay Broadcast Tower radio coverage rings, Watchpost Intel rings & Sandbag cover
      if (lens === 'weather' || lens === 'turnout' || lens === 'logistics') {
        for (const b of snap.buildings) {
          if (b.progress < 1) continue;
          const tx = worldToHeatX(b.x);
          const ty = worldToHeatY(b.z);
          if (b.type === 'broadcast_tower') {
            heatCtx.strokeStyle = 'rgba(108, 184, 255, 0.85)';
            heatCtx.lineWidth = 2;
            heatCtx.beginPath();
            heatCtx.arc(tx, ty, 20, 0, Math.PI * 2);
            heatCtx.stroke();
          } else if (lens === 'logistics' && b.type === 'watch_post') {
            heatCtx.strokeStyle = 'rgba(108, 184, 255, 0.9)';
            heatCtx.setLineDash([4, 3]);
            heatCtx.lineWidth = 1.6;
            heatCtx.beginPath();
            heatCtx.arc(tx, ty, 26, 0, Math.PI * 2);
            heatCtx.stroke();
            heatCtx.setLineDash([]);
          } else if (lens === 'logistics' && b.type === 'sandbag_ring') {
            heatCtx.strokeStyle = 'rgba(76, 217, 123, 0.9)';
            heatCtx.lineWidth = 2;
            heatCtx.beginPath();
            heatCtx.arc(tx, ty, 9, 0, Math.PI * 2);
            heatCtx.stroke();
          }
        }
      }

      heatTex.needsUpdate = true;
    }

    // Glossy mountain rivers surface plane
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x3f88b5,
      roughness: 0.16,
      metalness: 0.28,
      transparent: true,
      opacity: 0.88,
    });
    const waterPlane = new THREE.Mesh(new THREE.PlaneGeometry(TERRAIN_W, TERRAIN_D), waterMat);
    waterPlane.rotation.x = -Math.PI / 2;
    waterPlane.position.y = 0.56;
    waterPlane.receiveShadow = true;
    scene.add(waterPlane);

    // Suspension bridges across major river crossings
    const bridgeGroups: THREE.Group[] = [];
    for (const br of BRIDGE_CROSSINGS) {
      const mesh = createSuspensionBridge(br.length);
      mesh.position.set(br.x, 0.35, br.z);
      mesh.rotation.y = br.yaw;
      scene.add(mesh);
      bridgeGroups.push(mesh);
    }

    // Highway ribbon connecting East-West across mid-hills & Terai
    const roadPoints = [
      new THREE.Vector3(-42, groundHeightAt(-42, 7) + 0.08, 7),
      new THREE.Vector3(-29, groundHeightAt(-29, -13) + 0.08, -13),
      new THREE.Vector3(-7, groundHeightAt(-7, -5) + 0.08, -5),
      new THREE.Vector3(12, groundHeightAt(12, -1) + 0.08, -1),
      new THREE.Vector3(41, groundHeightAt(41, 9) + 0.08, 9),
    ];
    const roadCurve = new THREE.CatmullRomCurve3(roadPoints);
    const roadMat = new THREE.MeshStandardMaterial({
      map: textures.stoneRoad,
      roughness: 0.9,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const roadGeo = new THREE.TubeGeometry(roadCurve, 72, 0.72, 4, false);
    roadGeo.scale(1, 0.16, 1);
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.position.y = 0.72;
    scene.add(roadMesh);

    // Instanced Multi-Tier Himalayan Deodar Pines (3 layers per tree!) + Broadleaf Sal + Alpine Boulders
    const pineLowGeo = new THREE.ConeGeometry(1.08, 1.55, 7);
    pineLowGeo.translate(0, 1.25, 0);
    const pineMidGeo = new THREE.ConeGeometry(0.84, 1.45, 7);
    pineMidGeo.translate(0, 2.05, 0);
    const pineTopGeo = new THREE.ConeGeometry(0.56, 1.25, 7);
    pineTopGeo.translate(0, 2.82, 0);
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x3b6e49, roughness: 0.85, metalness: 0.02 });
    const pineTopMat = new THREE.MeshStandardMaterial({ color: 0x4b8054, roughness: 0.82, metalness: 0.02 });
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.24, 1.1, 6);
    trunkGeo.translate(0, 0.55, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3e2b, roughness: 0.92, metalness: 0.02 });

    const treePositions: Array<{ x: number; y: number; z: number; s: number }> = [];
    let seed = 4219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 250; i++) {
      const x = (rand() - 0.5) * 145;
      const z = (rand() - 0.5) * 96;
      const y = groundHeightAt(x, z);
      if (y > 6.8 || isOnRiver(x, z)) continue;
      const tooCloseHub = HUB_FLATS.some((h) => Math.hypot(x - h.x, z - h.z) < 9.8);
      if (tooCloseHub) continue;
      const insideStart =
        Math.hypot(x + 46, z - 22) < 10 ||
        Math.hypot(x - 45, z + 12) < 10 ||
        Math.hypot(x + 4, z - 24) < 10 ||
        Math.hypot(x - 38, z - 23) < 10;
      if (insideStart) continue;
      treePositions.push({ x, y, z, s: 0.72 + rand() * 0.55 });
    }

    const pineLowInst = new THREE.InstancedMesh(pineLowGeo, pineMat, treePositions.length);
    const pineMidInst = new THREE.InstancedMesh(pineMidGeo, pineMat, treePositions.length);
    const pineTopInst = new THREE.InstancedMesh(pineTopGeo, pineTopMat, treePositions.length);
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
    pineLowInst.castShadow = !isSoftwareGl;
    pineMidInst.castShadow = !isSoftwareGl;
    pineLowInst.receiveShadow = true;

    treePositions.forEach((t, i) => {
      const ry = rand() * Math.PI * 2;
      _euler.set(0, ry, 0);
      _quat.setFromEuler(_euler);
      const sy = t.s * (0.9 + rand() * 0.3);
      _vec3.set(t.x, t.y - 0.08, t.z);
      _vec3b.set(t.s, sy, t.s);
      _mat4.compose(_vec3, _quat, _vec3b);
      pineLowInst.setMatrixAt(i, _mat4);
      pineMidInst.setMatrixAt(i, _mat4);
      pineTopInst.setMatrixAt(i, _mat4);
      trunkInst.setMatrixAt(i, _mat4);

      _color.setHex(t.z > 12 ? 0x528246 : 0x2f5e42).offsetHSL((rand() - 0.5) * 0.04, 0, (rand() - 0.5) * 0.08);
      pineLowInst.setColorAt(i, _color);
      pineMidInst.setColorAt(i, _color);
      pineTopInst.setColorAt(i, _color.clone().offsetHSL(0, 0.02, 0.05));
    });
    for (const inst of [pineLowInst, pineMidInst, pineTopInst, trunkInst]) {
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      scene.add(inst);
    }

    // Instanced Alpine Boulders along ridges & riverbanks
    const boulderGeo = new THREE.DodecahedronGeometry(0.68, 0);
    const boulderMat = new THREE.MeshStandardMaterial({ color: 0x8a8780, roughness: 0.94, metalness: 0.04 });
    const boulderCount = 95;
    const boulderInst = new THREE.InstancedMesh(boulderGeo, boulderMat, boulderCount);
    boulderInst.castShadow = !isSoftwareGl;
    boulderInst.receiveShadow = true;
    for (let i = 0; i < boulderCount; i++) {
      const bx = (rand() - 0.5) * 140;
      const bz = (rand() - 0.5) * 90;
      const by = groundHeightAt(bx, bz);
      const s = 0.48 + rand() * 0.95;
      _euler.set(rand() * 1.4, rand() * Math.PI * 2, rand() * 1.4);
      _quat.setFromEuler(_euler);
      _vec3.set(bx, by + s * 0.14, bz);
      _vec3b.set(s * (0.85 + rand() * 0.55), s * 0.58, s * (0.85 + rand() * 0.5));
      _mat4.compose(_vec3, _quat, _vec3b);
      boulderInst.setMatrixAt(i, _mat4);
      _color.setHex(by > 5.8 ? 0x9aa4ad : 0x827d75).offsetHSL(0, 0, (rand() - 0.5) * 0.1);
      boulderInst.setColorAt(i, _color);
    }
    boulderInst.instanceMatrix.needsUpdate = true;
    if (boulderInst.instanceColor) boulderInst.instanceColor.needsUpdate = true;
    boulderInst.computeBoundingSphere();
    scene.add(boulderInst);

    // Instanced Alpine Grass Tufts (crossed-blade geometry + GPU wind sway uniform)
    const grassGeo = new THREE.BufferGeometry();
    const gPos = new Float32Array([
      // Blade A
      -0.28, 0, 0,  0.28, 0, 0,  0.12, 0.72, 0,
      -0.28, 0, 0,  0.12, 0.72, 0, -0.14, 0.68, 0,
      // Blade B (rotated ~60 deg)
      -0.14, 0, -0.24,  0.14, 0, 0.24,  0.07, 0.68, 0.12,
      -0.14, 0, -0.24,  0.07, 0.68, 0.12, -0.08, 0.64, -0.12,
      // Blade C (rotated ~-60 deg)
      -0.14, 0, 0.24,  0.14, 0, -0.24,  0.06, 0.62, -0.1,
      -0.14, 0, 0.24,  0.06, 0.62, -0.1, -0.07, 0.6, 0.11,
    ]);
    grassGeo.setAttribute('position', new THREE.BufferAttribute(gPos, 3));
    grassGeo.computeVertexNormals();
    const grassUniforms = { uTime: { value: 0 }, uWind: { value: 1.0 } };
    const grassMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    grassMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = grassUniforms.uTime;
      shader.uniforms.uWind = grassUniforms.uWind;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
uniform float uTime;
uniform float uWind;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
float tip = clamp(position.y / 0.72, 0.0, 1.0);
#ifdef USE_INSTANCING
float phase = instanceMatrix[3][0] * 0.35 + instanceMatrix[3][2] * 0.27;
#else
float phase = 0.0;
#endif
transformed.x += sin(uTime * 2.1 + phase) * 0.14 * tip * tip * uWind;
transformed.z += cos(uTime * 1.7 + phase * 1.3) * 0.08 * tip * tip * uWind;`
        );
    };
    const grassPositions: Array<{ x: number; y: number; z: number; s: number }> = [];
    for (let i = 0; i < 650 && grassPositions.length < 380; i++) {
      const gx = (rand() - 0.5) * 140;
      const gz = (rand() - 0.5) * 90;
      const gy = groundHeightAt(gx, gz);
      if (gy > 5.8 || gy < 0.7 || isOnRiver(gx, gz)) continue;
      if (HUB_FLATS.some((h) => Math.hypot(gx - h.x, gz - h.z) < 6.4)) continue;
      const slope = Math.abs(groundHeightAt(gx + 0.8, gz) - gy) + Math.abs(groundHeightAt(gx, gz + 0.8) - gy);
      if (slope > 0.85) continue;
      grassPositions.push({ x: gx, y: gy, z: gz, s: 0.75 + rand() * 0.85 });
    }
    const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, Math.max(1, grassPositions.length));
    grassInst.receiveShadow = true;
    grassPositions.forEach((g, i) => {
      _euler.set(0, rand() * Math.PI * 2, 0);
      _quat.setFromEuler(_euler);
      _vec3.set(g.x, g.y - 0.04, g.z);
      _vec3b.set(g.s, g.s * (0.85 + rand() * 0.45), g.s);
      _mat4.compose(_vec3, _quat, _vec3b);
      grassInst.setMatrixAt(i, _mat4);
      _color
        .setHex(g.z > 13 ? 0x99b34e : g.y > 4.2 ? 0x6f8b52 : 0x5c8f4c)
        .offsetHSL((rand() - 0.5) * 0.04, 0, (rand() - 0.5) * 0.08);
      grassInst.setColorAt(i, _color);
    });
    grassInst.instanceMatrix.needsUpdate = true;
    if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
    grassInst.computeBoundingSphere();
    scene.add(grassInst);

    // Swaying Himalayan Prayer Flag Garlands across mountain passes & bridge approaches
    const prayerPassCoords: Array<{ x: number; z: number; len: number; yaw: number }> = [
      { x: -18, z: -9, len: 8.5, yaw: 0.42 },
      { x: -35, z: -4, len: 7.8, yaw: -0.58 },
      { x: 2, z: -3, len: 8.2, yaw: 0.2 },
      { x: 26, z: 3, len: 8.4, yaw: -0.35 },
      { x: -11, z: 8, len: 7.4, yaw: 0.72 },
      { x: 16, z: 10, len: 7.6, yaw: -0.5 },
    ];
    const prayerFlagGarlands: Array<{ group: THREE.Group; strip: THREE.Mesh; phase: number; baseY: number }> = [];
    for (const pf of prayerPassCoords) {
      const garland = createPrayerFlagGarland(pf.len, textures);
      const gy = groundHeightAt(pf.x, pf.z);
      garland.group.position.set(pf.x, gy - 0.1, pf.z);
      garland.group.rotation.y = pf.yaw;
      scene.add(garland.group);
      prayerFlagGarlands.push({ ...garland, baseY: garland.strip.position.y });
    }

    // Drifting high Himalayan clouds
    const cloudGroup = new THREE.Group();
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.96,
      metalness: 0,
      transparent: true,
      opacity: 0.72,
    });
    for (let i = 0; i < 8; i++) {
      const c = new THREE.Group();
      for (let p = 0; p < 3; p++) {
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(3.5 + p * 0.8, 1), cloudMat);
        puff.scale.set(1.5, 0.45, 0.9);
        puff.position.set(p * 3.8 - 3.8, p % 2 === 0 ? 0 : 0.9, 0);
        c.add(puff);
      }
      c.position.set(-70 + i * 22, 18 + (i % 3) * 3.5, -42 - (i % 2) * 14);
      cloudGroup.add(c);
    }
    scene.add(cloudGroup);

    // Dynamic entity maps
    const hubVisuals = new Map<string, ProvinceHubHandle>();
    const nodeVisuals = new Map<string, THREE.Group>();
    const buildingVisuals = new Map<
      string,
      {
        group: THREE.Group;
        radar?: THREE.Object3D;
        reconCone?: THREE.Mesh;
        selectRing: THREE.Mesh;
        shelterAura?: THREE.Mesh;
        winMat: THREE.MeshStandardMaterial;
        type: BuildingType;
        tier: 1 | 2 | 3;
      }
    >();
    const trenchLinkVisuals = new Map<string, { group: THREE.Group; tier: 1 | 2 | 3; len: number }>();
    const unitVisuals = new Map<string, UnitVisualHandle>();
    const convoyVisuals = new Map<string, ConvoyVisualHandle>();
    const convoyRouteLines = new Map<string, THREE.Line>();
    const convoyEscortLines = new Map<string, THREE.Line>();
    const unitSprings = new Map<string, UnitSpringState>();
    const flagTextures = new Map<string, { key: string; tex: THREE.CanvasTexture }>();
    const seenFxIds = new Set<number>();
    const activeRings: ActiveRingFx[] = [];
    const activeConfetti: ActiveConfetti[] = [];
    const activeOrbs: ActiveProjectileOrb[] = [];
    const activeDust: ActiveDustPuff[] = [];
    let dustSpawnAccum = 0;

    // Shared small FX geometries (zero per-spawn geometry alloc)
    const sharedOrbGeo = new THREE.SphereGeometry(0.28, 8, 8);
    const sharedDustGeo = new THREE.DodecahedronGeometry(0.32, 0);

    // Build Ghost Preview & Speech Reticle
    const ghostGroup = new THREE.Group();
    const ghostMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.3, 1.8, 8),
      new THREE.MeshBasicMaterial({ color: 0x3ad17c, transparent: true, opacity: 0.45, wireframe: false })
    );
    ghostMesh.position.y = 0.9;
    ghostGroup.add(ghostMesh);
    ghostGroup.visible = false;
    scene.add(ghostGroup);

    const speechReticle = new THREE.Mesh(
      new THREE.RingGeometry(11.5, 12.6, 48),
      new THREE.MeshBasicMaterial({ color: 0xf4c84d, side: THREE.DoubleSide, transparent: true, opacity: 0.82 })
    );
    speechReticle.rotation.x = -Math.PI / 2;
    speechReticle.visible = false;
    scene.add(speechReticle);

    // Selection state held in refs (zero re-render thrashing)
    let selectedUnitIds = new Set<string>();
    let selectedBuildingId: string | null = null;

    // Camera RTS Rig + Trauma Shake + Director State
    const camState = {
      targetX: -28,
      targetZ: 12,
      curTargetX: -28,
      curTargetZ: 12,
      distance: 46,
      curDistance: 46,
      yaw: 0,
      curYaw: 0,
      pitch: 0.82,
      orbitAngle: 0,
      shakeTrauma: 0,
      directorTimer: 0,
      directorX: 0,
      directorZ: 0,
      directorDist: 36,
    };

    const keys: Record<string, boolean> = {};
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerGroundX = 0;
    let pointerGroundZ = 0;
    let isDraggingBox = false;
    let isPanning = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let lastPanX = 0;
    let lastPanY = 0;

    function screenToGround(clientX: number, clientY: number): THREE.Vector3 | null {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObject(terrainMesh, false);
      return hits.length > 0 ? hits[0].point : null;
    }

    function canPlaceBuildingAt(bt: BuildingType, x: number, z: number): boolean {
      const snap = snapshotRef.current;
      if (!snap) return false;
      const def = BUILDING_DEFS[bt];
      const self = snap.factions.find((f) => f.id === propsRef.current.selfFactionId);
      if (!self) return false;
      if (def.requiresPolicy && !self.policies.includes(def.requiresPolicy)) {
        return false;
      }
      const discountMult =
        self.constitutionalReform === 'federal_restructuring' &&
        (bt === 'storm_shelter' || bt === 'tv_studio')
          ? 0.7
          : 1;
      const reqFunds = Math.round(def.cost.funds * discountMult);
      const reqMat = Math.round(def.cost.materials * discountMult);
      const reqGw = Math.round(def.cost.goodwill * discountMult);
      if (
        self.resources.funds < reqFunds ||
        self.resources.materials < reqMat ||
        self.resources.goodwill < reqGw
      ) {
        return false;
      }
      for (const b of snap.buildings) {
        if (Math.hypot(x - b.x, z - b.z) < BUILDING_DEFS[b.type].radius + def.radius * 0.65) {
          return false;
        }
      }
      for (const p of snap.provinces) {
        if (Math.hypot(x - p.x, z - p.z) < 5.0 + def.radius) {
          return false;
        }
      }
      return true;
    }

    function emitSelection(): void {
      const snap = snapshotRef.current;
      const unitCounts: Record<string, number> = {};
      let hasVolunteers = false;
      const ids: string[] = [];
      if (snap) {
        for (const id of selectedUnitIds) {
          const u = snap.units.find((un) => un.id === id);
          if (!u) continue;
          ids.push(id);
          unitCounts[u.type] = (unitCounts[u.type] ?? 0) + 1;
          if (u.type === 'volunteer') hasVolunteers = true;
        }
      }
      const b = selectedBuildingId && snap ? snap.buildings.find((bl) => bl.id === selectedBuildingId) : null;
      propsRef.current.onSelectionChange({
        unitIds: ids,
        buildingId: b ? b.id : null,
        unitCounts,
        buildingType: b ? b.type : null,
        hasVolunteers,
      });
    }

    function spawnRingFx(x: number, z: number, colorHex: string, maxScale: number, life: number): void {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.0, 32), mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, groundHeightAt(x, z) + 0.35, z);
      scene.add(mesh);
      activeRings.push({ mesh, mat, age: 0, life, maxScale });
    }

    function spawnConfettiBurst(x: number, z: number, colorHex: string): void {
      const palette = [colorHex, '#f4c84d', '#f5f2eb', '#e86a42'];
      const baseY = groundHeightAt(x, z) + 2.8;
      for (let i = 0; i < 20; i++) {
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.22, 0.08),
          new THREE.MeshBasicMaterial({ color: palette[i % palette.length] })
        );
        mesh.position.set(x, baseY, z);
        scene.add(mesh);
        const angle = (i / 20) * Math.PI * 2 + Math.random() * 0.3;
        const speed = 2.8 + Math.random() * 4.2;
        activeConfetti.push({
          mesh,
          vx: Math.cos(angle) * speed,
          vy: 6.5 + Math.random() * 4.5,
          vz: Math.sin(angle) * speed,
          age: 0,
          life: 1.5 + Math.random() * 0.6,
        });
      }
    }

    function spawnProjectileOrb(
      sx: number,
      sz: number,
      tx: number,
      tz: number,
      colorHex: string
    ): void {
      if (activeOrbs.length > 48) return;
      const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.92 });
      const mesh = new THREE.Mesh(sharedOrbGeo, mat);
      const sy = groundHeightAt(sx, sz) + 1.45;
      const ty = groundHeightAt(tx, tz) + 1.25;
      mesh.position.set(sx, sy, sz);
      scene.add(mesh);
      const d = Math.hypot(tx - sx, tz - sz);
      activeOrbs.push({
        mesh,
        mat,
        sx,
        sy,
        sz,
        tx,
        ty,
        tz,
        arcH: Math.min(4.8, 1.4 + d * 0.22),
        age: 0,
        life: Math.max(0.24, Math.min(0.55, d * 0.042)),
      });
    }

    function spawnDustPuff(x: number, z: number, colorHex = 0xd8c8a8): void {
      if (activeDust.length > 42) return;
      const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.42, depthWrite: false });
      const mesh = new THREE.Mesh(sharedDustGeo, mat);
      mesh.position.set(x + (Math.random() - 0.5) * 0.5, groundHeightAt(x, z) + 0.22, z + (Math.random() - 0.5) * 0.5);
      mesh.scale.setScalar(0.55 + Math.random() * 0.4);
      scene.add(mesh);
      activeDust.push({ mesh, mat, vy: 0.9 + Math.random() * 0.7, age: 0, life: 0.55 + Math.random() * 0.35 });
    }

    function impulseUnitsNear(snap: MatchSnapshot, x: number, z: number, radius: number, strength: number): void {
      for (const u of snap.units) {
        const dx = u.x - x;
        const dz = u.z - z;
        const d = Math.hypot(dx, dz);
        if (d < radius) {
          let sp = unitSprings.get(u.id);
          if (!sp) {
            sp = { tiltX: 0, tiltZ: 0, velX: 0, velZ: 0, squash: 0 };
            unitSprings.set(u.id, sp);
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

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      keys[e.code] = true;
      if (e.code === 'Escape') {
        propsRef.current.onCancelModes();
      } else if (e.code === 'Space' && propsRef.current.mode === 'playing') {
        e.preventDefault();
        const snap = snapshotRef.current;
        if (snap) {
          const selfId = propsRef.current.selfFactionId;
          const hero = snap.units.find((u) => u.factionId === selfId && u.type === 'hero');
          const hq = snap.buildings.find((b) => b.factionId === selfId && b.type === 'hq');
          const target = hero ?? hq;
          if (target) {
            camState.targetX = target.x;
            camState.targetZ = target.z;
          }
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys[e.code] = false;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (propsRef.current.mode !== 'playing') return;
      const snap = snapshotRef.current;
      if (!snap) return;

      const hit = screenToGround(e.clientX, e.clientY);

      if (e.button === 1 || (e.button === 0 && e.shiftKey)) {
        isPanning = true;
        lastPanX = e.clientX;
        lastPanY = e.clientY;
        return;
      }

      if (e.button === 0) {
        if (propsRef.current.buildMode && hit) {
          const valid = canPlaceBuildingAt(propsRef.current.buildMode, hit.x, hit.z);
          propsRef.current.onCommand({
            kind: 'build',
            factionId: propsRef.current.selfFactionId,
            buildingType: propsRef.current.buildMode,
            x: hit.x,
            z: hit.z,
            builderIds: Array.from(selectedUnitIds),
          });
          if (valid) {
            gameAudio.playBuild();
            propsRef.current.onCancelModes();
          }
          return;
        }
        if (propsRef.current.speechTargetMode && hit) {
          propsRef.current.onCommand({
            kind: 'speech',
            factionId: propsRef.current.selfFactionId,
            slot: propsRef.current.speechTargetMode,
            x: hit.x,
            z: hit.z,
          });
          gameAudio.playSpeech();
          propsRef.current.onCancelModes();
          return;
        }

        isDraggingBox = true;
        dragStartX = e.clientX;
        dragStartY = e.clientY;
        return;
      }

      // Right-click context command
      if (e.button === 2 && hit) {
        if (propsRef.current.buildMode || propsRef.current.speechTargetMode) {
          propsRef.current.onCancelModes();
          return;
        }
        const selfId = propsRef.current.selfFactionId;

        if (selectedBuildingId && selectedUnitIds.size === 0) {
          propsRef.current.onCommand({
            kind: 'rally',
            factionId: selfId,
            buildingId: selectedBuildingId,
            x: hit.x,
            z: hit.z,
          });
          spawnRingFx(hit.x, hit.z, '#f4c84d', 2.4, 0.5);
          gameAudio.playOrder();
          return;
        }

        if (selectedUnitIds.size === 0) return;

        // Priority: rival unit -> rival building -> unfinished own building -> resource node -> ground move
        const rivalUnit = snap.units.find(
          (u) => u.factionId !== selfId && Math.hypot(u.x - hit.x, u.z - hit.z) < 2.2
        );
        if (rivalUnit) {
          propsRef.current.onCommand({
            kind: 'order',
            factionId: selfId,
            unitIds: Array.from(selectedUnitIds),
            action: 'debate',
            x: rivalUnit.x,
            z: rivalUnit.z,
            targetId: rivalUnit.id,
          });
          spawnRingFx(rivalUnit.x, rivalUnit.z, '#e86a42', 2.8, 0.55);
          gameAudio.playOrder();
          return;
        }

        const rivalBldg = snap.buildings.find(
          (b) => b.factionId !== selfId && Math.hypot(b.x - hit.x, b.z - hit.z) < BUILDING_DEFS[b.type].radius + 1.2
        );
        if (rivalBldg) {
          propsRef.current.onCommand({
            kind: 'order',
            factionId: selfId,
            unitIds: Array.from(selectedUnitIds),
            action: 'debate',
            x: rivalBldg.x,
            z: rivalBldg.z,
            targetId: rivalBldg.id,
          });
          spawnRingFx(rivalBldg.x, rivalBldg.z, '#e86a42', 3.4, 0.6);
          gameAudio.playOrder();
          return;
        }

        const unfin = snap.buildings.find(
          (b) => b.factionId === selfId && b.progress < 1 && Math.hypot(b.x - hit.x, b.z - hit.z) < 3.6
        );
        if (unfin) {
          propsRef.current.onCommand({
            kind: 'order',
            factionId: selfId,
            unitIds: Array.from(selectedUnitIds),
            action: 'build',
            x: unfin.x,
            z: unfin.z,
            targetId: unfin.id,
          });
          spawnRingFx(unfin.x, unfin.z, '#4cd97b', 3.0, 0.55);
          gameAudio.playBuild();
          return;
        }

        const friendlyConvoy = snap.convoys.find(
          (c) => c.factionId === selfId && Math.hypot(c.x - hit.x, c.z - hit.z) < 3.0
        );
        if (friendlyConvoy) {
          propsRef.current.onCommand({
            kind: 'order',
            factionId: selfId,
            unitIds: Array.from(selectedUnitIds),
            action: 'escort',
            x: friendlyConvoy.x,
            z: friendlyConvoy.z,
            targetId: friendlyConvoy.id,
          });
          spawnRingFx(friendlyConvoy.x, friendlyConvoy.z, '#7ce0a8', 3.0, 0.55);
          gameAudio.playOrder();
          return;
        }

        const node = snap.nodes.find((n) => n.remaining > 0 && Math.hypot(n.x - hit.x, n.z - hit.z) < 2.8);
        if (node) {
          propsRef.current.onCommand({
            kind: 'order',
            factionId: selfId,
            unitIds: Array.from(selectedUnitIds),
            action: 'gather',
            x: node.x,
            z: node.z,
            targetId: node.id,
          });
          spawnRingFx(node.x, node.z, '#d99527', 2.6, 0.55);
          gameAudio.playOrder();
          return;
        }

        propsRef.current.onCommand({
          kind: 'order',
          factionId: selfId,
          unitIds: Array.from(selectedUnitIds),
          action: 'move',
          x: hit.x,
          z: hit.z,
        });
        spawnRingFx(hit.x, hit.z, '#f5f2eb', 2.4, 0.45);
        gameAudio.playOrder();
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isPanning) {
        const dx = e.clientX - lastPanX;
        const dy = e.clientY - lastPanY;
        lastPanX = e.clientX;
        lastPanY = e.clientY;
        const factor = camState.curDistance * 0.0022;
        const cos = Math.cos(camState.curYaw);
        const sin = Math.sin(camState.curYaw);
        camState.targetX -= (dx * cos + dy * sin) * factor;
        camState.targetZ -= (-dx * sin + dy * cos) * factor;
      }

      if (isDraggingBox && boxRef.current) {
        const rect = renderer.domElement.getBoundingClientRect();
        const x0 = Math.min(dragStartX, e.clientX) - rect.left;
        const y0 = Math.min(dragStartY, e.clientY) - rect.top;
        const w = Math.abs(e.clientX - dragStartX);
        const h = Math.abs(e.clientY - dragStartY);
        if (w > 8 || h > 8) {
          boxRef.current.style.display = 'block';
          boxRef.current.style.left = `${x0}px`;
          boxRef.current.style.top = `${y0}px`;
          boxRef.current.style.width = `${w}px`;
          boxRef.current.style.height = `${h}px`;
        }
      }

      if (propsRef.current.buildMode || propsRef.current.speechTargetMode) {
        const hit = screenToGround(e.clientX, e.clientY);
        if (hit) {
          pointerGroundX = hit.x;
          pointerGroundZ = hit.z;
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (isPanning) {
        isPanning = false;
        return;
      }
      if (!isDraggingBox) return;
      isDraggingBox = false;
      if (boxRef.current) boxRef.current.style.display = 'none';

      const snap = snapshotRef.current;
      if (!snap) return;
      const selfId = propsRef.current.selfFactionId;
      const rect = renderer.domElement.getBoundingClientRect();
      const dx = Math.abs(e.clientX - dragStartX);
      const dy = Math.abs(e.clientY - dragStartY);

      selectedUnitIds = new Set();
      selectedBuildingId = null;

      if (dx > 8 || dy > 8) {
        // Screen-space marquee box selection
        const minX = Math.min(dragStartX, e.clientX) - rect.left;
        const maxX = Math.max(dragStartX, e.clientX) - rect.left;
        const minY = Math.min(dragStartY, e.clientY) - rect.top;
        const maxY = Math.max(dragStartY, e.clientY) - rect.top;
        for (const u of snap.units) {
          if (u.factionId !== selfId) continue;
          _vec3.set(u.x, groundHeightAt(u.x, u.z) + 0.8, u.z).project(camera);
          const sx = (_vec3.x * 0.5 + 0.5) * rect.width;
          const sy = (-_vec3.y * 0.5 + 0.5) * rect.height;
          if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) {
            selectedUnitIds.add(u.id);
          }
        }
      } else {
        const hit = screenToGround(e.clientX, e.clientY);
        if (hit) {
          const pickedUnit = snap.units
            .filter((u) => u.factionId === selfId && Math.hypot(u.x - hit.x, u.z - hit.z) < 2.2)
            .sort((a, b) => Math.hypot(a.x - hit.x, a.z - hit.z) - Math.hypot(b.x - hit.x, b.z - hit.z))[0];
          if (pickedUnit) {
            selectedUnitIds.add(pickedUnit.id);
          } else {
            const pickedBldg = snap.buildings.find(
              (b) => b.factionId === selfId && Math.hypot(b.x - hit.x, b.z - hit.z) < BUILDING_DEFS[b.type].radius + 1.1
            );
            if (pickedBldg) {
              selectedBuildingId = pickedBldg.id;
            }
          }
        }
      }
      emitSelection();
    };

    const onWheel = (e: WheelEvent) => {
      if (propsRef.current.mode !== 'playing') return;
      e.preventDefault();
      camState.distance = Math.max(20, Math.min(82, camState.distance + e.deltaY * 0.032));
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });
    renderer.domElement.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const onResize = () => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Build initial Province Hubs
    for (const h of HUB_FLATS) {
      const hub = createProvinceHubModel(textures);
      hub.group.position.set(h.x, groundHeightAt(h.x, h.z), h.z);
      scene.add(hub.group);
      hubVisuals.set(h.id, hub);
    }

    // Main loop with Software-WebGL pacing
    let frameId = 0;
    let lastTime = performance.now();
    let labelAccum = 0;
    let lastMatchId: string | null = null;
    let hasCenteredOnStart = false;
    let disposed = false;

    function clearDynamicEntities(): void {
      for (const [, g] of nodeVisuals.entries()) {
        scene.remove(g);
        disposeModelResources(g);
      }
      nodeVisuals.clear();
      for (const [, bv] of buildingVisuals.entries()) {
        scene.remove(bv.group);
        disposeModelResources(bv.group);
      }
      buildingVisuals.clear();
      for (const [, tv] of trenchLinkVisuals.entries()) {
        scene.remove(tv.group);
        disposeModelResources(tv.group);
      }
      trenchLinkVisuals.clear();
      for (const [, uv] of unitVisuals.entries()) {
        scene.remove(uv.group);
        disposeModelResources(uv.group);
      }
      unitVisuals.clear();
      for (const [, cv] of convoyVisuals.entries()) {
        scene.remove(cv.group);
        disposeModelResources(cv.group);
      }
      convoyVisuals.clear();
      for (const [, line] of convoyRouteLines.entries()) {
        scene.remove(line);
        line.geometry.dispose();
        (line.material as THREE.Material).dispose();
      }
      convoyRouteLines.clear();
      for (const [, line] of convoyEscortLines.entries()) {
        scene.remove(line);
        line.geometry.dispose();
        (line.material as THREE.Material).dispose();
      }
      convoyEscortLines.clear();
      unitSprings.clear();
      for (const o of activeOrbs) {
        scene.remove(o.mesh);
        o.mat.dispose();
      }
      activeOrbs.length = 0;
      for (const d of activeDust) {
        scene.remove(d.mesh);
        d.mat.dispose();
      }
      activeDust.length = 0;
      seenFxIds.clear();
      selectedUnitIds.clear();
      selectedBuildingId = null;
      hasCenteredOnStart = false;
      for (const [, entry] of flagTextures.entries()) {
        entry.tex.dispose();
      }
      flagTextures.clear();
    }

    function getFactionFlagTex(fac?: MatchSnapshot['factions'][number] | null): THREE.CanvasTexture | undefined {
      if (!fac?.flagDesign) return undefined;
      const d = fac.flagDesign;
      const key = `${d.primaryHex}|${d.accentHex}|${d.pattern}|${d.symbol}`;
      const existing = flagTextures.get(fac.id);
      if (existing && existing.key === key) return existing.tex;
      if (existing) existing.tex.dispose();
      const tex = createFactionFlagTexture(d);
      flagTextures.set(fac.id, { key, tex });
      return tex;
    }

    function afterDraw(cb: () => void): void {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync && gl.getSyncParameter ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync && gl.deleteSync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function syncVisuals(snap: MatchSnapshot, dt: number, elapsed: number): void {
      if (snap.matchId !== lastMatchId) {
        clearDynamicEntities();
        lastMatchId = snap.matchId;
      }
      const selfId = propsRef.current.selfFactionId;

      if (!hasCenteredOnStart && propsRef.current.mode === 'playing') {
        const hq = snap.buildings.find((b) => b.factionId === selfId && b.type === 'hq');
        if (hq) {
          camState.targetX = hq.x;
          camState.targetZ = hq.z;
          camState.curTargetX = hq.x;
          camState.curTargetZ = hq.z;
          camState.distance = 40;
          hasCenteredOnStart = true;
        }
      }

      // Sync Resource Nodes
      for (const n of snap.nodes) {
        let g = nodeVisuals.get(n.id);
        if (!g) {
          g = createResourceNodeModel(n.type, textures);
          g.position.set(n.x, groundHeightAt(n.x, n.z), n.z);
          scene.add(g);
          nodeVisuals.set(n.id, g);
        }
        const scale = Math.max(0.28, n.remaining / n.maxAmount);
        g.scale.set(scale, scale, scale);
        g.visible = n.remaining > 0;
      }

      // Sync Province Hubs
      for (const p of snap.provinces) {
        const hv = hubVisuals.get(p.id);
        if (!hv) continue;
        const capFac = p.capturingFactionId ? snap.factions.find((f) => f.id === p.capturingFactionId) : null;
        const ownFac = p.ownerFactionId ? snap.factions.find((f) => f.id === p.ownerFactionId) : null;
        const displayFac = ownFac ?? capFac;
        const col = displayFac?.colorHex ?? '#9aa6b2';
        const customTex = getFactionFlagTex(displayFac) ?? null;
        if (hv.flagMat.map !== customTex) {
          hv.flagMat.map = customTex;
          hv.flagMat.needsUpdate = true;
        }
        hv.flagMat.color.set(customTex ? '#ffffff' : col);
        hv.trimMat.color.set(col);
        hv.ringMat.color.set(col);
        hv.haloMat.color.set(p.contested ? '#f4c84d' : col);
        hv.haloMat.opacity = p.contested ? 0.55 : ownFac ? 0.34 : 0.2;

        // Flag height climbs smoothly with loyalty + dynamic storm wind physics
        const severeWeather = snap.weather === 'blizzard' || snap.weather === 'flash_flood';
        const windSpeed = severeWeather ? 9.5 : snap.weather === 'monsoon' ? 6.8 : snap.weather === 'heatwave' ? 1.8 : 2.8;
        const windAmp = severeWeather ? 0.42 : snap.weather === 'monsoon' ? 0.34 : 0.12;
        const targetY = 1.9 + (p.loyalty / 100) * 2.5;
        hv.flagMesh.position.y = THREE.MathUtils.damp(hv.flagMesh.position.y, targetY, 5, dt);
        hv.flagMesh.rotation.y = Math.sin(elapsed * windSpeed + p.x) * windAmp;
        hv.flagMesh.rotation.z = Math.sin(elapsed * windSpeed * 0.7 + p.z) * (windAmp * 0.35);

        // Warm lit windows during dusk/night/storms
        hv.winMat.emissiveIntensity = 0.25 + curNightFactor * 1.45 + (severeWeather ? 0.35 : 0);

        // Active storm zone ground ring around affected mountain/valley hubs
        const szObj = stormZoneVisuals.get(p.id);
        if (szObj) {
          if (p.stormEffect !== 'none') {
            szObj.mesh.visible = true;
            szObj.mat.color.setHex(p.stormEffect === 'blizzard' ? 0xc2e4ff : 0x3f95d6);
            szObj.mat.opacity = 0.26 + Math.sin(elapsed * 3.2 + p.x) * 0.12;
            const pulse = 0.96 + Math.sin(elapsed * 2.0 + p.z) * 0.04;
            szObj.mesh.scale.set(pulse, pulse, 1);
          } else {
            szObj.mesh.visible = false;
          }
        }
      }

      // Sync Buildings
      const stormActiveOrForecast =
        snap.weather === 'blizzard' ||
        snap.weather === 'flash_flood' ||
        Boolean(snap.weatherForecast);
      const activeBIds = new Set<string>();
      for (const b of snap.buildings) {
        activeBIds.add(b.id);
        let bv = buildingVisuals.get(b.id);
        if (bv && bv.tier !== b.tier) {
          scene.remove(bv.group);
          disposeModelResources(bv.group);
          buildingVisuals.delete(b.id);
          bv = undefined;
        }
        if (!bv) {
          const fac = snap.factions.find((f) => f.id === b.factionId);
          const created = createBuildingModel(
            b.type,
            fac?.colorHex ?? '#999',
            textures,
            getFactionFlagTex(fac),
            b.tier
          );
          created.group.position.set(b.x, groundHeightAt(b.x, b.z), b.z);
          scene.add(created.group);
          bv = { ...created, type: b.type, tier: b.tier };
          buildingVisuals.set(b.id, bv);
        }
        const buildScale = 0.25 + b.progress * 0.75;
        bv.group.scale.y = buildScale;
        bv.selectRing.visible = selectedBuildingId === b.id;
        bv.winMat.emissiveIntensity = 0.25 + curNightFactor * 1.65 + (stormActiveOrForecast ? 0.28 : 0);
        if (bv.shelterAura) {
          const mat = bv.shelterAura.material as THREE.MeshBasicMaterial;
          const highlighted =
            stormActiveOrForecast ||
            selectedBuildingId === b.id ||
            propsRef.current.heatmapLens === 'logistics' ||
            bv.type === 'sandbag_ring' ||
            (propsRef.current.buildMode === 'watch_post' && bv.type === 'broadcast_tower');
          const baseOp =
            bv.type === 'sandbag_ring' ? 0.22 : bv.type === 'watch_post' ? 0.14 : 0.1;
          mat.opacity = b.progress < 1 ? 0.06 : highlighted ? Math.max(baseOp, 0.24 + Math.sin(elapsed * 2.6) * 0.07) : baseOp;
          bv.shelterAura.visible = b.progress >= 0.4;
        }
        if (bv.reconCone) {
          bv.reconCone.visible = b.progress >= 1;
          bv.reconCone.rotation.y = b.reconYaw;
        }
        if (bv.radar) {
          bv.radar.rotation.y += dt * (bv.type === 'tv_studio' ? 1.6 : bv.type === 'watch_post' ? 1.35 : 1.1);
        }
      }
      let selectionDirty = false;
      for (const [id, bv] of buildingVisuals.entries()) {
        if (!activeBIds.has(id)) {
          scene.remove(bv.group);
          disposeModelResources(bv.group);
          buildingVisuals.delete(id);
          if (selectedBuildingId === id) {
            selectedBuildingId = null;
            selectionDirty = true;
          }
        }
      }

      // Sync Linked Trench Segments bridging nearby friendly sandbag_ring bunkers
      const activeTIds = new Set<string>();
      for (const link of snap.trenchLinks) {
        activeTIds.add(link.id);
        const dx = link.bx - link.ax;
        const dz = link.bz - link.az;
        const len = Math.hypot(dx, dz);
        let tv = trenchLinkVisuals.get(link.id);
        if (tv && (tv.tier !== link.tier || Math.abs(tv.len - len) > 0.25)) {
          scene.remove(tv.group);
          disposeModelResources(tv.group);
          trenchLinkVisuals.delete(link.id);
          tv = undefined;
        }
        if (!tv) {
          const fac = snap.factions.find((f) => f.id === link.factionId);
          const group = createTrenchSegmentModel(len, link.tier, fac?.colorHex ?? '#999', textures);
          const mx = (link.ax + link.bx) * 0.5;
          const mz = (link.az + link.bz) * 0.5;
          const yA = groundHeightAt(link.ax, link.az);
          const yB = groundHeightAt(link.bx, link.bz);
          group.position.set(mx, (yA + yB) * 0.5, mz);
          group.rotation.y = Math.atan2(dx, dz);
          group.rotation.x = Math.atan2(yA - yB, Math.max(0.5, len));
          scene.add(group);
          tv = { group, tier: link.tier, len };
          trenchLinkVisuals.set(link.id, tv);
        }
      }
      for (const [id, tv] of trenchLinkVisuals.entries()) {
        if (!activeTIds.has(id)) {
          scene.remove(tv.group);
          disposeModelResources(tv.group);
          trenchLinkVisuals.delete(id);
        }
      }

      // Sync Units
      const activeUIds = new Set<string>();
      for (const u of snap.units) {
        activeUIds.add(u.id);
        let uv = unitVisuals.get(u.id);
        if (!uv) {
          const fac = snap.factions.find((f) => f.id === u.factionId);
          uv = createUnitModel(u.type, fac?.colorHex ?? '#999', textures, getFactionFlagTex(fac));
          uv.group.position.set(u.x, groundHeightAt(u.x, u.z), u.z);
          scene.add(uv.group);
          unitVisuals.set(u.id, uv);
        }
        const ty = groundHeightAt(u.x, u.z);
        uv.group.position.x = THREE.MathUtils.damp(uv.group.position.x, u.x, 12, dt);
        uv.group.position.z = THREE.MathUtils.damp(uv.group.position.z, u.z, 12, dt);
        uv.group.position.y = THREE.MathUtils.damp(uv.group.position.y, ty, 12, dt);

        const moving = Math.hypot(u.vx, u.vz) > 0.2;
        const crouching = u.inCover || u.suppression >= 55;
        uv.body.rotation.y = u.yaw;
        uv.body.position.y = (moving ? Math.abs(Math.sin(elapsed * 11 + u.x)) * 0.14 : 0) + (crouching ? -0.2 : 0);

        // Articulated limb animations: walk stride, rally arm-wave / drum beat, and crouch posture
        if (uv.limbs) {
          const l = uv.limbs;
          const phase = u.id.charCodeAt(u.id.length - 1) * 0.9;
          let targetLL = 0;
          let targetRL = 0;
          let targetLA = 0;
          let targetRA = 0;
          let targetTorsoX = 0;
          let targetHeadX = 0;

          if (crouching) {
            targetLL = -0.52;
            targetRL = 0.52;
            targetTorsoX = 0.26;
            targetHeadX = -0.2;
          }
          if (moving) {
            const swing = Math.sin(elapsed * 12 + phase) * 0.62;
            targetLL += swing;
            targetRL -= swing;
            targetLA = -swing * 0.55;
            targetRA = swing * 0.45;
            targetHeadX += Math.sin(elapsed * 6 + phase) * 0.05;
          } else if (u.state === 'debating') {
            if (u.type === 'musician') {
              targetLA = -0.85 + Math.sin(elapsed * 15 + phase) * 0.35;
              targetRA = -0.85 - Math.sin(elapsed * 15 + phase) * 0.35;
            } else {
              targetRA = -1.55 + Math.sin(elapsed * 9 + phase) * 0.35;
              targetLA = -0.35 + Math.cos(elapsed * 5 + phase) * 0.15;
              targetHeadX -= 0.1;
            }
          }

          l.leftLeg.rotation.x = THREE.MathUtils.damp(l.leftLeg.rotation.x, targetLL, 12, dt);
          l.rightLeg.rotation.x = THREE.MathUtils.damp(l.rightLeg.rotation.x, targetRL, 12, dt);
          l.leftArm.rotation.x = THREE.MathUtils.damp(l.leftArm.rotation.x, targetLA, 12, dt);
          l.rightArm.rotation.x = THREE.MathUtils.damp(l.rightArm.rotation.x, targetRA, 12, dt);
          l.torso.rotation.x = THREE.MathUtils.damp(l.torso.rotation.x, targetTorsoX, 10, dt);
          l.head.rotation.x = THREE.MathUtils.damp(l.head.rotation.x, targetHeadX, 10, dt);
        }

        // Terrain slope normal tilt + spring wobble/squash hit physics
        const hR = groundHeightAt(u.x + 0.65, u.z);
        const hL = groundHeightAt(u.x - 0.65, u.z);
        const hF = groundHeightAt(u.x, u.z + 0.65);
        const hB = groundHeightAt(u.x, u.z - 0.65);
        const slopeStrength = u.type === 'jeep' ? 0.85 : 0.45;
        const slopeX = Math.atan2(hB - hF, 1.3) * slopeStrength;
        const slopeZ = Math.atan2(hL - hR, 1.3) * slopeStrength;

        let sp = unitSprings.get(u.id);
        if (!sp) {
          sp = { tiltX: 0, tiltZ: 0, velX: 0, velZ: 0, squash: 0 };
          unitSprings.set(u.id, sp);
        }
        sp.velX += (-sp.tiltX * 95 - sp.velX * 9.5) * dt;
        sp.velZ += (-sp.tiltZ * 95 - sp.velZ * 9.5) * dt;
        sp.tiltX += sp.velX * dt;
        sp.tiltZ += sp.velZ * dt;
        sp.squash = Math.max(0, sp.squash - dt * 1.9);

        uv.body.rotation.x = slopeX + sp.tiltX;
        uv.body.rotation.z = slopeZ + sp.tiltZ;
        const sy = 1 - sp.squash;
        const sxz = 1 + sp.squash * 0.5;
        uv.body.scale.set(sxz, sy, sxz);

        // Jeep headlight cones turn on at dusk, night, monsoon, blizzard, or flash flood
        if (uv.headlightCones) {
          uv.headlightCones.visible =
            curNightFactor > 0.24 ||
            snap.weather === 'monsoon' ||
            snap.weather === 'blizzard' ||
            snap.weather === 'flash_flood';
        }

        // Visual frost shiver when halted by blizzard or flash flood
        if (u.weatherHalted && !u.sheltered) {
          uv.body.position.x = Math.sin(elapsed * 26 + u.z) * 0.08;
        } else {
          uv.body.position.x = 0;
        }

        // Jeep dust puffs & monsoon/blizzard spray trails
        if (moving && u.type === 'jeep' && dustSpawnAccum > 0.14) {
          const puffCol =
            snap.weather === 'blizzard'
              ? 0xe8f4ff
              : snap.weather === 'monsoon' || snap.weather === 'flash_flood'
              ? 0x9ac6e8
              : 0xd8c8a8;
          spawnDustPuff(u.x, u.z, puffCol);
        }

        uv.selectRing.visible = selectedUnitIds.has(u.id);
        if (uv.fireArc) {
          const showArc = u.inTrenchNetwork && u.type !== 'volunteer' && u.state !== 'retreating';
          uv.fireArc.visible = showArc;
          if (showArc) {
            uv.fireArc.rotation.y = u.fireArcYaw;
            setUnitFireArcVolleyMode(uv.fireArc, u.trenchVolleyCount >= 2);
          }
        }
        if (u.suppression >= 40) {
          uv.statusRing.visible = true;
          (uv.statusRing.material as THREE.MeshBasicMaterial).color.setHex(
            u.suppression >= 75 ? 0xe84c3d : 0xf4c84d
          );
          (uv.statusRing.material as THREE.MeshBasicMaterial).opacity =
            0.55 + Math.sin(elapsed * 8 + u.x) * 0.22;
        } else if (u.inCover) {
          uv.statusRing.visible = true;
          (uv.statusRing.material as THREE.MeshBasicMaterial).color.setHex(0x4cd97b);
          (uv.statusRing.material as THREE.MeshBasicMaterial).opacity = 0.72;
        } else {
          uv.statusRing.visible = false;
        }
        const ratio = Math.max(0.05, Math.min(1, u.morale / u.maxMorale));
        uv.moraleBarFill.scale.x = ratio;
        uv.moraleBarBg.quaternion.copy(camera.quaternion);
        uv.moraleBarFill.quaternion.copy(camera.quaternion);
        (uv.moraleBarFill.material as THREE.MeshBasicMaterial).color.setHex(
          u.weatherHalted && !u.sheltered
            ? 0x8fd0ff
            : u.state === 'retreating'
            ? 0xe05252
            : ratio > 0.55
            ? 0x4cd97b
            : 0xf4c84d
        );
      }

      // Live escort tether lines linking escorting units to their assigned supply convoy
      const activeEscortIds = new Set<string>();
      for (const u of snap.units) {
        if (!u.escortConvoyId) continue;
        const targetConvoy = snap.convoys.find((c) => c.id === u.escortConvoyId);
        if (!targetConvoy) continue;
        activeEscortIds.add(u.id);
        let eline = convoyEscortLines.get(u.id);
        const uy = groundHeightAt(u.x, u.z) + 0.5;
        const cy = groundHeightAt(targetConvoy.x, targetConvoy.z) + 0.85;
        if (!eline) {
          const geo = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(u.x, uy, u.z),
            new THREE.Vector3(targetConvoy.x, cy, targetConvoy.z),
          ]);
          const mat = new THREE.LineBasicMaterial({ color: 0x7ce0a8, transparent: true, opacity: 0.55 });
          eline = new THREE.Line(geo, mat);
          scene.add(eline);
          convoyEscortLines.set(u.id, eline);
        } else {
          const attr = eline.geometry.attributes.position as THREE.BufferAttribute;
          attr.setXYZ(0, u.x, uy, u.z);
          attr.setXYZ(1, targetConvoy.x, cy, targetConvoy.z);
          attr.needsUpdate = true;
        }
      }
      for (const [id, line] of convoyEscortLines.entries()) {
        if (!activeEscortIds.has(id)) {
          scene.remove(line);
          line.geometry.dispose();
          (line.material as THREE.Material).dispose();
          convoyEscortLines.delete(id);
        }
      }

      // Sync Automated Supply Convoy Trucks linking hubs to frontline provinces
      const activeCIds = new Set<string>();
      for (const c of snap.convoys) {
        activeCIds.add(c.id);
        let cv = convoyVisuals.get(c.id);
        if (!cv) {
          const fac = snap.factions.find((f) => f.id === c.factionId);
          cv = createSupplyConvoyModel(fac?.colorHex ?? '#c99b4a', c.cargoType, textures);
          cv.group.position.set(c.x, groundHeightAt(c.x, c.z), c.z);
          scene.add(cv.group);
          convoyVisuals.set(c.id, cv);
        }
        const cy = groundHeightAt(c.x, c.z);
        cv.group.position.x = THREE.MathUtils.damp(cv.group.position.x, c.x, 10, dt);
        cv.group.position.z = THREE.MathUtils.damp(cv.group.position.z, c.z, 10, dt);
        cv.group.position.y = THREE.MathUtils.damp(cv.group.position.y, cy, 10, dt);
        cv.body.rotation.y = c.yaw;
        const chR = groundHeightAt(c.x + 0.85, c.z);
        const chL = groundHeightAt(c.x - 0.85, c.z);
        const chF = groundHeightAt(c.x, c.z + 0.85);
        const chB = groundHeightAt(c.x, c.z - 0.85);
        cv.body.rotation.x = Math.atan2(chB - chF, 1.7) * 0.72 + (c.brokenDown ? 0.08 : 0);
        cv.body.rotation.z = Math.atan2(chL - chR, 1.7) * 0.72 + (c.brokenDown ? -0.1 : 0);
        cv.body.position.y = c.stalled ? 0 : Math.abs(Math.sin(elapsed * 9.5 + c.x)) * 0.08;
        cv.headlightCones.visible =
          !c.brokenDown &&
          (curNightFactor > 0.2 ||
            snap.weather === 'monsoon' ||
            snap.weather === 'blizzard' ||
            snap.weather === 'flash_flood');
        const bMat = cv.beaconMesh.material as THREE.MeshStandardMaterial;
        const bHex = c.brokenDown
          ? Math.sin(elapsed * 14) > 0
            ? 0xff3b30
            : 0x440808
          : c.stalled
          ? Math.sin(elapsed * 10) > 0
            ? 0xff9b33
            : 0x552a08
          : 0xf4c84d;
        bMat.color.setHex(bHex);
        bMat.emissive.setHex(bHex);
        if (c.brokenDown && dustSpawnAccum > 0.14) {
          spawnDustPuff(c.x, c.z, 0x3a4048);
        } else if (!c.stalled && dustSpawnAccum > 0.14) {
          spawnDustPuff(
            c.x,
            c.z,
            snap.weather === 'blizzard' ? 0xe6f2ff : snap.weather === 'flash_flood' ? 0x8bb6d4 : 0xd2c2a2
          );
        }

        // Live 3D Supply Route Line connecting depot -> convoy -> destination hub
        const fromB = snap.buildings.find((b) => b.id === c.fromBuildingId);
        const destP = snap.provinces.find((p) => p.id === c.targetProvinceId);
        if (fromB && destP) {
          let line = convoyRouteLines.get(c.id);
          if (!line) {
            const pts = [
              new THREE.Vector3(fromB.x, groundHeightAt(fromB.x, fromB.z) + 0.55, fromB.z),
              new THREE.Vector3(c.x, cy + 0.55, c.z),
              new THREE.Vector3(destP.x, groundHeightAt(destP.x, destP.z) + 0.55, destP.z),
            ];
            const lGeo = new THREE.BufferGeometry().setFromPoints(pts);
            const lMat = new THREE.LineBasicMaterial({
              color: 0x7ce0a8,
              transparent: true,
              opacity: 0.48,
            });
            line = new THREE.Line(lGeo, lMat);
            scene.add(line);
            convoyRouteLines.set(c.id, line);
          } else {
            const lPos = line.geometry.attributes.position as THREE.BufferAttribute;
            lPos.setXYZ(1, c.x, cy + 0.55, c.z);
            lPos.needsUpdate = true;
          }
          const lMat = line.material as THREE.LineBasicMaterial;
          const showRoute =
            propsRef.current.heatmapLens === 'logistics' ||
            c.brokenDown ||
            c.intercepted ||
            c.stalled;
          line.visible = showRoute || c.factionId === selfId;
          lMat.color.setHex(
            c.brokenDown ? 0xff453a : c.intercepted ? 0xff9f0a : c.stalled ? 0xf4c84d : 0x7ce0a8
          );
          lMat.opacity = showRoute ? 0.72 : 0.24;
        }
      }
      for (const [id, cv] of convoyVisuals.entries()) {
        if (!activeCIds.has(id)) {
          scene.remove(cv.group);
          disposeModelResources(cv.group);
          convoyVisuals.delete(id);
        }
      }
      for (const [id, line] of convoyRouteLines.entries()) {
        if (!activeCIds.has(id)) {
          scene.remove(line);
          line.geometry.dispose();
          (line.material as THREE.Material).dispose();
          convoyRouteLines.delete(id);
        }
      }

      if (dustSpawnAccum > 0.14) dustSpawnAccum = 0;

      for (const [id, uv] of unitVisuals.entries()) {
        if (!activeUIds.has(id)) {
          scene.remove(uv.group);
          disposeModelResources(uv.group);
          unitVisuals.delete(id);
          unitSprings.delete(id);
          if (selectedUnitIds.delete(id)) {
            selectionDirty = true;
          }
        }
      }
      if (selectionDirty) {
        emitSelection();
      }

      // Consume new FX events (with projectile arcs, shockwaves & camera shake!)
      for (const ev of snap.events) {
        if (seenFxIds.has(ev.id)) continue;
        seenFxIds.add(ev.id);
        if (ev.type === 'megaphone') {
          spawnRingFx(ev.x, ev.z, ev.colorHex, 3.2, 0.48);
          if (ev.targetX !== undefined && ev.targetZ !== undefined) {
            spawnProjectileOrb(ev.x, ev.z, ev.targetX, ev.targetZ, ev.colorHex);
            impulseUnitsNear(snap, ev.targetX, ev.targetZ, 2.2, 2.8);
          }
          if (ev.factionId === selfId) gameAudio.playMegaphoneBlip();
        } else if (ev.type === 'suppressive_volley') {
          spawnRingFx(ev.x, ev.z, '#f4c84d', 4.8, 0.56);
          if (ev.targetX !== undefined && ev.targetZ !== undefined) {
            spawnProjectileOrb(ev.x, ev.z, ev.targetX, ev.targetZ, '#f4c84d');
            spawnProjectileOrb(ev.x + 0.3, ev.z - 0.3, ev.targetX, ev.targetZ, '#7ce0a8');
            impulseUnitsNear(snap, ev.targetX, ev.targetZ, 2.8, 4.2);
          }
          if (ev.factionId === selfId) gameAudio.playMegaphoneBlip();
        } else if (ev.type === 'speech') {
          spawnRingFx(ev.x, ev.z, ev.colorHex, ev.radius ?? 14, 1.15);
          spawnConfettiBurst(ev.x, ev.z, ev.colorHex);
          impulseUnitsNear(snap, ev.x, ev.z, ev.radius ?? 14, 6.2);
          camState.shakeTrauma = Math.min(1, camState.shakeTrauma + 0.36);
          if (propsRef.current.cameraMode === 'director') {
            camState.directorX = ev.x;
            camState.directorZ = ev.z;
            camState.directorDist = 33;
            camState.directorTimer = 4.5;
          }
          gameAudio.playSpeech();
        } else if (ev.type === 'capture') {
          spawnRingFx(ev.x, ev.z, ev.colorHex, 12, 1.4);
          spawnConfettiBurst(ev.x, ev.z, ev.colorHex);
          camState.shakeTrauma = Math.min(1, camState.shakeTrauma + 0.52);
          if (propsRef.current.cameraMode === 'director') {
            camState.directorX = ev.x;
            camState.directorZ = ev.z;
            camState.directorDist = 31;
            camState.directorTimer = 5.5;
          }
          gameAudio.playCapture();
        } else if (ev.type === 'build_complete') {
          spawnRingFx(ev.x, ev.z, '#4cd97b', 4.5, 0.8);
          spawnDustPuff(ev.x, ev.z, 0xe8dcc2);
          gameAudio.playBuild();
        } else if (ev.type === 'fortify_complete') {
          spawnRingFx(ev.x, ev.z, '#f4c84d', 6.5, 1.0);
          spawnDustPuff(ev.x, ev.z, 0xf5e6be);
          gameAudio.playBuild();
        } else if (ev.type === 'policy_complete') {
          spawnRingFx(ev.x, ev.z, '#6cb8ff', 13, 1.3);
          spawnConfettiBurst(ev.x, ev.z, '#6cb8ff');
          camState.shakeTrauma = Math.min(1, camState.shakeTrauma + 0.22);
          gameAudio.playCapture();
        } else if (ev.type === 'broadcast_wave') {
          spawnRingFx(ev.x, ev.z, ev.colorHex, ev.radius ?? 15, 1.65);
          spawnRingFx(ev.x, ev.z, '#ff5c5c', (ev.radius ?? 15) * 0.65, 1.1);
          if (ev.factionId === selfId) gameAudio.playBroadcastSweep();
        } else if (ev.type === 'reform_ratified') {
          spawnRingFx(ev.x, ev.z, '#f4c84d', 18, 1.8);
          spawnConfettiBurst(ev.x, ev.z, ev.colorHex);
          camState.shakeTrauma = Math.min(1, camState.shakeTrauma + 0.45);
          gameAudio.playReformRatified();
        } else if (ev.type === 'referendum_vote') {
          spawnRingFx(ev.x, ev.z, ev.colorHex, ev.radius ?? 12, 1.1);
          gameAudio.playReferendumVote();
        } else if (ev.type === 'referendum_failed') {
          spawnRingFx(ev.x, ev.z, '#e84c3d', 14, 1.3);
          gameAudio.playReferendumFailed();
        } else if (ev.type === 'storm_warning') {
          spawnRingFx(ev.x, ev.z, '#a8d8ff', STORM_SHELTER_RADIUS, 1.6);
          gameAudio.playStormWarning();
        } else if (ev.type === 'convoy_delivered') {
          spawnRingFx(ev.x, ev.z, '#7ce0a8', 4.6, 0.75);
        } else if (ev.type === 'convoy_breakdown') {
          spawnRingFx(ev.x, ev.z, '#ff3b30', 7.5, 1.2);
          spawnDustPuff(ev.x, ev.z, 0x2b3036);
          if (ev.factionId === selfId) gameAudio.playConvoyBreakdown();
        } else if (ev.type === 'convoy_repaired') {
          spawnRingFx(ev.x, ev.z, '#7ce0a8', 5.5, 0.8);
          if (ev.factionId === selfId) gameAudio.playConvoyRepaired();
        } else if (ev.type === 'ping') {
          spawnRingFx(ev.x, ev.z, ev.colorHex, 5.5, 1.2);
        }
      }
    }

    function tick(): void {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const elapsed = now / 1000;

      dustSpawnAccum += dt;

      // Advance single-player local sim if wired & not paused
      if (propsRef.current.mode === 'playing' && !propsRef.current.paused && propsRef.current.onStepLocalSim) {
        propsRef.current.onStepLocalSim(dt);
      }

      // Animate drifting clouds, alpine grass wind uniform, and swaying prayer flags
      for (let i = 0; i < cloudGroup.children.length; i++) {
        const cl = cloudGroup.children[i];
        cl.position.x += dt * (0.45 + (i % 3) * 0.22);
        if (cl.position.x > 88) cl.position.x = -88;
      }
      const curWeather = snapshotRef.current?.weather ?? 'clear';
      const windMult =
        curWeather === 'blizzard' || curWeather === 'flash_flood'
          ? 2.2
          : curWeather === 'monsoon'
          ? 1.65
          : curWeather === 'heatwave'
          ? 0.6
          : 1.0;
      grassUniforms.uTime.value = elapsed;
      grassUniforms.uWind.value = windMult;
      for (const pf of prayerFlagGarlands) {
        pf.strip.rotation.x = Math.sin(elapsed * (2.6 * windMult) + pf.phase) * (0.14 * windMult);
        pf.strip.position.y = pf.baseY + Math.cos(elapsed * 1.9 + pf.phase) * 0.04;
      }

      // Camera jump request from minimap / province click
      if (cameraJumpRef.current) {
        camState.targetX = cameraJumpRef.current.x;
        camState.targetZ = cameraJumpRef.current.z;
        cameraJumpRef.current = null;
      }

      if (propsRef.current.mode === 'menu') {
        camState.orbitAngle += dt * 0.12;
        camState.curTargetX = 2;
        camState.curTargetZ = 2;
        camera.position.set(
          Math.sin(camState.orbitAngle) * 28 + 2,
          36,
          Math.cos(camState.orbitAngle) * 14 + 54
        );
        camera.lookAt(0, 2, -2);
        hasCenteredOnStart = false;
      } else {
        const cMode = propsRef.current.cameraMode;
        const liveSnap = snapshotRef.current;

        if (cMode === 'follow' && liveSnap) {
          const selfId = propsRef.current.selfFactionId;
          const hero = liveSnap.units.find((u) => u.factionId === selfId && u.type === 'hero');
          const hq = liveSnap.buildings.find((b) => b.factionId === selfId && b.type === 'hq');
          const anchor = hero ?? hq;
          if (anchor) {
            camState.targetX = anchor.x;
            camState.targetZ = anchor.z;
            camState.distance = 32;
          }
        } else if (cMode === 'director' && liveSnap) {
          camState.directorTimer -= dt;
          if (camState.directorTimer <= 0) {
            const contested = liveSnap.provinces
              .filter((p) => p.contested)
              .sort((a, b) => b.turnout - a.turnout)[0];
            const highTurnout = [...liveSnap.provinces].sort((a, b) => b.turnout - a.turnout)[0];
            const pick = contested ?? highTurnout;
            if (pick) {
              camState.directorX = pick.x;
              camState.directorZ = pick.z;
              camState.directorDist = contested ? 32 : 39;
            }
            camState.directorTimer = 6.5;
          }
          camState.targetX = camState.directorX;
          camState.targetZ = camState.directorZ;
          camState.distance = camState.directorDist;
          camState.yaw += dt * 0.14; // Cinematic slow sweep
        } else {
          const panSpeed = camState.curDistance * 0.9 * dt;
          const cos = Math.cos(camState.curYaw);
          const sin = Math.sin(camState.curYaw);
          if (keys['KeyW'] || keys['ArrowUp']) {
            camState.targetX -= sin * panSpeed;
            camState.targetZ -= cos * panSpeed;
          }
          if (keys['KeyS'] || keys['ArrowDown']) {
            camState.targetX += sin * panSpeed;
            camState.targetZ += cos * panSpeed;
          }
          if (keys['KeyA'] || keys['ArrowLeft']) {
            camState.targetX -= cos * panSpeed;
            camState.targetZ += sin * panSpeed;
          }
          if (keys['KeyD'] || keys['ArrowRight']) {
            camState.targetX += cos * panSpeed;
            camState.targetZ -= sin * panSpeed;
          }
          if (keys['KeyQ']) camState.yaw += dt * 1.4;
          if (keys['KeyE']) camState.yaw -= dt * 1.4;
        }

        camState.targetX = Math.max(-PLAYABLE_HALF_W, Math.min(PLAYABLE_HALF_W, camState.targetX));
        camState.targetZ = Math.max(-PLAYABLE_HALF_D, Math.min(PLAYABLE_HALF_D, camState.targetZ));

        camState.curTargetX = THREE.MathUtils.damp(camState.curTargetX, camState.targetX, 7, dt);
        camState.curTargetZ = THREE.MathUtils.damp(camState.curTargetZ, camState.targetZ, 7, dt);
        camState.curDistance = THREE.MathUtils.damp(camState.curDistance, camState.distance, 6, dt);
        camState.curYaw = THREE.MathUtils.damp(camState.curYaw, camState.yaw, 7, dt);

        // Trauma-based micro camera shake
        camState.shakeTrauma = Math.max(0, camState.shakeTrauma - dt * 1.45);
        const shakeAmt = camState.shakeTrauma * camState.shakeTrauma * 1.15;
        const shakeX = (Math.random() - 0.5) * 2 * shakeAmt;
        const shakeY = (Math.random() - 0.5) * 1.4 * shakeAmt;

        const horiz = Math.cos(camState.pitch) * camState.curDistance;
        const vert = Math.sin(camState.pitch) * camState.curDistance;
        camera.position.set(
          camState.curTargetX + Math.sin(camState.curYaw) * horiz + shakeX,
          vert + groundHeightAt(camState.curTargetX, camState.curTargetZ) + shakeY,
          camState.curTargetZ + Math.cos(camState.curYaw) * horiz
        );
        camera.lookAt(camState.curTargetX, groundHeightAt(camState.curTargetX, camState.curTargetZ), camState.curTargetZ);
      }

      // Placement previews with live red/green clearance + affordability validation
      ghostGroup.visible = Boolean(propsRef.current.buildMode);
      if (propsRef.current.buildMode) {
        const bDef = BUILDING_DEFS[propsRef.current.buildMode];
        const s = Math.max(0.7, bDef.radius / 2.2);
        ghostMesh.scale.set(s, 1, s);
        const valid = canPlaceBuildingAt(propsRef.current.buildMode, pointerGroundX, pointerGroundZ);
        (ghostMesh.material as THREE.MeshBasicMaterial).color.setHex(valid ? 0x3ad17c : 0xe84c3d);
        ghostGroup.position.set(pointerGroundX, groundHeightAt(pointerGroundX, pointerGroundZ), pointerGroundZ);
      }
      speechReticle.visible = Boolean(propsRef.current.speechTargetMode);
      if (propsRef.current.speechTargetMode) {
        speechReticle.position.set(pointerGroundX, groundHeightAt(pointerGroundX, pointerGroundZ) + 0.35, pointerGroundZ);
      }

      const snap = snapshotRef.current;
      if (snap) {
        // Compute Dynamic Day-Night Cycle (0=midnight, 0.25=dawn, 0.5=noon, 0.75=dusk)
        const phase = snap.dayTimePhase ?? 0.35;
        const sunElev = Math.sin((phase - 0.25) * Math.PI * 2); // -1..1
        const nightFactor = THREE.MathUtils.clamp((0.18 - sunElev) / 0.65, 0, 1);
        curNightFactor = nightFactor;
        const twilightFactor = THREE.MathUtils.clamp(1 - Math.abs(sunElev) / 0.32, 0, 1);

        // Animate directional sunlight arc across the Himalayas
        const sunAngle = (phase - 0.25) * Math.PI * 2;
        const arcR = 82;
        sun.position.set(
          Math.cos(sunAngle) * arcR,
          Math.max(18, Math.sin(sunAngle) * 74 + 14),
          38 - Math.cos(sunAngle) * 18
        );

        // Blend sky/sun for Day-Night cycle
        tmpTargetSky.copy(skyClear);
        tmpTargetSun.copy(sunClear);
        if (sunElev >= 0) {
          tmpTargetSky.lerp(phase < 0.5 ? skyDawn : skyDusk, twilightFactor * 0.62);
          tmpTargetSun.lerp(sunDawn, twilightFactor * 0.58);
        } else {
          tmpTargetSky.lerp(phase < 0.5 ? skyDawn : skyDusk, twilightFactor * 0.5);
          tmpTargetSky.lerp(skyNight, nightFactor);
          tmpTargetSun.lerp(sunNight, nightFactor);
        }

        // Layer Himalayan Weather mood over Day-Night base
        let weatherFogDensity = 0.0058 + nightFactor * 0.0024;
        let baseSunInt = THREE.MathUtils.lerp(2.1, 0.42, nightFactor);
        if (snap.weather === 'monsoon') {
          tmpTargetSky.lerp(skyMonsoon, 0.72);
          tmpTargetSun.lerp(sunMonsoon, 0.7);
          weatherFogDensity = 0.0088 + nightFactor * 0.0022;
          baseSunInt *= 0.62;
        } else if (snap.weather === 'heatwave') {
          tmpTargetSky.lerp(skyHeat, 0.55);
          tmpTargetSun.lerp(sunHeat, 0.55);
          weatherFogDensity = 0.0066 + nightFactor * 0.0018;
          baseSunInt *= 1.12;
        } else if (snap.weather === 'blizzard') {
          tmpTargetSky.lerp(skyBlizzard, 0.78);
          tmpTargetSun.lerp(sunBlizzard, 0.75);
          weatherFogDensity = 0.011 + nightFactor * 0.002;
          baseSunInt *= 0.65;
        } else if (snap.weather === 'flash_flood') {
          tmpTargetSky.lerp(skyFlood, 0.78);
          tmpTargetSun.lerp(sunFlood, 0.75);
          weatherFogDensity = 0.0102 + nightFactor * 0.002;
          baseSunInt *= 0.54;
        }

        // Lightning flash pulse during severe storms
        const hasThunder =
          snap.weather === 'monsoon' || snap.weather === 'blizzard' || snap.weather === 'flash_flood';
        if (hasThunder) {
          nextLightningSec -= dt;
          if (nextLightningSec <= 0) {
            lightningFlash = 1.0;
            nextLightningSec = snap.weather === 'monsoon' ? 9 + Math.random() * 10 : 6 + Math.random() * 8;
            if (propsRef.current.mode === 'playing') {
              gameAudio.playThunder();
            }
          }
        }
        lightningFlash = Math.max(0, lightningFlash - dt * 3.8);
        if (lightningFlash > 0.05) {
          tmpTargetSky.lerp(sunBlizzard, lightningFlash * 0.55);
        }

        (scene.background as THREE.Color).lerp(tmpTargetSky, Math.min(1, dt * 1.1));
        (scene.fog as THREE.FogExp2).color.copy(scene.background as THREE.Color);
        (scene.fog as THREE.FogExp2).density = THREE.MathUtils.damp(
          (scene.fog as THREE.FogExp2).density,
          weatherFogDensity,
          1.2,
          dt
        );
        sun.color.lerp(tmpTargetSun, Math.min(1, dt * 1.0));
        sun.intensity = THREE.MathUtils.damp(
          sun.intensity,
          baseSunInt + lightningFlash * 2.4,
          lightningFlash > 0.1 ? 18 : 1.4,
          dt
        );
        tmpHemiSky.copy(hemiSkyDay).lerp(hemiSkyNight, nightFactor);
        tmpHemiGround.copy(hemiGroundDay).lerp(hemiGroundNight, nightFactor);
        hemi.color.lerp(tmpHemiSky, Math.min(1, dt * 1.0));
        hemi.groundColor.lerp(tmpHemiGround, Math.min(1, dt * 1.0));
        hemi.intensity = THREE.MathUtils.damp(
          hemi.intensity,
          THREE.MathUtils.lerp(0.92, 0.42, nightFactor) + lightningFlash * 0.9,
          1.6,
          dt
        );
        rim.intensity = THREE.MathUtils.damp(
          rim.intensity,
          THREE.MathUtils.lerp(0.62, 0.92, nightFactor),
          1.4,
          dt
        );
        setNightEmissiveIntensity(nightFactor);

        // Throttled ambient mountain wind / rain audio loop
        ambienceAccum += dt;
        if (ambienceAccum > 0.25) {
          ambienceAccum = 0;
          if (propsRef.current.mode === 'playing') {
            gameAudio.updateAmbience(snap.weather, nightFactor);
          }
        }

        syncVisuals(snap, dt, elapsed);

        // Rain particles (monsoon & flash_flood)
        rainPoints.visible = snap.weather === 'monsoon' || snap.weather === 'flash_flood';
        if (rainPoints.visible) {
          const speedY = snap.weather === 'flash_flood' ? 48 : 36;
          const driftX = snap.weather === 'flash_flood' ? 12 : 5;
          rainMat.opacity = snap.weather === 'flash_flood' ? 0.85 : 0.68;
          const rAttr = rainGeo.attributes.position as THREE.BufferAttribute;
          for (let i = 0; i < rainCount; i++) {
            let ry = rAttr.getY(i) - dt * speedY;
            let rx = rAttr.getX(i) + dt * driftX;
            if (ry < 0) {
              ry = 40 + Math.random() * 8;
              rx = (Math.random() - 0.5) * 140;
            }
            rAttr.setXY(i, rx, ry);
          }
          rAttr.needsUpdate = true;
        }

        // Swirling Blizzard Snow Particles (full storm or light advance flurries during forecast)
        const showSnow =
          snap.weather === 'blizzard' || snap.weatherForecast?.type === 'blizzard';
        snowPoints.visible = showSnow;
        if (showSnow) {
          const heavy = snap.weather === 'blizzard';
          snowMat.opacity = heavy ? 0.88 : 0.42;
          const sAttr = snowGeo.attributes.position as THREE.BufferAttribute;
          for (let i = 0; i < snowCount; i++) {
            let sx = sAttr.getX(i) + dt * (heavy ? 18 : 7);
            let sy = sAttr.getY(i) - dt * (heavy ? 11 : 4.5);
            let sz = sAttr.getZ(i) + Math.sin(elapsed * 2.2 + i) * dt * (heavy ? 3.8 : 1.2);
            if (sy < 0 || sx > 72) {
              sy = 34 + Math.random() * 12;
              sx = -70 + Math.random() * 110;
              sz = (Math.random() - 0.5) * 90;
            }
            sAttr.setXYZ(i, sx, sy, sz);
          }
          sAttr.needsUpdate = true;
        }

        // Rolling Northern Storm Front Mist during forecast or active severe weather
        const stormForecast = snap.weatherForecast;
        const activeSevere = snap.weather === 'blizzard' || snap.weather === 'flash_flood';
        stormFrontGroup.visible = Boolean(stormForecast || activeSevere);
        if (stormFrontGroup.visible) {
          const frontApproach = activeSevere
            ? 1
            : stormForecast
            ? 1 - stormForecast.etaSec / Math.max(1, stormForecast.totalSec)
            : 0;
          stormMistMat.color.setHex(
            (stormForecast?.type === 'flash_flood' || snap.weather === 'flash_flood') ? 0x4b6e87 : 0xa6c4db
          );
          stormMistMat.opacity = THREE.MathUtils.damp(
            stormMistMat.opacity,
            activeSevere ? 0.34 : 0.1 + frontApproach * 0.24,
            1.6,
            dt
          );
          stormFrontGroup.position.z = THREE.MathUtils.lerp(-14, 18, frontApproach);
          stormFrontGroup.position.x = Math.sin(elapsed * 0.35) * 6;
        }

        // Toggleable 3D Sentiment Heatmap Overlay
        const lens = propsRef.current.heatmapLens;
        const showHeat = propsRef.current.mode === 'playing' && lens !== 'off';
        heatMesh.visible = showHeat;
        for (const [, bObj] of beaconVisuals.entries()) {
          bObj.mesh.visible = showHeat;
        }
        if (showHeat) {
          heatRedrawAccum += dt;
          if (heatRedrawAccum > 0.16) {
            heatRedrawAccum = 0;
            redrawHeatmap(snap, lens);
          }
        }
      } else {
        rainPoints.visible = false;
        snowPoints.visible = false;
        stormFrontGroup.visible = false;
        for (const [, szObj] of stormZoneVisuals.entries()) {
          szObj.mesh.visible = false;
        }
        heatMesh.visible = false;
        for (const [, bObj] of beaconVisuals.entries()) {
          bObj.mesh.visible = false;
        }
        if (lastMatchId !== null) {
          clearDynamicEntities();
          lastMatchId = null;
        }
      }

      // Update expanding ring FX
      for (let i = activeRings.length - 1; i >= 0; i--) {
        const fx = activeRings[i];
        fx.age += dt;
        const t = fx.age / fx.life;
        if (t >= 1) {
          scene.remove(fx.mesh);
          fx.mesh.geometry.dispose();
          fx.mat.dispose();
          activeRings.splice(i, 1);
          continue;
        }
        const s = 0.6 + t * fx.maxScale;
        fx.mesh.scale.set(s, s, 1);
        fx.mat.opacity = (1 - t) * 0.85;
      }

      // Update confetti burst FX with terrain floor bounce physics
      for (let i = activeConfetti.length - 1; i >= 0; i--) {
        const c = activeConfetti[i];
        c.age += dt;
        if (c.age >= c.life) {
          scene.remove(c.mesh);
          c.mesh.geometry.dispose();
          (c.mesh.material as THREE.Material).dispose();
          activeConfetti.splice(i, 1);
          continue;
        }
        c.vy -= 14 * dt;
        c.mesh.position.x += c.vx * dt;
        c.mesh.position.y += c.vy * dt;
        c.mesh.position.z += c.vz * dt;
        const floorY = groundHeightAt(c.mesh.position.x, c.mesh.position.z) + 0.14;
        if (c.mesh.position.y < floorY) {
          c.mesh.position.y = floorY;
          c.vy = Math.abs(c.vy) * 0.42;
          c.vx *= 0.72;
          c.vz *= 0.72;
        }
        c.mesh.rotation.x += dt * 7;
        c.mesh.rotation.z += dt * 5;
      }

      // Update parabolic debate/speech projectile orbs
      for (let i = activeOrbs.length - 1; i >= 0; i--) {
        const o = activeOrbs[i];
        o.age += dt;
        const t = o.age / o.life;
        if (t >= 1) {
          scene.remove(o.mesh);
          o.mat.dispose();
          activeOrbs.splice(i, 1);
          continue;
        }
        const x = THREE.MathUtils.lerp(o.sx, o.tx, t);
        const z = THREE.MathUtils.lerp(o.sz, o.tz, t);
        const y = THREE.MathUtils.lerp(o.sy, o.ty, t) + Math.sin(t * Math.PI) * o.arcH;
        o.mesh.position.set(x, y, z);
        o.mesh.scale.setScalar(0.85 + Math.sin(t * Math.PI) * 0.65);
        o.mat.opacity = 1 - t * 0.4;
      }

      // Update Jeep / rally dust puffs
      for (let i = activeDust.length - 1; i >= 0; i--) {
        const d = activeDust[i];
        d.age += dt;
        const t = d.age / d.life;
        if (t >= 1) {
          scene.remove(d.mesh);
          d.mat.dispose();
          activeDust.splice(i, 1);
          continue;
        }
        d.mesh.position.y += d.vy * dt;
        d.mesh.scale.multiplyScalar(1 + dt * 1.4);
        d.mat.opacity = (1 - t) * 0.36;
      }

      if (!contextLost) {
        renderer.render(scene, camera);
      }

      // Throttled DOM label projection (~15 Hz)
      labelAccum += dt;
      if (labelAccum > 0.066 && snap && propsRef.current.onProvinceLabels) {
        labelAccum = 0;
        const rectW = renderer.domElement.clientWidth;
        const rectH = renderer.domElement.clientHeight;
        const labels = snap.provinces.map((p) => {
          _vec3.set(p.x, groundHeightAt(p.x, p.z) + 6.4, p.z).project(camera);
          const visible = _vec3.z < 1 && _vec3.x >= -1.05 && _vec3.x <= 1.05 && _vec3.y >= -1.05 && _vec3.y <= 1.05;
          const ownFac = p.ownerFactionId ? snap.factions.find((f) => f.id === p.ownerFactionId) : null;
          return {
            id: p.id,
            name: p.name,
            capital: p.capital,
            bonusLabel: p.bonusLabel,
            seatsValue: p.seatsValue,
            ownerColor: ownFac?.colorHex ?? null,
            ownerName: ownFac?.name ?? null,
            loyalty: p.loyalty,
            sentiment: p.sentiment,
            turnout: p.turnout,
            moodLabel: p.moodLabel,
            contested: p.contested,
            stormEffect: p.stormEffect,
            sheltered: p.sheltered,
            garrisonSupplies: p.garrisonSupplies,
            supplyStatus: p.supplyStatus,
            sx: (_vec3.x * 0.5 + 0.5) * rectW,
            sy: (-_vec3.y * 0.5 + 0.5) * rectH,
            visible,
          };
        });
        propsRef.current.onProvinceLabels(labels);
        if (propsRef.current.onSpottedLabels) {
          const selfFacId = propsRef.current.selfFactionId;
          const spotted = snap.units
            .filter((u) => u.factionId !== selfFacId && u.spottedByFactionIds.includes(selfFacId))
            .slice(0, 16)
            .map((u) => {
              _vec3.set(u.x, groundHeightAt(u.x, u.z) + 2.8, u.z).project(camera);
              const visible = _vec3.z < 1 && _vec3.x >= -1.02 && _vec3.x <= 1.02 && _vec3.y >= -1.02 && _vec3.y <= 1.02;
              const fac = snap.factions.find((f) => f.id === u.factionId);
              return {
                id: u.id,
                label: u.type === 'hero' ? 'Leader' : u.type === 'jeep' ? 'Jeep' : u.type,
                factionColor: fac?.colorHex ?? '#e84c3d',
                sx: (_vec3.x * 0.5 + 0.5) * rectW,
                sy: (-_vec3.y * 0.5 + 0.5) * rectH,
                visible,
              };
            });
          propsRef.current.onSpottedLabels(spotted);
        }
        if (propsRef.current.onCameraRect) {
          propsRef.current.onCameraRect({
            x: camState.curTargetX,
            z: camState.curTargetZ,
            spanX: camState.curDistance * 0.72,
            spanZ: camState.curDistance * 0.45,
          });
        }
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
      clearDynamicEntities();
      for (const [, hv] of hubVisuals.entries()) {
        scene.remove(hv.group);
        disposeModelResources(hv.group);
      }
      hubVisuals.clear();
      for (const bg of bridgeGroups) {
        scene.remove(bg);
        disposeModelResources(bg);
      }
      for (const pf of prayerFlagGarlands) {
        scene.remove(pf.group);
        disposeModelResources(pf.group);
      }
      for (const fx of activeRings) {
        scene.remove(fx.mesh);
        fx.mesh.geometry.dispose();
        fx.mat.dispose();
      }
      for (const c of activeConfetti) {
        scene.remove(c.mesh);
        c.mesh.geometry.dispose();
        (c.mesh.material as THREE.Material).dispose();
      }
      disposeModelResources(cloudGroup);
      disposeModelResources(ghostGroup);
      speechReticle.geometry.dispose();
      (speechReticle.material as THREE.Material).dispose();
      textures.dispose();
      sharedOrbGeo.dispose();
      sharedDustGeo.dispose();
      terrainGeo.dispose();
      terrainMat.dispose();
      waterPlane.geometry.dispose();
      waterMat.dispose();
      roadGeo.dispose();
      roadMat.dispose();
      grassGeo.dispose();
      grassMat.dispose();
      heatTex.dispose();
      heatGeo.dispose();
      heatMat.dispose();
      rainGeo.dispose();
      rainMat.dispose();
      snowGeo.dispose();
      snowMat.dispose();
      stormWallGeo.dispose();
      stormBandGeo.dispose();
      stormMistMat.dispose();
      stormZoneRingGeo.dispose();
      for (const [, szObj] of stormZoneVisuals.entries()) {
        szObj.mat.dispose();
      }
      pineLowGeo.dispose();
      pineMidGeo.dispose();
      pineTopGeo.dispose();
      pineMat.dispose();
      pineTopMat.dispose();
      trunkGeo.dispose();
      trunkMat.dispose();
      boulderGeo.dispose();
      boulderMat.dispose();
      envTex.dispose();
      for (const [, entry] of flagTextures.entries()) {
        entry.tex.dispose();
      }
      flagTextures.clear();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [snapshotRef, cameraJumpRef]);

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div ref={mountRef} className="h-full w-full cursor-crosshair" />
      <div
        ref={boxRef}
        className="pointer-events-none absolute hidden border border-[#f4c84d] bg-[#f4c84d]/15"
      />
    </div>
  );
};
