import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { gameAudio } from '../game/audio';
import { BUILDING_DEFS } from '../game/config';
import { createFactionFlagTexture } from '../game/flags';
import {
  createBuildingModel,
  createProvinceHubModel,
  createResourceNodeModel,
  createSupplyConvoyModel,
  createTrenchSegmentModel,
  createUnitModel,
  disposeModelResources,
  setUnitFireArcVolleyMode,
  type ConvoyVisualHandle,
  type ProvinceHubHandle,
  type UnitVisualHandle,
} from '../game/models';
import { AtmosphereController } from '../game/scene/atmosphere';
import { NepalEnvironment } from '../game/scene/environment';
import { SceneFxManager } from '../game/scene/fx';
import { HeatmapOverlay } from '../game/scene/heatmap';
import { TacticalOverlays } from '../game/scene/overlays';
import { HUB_FLATS, PLAYABLE_HALF_D, PLAYABLE_HALF_W, groundHeightAt } from '../game/terrainMath';
import { createProceduralTextures } from '../game/textures';
import type { BuildingType, CommandPayload, HeatmapLens, MatchSnapshot, ProvinceId } from '../game/types';
import { WebGlFallback } from './ErrorBoundary';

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
  touchOrderMode?: 'select' | 'order';
  cameraJumpRef: React.MutableRefObject<CameraTargetRef | null>;
  selectRequestRef?: React.MutableRefObject<{ unitIds: string[]; jump?: boolean } | null>;
  onVoiceBark?: (ev: {
    factionId: string;
    colorHex: string;
    text?: string;
    kind: 'speech1' | 'speech2' | 'rally';
  }) => void;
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
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _activeBIds = new Set<string>();
const _activeTIds = new Set<string>();
const _activeUIds = new Set<string>();
const _activeEscortIds = new Set<string>();
const _activeCIds = new Set<string>();

