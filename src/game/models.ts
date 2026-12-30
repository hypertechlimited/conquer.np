import * as THREE from 'three';
import {
  SANDBAG_COVER_RADIUS,
  STORM_SHELTER_RADIUS,
  WATCH_POST_INTEL_RADIUS,
  WATCH_POST_RECON_CONE_HALF_ANGLE,
  WATCH_POST_RECON_RANGE,
} from './config';
import type { BuildingType, ResourceType, UnitType } from './types';
import type { ProceduralTextureSet } from './textures';

const SHARED_MATS = {
  stone: new THREE.MeshStandardMaterial({ color: 0xa8a298, roughness: 0.9, metalness: 0.04 }),
  darkWood: new THREE.MeshStandardMaterial({ color: 0x4e3324, roughness: 0.85, metalness: 0.05 }),
  warmWood: new THREE.MeshStandardMaterial({ color: 0x8f6239, roughness: 0.78, metalness: 0.04 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xd9a83c, roughness: 0.26, metalness: 0.88 }),
  ivory: new THREE.MeshStandardMaterial({ color: 0xf1ece1, roughness: 0.76, metalness: 0.02 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x73828f, roughness: 0.35, metalness: 0.75 }),
  skin: new THREE.MeshStandardMaterial({ color: 0xd49c73, roughness: 0.65, metalness: 0.02 }),
  darkCloth: new THREE.MeshStandardMaterial({ color: 0x26313d, roughness: 0.85, metalness: 0.02 }),
  tire: new THREE.MeshStandardMaterial({ color: 0x1d2124, roughness: 0.92, metalness: 0.05 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x99c8e8, roughness: 0.14, metalness: 0.55 }),
  leafRich: new THREE.MeshStandardMaterial({ color: 0x3f7543, roughness: 0.82, metalness: 0.02 }),
  leafDark: new THREE.MeshStandardMaterial({ color: 0x2f5a34, roughness: 0.86, metalness: 0.02 }),
  cropGold: new THREE.MeshStandardMaterial({ color: 0xd8b146, roughness: 0.84, metalness: 0.02 }),
  marigold: new THREE.MeshStandardMaterial({ color: 0xf29f24, roughness: 0.68, metalness: 0.04 }),
  crimson: new THREE.MeshStandardMaterial({ color: 0xc93f32, roughness: 0.66, metalness: 0.05 }),
  canvasCream: new THREE.MeshStandardMaterial({ color: 0xe6dcc8, roughness: 0.86, metalness: 0.02 }),
  headlight: new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffd770,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  }),
  beacon: new THREE.MeshStandardMaterial({
    color: 0xff6b52,
    emissive: 0xff4526,
    emissiveIntensity: 1.2,
    roughness: 0.25,
  }),
  stageBulb: new THREE.MeshStandardMaterial({
    color: 0xffe49a,
    emissive: 0xffb845,
    emissiveIntensity: 0.85,
    roughness: 0.3,
  }),
  wicker: new THREE.MeshStandardMaterial({ color: 0xb78852, roughness: 0.92, metalness: 0.02 }),
  headlightCone: new THREE.MeshBasicMaterial({
    color: 0xffe49a,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  }),
  lanternPool: new THREE.MeshBasicMaterial({
    color: 0xffc668,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  }),
  reconCone: new THREE.MeshBasicMaterial({
    color: 0x6cb8ff,
    transparent: true,
    opacity: 0.17,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  }),
  trenchDuckboard: new THREE.MeshStandardMaterial({ color: 0x7c5432, roughness: 0.9, metalness: 0.02 }),
  concreteBase: new THREE.MeshStandardMaterial({ color: 0x9aa0a4, roughness: 0.86, metalness: 0.08 }),
  fireArcReady: new THREE.MeshBasicMaterial({
    color: 0x7ce0a8,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  }),
  fireArcVolley: new THREE.MeshBasicMaterial({
    color: 0xf4c84d,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  }),
};

const SHARED_MAT_SET = new Set<THREE.Material>(Object.values(SHARED_MATS));

export function disposeModelResources(root: THREE.Object3D): void {
  const seenGeos = new Set<THREE.BufferGeometry>();
  const seenMats = new Set<THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !seenGeos.has(mesh.geometry)) {
      seenGeos.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      for (const m of mat) {
        if (m && !SHARED_MAT_SET.has(m) && !seenMats.has(m)) {
          seenMats.add(m);
          m.dispose();
        }
      }
    } else if (mat && !SHARED_MAT_SET.has(mat) && !seenMats.has(mat)) {
      seenMats.add(mat);
      mat.dispose();
    }
  });
}

function makeLanternPool(radius = 2.8, y = 0.14): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CircleGeometry(radius, 20), SHARED_MATS.lanternPool);
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  return m;
}

export function setNightEmissiveIntensity(nightFactor: number): void {
  const boost = 0.75 + nightFactor * 2.1;
  SHARED_MATS.headlight.emissiveIntensity = boost;
  SHARED_MATS.stageBulb.emissiveIntensity = 0.65 + nightFactor * 2.3;
  SHARED_MATS.beacon.emissiveIntensity = 1.0 + nightFactor * 1.9;
  SHARED_MATS.headlightCone.opacity = nightFactor * 0.19;
  SHARED_MATS.lanternPool.opacity = nightFactor * 0.22;
}

function makeHeadlightCones(zFront: number, yPos: number, spreadX: number, length = 4.6): THREE.Group {
  const group = new THREE.Group();
  for (const sx of [-spreadX, spreadX]) {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(1.15, length, 10, 1, true),
      SHARED_MATS.headlightCone
    );
    cone.rotation.x = -Math.PI / 2;
    cone.position.set(sx, yPos, zFront + length / 2);
    group.add(cone);
  }
  return group;
}

function makeShadowPlane(tex: THREE.CanvasTexture, radius: number): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2.1, radius * 2.1), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.05;
  return m;
}

function makeFactionMat(colorHex: string, roughness = 0.58, metalness = 0.1): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: colorHex, roughness, metalness });
}

function makeFlagClothMat(colorHex: string, flagTex?: THREE.CanvasTexture): THREE.MeshStandardMaterial {
  if (flagTex) {
    return new THREE.MeshStandardMaterial({
      map: flagTex,
      color: 0xffffff,
      roughness: 0.62,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
  }
  return new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.62,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
}

function makeGlowWindowMat(textures: ProceduralTextureSet): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map: textures.glowWindow,
    emissiveMap: textures.glowWindow,
    emissive: 0xffb94d,
    emissiveIntensity: 0.55,
    roughness: 0.45,
  });
}

function makeStoneLion(x: number, y: number, z: number): THREE.Group {
  const lion = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.62), SHARED_MATS.stone);
  base.position.y = 0.12;
  lion.add(base);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.42), SHARED_MATS.stone);
  body.position.set(0, 0.38, -0.02);
  body.castShadow = true;
  lion.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), SHARED_MATS.ivory);
  head.position.set(0, 0.62, 0.12);
  lion.add(head);
  const mane = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.2, 0.16, 8), SHARED_MATS.marigold);
  mane.position.set(0, 0.58, 0.05);
  lion.add(mane);
  lion.position.set(x, y, z);
  return lion;
}

export interface ProvinceHubHandle {
  group: THREE.Group;
  flagMesh: THREE.Mesh;
  flagMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  haloMesh: THREE.Mesh;
  haloMat: THREE.MeshBasicMaterial;
  winMat: THREE.MeshStandardMaterial;
}

