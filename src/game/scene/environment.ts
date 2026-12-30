import * as THREE from 'three';
import { createPrayerFlagGarland, createSuspensionBridge, disposeModelResources } from '../models';
import {
  BRIDGE_CROSSINGS,
  HUB_FLATS,
  TERRAIN_D,
  TERRAIN_W,
  groundHeightAt,
  isOnRiver,
} from '../terrainMath';
import type { ProceduralTextureSet } from '../textures';
import type { MatchSnapshot } from '../types';

const _vec3 = new THREE.Vector3();
const _vec3b = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _color = new THREE.Color();

export class NepalEnvironment {
  readonly terrainMesh: THREE.Mesh;
  readonly terrainGeo: THREE.PlaneGeometry;
  readonly stormZoneVisuals = new Map<string, { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }>();

  private readonly scene: THREE.Scene;
  private readonly terrainMat: THREE.MeshStandardMaterial;
  private readonly waterPlane: THREE.Mesh;
  private readonly waterMat: THREE.MeshStandardMaterial;
  private readonly waterUniforms = { uTime: { value: 0 }, uSurge: { value: 0 } };
  private readonly bridgeGroups: THREE.Group[] = [];
  private readonly roadGeo: THREE.TubeGeometry;
  private readonly roadMat: THREE.MeshStandardMaterial;
  private readonly pineGeos: THREE.BufferGeometry[] = [];
  private readonly pineMats: THREE.Material[] = [];
  private readonly boulderGeo: THREE.DodecahedronGeometry;
  private readonly boulderMat: THREE.MeshStandardMaterial;
  private readonly grassGeo: THREE.BufferGeometry;
  private readonly grassMat: THREE.MeshStandardMaterial;
  private readonly grassUniforms = { uTime: { value: 0 }, uWind: { value: 1.0 } };
  private readonly prayerFlagGarlands: Array<{ group: THREE.Group; strip: THREE.Mesh; phase: number; baseY: number }> = [];
  private readonly cloudGroup = new THREE.Group();

  private readonly snowflakeTex: THREE.CanvasTexture;
  private readonly mistTex: THREE.CanvasTexture;
  private readonly rainCount = 560;
  private readonly rainGeo: THREE.BufferGeometry;
  private readonly rainMat: THREE.LineBasicMaterial;
  private readonly rainLines: THREE.LineSegments;
  private readonly rainSeeds = new Float32Array(560);
  private readonly rainX = new Float32Array(560);
  private readonly rainY = new Float32Array(560);
  private readonly rainZ = new Float32Array(560);

  private readonly splashCount = 84;
  private readonly splashGeo: THREE.RingGeometry;
  private readonly splashMat: THREE.MeshBasicMaterial;
  private readonly splashMesh: THREE.InstancedMesh;
  private readonly splashX = new Float32Array(84);
  private readonly splashY = new Float32Array(84);
  private readonly splashZ = new Float32Array(84);
  private readonly splashAge = new Float32Array(84);
  private readonly splashLife = new Float32Array(84);

  private readonly mountainSnowCount = 420;
  private readonly mountainSnowGeo: THREE.BufferGeometry;
  private readonly mountainSnowMat: THREE.PointsMaterial;
  private readonly mountainSnowPoints: THREE.Points;
  private readonly mountainSnowPhase = new Float32Array(420);

  private readonly snowCount = 520;
  private readonly snowGeo: THREE.BufferGeometry;
  private readonly snowMat: THREE.PointsMaterial;
  private readonly snowPoints: THREE.Points;
  private readonly snowPhase = new Float32Array(520);

  private readonly stormFrontGroup = new THREE.Group();
  private readonly stormWallGeo: THREE.PlaneGeometry;
  private readonly stormBandGeo: THREE.PlaneGeometry;
  private readonly stormMistMat: THREE.MeshBasicMaterial;

  private readonly valleyMistGroup = new THREE.Group();
  private readonly valleyMistGeo: THREE.PlaneGeometry;
  private readonly valleyMistMat: THREE.MeshBasicMaterial;
  private readonly valleyMistPatches: Array<{ mesh: THREE.Mesh; baseX: number; baseZ: number; speed: number; phase: number }> = [];

  private readonly stormZoneRingGeo: THREE.RingGeometry;