function checkWebGlAvailable(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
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

function createDynamicLine(color: number, opacity: number, pointCount: number): THREE.Line {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pointCount * 3), 3));
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
  return new THREE.Line(geo, mat);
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
  touchOrderMode = 'select',
  cameraJumpRef,
  selectRequestRef,
  onVoiceBark,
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
  const [webglError, setWebglError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  const propsRef = useRef({
    mode,
    selfFactionId,
    buildMode,
    speechTargetMode,
    heatmapLens,
    cameraMode,
    paused,
    touchOrderMode,
    onVoiceBark,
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
    touchOrderMode,
    onVoiceBark,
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

    if (!checkWebGlAvailable()) {
      setWebglError('WebGL is disabled or unsupported in this browser.');
      return;
    }

    const isSoftwareGl = detectSoftwareGl();
    const scene = new THREE.Scene();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.8, 320);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('Could not initialize the 3D WebGL renderer on this device.');
      return;
    }
    setWebglError(null);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.touchAction = 'none';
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

    // Studio reflection environment
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const textures = createProceduralTextures(renderer.capabilities.getMaxAnisotropy());
    const atmosphere = new AtmosphereController(scene, isSoftwareGl);
    const env = new NepalEnvironment(scene, textures, isSoftwareGl);
    const heatmap = new HeatmapOverlay(scene, env.terrainGeo);
    const fx = new SceneFxManager(scene);
    const overlays = new TacticalOverlays(scene);

    // Dynamic entity visual registries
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
    const flagTextures = new Map<string, { key: string; tex: THREE.CanvasTexture }>();
    const seenFxIds = new Set<number>();

    for (const h of HUB_FLATS) {
      const hub = createProvinceHubModel(textures);
      hub.group.position.set(h.x, groundHeightAt(h.x, h.z), h.z);
      scene.add(hub.group);
      hubVisuals.set(h.id, hub);
    }

    // Selection & camera state held outside React render cycle
    let selectedUnitIds = new Set<string>();
    let selectedBuildingId: string | null = null;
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
    let dustSpawnAccum = 0;

    function screenToGround(clientX: number, clientY: number): THREE.Vector3 | null {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObject(env.terrainMesh, false);
      return hits.length > 0 ? hits[0].point : null;
    }

    function canPlaceBuildingAt(bt: BuildingType, x: number, z: number): boolean {
      const snap = snapshotRef.current;
      if (!snap) return false;
      const def = BUILDING_DEFS[bt];
      const self = snap.factions.find((f) => f.id === propsRef.current.selfFactionId);
      if (!self) return false;
      if (def.requiresPolicy && !self.policies.includes(def.requiresPolicy)) return false;
      const discountMult =
        self.constitutionalReform === 'federal_restructuring' &&
        (bt === 'storm_shelter' || bt === 'tv_studio')
          ? 0.7
          : 1;
      if (
        self.resources.funds < Math.round(def.cost.funds * discountMult) ||
        self.resources.materials < Math.round(def.cost.materials * discountMult) ||
        self.resources.goodwill < Math.round(def.cost.goodwill * discountMult)
      ) {
        return false;
      }
      for (const b of snap.buildings) {
        if (Math.hypot(x - b.x, z - b.z) < BUILDING_DEFS[b.type].radius + def.radius * 0.65) {
          return false;
        }
      }
      for (const p of snap.provinces) {
        if (Math.hypot(x - p.x, z - p.z) < 5.0 + def.radius) return false;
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

    const issueContextOrder = (hit: { x: number; z: number }, snap: MatchSnapshot) => {
      const selfId = propsRef.current.selfFactionId;

      if (selectedBuildingId && selectedUnitIds.size === 0) {
        propsRef.current.onCommand({
          kind: 'rally',
          factionId: selfId,
          buildingId: selectedBuildingId,
          x: hit.x,
          z: hit.z,
        });
        fx.spawnRing(hit.x, hit.z, '#f4c84d', 2.4, 0.5);
        gameAudio.playOrder();
        return;
      }

      if (selectedUnitIds.size === 0) return;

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
        fx.spawnRing(rivalUnit.x, rivalUnit.z, '#e86a42', 2.8, 0.55);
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
        fx.spawnRing(rivalBldg.x, rivalBldg.z, '#e86a42', 3.4, 0.6);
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
        fx.spawnRing(unfin.x, unfin.z, '#4cd97b', 3.0, 0.55);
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
        fx.spawnRing(friendlyConvoy.x, friendlyConvoy.z, '#7ce0a8', 3.0, 0.55);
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
        fx.spawnRing(node.x, node.z, '#d99527', 2.6, 0.55);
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
      fx.spawnRing(hit.x, hit.z, '#f5f2eb', 2.4, 0.45);
      gameAudio.playOrder();
    };

    let lastClickUnitId: string | null = null;
    let lastClickTime = 0;

    const selectAllVisibleOfType = (unitType: string, snap: MatchSnapshot) => {
      const selfId = propsRef.current.selfFactionId;
      const rect = renderer.domElement.getBoundingClientRect();
      for (const u of snap.units) {
        if (u.factionId !== selfId || u.type !== unitType) continue;
        _vec3.set(u.x, groundHeightAt(u.x, u.z) + 0.8, u.z).project(camera);
        if (_vec3.z >= 1) continue;
        const sx = (_vec3.x * 0.5 + 0.5) * rect.width;
        const sy = (-_vec3.y * 0.5 + 0.5) * rect.height;
        if (sx >= 0 && sx <= rect.width && sy >= 0 && sy <= rect.height) {
          selectedUnitIds.add(u.id);
        }
      }
    };

    const pickAtGround = (hit: { x: number; z: number }, snap: MatchSnapshot, additive = false) => {
      const selfId = propsRef.current.selfFactionId;
      const nowMs = performance.now();
      const pickedUnit = snap.units
        .filter((u) => u.factionId === selfId && Math.hypot(u.x - hit.x, u.z - hit.z) < 2.6)
        .sort((a, b) => Math.hypot(a.x - hit.x, a.z - hit.z) - Math.hypot(b.x - hit.x, b.z - hit.z))[0];

      if (!additive) {
        selectedUnitIds = new Set();
        selectedBuildingId = null;
      } else if (pickedUnit) {
        selectedBuildingId = null;
      }

      if (pickedUnit) {
        if (!additive && lastClickUnitId === pickedUnit.id && nowMs - lastClickTime < 340) {
          selectAllVisibleOfType(pickedUnit.type, snap);
          lastClickUnitId = null;
        } else if (additive && selectedUnitIds.has(pickedUnit.id)) {
          selectedUnitIds.delete(pickedUnit.id);
          lastClickUnitId = pickedUnit.id;
        } else {
          selectedUnitIds.add(pickedUnit.id);
          lastClickUnitId = pickedUnit.id;
        }
        lastClickTime = nowMs;
      } else if (!additive) {
        lastClickUnitId = null;
        const pickedBldg = snap.buildings.find(
          (b) => b.factionId === selfId && Math.hypot(b.x - hit.x, b.z - hit.z) < BUILDING_DEFS[b.type].radius + 1.3
        );
        if (pickedBldg) selectedBuildingId = pickedBldg.id;
      }
      emitSelection();
    };

    const panByScreenDelta = (dx: number, dy: number) => {
      const factor = camState.curDistance * 0.0022;
      const cos = Math.cos(camState.curYaw);
      const sin = Math.sin(camState.curYaw);
      camState.targetX -= (dx * cos + dy * sin) * factor;
      camState.targetZ -= (-dx * sin + dy * cos) * factor;
    };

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
          const target =
            snap.units.find((u) => u.factionId === selfId && u.type === 'hero') ??
            snap.buildings.find((b) => b.factionId === selfId && b.type === 'hq');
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

    const activeTouches = new Map<number, { x: number; y: number }>();
    let touchStartX = 0;
    let touchStartY = 0;
    let touchMoved = 0;
    let touchWasMulti = false;
    let prevPinchDist = 0;
    let prevPinchMidX = 0;
    let prevPinchMidY = 0;

    const onPointerDown = (e: PointerEvent) => {
      if (propsRef.current.mode !== 'playing') return;
      const snap = snapshotRef.current;
      if (!snap) return;

      if (e.pointerType === 'touch') {
        activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (activeTouches.size === 1) {
          touchStartX = e.clientX;
          touchStartY = e.clientY;
          touchMoved = 0;
          touchWasMulti = false;
        } else if (activeTouches.size === 2) {
          touchWasMulti = true;
          const pts = Array.from(activeTouches.values());
          prevPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          prevPinchMidX = (pts[0].x + pts[1].x) * 0.5;
          prevPinchMidY = (pts[0].y + pts[1].y) * 0.5;
        }
        return;
      }

      const hit = screenToGround(e.clientX, e.clientY);
      if (e.button === 1 || (e.button === 0 && e.altKey)) {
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
            fx.spawnRing(hit.x, hit.z, '#7ce0a8', 3.2, 0.55);
            gameAudio.playBuild();
            // Hold Shift to keep build mode open for rapid chaining (e.g. linked foxholes)
            if (!e.shiftKey) propsRef.current.onCancelModes();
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

      if (e.button === 2 && hit) {
        if (propsRef.current.buildMode || propsRef.current.speechTargetMode) {
          propsRef.current.onCancelModes();
          return;
        }
        issueContextOrder(hit, snap);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch' && activeTouches.has(e.pointerId)) {
        const prev = activeTouches.get(e.pointerId)!;
        const dx = e.clientX - prev.x;
        const dy = e.clientY - prev.y;
        activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });

        if (activeTouches.size === 1 && !touchWasMulti) {
          touchMoved += Math.hypot(dx, dy);
          if (touchMoved > 8) panByScreenDelta(dx, dy);
        } else if (activeTouches.size === 2) {
          const pts = Array.from(activeTouches.values());
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          const midX = (pts[0].x + pts[1].x) * 0.5;
          const midY = (pts[0].y + pts[1].y) * 0.5;
          if (prevPinchDist > 1) {
            camState.distance = Math.max(20, Math.min(82, camState.distance - (dist - prevPinchDist) * 0.085));
          }
          panByScreenDelta(midX - prevPinchMidX, midY - prevPinchMidY);
          prevPinchDist = dist;
          prevPinchMidX = midX;
          prevPinchMidY = midY;
        }
        return;
      }

      if (isPanning) {
        panByScreenDelta(e.clientX - lastPanX, e.clientY - lastPanY);
        lastPanX = e.clientX;
        lastPanY = e.clientY;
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

    const onPointerCancel = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        activeTouches.delete(e.pointerId);
        if (activeTouches.size < 2) prevPinchDist = 0;
        if (activeTouches.size === 0) touchWasMulti = false;
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        const wasSingleTap = activeTouches.size === 1 && !touchWasMulti && touchMoved <= 12;
        activeTouches.delete(e.pointerId);
        if (activeTouches.size < 2) prevPinchDist = 0;
        if (activeTouches.size === 0) touchWasMulti = false;

        if (wasSingleTap && propsRef.current.mode === 'playing') {
          const snap = snapshotRef.current;
          const hit = screenToGround(touchStartX, touchStartY);
          if (snap && hit) {
            if (propsRef.current.buildMode) {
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
            } else if (propsRef.current.speechTargetMode) {
              propsRef.current.onCommand({
                kind: 'speech',
                factionId: propsRef.current.selfFactionId,
                slot: propsRef.current.speechTargetMode,
                x: hit.x,
                z: hit.z,
              });
              gameAudio.playSpeech();
              propsRef.current.onCancelModes();
            } else if (
              propsRef.current.touchOrderMode === 'order' &&
              (selectedUnitIds.size > 0 || selectedBuildingId)
            ) {
              issueContextOrder(hit, snap);
            } else {
              pickAtGround(hit, snap);
            }
          }
        }
        return;
      }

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

      const additive = e.shiftKey;
      if (dx > 8 || dy > 8) {
        if (!additive) {
          selectedUnitIds = new Set();
        }
        selectedBuildingId = null;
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
        emitSelection();
      } else {
        const hit = screenToGround(e.clientX, e.clientY);
        if (hit) pickAtGround(hit, snap, additive);
        else if (!additive) {
          selectedUnitIds = new Set();
          selectedBuildingId = null;
          emitSelection();
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (propsRef.current.mode !== 'playing') return;
      e.preventDefault();
      camState.distance = Math.max(20, Math.min(82, camState.distance + e.deltaY * 0.032));
    };
    const onContextMenu = (e: MouseEvent) => e.preventDefault();
    const onResize = () => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });
    renderer.domElement.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', onResize);

    let frameId = 0;
    let lastTime = performance.now();
    let labelAccum = 0;
    let lastMatchId: string | null = null;
    let hasCenteredOnStart = false;
    let disposed = false;

    function clearDynamicEntities(): void {
      for (const g of nodeVisuals.values()) {
        scene.remove(g);
        disposeModelResources(g);
      }
      nodeVisuals.clear();
      for (const bv of buildingVisuals.values()) {
        scene.remove(bv.group);
        disposeModelResources(bv.group);
      }
      buildingVisuals.clear();
      for (const tv of trenchLinkVisuals.values()) {
        scene.remove(tv.group);
        disposeModelResources(tv.group);
      }
      trenchLinkVisuals.clear();
      for (const uv of unitVisuals.values()) {
        scene.remove(uv.group);
        disposeModelResources(uv.group);
      }
      unitVisuals.clear();
      for (const cv of convoyVisuals.values()) {
        scene.remove(cv.group);
        disposeModelResources(cv.group);
      }
      convoyVisuals.clear();
      for (const line of convoyRouteLines.values()) {
        scene.remove(line);
        line.geometry.dispose();
        (line.material as THREE.Material).dispose();
      }
      convoyRouteLines.clear();
      for (const line of convoyEscortLines.values()) {
        scene.remove(line);
        line.geometry.dispose();
        (line.material as THREE.Material).dispose();
      }
      convoyEscortLines.clear();
      fx.clearTransient();
      seenFxIds.clear();
      selectedUnitIds.clear();
      selectedBuildingId = null;
      hasCenteredOnStart = false;
      for (const entry of flagTextures.values()) entry.tex.dispose();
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
      const nightFactor = atmosphere.nightFactor;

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

      // Resource nodes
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

      // Province hubs
      const severeWeather = snap.weather === 'blizzard' || snap.weather === 'flash_flood';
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

        const windSpeed = severeWeather ? 9.5 : snap.weather === 'monsoon' ? 6.8 : snap.weather === 'heatwave' ? 1.8 : 2.8;
        const windAmp = severeWeather ? 0.42 : snap.weather === 'monsoon' ? 0.34 : 0.12;
        const targetY = 1.9 + (p.loyalty / 100) * 2.5;
        hv.flagMesh.position.y = THREE.MathUtils.damp(hv.flagMesh.position.y, targetY, 5, dt);
        hv.flagMesh.rotation.y = Math.sin(elapsed * windSpeed + p.x) * windAmp;
        hv.flagMesh.rotation.z = Math.sin(elapsed * windSpeed * 0.7 + p.z) * (windAmp * 0.35);
        hv.winMat.emissiveIntensity = 0.25 + nightFactor * 1.45 + (severeWeather ? 0.35 : 0);

        const szObj = env.stormZoneVisuals.get(p.id);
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

      // Buildings
      const stormActiveOrForecast = severeWeather || Boolean(snap.weatherForecast);
      _activeBIds.clear();
      for (const b of snap.buildings) {
        _activeBIds.add(b.id);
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
        bv.group.scale.y = 0.25 + b.progress * 0.75;
        bv.selectRing.visible = selectedBuildingId === b.id;
        bv.winMat.emissiveIntensity = 0.25 + nightFactor * 1.65 + (stormActiveOrForecast ? 0.28 : 0);
        if (bv.shelterAura) {
          const mat = bv.shelterAura.material as THREE.MeshBasicMaterial;
          const highlighted =
            stormActiveOrForecast ||
            selectedBuildingId === b.id ||
            propsRef.current.heatmapLens === 'logistics' ||
            bv.type === 'sandbag_ring' ||
            (propsRef.current.buildMode === 'watch_post' && bv.type === 'broadcast_tower');
          const baseOp = bv.type === 'sandbag_ring' ? 0.22 : bv.type === 'watch_post' ? 0.14 : 0.1;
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
        if (!_activeBIds.has(id)) {
          scene.remove(bv.group);
          disposeModelResources(bv.group);
          buildingVisuals.delete(id);
          if (selectedBuildingId === id) {
            selectedBuildingId = null;
            selectionDirty = true;
          }
        }
      }

      // Linked trenches
      _activeTIds.clear();
      for (const link of snap.trenchLinks) {
        _activeTIds.add(link.id);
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
          const yA = groundHeightAt(link.ax, link.az);
          const yB = groundHeightAt(link.bx, link.bz);
          group.position.set((link.ax + link.bx) * 0.5, (yA + yB) * 0.5, (link.az + link.bz) * 0.5);
          group.rotation.y = Math.atan2(dx, dz);
          group.rotation.x = Math.atan2(yA - yB, Math.max(0.5, len));
          scene.add(group);
          tv = { group, tier: link.tier, len };
          trenchLinkVisuals.set(link.id, tv);
        }
      }
      for (const [id, tv] of trenchLinkVisuals.entries()) {
        if (!_activeTIds.has(id)) {
          scene.remove(tv.group);
          disposeModelResources(tv.group);
          trenchLinkVisuals.delete(id);
        }
      }

      // Units
      _activeUIds.clear();
      for (const u of snap.units) {
        _activeUIds.add(u.id);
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

        const slopeStrength = u.type === 'jeep' ? 0.85 : 0.45;
        const slopeX = Math.atan2(groundHeightAt(u.x, u.z - 0.65) - groundHeightAt(u.x, u.z + 0.65), 1.3) * slopeStrength;
        const slopeZ = Math.atan2(groundHeightAt(u.x - 0.65, u.z) - groundHeightAt(u.x + 0.65, u.z), 1.3) * slopeStrength;

        let sp = fx.unitSprings.get(u.id);
        if (!sp) {
          sp = { tiltX: 0, tiltZ: 0, velX: 0, velZ: 0, squash: 0 };
          fx.unitSprings.set(u.id, sp);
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

        if (uv.headlightCones) {
          uv.headlightCones.visible = nightFactor > 0.24 || snap.weather === 'monsoon' || severeWeather;
        }
        uv.body.position.x = u.weatherHalted && !u.sheltered ? Math.sin(elapsed * 26 + u.z) * 0.08 : 0;

        if (moving && u.type === 'jeep' && dustSpawnAccum > 0.14) {
          const puffCol =
            snap.weather === 'blizzard'
              ? 0xe8f4ff
              : snap.weather === 'monsoon' || snap.weather === 'flash_flood'
              ? 0x9ac6e8
              : 0xd8c8a8;
          fx.spawnDustPuff(u.x, u.z, puffCol);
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
        const statusMat = uv.statusRing.material as THREE.MeshBasicMaterial;
        if (u.suppression >= 40) {
          uv.statusRing.visible = true;
          statusMat.color.setHex(u.suppression >= 75 ? 0xe84c3d : 0xf4c84d);
          statusMat.opacity = 0.55 + Math.sin(elapsed * 8 + u.x) * 0.22;
        } else if (u.inCover) {
          uv.statusRing.visible = true;
          statusMat.color.setHex(0x4cd97b);
          statusMat.opacity = 0.72;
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

      // Escort tether lines (zero Vector3/Set allocation)
      _activeEscortIds.clear();
      for (const u of snap.units) {
        if (!u.escortConvoyId) continue;
        const targetConvoy = snap.convoys.find((c) => c.id === u.escortConvoyId);
        if (!targetConvoy) continue;
        _activeEscortIds.add(u.id);
        let eline = convoyEscortLines.get(u.id);
        if (!eline) {
          eline = createDynamicLine(0x7ce0a8, 0.55, 2);
          scene.add(eline);
          convoyEscortLines.set(u.id, eline);
        }
        const attr = eline.geometry.attributes.position as THREE.BufferAttribute;
        attr.setXYZ(0, u.x, groundHeightAt(u.x, u.z) + 0.5, u.z);
        attr.setXYZ(1, targetConvoy.x, groundHeightAt(targetConvoy.x, targetConvoy.z) + 0.85, targetConvoy.z);
        attr.needsUpdate = true;
      }
      for (const [id, line] of convoyEscortLines.entries()) {
        if (!_activeEscortIds.has(id)) {
          scene.remove(line);
          line.geometry.dispose();
          (line.material as THREE.Material).dispose();
          convoyEscortLines.delete(id);
        }
      }

      // Supply convoys & route lines (zero Vector3/Set allocation)
      _activeCIds.clear();
      for (const c of snap.convoys) {
        _activeCIds.add(c.id);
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
        cv.body.rotation.x =
          Math.atan2(groundHeightAt(c.x, c.z - 0.85) - groundHeightAt(c.x, c.z + 0.85), 1.7) * 0.72 +
          (c.brokenDown ? 0.08 : 0);
        cv.body.rotation.z =
          Math.atan2(groundHeightAt(c.x - 0.85, c.z) - groundHeightAt(c.x + 0.85, c.z), 1.7) * 0.72 +
          (c.brokenDown ? -0.1 : 0);
        cv.body.position.y = c.stalled ? 0 : Math.abs(Math.sin(elapsed * 9.5 + c.x)) * 0.08;
        cv.headlightCones.visible =
          !c.brokenDown && (nightFactor > 0.2 || snap.weather === 'monsoon' || severeWeather);
        const bMat = cv.beaconMesh.material as THREE.MeshStandardMaterial;
        const bHex = c.brokenDown
          ? Math.sin(elapsed * 14) > 0 ? 0xff3b30 : 0x440808
          : c.stalled
          ? Math.sin(elapsed * 10) > 0 ? 0xff9b33 : 0x552a08
          : 0xf4c84d;
        bMat.color.setHex(bHex);
        bMat.emissive.setHex(bHex);

        if (c.brokenDown && dustSpawnAccum > 0.14) {
          fx.spawnDustPuff(c.x, c.z, 0x3a4048);
        } else if (!c.stalled && dustSpawnAccum > 0.14) {
          fx.spawnDustPuff(
            c.x,
            c.z,
            snap.weather === 'blizzard' ? 0xe6f2ff : snap.weather === 'flash_flood' ? 0x8bb6d4 : 0xd2c2a2
          );
        }

        const fromB = snap.buildings.find((b) => b.id === c.fromBuildingId);
        const destP = snap.provinces.find((p) => p.id === c.targetProvinceId);
        if (fromB && destP) {
          let line = convoyRouteLines.get(c.id);
          if (!line) {
            line = createDynamicLine(0x7ce0a8, 0.48, 3);
            scene.add(line);
            convoyRouteLines.set(c.id, line);
          }
          const lPos = line.geometry.attributes.position as THREE.BufferAttribute;
          lPos.setXYZ(0, fromB.x, groundHeightAt(fromB.x, fromB.z) + 0.55, fromB.z);
          lPos.setXYZ(1, c.x, cy + 0.55, c.z);
          lPos.setXYZ(2, destP.x, groundHeightAt(destP.x, destP.z) + 0.55, destP.z);
          lPos.needsUpdate = true;

          const lMat = line.material as THREE.LineBasicMaterial;
          const showRoute =
            propsRef.current.heatmapLens === 'logistics' || c.brokenDown || c.intercepted || c.stalled;
          line.visible = showRoute || c.factionId === selfId;
          lMat.color.setHex(
            c.brokenDown ? 0xff453a : c.intercepted ? 0xff9f0a : c.stalled ? 0xf4c84d : 0x7ce0a8
          );
          lMat.opacity = showRoute ? 0.72 : 0.24;
        }
      }
      for (const [id, cv] of convoyVisuals.entries()) {
        if (!_activeCIds.has(id)) {
          scene.remove(cv.group);
          disposeModelResources(cv.group);
          convoyVisuals.delete(id);
        }
      }
      for (const [id, line] of convoyRouteLines.entries()) {
        if (!_activeCIds.has(id)) {
          scene.remove(line);
          line.geometry.dispose();
          (line.material as THREE.Material).dispose();
          convoyRouteLines.delete(id);
        }
      }

      if (dustSpawnAccum > 0.14) dustSpawnAccum = 0;

      for (const [id, uv] of unitVisuals.entries()) {
        if (!_activeUIds.has(id)) {
          scene.remove(uv.group);
          disposeModelResources(uv.group);
          unitVisuals.delete(id);
          fx.unitSprings.delete(id);
          if (selectedUnitIds.delete(id)) selectionDirty = true;
        }
      }
      if (selectionDirty) emitSelection();

      // Consume simulation events
      for (const ev of snap.events) {
        if (seenFxIds.has(ev.id)) continue;
        seenFxIds.add(ev.id);
        if (ev.type === 'megaphone') {
          fx.spawnRing(ev.x, ev.z, ev.colorHex, 3.2, 0.48);
          if (ev.targetX !== undefined && ev.targetZ !== undefined) {
            fx.spawnProjectileOrb(ev.x, ev.z, ev.targetX, ev.targetZ, ev.colorHex);
            fx.impulseUnitsNear(snap, ev.targetX, ev.targetZ, 2.2, 2.8);
          }
          if (ev.factionId === selfId) gameAudio.playMegaphoneBlip();
        } else if (ev.type === 'suppressive_volley') {
          fx.spawnRing(ev.x, ev.z, '#f4c84d', 4.8, 0.56);
          if (ev.targetX !== undefined && ev.targetZ !== undefined) {
            fx.spawnProjectileOrb(ev.x, ev.z, ev.targetX, ev.targetZ, '#f4c84d');
            fx.spawnProjectileOrb(ev.x + 0.3, ev.z - 0.3, ev.targetX, ev.targetZ, '#7ce0a8');
            fx.impulseUnitsNear(snap, ev.targetX, ev.targetZ, 2.8, 4.2);
          }
          if (ev.factionId === selfId) gameAudio.playMegaphoneBlip();
        } else if (ev.type === 'speech') {
          fx.spawnRing(ev.x, ev.z, ev.colorHex, ev.radius ?? 14, 1.15);
          fx.spawnConfettiBurst(ev.x, ev.z, ev.colorHex);
          fx.impulseUnitsNear(snap, ev.x, ev.z, ev.radius ?? 14, 6.2);
          camState.shakeTrauma = Math.min(1, camState.shakeTrauma + 0.36);
          if (propsRef.current.cameraMode === 'director') {
            camState.directorX = ev.x;
            camState.directorZ = ev.z;
            camState.directorDist = 33;
            camState.directorTimer = 4.5;
          }
          gameAudio.playSpeech();
          propsRef.current.onVoiceBark?.({
            factionId: ev.factionId,
            colorHex: ev.colorHex,
            text: ev.text,
            kind: ev.radius && ev.radius >= 17 ? 'speech2' : 'speech1',
          });
        } else if (ev.type === 'capture') {
          fx.spawnRing(ev.x, ev.z, ev.colorHex, 12, 1.4);
          fx.spawnConfettiBurst(ev.x, ev.z, ev.colorHex);
          camState.shakeTrauma = Math.min(1, camState.shakeTrauma + 0.52);
          if (propsRef.current.cameraMode === 'director') {
            camState.directorX = ev.x;
            camState.directorZ = ev.z;
            camState.directorDist = 34;
            camState.directorTimer = 5.0;
          }
          gameAudio.playCapture();
        } else if (ev.type === 'storm_warning') {
          fx.spawnRing(ev.x, ev.z, '#a8d8ff', 14, 1.6);
          gameAudio.playStormWarning();
        } else if (ev.type === 'convoy_delivered') {
          fx.spawnRing(ev.x, ev.z, '#7ce0a8', 4.6, 0.75);
        } else if (ev.type === 'convoy_breakdown') {
          fx.spawnRing(ev.x, ev.z, '#ff3b30', 7.5, 1.2);
          fx.spawnDustPuff(ev.x, ev.z, 0x2b3036);
          if (ev.factionId === selfId) gameAudio.playConvoyBreakdown();
        } else if (ev.type === 'convoy_repaired') {
          fx.spawnRing(ev.x, ev.z, '#7ce0a8', 5.5, 0.8);
          if (ev.factionId === selfId) gameAudio.playConvoyRepaired();
        } else if (ev.type === 'build_complete') {
          fx.spawnRing(ev.x, ev.z, ev.colorHex || '#7ce0a8', 5.2, 0.85);
          fx.spawnDustPuff(ev.x, ev.z, 0xd8ccb4);
          if (ev.factionId === selfId) gameAudio.playBuild();
        } else if (ev.type === 'fortify_complete') {
          fx.spawnRing(ev.x, ev.z, '#f4c84d', 6.4, 0.95);
          fx.spawnConfettiBurst(ev.x, ev.z, '#f4c84d', 12);
          if (ev.factionId === selfId) gameAudio.playBuild();
        } else if (ev.type === 'upgrade_complete' || ev.type === 'policy_complete') {
          fx.spawnRing(ev.x, ev.z, '#6cb8ff', 8.0, 1.1);
          if (ev.factionId === selfId) gameAudio.playReferendumVote();
        } else if (ev.type === 'broadcast_wave') {
          fx.spawnRing(ev.x, ev.z, '#ff8773', ev.radius ?? 26, 1.65);
          fx.spawnRing(ev.x, ev.z, '#6cb8ff', (ev.radius ?? 26) * 0.72, 1.2);
          camState.shakeTrauma = Math.min(1, camState.shakeTrauma + 0.28);
          gameAudio.playBroadcastSweep();
        } else if (ev.type === 'reform_ratified') {
          fx.spawnRing(ev.x, ev.z, '#f4c84d', 16, 1.7);
          fx.spawnConfettiBurst(ev.x, ev.z, '#f4c84d', 24);
          camState.shakeTrauma = Math.min(1, camState.shakeTrauma + 0.45);
          gameAudio.playReformRatified();
        } else if (ev.type === 'referendum_vote') {
          fx.spawnRing(ev.x, ev.z, ev.colorHex || '#7ce0a8', 6.5, 0.9);
          if (ev.factionId === selfId) gameAudio.playReferendumVote();
        } else if (ev.type === 'referendum_failed') {
          fx.spawnRing(ev.x, ev.z, '#e84c3d', 10, 1.2);
          gameAudio.playReferendumFailed();
        } else if (ev.type === 'ping') {
          fx.spawnRing(ev.x, ev.z, ev.colorHex, 5.5, 1.2);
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

      if (propsRef.current.mode === 'playing' && !propsRef.current.paused && propsRef.current.onStepLocalSim) {
        propsRef.current.onStepLocalSim(dt);
      }

      if (cameraJumpRef.current) {
        camState.targetX = cameraJumpRef.current.x;
        camState.targetZ = cameraJumpRef.current.z;
        cameraJumpRef.current = null;
      }

      if (selectRequestRef?.current) {
        const req = selectRequestRef.current;
        selectRequestRef.current = null;
        const live = snapshotRef.current;
        if (live) {
          const valid = req.unitIds.filter((id) =>
            live.units.some((u) => u.id === id && u.factionId === propsRef.current.selfFactionId)
          );
          selectedUnitIds = new Set(valid);
          selectedBuildingId = null;
          emitSelection();
          if (req.jump && valid.length > 0) {
            let sx = 0;
            let sz = 0;
            let count = 0;
            for (const id of valid) {
              const u = live.units.find((un) => un.id === id);
              if (u) {
                sx += u.x;
                sz += u.z;
                count++;
              }
            }
            if (count > 0) {
              camState.targetX = sx / count;
              camState.targetZ = sz / count;
            }
          }
        }
      }

      if (propsRef.current.mode === 'menu') {
        camState.orbitAngle += dt * 0.1;
        camState.curTargetX = 2;
        camState.curTargetZ = 2;
        camera.position.set(
          Math.sin(camState.orbitAngle) * 28 + 2,
          35,
          Math.cos(camState.orbitAngle) * 14 + 54
        );
        camera.lookAt(0, 2, -2);
        hasCenteredOnStart = false;
      } else {
        const cMode = propsRef.current.cameraMode;
        const liveSnap = snapshotRef.current;
        if (cMode === 'follow' && liveSnap) {
          const selfId = propsRef.current.selfFactionId;
          const anchor =
            liveSnap.units.find((u) => u.factionId === selfId && u.type === 'hero') ??
            liveSnap.buildings.find((b) => b.factionId === selfId && b.type === 'hq');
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
            const pick = contested ?? [...liveSnap.provinces].sort((a, b) => b.turnout - a.turnout)[0];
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
          camState.yaw += dt * 0.14;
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

        camState.shakeTrauma = Math.max(0, camState.shakeTrauma - dt * 1.45);
        const shakeAmt = camState.shakeTrauma * camState.shakeTrauma * 1.15;
        const horiz = Math.cos(camState.pitch) * camState.curDistance;
        const vert = Math.sin(camState.pitch) * camState.curDistance;
        camera.position.set(
          camState.curTargetX + Math.sin(camState.curYaw) * horiz + (Math.random() - 0.5) * 2 * shakeAmt,
          vert + groundHeightAt(camState.curTargetX, camState.curTargetZ) + (Math.random() - 0.5) * 1.4 * shakeAmt,
          camState.curTargetZ + Math.cos(camState.curYaw) * horiz
        );
        camera.lookAt(camState.curTargetX, groundHeightAt(camState.curTargetX, camState.curTargetZ), camState.curTargetZ);
      }

      const snap = snapshotRef.current;
      const curBuildMode = propsRef.current.buildMode;
      const buildValid = curBuildMode ? canPlaceBuildingAt(curBuildMode, pointerGroundX, pointerGroundZ) : false;
      overlays.update(
        propsRef.current.mode === 'playing' ? snap : null,
        selectedUnitIds,
        selectedBuildingId,
        curBuildMode,
        buildValid,
        propsRef.current.speechTargetMode,
        pointerGroundX,
        pointerGroundZ,
        elapsed
      );

      if (snap) {
        atmosphere.update(snap, dt, propsRef.current.mode === 'playing');
        syncVisuals(snap, dt, elapsed);
        env.updateAmbient(dt, elapsed, snap);
        heatmap.update(snap, propsRef.current.heatmapLens, propsRef.current.mode === 'playing', dt);
      } else {
        env.updateAmbient(dt, elapsed, null);
        heatmap.update(null, 'off', false, dt);
        if (lastMatchId !== null) {
          clearDynamicEntities();
          lastMatchId = null;
        }
      }

      fx.update(dt);

      if (!contextLost) {
        renderer.render(scene, camera);
      }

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
          // Project 4 viewport corners onto y = 0 ground plane for accurate minimap frame
          let minWX = Infinity;
          let maxWX = -Infinity;
          let minWZ = Infinity;
          let maxWZ = -Infinity;
          const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
          for (let i = 0; i < 4; i++) {
            _rayOrigin.copy(camera.position);
            _rayDir.set(corners[i][0], corners[i][1], 0.5).unproject(camera).sub(_rayOrigin).normalize();
            const t = _rayDir.y < -0.05 ? -_rayOrigin.y / _rayDir.y : camState.curDistance;
            const clampedT = Math.min(180, Math.max(4, t));
            const wx = _rayOrigin.x + _rayDir.x * clampedT;
            const wz = _rayOrigin.z + _rayDir.z * clampedT;
            if (wx < minWX) minWX = wx;
            if (wx > maxWX) maxWX = wx;
            if (wz < minWZ) minWZ = wz;
            if (wz > maxWZ) maxWZ = wz;
          }
          const spanX = Math.max(14, Math.min(PLAYABLE_HALF_W * 2, maxWX - minWX));
          const spanZ = Math.max(10, Math.min(PLAYABLE_HALF_D * 2, maxWZ - minWZ));
          propsRef.current.onCameraRect({
            x: (minWX + maxWX) * 0.5,
            z: (minWZ + maxWZ) * 0.5,
            spanX,
            spanZ,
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
      window.removeEventListener('pointercancel', onPointerCancel);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
      clearDynamicEntities();
      for (const hv of hubVisuals.values()) {
        scene.remove(hv.group);
        disposeModelResources(hv.group);
      }
      hubVisuals.clear();
      overlays.dispose();
      fx.dispose();
      heatmap.dispose();
      env.dispose();
      textures.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [snapshotRef, cameraJumpRef, selectRequestRef, retryKey]);

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div
        ref={mountRef}
        className={`h-full w-full cursor-crosshair ${webglError ? 'hidden' : 'block'}`}
      />
      {webglError && (
        <WebGlFallback
          reason={webglError}
          onRetry={() => {
            setWebglError(null);
            setRetryKey((k) => k + 1);
          }}
        />
      )}
      <div
        ref={boxRef}
        className="pointer-events-none absolute hidden border border-[#f4c84d] bg-[#f4c84d]/15"
      />
    </div>
  );
};
