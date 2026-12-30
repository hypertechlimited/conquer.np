import * as THREE from 'three';

export interface ProceduralTextureSet {
  contactShadow: THREE.CanvasTexture;
  roofTile: THREE.CanvasTexture;
  brickWall: THREE.CanvasTexture;
  terrainGrain: THREE.CanvasTexture;
  stonePlinth: THREE.CanvasTexture;
  woodDeck: THREE.CanvasTexture;
  glowWindow: THREE.CanvasTexture;
  awningStripe: THREE.CanvasTexture;
  sandbagCloth: THREE.CanvasTexture;
  corrugatedRoof: THREE.CanvasTexture;
  terrainBump: THREE.CanvasTexture;
  terrainNormal: THREE.CanvasTexture;
  terrainRoughness: THREE.CanvasTexture;
  sandbagNormal: THREE.CanvasTexture;
  stonePlinthNormal: THREE.CanvasTexture;
  concreteWall: THREE.CanvasTexture;
  prayerFlagGarland: THREE.CanvasTexture;
  stoneRoad: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Soft radial contact shadow decal
  const [csCanvas, csCtx] = makeCanvas(128, 128);
  const grad = csCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(15, 22, 28, 0.52)');
  grad.addColorStop(0.55, 'rgba(15, 22, 28, 0.24)');
  grad.addColorStop(1, 'rgba(15, 22, 28, 0)');
  csCtx.fillStyle = grad;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(csCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  // 2. Terracotta pagoda roof tile pattern with scalloped ridges
  const [rtCanvas, rtCtx] = makeCanvas(256, 256);
  rtCtx.fillStyle = '#7e3627';
  rtCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 24) {
    for (let x = 0; x < 256; x += 24) {
      const shade = ((x * 3 + y * 5) / 24) % 3 === 0 ? 15 : ((x + y) / 24) % 2 === 0 ? 6 : -10;
      rtCtx.fillStyle = `rgb(${150 + shade}, ${66 + Math.round(shade * 0.55)}, ${44 + Math.round(shade * 0.4)})`;
      rtCtx.fillRect(x + 1, y + 1, 21, 19);
      rtCtx.fillStyle = 'rgba(255,215,175,0.12)';
      rtCtx.fillRect(x + 2, y + 2, 19, 3);
      rtCtx.fillStyle = 'rgba(0,0,0,0.28)';
      rtCtx.fillRect(x, y + 20, 24, 4);
      rtCtx.fillRect(x + 22, y, 2, 24);
    }
  }
  const roofTile = new THREE.CanvasTexture(rtCanvas);
  roofTile.colorSpace = THREE.SRGBColorSpace;
  roofTile.wrapS = roofTile.wrapT = THREE.RepeatWrapping;
  roofTile.repeat.set(2, 1);
  roofTile.anisotropy = maxAnisotropy;

