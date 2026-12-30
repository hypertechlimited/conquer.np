import * as THREE from 'three';
import type { FlagDesign, FlagPattern, PartySymbol } from './types';

export const FLAG_PRIMARY_SWATCHES = [
  '#c93f32', // Crimson
  '#2364a8', // Cobalt
  '#2a8c64', // Emerald
  '#d98b24', // Saffron
  '#7c3ea0', // Royal Plum
  '#1f4e5f', // Glacier Teal
];

export const FLAG_ACCENT_SWATCHES = [
  '#f4c84d', // Marigold Gold
  '#f5f2eb', // Peak Ivory
  '#19222d', // Slate Ink
  '#7ce0a8', // Mint
  '#e86a42', // Terracotta
];

export const FLAG_PATTERNS: Array<{ id: FlagPattern; label: string }> = [
  { id: 'pennant', label: 'Pennant' },
  { id: 'bicolor', label: 'Bicolor' },
  { id: 'tricolor', label: 'Tricolor' },
  { id: 'stripes', label: 'Stripes' },
  { id: 'chevron', label: 'Chevron' },
];

export const PARTY_SYMBOLS: Array<{ id: PartySymbol; label: string }> = [
  { id: 'sun', label: 'Sun' },
  { id: 'mountain', label: 'Peak' },
  { id: 'lotus', label: 'Lotus' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'kettle', label: 'Chai Kettle' },
  { id: 'megaphone', label: 'Megaphone' },
  { id: 'drum', label: 'Madal' },
  { id: 'marigold', label: 'Marigold' },
];

export const DEFAULT_FLAG_DESIGN: FlagDesign = {
  primaryHex: '#c93f32',
  accentHex: '#f4c84d',
  pattern: 'pennant',
  symbol: 'sun',
};

export const BOT_FLAG_PRESETS: FlagDesign[] = [
  { primaryHex: '#2364a8', accentHex: '#f5f2eb', pattern: 'chevron', symbol: 'mountain' },
  { primaryHex: '#2a8c64', accentHex: '#f4c84d', pattern: 'tricolor', symbol: 'kettle' },
  { primaryHex: '#d98b24', accentHex: '#19222d', pattern: 'stripes', symbol: 'drum' },
  { primaryHex: '#7c3ea0', accentHex: '#7ce0a8', pattern: 'bicolor', symbol: 'megaphone' },
];

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export function sanitizeFlagDesign(raw: unknown, fallbackPrimary = '#c93f32'): FlagDesign {
  const obj = raw && typeof raw === 'object' ? (raw as Partial<FlagDesign>) : {};
  const validPattern = FLAG_PATTERNS.some((p) => p.id === obj.pattern) ? (obj.pattern as FlagPattern) : 'pennant';
  const validSymbol = PARTY_SYMBOLS.some((s) => s.id === obj.symbol) ? (obj.symbol as PartySymbol) : 'sun';
  const primaryHex = typeof obj.primaryHex === 'string' && HEX_RE.test(obj.primaryHex) ? obj.primaryHex : fallbackPrimary;
  const accentHex = typeof obj.accentHex === 'string' && HEX_RE.test(obj.accentHex) ? obj.accentHex : '#f4c84d';
  return { primaryHex, accentHex, pattern: validPattern, symbol: validSymbol };
}

const FLAG_STORAGE_KEY = 'ballot_peaks_flag_design_v1';

export function loadSavedFlagDesign(): FlagDesign {
  try {
    const raw = localStorage.getItem(FLAG_STORAGE_KEY);
    if (!raw) return DEFAULT_FLAG_DESIGN;
    return sanitizeFlagDesign(JSON.parse(raw));
  } catch {
    return DEFAULT_FLAG_DESIGN;
  }
}

export function saveFlagDesign(design: FlagDesign): void {
  try {
    localStorage.setItem(FLAG_STORAGE_KEY, JSON.stringify(design));
  } catch {
    // ignore storage quota
  }
}