export function createProvinceHubModel(textures: ProceduralTextureSet): ProvinceHubHandle {
  const group = new THREE.Group();

  const roofMat = new THREE.MeshStandardMaterial({
    map: textures.roofTile,
    roughness: 0.7,
    metalness: 0.08,
  });
  const brickMat = new THREE.MeshStandardMaterial({
    map: textures.brickWall,
    roughness: 0.82,
    metalness: 0.02,
  });
  const plinthMat = new THREE.MeshStandardMaterial({
    map: textures.stonePlinth,
    roughness: 0.86,
    metalness: 0.04,
  });
  const winMat = makeGlowWindowMat(textures);
  const flagMat = makeFlagClothMat('#9aa6b2');
  const trimMat = makeFactionMat('#9aa6b2', 0.48, 0.18);

  group.add(makeShadowPlane(textures.contactShadow, 4.6));

  // Capture perimeter ring on ground
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const haloMesh = new THREE.Mesh(new THREE.RingGeometry(7.2, 7.65, 48), haloMat);
  haloMesh.rotation.x = -Math.PI / 2;
  haloMesh.position.y = 0.12;
  group.add(haloMesh);

  // Inner loyalty ring
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xf5f2eb,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ringMesh = new THREE.Mesh(new THREE.RingGeometry(3.65, 4.05, 40), ringMat);
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.position.y = 0.16;
  group.add(ringMesh);

  // Stepped carved stone Durbar plinth
  const plinth1 = new THREE.Mesh(new THREE.CylinderGeometry(3.35, 3.7, 0.48, 8), plinthMat);
  plinth1.position.y = 0.24;
  plinth1.receiveShadow = true;
  plinth1.castShadow = true;
  group.add(plinth1);

  const plinth2 = new THREE.Mesh(new THREE.BoxGeometry(4.25, 0.4, 4.25), plinthMat);
  plinth2.position.y = 0.66;
  plinth2.receiveShadow = true;
  plinth2.castShadow = true;
  group.add(plinth2);

  // Guardian stone entrance lions
  group.add(makeStoneLion(-1.05, 0.46, 2.38));
  group.add(makeStoneLion(1.05, 0.46, 2.38));

  // Front marigold garland step trim
  const stepTrim = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.26), SHARED_MATS.marigold);
  stepTrim.position.set(0, 0.88, 2.15);
  group.add(stepTrim);

  // Brick pavilion core
  const core = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.9, 2.8), brickMat);
  core.position.y = 1.78;
  core.castShadow = true;
  core.receiveShadow = true;
  group.add(core);

  // Carved glowing Newari windows on all four faces
  const winGeo = new THREE.PlaneGeometry(0.92, 0.88);
  const wFront = new THREE.Mesh(winGeo, winMat);
  wFront.position.set(0, 1.78, 1.42);
  group.add(wFront);
  const wBack = new THREE.Mesh(winGeo, winMat);
  wBack.position.set(0, 1.78, -1.42);
  wBack.rotation.y = Math.PI;
  group.add(wBack);
  const wLeft = new THREE.Mesh(winGeo, winMat);
  wLeft.position.set(-1.42, 1.78, 0);
  wLeft.rotation.y = -Math.PI / 2;
  group.add(wLeft);
  const wRight = new THREE.Mesh(winGeo, winMat);
  wRight.position.set(1.42, 1.78, 0);
  wRight.rotation.y = Math.PI / 2;
  group.add(wRight);

  // Wooden colonnade pillars
  for (const sx of [-1.62, 1.62]) {
    for (const sz of [-1.62, 1.62]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.85, 8), SHARED_MATS.darkWood);
      col.position.set(sx, 1.72, sz);
      col.castShadow = true;
      group.add(col);
      // Hanging corner brass pagoda bells
      const bell = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.22, 8), SHARED_MATS.brass);
      bell.position.set(sx * 1.28, 2.52, sz * 1.28);
      group.add(bell);
    }
  }

  // First flared pagoda roof
  const roof1 = new THREE.Mesh(new THREE.ConeGeometry(3.15, 0.98, 4), roofMat);
  roof1.rotation.y = Math.PI / 4;
  roof1.position.y = 3.04;
  roof1.castShadow = true;
  group.add(roof1);

  // Faction-colored awning fascia trim
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(3.04, 0.24, 3.04), trimMat);
  fascia.position.y = 2.68;
  group.add(fascia);

  // Upper chamber with glow window
  const upper = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.15, 1.75), brickMat);
  upper.position.y = 3.68;
  upper.castShadow = true;
  group.add(upper);

  const uWinF = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.56), winMat);
  uWinF.position.set(0, 3.7, 0.89);
  group.add(uWinF);
  const uWinB = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.56), winMat);
  uWinB.position.set(0, 3.7, -0.89);
  uWinB.rotation.y = Math.PI;
  group.add(uWinB);

  // Top pagoda roof
  const roof2 = new THREE.Mesh(new THREE.ConeGeometry(2.15, 1.08, 4), roofMat);
  roof2.rotation.y = Math.PI / 4;
  roof2.position.y = 4.64;
  roof2.castShadow = true;
  group.add(roof2);

  // Glistening double-tiered brass gajur pinnacle
  const gajurBase = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), SHARED_MATS.brass);
  gajurBase.position.y = 5.24;
  group.add(gajurBase);
  const pinnacle = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.92, 10), SHARED_MATS.brass);
  pinnacle.position.y = 5.66;
  pinnacle.castShadow = true;
  group.add(pinnacle);

  // Side flagpole whose custom UV-mapped banner rises with loyalty
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 6.4, 8), SHARED_MATS.brass);
  pole.position.set(2.85, 3.2, 2.2);
  pole.castShadow = true;
  group.add(pole);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), SHARED_MATS.brass);
  finial.position.set(2.85, 6.45, 2.2);
  group.add(finial);

  const flagGeo = new THREE.PlaneGeometry(2.1, 1.3, 4, 2);
  flagGeo.translate(1.05, 0, 0);
  const flagMesh = new THREE.Mesh(flagGeo, flagMat);
  flagMesh.position.set(2.88, 3.85, 2.2);
  flagMesh.castShadow = true;
  group.add(flagMesh);

  return { group, flagMesh, flagMat, trimMat, ringMesh, ringMat, haloMesh, haloMat, winMat };
}

