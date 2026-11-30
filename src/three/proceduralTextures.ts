import * as THREE from 'three';

export interface ProceduralTextureSet {
  leatherBump: THREE.CanvasTexture;
  leatherNormal: THREE.CanvasTexture;
  suedeBump: THREE.CanvasTexture;
  suedeNormal: THREE.CanvasTexture;
  meshBump: THREE.CanvasTexture;
  meshNormal: THREE.CanvasTexture;
  rubberBump: THREE.CanvasTexture;
  rubberNormal: THREE.CanvasTexture;
  metalBump: THREE.CanvasTexture;
  metalNormal: THREE.CanvasTexture;
  concreteColor: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  plinthColor: THREE.CanvasTexture;
  tongueLabelColor: THREE.CanvasTexture;
  contactShadowAlpha: THREE.CanvasTexture;
  dispose: () => void;
}

function seededRandom(seed: number): () => number {
  let state = seed % 2147483647;
  if (state <= 0) state += 2147483646;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Converts a grayscale heightfield canvas into a seamless tangent-space normal map
 * using wrapped central differences for crisp grazing-angle PBR highlights.
 */
function createNormalFromHeightCanvas(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  anisotropy: number,
  repeatX: number,
  repeatY: number,
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const [outCanvas, outCtx] = createCanvas(w);
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);

      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  return configureTexture(outCanvas, false, anisotropy, repeatX, repeatY);
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const anisotropy = Math.max(1, Math.min(8, maxAnisotropy));

  // 1. Tumbled Leather Pebble Height + Normal
  const [leatherCanvas, lCtx] = createCanvas(256);
  lCtx.fillStyle = '#808080';
  lCtx.fillRect(0, 0, 256, 256);
  const randL = seededRandom(101);
  for (let i = 0; i < 1800; i++) {
    const x = randL() * 256;
    const y = randL() * 256;
    const r = 1.8 + randL() * 4.2;
    const v = 105 + Math.floor(randL() * 88);
    const grad = lCtx.createRadialGradient(x, y, 0.4, x, y, r);
    grad.addColorStop(0, `rgb(${v},${v},${v})`);
    grad.addColorStop(1, 'rgba(92,92,92,0)');
    lCtx.fillStyle = grad;
    lCtx.beginPath();
    lCtx.arc(x, y, r, 0, Math.PI * 2);
    lCtx.fill();
  }
  const leatherBump = configureTexture(leatherCanvas, false, anisotropy, 4, 4);
  const leatherNormal = createNormalFromHeightCanvas(leatherCanvas, 1.35, anisotropy, 4, 4);

  // 2. Brushed Suede Micro-Fiber Height + Normal
  const [suedeCanvas, sCtx] = createCanvas(256);
  sCtx.fillStyle = '#7e7e7e';
  sCtx.fillRect(0, 0, 256, 256);
  const randS = seededRandom(202);
  for (let i = 0; i < 7200; i++) {
    const x = randS() * 256;
    const y = randS() * 256;
    const len = 1.5 + randS() * 4.2;
    const angle = randS() * Math.PI;
    const lum = 80 + Math.floor(randS() * 118);
    sCtx.strokeStyle = `rgba(${lum},${lum},${lum},0.46)`;
    sCtx.lineWidth = 0.9;
    sCtx.beginPath();
    sCtx.moveTo(x, y);
    sCtx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    sCtx.stroke();
  }
  const suedeBump = configureTexture(suedeCanvas, false, anisotropy, 6, 6);
  const suedeNormal = createNormalFromHeightCanvas(suedeCanvas, 1.65, anisotropy, 6, 6);

  // 3. Technical Ripstop Mesh Weave Height + Normal
  const [meshCanvas, mCtx] = createCanvas(256);
  mCtx.fillStyle = '#4c4c4c';
  mCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 8) {
    for (let x = 0; x < 256; x += 8) {
      const alt = ((x + y) / 8) % 2 === 0;
      mCtx.fillStyle = alt ? '#d0d0d0' : '#969696';
      mCtx.fillRect(x + 1, y + 1, 5, 5);
      mCtx.fillStyle = '#303030';
      mCtx.fillRect(x + 6, y + 6, 2, 2);
    }
  }
  const meshBump = configureTexture(meshCanvas, false, anisotropy, 8, 8);
  const meshNormal = createNormalFromHeightCanvas(meshCanvas, 1.85, anisotropy, 8, 8);

  // 4. Vulcanized Rubber Micro-Stipple Height + Normal
  const [rubberCanvas, rCtx] = createCanvas(256);
  rCtx.fillStyle = '#808080';
  rCtx.fillRect(0, 0, 256, 256);
  const randR = seededRandom(303);
  for (let i = 0; i < 4200; i++) {
    const x = randR() * 256;
    const y = randR() * 256;
    const lum = 94 + Math.floor(randR() * 72);
    rCtx.fillStyle = `rgb(${lum},${lum},${lum})`;
    rCtx.fillRect(x, y, 1.5, 1.5);
  }
  const rubberBump = configureTexture(rubberCanvas, false, anisotropy, 5, 5);
  const rubberNormal = createNormalFromHeightCanvas(rubberCanvas, 0.9, anisotropy, 5, 5);

  // 5. Brushed Anodized Metal Fine Linear Grain Height + Normal
  const [metalCanvas, metCtx] = createCanvas(256);
  metCtx.fillStyle = '#808080';
  metCtx.fillRect(0, 0, 256, 256);
  const randMet = seededRandom(404);
  for (let y = 0; y < 256; y++) {
    const lum = 114 + Math.floor(randMet() * 28);
    metCtx.fillStyle = `rgb(${lum},${lum},${lum})`;
    metCtx.fillRect(0, y, 256, 1);
  }
  const metalBump = configureTexture(metalCanvas, false, anisotropy, 2, 2);
  const metalNormal = createNormalFromHeightCanvas(metalCanvas, 0.75, anisotropy, 2, 2);

  // 6. Brushed Architectural Concrete Floor (Color + Bump)
  const [concreteCanvas, cCtx] = createCanvas(512);
  cCtx.fillStyle = '#24272d';
  cCtx.fillRect(0, 0, 512, 512);
  const randC = seededRandom(505);
  for (let i = 0; i < 1200; i++) {
    const x = randC() * 512;
    const y = randC() * 512;
    const r = 10 + randC() * 44;
    const shade = 30 + Math.floor(randC() * 18);
    const grad = cCtx.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, `rgba(${shade},${shade + 2},${shade + 5},0.16)`);
    grad.addColorStop(1, 'rgba(36,39,45,0)');
    cCtx.fillStyle = grad;
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();
  }
  for (let i = 0; i < 1400; i++) {
    const x = randC() * 512;
    const y = randC() * 512;
    const w = 16 + randC() * 48;
    const shade = 30 + Math.floor(randC() * 24);
    cCtx.fillStyle = `rgba(${shade},${shade + 2},${shade + 4},0.12)`;
    cCtx.fillRect(x, y, w, 1);
  }
  cCtx.strokeStyle = 'rgba(18, 20, 24, 0.55)';
  cCtx.lineWidth = 2;
  cCtx.strokeRect(1, 1, 510, 510);
  cCtx.beginPath();
  cCtx.moveTo(256, 0);
  cCtx.lineTo(256, 512);
  cCtx.moveTo(0, 256);
  cCtx.lineTo(512, 256);
  cCtx.stroke();

  const concreteColor = configureTexture(concreteCanvas, true, anisotropy, 6, 6);

  const [concreteBumpCanvas, cbCtx] = createCanvas(512);
  cbCtx.fillStyle = '#808080';
  cbCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2400; i++) {
    const x = randC() * 512;
    const y = randC() * 512;
    const v = 100 + Math.floor(randC() * 55);
    cbCtx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    cbCtx.fillRect(x, y, 6 + randC() * 20, 1.5);
  }
  const concreteBump = configureTexture(concreteBumpCanvas, false, anisotropy, 6, 6);

  // 7. Brushed Concrete Plinth Top Texture
  const [plinthCanvas, pCtx] = createCanvas(512);
  pCtx.fillStyle = '#33363d';
  pCtx.fillRect(0, 0, 512, 512);
  const randP = seededRandom(606);
  for (let i = 0; i < 1800; i++) {
    const x = randP() * 512;
    const y = randP() * 512;
    const v = 42 + Math.floor(randP() * 24);
    pCtx.fillStyle = `rgba(${v},${v + 2},${v + 5},0.24)`;
    pCtx.fillRect(x, y, 8 + randP() * 28, 1.2);
  }
  pCtx.strokeStyle = 'rgba(244, 244, 240, 0.08)';
  pCtx.lineWidth = 2;
  pCtx.beginPath();
  pCtx.arc(256, 256, 224, 0, Math.PI * 2);
  pCtx.stroke();
  pCtx.strokeStyle = 'rgba(20, 22, 26, 0.25)';
  pCtx.beginPath();
  pCtx.arc(256, 256, 242, 0, Math.PI * 2);
  pCtx.stroke();
  const plinthColor = configureTexture(plinthCanvas, true, anisotropy, 1, 1);

  // 8. Woven Tongue Label (Subtle jacquard thread lines + silhouette-agnostic studio mark)
  const [tagCanvas, tCtx] = createCanvas(256);
  tCtx.fillStyle = '#f2efe7';
  tCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 3) {
    tCtx.fillStyle = y % 6 === 0 ? 'rgba(27,29,33,0.035)' : 'rgba(255,255,255,0.22)';
    tCtx.fillRect(0, y, 256, 1.5);
  }
  tCtx.strokeStyle = '#1b1d21';
  tCtx.lineWidth = 6;
  tCtx.strokeRect(14, 14, 228, 228);
  tCtx.strokeStyle = 'rgba(27, 29, 33, 0.25)';
  tCtx.lineWidth = 1.5;
  tCtx.strokeRect(24, 24, 208, 208);
  tCtx.fillStyle = '#1b1d21';
  tCtx.textAlign = 'center';
  tCtx.font = '700 32px sans-serif';
  tCtx.fillText('KINETIX', 128, 108);
  tCtx.fillStyle = '#d97706';
  tCtx.fillRect(48, 128, 160, 6);
  tCtx.fillStyle = '#1b1d21';
  tCtx.font = '600 22px monospace';
  tCtx.fillText('STUDIO', 128, 174);
  const tongueLabelColor = configureTexture(tagCanvas, true, anisotropy, 1, 1);
  tongueLabelColor.wrapS = THREE.ClampToEdgeWrapping;
  tongueLabelColor.wrapT = THREE.ClampToEdgeWrapping;

  // 9. Radial Contact Shadow Alpha Map
  const [shadowCanvas, shCtx] = createCanvas(256);
  const rad = shCtx.createRadialGradient(128, 128, 16, 128, 128, 126);
  rad.addColorStop(0, 'rgba(0,0,0,0.85)');
  rad.addColorStop(0.52, 'rgba(0,0,0,0.42)');
  rad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = rad;
  shCtx.fillRect(0, 0, 256, 256);
  const contactShadowAlpha = new THREE.CanvasTexture(shadowCanvas);
  contactShadowAlpha.needsUpdate = true;

  const all = [
    leatherBump,
    leatherNormal,
    suedeBump,
    suedeNormal,
    meshBump,
    meshNormal,
    rubberBump,
    rubberNormal,
    metalBump,
    metalNormal,
    concreteColor,
    concreteBump,
    plinthColor,
    tongueLabelColor,
    contactShadowAlpha,
  ];

  return {
    leatherBump,
    leatherNormal,
    suedeBump,
    suedeNormal,
    meshBump,
    meshNormal,
    rubberBump,
    rubberNormal,
    metalBump,
    metalNormal,
    concreteColor,
    concreteBump,
    plinthColor,
    tongueLabelColor,
    contactShadowAlpha,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
