import * as THREE from 'three';
import { gameAudio } from '../audio';
import { setNightEmissiveIntensity } from '../models';
import type { MatchSnapshot } from '../types';

const SKY_CLEAR = new THREE.Color(0xcde0ef);
const SKY_DAWN = new THREE.Color(0xe6b899);
const SKY_DUSK = new THREE.Color(0x524c6f);
const SKY_NIGHT = new THREE.Color(0x132032);
const SKY_MONSOON = new THREE.Color(0x617688);
const SKY_HEAT = new THREE.Color(0xe6cfb1);
const SKY_BLIZZARD = new THREE.Color(0x889dad);
const SKY_FLOOD = new THREE.Color(0x4a6375);

const SUN_CLEAR = new THREE.Color(0xffe6bd);
const SUN_DAWN = new THREE.Color(0xffb57d);
const SUN_NIGHT = new THREE.Color(0x7ba4d8);
const SUN_MONSOON = new THREE.Color(0xb0c7dc);
const SUN_HEAT = new THREE.Color(0xffcfa0);
const SUN_BLIZZARD = new THREE.Color(0xcce2f5);
const SUN_FLOOD = new THREE.Color(0x9bc0d9);

const HEMI_SKY_DAY = new THREE.Color(0xd9eeff);
const HEMI_GROUND_DAY = new THREE.Color(0x7b6a52);
const HEMI_SKY_NIGHT = new THREE.Color(0x304a6d);
const HEMI_GROUND_NIGHT = new THREE.Color(0x1e252e);

const _tmpSky = new THREE.Color();
const _tmpSun = new THREE.Color();
const _tmpHemiSky = new THREE.Color();
const _tmpHemiGround = new THREE.Color();

export class AtmosphereController {
  readonly hemi: THREE.HemisphereLight;
  readonly sun: THREE.DirectionalLight;
  readonly rim: THREE.DirectionalLight;

  private readonly scene: THREE.Scene;
  private lightningFlash = 0;
  private nextLightningSec = 6 + Math.random() * 8;
  private ambienceAccum = 0;
  nightFactor = 0;

  constructor(scene: THREE.Scene, isSoftwareGl: boolean) {
    this.scene = scene;
    scene.background = new THREE.Color(0xcde0ef);
    scene.fog = new THREE.FogExp2(0xcde0ef, 0.0056);

    this.hemi = new THREE.HemisphereLight(0xd9eeff, 0x7b6a52, 0.92);
    scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xffe6bd, 2.05);
    this.sun.position.set(48, 72, 42);
    this.sun.castShadow = !isSoftwareGl;
    this.sun.shadow.mapSize.width = 2048;
    this.sun.shadow.mapSize.height = 2048;
    this.sun.shadow.camera.near = 10;
    this.sun.shadow.camera.far = 190;
    this.sun.shadow.camera.left = -74;
    this.sun.shadow.camera.right = 74;
    this.sun.shadow.camera.top = 56;
    this.sun.shadow.camera.bottom = -56;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.03;
    scene.add(this.sun);