export function createBuildingModel(
  type: BuildingType,
  colorHex: string,
  textures: ProceduralTextureSet,
  flagTex?: THREE.CanvasTexture,
  tier: 1 | 2 | 3 = 1
): {
  group: THREE.Group;
  radar?: THREE.Object3D;
  reconCone?: THREE.Mesh;
  selectRing: THREE.Mesh;
  shelterAura?: THREE.Mesh;
  winMat: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();
  const facMat = makeFactionMat(colorHex, 0.56, 0.1);
  const flagMat = makeFlagClothMat(colorHex, flagTex);
  const roofMat = new THREE.MeshStandardMaterial({ map: textures.roofTile, roughness: 0.72, metalness: 0.08 });
  const brickMat = new THREE.MeshStandardMaterial({ map: textures.brickWall, roughness: 0.84, metalness: 0.02 });
  const plinthMat = new THREE.MeshStandardMaterial({
    map: textures.stonePlinth,
    normalMap: textures.stonePlinthNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.88,
    metalness: 0.04,
  });
  const deckMat = new THREE.MeshStandardMaterial({ map: textures.woodDeck, roughness: 0.82, metalness: 0.04 });
  const winMat = makeGlowWindowMat(textures);
  let radar: THREE.Object3D | undefined;
  let reconCone: THREE.Mesh | undefined;
  let shelterAura: THREE.Mesh | undefined;

  const rad =
    type === 'hq'
      ? 3.1
      : type === 'tv_studio'
      ? 2.6
      : type === 'rally_stage'
      ? 2.3
      : type === 'print_press'
      ? 2.2
      : type === 'storm_shelter'
      ? 2.1
      : type === 'tea_stall'
      ? 1.9
      : 1.7;

  group.add(makeShadowPlane(textures.contactShadow, rad * 1.1));

  const selMat = new THREE.MeshBasicMaterial({
    color: 0xf7e19c,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const selectRing = new THREE.Mesh(new THREE.RingGeometry(rad + 0.15, rad + 0.5, 32), selMat);
  selectRing.rotation.x = -Math.PI / 2;
  selectRing.position.y = 0.14;
  selectRing.visible = false;
  group.add(selectRing);

  if (type === 'hq') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.52, 4.5), plinthMat);
    base.position.y = 0.26;
    base.receiveShadow = true;
    base.castShadow = true;
    group.add(base);

    const body = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.95, 3.2), brickMat);
    body.position.y = 1.44;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Carved Newari glow windows on front facade
    for (const wx of [-1.25, 0, 1.25]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.72), winMat);
      win.position.set(wx, 1.48, 1.62);
      group.add(win);
    }

    const band = new THREE.Mesh(new THREE.BoxGeometry(4.38, 0.34, 3.38), facMat);
    band.position.y = 2.24;
    group.add(band);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.45, 1.3, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.22, 1, 0.95);
    roof.position.y = 3.04;
    roof.castShadow = true;
    group.add(roof);

    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.24, 1.15, 8), SHARED_MATS.brass);
    spire.position.y = 3.96;
    group.add(spire);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), SHARED_MATS.brass);
    orb.position.y = 4.6;
    group.add(orb);

    // Front porch pillars + warm corner lanterns
    for (const sx of [-1.45, -0.5, 0.5, 1.45]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 1.55, 8), SHARED_MATS.ivory);
      p.position.set(sx, 1.26, 1.9);
      group.add(p);
    }
    for (const sx of [-1.9, 1.9]) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), SHARED_MATS.stageBulb);
      lamp.position.set(sx, 2.02, 1.98);
      group.add(lamp);
    }

    // Twin front custom-UV party banners
    for (const sx of [-2.25, 2.25]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 3.6, 6), SHARED_MATS.brass);
      pole.position.set(sx, 1.8, 1.8);
      group.add(pole);
      const clothGeo = new THREE.PlaneGeometry(1.15, 0.72);
      const cloth = new THREE.Mesh(clothGeo, flagMat);
      cloth.position.set(sx + (sx < 0 ? -0.56 : 0.56), 3.16, 1.8);
      group.add(cloth);
    }
  } else if (type === 'rally_stage') {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.55, 2.9), deckMat);
    deck.position.y = 0.275;
    deck.castShadow = true;
    deck.receiveShadow = true;
    group.add(deck);

    // Marigold footlights along stage edge
    for (const lx of [-1.4, -0.7, 0, 0.7, 1.4]) {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 6), SHARED_MATS.stageBulb);
      bulb.position.set(lx, 0.6, 1.38);
      group.add(bulb);
    }

    // Backdrop framed with custom party banner
    const backdropFrame = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.05, 0.22), facMat);
    backdropFrame.position.set(0, 1.52, -1.2);
    backdropFrame.castShadow = true;
    group.add(backdropFrame);

    const backdropFlag = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.65), flagMat);
    backdropFlag.position.set(0, 1.54, -1.07);
    group.add(backdropFlag);

    for (const sx of [-1.7, 1.7]) {
      const truss = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.45, 0.22), SHARED_MATS.steel);
      truss.position.set(sx, 1.65, 0.92);
      group.add(truss);
      const speaker = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.14, 0.56, 8), SHARED_MATS.brass);
      speaker.rotation.x = Math.PI / 2;
      speaker.position.set(sx, 2.4, 1.18);
      group.add(speaker);
      const sub = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.36), SHARED_MATS.darkCloth);
      sub.position.set(sx, 0.85, 0.98);
      group.add(sub);
    }

    const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.18, 2.7), SHARED_MATS.canvasCream);
    canopy.position.set(0, 2.75, -0.05);
    canopy.castShadow = true;
    group.add(canopy);

    const podium = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.85, 0.45), SHARED_MATS.darkWood);
    podium.position.set(0, 0.96, 0.68);
    group.add(podium);
    const mic = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.35, 6), SHARED_MATS.steel);
    mic.position.set(0, 1.5, 0.72);
    group.add(mic);
  } else if (type === 'tea_stall') {
    const floor = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.24, 2.45), plinthMat);
    floor.position.y = 0.12;
    floor.receiveShadow = true;
    group.add(floor);

    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.85, 0.72), deckMat);
    counter.position.set(0, 0.65, 0.55);
    counter.castShadow = true;
    group.add(counter);

    const kettle = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.38, 10), SHARED_MATS.brass);
    kettle.position.set(0.55, 1.26, 0.55);
    group.add(kettle);
    const kettleLid = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), SHARED_MATS.brass);
    kettleLid.position.set(0.55, 1.48, 0.55);
    group.add(kettleLid);

    // Small glass chai cups
    for (const cx of [-0.45, -0.18, 0.08]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.16, 6), SHARED_MATS.ivory);
      cup.position.set(cx, 1.15, 0.65);
      group.add(cup);
    }

    for (const sx of [-1.25, 1.25]) {
      for (const sz of [-0.95, 0.95]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.98, 6), SHARED_MATS.darkWood);
        post.position.set(sx, 1.15, sz);
        group.add(post);
      }
    }

    const awningMat = new THREE.MeshStandardMaterial({
      map: textures.awningStripe,
      roughness: 0.82,
      metalness: 0.02,
    });
    const awning = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.16, 2.85), awningMat);
    awning.position.set(0, 2.2, 0.05);
    awning.rotation.x = 0.12;
    awning.castShadow = true;
    group.add(awning);

    const trimStrip = new THREE.Mesh(new THREE.BoxGeometry(3.36, 0.14, 0.1), facMat);
    trimStrip.position.set(0, 2.02, 1.44);
    group.add(trimStrip);

    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.26, 0.45), SHARED_MATS.warmWood);
    bench.position.set(0, 0.38, -0.78);
    group.add(bench);
  } else if (type === 'print_press') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.35, 3.05), plinthMat);
    base.position.y = 0.175;
    group.add(base);

    const hall = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.75, 2.4), SHARED_MATS.ivory);
    hall.position.y = 1.2;
    hall.castShadow = true;
    group.add(hall);

    for (const wx of [-0.88, 0.88]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.56), winMat);
      win.position.set(wx, 1.1, 1.22);
      group.add(win);
    }

    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.28, 2.85), facMat);
    roof.position.y = 2.2;
    roof.rotation.z = 0.08;
    roof.castShadow = true;
    group.add(roof);

    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 1.42, 8), brickMat);
    chimney.position.set(1.0, 2.88, -0.6);
    group.add(chimney);
    const chimneyCap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.22, 0.16, 8), SHARED_MATS.darkWood);
    chimneyCap.position.set(1.0, 3.62, -0.6);
    group.add(chimneyCap);

    const sign = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.52, 0.14), SHARED_MATS.brass);
    sign.position.set(0, 1.76, 1.28);
    group.add(sign);

    // Stacked manifesto paper crate
    const stack = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.55, 0.55), SHARED_MATS.canvasCream);
    stack.position.set(-1.12, 0.58, 1.38);
    group.add(stack);
  } else if (type === 'broadcast_tower') {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.64, 0.36, 8), plinthMat);
    pad.position.y = 0.18;
    group.add(pad);

    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.96, 4.45, 4), SHARED_MATS.steel);
    tower.position.y = 2.4;
    tower.castShadow = true;
    group.add(tower);

    // Cross-bracing rings
    for (const ry of [1.4, 2.55, 3.6]) {
      const s = 1.0 - ry * 0.14;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.72 * s, 0.06, 6, 4), facMat);
      ring.rotation.x = Math.PI / 2;
      ring.rotation.z = Math.PI / 4;
      ring.position.y = ry;
      group.add(ring);
    }

    const dishGroup = new THREE.Group();
    dishGroup.position.y = 4.65;
    const dish = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.5, 12), facMat);
    dish.rotation.x = Math.PI / 2.2;
    dishGroup.add(dish);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.25, 6), SHARED_MATS.brass);
    mast.position.y = 0.58;
    dishGroup.add(mast);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), SHARED_MATS.beacon);
    tip.position.y = 1.24;
    dishGroup.add(tip);
    group.add(dishGroup);
    radar = dishGroup;
  } else if (type === 'storm_shelter') {
    // Reinforced alpine Storm Shelter with stone berm, A-frame metal roof, warm refuge lantern & protective aura
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.4, 3.2), plinthMat);
    base.position.y = 0.2;
    base.receiveShadow = true;
    base.castShadow = true;
    group.add(base);

    const wall = new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.3, 2.4), plinthMat);
    wall.position.y = 1.05;
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);

    // Steeply pitched slate-steel A-frame roof built to shed blizzards
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.45, 1.6, 4), SHARED_MATS.steel);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.18, 1.0, 0.96);
    roof.position.y = 2.38;
    roof.castShadow = true;
    group.add(roof);

    // Faction stripe across front gable
    const gable = new THREE.Mesh(new THREE.BoxGeometry(2.98, 0.24, 0.16), facMat);
    gable.position.set(0, 1.72, 1.24);
    group.add(gable);

    // Warm glowing lantern porch & timber door
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.1, 0.14), SHARED_MATS.darkWood);
    door.position.set(0, 0.94, 1.22);
    group.add(door);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), SHARED_MATS.stageBulb);
    lantern.position.set(0, 1.9, 1.38);
    group.add(lantern);

    // Stone stove chimney + timber firewood rack
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.2, 8), SHARED_MATS.steel);
    chimney.position.set(0.85, 2.85, -0.5);
    group.add(chimney);
    const logs = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.45, 0.48), SHARED_MATS.warmWood);
    logs.position.set(-1.15, 0.62, 1.0);
    group.add(logs);

    // Soft jade ground refuge aura ring
    const auraMat = new THREE.MeshBasicMaterial({
      color: 0x7ce0a8,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    shelterAura = new THREE.Mesh(
      new THREE.RingGeometry(STORM_SHELTER_RADIUS - 0.35, STORM_SHELTER_RADIUS, 48),
      auraMat
    );
    shelterAura.rotation.x = -Math.PI / 2;
    shelterAura.position.y = 0.12;
    group.add(shelterAura);
  } else if (type === 'tv_studio') {
    // Nationwide Radio & TV Broadcast Studio compound with twin satellite dishes & tall mast
    const pad = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.42, 4.0), plinthMat);
    pad.position.y = 0.21;
    pad.receiveShadow = true;
    pad.castShadow = true;
    group.add(pad);

    const studioHall = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.95, 2.5), SHARED_MATS.ivory);
    studioHall.position.set(-0.35, 1.38, 0.15);
    studioHall.castShadow = true;
    studioHall.receiveShadow = true;
    group.add(studioHall);

    // Studio control-room glow windows
    for (const wx of [-1.25, -0.35, 0.55]) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 0.62), winMat);
      w.position.set(wx, 1.48, 1.42);
      group.add(w);
    }

    const fascia = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.28, 2.66), facMat);
    fascia.position.set(-0.35, 2.38, 0.15);
    group.add(fascia);

    // "ON AIR" crimson sign bar
    const onAir = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.36, 0.16), SHARED_MATS.beacon);
    onAir.position.set(-0.35, 2.7, 1.42);
    group.add(onAir);

    // Side tall broadcast lattice tower
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.72, 6.2, 4), SHARED_MATS.steel);
    tower.position.set(1.55, 3.35, -0.85);
    tower.castShadow = true;
    group.add(tower);

    for (const ry of [1.8, 3.2, 4.6, 5.8]) {
      const s = 1 - ry * 0.11;
      const brace = new THREE.Mesh(new THREE.TorusGeometry(0.62 * s, 0.05, 6, 4), facMat);
      brace.rotation.x = Math.PI / 2;
      brace.rotation.z = Math.PI / 4;
      brace.position.set(1.55, ry, -0.85);
      group.add(brace);
    }

    // Rotating twin satellite dish array
    const dishGroup = new THREE.Group();
    dishGroup.position.set(1.55, 6.6, -0.85);
    const dish1 = new THREE.Mesh(new THREE.ConeGeometry(0.92, 0.44, 12), SHARED_MATS.ivory);
    dish1.rotation.x = Math.PI / 2.4;
    dish1.position.set(0, 0, 0.42);
    dishGroup.add(dish1);
    const dish2 = new THREE.Mesh(new THREE.ConeGeometry(0.68, 0.36, 12), facMat);
    dish2.rotation.x = -Math.PI / 2.4;
    dish2.position.set(0, 0.18, -0.4);
    dishGroup.add(dish2);
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 6), SHARED_MATS.brass);
    spire.position.y = 0.75;
    dishGroup.add(spire);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), SHARED_MATS.beacon);
    tip.position.y = 1.52;
    dishGroup.add(tip);
    group.add(dishGroup);
    radar = dishGroup;

    // Rooftop relay dish on studio hall
    const roofDish = new THREE.Mesh(new THREE.ConeGeometry(0.65, 0.32, 10), SHARED_MATS.steel);
    roofDish.position.set(-1.1, 2.75, -0.35);
    roofDish.rotation.x = 0.45;
    group.add(roofDish);
  } else if (type === 'sandbag_ring') {
    // Tier 1 (Field Sandbag Foxhole) -> Tier 2 (Reinforced Timber Bunker) -> Tier 3 (Concrete Civic Bastion)
    const sandbagMat = new THREE.MeshStandardMaterial({
      map: textures.sandbagCloth,
      normalMap: textures.sandbagNormal,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.94,
      metalness: 0.02,
    });
    const tinMat = new THREE.MeshStandardMaterial({
      map: textures.corrugatedRoof,
      roughness: 0.48,
      metalness: 0.56,
    });
    const concMat = new THREE.MeshStandardMaterial({
      map: textures.concreteWall,
      roughness: 0.84,
      metalness: 0.08,
    });

    const padRad = 2.35 + (tier - 1) * 0.25;
    const earthPad = new THREE.Mesh(
      new THREE.CylinderGeometry(padRad, padRad + 0.3, 0.24 + (tier - 1) * 0.08, tier === 3 ? 8 : 12),
      tier === 3 ? concMat : plinthMat
    );
    earthPad.position.y = 0.12 + (tier - 1) * 0.04;
    earthPad.receiveShadow = true;
    earthPad.castShadow = tier >= 2;
    group.add(earthPad);

    const floorDeck = new THREE.Mesh(new THREE.CylinderGeometry(1.75 + (tier - 1) * 0.12, 1.78 + (tier - 1) * 0.12, 0.12, 10), deckMat);
    floorDeck.position.y = 0.26 + (tier - 1) * 0.06;
    floorDeck.receiveShadow = true;
    group.add(floorDeck);

    if (tier < 3) {
      // Stacked double/triple-tier woven burlap sandbag ring
      const bagGeo = new THREE.BoxGeometry(0.78, 0.34, 0.48);
      const layers = tier === 2 ? 3 : 2;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 1.68 - Math.PI * 0.84;
        for (let ly = 0; ly < layers; ly++) {
          if (ly === 1 && !(i % 2 === 0 || i === 1 || i === 9 || tier === 2)) continue;
          if (ly === 2 && i % 2 !== 0) continue;
          const bag = new THREE.Mesh(bagGeo, sandbagMat);
          bag.position.set(Math.sin(a + ly * 0.05) * 1.88, 0.38 + ly * 0.31, Math.cos(a + ly * 0.05) * 1.88);
          bag.rotation.y = a + ly * 0.05;
          bag.castShadow = true;
          bag.receiveShadow = true;
          group.add(bag);
        }
      }
    } else {
      // Tier 3 poured-concrete crenellated parapet wall with brass bollards
      const wallSegGeo = new THREE.BoxGeometry(1.18, 1.25, 0.42);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 1.7 - Math.PI * 0.85;
        const seg = new THREE.Mesh(wallSegGeo, concMat);
        seg.position.set(Math.sin(a) * 2.05, 0.86, Math.cos(a) * 2.05);
        seg.rotation.y = a;
        seg.castShadow = true;
        seg.receiveShadow = true;
        group.add(seg);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.24, 0.46), facMat);
        cap.position.set(Math.sin(a) * 2.05, 1.54, Math.cos(a) * 2.05);
        cap.rotation.y = a;
        group.add(cap);
      }
      for (const bx of [-1.75, 1.75]) {
        const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.56, 8), SHARED_MATS.brass);
        bollard.position.set(bx, 0.52, -1.9);
        group.add(bollard);
      }
    }

    // Timber/Steel corner supports + roof upgrade across tiers
    const postH = tier === 1 ? 1.72 : tier === 2 ? 2.1 : 2.38;
    const postMat = tier === 3 ? SHARED_MATS.steel : SHARED_MATS.darkWood;
    for (const sx of [-1.3, 1.3]) {
      const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, postH, 6), postMat);
      p1.position.set(sx, postH * 0.5 + 0.18, -0.95);
      p1.castShadow = true;
      group.add(p1);
      if (tier >= 2) {
        const p2 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, postH, 6), postMat);
        p2.position.set(sx, postH * 0.5 + 0.18, 0.45);
        p2.castShadow = true;
        group.add(p2);
      }
    }

    if (tier === 1) {
      const tarp = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.1, 1.75), SHARED_MATS.canvasCream);
      tarp.position.set(0, 1.82, -0.58);
      tarp.rotation.x = 0.22;
      tarp.castShadow = true;
      group.add(tarp);
    } else if (tier === 2) {
      const roof = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.14, 2.35), tinMat);
      roof.position.set(0, 2.26, -0.22);
      roof.rotation.x = 0.12;
      roof.castShadow = true;
      group.add(roof);
      const sandRoof = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, 0.55), sandbagMat);
      sandRoof.position.set(-0.9, 2.42, -0.5);
      group.add(sandRoof);
    } else {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.28, 2.85), concMat);
      slab.position.set(0, 2.48, -0.18);
      slab.castShadow = true;
      group.add(slab);
      const truss = new THREE.Mesh(new THREE.BoxGeometry(3.92, 0.22, 0.24), SHARED_MATS.steel);
      truss.position.set(0, 2.66, 1.15);
      group.add(truss);
      const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.42, 8), SHARED_MATS.steel);
      cupola.position.set(0, 2.82, -0.25);
      group.add(cupola);
    }

    const trim = new THREE.Mesh(new THREE.BoxGeometry(tier === 3 ? 3.85 : 2.95, 0.14, 0.12), facMat);
    trim.position.set(0, tier === 1 ? 1.65 : tier === 2 ? 2.1 : 2.32, tier === 1 ? 0.28 : 0.96);
    group.add(trim);

    // Supply crate + glowing warm lantern + night ground pool
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.42, 0.48), SHARED_MATS.warmWood);
    crate.position.set(-0.75, 0.5, -0.35);
    crate.castShadow = true;
    group.add(crate);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), SHARED_MATS.stageBulb);
    lantern.position.set(0.85, tier === 1 ? 1.48 : 1.9, -0.45);
    group.add(lantern);
    group.add(makeLanternPool(2.6 + tier * 0.65, 0.15));

    // Raised faction pennant (taller for higher tiers)
    const poleH = 2.35 + (tier - 1) * 0.7;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, poleH, 6), SHARED_MATS.brass);
    pole.position.set(1.52, poleH * 0.5, 0.55);
    group.add(pole);
    const pennant = new THREE.Mesh(new THREE.PlaneGeometry(0.76 + (tier - 1) * 0.14, 0.46 + (tier - 1) * 0.06), flagMat);
    pennant.position.set(1.94, poleH - 0.3, 0.55);
    group.add(pennant);

    // Grounded tactical cover aura ring (scales with tier)
    const covRad = SANDBAG_COVER_RADIUS + (tier - 1) * 0.85;
    const coverMat = new THREE.MeshBasicMaterial({
      color: tier === 3 ? 0xf4c84d : tier === 2 ? 0x6cb8ff : 0x4cd97b,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    shelterAura = new THREE.Mesh(new THREE.RingGeometry(covRad - 0.28, covRad, 44), coverMat);
    shelterAura.rotation.x = -Math.PI / 2;
    shelterAura.position.y = 0.13;
    group.add(shelterAura);
  } else if (type === 'watch_post') {
    // Tier 1 (Timber Lookout) -> Tier 2 (Steel Cross-Braced Tower) -> Tier 3 (Concrete Signal Bastion)
    const tinMat = new THREE.MeshStandardMaterial({
      map: textures.corrugatedRoof,
      roughness: 0.46,
      metalness: 0.58,
    });
    const concMat = new THREE.MeshStandardMaterial({
      map: textures.concreteWall,
      roughness: 0.82,
      metalness: 0.08,
    });
    const sandbagMat = new THREE.MeshStandardMaterial({
      map: textures.sandbagCloth,
      normalMap: textures.sandbagNormal,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughness: 0.94,
    });

    const base = new THREE.Mesh(
      new THREE.BoxGeometry(2.75 + (tier - 1) * 0.35, 0.36 + (tier - 1) * 0.14, 2.75 + (tier - 1) * 0.35),
      tier === 3 ? concMat : plinthMat
    );
    base.position.y = 0.18 + (tier - 1) * 0.07;
    base.receiveShadow = true;
    base.castShadow = true;
    group.add(base);

    const towerH = 4.1 + (tier - 1) * 0.65;
    if (tier < 3) {
      const legMat = tier === 2 ? SHARED_MATS.steel : SHARED_MATS.darkWood;
      for (const sx of [-0.95, 0.95]) {
        for (const sz of [-0.95, 0.95]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, towerH, 7), legMat);
          leg.position.set(sx * 0.88, towerH * 0.5 + 0.15, sz * 0.88);
          leg.rotation.z = sx > 0 ? 0.08 : -0.08;
          leg.rotation.x = sz > 0 ? -0.08 : 0.08;
          leg.castShadow = true;
          group.add(leg);
        }
      }
      const brace = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 1.9), SHARED_MATS.steel);
      brace.position.y = towerH * 0.5;
      group.add(brace);
      if (tier === 2) {
        // Sandbagged base apron on Tier 2
        for (const sx of [-1.25, 1.25]) {
          const sb = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 2.2), sandbagMat);
          sb.position.set(sx, 0.52, 0);
          sb.castShadow = true;
          group.add(sb);
        }
      }
    } else {
      // Tier 3 solid octagonal concrete signal bunker shaft
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.48, towerH, 8), concMat);
      shaft.position.y = towerH * 0.5 + 0.25;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      group.add(shaft);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.38, 0.34, 8), facMat);
      band.position.y = towerH * 0.62;
      group.add(band);
    }

    // Elevated lookout platform & railings / Tier 3 glass cabin
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.45 + (tier - 1) * 0.25, 0.24, 2.45 + (tier - 1) * 0.25), deckMat);
    deck.position.y = towerH;
    deck.castShadow = true;
    deck.receiveShadow = true;
    group.add(deck);

    if (tier === 3) {
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.05, 2.2), SHARED_MATS.glass);
      cabin.position.y = towerH + 0.62;
      group.add(cabin);
      const trimBand = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.26, 2.35), facMat);
      trimBand.position.y = towerH + 1.18;
      group.add(trimBand);
    } else {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.58, 2.38), facMat);
      rail.position.y = towerH + 0.36;
      rail.castShadow = true;
      group.add(rail);
    }

    // Corrugated tin lookout canopy / Tier 3 steel radar roof
    const canopyY = towerH + (tier === 3 ? 1.72 : 1.65);
    const canopy = new THREE.Mesh(
      new THREE.ConeGeometry(2.05 + (tier - 1) * 0.22, 0.92, tier === 3 ? 8 : 4),
      tier === 3 ? SHARED_MATS.steel : tinMat
    );
    canopy.rotation.y = Math.PI / 4;
    canopy.position.y = canopyY;
    canopy.castShadow = true;
    group.add(canopy);

    for (const sx of [-1.05, 1.05]) {
      for (const sz of [-1.05, 1.05]) {
        const cp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 6), SHARED_MATS.steel);
        cp.position.set(sx, towerH + 0.95, sz);
        group.add(cp);
      }
    }
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), SHARED_MATS.stageBulb);
    lamp.position.set(0, towerH + 0.9, 1.08);
    group.add(lamp);
    group.add(makeLanternPool(3.2 + tier * 0.5, 0.14));

    // Rotating intel radar dish assembly (dual dishes on Tier 3)
    const dishGroup = new THREE.Group();
    dishGroup.position.y = canopyY + 0.55;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.95 + (tier - 1) * 0.3, 6), SHARED_MATS.brass);
    mast.position.y = 0.3;
    dishGroup.add(mast);
    const dish = new THREE.Mesh(new THREE.ConeGeometry(0.76 + (tier - 1) * 0.14, 0.36, 12), SHARED_MATS.ivory);
    dish.rotation.x = Math.PI / 2.3;
    dish.position.set(0, 0.62, 0.24);
    dishGroup.add(dish);
    if (tier === 3) {
      const dish2 = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.28, 12), facMat);
      dish2.rotation.x = -Math.PI / 2.3;
      dish2.position.set(0, 0.85, -0.22);
      dishGroup.add(dish2);
    }
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), SHARED_MATS.beacon);
    tip.position.y = 1.02 + (tier - 1) * 0.22;
    dishGroup.add(tip);
    group.add(dishGroup);
    radar = dishGroup;

    // Ground intel radar radius ring
    const intelRad = WATCH_POST_INTEL_RADIUS * (1 + (tier - 1) * 0.14);
    const intelMat = new THREE.MeshBasicMaterial({
      color: tier === 3 ? 0xf4c84d : 0x6cb8ff,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    shelterAura = new THREE.Mesh(new THREE.RingGeometry(intelRad - 0.32, intelRad, 48), intelMat);
    shelterAura.rotation.x = -Math.PI / 2;
    shelterAura.position.y = 0.11;
    group.add(shelterAura);

    // Translucent rotating recon sweep cone (bright map, intel wedge only)
    const coneRange = WATCH_POST_RECON_RANGE * (1 + (tier - 1) * 0.18);
    const halfAngle = WATCH_POST_RECON_CONE_HALF_ANGLE * (1 + (tier - 1) * 0.12);
    // CircleGeometry starts along +X; rotating flat onto XZ and aligning center angle to +Z
    const wedgeGeo = new THREE.CircleGeometry(coneRange, 22, -halfAngle, halfAngle * 2);
    wedgeGeo.rotateX(Math.PI / 2);
    wedgeGeo.rotateY(-Math.PI / 2);
    reconCone = new THREE.Mesh(wedgeGeo, SHARED_MATS.reconCone);
    reconCone.position.y = 0.16;
    group.add(reconCone);
  } else {
    // Barricade / Roadside gate
    for (const sx of [-1.2, 1.2]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.92, 0.36), SHARED_MATS.darkWood);
      post.position.set(sx, 0.96, 0);
      post.castShadow = true;
      group.add(post);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), SHARED_MATS.stageBulb);
      cap.position.set(sx, 1.98, 0);
      group.add(cap);
    }
    const bar1 = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.36, 0.24), facMat);
    bar1.position.set(0, 1.22, 0);
    bar1.castShadow = true;
    group.add(bar1);
    const bar2 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.28, 0.2), SHARED_MATS.ivory);
    bar2.position.set(0, 0.65, 0);
    group.add(bar2);
    const flagMini = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.42), flagMat);
    flagMini.position.set(0, 1.68, 0);
    group.add(flagMini);
  }

  return { group, radar, reconCone, selectRing, shelterAura, winMat };
}