  constructor(scene: THREE.Scene, textures: ProceduralTextureSet, isSoftwareGl: boolean) {
    this.scene = scene;

    // 1. Terrain mesh with Himalayan belt coloring & slope cliff shader
    this.terrainGeo = new THREE.PlaneGeometry(TERRAIN_W, TERRAIN_D, 128, 96);
    this.terrainGeo.rotateX(-Math.PI / 2);

    const posAttr = this.terrainGeo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(posAttr.count * 3);
    const snowColor = new THREE.Color(0xe6edf4);
    const ridgeColor = new THREE.Color(0x8d8e8a);
    const courtColor = new THREE.Color(0xcab596);

    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const y = groundHeightAt(x, z);
      posAttr.setY(i, y);

      if (y > 9.4) {
        _color.setHex(0xf1f5f9);
      } else if (y > 6.8) {
        _color.setHex(0x8f99a3).lerp(snowColor, (y - 6.8) / 2.6);
      } else if (y > 4.4) {
        _color.setHex(0x6c7c63).lerp(ridgeColor, (y - 4.4) / 2.4);
      } else if (isOnRiver(x, z)) {
        _color.setHex(0x7ca2a8);
      } else if (z > 13) {
        const patch = Math.sin(x * 0.21) * Math.cos(z * 0.23) * 0.06;
        _color.setHex(0x9cb35b).offsetHSL(patch * 0.2, patch * 0.4, patch * 0.5);
      } else {
        const stepTint = Math.floor(y / 0.42) % 2 === 0 ? 0.04 : -0.025;
        _color.setHex(0x5f8f53).offsetHSL(0, 0, stepTint);
      }

      for (let h = 0; h < HUB_FLATS.length; h++) {
        const d = Math.hypot(x - HUB_FLATS[h].x, z - HUB_FLATS[h].z);
        if (d < 8.6) {
          const blend = 1 - Math.max(0, Math.min(1, (d - 4.2) / 4.4));
          _color.lerp(courtColor, blend * 0.72);
        }
      }

      colors[i * 3] = _color.r;
      colors[i * 3 + 1] = _color.g;
      colors[i * 3 + 2] = _color.b;
    }
    this.terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.terrainGeo.computeVertexNormals();