function drawSymbolCanvas(
  ctx: CanvasRenderingContext2D,
  symbol: PartySymbol,
  cx: number,
  cy: number,
  r: number,
  color: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, r * 0.14);

  switch (symbol) {
    case 'sun': {
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.48, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6);
        ctx.lineTo(Math.cos(a) * r * 0.98, Math.sin(a) * r * 0.98);
        ctx.stroke();
      }
      break;
    }
    case 'mountain': {
      ctx.beginPath();
      ctx.moveTo(-r * 0.9, r * 0.65);
      ctx.lineTo(-r * 0.18, -r * 0.72);
      ctx.lineTo(r * 0.22, r * 0.05);
      ctx.lineTo(r * 0.48, -r * 0.45);
      ctx.lineTo(r * 0.95, r * 0.65);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'diamond': {
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.85);
      ctx.lineTo(r * 0.7, 0);
      ctx.lineTo(0, r * 0.85);
      ctx.lineTo(-r * 0.7, 0);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'lotus': {
      for (const ang of [-0.65, 0, 0.65]) {
        ctx.save();
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.15, r * 0.28, r * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillRect(-r * 0.62, r * 0.42, r * 1.24, r * 0.16);
      break;
    }
    case 'kettle': {
      ctx.beginPath();
      ctx.arc(0, r * 0.12, r * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-r * 0.26, -r * 0.55, r * 0.52, r * 0.22);
      ctx.beginPath();
      ctx.moveTo(r * 0.42, r * 0.05);
      ctx.lineTo(r * 0.9, -r * 0.25);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-r * 0.46, r * 0.08, r * 0.26, Math.PI * 0.5, Math.PI * 1.5);
      ctx.stroke();
      break;
    }
    case 'megaphone': {
      ctx.beginPath();
      ctx.moveTo(-r * 0.75, -r * 0.18);
      ctx.lineTo(r * 0.45, -r * 0.68);
      ctx.lineTo(r * 0.45, r * 0.52);
      ctx.lineTo(-r * 0.75, r * 0.18);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(-r * 0.6, r * 0.15, r * 0.22, r * 0.58);
      ctx.beginPath();
      ctx.arc(r * 0.65, -r * 0.06, r * 0.28, -0.7, 0.7);
      ctx.stroke();
      break;
    }
    case 'drum': {
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.78, r * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111820';
      ctx.fillRect(-r * 0.35, -r * 0.42, r * 0.1, r * 0.84);
      ctx.fillRect(r * 0.25, -r * 0.42, r * 0.1, r * 0.84);
      break;
    }
    case 'marigold': {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r * 0.48, Math.sin(a) * r * 0.48, r * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
  }
  ctx.restore();
}

export function createFactionFlagTexture(design: FlagDesign): THREE.CanvasTexture {
  const w = 256;
  const h = 160;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Background fill
  ctx.fillStyle = design.primaryHex;
  ctx.fillRect(0, 0, w, h);

  if (design.pattern === 'bicolor') {
    ctx.fillStyle = design.accentHex;
    ctx.fillRect(0, h * 0.52, w, h * 0.48);
  } else if (design.pattern === 'tricolor') {
    ctx.fillStyle = design.accentHex;
    ctx.fillRect(0, h * 0.33, w, h * 0.34);
    ctx.fillStyle = '#141d26';
    ctx.fillRect(0, h * 0.67, w, h * 0.33);
  } else if (design.pattern === 'stripes') {
    ctx.fillStyle = design.accentHex;
    for (let i = 1; i < 6; i += 2) {
      ctx.fillRect(0, (i * h) / 6, w, h / 6);
    }
  } else if (design.pattern === 'chevron') {
    ctx.fillStyle = design.accentHex;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w * 0.52, h * 0.5);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
  } else {
    // Double border trim inspired by Nepal pennant
    ctx.strokeStyle = design.accentHex;
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, w - 14, h - 14);
  }

  // Contrast plate behind symbol for readability
  const cx = design.pattern === 'chevron' ? w * 0.22 : w * 0.44;
  const cy = design.pattern === 'bicolor' ? h * 0.36 : h * 0.5;
  const symColor = design.pattern === 'chevron' || design.pattern === 'tricolor' ? design.primaryHex : design.accentHex;
  if (design.pattern === 'stripes') {
    ctx.fillStyle = design.primaryHex;
    ctx.beginPath();
    ctx.arc(cx, cy, 42, 0, Math.PI * 2);
    ctx.fill();
  }
  drawSymbolCanvas(ctx, design.symbol, cx, cy, 34, symColor);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