export function createResourceNodeModel(type: ResourceType, textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  group.add(makeShadowPlane(textures.contactShadow, 1.9));

  if (type === 'funds') {
    // Local Co-op Bazaar stall with striped awning
    const rug = new THREE.Mesh(
      new THREE.CylinderGeometry(1.58, 1.68, 0.16, 8),
      new THREE.MeshStandardMaterial({ map: textures.stonePlinth, roughness: 0.9 })
    );
    rug.position.y = 0.08;
    group.add(rug);
    const canopy = new THREE.Mesh(
      new THREE.ConeGeometry(1.55, 0.92, 6),
      new THREE.MeshStandardMaterial({ map: textures.awningStripe, roughness: 0.78 })
    );
    canopy.position.y = 1.68;
    canopy.castShadow = true;
    group.add(canopy);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 0.55), SHARED_MATS.warmWood);
      crate.position.set(Math.cos(a) * 0.68, 0.36, Math.sin(a) * 0.68);
      crate.castShadow = true;
      group.add(crate);
    }
    const coin1 = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.14, 12), SHARED_MATS.brass);
    coin1.position.y = 0.68;
    group.add(coin1);
    const coin2 = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 12), SHARED_MATS.brass);
    coin2.position.set(0.18, 0.82, 0.06);
    group.add(coin2);
  } else if (type === 'materials') {
    // Timber & Stone quarry cluster
    for (const [ox, oz, s] of [
      [-0.62, -0.4, 1.12],
      [0.66, -0.3, 0.92],
      [0.0, 0.68, 0.96],
    ]) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.13 * s, 0.18 * s, 1.0 * s, 6), SHARED_MATS.darkWood);
      trunk.position.set(ox, 0.5 * s, oz);
      trunk.castShadow = true;
      group.add(trunk);
      const crownLow = new THREE.Mesh(new THREE.ConeGeometry(0.72 * s, 1.15 * s, 7), SHARED_MATS.leafDark);
      crownLow.position.set(ox, 1.25 * s, oz);
      crownLow.castShadow = true;
      group.add(crownLow);
      const crownTop = new THREE.Mesh(new THREE.ConeGeometry(0.52 * s, 1.05 * s, 7), SHARED_MATS.leafRich);
      crownTop.position.set(ox, 1.85 * s, oz);
      crownTop.castShadow = true;
      group.add(crownTop);
    }
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.52, 0), SHARED_MATS.stone);
    rock.position.set(0.2, 0.32, -0.5);
    rock.castShadow = true;
    group.add(rock);
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.9, 7), SHARED_MATS.warmWood);
    log.rotation.z = Math.PI / 2;
    log.position.set(-0.2, 0.16, 0.1);
    group.add(log);
  } else {
    // Goodwill terraced farm / marigold square
    const plot = new THREE.Mesh(
      new THREE.BoxGeometry(2.65, 0.24, 2.25),
      new THREE.MeshStandardMaterial({ map: textures.woodDeck, roughness: 0.85 })
    );
    plot.position.y = 0.12;
    group.add(plot);
    for (const sz of [-0.62, 0, 0.62]) {
      const row = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.28, 0.4), SHARED_MATS.cropGold);
      row.position.set(0, 0.34, sz);
      row.castShadow = true;
      group.add(row);
      for (const mx of [-0.72, 0, 0.72]) {
        const flower = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 6), SHARED_MATS.marigold);
        flower.position.set(mx, 0.54, sz);
        group.add(flower);
      }
    }
    const parasol = new THREE.Mesh(new THREE.ConeGeometry(0.88, 0.46, 8), SHARED_MATS.crimson);
    parasol.position.set(0, 1.62, 0);
    parasol.castShadow = true;
    group.add(parasol);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.4, 6), SHARED_MATS.darkWood);
    stem.position.y = 0.8;
    group.add(stem);
  }

  return group;
}