  // 3. Nepali carved brick & timber beam wall
  const [bwCanvas, bwCtx] = makeCanvas(256, 256);
  bwCtx.fillStyle = '#b98b63';
  bwCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 16; row++) {
    const y = row * 16;
    const offset = row % 2 === 0 ? 0 : 16;
    for (let col = -1; col < 9; col++) {
      const x = col * 32 + offset;
      const jitter = ((row * 17 + col * 31) & 15) - 7;
      bwCtx.fillStyle = `rgb(${178 + jitter}, ${94 + jitter}, ${66 + jitter})`;
      bwCtx.fillRect(x + 1, y + 1, 30, 14);
      bwCtx.fillStyle = 'rgba(255,230,195,0.08)';
      bwCtx.fillRect(x + 2, y + 2, 28, 2);
    }
  }
  // Subtle dark carved timber lintel bands
  bwCtx.fillStyle = '#4e3120';
  bwCtx.fillRect(0, 0, 256, 8);
  bwCtx.fillRect(0, 124, 256, 6);
  bwCtx.fillRect(0, 248, 256, 8);
  const brickWall = new THREE.CanvasTexture(bwCanvas);
  brickWall.colorSpace = THREE.SRGBColorSpace;
  brickWall.wrapS = brickWall.wrapT = THREE.RepeatWrapping;
  brickWall.repeat.set(2, 2);
  brickWall.anisotropy = maxAnisotropy;

  // 4. Subtle terrain micro-grain bump/albedo detail
  const [tgCanvas, tgCtx] = makeCanvas(256, 256);
  tgCtx.fillStyle = '#dad8d2';
  tgCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4600; i++) {
    const px = (i * 97) % 256;
    const py = (i * 151 + Math.floor(i / 7) * 19) % 256;
    const v = 194 + ((i * 37) % 48);
    tgCtx.fillStyle = `rgb(${v},${v},${v})`;
    tgCtx.fillRect(px, py, 2, 2);
  }
  const terrainGrain = new THREE.CanvasTexture(tgCanvas);
  terrainGrain.colorSpace = THREE.SRGBColorSpace;
  terrainGrain.wrapS = terrainGrain.wrapT = THREE.RepeatWrapping;
  terrainGrain.repeat.set(24, 18);
  terrainGrain.anisotropy = maxAnisotropy;

  // 5. Carved Durbar stone plinth slabs
  const [spCanvas, spCtx] = makeCanvas(256, 256);
  spCtx.fillStyle = '#8b857b';
  spCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    const y = row * 32;
    const off = row % 2 === 0 ? 0 : 32;
    for (let col = -1; col < 5; col++) {
      const x = col * 64 + off;
      const d = ((row * 29 + col * 13) % 18) - 9;
      spCtx.fillStyle = `rgb(${156 + d},${150 + d},${140 + d})`;
      spCtx.fillRect(x + 2, y + 2, 60, 28);
      spCtx.fillStyle = 'rgba(255,255,255,0.1)';
      spCtx.fillRect(x + 3, y + 3, 58, 3);
    }
  }
  for (let i = 0; i < 900; i++) {
    const px = (i * 73) % 256;
    const py = (i * 131) % 256;
    spCtx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)';
    spCtx.fillRect(px, py, 2, 2);
  }
  const stonePlinth = new THREE.CanvasTexture(spCanvas);
  stonePlinth.colorSpace = THREE.SRGBColorSpace;
  stonePlinth.wrapS = stonePlinth.wrapT = THREE.RepeatWrapping;
  stonePlinth.repeat.set(2, 1);
  stonePlinth.anisotropy = maxAnisotropy;

  // 6. Warm weathered timber deck planks
  const [wdCanvas, wdCtx] = makeCanvas(256, 256);
  wdCtx.fillStyle = '#6f4828';
  wdCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8; i++) {
    const y = i * 32;
    const d = ((i * 19) % 16) - 8;
    wdCtx.fillStyle = `rgb(${136 + d},${92 + Math.round(d * 0.7)},${52 + Math.round(d * 0.5)})`;
    wdCtx.fillRect(0, y + 1, 256, 29);
    wdCtx.fillStyle = 'rgba(40,20,8,0.32)';
    wdCtx.fillRect(0, y + 30, 256, 2);
    wdCtx.fillStyle = 'rgba(255,220,175,0.08)';
    for (let g = 0; g < 6; g++) {
      wdCtx.fillRect(0, y + 4 + g * 4, 256, 1);
    }
  }
  const woodDeck = new THREE.CanvasTexture(wdCanvas);
  woodDeck.colorSpace = THREE.SRGBColorSpace;
  woodDeck.wrapS = woodDeck.wrapT = THREE.RepeatWrapping;
  woodDeck.repeat.set(2, 2);
  woodDeck.anisotropy = maxAnisotropy;

  // 7. Carved Newari lattice window with warm glowing lantern
  const [gwCanvas, gwCtx] = makeCanvas(128, 128);
  gwCtx.fillStyle = '#3d2417';
  gwCtx.fillRect(0, 0, 128, 128);
  const wGrad = gwCtx.createRadialGradient(64, 68, 8, 64, 68, 52);
  wGrad.addColorStop(0, '#ffe89c');
  wGrad.addColorStop(0.55, '#f0a642');
  wGrad.addColorStop(1, '#5a2b14');
  gwCtx.fillStyle = wGrad;
  gwCtx.fillRect(18, 18, 92, 92);
  // Carved timber lattice bars
  gwCtx.strokeStyle = '#3a2013';
  gwCtx.lineWidth = 7;
  gwCtx.strokeRect(14, 14, 100, 100);
  gwCtx.beginPath();
  gwCtx.moveTo(64, 14);
  gwCtx.lineTo(64, 114);
  gwCtx.moveTo(14, 64);
  gwCtx.lineTo(114, 64);
  gwCtx.stroke();
  gwCtx.lineWidth = 4;
  gwCtx.beginPath();
  gwCtx.moveTo(39, 14);
  gwCtx.lineTo(39, 114);
  gwCtx.moveTo(89, 14);
  gwCtx.lineTo(89, 114);
  gwCtx.stroke();
  const glowWindow = new THREE.CanvasTexture(gwCanvas);
  glowWindow.colorSpace = THREE.SRGBColorSpace;

  // 8. Festive bazaar striped awning
  const [asCanvas, asCtx] = makeCanvas(256, 128);
  for (let i = 0; i < 8; i++) {
    asCtx.fillStyle = i % 2 === 0 ? '#f4ead7' : '#c94f32';
    asCtx.fillRect(i * 32, 0, 32, 128);
  }
  asCtx.fillStyle = 'rgba(0,0,0,0.12)';
  asCtx.fillRect(0, 112, 256, 16);
  const awningStripe = new THREE.CanvasTexture(asCanvas);
  awningStripe.colorSpace = THREE.SRGBColorSpace;
  awningStripe.wrapS = awningStripe.wrapT = THREE.RepeatWrapping;
  awningStripe.anisotropy = maxAnisotropy;

  // 9. Woven burlap/jute sandbag texture for foxholes & fortified parapets
  const [sbCanvas, sbCtx] = makeCanvas(256, 256);
  sbCtx.fillStyle = '#9e8864';
  sbCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 64; row++) {
    sbCtx.fillStyle = row % 2 === 0 ? 'rgba(65,50,28,0.16)' : 'rgba(255,235,200,0.08)';
    sbCtx.fillRect(0, row * 4, 256, 2);
  }
  for (let col = 0; col < 64; col++) {
    sbCtx.fillStyle = col % 2 === 0 ? 'rgba(55,42,24,0.14)' : 'rgba(255,235,200,0.06)';
    sbCtx.fillRect(col * 4, 0, 2, 256);
  }
  sbCtx.strokeStyle = 'rgba(52,36,18,0.5)';
  sbCtx.lineWidth = 3;
  sbCtx.strokeRect(10, 10, 236, 236);
  const sandbagCloth = new THREE.CanvasTexture(sbCanvas);
  sandbagCloth.colorSpace = THREE.SRGBColorSpace;
  sandbagCloth.wrapS = sandbagCloth.wrapT = THREE.RepeatWrapping;
  sandbagCloth.anisotropy = maxAnisotropy;

  // 10. Corrugated galvanized Himalayan tin roof ridges
  const [crCanvas, crCtx] = makeCanvas(256, 256);
  for (let x = 0; x < 256; x += 16) {
    const g = crCtx.createLinearGradient(x, 0, x + 16, 0);
    g.addColorStop(0, '#5a6875');
    g.addColorStop(0.45, '#99a8b5');
    g.addColorStop(0.75, '#72808c');
    g.addColorStop(1, '#4c5864');
    crCtx.fillStyle = g;
    crCtx.fillRect(x, 0, 16, 256);
  }
  for (let y = 0; y < 256; y += 64) {
    crCtx.fillStyle = 'rgba(40,48,56,0.32)';
    crCtx.fillRect(0, y, 256, 4);
  }
  const corrugatedRoof = new THREE.CanvasTexture(crCanvas);
  corrugatedRoof.colorSpace = THREE.SRGBColorSpace;
  corrugatedRoof.wrapS = corrugatedRoof.wrapT = THREE.RepeatWrapping;
  corrugatedRoof.anisotropy = maxAnisotropy;

  // 11. Linear terrain micro-relief bump map (NoColorSpace data texture)
  const [tbCanvas, tbCtx] = makeCanvas(256, 256);
  tbCtx.fillStyle = '#808080';
  tbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6500; i++) {
    const px = (i * 89 + Math.floor(i / 11) * 13) % 256;
    const py = (i * 137 + Math.floor(i / 17) * 23) % 256;
    const v = 78 + ((i * 53) % 108);
    tbCtx.fillStyle = `rgb(${v},${v},${v})`;
    const sz = i % 5 === 0 ? 4 : 2;
    tbCtx.fillRect(px, py, sz, sz);
  }
  const terrainBump = new THREE.CanvasTexture(tbCanvas);
  terrainBump.colorSpace = THREE.NoColorSpace;
  terrainBump.wrapS = terrainBump.wrapT = THREE.RepeatWrapping;
  terrainBump.repeat.set(22, 16);
  terrainBump.anisotropy = maxAnisotropy;

  // 12. Weathered mountain gravel & cobblestone highway
  const [srCanvas, srCtx] = makeCanvas(256, 256);
  srCtx.fillStyle = '#8f826f';
  srCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const px = (i * 61) % 256;
    const py = (i * 109 + Math.floor(i / 9) * 17) % 256;
    const v = 112 + ((i * 41) % 58);
    srCtx.fillStyle = `rgb(${v + 12},${v + 2},${v - 14})`;
    srCtx.fillRect(px, py, 5, 4);
  }
  srCtx.fillStyle = 'rgba(244, 200, 77, 0.55)';
  for (let x = 8; x < 256; x += 48) {
    srCtx.fillRect(x, 122, 24, 10);
  }
  const stoneRoad = new THREE.CanvasTexture(srCanvas);
  stoneRoad.colorSpace = THREE.SRGBColorSpace;
  stoneRoad.wrapS = stoneRoad.wrapT = THREE.RepeatWrapping;
  stoneRoad.repeat.set(16, 1);
  stoneRoad.anisotropy = maxAnisotropy;

  // Helper: generate tangent-space normal map from scalar height array (w x h)
  const buildNormalTexture = (
    heights: Float32Array,
    size: number,
    strength: number,
    rx: number,
    ry: number
  ): THREE.CanvasTexture => {
    const [nc, nctx] = makeCanvas(size, size);
    const img = nctx.createImageData(size, size);
    const d = img.data;
    const at = (x: number, y: number) => heights[((y + size) % size) * size + ((x + size) % size)];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
        const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
        const dz = 1.0;
        const inv = 1 / Math.hypot(dx, dy, dz);
        const idx = (y * size + x) * 4;
        d[idx] = Math.round(((-dx * inv) * 0.5 + 0.5) * 255);
        d[idx + 1] = Math.round(((-dy * inv) * 0.5 + 0.5) * 255);
        d[idx + 2] = Math.round(((dz * inv) * 0.5 + 0.5) * 255);
        d[idx + 3] = 255;
      }
    }
    nctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(nc);
    tex.colorSpace = THREE.NoColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    tex.anisotropy = maxAnisotropy;
    return tex;
  };

  // 13. Terrain normal & roughness maps (linear NoColorSpace)
  const N_SIZE = 128;
  const tHeights = new Float32Array(N_SIZE * N_SIZE);
  for (let y = 0; y < N_SIZE; y++) {
    for (let x = 0; x < N_SIZE; x++) {
      const u = (x / N_SIZE) * Math.PI * 2;
      const v = (y / N_SIZE) * Math.PI * 2;
      const h =
        Math.sin(u * 4 + v * 2) * 0.3 +
        Math.cos(u * 9 - v * 5) * 0.18 +
        Math.sin(u * 16 + v * 13) * 0.08 +
        (((x * 73 + y * 151) & 31) / 31) * 0.18;
      tHeights[y * N_SIZE + x] = h;
    }
  }
  const terrainNormal = buildNormalTexture(tHeights, N_SIZE, 1.35, 22, 16);

  const [trCanvas, trCtx] = makeCanvas(128, 128);
  const trImg = trCtx.createImageData(128, 128);
  for (let i = 0; i < 128 * 128; i++) {
    const h = tHeights[i];
    const rough = Math.max(170, Math.min(248, Math.round(218 - h * 26)));
    trImg.data[i * 4] = rough;
    trImg.data[i * 4 + 1] = rough;
    trImg.data[i * 4 + 2] = rough;
    trImg.data[i * 4 + 3] = 255;
  }
  trCtx.putImageData(trImg, 0, 0);
  const terrainRoughness = new THREE.CanvasTexture(trCanvas);
  terrainRoughness.colorSpace = THREE.NoColorSpace;
  terrainRoughness.wrapS = terrainRoughness.wrapT = THREE.RepeatWrapping;
  terrainRoughness.repeat.set(22, 16);
  terrainRoughness.anisotropy = maxAnisotropy;

  // 14. Woven sandbag normal map
  const sbHeights = new Float32Array(64 * 64);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      sbHeights[y * 64 + x] =
        (Math.sin((x / 64) * Math.PI * 16) * 0.4 + Math.sin((y / 64) * Math.PI * 16) * 0.4) * 0.6;
    }
  }
  const sandbagNormal = buildNormalTexture(sbHeights, 64, 1.6, 2, 2);

  // 15. Carved stone plinth normal map
  const spHeights = new Float32Array(64 * 64);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const row = Math.floor(y / 16);
      const bx = (x + (row % 2) * 16) % 32;
      const by = y % 16;
      const edge = bx < 2 || bx > 29 || by < 2 || by > 13 ? -0.45 : 0.25;
      spHeights[y * 64 + x] = edge + (((x * 37 + y * 97) & 15) / 15) * 0.14;
    }
  }
  const stonePlinthNormal = buildNormalTexture(spHeights, 64, 1.8, 2, 1);

  // 16. Tier 3 Civic Bastion poured concrete wall
  const [ccCanvas, ccCtx] = makeCanvas(256, 256);
  ccCtx.fillStyle = '#9aa0a4';
  ccCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 4; row++) {
    const y = row * 64;
    ccCtx.fillStyle = 'rgba(42,48,54,0.22)';
    ccCtx.fillRect(0, y, 256, 3);
    for (let col = 0; col < 4; col++) {
      const x = col * 64;
      ccCtx.fillStyle = 'rgba(42,48,54,0.16)';
      ccCtx.fillRect(x, y, 2, 64);
      // Formwork tie holes
      ccCtx.fillStyle = 'rgba(35,40,46,0.45)';
      ccCtx.fillRect(x + 12, y + 18, 5, 5);
      ccCtx.fillRect(x + 48, y + 18, 5, 5);
      ccCtx.fillRect(x + 12, y + 46, 5, 5);
      ccCtx.fillRect(x + 48, y + 46, 5, 5);
    }
  }
  for (let i = 0; i < 1600; i++) {
    const px = (i * 83) % 256;
    const py = (i * 149) % 256;
    const v = 135 + ((i * 29) % 44);
    ccCtx.fillStyle = `rgba(${v},${v + 2},${v + 4},0.22)`;
    ccCtx.fillRect(px, py, 3, 3);
  }
  const concreteWall = new THREE.CanvasTexture(ccCanvas);
  concreteWall.colorSpace = THREE.SRGBColorSpace;
  concreteWall.wrapS = concreteWall.wrapT = THREE.RepeatWrapping;
  concreteWall.repeat.set(2, 1);
  concreteWall.anisotropy = maxAnisotropy;

  // 17. Himalayan Lung-Ta prayer flag strip texture
  const [pfCanvas, pfCtx] = makeCanvas(256, 64);
  const pfColors = ['#2b6cb0', '#f5f2eb', '#d14b34', '#2f855a', '#e6a825'];
  for (let i = 0; i < 5; i++) {
    const x = Math.round((i * 256) / 5);
    const w = Math.ceil(256 / 5);
    pfCtx.fillStyle = pfColors[i];
    pfCtx.fillRect(x, 0, w, 64);
    pfCtx.strokeStyle = 'rgba(20,24,30,0.32)';
    pfCtx.lineWidth = 2;
    pfCtx.strokeRect(x + 5, 8, w - 10, 44);
    pfCtx.fillStyle = 'rgba(20,24,30,0.28)';
    pfCtx.fillRect(x + 12, 18, w - 24, 3);
    pfCtx.fillRect(x + 12, 26, w - 24, 3);
    pfCtx.fillRect(x + 12, 34, w - 24, 3);
  }
  const prayerFlagGarland = new THREE.CanvasTexture(pfCanvas);
  prayerFlagGarland.colorSpace = THREE.SRGBColorSpace;
  prayerFlagGarland.anisotropy = maxAnisotropy;

  return {
    contactShadow,
    roofTile,
    brickWall,
    terrainGrain,
    stonePlinth,
    woodDeck,
    glowWindow,
    awningStripe,
    sandbagCloth,
    corrugatedRoof,
    terrainBump,
    terrainNormal,
    terrainRoughness,
    sandbagNormal,
    stonePlinthNormal,
    concreteWall,
    prayerFlagGarland,
    stoneRoad,
    dispose: () => {
      contactShadow.dispose();
      roofTile.dispose();
      brickWall.dispose();
      terrainGrain.dispose();
      stonePlinth.dispose();
      woodDeck.dispose();
      glowWindow.dispose();
      awningStripe.dispose();
      sandbagCloth.dispose();
      corrugatedRoof.dispose();
      terrainBump.dispose();
      terrainNormal.dispose();
      terrainRoughness.dispose();
      sandbagNormal.dispose();
      stonePlinthNormal.dispose();
      concreteWall.dispose();
      prayerFlagGarland.dispose();
      stoneRoad.dispose();
    },
  };
}
