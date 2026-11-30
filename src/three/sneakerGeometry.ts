import * as THREE from 'three';
import { SilhouetteId, SNEAKER_PANELS, SneakerPanelId } from '../types/sneaker';
import { SneakerMaterialManager } from './materialFactory';
import { ProceduralTextureSet } from './proceduralTextures';

export interface BuiltSneaker {
  root: THREE.Group;
  silhouette: SilhouetteId;
  panelGroups: Record<SneakerPanelId, THREE.Group>;
  pickableMeshes: THREE.Mesh[];
  basePositions: Record<SneakerPanelId, THREE.Vector3>;
  dispose: () => void;
}

const LENGTH_MIN = -1.36;
const LENGTH_MAX = 1.44;
const TOTAL_LEN = LENGTH_MAX - LENGTH_MIN; // 2.80 units (~28 cm scale)

function uToX(u: number): number {
  return LENGTH_MIN + u * TOTAL_LEN;
}

function xToU(x: number): number {
  return THREE.MathUtils.clamp((x - LENGTH_MIN) / TOTAL_LEN, 0, 1);
}

/**
 * Toe spring & rear heel rocker curve per silhouette.
 */
function toeSpringY(u: number, silhouette: SilhouetteId): number {
  if (silhouette === 'runner') {
    if (u > 0.65) {
      const t = (u - 0.65) / 0.35;
      return Math.pow(t, 1.85) * 0.082;
    }
    if (u < 0.14) {
      const t = (0.14 - u) / 0.14;
      return Math.pow(t, 1.9) * 0.030;
    }
    return 0;
  }
  if (silhouette === 'skate') {
    if (u > 0.78) {
      const t = (u - 0.78) / 0.22;
      return Math.pow(t, 2.1) * 0.026;
    }
    if (u < 0.08) {
      const t = (0.08 - u) / 0.08;
      return Math.pow(t, 2.0) * 0.010;
    }
    return 0;
  }
  // court-low & high-top
  if (u > 0.70) {
    const t = (u - 0.70) / 0.30;
    return Math.pow(t, 2.0) * 0.052;
  }
  if (u < 0.10) {
    const t = (0.10 - u) / 0.10;
    return Math.pow(t, 2.0) * 0.018;
  }
  return 0;
}

/**
 * Right-foot anatomical last centerline curve in Z.
 */
function lastCenterZ(u: number): number {
  return Math.sin(u * Math.PI) * 0.032 - Math.pow(Math.max(0, u - 0.56), 2) * 0.135;
}

/**
 * Silhouette-tuned anatomical half-width at normalized length u in [0, 1].
 * Boosts heel and toe end-fullness so tips form true rounded sneaker arcs (R_tip ≈ 0.34–0.46)
 * rather than pinched ellipse points, with C2 continuity across u=0 and u=1.
 */
function soleHalfWidth(u: number, side: 1 | -1, silhouette: SilhouetteId): number {
  const clamped = THREE.MathUtils.clamp(u, 0, 1);
  const circleFactor = 2 * Math.sqrt(Math.max(0, clamped * (1 - clamped)));

  let baseEnv: number;
  if (silhouette === 'runner') {
    const heelFull = 0.155 * Math.exp(-Math.pow(clamped / 0.12, 2));
    const heelFlare = 0.045 * Math.exp(-Math.pow((clamped - 0.14) / 0.14, 2));
    const archDip = 0.21 * Math.exp(-Math.pow((clamped - 0.43) / 0.16, 2));
    const toeSculpt = 0.035 * Math.exp(-Math.pow((clamped - 0.80) / 0.12, 2));
    const toeFull = 0.155 * Math.exp(-Math.pow((1 - clamped) / 0.13, 2));
    baseEnv = 0.535 + heelFull + heelFlare - archDip - toeSculpt + toeFull;
  } else if (silhouette === 'skate') {
    const heelFull = 0.145 * Math.exp(-Math.pow(clamped / 0.12, 2));
    const archDip = 0.135 * Math.exp(-Math.pow((clamped - 0.42) / 0.17, 2));
    const toeFull = 0.215 * Math.exp(-Math.pow((1 - clamped) / 0.14, 2));
    baseEnv = 0.585 + heelFull - archDip + toeFull;
  } else {
    // court-low & high-top
    const heelFull = 0.155 * Math.exp(-Math.pow(clamped / 0.12, 2));
    const archDip = 0.195 * Math.exp(-Math.pow((clamped - 0.42) / 0.17, 2));
    const toeFull = 0.22 * Math.exp(-Math.pow((1 - clamped) / 0.14, 2));
    baseEnv = 0.555 + heelFull - archDip + toeFull;
  }

  let width = circleFactor * baseEnv;

  // Smoothly taper lateral/medial asymmetry to 0 at u=0 and u=1 for seamless rounded tips
  const endBlend = Math.sin(clamped * Math.PI);
  if (side === 1) {
    width *= 1 + endBlend * (0.03 + 0.045 * Math.exp(-Math.pow((clamped - 0.72) / 0.22, 2)));
  } else {
    const tuckDepth = silhouette === 'runner' ? 0.055 : silhouette === 'skate' ? 0.035 : 0.048;
    const archTuck = Math.exp(-Math.pow((clamped - 0.42) / 0.14, 2)) * tuckDepth * circleFactor;
    width = Math.max(0, width * (1 - 0.045 * endBlend) - archTuck);
  }
  return width;
}

/**
 * Computes a point (x, z) along the rounded sole contour at polar angle in [0, 2*PI],
 * with optional smooth isotropic inward contour offset.
 */
function footprintPoint(
  angle: number,
  inset: number,
  silhouette: SilhouetteId,
): { x: number; z: number; u: number } {
  const evalRaw = (a: number) => {
    const uVal = 0.5 - 0.5 * Math.cos(a);
    const xVal = uToX(uVal);
    const cz = lastCenterZ(uVal);
    const side: 1 | -1 = Math.sin(a) >= 0 ? 1 : -1;
    const zVal = cz + side * soleHalfWidth(uVal, side, silhouette);
    return { x: xVal, z: zVal, u: uVal };
  };

  const p = evalRaw(angle);
  if (Math.abs(inset) < 1e-6) {
    return p;
  }

  const eps = 0.015;
  const pPlus = evalRaw(angle + eps);
  const pMinus = evalRaw(angle - eps);
  const tx = pPlus.x - pMinus.x;
  const tz = pPlus.z - pMinus.z;
  const len = Math.hypot(tx, tz) || 1;
  const nx = tz / len;
  const nz = -tx / len;

  const x = p.x + nx * inset;
  const z = p.z + nz * inset;
  return { x, z, u: xToU(x) };
}

/**
 * Watertight spine-lofted sole/midsole/insole geometry with smooth multi-step bevels
 * and zero Earcut long spanning triangles or bevel-miter corner creases.
 */