export interface UnitLimbs {
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  head: THREE.Group;
  torso: THREE.Object3D;
}

export interface UnitVisualHandle {
  group: THREE.Group;
  body: THREE.Group;
  selectRing: THREE.Mesh;
  statusRing: THREE.Mesh;
  moraleBarBg: THREE.Mesh;
  moraleBarFill: THREE.Mesh;
  headlightCones?: THREE.Group;
  limbs?: UnitLimbs;
  fireArc?: THREE.Mesh;
}

export function createUnitModel(
  type: UnitType,
  colorHex: string,
  textures: ProceduralTextureSet,
  flagTex?: THREE.CanvasTexture
): UnitVisualHandle {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  let headlightCones: THREE.Group | undefined;
  let limbs: UnitLimbs | undefined;

  const facMat = makeFactionMat(colorHex, 0.56, 0.08);
  const flagMat = makeFlagClothMat(colorHex, flagTex);
  const rad = type === 'jeep' ? 1.15 : type === 'hero' ? 0.98 : 0.68;

  group.add(makeShadowPlane(textures.contactShadow, rad));

  const selMat = new THREE.MeshBasicMaterial({
    color: 0xf7e19c,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  const selectRing = new THREE.Mesh(new THREE.RingGeometry(rad * 0.85, rad * 1.18, 24), selMat);
  selectRing.rotation.x = -Math.PI / 2;
  selectRing.position.y = 0.12;
  selectRing.visible = false;
  group.add(selectRing);

  // Subtle tactical status ring (green = in foxhole cover, amber/red = suppressed)
  const statusRing = new THREE.Mesh(
    new THREE.RingGeometry(rad * 1.2, rad * 1.42, 24),
    new THREE.MeshBasicMaterial({
      color: 0x4cd97b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    })
  );
  statusRing.rotation.x = -Math.PI / 2;
  statusRing.position.y = 0.11;
  statusRing.visible = false;
  group.add(statusRing);

  // Directional fire arc wedge (visible when garrisoned inside a linked trench network)
  const arcGeo = new THREE.CircleGeometry(7.2, 16, -Math.PI / 3, (Math.PI / 3) * 2);
  arcGeo.rotateX(Math.PI / 2);
  arcGeo.rotateY(-Math.PI / 2);
  const fireArc = new THREE.Mesh(arcGeo, SHARED_MATS.fireArcReady);
  fireArc.position.y = 0.14;
  fireArc.visible = false;
  group.add(fireArc);

  // Subtle floating morale bar
  const moraleBarBg = new THREE.Mesh(
    new THREE.PlaneGeometry(type === 'hero' ? 1.35 : 0.9, 0.13),
    new THREE.MeshBasicMaterial({ color: 0x111820, side: THREE.DoubleSide })
  );
  moraleBarBg.position.y = type === 'hero' ? 3.1 : type === 'banner' ? 2.7 : 2.15;
  group.add(moraleBarBg);

  const moraleBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(type === 'hero' ? 1.25 : 0.82, 0.08),
    new THREE.MeshBasicMaterial({ color: 0x4cd97b, side: THREE.DoubleSide })
  );
  moraleBarFill.position.set(0, moraleBarBg.position.y, 0.01);
  group.add(moraleBarFill);

  if (type === 'jeep') {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.55, 2.0), facMat);
    chassis.position.y = 0.52;
    chassis.castShadow = true;
    body.add(chassis);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.52, 1.06), SHARED_MATS.ivory);
    cab.position.set(0, 1.0, -0.14);
    cab.castShadow = true;
    body.add(cab);

    const wind = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.36, 0.08), SHARED_MATS.glass);
    wind.position.set(0, 1.0, 0.4);
    body.add(wind);

    // Front grille bumper & headlights
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.24, 0.1), SHARED_MATS.steel);
    grille.position.set(0, 0.52, 1.02);
    body.add(grille);
    for (const hx of [-0.42, 0.42]) {
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), SHARED_MATS.headlight);
      hl.position.set(hx, 0.58, 1.02);
      body.add(hl);
    }
    headlightCones = makeHeadlightCones(1.02, 0.45, 0.42, 4.2);
    body.add(headlightCones);

    // Rear spare tire
    const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 10), SHARED_MATS.tire);
    spare.rotation.x = Math.PI / 2;
    spare.position.set(0, 0.62, -1.04);
    body.add(spare);

    for (const [wx, wz] of [
      [-0.62, -0.62],
      [0.62, -0.62],
      [-0.62, 0.62],
      [0.62, 0.62],
    ]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.2, 12), SHARED_MATS.tire);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, 0.27, wz);
      body.add(w);
    }

    // Dual roof horn rack
    for (const hx of [-0.24, 0.24]) {
      const roofHorn = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.42, 8), SHARED_MATS.brass);
      roofHorn.rotation.x = -Math.PI / 2;
      roofHorn.position.set(hx, 1.46, 0.16);
      body.add(roofHorn);
    }

    // Custom UV flag pennant
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6), SHARED_MATS.brass);
    pole.position.set(0.42, 1.5, -0.58);
    body.add(pole);
    const flagGeo = new THREE.PlaneGeometry(0.76, 0.48);
    const flag = new THREE.Mesh(flagGeo, flagMat);
    flag.rotation.y = Math.PI / 2;
    flag.position.set(0.42, 1.72, -0.94);
    body.add(flag);
  } else {
    const scale = type === 'hero' ? 1.24 : 1.0;

    // Articulated leg pivots
    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.12 * scale, 0.44 * scale, 0);
    const lLegMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085 * scale, 0.072 * scale, 0.44 * scale, 7),
      SHARED_MATS.darkCloth
    );
    lLegMesh.position.y = -0.22 * scale;
    lLegMesh.castShadow = true;
    leftLeg.add(lLegMesh);
    body.add(leftLeg);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.12 * scale, 0.44 * scale, 0);
    const rLegMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085 * scale, 0.072 * scale, 0.44 * scale, 7),
      SHARED_MATS.darkCloth
    );
    rLegMesh.position.y = -0.22 * scale;
    rLegMesh.castShadow = true;
    rightLeg.add(rLegMesh);
    body.add(rightLeg);

    const torso = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22 * scale, 0.3 * scale, 0.72 * scale, 8),
      facMat
    );
    torso.position.y = 0.78 * scale;
    torso.castShadow = true;
    body.add(torso);

    // Articulated arm pivots (holding campaign props)
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.29 * scale, 1.06 * scale, 0);
    const lArmMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062 * scale, 0.056 * scale, 0.48 * scale, 6),
      facMat
    );
    lArmMesh.position.y = -0.22 * scale;
    lArmMesh.castShadow = true;
    leftArm.add(lArmMesh);
    const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.06 * scale, 6, 6), SHARED_MATS.skin);
    lHand.position.y = -0.46 * scale;
    leftArm.add(lHand);
    body.add(leftArm);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.29 * scale, 1.06 * scale, 0);
    const rArmMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062 * scale, 0.056 * scale, 0.48 * scale, 6),
      facMat
    );
    rArmMesh.position.y = -0.22 * scale;
    rArmMesh.castShadow = true;
    rightArm.add(rArmMesh);
    const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.06 * scale, 6, 6), SHARED_MATS.skin);
    rHand.position.y = -0.46 * scale;
    rightArm.add(rHand);
    body.add(rightArm);

    // Articulated head group + traditional peaked Dhaka Topi
    const head = new THREE.Group();
    head.position.y = 1.28 * scale;
    const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.22 * scale, 10, 10), SHARED_MATS.skin);
    headSphere.castShadow = true;
    head.add(headSphere);
    const topi = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * scale, 0.21 * scale, 0.16 * scale, 6), facMat);
    topi.position.y = 0.21 * scale;
    head.add(topi);
    body.add(head);

    limbs = { leftArm, rightArm, leftLeg, rightLeg, head, torso };

    if (type === 'volunteer') {
      const doko = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.14, 0.48, 7), SHARED_MATS.wicker);
      doko.position.set(0, 0.88, -0.28);
      doko.rotation.x = -0.18;
      body.add(doko);
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.24), SHARED_MATS.warmWood);
      crate.position.set(0.02, -0.34, 0.18);
      rightArm.add(crate);
    } else if (type === 'orator') {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.48, 10), SHARED_MATS.brass);
      horn.rotation.x = Math.PI / 2;
      horn.position.set(-0.06, -0.28, 0.34);
      rightArm.add(horn);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.03, 6, 12), SHARED_MATS.ivory);
      rim.position.set(-0.06, -0.28, 0.56);
      rightArm.add(rim);
    } else if (type === 'musician') {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.58, 10), SHARED_MATS.warmWood);
      drum.rotation.z = Math.PI / 2.2;
      drum.position.set(0, 0.78, 0.34);
      body.add(drum);
      for (const sx of [-0.28, 0.28]) {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 10), SHARED_MATS.ivory);
        ring.rotation.z = Math.PI / 2.2;
        ring.position.set(sx, 0.78 + sx * 0.12, 0.34);
        body.add(ring);
      }
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.03, 6, 12), SHARED_MATS.crimson);
      strap.position.set(0, 0.96, 0.08);
      strap.rotation.x = 0.5;
      body.add(strap);
    } else if (type === 'banner') {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 2.38, 6), SHARED_MATS.darkWood);
      pole.position.set(0.04, 0.22, 0.18);
      rightArm.add(pole);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6), SHARED_MATS.brass);
      tip.position.set(0.04, 1.44, 0.18);
      rightArm.add(tip);
      const pennant = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.6), flagMat);
      pennant.position.set(0.52, 1.0, 0.18);
      rightArm.add(pennant);
    } else if (type === 'hero') {
      const aura = new THREE.Mesh(
        new THREE.RingGeometry(0.82, 1.0, 24),
        new THREE.MeshBasicMaterial({ color: 0xf4c84d, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
      );
      aura.rotation.x = -Math.PI / 2;
      aura.position.y = 0.09;
      body.add(aura);

      const sash = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.18, 0.54), SHARED_MATS.marigold);
      sash.position.set(0, 0.94, 0);
      sash.rotation.z = 0.45;
      body.add(sash);

      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.75, 6), SHARED_MATS.brass);
      rod.position.set(-0.04, 0.5, -0.05);
      leftArm.add(rod);
      const parasol1 = new THREE.Mesh(new THREE.ConeGeometry(0.72, 0.3, 8), SHARED_MATS.brass);
      parasol1.position.set(-0.04, 1.26, -0.05);
      parasol1.castShadow = true;
      leftArm.add(parasol1);
      const parasol2 = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.24, 8), SHARED_MATS.crimson);
      parasol2.position.set(-0.04, 1.54, -0.05);
      leftArm.add(parasol2);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 6), SHARED_MATS.brass);
      finial.position.set(-0.04, 1.74, -0.05);
      leftArm.add(finial);
    }
  }

  return { group, body, selectRing, statusRing, moraleBarBg, moraleBarFill, headlightCones, limbs, fireArc };
}