    this.terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: textures.terrainGrain,
      normalMap: textures.terrainNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: textures.terrainRoughness,
      roughness: 0.94,
      metalness: 0.02,
    });
    this.terrainMat.onBeforeCompile = (shader) => {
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
    this.terrainMesh = new THREE.Mesh(this.terrainGeo, this.terrainMat);
    this.terrainMesh.receiveShadow = true;
    scene.add(this.terrainMesh);

    // 2. River water surface with animated procedural current shimmer & foam ripples
    this.waterMat = new THREE.MeshStandardMaterial({
      color: 0x3f88b5,
      roughness: 0.16,
      metalness: 0.28,
      transparent: true,
      opacity: 0.88,
    });
    this.waterMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.waterUniforms.uTime;
      shader.uniforms.uSurge = this.waterUniforms.uSurge;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vWaterWorldPos;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
vWaterWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform float uTime;
uniform float uSurge;
varying vec3 vWaterWorldPos;`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
float flowSpd = mix(1.4, 3.8, uSurge);
vec2 wp = vWaterWorldPos.xz;
float r1 = sin(wp.y * 0.65 - uTime * flowSpd + sin(wp.x * 0.35) * 2.2);
float r2 = cos(wp.x * 0.85 + wp.y * 0.45 - uTime * (flowSpd * 0.72));
float caustic = smoothstep(0.55, 0.98, (r1 + r2) * 0.5);
vec3 glintCol = mix(vec3(0.76, 0.92, 1.0), vec3(0.86, 0.94, 0.98), uSurge);
diffuseColor.rgb = mix(diffuseColor.rgb, glintCol, caustic * (0.24 + uSurge * 0.14));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.24, 0.42, 0.50), uSurge * 0.32);`
        );
    };
    this.waterPlane = new THREE.Mesh(new THREE.PlaneGeometry(TERRAIN_W, TERRAIN_D), this.waterMat);
    this.waterPlane.rotation.x = -Math.PI / 2;
    this.waterPlane.position.y = 0.56;
    this.waterPlane.receiveShadow = true;
    scene.add(this.waterPlane);

    // 3. Suspension bridges & East-West highway
    for (const br of BRIDGE_CROSSINGS) {
      const mesh = createSuspensionBridge(br.length);
      mesh.position.set(br.x, 0.35, br.z);
      mesh.rotation.y = br.yaw;
      scene.add(mesh);
      this.bridgeGroups.push(mesh);
    }

    const roadCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-42, groundHeightAt(-42, 7) + 0.08, 7),
      new THREE.Vector3(-29, groundHeightAt(-29, -13) + 0.08, -13),
      new THREE.Vector3(-7, groundHeightAt(-7, -5) + 0.08, -5),
      new THREE.Vector3(12, groundHeightAt(12, -1) + 0.08, -1),
      new THREE.Vector3(41, groundHeightAt(41, 9) + 0.08, 9),
    ]);
    this.roadMat = new THREE.MeshStandardMaterial({
      map: textures.stoneRoad,
      roughness: 0.9,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    this.roadGeo = new THREE.TubeGeometry(roadCurve, 72, 0.72, 4, false);
    this.roadGeo.scale(1, 0.16, 1);
    const roadMesh = new THREE.Mesh(this.roadGeo, this.roadMat);
    roadMesh.position.y = 0.72;
    scene.add(roadMesh);

    // 4. Instanced Himalayan Deodar Pines & Alpine Boulders
    let seed = 4219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const pineLowGeo = new THREE.ConeGeometry(1.08, 1.55, 7);
    pineLowGeo.translate(0, 1.25, 0);
    const pineMidGeo = new THREE.ConeGeometry(0.84, 1.45, 7);
    pineMidGeo.translate(0, 2.05, 0);
    const pineTopGeo = new THREE.ConeGeometry(0.56, 1.25, 7);
    pineTopGeo.translate(0, 2.82, 0);
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.24, 1.1, 6);
    trunkGeo.translate(0, 0.55, 0);
    this.pineGeos.push(pineLowGeo, pineMidGeo, pineTopGeo, trunkGeo);

    const pineMat = new THREE.MeshStandardMaterial({ color: 0x3b6e49, roughness: 0.85, metalness: 0.02 });
    const pineTopMat = new THREE.MeshStandardMaterial({ color: 0x4b8054, roughness: 0.82, metalness: 0.02 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3e2b, roughness: 0.92, metalness: 0.02 });
    this.pineMats.push(pineMat, pineTopMat, trunkMat);

    const treePositions: Array<{ x: number; y: number; z: number; s: number }> = [];
    for (let i = 0; i < 250; i++) {
      const x = (rand() - 0.5) * 145;
      const z = (rand() - 0.5) * 96;
      const y = groundHeightAt(x, z);
      if (y > 6.8 || isOnRiver(x, z)) continue;
      if (HUB_FLATS.some((h) => Math.hypot(x - h.x, z - h.z) < 9.8)) continue;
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
      _euler.set(0, rand() * Math.PI * 2, 0);
      _quat.setFromEuler(_euler);
      const sy = t.s * (0.9 + rand() * 0.3);
      _vec3.set(t.x, t.y - 0.08, t.z);
      _vec3b.set(t.s, sy, t.s);
      _mat4.compose(_vec3, _quat, _vec3b);
      pineLowInst.setMatrixAt(i, _mat4);
      pineMidInst.setMatrixAt(i, _mat4);
      pineTopInst.setMatrixAt(i, _mat4);
      trunkInst.setMatrixAt(i, _mat4);

      _color
        .setHex(t.z > 12 ? 0x528246 : 0x2f5e42)
        .offsetHSL((rand() - 0.5) * 0.04, 0, (rand() - 0.5) * 0.08);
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

    this.boulderGeo = new THREE.DodecahedronGeometry(0.68, 0);
    this.boulderMat = new THREE.MeshStandardMaterial({ color: 0x8a8780, roughness: 0.94, metalness: 0.04 });
    const boulderCount = 95;
    const boulderInst = new THREE.InstancedMesh(this.boulderGeo, this.boulderMat, boulderCount);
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

    // 5. Wind-swaying alpine grass tufts
    this.grassGeo = new THREE.BufferGeometry();
    this.grassGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(
        new Float32Array([
          -0.28, 0, 0, 0.28, 0, 0, 0.12, 0.72, 0,
          -0.28, 0, 0, 0.12, 0.72, 0, -0.14, 0.68, 0,
          -0.14, 0, -0.24, 0.14, 0, 0.24, 0.07, 0.68, 0.12,
          -0.14, 0, -0.24, 0.07, 0.68, 0.12, -0.08, 0.64, -0.12,
          -0.14, 0, 0.24, 0.14, 0, -0.24, 0.06, 0.62, -0.1,
          -0.14, 0, 0.24, 0.06, 0.62, -0.1, -0.07, 0.6, 0.11,
        ]),
        3
      )
    );
    this.grassGeo.computeVertexNormals();
    this.grassMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    this.grassMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.grassUniforms.uTime;
      shader.uniforms.uWind = this.grassUniforms.uWind;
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
    const grassInst = new THREE.InstancedMesh(
      this.grassGeo,
      this.grassMat,
      Math.max(1, grassPositions.length)
    );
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

    // 6. Swaying prayer flag garlands across mountain passes
    const prayerPassCoords = [
      { x: -18, z: -9, len: 8.5, yaw: 0.42 },
      { x: -35, z: -4, len: 7.8, yaw: -0.58 },
      { x: 2, z: -3, len: 8.2, yaw: 0.2 },
      { x: 26, z: 3, len: 8.4, yaw: -0.35 },
      { x: -11, z: 8, len: 7.4, yaw: 0.72 },
      { x: 16, z: 10, len: 7.6, yaw: -0.5 },
    ];
    for (const pf of prayerPassCoords) {
      const garland = createPrayerFlagGarland(pf.len, textures);
      const gy = groundHeightAt(pf.x, pf.z);
      garland.group.position.set(pf.x, gy - 0.1, pf.z);
      garland.group.rotation.y = pf.yaw;
      scene.add(garland.group);
      this.prayerFlagGarlands.push({ ...garland, baseY: garland.strip.position.y });
    }

    // 7. Drifting high Himalayan clouds
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.96,
      metalness: 0,
      transparent: true,
      opacity: 0.72,
    });
    const puffGeo = new THREE.DodecahedronGeometry(3.8, 1);
    for (let i = 0; i < 8; i++) {
      const c = new THREE.Group();
      for (let p = 0; p < 3; p++) {
        const puff = new THREE.Mesh(puffGeo, cloudMat);
        const sc = (3.5 + p * 0.8) / 3.8;
        puff.scale.set(1.5 * sc, 0.45 * sc, 0.9 * sc);
        puff.position.set(p * 3.8 - 3.8, p % 2 === 0 ? 0 : 0.9, 0);
        c.add(puff);
      }
      c.position.set(-70 + i * 22, 18 + (i % 3) * 3.5, -42 - (i % 2) * 14);
      this.cloudGroup.add(c);
    }
    scene.add(this.cloudGroup);

    // 8. Procedural weather sprite textures & particles
    this.snowflakeTex = this.createSnowflakeTexture();
    this.mistTex = this.createMistTexture();

    const rainPositions = new Float32Array(this.rainCount * 2 * 3);
    for (let i = 0; i < this.rainCount; i++) {
      const rx = (Math.random() - 0.5) * 148;
      const ry = Math.random() * 46;
      const rz = (Math.random() - 0.5) * 94;
      this.rainX[i] = rx;
      this.rainY[i] = ry;
      this.rainZ[i] = rz;
      this.rainSeeds[i] = 0.78 + Math.random() * 0.52;
      const base = i * 6;
      rainPositions[base] = rx;
      rainPositions[base + 1] = ry;
      rainPositions[base + 2] = rz;
      rainPositions[base + 3] = rx - 0.35;
      rainPositions[base + 4] = ry + 1.9;
      rainPositions[base + 5] = rz - 0.15;
    }
    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xcbe6ff,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(this.rainGeo, this.rainMat);
    this.rainLines.visible = false;
    this.rainLines.frustumCulled = false;
    scene.add(this.rainLines);

    this.splashGeo = new THREE.RingGeometry(0.18, 0.34, 14);
    this.splashGeo.rotateX(-Math.PI / 2);
    this.splashMat = new THREE.MeshBasicMaterial({
      color: 0xd8efff,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.splashMesh = new THREE.InstancedMesh(this.splashGeo, this.splashMat, this.splashCount);
    this.splashMesh.visible = false;
    this.splashMesh.frustumCulled = false;
    for (let i = 0; i < this.splashCount; i++) {
      const sx = (Math.random() - 0.5) * 116;
      const sz = (Math.random() - 0.5) * 68;
      this.splashX[i] = sx;
      this.splashZ[i] = sz;
      this.splashY[i] = groundHeightAt(sx, sz) + 0.14;
      this.splashLife[i] = 0.42 + Math.random() * 0.42;
      this.splashAge[i] = Math.random() * this.splashLife[i];
    }
    scene.add(this.splashMesh);

    const mSnowPos = new Float32Array(this.mountainSnowCount * 3);
    for (let i = 0; i < this.mountainSnowCount; i++) {
      mSnowPos[i * 3] = (Math.random() - 0.5) * 156;
      mSnowPos[i * 3 + 1] = 4 + Math.random() * 38;
      mSnowPos[i * 3 + 2] = -50 + Math.random() * 41;
      this.mountainSnowPhase[i] = Math.random() * Math.PI * 2;
    }
    this.mountainSnowGeo = new THREE.BufferGeometry();
    this.mountainSnowGeo.setAttribute('position', new THREE.BufferAttribute(mSnowPos, 3));
    this.mountainSnowMat = new THREE.PointsMaterial({
      color: 0xf4f9ff,
      map: this.snowflakeTex,
      size: 1.05,
      transparent: true,
      opacity: 0.62,
      alphaTest: 0.04,
      depthWrite: false,
    });
    this.mountainSnowPoints = new THREE.Points(this.mountainSnowGeo, this.mountainSnowMat);
    this.mountainSnowPoints.frustumCulled = false;
    scene.add(this.mountainSnowPoints);

    const snowPos = new Float32Array(this.snowCount * 3);
    for (let i = 0; i < this.snowCount; i++) {
      snowPos[i * 3] = (Math.random() - 0.5) * 144;
      snowPos[i * 3 + 1] = Math.random() * 44;
      snowPos[i * 3 + 2] = (Math.random() - 0.5) * 92;
      this.snowPhase[i] = Math.random() * Math.PI * 2;
    }
    this.snowGeo = new THREE.BufferGeometry();
    this.snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
    this.snowMat = new THREE.PointsMaterial({
      color: 0xf2f8ff,
      map: this.snowflakeTex,
      size: 1.25,
      transparent: true,
      opacity: 0.86,
      alphaTest: 0.04,
      depthWrite: false,
    });
    this.snowPoints = new THREE.Points(this.snowGeo, this.snowMat);
    this.snowPoints.visible = false;
    this.snowPoints.frustumCulled = false;
    scene.add(this.snowPoints);

    this.stormMistMat = new THREE.MeshBasicMaterial({
      color: 0x7c97ad,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.stormWallGeo = new THREE.PlaneGeometry(165, 28);
    const stormMistWall = new THREE.Mesh(this.stormWallGeo, this.stormMistMat);
    stormMistWall.position.set(0, 14, -46);
    this.stormFrontGroup.add(stormMistWall);
    this.stormBandGeo = new THREE.PlaneGeometry(165, 20);
    const stormBandMesh = new THREE.Mesh(this.stormBandGeo, this.stormMistMat);
    stormBandMesh.position.set(0, 9, -28);
    this.stormFrontGroup.add(stormBandMesh);
    this.stormFrontGroup.visible = false;
    scene.add(this.stormFrontGroup);

    this.valleyMistGeo = new THREE.PlaneGeometry(46, 18);
    this.valleyMistMat = new THREE.MeshBasicMaterial({
      map: this.mistTex,
      color: 0xaec6da,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mistCoords = [
      { x: -34, y: 7.5, z: -12, speed: 3.4, phase: 0.4 },
      { x: 6, y: 6.2, z: -2, speed: 2.8, phase: 2.1 },
      { x: 36, y: 5.8, z: 8, speed: 3.9, phase: 4.3 },
    ];
    for (const mc of mistCoords) {
      const m = new THREE.Mesh(this.valleyMistGeo, this.valleyMistMat);
      m.position.set(mc.x, mc.y, mc.z);
      m.rotation.x = -0.35;
      this.valleyMistGroup.add(m);
      this.valleyMistPatches.push({ mesh: m, baseX: mc.x, baseZ: mc.z, speed: mc.speed, phase: mc.phase });
    }
    this.valleyMistGroup.visible = false;
    scene.add(this.valleyMistGroup);

    this.stormZoneRingGeo = new THREE.RingGeometry(11.6, 14.5, 48);
    for (const h of HUB_FLATS) {
      const szMat = new THREE.MeshBasicMaterial({
        color: 0x8fc9ff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });
      const szMesh = new THREE.Mesh(this.stormZoneRingGeo, szMat);
      szMesh.rotation.x = -Math.PI / 2;
      szMesh.position.set(h.x, groundHeightAt(h.x, h.z) + 0.24, h.z);
      szMesh.visible = false;
      scene.add(szMesh);
      this.stormZoneVisuals.set(h.id, { mesh: szMesh, mat: szMat });
    }
  }

  private createSnowflakeTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.42, 'rgba(236,246,255,0.88)');
    grad.addColorStop(0.75, 'rgba(210,232,255,0.28)');
    grad.addColorStop(1, 'rgba(210,232,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1.6;
    for (let s = 0; s < 3; s++) {
      const a = (s * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(32 - Math.cos(a) * 14, 32 - Math.sin(a) * 14);
      ctx.lineTo(32 + Math.cos(a) * 14, 32 + Math.sin(a) * 14);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createMistTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(64, 32, 8, 64, 32, 58);
    grad.addColorStop(0, 'rgba(215,230,242,0.55)');
    grad.addColorStop(0.55, 'rgba(180,204,224,0.24)');
    grad.addColorStop(1, 'rgba(180,204,224,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 64);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  updateAmbient(dt: number, elapsed: number, snap: MatchSnapshot | null): void {
    const curWeather = snap?.weather ?? 'clear';
    const windMult =
      curWeather === 'blizzard' || curWeather === 'flash_flood'
        ? 2.2
        : curWeather === 'monsoon'
        ? 1.65
        : curWeather === 'heatwave'
        ? 0.6
        : 1.0;

    // Gentle living cloud drift, grass wind & prayer flags
    for (let i = 0; i < this.cloudGroup.children.length; i++) {
      const cl = this.cloudGroup.children[i];
      cl.position.x += dt * (0.45 + (i % 3) * 0.22) * (0.7 + windMult * 0.3);
      if (cl.position.x > 88) cl.position.x = -88;
    }
    this.grassUniforms.uTime.value = elapsed;
    this.grassUniforms.uWind.value = windMult;
    for (const pf of this.prayerFlagGarlands) {
      pf.strip.rotation.x = Math.sin(elapsed * (2.6 * windMult) + pf.phase) * (0.14 * windMult);
      pf.strip.position.y = pf.baseY + Math.cos(elapsed * 1.9 + pf.phase) * 0.04;
    }

    // Subtle river height surge, shader current speed & sheen pulse during flash flood / monsoon
    const targetWaterY = curWeather === 'flash_flood' ? 0.88 : curWeather === 'monsoon' ? 0.68 : 0.56;
    const targetSurge = curWeather === 'flash_flood' ? 1.0 : curWeather === 'monsoon' ? 0.55 : 0.0;
    this.waterPlane.position.y = THREE.MathUtils.damp(
      this.waterPlane.position.y,
      targetWaterY + Math.sin(elapsed * 1.6) * 0.03,
      2.0,
      dt
    );
    this.waterUniforms.uTime.value = elapsed;
    this.waterUniforms.uSurge.value = THREE.MathUtils.damp(
      this.waterUniforms.uSurge.value,
      targetSurge,
      1.8,
      dt
    );
    this.waterMat.roughness = 0.14 + Math.sin(elapsed * 1.2) * 0.03;

    // Persistent mountain snowfall
    const isBlizzard = curWeather === 'blizzard';
    const isBlizzardForecast = snap?.weatherForecast?.type === 'blizzard';
    const mSnowAttr = this.mountainSnowGeo.attributes.position as THREE.BufferAttribute;
    const mDriftX = isBlizzard ? 14 : isBlizzardForecast ? 8 : 3.0;
    const mFallY = isBlizzard ? 9.5 : isBlizzardForecast ? 5.6 : 2.7;
    this.mountainSnowMat.opacity = THREE.MathUtils.damp(
      this.mountainSnowMat.opacity,
      isBlizzard ? 0.92 : isBlizzardForecast ? 0.78 : snap ? 0.56 : 0.54,
      2.0,
      dt
    );
    for (let i = 0; i < this.mountainSnowCount; i++) {
      const ph = this.mountainSnowPhase[i];
      let mx = mSnowAttr.getX(i) + (mDriftX + Math.sin(elapsed * 0.9 + ph) * 1.4) * dt;
      let my = mSnowAttr.getY(i) - mFallY * dt;
      let mz = mSnowAttr.getZ(i) + Math.cos(elapsed * 0.7 + ph) * (isBlizzard ? 2.4 : 0.85) * dt;
      if (my < 3.5 || mx > 80 || mz > -8 || mz < -52) {
        my = 34 + Math.random() * 10;
        mx = -78 + Math.random() * 144;
        mz = -50 + Math.random() * 40;
      }
      mSnowAttr.setXYZ(i, mx, my, mz);
    }
    mSnowAttr.needsUpdate = true;

    if (!snap) {
      this.rainLines.visible = false;
      this.splashMesh.visible = false;
      this.snowPoints.visible = false;
      this.stormFrontGroup.visible = false;
      this.valleyMistGroup.visible = false;
      for (const szObj of this.stormZoneVisuals.values()) {
        szObj.mesh.visible = false;
      }
      return;
    }

    // Rain streaks & ground splash ripples
    const isRainy = curWeather === 'monsoon' || curWeather === 'flash_flood';
    const isFlood = curWeather === 'flash_flood';
    this.rainLines.visible = isRainy;
    this.splashMesh.visible = isRainy;
    if (isRainy) {
      const gust = Math.sin(elapsed * 1.6) * 0.35 + Math.sin(elapsed * 3.9) * 0.15;
      const speedY = isFlood ? 52 : 38;
      const driftX = (isFlood ? 16 : 7.5) + gust * (isFlood ? 8 : 3.5);
      const driftZ = (isFlood ? 4.5 : 2.0) + gust * 1.5;
      const streakLen = isFlood ? 2.8 : 2.05;
      this.rainMat.opacity = isFlood ? 0.78 : 0.56;
      this.rainMat.color.setHex(isFlood ? 0xaad4f5 : 0xcbe6ff);

      const rAttr = this.rainGeo.attributes.position as THREE.BufferAttribute;
      const rArr = rAttr.array as Float32Array;
      const invSpd = streakLen / speedY;
      for (let i = 0; i < this.rainCount; i++) {
        const mult = this.rainSeeds[i];
        let ry = this.rainY[i] - dt * speedY * mult;
        let rx = this.rainX[i] + dt * driftX * mult;
        let rz = this.rainZ[i] + dt * driftZ * mult;
        if (ry < 0 || rx > 78 || rz > 50) {
          ry = 38 + Math.random() * 10;
          rx = (Math.random() - 0.5) * 148 - 10;
          rz = (Math.random() - 0.5) * 92;
        }
        this.rainX[i] = rx;
        this.rainY[i] = ry;
        this.rainZ[i] = rz;
        const base = i * 6;
        rArr[base] = rx;
        rArr[base + 1] = ry;
        rArr[base + 2] = rz;
        rArr[base + 3] = rx - driftX * invSpd;
        rArr[base + 4] = ry + streakLen * mult;
        rArr[base + 5] = rz - driftZ * invSpd;
      }
      rAttr.needsUpdate = true;

      this.splashMat.opacity = isFlood ? 0.62 : 0.42;
      _quat.identity();
      for (let i = 0; i < this.splashCount; i++) {
        let age = this.splashAge[i] + dt * (isFlood ? 1.45 : 1.0);
        let life = this.splashLife[i];
        if (age >= life) {
          const sx = (Math.random() - 0.5) * 114;
          const sz = (Math.random() - 0.5) * 66;
          this.splashX[i] = sx;
          this.splashZ[i] = sz;
          this.splashY[i] = groundHeightAt(sx, sz) + 0.14;
          life = 0.36 + Math.random() * 0.4;
          this.splashLife[i] = life;
          age = 0;
        }
        this.splashAge[i] = age;
        const p = age / life;
        const scale = 0.45 + p * (isFlood ? 3.2 : 2.3);
        const yScale = 1 - p * 0.35;
        _vec3.set(this.splashX[i], this.splashY[i], this.splashZ[i]);
        _vec3b.set(scale, yScale, scale);
        _mat4.compose(_vec3, _quat, _vec3b);
        this.splashMesh.setMatrixAt(i, _mat4);
      }
      this.splashMesh.instanceMatrix.needsUpdate = true;
    }

    // Whole-map blizzard snow
    const showSnow = isBlizzard || isBlizzardForecast;
    this.snowPoints.visible = showSnow;
    if (showSnow) {
      const gustX = Math.sin(elapsed * 1.15) * (isBlizzard ? 7.5 : 2.4);
      this.snowMat.opacity = isBlizzard ? 0.9 : 0.46;
      const sAttr = this.snowGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < this.snowCount; i++) {
        const ph = this.snowPhase[i];
        let sx = sAttr.getX(i) + dt * ((isBlizzard ? 17 : 7) + gustX);
        let sy = sAttr.getY(i) - dt * (isBlizzard ? 10.5 : 4.2);
        let sz = sAttr.getZ(i) + Math.sin(elapsed * 2.1 + ph) * dt * (isBlizzard ? 4.2 : 1.4);
        if (sy < 0 || sx > 74 || sx < -78) {
          sy = 34 + Math.random() * 12;
          sx = -70 + Math.random() * 116;
          sz = (Math.random() - 0.5) * 92;
        }
        sAttr.setXYZ(i, sx, sy, sz);
      }
      sAttr.needsUpdate = true;
    }

    // Storm front mist & valley squall patches
    const stormForecast = snap.weatherForecast;
    const activeSevere = isBlizzard || isFlood;
    this.stormFrontGroup.visible = Boolean(stormForecast || activeSevere);
    if (this.stormFrontGroup.visible) {
      const frontApproach = activeSevere
        ? 1
        : stormForecast
        ? 1 - stormForecast.etaSec / Math.max(1, stormForecast.totalSec)
        : 0;
      this.stormMistMat.color.setHex(
        stormForecast?.type === 'flash_flood' || isFlood ? 0x4b6e87 : 0xa6c4db
      );
      this.stormMistMat.opacity = THREE.MathUtils.damp(
        this.stormMistMat.opacity,
        activeSevere ? 0.34 : 0.1 + frontApproach * 0.24,
        1.6,
        dt
      );
      this.stormFrontGroup.position.z = THREE.MathUtils.lerp(-14, 18, frontApproach);
      this.stormFrontGroup.position.x = Math.sin(elapsed * 0.35) * 6;
    }

    const showValleyMist = isRainy || activeSevere || Boolean(stormForecast);
    this.valleyMistGroup.visible = showValleyMist;
    if (showValleyMist) {
      this.valleyMistMat.color.setHex(isFlood || curWeather === 'monsoon' ? 0x7c97ad : 0xd0e2f0);
      this.valleyMistMat.opacity = THREE.MathUtils.damp(
        this.valleyMistMat.opacity,
        activeSevere ? 0.36 : curWeather === 'monsoon' ? 0.26 : 0.16,
        1.4,
        dt
      );
      for (const patch of this.valleyMistPatches) {
        patch.mesh.position.x = patch.baseX + Math.sin(elapsed * 0.22 + patch.phase) * 14;
        patch.mesh.position.z = patch.baseZ + Math.cos(elapsed * 0.18 + patch.phase) * 5;
      }
    }
  }

  dispose(): void {
    for (const bg of this.bridgeGroups) {
      this.scene.remove(bg);
      disposeModelResources(bg);
    }
    for (const pf of this.prayerFlagGarlands) {
      this.scene.remove(pf.group);
      disposeModelResources(pf.group);
    }
    disposeModelResources(this.cloudGroup);
    this.terrainGeo.dispose();
    this.terrainMat.dispose();
    this.waterPlane.geometry.dispose();
    this.waterMat.dispose();
    this.roadGeo.dispose();
    this.roadMat.dispose();
    this.pineGeos.forEach((g) => g.dispose());
    this.pineMats.forEach((m) => m.dispose());
    this.boulderGeo.dispose();
    this.boulderMat.dispose();
    this.grassGeo.dispose();
    this.grassMat.dispose();
    this.rainGeo.dispose();
    this.rainMat.dispose();
    this.splashGeo.dispose();
    this.splashMat.dispose();
    this.mountainSnowGeo.dispose();
    this.mountainSnowMat.dispose();
    this.snowGeo.dispose();
    this.snowMat.dispose();
    this.snowflakeTex.dispose();
    this.mistTex.dispose();
    this.stormWallGeo.dispose();
    this.stormBandGeo.dispose();
    this.stormMistMat.dispose();
    this.valleyMistGeo.dispose();
    this.valleyMistMat.dispose();
    this.stormZoneRingGeo.dispose();
    for (const szObj of this.stormZoneVisuals.values()) {
      szObj.mat.dispose();
    }
    this.stormZoneVisuals.clear();
  }
}
