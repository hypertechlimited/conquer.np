import type { BeltType, ProvinceId } from './types';

export const PLAYABLE_HALF_W = 58;
export const PLAYABLE_HALF_D = 34;
export const TERRAIN_W = 196;
export const TERRAIN_D = 148;
export const CAPTURE_RADIUS = 7.6;

interface HubFlat {
  id: ProvinceId;
  x: number;
  z: number;
  h: number;
  r: number;
}

export const HUB_FLATS: HubFlat[] = [
  { id: 'sudurpashchim', x: -42, z: 7, h: 1.5, r: 9.5 },
  { id: 'karnali', x: -29, z: -13, h: 3.1, r: 9.2 },
  { id: 'lumbini', x: -17, z: 19, h: 0.9, r: 9.5 },
  { id: 'gandaki', x: -7, z: -5, h: 2.3, r: 9.5 },
  { id: 'bagmati', x: 12, z: -1, h: 2.1, r: 10.2 },
  { id: 'madhesh', x: 19, z: 21, h: 0.85, r: 9.8 },
  { id: 'koshi', x: 41, z: 9, h: 1.4, r: 9.6 },
];

export const START_FLATS = [
  { x: -46, z: 22, h: 0.95, r: 8.5 }, // SW base (Terai/West)
  { x: 45, z: -12, h: 2.2, r: 8.5 },  // NE base (East Hills)
  { x: -4, z: 24, h: 0.85, r: 8.5 },  // South-Central base
  { x: 38, z: 23, h: 0.9, r: 8.5 },   // SE base
];

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Fast deterministic trigonometric terrain noise (zero allocations)
function ridgeNoise(x: number, z: number): number {
  const a = Math.sin(x * 0.085 + z * 0.04) * Math.cos(z * 0.095 - x * 0.03);
  const b = Math.sin(x * 0.17 - z * 0.11 + 1.2) * 0.5;
  const c = Math.cos(x * 0.29 + z * 0.23 - 0.7) * 0.25;
  return a + b + c;
}

export function getBeltAt(z: number): BeltType {
  if (z < -11) return 'himal';
  if (z > 13) return 'terai';
  return 'pahad';
}

export function groundHeightAt(x: number, z: number): number {
  // Base slope: North (-Z) rises sharply into Himalayas; South (+Z) is flat Terai
  const northSlope = smoothstep(14, -44, z);
  const highPeaks = smoothstep(-18, -56, z);

  // Rolling Pahad hills across middle band
  const hillBand =
    smoothstep(22, 2, z) * smoothstep(-32, -10, z);
  const n = ridgeNoise(x, z);

  let h =
    0.75 +
    northSlope * 3.8 +
    hillBand * (Math.abs(n) * 1.45 + 0.35) +
    highPeaks * (6.5 + Math.pow(Math.abs(Math.sin(x * 0.075 + 0.4)), 1.4) * 9.5 + Math.abs(n) * 5.2);

  // Dramatic outer border peaks framing Nepal naturally
  const edgeX = Math.max(0, Math.abs(x) - 60);
  const edgeZSouth = Math.max(0, z - 44);
  const edgeZNorth = Math.max(0, -34 - z);
  h += smoothstep(0, 28, edgeX) * (3.2 + Math.abs(n) * 3.5);
  h += smoothstep(0, 32, edgeZNorth) * (10.0 + Math.abs(n) * 7.0);
  h -= smoothstep(0, 18, edgeZSouth) * 0.3;

  // River valleys running roughly north-south (Karnali, Gandaki, Koshi)
  const river1 = Math.abs(x - (-22 + Math.sin(z * 0.08) * 3.8));
  const river2 = Math.abs(x - (2 + Math.sin(z * 0.07 + 1.1) * 4.2));
  const river3 = Math.abs(x - (30 + Math.sin(z * 0.09 - 0.6) * 3.4));
  const minRiver = Math.min(river1, river2, river3);
  if (z > -26 && z < 48 && minRiver < 3.4) {
    const carve = (1 - smoothstep(0.8, 3.4, minRiver)) * (z > 14 ? 0.52 : 0.85);
    h -= carve;
  }

  // Stylized terraced steps in Pahad mid-hills
  if (z >= -16 && z <= 12 && h > 1.3 && h < 5.0) {
    const step = 0.42;
    const terraced = Math.floor(h / step) * step;
    h = h * 0.55 + terraced * 0.45;
  }

  // Smooth flat plateaus for the 7 Province Hubs
  for (let i = 0; i < HUB_FLATS.length; i++) {
    const f = HUB_FLATS[i];
    const dx = x - f.x;
    const dz = z - f.z;
    const d = Math.hypot(dx, dz);
    if (d < f.r * 1.65) {
      const blend = 1 - smoothstep(f.r * 0.62, f.r * 1.65, d);
      h = h * (1 - blend) + f.h * blend;
    }
  }

  // Smooth flat plateaus for starting bases
  for (let i = 0; i < START_FLATS.length; i++) {
    const f = START_FLATS[i];
    const d = Math.hypot(x - f.x, z - f.z);
    if (d < f.r * 1.5) {
      const blend = 1 - smoothstep(f.r * 0.55, f.r * 1.5, d);
      h = h * (1 - blend) + f.h * blend;
    }
  }

  return Math.max(0.25, h);
}

export function isOnRiver(x: number, z: number): boolean {
  if (z < -22 || z > 42) return false;
  const r1 = Math.abs(x - (-22 + Math.sin(z * 0.08) * 3.8));
  const r2 = Math.abs(x - (2 + Math.sin(z * 0.07 + 1.1) * 4.2));
  const r3 = Math.abs(x - (30 + Math.sin(z * 0.09 - 0.6) * 3.4));
  return Math.min(r1, r2, r3) < 1.9;
}

export const BRIDGE_CROSSINGS: Array<{ x: number; z: number; yaw: number; length: number }> = [
  { x: -22 + Math.sin(-6 * 0.08) * 3.8, z: -6, yaw: 0, length: 6.8 },
  { x: -22 + Math.sin(14 * 0.08) * 3.8, z: 14, yaw: 0, length: 6.8 },
  { x: 2 + Math.sin(-3 * 0.07 + 1.1) * 4.2, z: -3, yaw: 0, length: 6.8 },
  { x: 2 + Math.sin(18 * 0.07 + 1.1) * 4.2, z: 18, yaw: 0, length: 6.8 },
  { x: 30 + Math.sin(4 * 0.09 - 0.6) * 3.4, z: 4, yaw: 0, length: 6.8 },
  { x: 30 + Math.sin(18 * 0.09 - 0.6) * 3.4, z: 18, yaw: 0, length: 6.8 },
];

export function clampToPlayable(x: number, z: number): { x: number; z: number } {
  return {
    x: Math.max(-PLAYABLE_HALF_W, Math.min(PLAYABLE_HALF_W, x)),
    z: Math.max(-PLAYABLE_HALF_D + 2, Math.min(PLAYABLE_HALF_D - 1, z)),
  };
}