export function setUnitFireArcVolleyMode(mesh: THREE.Mesh, volleyReady: boolean): void {
  const desired = volleyReady ? SHARED_MATS.fireArcVolley : SHARED_MATS.fireArcReady;
  if (mesh.material !== desired) mesh.material = desired;
}

export interface ConvoyVisualHandle {
  group: THREE.Group;
  body: THREE.Group;
  headlightCones: THREE.Group;
  beaconMesh: THREE.Mesh;
}

export function createSupplyConvoyModel(
  colorHex: string,
  cargoType: ResourceType,
  textures: ProceduralTextureSet
): ConvoyVisualHandle {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  group.add(makeShadowPlane(textures.contactShadow, 1.55));

  const facMat = makeFactionMat(colorHex, 0.52, 0.14);
  const cargoColor =
    cargoType === 'funds' ? 0xe0b23c : cargoType === 'materials' ? 0x9b744b : 0x4ca982;
  const tarpMat = new THREE.MeshStandardMaterial({ color: cargoColor, roughness: 0.84, metalness: 0.02 });

  // Heavy chassis frame
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.36, 2.85), SHARED_MATS.darkCloth);
  chassis.position.y = 0.44;
  chassis.castShadow = true;
  body.add(chassis);

  // Armored front cab
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.85, 0.96), facMat);
  cab.position.set(0, 0.98, 0.88);
  cab.castShadow = true;
  body.add(cab);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.38, 0.08), SHARED_MATS.glass);
  windshield.position.set(0, 1.12, 1.38);
  body.add(windshield);

  // Canvas-topped supply cargo bed
  const cargoBed = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.96, 1.65), tarpMat);
  cargoBed.position.set(0, 1.06, -0.52);
  cargoBed.castShadow = true;
  body.add(cargoBed);

  // Roof amber hazard beacon (per-instance material so breakdown flashes don't tint shared bulbs)
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xf4c84d,
    emissive: 0xf4c84d,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });
  const beaconMesh = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), beaconMat);
  beaconMesh.position.set(0, 1.48, 0.92);
  body.add(beaconMesh);

  // Front grille + headlights + volumetric night beam cones
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.22, 0.14), SHARED_MATS.steel);
  bumper.position.set(0, 0.48, 1.48);
  body.add(bumper);
  for (const hx of [-0.46, 0.46]) {
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 6), SHARED_MATS.headlight);
    hl.position.set(hx, 0.62, 1.44);
    body.add(hl);
  }
  const headlightCones = makeHeadlightCones(1.44, 0.5, 0.46, 5.2);
  body.add(headlightCones);

  // 6 rugged mountain tires
  for (const [wx, wz] of [
    [-0.7, 0.95],
    [0.7, 0.95],
    [-0.7, -0.25],
    [0.7, -0.25],
    [-0.7, -0.95],
    [0.7, -0.95],
  ]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.22, 12), SHARED_MATS.tire);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, 0.29, wz);
    body.add(wheel);
  }

  return { group, body, headlightCones, beaconMesh };
}