    this.rim = new THREE.DirectionalLight(0x8ec0f0, 0.65);
    this.rim.position.set(-55, 36, -52);
    scene.add(this.rim);
  }

  update(snap: MatchSnapshot, dt: number, isPlaying: boolean): void {
    const phase = snap.dayTimePhase ?? 0.35;
    const sunElev = Math.sin((phase - 0.25) * Math.PI * 2);
    const nightFactor = THREE.MathUtils.clamp((0.18 - sunElev) / 0.65, 0, 1);
    this.nightFactor = nightFactor;
    const twilightFactor = THREE.MathUtils.clamp(1 - Math.abs(sunElev) / 0.32, 0, 1);

    const sunAngle = (phase - 0.25) * Math.PI * 2;
    this.sun.position.set(
      Math.cos(sunAngle) * 82,
      Math.max(18, Math.sin(sunAngle) * 74 + 14),
      38 - Math.cos(sunAngle) * 18
    );

    _tmpSky.copy(SKY_CLEAR);
    _tmpSun.copy(SUN_CLEAR);
    if (sunElev >= 0) {
      _tmpSky.lerp(phase < 0.5 ? SKY_DAWN : SKY_DUSK, twilightFactor * 0.62);
      _tmpSun.lerp(SUN_DAWN, twilightFactor * 0.58);
    } else {
      _tmpSky.lerp(phase < 0.5 ? SKY_DAWN : SKY_DUSK, twilightFactor * 0.5);
      _tmpSky.lerp(SKY_NIGHT, nightFactor);
      _tmpSun.lerp(SUN_NIGHT, nightFactor);
    }

    let weatherFogDensity = 0.0058 + nightFactor * 0.0024;
    let baseSunInt = THREE.MathUtils.lerp(2.1, 0.42, nightFactor);
    if (snap.weather === 'monsoon') {
      _tmpSky.lerp(SKY_MONSOON, 0.72);
      _tmpSun.lerp(SUN_MONSOON, 0.7);
      weatherFogDensity = 0.0088 + nightFactor * 0.0022;
      baseSunInt *= 0.62;
    } else if (snap.weather === 'heatwave') {
      _tmpSky.lerp(SKY_HEAT, 0.55);
      _tmpSun.lerp(SUN_HEAT, 0.55);
      weatherFogDensity = 0.0066 + nightFactor * 0.0018;
      baseSunInt *= 1.12;
    } else if (snap.weather === 'blizzard') {
      _tmpSky.lerp(SKY_BLIZZARD, 0.78);
      _tmpSun.lerp(SUN_BLIZZARD, 0.75);
      weatherFogDensity = 0.011 + nightFactor * 0.002;
      baseSunInt *= 0.65;
    } else if (snap.weather === 'flash_flood') {
      _tmpSky.lerp(SKY_FLOOD, 0.78);
      _tmpSun.lerp(SUN_FLOOD, 0.75);
      weatherFogDensity = 0.0102 + nightFactor * 0.002;
      baseSunInt *= 0.54;
    }

    const hasThunder =
      snap.weather === 'monsoon' || snap.weather === 'blizzard' || snap.weather === 'flash_flood';
    if (hasThunder) {
      this.nextLightningSec -= dt;
      if (this.nextLightningSec <= 0) {
        this.lightningFlash = 1.0;
        this.nextLightningSec =
          snap.weather === 'monsoon' ? 9 + Math.random() * 10 : 6 + Math.random() * 8;
        if (isPlaying) gameAudio.playThunder();
      }
    }
    this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.8);
    if (this.lightningFlash > 0.05) {
      _tmpSky.lerp(SUN_BLIZZARD, this.lightningFlash * 0.55);
    }

    const bg = this.scene.background as THREE.Color;
    const fog = this.scene.fog as THREE.FogExp2;
    bg.lerp(_tmpSky, Math.min(1, dt * 1.1));
    fog.color.copy(bg);
    fog.density = THREE.MathUtils.damp(fog.density, weatherFogDensity, 1.2, dt);

    this.sun.color.lerp(_tmpSun, Math.min(1, dt * 1.0));
    this.sun.intensity = THREE.MathUtils.damp(
      this.sun.intensity,
      baseSunInt + this.lightningFlash * 2.4,
      this.lightningFlash > 0.1 ? 18 : 1.4,
      dt
    );

    _tmpHemiSky.copy(HEMI_SKY_DAY).lerp(HEMI_SKY_NIGHT, nightFactor);
    _tmpHemiGround.copy(HEMI_GROUND_DAY).lerp(HEMI_GROUND_NIGHT, nightFactor);
    this.hemi.color.lerp(_tmpHemiSky, Math.min(1, dt * 1.0));
    this.hemi.groundColor.lerp(_tmpHemiGround, Math.min(1, dt * 1.0));
    this.hemi.intensity = THREE.MathUtils.damp(
      this.hemi.intensity,
      THREE.MathUtils.lerp(0.92, 0.42, nightFactor) + this.lightningFlash * 0.9,
      1.6,
      dt
    );
    this.rim.intensity = THREE.MathUtils.damp(
      this.rim.intensity,
      THREE.MathUtils.lerp(0.62, 0.92, nightFactor),
      1.4,
      dt
    );
    setNightEmissiveIntensity(nightFactor);

    this.ambienceAccum += dt;
    if (this.ambienceAccum > 0.25) {
      this.ambienceAccum = 0;
      if (isPlaying) gameAudio.updateAmbience(snap.weather, nightFactor);
    }
  }
}