function createLoftedSoleGeometry(options: {
  silhouette: SilhouetteId;
  inset: number;
  bottomY: (u: number) => number;
  topY: (u: number) => number;
  bottomBevel: number;
  topBevel: number;
  angleSteps?: number;
  bevelSegs?: number;
}): THREE.BufferGeometry {
  const {
    silhouette,
    inset,
    bottomY,
    topY,
    bottomBevel,
    topBevel,
    angleSteps = 96,
    bevelSegs = 5,
  } = options;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const ringCount = 4 + bevelSegs + 2 + bevelSegs + 3;

  const pushSample = (
    spineX: number,
    spineZ: number,
    dx: number,
    dz: number,
    radialDist: number,
    d: number,
    yMode: 'bot' | 'botBevel' | 'midSide' | 'topSide' | 'topBevel' | 'top',
    theta: number,
    uTex: number,
    vTex: number,
  ) => {
    const frac = radialDist > 1e-6 ? THREE.MathUtils.clamp(d / radialDist, 0, 1) : 0;
    const vx = spineX + dx * frac;
    const vz = spineZ + dz * frac;
    const uLocal = xToU(vx);
    const spring = toeSpringY(uLocal, silhouette);
    const yBot = bottomY(uLocal) + spring;
    const yTop = topY(uLocal) + spring;
    const thick = Math.max(0.012, yTop - yBot);
    const bR = Math.min(bottomBevel, radialDist * 0.28, thick * 0.42);
    const tR = Math.min(topBevel, radialDist * 0.28, thick * 0.42);

    let y = yBot;
    if (yMode === 'bot') {
      y = yBot;
    } else if (yMode === 'botBevel') {
      y = yBot + bR - Math.cos(theta) * bR;
    } else if (yMode === 'midSide') {
      y = THREE.MathUtils.lerp(yBot + bR, yTop - tR, 0.5);
    } else if (yMode === 'topSide') {
      y = yTop - tR;
    } else if (yMode === 'topBevel') {
      y = yTop - tR + Math.sin(theta) * tR;
    } else {
      y = yTop;
    }

    positions.push(vx, y, vz);
    uvs.push(uTex, vTex);
  };

  for (let i = 0; i <= angleSteps; i++) {
    const s = i / angleSteps;
    const angle = s * Math.PI * 2;
    const pOuter = footprintPoint(angle, inset, silhouette);
    const uSpine = THREE.MathUtils.clamp(pOuter.u, 0.14, 0.84);
    const spineX = uToX(uSpine);
    const spineZ = lastCenterZ(uSpine);
    const dx = pOuter.x - spineX;
    const dz = pOuter.z - spineZ;
    const radialDist = Math.hypot(dx, dz);

    const refSpring = toeSpringY(pOuter.u, silhouette);
    const refThick = Math.max(0.012, topY(pOuter.u) + refSpring - (bottomY(pOuter.u) + refSpring));
    const bR = Math.min(bottomBevel, radialDist * 0.28, refThick * 0.42);
    const tR = Math.min(topBevel, radialDist * 0.28, refThick * 0.42);
    const botFlatR = Math.max(0, radialDist - bR);
    const topFlatR = Math.max(0, radialDist - tR);

    let step = 0;
    const uTex = s * 6;
    const add = (
      d: number,
      mode: 'bot' | 'botBevel' | 'midSide' | 'topSide' | 'topBevel' | 'top',
      theta = 0,
    ) => {
      pushSample(
        spineX,
        spineZ,
        dx,
        dz,
        radialDist,
        d,
        mode,
        theta,
        uTex,
        step++ / (ringCount - 1),
      );
    };

    add(0, 'bot');
    add(botFlatR * 0.36, 'bot');
    add(botFlatR * 0.72, 'bot');
    add(botFlatR, 'bot');

    for (let b = 1; b <= bevelSegs; b++) {
      const theta = (b / bevelSegs) * (Math.PI * 0.5);
      add(botFlatR + Math.sin(theta) * bR, 'botBevel', theta);
    }

    add(radialDist, 'midSide');
    add(radialDist, 'topSide');

    for (let b = 1; b <= bevelSegs; b++) {
      const theta = (b / bevelSegs) * (Math.PI * 0.5);
      add(topFlatR + Math.cos(theta) * tR, 'topBevel', theta);
    }

    add(topFlatR * 0.68, 'top');
    add(topFlatR * 0.34, 'top');
    add(0, 'top');
  }

  const samePt = (idxA: number, idxB: number): boolean => {
    const dx = positions[idxA * 3] - positions[idxB * 3];
    const dy = positions[idxA * 3 + 1] - positions[idxB * 3 + 1];
    const dz = positions[idxA * 3 + 2] - positions[idxB * 3 + 2];
    return dx * dx + dy * dy + dz * dz < 1e-10;
  };

  for (let i = 0; i < angleSteps; i++) {
    const r0 = i * ringCount;
    const r1 = (i + 1) * ringCount;
    for (let j = 0; j < ringCount - 1; j++) {
      const a = r0 + j;
      const b = r1 + j;
      const c = r1 + j + 1;
      const d = r0 + j + 1;
      if (!samePt(a, b)) {
        indices.push(a, b, c);
      }
      if (!samePt(c, d)) {
        indices.push(a, c, d);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function midsoleTopY(u: number, silhouette: SilhouetteId): number {
  if (silhouette === 'runner') {
    // Cushioned sculpted heel wedge sloping smoothly down to agile forefoot
    return 0.21 + Math.pow(Math.max(0, 1 - u), 1.4) * 0.145;
  }
  if (silhouette === 'skate') {
    // Low uniform vulcanized foxing wall
    return 0.222 + (1 - u) * 0.008;
  }
  return 0.232 + (1 - u) * 0.028;
}

function vampCrownHeight(u: number, silhouette: SilhouetteId): number {
  const clamped = THREE.MathUtils.clamp(u, 0.58, 1.0);
  const skateDrop = silhouette === 'skate' ? -0.016 : 0;

  if (clamped >= 0.72) {
    const t = (clamped - 0.72) / 0.28;
    return 0.446 + skateDrop - Math.pow(t, 1.65) * 0.130;
  }
  const t = (0.72 - clamped) / 0.14;
  return 0.446 + skateDrop + Math.sin(t * Math.PI * 0.5) * 0.010;
}

function collarRimHeightAtU(u: number, silhouette: SilhouetteId): number {
  const clamped = THREE.MathUtils.clamp(u, 0, 0.46);
  if (silhouette === 'high-top') {
    // Tall architectural basketball high-top ankle shaft
    const backPeak = Math.exp(-Math.pow(clamped / 0.18, 2)) * 0.20;
    const frontDrop = Math.pow(THREE.MathUtils.clamp((clamped - 0.30) / 0.16, 0, 1), 1.2) * 0.08;
    return 0.98 + backPeak - frontDrop;
  }
  if (silhouette === 'runner') {
    // Sleek sculpted Achilles tab + low ankle cutout
    const backPeak = Math.exp(-Math.pow(clamped / 0.11, 2)) * 0.24;
    const frontRise = Math.pow(THREE.MathUtils.clamp((clamped - 0.26) / 0.20, 0, 1), 1.35) * 0.12;
    return 0.56 + backPeak + frontRise;
  }
  if (silhouette === 'skate') {
    // Low chunky skate cuff
    const backPeak = Math.exp(-Math.pow(clamped / 0.15, 2)) * 0.21;
    const frontRise = Math.pow(THREE.MathUtils.clamp((clamped - 0.26) / 0.20, 0, 1), 1.35) * 0.09;
    return 0.565 + backPeak + frontRise;
  }
  // court-low
  const backPeak = Math.exp(-Math.pow(clamped / 0.14, 2)) * 0.24;
  const frontRise = Math.pow(THREE.MathUtils.clamp((clamped - 0.26) / 0.20, 0, 1), 1.35) * 0.11;
  return 0.58 + backPeak + frontRise;
}

/**
 * Watertight contoured shell with verified outward CCW normals.
 */
function createContouredShell(options: {
  silhouette: SilhouetteId;
  uStart: number;
  uEnd: number;
  uSteps: number;
  vSteps: number;
  thickness: number;
  bottomY: (u: number, side: 1 | -1) => number;
  topY: (u: number, side: 1 | -1, sNorm: number) => number;
  insetBottom?: number;
  insetTop?: number;
  sideMode: 'lateral' | 'medial' | 'wrapFront' | 'wrapBack';
  domeFactor?: number;
  topBevel?: number;
}): THREE.BufferGeometry {
  const {
    silhouette,
    uStart,
    uEnd,
    uSteps,
    vSteps,
    thickness,
    bottomY,
    topY,
    insetBottom = 0,
    insetTop = 0,
    sideMode,
    domeFactor = 0,
    topBevel = 0.008,
  } = options;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  if (sideMode === 'wrapFront' || sideMode === 'wrapBack') {
    const thetaSteps = uSteps;
    const ringVerts = (vSteps + 1) * 2;
    const aStart = Math.acos(THREE.MathUtils.clamp(1 - 2 * uStart, -1, 1));
    const aEnd = Math.acos(THREE.MathUtils.clamp(1 - 2 * uEnd, -1, 1));

    for (let i = 0; i <= thetaSteps; i++) {
      const s = i / thetaSteps;
      const angle =
        sideMode === 'wrapFront'
          ? THREE.MathUtils.lerp(aStart, Math.PI * 2 - aStart, s)
          : THREE.MathUtils.lerp(aEnd, -aEnd, s);

      const sideSign: 1 | -1 = Math.sin(angle) >= 0 ? 1 : -1;
      const basePt = footprintPoint(angle, 0, silhouette);
      const spring = toeSpringY(basePt.u, silhouette);

      const yBot = bottomY(basePt.u, sideSign) + spring;
      const yTop = topY(basePt.u, sideSign, s) + spring;

      for (let j = 0; j <= vSteps; j++) {
        const v = j / vSteps;
        const y = THREE.MathUtils.lerp(yBot, yTop, v);
        const bevelIn = v > 0.85 ? ((v - 0.85) / 0.15) * topBevel : 0;
        const inset =
          THREE.MathUtils.lerp(insetBottom, insetTop, v) +
          Math.pow(Math.max(0, v), 1.45) * domeFactor +
          bevelIn;
        const pt = footprintPoint(angle, inset, silhouette);
        positions.push(pt.x, y, pt.z);
        uvs.push(s * 2.5, v);
      }

      for (let j = vSteps; j >= 0; j--) {
        const v = j / vSteps;
        const y = THREE.MathUtils.lerp(yBot, yTop, v);
        const inset =
          THREE.MathUtils.lerp(insetBottom, insetTop, v) +
          Math.pow(Math.max(0, v), 1.45) * domeFactor;
        const pt = footprintPoint(angle, inset + thickness, silhouette);
        positions.push(pt.x, y, pt.z);
        uvs.push(s * 2.5, v);
      }
    }

    const reverseWinding = sideMode === 'wrapBack';
    for (let i = 0; i < thetaSteps; i++) {
      const r0 = i * ringVerts;
      const r1 = (i + 1) * ringVerts;
      for (let j = 0; j < ringVerts; j++) {
        const jNext = (j + 1) % ringVerts;
        if (reverseWinding) {
          indices.push(r0 + j, r0 + jNext, r1 + jNext);
          indices.push(r0 + j, r1 + jNext, r1 + j);
        } else {
          indices.push(r0 + j, r1 + j, r1 + jNext);
          indices.push(r0 + j, r1 + jNext, r0 + jNext);
        }
      }
    }

    const capRing = (ringOffset: number, flip: boolean) => {
      for (let j = 0; j < vSteps; j++) {
        const a = ringOffset + j;
        const b = ringOffset + j + 1;
        const c = ringOffset + ringVerts - 1 - (j + 1);
        const d = ringOffset + ringVerts - 1 - j;
        if (flip) {
          indices.push(a, c, b);
          indices.push(a, d, c);
        } else {
          indices.push(a, b, c);
          indices.push(a, c, d);
        }
      }
    };
    capRing(0, !reverseWinding);
    capRing(thetaSteps * ringVerts, reverseWinding);
  } else {
    const side: 1 | -1 = sideMode === 'medial' ? -1 : 1;
    const ringVerts = (vSteps + 1) * 2;
    for (let i = 0; i <= uSteps; i++) {
      const s = i / uSteps;
      const u = THREE.MathUtils.lerp(uStart, uEnd, s);
      const x = uToX(u);
      const cz = lastCenterZ(u);
      const halfW = soleHalfWidth(u, side, silhouette);
      const spring = toeSpringY(u, silhouette);
      const yBot = bottomY(u, side) + spring;
      const yTop = topY(u, side, s) + spring;

      for (let j = 0; j <= vSteps; j++) {
        const v = j / vSteps;
        const y = THREE.MathUtils.lerp(yBot, yTop, v);
        const bevelIn = v > 0.85 ? ((v - 0.85) / 0.15) * topBevel : 0;
        const inset =
          THREE.MathUtils.lerp(insetBottom, insetTop, v) +
          Math.pow(Math.max(0, v), 1.45) * domeFactor +
          bevelIn;
        const z = cz + side * Math.max(0.012, halfW - inset);
        positions.push(x, y, z);
        uvs.push(s * 2.5, v);
      }

      for (let j = vSteps; j >= 0; j--) {
        const v = j / vSteps;
        const y = THREE.MathUtils.lerp(yBot, yTop, v);
        const inset =
          THREE.MathUtils.lerp(insetBottom, insetTop, v) +
          Math.pow(Math.max(0, v), 1.45) * domeFactor;
        const z = cz + side * Math.max(0.006, halfW - inset - thickness);
        positions.push(x, y, z);
        uvs.push(s * 2.5, v);
      }
    }

    const isLat = side === 1;
    for (let i = 0; i < uSteps; i++) {
      const r0 = i * ringVerts;
      const r1 = (i + 1) * ringVerts;
      for (let j = 0; j < ringVerts; j++) {
        const jNext = (j + 1) % ringVerts;
        if (isLat) {
          indices.push(r0 + j, r1 + j, r1 + jNext);
          indices.push(r0 + j, r1 + jNext, r0 + jNext);
        } else {
          indices.push(r0 + j, r0 + jNext, r1 + jNext);
          indices.push(r0 + j, r1 + jNext, r1 + j);
        }
      }
    }

    const capRing = (ringOffset: number, flip: boolean) => {
      for (let j = 0; j < vSteps; j++) {
        const a = ringOffset + j;
        const b = ringOffset + j + 1;
        const c = ringOffset + ringVerts - 1 - (j + 1);
        const d = ringOffset + ringVerts - 1 - j;
        if (flip) {
          indices.push(a, c, b);
          indices.push(a, d, c);
        } else {
          indices.push(a, b, c);
          indices.push(a, c, d);
        }
      }
    };
    capRing(0, !isLat);
    capRing(uSteps * ringVerts, isLat);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createToeBoxGeometry(silhouette: SilhouetteId): THREE.BufferGeometry {
  const uSteps = 44;
  const arcSteps = 32;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Start just behind the tongue base (u=0.57, x=0.236) so vamp and tongue overlap cleanly without gaps or lace interference
  const uStart = 0.57;
  const aStart = Math.acos(THREE.MathUtils.clamp(1 - 2 * uStart, -1, 1));
  const plateauExp = silhouette === 'skate' ? 0.50 : silhouette === 'runner' ? 0.64 : 0.56;
  const mudStartU = silhouette === 'skate' ? 0.56 : 0.54;
  const mudBaseH = silhouette === 'runner' ? 0.40 : silhouette === 'skate' ? 0.39 : 0.422;

  for (let i = 0; i <= uSteps; i++) {
    const t = i / uSteps;
    const angle = THREE.MathUtils.lerp(aStart, Math.PI, t);
    // Keep vamp perimeter strictly inside mudguard (outer <= 0.061), quarter (<= 0.056), and eyestay walls
    const inset = THREE.MathUtils.lerp(0.076, 0.082, Math.pow(t, 1.4));
    const pLat = footprintPoint(angle, inset, silhouette);
    const pMed = footprintPoint(Math.PI * 2 - angle, inset, silhouette);

    const uMid = (pLat.u + pMed.u) * 0.5;
    const spring = toeSpringY(uMid, silhouette);
    const tMud = THREE.MathUtils.clamp((uMid - mudStartU) / (1 - mudStartU), 0, 1);
    const mudRimY = mudBaseH - Math.pow(tMud, 1.35) * 0.068;
    const baseH = mudRimY - 0.042 + spring;
    // Gently tuck rear throat edge under the tongue base and round tip down inside mudguard
    const throatTuck = t < 0.14 ? (1 - t / 0.14) * 0.016 : 0;
    const tipFade = 1 - Math.pow(THREE.MathUtils.clamp((t - 0.78) / 0.22, 0, 1), 1.5);
    const rawCrown = vampCrownHeight(uMid, silhouette) + spring - throatTuck;
    const crownH = baseH + Math.max(0.004, (rawCrown - baseH) * tipFade);

    for (let j = 0; j <= arcSteps; j++) {
      const a = (j / arcSteps) * Math.PI;
      const cosA = Math.cos(a);
      const sinA = Math.max(0, Math.sin(a));
      const sideFrac = (cosA + 1) * 0.5;
      const x = THREE.MathUtils.lerp(pMed.x, pLat.x, sideFrac);
      const z = THREE.MathUtils.lerp(pMed.z, pLat.z, sideFrac);
      const y = baseH + Math.pow(sinA, plateauExp) * (crownH - baseH);
      positions.push(x, y, z);
      uvs.push(t * 2, j / arcSteps);
    }
  }

  const rowStride = arcSteps + 1;
  for (let i = 0; i < uSteps; i++) {
    for (let j = 0; j < arcSteps; j++) {
      const a = i * rowStride + j;
      const b = (i + 1) * rowStride + j;
      const c = (i + 1) * rowStride + (j + 1);
      const d = i * rowStride + (j + 1);
      if (i < uSteps - 1) {
        indices.push(a, b, c);
      }
      indices.push(a, c, d);
    }
  }

  // Throat interior cap at uStart (faces -X into shoe interior)
  const pLat0 = footprintPoint(aStart, 0.076, silhouette);
  const pMed0 = footprintPoint(Math.PI * 2 - aStart, 0.076, silhouette);
  const throatCenterIdx = positions.length / 3;
  positions.push(
    (pLat0.x + pMed0.x) * 0.5,
    mudBaseH - 0.042 + toeSpringY(uStart, silhouette),
    (pLat0.z + pMed0.z) * 0.5,
  );
  uvs.push(0, 0.5);
  for (let j = 0; j < arcSteps; j++) {
    indices.push(throatCenterIdx, j, j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createCollarAndSocklinerGeometry(silhouette: SilhouetteId): THREE.BufferGeometry {
  const uSteps = 60;
  const puff = silhouette === 'skate' ? 0.012 : silhouette === 'runner' ? -0.004 : 0;
  const profile: Array<{ inset: number; dy: number }> = [
    { inset: 0.046, dy: -0.11 },
    { inset: 0.034 - puff, dy: -0.05 },
    { inset: 0.032 - puff, dy: -0.01 },
    { inset: 0.044, dy: 0.024 + puff * 0.5 },
    { inset: 0.070, dy: 0.034 + puff * 0.5 },
    { inset: 0.096, dy: 0.022 },
    { inset: 0.114, dy: -0.03 },
    { inset: 0.118, dy: -0.18 },
    { inset: 0.114, dy: -0.45 },
    { inset: 0.106, dy: -0.78 },
  ];
  const pLen = profile.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const aEnd = Math.acos(THREE.MathUtils.clamp(1 - 2 * 0.45, -1, 1));
  for (let i = 0; i <= uSteps; i++) {
    const s = i / uSteps;
    const angle = THREE.MathUtils.lerp(aEnd, -aEnd, s);
    const basePt = footprintPoint(angle, 0, silhouette);
    const rimH = collarRimHeightAtU(basePt.u, silhouette);
    const spring = toeSpringY(basePt.u, silhouette);
    const floorY = midsoleTopY(basePt.u, silhouette) + 0.025 + spring;

    for (let j = 0; j < pLen; j++) {
      const prof = profile[j];
      const pt = footprintPoint(angle, prof.inset, silhouette);
      const y = Math.max(floorY, rimH + spring + prof.dy);
      positions.push(pt.x, y, pt.z);
      uvs.push(s * 4.0, j / (pLen - 1));
    }
  }

  for (let i = 0; i < uSteps; i++) {
    const r0 = i * pLen;
    const r1 = (i + 1) * pLen;
    for (let j = 0; j < pLen - 1; j++) {
      const a = r0 + j;
      const b = r0 + j + 1;
      const c = r1 + j + 1;
      const d = r1 + j;
      indices.push(a, b, c);
      indices.push(a, c, d);
    }
  }

  const capEnd = (ringOffset: number, flip: boolean) => {
    const cx = positions[ringOffset * 3];
    const cz = positions[ringOffset * 3 + 2];
    const cy = (positions[ringOffset * 3 + 1] + positions[(ringOffset + pLen - 1) * 3 + 1]) * 0.5;
    const cIdx = positions.length / 3;
    positions.push(cx, cy, cz);
    uvs.push(0.5, 0.5);
    for (let j = 0; j < pLen - 1; j++) {
      if (flip) {
        indices.push(cIdx, ringOffset + j, ringOffset + j + 1);
      } else {
        indices.push(cIdx, ringOffset + j + 1, ringOffset + j);
      }
    }
  };
  capEnd(0, true);
  capEnd(uSteps * pLen, false);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createContouredHeelTabGeometry(silhouette: SilhouetteId): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  if (silhouette === 'runner') {
    // Sleek vertical runner heel pull tab
    shape.moveTo(-0.085, 0);
    shape.lineTo(0.085, 0);
    shape.bezierCurveTo(0.10, 0.08, 0.095, 0.17, 0.055, 0.22);
    shape.quadraticCurveTo(0, 0.245, -0.055, 0.22);
    shape.bezierCurveTo(-0.095, 0.17, -0.10, 0.08, -0.085, 0);
  } else {
    shape.moveTo(-0.155, 0);
    shape.lineTo(0.155, 0);
    shape.bezierCurveTo(0.20, 0.06, 0.19, 0.155, 0.115, 0.19);
    shape.quadraticCurveTo(0, 0.225, -0.115, 0.19);
    shape.bezierCurveTo(-0.19, 0.155, -0.20, 0.06, -0.155, 0);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.026,
    bevelEnabled: true,
    bevelThickness: 0.009,
    bevelSize: 0.007,
    bevelSegments: 3,
    curveSegments: 22,
  });

  const baseY = silhouette === 'high-top' ? 0.96 : silhouette === 'runner' ? 0.62 : 0.64;
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const zOffset = pos.getX(i);
    const h = pos.getY(i);
    const thick = pos.getZ(i);

    const vFrac = THREE.MathUtils.clamp(h / 0.22, 0, 1);
    const angle = zOffset * 1.42;
    const pt = footprintPoint(angle, 0.024 + vFrac * 0.014, silhouette);
    const len = Math.hypot(pt.x - uToX(0.18), pt.z - lastCenterZ(0.18)) || 1;
    const outX = (pt.x - uToX(0.18)) / len;
    const outZ = (pt.z - lastCenterZ(0.18)) / len;

    const y = baseY + h + toeSpringY(pt.u, silhouette);
    pos.setXYZ(i, pt.x + outX * thick, y, pt.z + outZ * thick);
  }
  geo.computeVertexNormals();
  return geo;
}

function quarterTopHeight(u: number, silhouette: SilhouetteId): number {
  if (u <= 0.45) {
    return collarRimHeightAtU(u, silhouette) - 0.012;
  }
  const startH = collarRimHeightAtU(0.45, silhouette) - 0.012;
  const t = THREE.MathUtils.clamp((u - 0.45) / 0.17, 0, 1);
  const endH = silhouette === 'runner' ? 0.38 : 0.41;
  return THREE.MathUtils.lerp(startH, endH, Math.pow(t, 1.25));
}

function createSideEmblemGeometry(side: 1 | -1, silhouette: SilhouetteId): THREE.BufferGeometry {
  const shapes: THREE.Shape[] = [];
  if (silhouette === 'runner') {
    const s = new THREE.Shape();
    s.moveTo(-0.92, 0.44);
    s.bezierCurveTo(-0.48, 0.355, -0.05, 0.335, 0.36, 0.40);
    s.lineTo(0.28, 0.468);
    s.bezierCurveTo(-0.08, 0.415, -0.45, 0.445, -0.82, 0.56);
    s.lineTo(-0.95, 0.52);
    s.closePath();
    shapes.push(s);
  } else if (silhouette === 'skate') {
    // Crisp twin architectural diagonal skate bars
    const bar1 = new THREE.Shape();
    bar1.moveTo(-0.92, 0.34);
    bar1.lineTo(-0.20, 0.57);
    bar1.lineTo(-0.11, 0.52);
    bar1.lineTo(-0.78, 0.30);
    bar1.closePath();

    const bar2 = new THREE.Shape();
    bar2.moveTo(-0.68, 0.29);
    bar2.lineTo(-0.04, 0.49);
    bar2.lineTo(0.04, 0.445);
    bar2.lineTo(-0.56, 0.255);
    bar2.closePath();
    shapes.push(bar1, bar2);
  } else {
    // Classic sweeping court wing (court-low & high-top)
    const s = new THREE.Shape();
    const lift = silhouette === 'high-top' ? 0.06 : 0;
    s.moveTo(-0.98, 0.45 + lift);
    s.bezierCurveTo(-0.62, 0.30, -0.16, 0.29, 0.18, 0.41);
    s.bezierCurveTo(0.28, 0.445, 0.27, 0.505, 0.17, 0.525);
    s.bezierCurveTo(-0.04, 0.42, -0.32, 0.39, -0.68, 0.49 + lift * 0.5);
    s.bezierCurveTo(-0.84, 0.535 + lift, -0.98, 0.55 + lift, -1.04, 0.51 + lift);
    s.closePath();
    shapes.push(s);
  }

  const geo = new THREE.ExtrudeGeometry(shapes, {
    depth: 0.020,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.006,
    bevelSegments: 3,
    curveSegments: 24,
  });

  if (side === -1) {
    geo.scale(1, 1, -1);
    const idx = geo.getIndex();
    if (idx) {
      const arr = idx.array;
      for (let i = 0; i < arr.length; i += 3) {
        const tmp = arr[i + 1];
        arr[i + 1] = arr[i + 2];
        arr[i + 2] = tmp;
      }
      idx.needsUpdate = true;
    } else {
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      for (let i = 0; i < pos.count; i += 3) {
        for (let k = 0; k < 3; k++) {
          const v1 = pos.array[(i + 1) * 3 + k];
          pos.array[(i + 1) * 3 + k] = pos.array[(i + 2) * 3 + k];
          pos.array[(i + 2) * 3 + k] = v1;
        }
        if (uv) {
          for (let k = 0; k < 2; k++) {
            const u1 = uv.array[(i + 1) * 2 + k];
            uv.array[(i + 1) * 2 + k] = uv.array[(i + 2) * 2 + k];
            uv.array[(i + 2) * 2 + k] = u1;
          }
        }
      }
      pos.needsUpdate = true;
      if (uv) uv.needsUpdate = true;
    }
  }

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const localZ = pos.getZ(i);
    const u = xToU(x);
    const cz = lastCenterZ(u);
    const spring = toeSpringY(u, silhouette);
    const yBot = midsoleTopY(u, silhouette) - 0.012;
    const yTop = quarterTopHeight(u, silhouette);
    const vFrac = THREE.MathUtils.clamp((y - yBot) / Math.max(0.08, yTop - yBot), 0, 1);
    const quarterInset = 0.056 * vFrac + Math.pow(vFrac, 1.45) * 0.016;
    const surfaceZ = cz + side * (soleHalfWidth(u, side, silhouette) - quarterInset - 0.004);
    pos.setY(i, y + spring);
    pos.setZ(i, surfaceZ + localZ);
  }
  geo.computeVertexNormals();
  return geo;
}

function eyestayInsetAtY(y: number, silhouette: SilhouetteId): number {
  const maxIn = silhouette === 'high-top' ? 0.175 : 0.195;
  return THREE.MathUtils.clamp(0.105 + (y - 0.42) * 0.22, 0.105, maxIn);
}

function createEyestayGeometry(side: 1 | -1, silhouette: SilhouetteId): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  if (silhouette === 'high-top') {
    shape.moveTo(0.32, 0.43);
    shape.lineTo(0.39, 0.49);
    shape.bezierCurveTo(0.24, 0.62, 0.02, 0.78, -0.14, 1.07);
    shape.lineTo(-0.27, 1.06);
    shape.lineTo(-0.21, 0.74);
    shape.bezierCurveTo(-0.04, 0.60, 0.14, 0.48, 0.25, 0.42);
  } else {
    shape.moveTo(0.32, 0.43);
    shape.lineTo(0.39, 0.49);
    shape.bezierCurveTo(0.24, 0.61, 0.04, 0.70, -0.15, 0.78);
    shape.lineTo(-0.27, 0.74);
    shape.lineTo(-0.21, 0.61);
    shape.bezierCurveTo(-0.04, 0.54, 0.14, 0.48, 0.25, 0.42);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 3,
    curveSegments: 20,
  });

  if (side === -1) {
    geo.scale(1, 1, -1);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const v1 = pos.array[(i + 1) * 3 + k];
        pos.array[(i + 1) * 3 + k] = pos.array[(i + 2) * 3 + k];
        pos.array[(i + 2) * 3 + k] = v1;
      }
      if (uv) {
        for (let k = 0; k < 2; k++) {
          const u1 = uv.array[(i + 1) * 2 + k];
          uv.array[(i + 1) * 2 + k] = uv.array[(i + 2) * 2 + k];
          uv.array[(i + 2) * 2 + k] = u1;
        }
      }
    }
    pos.needsUpdate = true;
    if (uv) uv.needsUpdate = true;
  }

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const localZ = pos.getZ(i);
    const u = xToU(x);
    const cz = lastCenterZ(u);
    const spring = toeSpringY(u, silhouette);
    const inset = eyestayInsetAtY(y, silhouette);
    const baseZ = cz + side * (soleHalfWidth(u, side, silhouette) - inset);
    pos.setY(i, y + spring);
    pos.setZ(i, baseZ + localZ);
  }
  geo.computeVertexNormals();
  return geo;
}

function tongueOuterY(x: number, w: number, silhouette: SilhouetteId): number {
  const lenTop = silhouette === 'high-top' ? 1.02 : 0.73;
  const thickBase = silhouette === 'skate' ? 0.056 : 0.038;
  const maxThick = thickBase + 0.015;
  const yTop = silhouette === 'high-top' ? 1.24 : 0.89;
  const xTop = silhouette === 'high-top' ? -0.22 : -0.26;
  const xOff = maxThick * 0.60;

  // Approximate inverse of x = lerp(0.31, xTop, t) - 0.05*t^2 + xOff
  let t = THREE.MathUtils.clamp((0.31 + xOff - x) / Math.max(0.1, 0.31 - xTop), 0, 1);
  for (let k = 0; k < 3; k++) {
    const fx = THREE.MathUtils.lerp(0.31, xTop, t) - t * t * 0.05 + xOff - x;
    const dfx = xTop - 0.31 - 0.1 * t;
    t = THREE.MathUtils.clamp(t - fx / (dfx || -0.5), 0, 1);
  }
  void lenTop;
  const yCenter =
    THREE.MathUtils.lerp(0.420, yTop, t) -
    Math.sin(t * Math.PI) * 0.042 -
    Math.pow(w, 2) * 0.42;
  return yCenter + maxThick * 0.78;
}

function createTongueGeometry(silhouette: SilhouetteId): THREE.BufferGeometry {
  const lenTop = silhouette === 'high-top' ? 1.02 : 0.73;
  // Build in normalized width space [-1, 1] so the tongue gussets cleanly underneath both eyestays
  const shape = new THREE.Shape();
  shape.moveTo(-1.0, 0);
  shape.lineTo(1.0, 0);
  shape.bezierCurveTo(1.04, lenTop * 0.35, 1.04, lenTop * 0.68, 0.94, lenTop * 0.92);
  shape.quadraticCurveTo(0, lenTop * 1.03, -0.94, lenTop * 0.92);
  shape.bezierCurveTo(-1.04, lenTop * 0.68, -1.04, lenTop * 0.35, -1.0, 0);
  shape.closePath();

  const thickBase = silhouette === 'skate' ? 0.056 : 0.038;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickBase,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.012,
    bevelSegments: 4,
    curveSegments: 24,
  });

  const yTop = silhouette === 'high-top' ? 1.24 : 0.89;
  const xTop = silhouette === 'high-top' ? -0.22 : -0.26;
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const wNorm = pos.getX(i);
    const len = pos.getY(i);
    const thick = pos.getZ(i);

    const t = THREE.MathUtils.clamp(len / lenTop, 0, 1);
    const x = THREE.MathUtils.lerp(0.31, xTop, t) - Math.pow(t, 2.0) * 0.05;
    const yCenter = THREE.MathUtils.lerp(0.420, yTop, t) - Math.sin(t * Math.PI) * 0.042;
    const u = xToU(x);
    const side: 1 | -1 = wNorm >= 0 ? 1 : -1;
    const eyInset = eyestayInsetAtY(yCenter, silhouette);
    // Tuck tongue edges ~0.017 inside the eyestay inner wall along the throat, then blend to classic crest width
    const throatHalfW = Math.max(0.18, soleHalfWidth(u, side, silhouette) - eyInset + 0.017);
    const crestBlend = THREE.MathUtils.smoothstep(t, 0.72, 0.96);
    const halfW = THREE.MathUtils.lerp(throatHalfW, 0.19, crestBlend);
    const w = wNorm * halfW;

    const y = yCenter - Math.pow(w, 2) * 0.42;
    const z = lastCenterZ(u) + w;
    pos.setXYZ(i, x + thick * 0.60, y + thick * 0.78, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function createFlatLaceRibbonGeometry(
  curve: THREE.Curve<THREE.Vector3>,
  segments = 20,
  halfWidth = 0.017,
  halfThick = 0.0045,
  closed = false,
  refUp?: THREE.Vector3,
): THREE.BufferGeometry {
  const ringSegs = 8;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const up = refUp ? refUp.clone().normalize() : new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3();
  const binormal = new THREE.Vector3();
  const normal = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const pt = curve.getPointAt(t);
    curve.getTangentAt(t, tangent).normalize();

    binormal.crossVectors(tangent, up);
    if (binormal.lengthSq() < 0.002) {
      binormal.crossVectors(tangent, new THREE.Vector3(1, 0, 0));
      if (binormal.lengthSq() < 0.002) {
        binormal.set(0, 0, 1);
      }
    }
    binormal.normalize();
    normal.crossVectors(binormal, tangent).normalize();

    for (let j = 0; j <= ringSegs; j++) {
      const phi = (j / ringSegs) * Math.PI * 2;
      const wOff = Math.cos(phi) * halfWidth;
      const tOff = Math.sin(phi) * halfThick;
      positions.push(
        pt.x + binormal.x * wOff + normal.x * tOff,
        pt.y + binormal.y * wOff + normal.y * tOff,
        pt.z + binormal.z * wOff + normal.z * tOff,
      );
      uvs.push(t * 6, j / ringSegs);
    }
  }

  const stride = ringSegs + 1;
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < ringSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, c);
      indices.push(a, c, d);
    }
  }

  if (!closed) {
    const capStart = positions.length / 3;
    const p0 = curve.getPointAt(0);
    positions.push(p0.x, p0.y, p0.z);
    uvs.push(0, 0.5);
    for (let j = 0; j < ringSegs; j++) {
      indices.push(capStart, j + 1, j);
    }
    const capEnd = positions.length / 3;
    const p1 = curve.getPointAt(1);
    positions.push(p1.x, p1.y, p1.z);
    uvs.push(1, 0.5);
    const lastRing = segments * stride;
    for (let j = 0; j < ringSegs; j++) {
      indices.push(capEnd, lastRing + j, lastRing + j + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function getEyeletPairs(silhouette: SilhouetteId): Array<{
  lat: THREE.Vector3;
  med: THREE.Vector3;
}> {
  const pairs: Array<{ lat: THREE.Vector3; med: THREE.Vector3 }> = [];
  const count = silhouette === 'high-top' ? 8 : silhouette === 'skate' ? 5 : 6;
  const xEnd = silhouette === 'high-top' ? -0.15 : -0.13;
  const yEnd = silhouette === 'high-top' ? 1.03 : 0.74;

  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const x = THREE.MathUtils.lerp(0.28, xEnd, t);
    const yArch = Math.sin(t * Math.PI) * (silhouette === 'high-top' ? 0.022 : 0.016);
    const yBase = THREE.MathUtils.lerp(0.495, yEnd, t) + yArch;
    const u = xToU(x);
    const cz = lastCenterZ(u);
    const spring = toeSpringY(u, silhouette);
    const inset = eyestayInsetAtY(yBase, silhouette);
    const zLat = cz + (soleHalfWidth(u, 1, silhouette) - inset + 0.018);
    const zMed = cz - (soleHalfWidth(u, -1, silhouette) - inset + 0.018);
    pairs.push({
      lat: new THREE.Vector3(x, yBase + spring, zLat),
      med: new THREE.Vector3(x, yBase + spring, zMed),
    });
  }
  return pairs;
}

/**
 * Builds any of the 4 architectural sneaker silhouettes ('court-low', 'high-top', 'runner', 'skate')
 * with all 12 customizable PBR material zones intact.
 */
export function buildSneakerModel(
  materialManager: SneakerMaterialManager,
  textures: ProceduralTextureSet,
  silhouette: SilhouetteId = 'court-low',
): BuiltSneaker {
  const root = new THREE.Group();
  root.name = `SneakerRoot_${silhouette}`;

  const panelGroups = {} as Record<SneakerPanelId, THREE.Group>;
  const basePositions = {} as Record<SneakerPanelId, THREE.Vector3>;
  const pickableMeshes: THREE.Mesh[] = [];
  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const extraMaterialsToDispose: THREE.Material[] = [];

  for (const meta of SNEAKER_PANELS) {
    const grp = new THREE.Group();
    grp.name = `PanelGroup_${meta.id}`;
    panelGroups[meta.id] = grp;
    basePositions[meta.id] = new THREE.Vector3(0, 0, 0);
    root.add(grp);
  }

  const registerMesh = (
    panelId: SneakerPanelId,
    geo: THREE.BufferGeometry,
    customMat?: THREE.Material,
  ): THREE.Mesh => {
    const pos = geo.attributes.position;
    if (pos) {
      let fixed = false;
      for (let i = 0; i < pos.array.length; i++) {
        if (!Number.isFinite(pos.array[i])) {
          pos.array[i] = 0;
          fixed = true;
        }
      }
      if (fixed) {
        pos.needsUpdate = true;
        geo.computeVertexNormals();
      }
    }
    geo.computeBoundingSphere();
    geometriesToDispose.push(geo);
    const mat = customMat ?? materialManager.getMaterial(panelId);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.panelId = panelId;
    panelGroups[panelId].add(mesh);
    pickableMeshes.push(mesh);
    return mesh;
  };

  // 1. OUTSOLE (Spine-lofted rounded footprint, smooth bevels, silhouette-tuned tread & pivot rings)
  const outsoleTop = silhouette === 'runner' ? 0.082 : silhouette === 'skate' ? 0.068 : 0.088;
  const outsoleGeo = createLoftedSoleGeometry({
    silhouette,
    inset: 0.0,
    bottomY: () => 0.0,
    topY: () => outsoleTop,
    bottomBevel: silhouette === 'skate' ? 0.016 : 0.022,
    topBevel: 0.010,
    angleSteps: 96,
    bevelSegs: 5,
  });
  registerMesh('outsole', outsoleGeo);

  // Outsole traction pods / ribs underneath
  const treadRadius = silhouette === 'runner' ? 0.015 : 0.010;
  const treadGeo = new THREE.CapsuleGeometry(treadRadius, 0.36, 6, 12);
  treadGeo.rotateX(Math.PI / 2);
  geometriesToDispose.push(treadGeo);
  const treadUs =
    silhouette === 'runner'
      ? [0.10, 0.17, 0.24, 0.31, 0.45, 0.53, 0.61, 0.69, 0.77, 0.85, 0.92]
      : [0.14, 0.20, 0.26, 0.32, 0.38, 0.44, 0.50, 0.56, 0.87, 0.92];
  const treadInst = new THREE.InstancedMesh(
    treadGeo,
    materialManager.getMaterial('outsole'),
    treadUs.length,
  );
  const dummy = new THREE.Object3D();
  for (let i = 0; i < treadUs.length; i++) {
    const u = treadUs[i];
    const x = uToX(u);
    const cz = lastCenterZ(u);
    const w = (soleHalfWidth(u, 1, silhouette) + soleHalfWidth(u, -1, silhouette)) * 0.58;
    dummy.position.set(x, 0.007 + toeSpringY(u, silhouette), cz);
    dummy.rotation.set(0, (i % 2 === 0 ? 1 : -1) * (silhouette === 'runner' ? 0.05 : 0.14), 0);
    dummy.scale.set(1, silhouette === 'runner' ? 1.15 : 0.8, Math.max(0.2, w / 0.38));
    dummy.updateMatrix();
    treadInst.setMatrixAt(i, dummy.matrix);
  }
  treadInst.instanceMatrix.needsUpdate = true;
  treadInst.computeBoundingSphere();
  treadInst.castShadow = true;
  treadInst.userData.panelId = 'outsole';
  panelGroups.outsole.add(treadInst);

  if (silhouette !== 'runner') {
    const pivotOuterGeo = new THREE.TorusGeometry(0.19, 0.011, 10, 36);
    pivotOuterGeo.rotateX(Math.PI / 2);
    pivotOuterGeo.translate(
      uToX(0.73),
      0.005 + toeSpringY(0.73, silhouette),
      lastCenterZ(0.73),
    );
    registerMesh('outsole', pivotOuterGeo);

    const pivotInnerGeo = new THREE.TorusGeometry(0.095, 0.009, 10, 28);
    pivotInnerGeo.rotateX(Math.PI / 2);
    pivotInnerGeo.translate(
      uToX(0.73),
      0.005 + toeSpringY(0.73, silhouette),
      lastCenterZ(0.73),
    );
    registerMesh('outsole', pivotInnerGeo);
  } else {
    // Runner protective outsole toe-tip wrap bumper
    const runnerTipGeo = createContouredShell({
      silhouette,
      uStart: 0.85,
      uEnd: 0.998,
      uSteps: 28,
      vSteps: 6,
      thickness: 0.022,
      bottomY: () => 0.05,
      topY: (u) => 0.14 + (u - 0.85) * 0.85,
      insetBottom: -0.008,
      insetTop: 0.004,
      sideMode: 'wrapFront',
      domeFactor: 0.01,
      topBevel: 0.008,
    });
    registerMesh('outsole', runnerTipGeo);
  }

  // 2. MIDSOLE (Sculpted spine-lofted cupsole / foam wedge / vulcanized foxing)
  const midsoleGeo = createLoftedSoleGeometry({
    silhouette,
    inset: 0.008,
    bottomY: () => (silhouette === 'runner' ? 0.048 : 0.054),
    topY: (u) => midsoleTopY(u, silhouette) + (silhouette === 'runner' ? 0.016 : 0.012),
    bottomBevel: silhouette === 'runner' ? 0.020 : 0.014,
    topBevel: silhouette === 'runner' ? 0.024 : 0.018,
    angleSteps: 96,
    bevelSegs: 5,
  });
  registerMesh('midsole', midsoleGeo);

  if (silhouette === 'runner') {
    // Sculpted rear aerodynamic midsole stabilizer heel clip
    const runnerClipGeo = createContouredShell({
      silhouette,
      uStart: 0.01,
      uEnd: 0.28,
      uSteps: 30,
      vSteps: 5,
      thickness: 0.022,
      bottomY: () => 0.12,
      topY: (u) => midsoleTopY(u, silhouette) + 0.015,
      insetBottom: -0.018,
      insetTop: -0.012,
      sideMode: 'wrapBack',
      topBevel: 0.006,
    });
    registerMesh('midsole', runnerClipGeo);
  } else if (silhouette === 'skate') {
    // Vulcanized ribbed front toe bumper + clean upper foxing stripe
    const toeBumperGeo = createContouredShell({
      silhouette,
      uStart: 0.78,
      uEnd: 0.996,
      uSteps: 30,
      vSteps: 4,
      thickness: 0.018,
      bottomY: () => 0.075,
      topY: () => 0.222,
      insetBottom: -0.012,
      insetTop: -0.008,
      sideMode: 'wrapFront',
      topBevel: 0.005,
    });
    registerMesh('midsole', toeBumperGeo);

    const foxingPts: THREE.Vector3[] = [];
    for (let i = 0; i < 96; i++) {
      const angle = (i / 96) * Math.PI * 2;
      const pt = footprintPoint(angle, -0.010, silhouette);
      const y = 0.205 + toeSpringY(pt.u, silhouette);
      foxingPts.push(new THREE.Vector3(pt.x, y, pt.z));
    }
    const foxingCurve = new THREE.CatmullRomCurve3(foxingPts, true);
    registerMesh('outsole', new THREE.TubeGeometry(foxingCurve, 120, 0.008, 8, true));
  } else {
    // Classic court sneaker heel midsole bar
    const heelBarGeo = createContouredShell({
      silhouette,
      uStart: 0.015,
      uEnd: 0.25,
      uSteps: 36,
      vSteps: 4,
      thickness: 0.016,
      bottomY: () => 0.115,
      topY: () => 0.152,
      insetBottom: -0.012,
      insetTop: -0.010,
      sideMode: 'wrapBack',
      topBevel: 0.004,
    });
    registerMesh('midsole', heelBarGeo);
  }

  // Stitched cupsole welt cord tucked cleanly into midsole upper channel
  const weltPts: THREE.Vector3[] = [];
  for (let i = 0; i < 96; i++) {
    const angle = (i / 96) * Math.PI * 2;
    const pt = footprintPoint(angle, 0.006, silhouette);
    const y = midsoleTopY(pt.u, silhouette) - 0.012 + toeSpringY(pt.u, silhouette);
    weltPts.push(new THREE.Vector3(pt.x, y, pt.z));
  }
  const weltCurve = new THREE.CatmullRomCurve3(weltPts, true);
  const weltGeo = new THREE.TubeGeometry(weltCurve, 120, 0.0075, 8, true);
  registerMesh('midsole', weltGeo);

  // Cushioned Footbed / Insole
  const insoleGeo = createLoftedSoleGeometry({
    silhouette,
    inset: 0.105,
    bottomY: (u) => midsoleTopY(u, silhouette) - 0.015,
    topY: (u) => midsoleTopY(u, silhouette) + 0.026,
    bottomBevel: 0.006,
    topBevel: 0.008,
    angleSteps: 64,
    bevelSegs: 3,
  });
  const insoleMat = new THREE.MeshStandardMaterial({
    color: '#25282e',
    roughness: 0.88,
    metalness: 0.02,
  });
  extraMaterialsToDispose.push(insoleMat);
  registerMesh('midsole', insoleGeo, insoleMat);

  // 3. VAMP / TOE BOX + Sunburst Perforations (omitted on clean skate suede / runner mesh if desired, kept crisp on court/high-top)
  const vampGeo = createToeBoxGeometry(silhouette);
  registerMesh('vamp', vampGeo);

  if (silhouette === 'court-low' || silhouette === 'high-top') {
    const perfGeo = new THREE.CylinderGeometry(0.010, 0.010, 0.008, 10);
    geometriesToDispose.push(perfGeo);
    const perfMat = new THREE.MeshStandardMaterial({
      color: '#121316',
      roughness: 0.95,
      metalness: 0.0,
    });
    extraMaterialsToDispose.push(perfMat);
    const perfCoords: Array<[number, number]> = [];
    for (let row = 0; row < 4; row++) {
      const u = 0.68 + row * 0.052;
      const countInRow = 4 + (row % 2);
      for (let k = 0; k < countInRow; k++) {
        const zOff = (k - (countInRow - 1) / 2) * 0.082;
        perfCoords.push([u, zOff]);
      }
    }
    const perfInst = new THREE.InstancedMesh(perfGeo, perfMat, perfCoords.length);
    for (let i = 0; i < perfCoords.length; i++) {
      const [u, zOff] = perfCoords[i];
      const x = uToX(u);
      const spring = toeSpringY(u, silhouette);
      const crownH = vampCrownHeight(u, silhouette) + spring;
      const z = lastCenterZ(u) + zOff;
      const drop = Math.pow(zOff / 0.28, 2) * 0.022;
      dummy.position.set(x, crownH - drop - 0.001, z);
      dummy.rotation.set(0, 0, -0.14);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      perfInst.setMatrixAt(i, dummy.matrix);
    }
    perfInst.instanceMatrix.needsUpdate = true;
    perfInst.computeBoundingSphere();
    perfInst.userData.panelId = 'vamp';
    panelGroups.vamp.add(perfInst);
  }

  // 4. MUDGUARD / TOE CAP WRAP
  const mudguardGeo = createContouredShell({
    silhouette,
    uStart: silhouette === 'skate' ? 0.56 : 0.54,
    uEnd: 0.996,
    uSteps: 56,
    vSteps: 10,
    thickness: 0.026,
    bottomY: (u) => midsoleTopY(u, silhouette) - 0.012,
    topY: (u) => {
      const t = THREE.MathUtils.clamp((u - 0.54) / 0.46, 0, 1);
      const baseH = silhouette === 'runner' ? 0.40 : silhouette === 'skate' ? 0.39 : 0.422;
      return baseH - Math.pow(t, 1.35) * 0.068;
    },
    insetBottom: -0.004,
    insetTop: 0.034,
    sideMode: 'wrapFront',
    domeFactor: 0.018,
    topBevel: 0.009,
  });
  registerMesh('mudguard', mudguardGeo);

  // 5. QUARTER PANELS (Flush rear wrap + lateral & medial sculpted sidewalls)
  const quarterRearGeo = createContouredShell({
    silhouette,
    uStart: 0.015,
    uEnd: 0.34,
    uSteps: 36,
    vSteps: 10,
    thickness: 0.026,
    bottomY: (u) => midsoleTopY(u, silhouette) - 0.010,
    topY: (u) => collarRimHeightAtU(u, silhouette) - 0.015,
    insetBottom: 0.008,
    insetTop: silhouette === 'high-top' ? 0.056 : 0.044,
    sideMode: 'wrapBack',
    domeFactor: 0.012,
    topBevel: 0.008,
  });
  registerMesh('quarter', quarterRearGeo);

  const quarterLatGeo = createContouredShell({
    silhouette,
    uStart: 0.14,
    uEnd: 0.62,
    uSteps: 38,
    vSteps: 10,
    thickness: 0.028,
    bottomY: (u) => midsoleTopY(u, silhouette) - 0.012,
    topY: (u) => quarterTopHeight(u, silhouette),
    insetBottom: 0.0,
    insetTop: 0.056,
    sideMode: 'lateral',
    domeFactor: 0.016,
    topBevel: 0.009,
  });
  registerMesh('quarter', quarterLatGeo);

  const quarterMedGeo = createContouredShell({
    silhouette,
    uStart: 0.14,
    uEnd: 0.62,
    uSteps: 38,
    vSteps: 10,
    thickness: 0.028,
    bottomY: (u) => midsoleTopY(u, silhouette) - 0.012,
    topY: (u) => quarterTopHeight(u, silhouette),
    insetBottom: 0.0,
    insetTop: 0.056,
    sideMode: 'medial',
    domeFactor: 0.016,
    topBevel: 0.009,
  });
  registerMesh('quarter', quarterMedGeo);

  // 6. SIDE EMBLEM (Silhouette-specific side wing / speed stripe / twin skate stripe)
  registerMesh('emblem', createSideEmblemGeometry(1, silhouette));
  registerMesh('emblem', createSideEmblemGeometry(-1, silhouette));

  // 7. HEEL COUNTER + CONTOURED HEEL TAB (+ High-Top Ankle Lockdown Strap)
  const heelCupGeo = createContouredShell({
    silhouette,
    uStart: 0.005,
    uEnd: 0.23,
    uSteps: 36,
    vSteps: 10,
    thickness: 0.028,
    bottomY: (u) => midsoleTopY(u, silhouette) - 0.010,
    topY: (u) => (silhouette === 'runner' ? 0.66 - u * 0.42 : 0.64 - u * 0.52),
    insetBottom: -0.003,
    insetTop: 0.032,
    sideMode: 'wrapBack',
    domeFactor: 0.016,
    topBevel: 0.008,
  });
  registerMesh('heelTab', heelCupGeo);

  registerMesh('heelTab', createContouredHeelTabGeometry(silhouette));

  if (silhouette === 'high-top') {
    // High-top ankle lockdown wrap strap around upper shaft
    const strapGeo = createContouredShell({
      silhouette,
      uStart: 0.03,
      uEnd: 0.42,
      uSteps: 34,
      vSteps: 5,
      thickness: 0.022,
      bottomY: () => 0.87,
      topY: () => 0.97,
      insetBottom: 0.032,
      insetTop: 0.034,
      sideMode: 'wrapBack',
      topBevel: 0.006,
    });
    registerMesh('heelTab', strapGeo);

    // Metallic ankle strap keeper buckle on lateral shaft
    const buckleGeo = new THREE.BoxGeometry(0.065, 0.115, 0.024);
    const buckleMesh = registerMesh('hardware', buckleGeo);
    const bU = 0.36;
    buckleMesh.position.set(uToX(bU), 0.92, lastCenterZ(bU) + soleHalfWidth(bU, 1, silhouette) - 0.022);
    buckleMesh.rotation.set(0.06, 0.14, 0);
  }

  // 8. PADDED COLLAR & OPEN INNER SOCKLINER CAVITY
  const collarGeo = createCollarAndSocklinerGeometry(silhouette);
  registerMesh('collar', collarGeo);

  // 9. EYESTAY OVERLAYS (Lateral & Medial)
  registerMesh('eyestay', createEyestayGeometry(1, silhouette));
  registerMesh('eyestay', createEyestayGeometry(-1, silhouette));

  // 10. PADDED TONGUE + WOVEN TONGUE LABEL
  const tongueGeo = createTongueGeometry(silhouette);
  registerMesh('tongue', tongueGeo);

  const labelGeo = new THREE.BoxGeometry(0.15, 0.12, 0.012);
  const labelMat = new THREE.MeshStandardMaterial({
    map: textures.tongueLabelColor,
    roughness: 0.72,
    metalness: 0.02,
  });
  extraMaterialsToDispose.push(labelMat);
  const labelMesh = registerMesh('tongue', labelGeo, labelMat);
  if (silhouette === 'high-top') {
    labelMesh.position.set(-0.165, 1.175, lastCenterZ(0.43));
    labelMesh.rotation.set(0, Math.PI / 2, 0);
    labelMesh.rotateX(-0.56);
  } else {
    labelMesh.position.set(-0.185, 0.845, lastCenterZ(0.42));
    labelMesh.rotation.set(0, Math.PI / 2, 0);
    labelMesh.rotateX(-0.76);
  }

  // 11. HARDWARE (Flush-oriented Metallic Eyelets + Court Lace Dubrae + Lace Aglets)
  const eyeletPairs = getEyeletPairs(silhouette);
  const eyeletGeo = new THREE.TorusGeometry(0.020, 0.0065, 12, 24);
  geometriesToDispose.push(eyeletGeo);
  const eyeletInst = new THREE.InstancedMesh(
    eyeletGeo,
    materialManager.getMaterial('hardware'),
    eyeletPairs.length * 2,
  );
  let eIdx = 0;
  for (const pair of eyeletPairs) {
    dummy.position.copy(pair.lat);
    dummy.scale.set(1, 1, 1);
    dummy.lookAt(pair.lat.x + 0.35, pair.lat.y + 0.58, pair.lat.z + 0.72);
    dummy.updateMatrix();
    eyeletInst.setMatrixAt(eIdx++, dummy.matrix);

    dummy.position.copy(pair.med);
    dummy.scale.set(1, 1, 1);
    dummy.lookAt(pair.med.x + 0.35, pair.med.y + 0.58, pair.med.z - 0.72);
    dummy.updateMatrix();
    eyeletInst.setMatrixAt(eIdx++, dummy.matrix);
  }
  eyeletInst.instanceMatrix.needsUpdate = true;
  eyeletInst.computeBoundingSphere();
  eyeletInst.castShadow = true;
  eyeletInst.userData.panelId = 'hardware';
  panelGroups.hardware.add(eyeletInst);

  if (silhouette === 'court-low' || silhouette === 'high-top') {
    const dubraeShape = new THREE.Shape();
    dubraeShape.moveTo(-0.024, -0.044);
    dubraeShape.lineTo(0.024, -0.044);
    dubraeShape.quadraticCurveTo(0.030, -0.044, 0.030, -0.038);
    dubraeShape.lineTo(0.030, 0.038);
    dubraeShape.quadraticCurveTo(0.030, 0.044, 0.024, 0.044);
    dubraeShape.lineTo(-0.024, 0.044);
    dubraeShape.quadraticCurveTo(-0.030, 0.044, -0.030, 0.038);
    dubraeShape.lineTo(-0.030, -0.038);
    dubraeShape.quadraticCurveTo(-0.030, -0.044, -0.024, -0.044);
    const dubraeGeo = new THREE.ExtrudeGeometry(dubraeShape, {
      depth: 0.008,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 2,
      curveSegments: 8,
    });
    dubraeGeo.rotateX(Math.PI / 2);
    const dubraeMesh = registerMesh('hardware', dubraeGeo);
    const p0Mid = new THREE.Vector3()
      .addVectors(eyeletPairs[0].lat, eyeletPairs[0].med)
      .multiplyScalar(0.5);
    const p0SurfY = Math.max(p0Mid.y + 0.018, tongueOuterY(p0Mid.x, 0, silhouette) + 0.015);
    dubraeMesh.position.set(p0Mid.x + 0.014, p0SurfY + 0.012, p0Mid.z);
    dubraeMesh.rotation.set(0, 0, -0.34);
  }

  // 12. INTERLACED FLAT RIBBON SHOELACES + CENTRAL KNOT, SMOOTH BOW LOOPS & COAXIAL AGLETS
  const laceW = silhouette === 'skate' ? 0.020 : 0.0155;
  const throatNormal =
    silhouette === 'high-top'
      ? new THREE.Vector3(0.68, 0.73, 0).normalize()
      : new THREE.Vector3(0.58, 0.81, 0).normalize();

  const buildVampLace = (p1: THREE.Vector3, p2: THREE.Vector3, clearance = 0.012) => {
    const s1 = p1.z >= 0 ? 1 : -1;
    const s2 = p2.z >= 0 ? 1 : -1;
    const in1 = p1.clone().add(new THREE.Vector3(-0.004, -0.006, -s1 * 0.010));
    const exit1 = p1.clone().add(new THREE.Vector3(0.008, 0.010, -s1 * 0.028));
    const exit2 = p2.clone().add(new THREE.Vector3(0.008, 0.010, -s2 * 0.028));
    const in2 = p2.clone().add(new THREE.Vector3(-0.004, -0.006, -s2 * 0.010));

    const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
    const cz = lastCenterZ(xToU(mid.x));
    const wOff = mid.z - cz;
    const surfY = tongueOuterY(mid.x, wOff, silhouette);
    mid.x += 0.016;
    mid.y = Math.max(mid.y + clearance, surfY + clearance);

    const curve = new THREE.CatmullRomCurve3([in1, exit1, mid, exit2, in2]);
    const geo = createFlatLaceRibbonGeometry(curve, 24, laceW, 0.0042, false, throatNormal);
    registerMesh('laces', geo);
  };

  buildVampLace(eyeletPairs[0].lat, eyeletPairs[0].med, 0.013);
  for (let i = 0; i < eyeletPairs.length - 1; i++) {
    buildVampLace(eyeletPairs[i].lat, eyeletPairs[i + 1].med, 0.010);
    buildVampLace(eyeletPairs[i].med, eyeletPairs[i + 1].lat, 0.022);
  }

  const topPair = eyeletPairs[eyeletPairs.length - 1];
  const topMid = new THREE.Vector3().addVectors(topPair.lat, topPair.med).multiplyScalar(0.5);
  const knotX = topMid.x + 0.014;
  const knotCz = lastCenterZ(xToU(knotX));
  const knotY = Math.max(topMid.y + 0.026, tongueOuterY(knotX, 0, silhouette) + 0.026);
  const knotCenter = new THREE.Vector3(knotX, knotY, knotCz);

  // Feed top eyelets cleanly into the central knot
  const buildFeedToKnot = (pEyelet: THREE.Vector3, sideSign: 1 | -1) => {
    const startIn = pEyelet.clone().add(new THREE.Vector3(-0.004, -0.006, -sideSign * 0.008));
    const midBridge = new THREE.Vector3().lerpVectors(pEyelet, knotCenter, 0.52);
    midBridge.y = Math.max(
      midBridge.y + 0.012,
      tongueOuterY(midBridge.x, midBridge.z - knotCz, silhouette) + 0.016,
    );
    midBridge.x += 0.010;
    const curve = new THREE.CatmullRomCurve3([startIn, midBridge, knotCenter]);
    registerMesh(
      'laces',
      createFlatLaceRibbonGeometry(curve, 16, laceW * 0.92, 0.0042, false, throatNormal),
    );
  };
  buildFeedToKnot(topPair.lat, 1);
  buildFeedToKnot(topPair.med, -1);

  // Sculpted central knot wrap
  const knotWrapGeo = new THREE.TorusGeometry(0.019, 0.012, 10, 20);
  knotWrapGeo.scale(1.0, 0.92, 1.45);
  const knotWrapMesh = registerMesh('laces', knotWrapGeo);
  knotWrapMesh.position.copy(knotCenter);
  knotWrapMesh.rotation.set(0, Math.PI / 2, silhouette === 'high-top' ? 0.68 : 0.56);

  // Smooth closed bow loops (4 distinct points, contoured above sloped tongue surface)
  const makeBowLoop = (sideSign: 1 | -1) => {
    const p1 = knotCenter.clone().add(new THREE.Vector3(0.054, 0.018, sideSign * 0.092));
    const p2 = knotCenter.clone().add(new THREE.Vector3(0.004, 0.002, sideSign * 0.132));
    const p3BackX = knotCenter.x - 0.038;
    const p3Z = sideSign * 0.056;
    const p3Y = Math.max(
      knotCenter.y + 0.016,
      tongueOuterY(p3BackX, p3Z, silhouette) + 0.020,
    );
    const p3 = new THREE.Vector3(p3BackX, p3Y, knotCenter.z + p3Z);
    return new THREE.CatmullRomCurve3([knotCenter.clone(), p1, p2, p3], true);
  };

  registerMesh(
    'laces',
    createFlatLaceRibbonGeometry(makeBowLoop(1), 32, laceW * 0.86, 0.0038, true, throatNormal),
  );
  registerMesh(
    'laces',
    createFlatLaceRibbonGeometry(makeBowLoop(-1), 32, laceW * 0.86, 0.0038, true, throatNormal),
  );

  // Smoothly draped lace tails + coaxially aligned metallic aglets
  const makeLaceTail = (sideSign: 1 | -1) => {
    const midX = knotCenter.x + 0.050;
    const midZ = sideSign * 0.112;
    const midY = Math.max(
      knotCenter.y - 0.006,
      tongueOuterY(midX, midZ, silhouette) + 0.022,
    );
    const endX = knotCenter.x + 0.098;
    const endZ = sideSign * 0.215;
    const endY = Math.max(
      knotCenter.y - 0.068,
      tongueOuterY(endX, endZ, silhouette) + 0.022,
    );
    return new THREE.CatmullRomCurve3([
      knotCenter.clone(),
      new THREE.Vector3(midX, midY, knotCenter.z + midZ),
      new THREE.Vector3(endX, endY, knotCenter.z + endZ),
    ]);
  };

  const tailLatCurve = makeLaceTail(1);
  const tailMedCurve = makeLaceTail(-1);
  registerMesh(
    'laces',
    createFlatLaceRibbonGeometry(tailLatCurve, 18, laceW * 0.88, 0.004, false, throatNormal),
  );
  registerMesh(
    'laces',
    createFlatLaceRibbonGeometry(tailMedCurve, 18, laceW * 0.88, 0.004, false, throatNormal),
  );

  const agletGeo = new THREE.CylinderGeometry(0.0085, 0.0085, 0.052, 14);
  const upAxis = new THREE.Vector3(0, 1, 0);

  const latEndPt = tailLatCurve.getPointAt(1);
  const latEndTan = tailLatCurve.getTangentAt(1).normalize();
  const agletLat = registerMesh('hardware', agletGeo);
  agletLat.quaternion.setFromUnitVectors(upAxis, latEndTan);
  agletLat.position.copy(latEndPt).addScaledVector(latEndTan, 0.018);

  const medEndPt = tailMedCurve.getPointAt(1);
  const medEndTan = tailMedCurve.getTangentAt(1).normalize();
  const agletMed = registerMesh('hardware', agletGeo.clone());
  agletMed.quaternion.setFromUnitVectors(upAxis, medEndTan);
  agletMed.position.copy(medEndPt).addScaledVector(medEndTan, 0.018);

  // Mudguard & Heel Counter perimeter micro-stitching
  const stitchGeo = new THREE.BoxGeometry(0.024, 0.005, 0.005);
  geometriesToDispose.push(stitchGeo);
  const stitchMat = new THREE.MeshStandardMaterial({
    color: '#d8d4ca',
    roughness: 0.75,
    metalness: 0.0,
  });
  extraMaterialsToDispose.push(stitchMat);

  const stitchCount = 34;
  const stitchInst = new THREE.InstancedMesh(stitchGeo, stitchMat, stitchCount);
  const mudStartU = silhouette === 'skate' ? 0.56 : 0.54;
  const aMudStart = Math.acos(THREE.MathUtils.clamp(1 - 2 * mudStartU, -1, 1));
  const mudBaseH = silhouette === 'runner' ? 0.40 : silhouette === 'skate' ? 0.39 : 0.422;
  for (let i = 0; i < stitchCount; i++) {
    const s = 0.05 + (i / (stitchCount - 1)) * 0.90;
    const angle = THREE.MathUtils.lerp(aMudStart, Math.PI * 2 - aMudStart, s);
    const pt = footprintPoint(angle, 0.050, silhouette);
    const ptNext = footprintPoint(angle + 0.02, 0.050, silhouette);
    const t = THREE.MathUtils.clamp((pt.u - mudStartU) / (1 - mudStartU), 0, 1);
    const y = mudBaseH - Math.pow(t, 1.35) * 0.068 + toeSpringY(pt.u, silhouette) - 0.012;
    const yaw = -Math.atan2(ptNext.z - pt.z, ptNext.x - pt.x);
    dummy.position.set(pt.x, y, pt.z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    stitchInst.setMatrixAt(i, dummy.matrix);
  }
  stitchInst.instanceMatrix.needsUpdate = true;
  stitchInst.computeBoundingSphere();
  stitchInst.userData.panelId = 'mudguard';
  panelGroups.mudguard.add(stitchInst);

  const heelStitchCount = 22;
  const heelStitchInst = new THREE.InstancedMesh(stitchGeo, stitchMat, heelStitchCount);
  const aHeelEnd = Math.acos(THREE.MathUtils.clamp(1 - 2 * 0.23, -1, 1));
  for (let i = 0; i < heelStitchCount; i++) {
    const s = 0.05 + (i / (heelStitchCount - 1)) * 0.90;
    const angle = THREE.MathUtils.lerp(aHeelEnd, -aHeelEnd, s);
    const pt = footprintPoint(angle, 0.044, silhouette);
    const ptNext = footprintPoint(angle - 0.02, 0.044, silhouette);
    const yTop =
      (silhouette === 'runner' ? 0.66 - pt.u * 0.42 : 0.64 - pt.u * 0.52) +
      toeSpringY(pt.u, silhouette) -
      0.012;
    const yaw = -Math.atan2(ptNext.z - pt.z, ptNext.x - pt.x);
    dummy.position.set(pt.x, yTop, pt.z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    heelStitchInst.setMatrixAt(i, dummy.matrix);
  }
  heelStitchInst.instanceMatrix.needsUpdate = true;
  heelStitchInst.computeBoundingSphere();
  heelStitchInst.userData.panelId = 'heelTab';
  panelGroups.heelTab.add(heelStitchInst);

  root.position.set(-0.04, 0, 0);

  return {
    root,
    silhouette,
    panelGroups,
    pickableMeshes,
    basePositions,
    dispose: () => {
      geometriesToDispose.forEach((g) => g.dispose());
      extraMaterialsToDispose.forEach((m) => m.dispose());
    },
  };
}