export function createSuspensionBridge(length: number): THREE.Group {
  const group = new THREE.Group();
  const deck = new THREE.Mesh(new THREE.BoxGeometry(length, 0.22, 2.4), SHARED_MATS.warmWood);
  deck.position.y = 0.55;
  deck.receiveShadow = true;
  deck.castShadow = true;
  group.add(deck);

  for (const sx of [-length / 2 + 0.3, length / 2 - 0.3]) {
    for (const sz of [-1.25, 1.25]) {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.4, 0.26), SHARED_MATS.steel);
      tower.position.set(sx, 1.2, sz);
      tower.castShadow = true;
      group.add(tower);
    }
    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 2.7), SHARED_MATS.steel);
    cross.position.set(sx, 2.3, 0);
    group.add(cross);
  }

  // Draped prayer flag colors along top cables
  const flagColors = [0x2b6cb0, 0xf5f2eb, 0xd14b34, 0x2f855a, 0xd99527];
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const fx = -length / 2 + 0.7 + t * (length - 1.4);
    const sag = Math.sin(t * Math.PI) * 0.65;
    const f = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.32, 0.04),
      new THREE.MeshBasicMaterial({ color: flagColors[i % flagColors.length] })
    );
    f.position.set(fx, 2.15 - sag, -1.25);
    group.add(f);
  }

  return group;
}

export function createTrenchSegmentModel(
  length: number,
  tier: 1 | 2 | 3,
  colorHex: string,
  textures: ProceduralTextureSet
): THREE.Group {
  const group = new THREE.Group();
  const effLen = Math.max(1.2, length - 2.4);

  // Duckboard walkway along the trench floor
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.14, effLen), SHARED_MATS.trenchDuckboard);
  board.position.y = 0.1;
  board.receiveShadow = true;
  group.add(board);

  // Cross-slats for crisp visual rhythm
  const slatCount = Math.max(2, Math.floor(effLen / 1.1));
  const slatGeo = new THREE.BoxGeometry(1.62, 0.08, 0.24);
  for (let i = 0; i < slatCount; i++) {
    const z = -effLen * 0.45 + (i / Math.max(1, slatCount - 1)) * effLen * 0.9;
    const slat = new THREE.Mesh(slatGeo, SHARED_MATS.darkWood);
    slat.position.set(0, 0.18, z);
    group.add(slat);
  }

  const wallMat =
    tier === 3
      ? new THREE.MeshStandardMaterial({ map: textures.concreteWall, roughness: 0.85, metalness: 0.08 })
      : new THREE.MeshStandardMaterial({
          map: textures.sandbagCloth,
          normalMap: textures.sandbagNormal,
          normalScale: new THREE.Vector2(0.6, 0.6),
          roughness: 0.94,
        });
  const wallH = tier === 1 ? 0.56 : tier === 2 ? 0.82 : 1.05;
  for (const sx of [-1.05, 1.05]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.46, wallH, effLen), wallMat);
    wall.position.set(sx, wallH * 0.5 + 0.05, 0);
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);
  }

  // Faction ribbon strip along top parapet edge for clear ownership
  const trimMat = makeFactionMat(colorHex, 0.55, 0.12);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, effLen * 0.9), trimMat);
  trim.position.set(1.05, wallH + 0.08, 0);
  group.add(trim);
  const trimL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, effLen * 0.9), trimMat);
  trimL.position.set(-1.05, wallH + 0.08, 0);
  group.add(trimL);

  if (tier >= 2) {
    // Overhead steel/timber cross-beams on fortified trenches
    const beamCount = Math.max(2, Math.floor(effLen / 2.8));
    for (let i = 0; i < beamCount; i++) {
      const z = -effLen * 0.35 + (i / Math.max(1, beamCount - 1)) * effLen * 0.7;
      const postL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 0.14), SHARED_MATS.darkWood);
      postL.position.set(-1.12, 0.65, z);
      group.add(postL);
      const postR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 0.14), SHARED_MATS.darkWood);
      postR.position.set(1.12, 0.65, z);
      group.add(postR);
    }
  }

  return group;
}

export function createPrayerFlagGarland(
  length: number,
  textures: ProceduralTextureSet
): { group: THREE.Group; strip: THREE.Mesh; phase: number } {
  const group = new THREE.Group();
  const poleH = 3.6;
  for (const sx of [-length / 2, length / 2]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, poleH, 6), SHARED_MATS.darkWood);
    pole.position.set(sx, poleH * 0.5, 0);
    pole.castShadow = true;
    group.add(pole);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), SHARED_MATS.brass);
    finial.position.set(sx, poleH + 0.08, 0);
    group.add(finial);
  }
  const stripGeo = new THREE.PlaneGeometry(length, 0.72, 10, 1);
  const pos = stripGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const t = x / length + 0.5;
    const sag = Math.sin(t * Math.PI) * 0.68;
    pos.setY(i, pos.getY(i) - sag);
  }
  pos.needsUpdate = true;
  stripGeo.computeVertexNormals();
  const stripMat = new THREE.MeshStandardMaterial({
    map: textures.prayerFlagGarland,
    roughness: 0.78,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const strip = new THREE.Mesh(stripGeo, stripMat);
  strip.position.y = poleH - 0.35;
  group.add(strip);
  return { group, strip, phase: Math.random() * Math.PI * 2 };
}
