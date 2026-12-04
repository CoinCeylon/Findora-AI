import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  IDLE_POSE,
  type ArmPose,
  type AvatarPose,
  type HeadFacePose,
  type SignKeyframe,
} from '../services/signLanguageKinematics';

export type AvatarPresetId = 'aria' | 'kavin' | 'sculpted';
export type CameraPresetId = 'auto' | 'front' | 'hands' | 'quarter' | 'profile';

export interface SignLanguageAvatar3DProps {
  keyframes: SignKeyframe[];
  isPlaying: boolean;
  playbackSpeed: number;
  loop: boolean;
  activeIndex: number;
  seekNonce: number;
  avatarPreset: AvatarPresetId;
  cameraPreset: CameraPresetId;
  cameraResetNonce: number;
  showHandTrail: boolean;
  autoZoomEnabled?: boolean;
  onActiveIndexChange?: (idx: number) => void;
  onPlaybackComplete?: () => void;
}

interface FingerRig {
  mcp: THREE.Group;
  pip: THREE.Group;
  dip: THREE.Group;
  baseSpreadAngle: number;
}

interface ThumbRig {
  cmc: THREE.Group;
  mcp: THREE.Group;
  ip: THREE.Group;
}

interface ArmRig {
  side: 1 | -1; // -1 = avatar's right (-X in +Z facing), +1 = avatar's left (+X)
  clavicle: THREE.Group;
  shoulder: THREE.Group;
  elbow: THREE.Group;
  forearmTwistGroup: THREE.Group;
  wrist: THREE.Group;
  palmRef: THREE.Object3D;
  thumb: ThumbRig;
  fingers: [FingerRig, FingerRig, FingerRig, FingerRig]; // index, middle, ring, pinky
}

interface HeadRig {
  neck: THREE.Group;
  head: THREE.Group;
  leftEye: THREE.Group;
  rightEye: THREE.Group;
  leftUpperLid: THREE.Mesh;
  rightUpperLid: THREE.Mesh;
  leftLowerLid: THREE.Mesh;
  rightLowerLid: THREE.Mesh;
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
  upperLip: THREE.Mesh;
  lowerLip: THREE.Mesh;
  mouthCavity: THREE.Mesh;
  hairAriaGroup: THREE.Group;
  hairKavinGroup: THREE.Group;
  hairSculptedGroup: THREE.Group;
}

interface AvatarRig {
  root: THREE.Group;
  torso: THREE.Group;
  chest: THREE.Group;
  head: HeadRig;
  rightArm: ArmRig;
  leftArm: ArmRig;
  materials: {
    skin: THREE.MeshPhysicalMaterial;
    skinCrease: THREE.MeshPhysicalMaterial;
    nail: THREE.MeshPhysicalMaterial;
    garment: THREE.MeshPhysicalMaterial;
    garmentInner: THREE.MeshPhysicalMaterial;
    garmentAccent: THREE.MeshPhysicalMaterial;
    hair: THREE.MeshPhysicalMaterial;
    lip: THREE.MeshPhysicalMaterial;
    jointAccent: THREE.MeshPhysicalMaterial;
  };
}

interface CameraPresetTarget {
  pos: [number, number, number];
  lookAt: [number, number, number];
  fov: number;
}

const CAMERA_PRESETS: Record<Exclude<CameraPresetId, 'auto'>, CameraPresetTarget> = {
  front: { pos: [0, 1.38, 2.08], lookAt: [0, 1.26, 0.08], fov: 33 },
  hands: { pos: [0.08, 1.21, 1.24], lookAt: [0.02, 1.15, 0.25], fov: 31 },
  quarter: { pos: [1.02, 1.39, 1.82], lookAt: [0, 1.26, 0.08], fov: 33 },
  profile: { pos: [-1.52, 1.35, 1.1], lookAt: [0, 1.26, 0.12], fov: 33 },
};

const AVATAR_PALETTES: Record<
  AvatarPresetId,
  {
    skin: number;
    skinCrease: number;
    skinSheen: number;
    skinRoughness: number;
    nail: number;
    garment: number;
    garmentSheen: number;
    garmentInner: number;
    garmentAccent: number;
    hair: number;
    hairSheen: number;
    lip: number;
    jointAccent: number;
    jointMetalness: number;
  }
> = {
  aria: {
    skin: 0xcd9673,
    skinCrease: 0xb17b5b,
    skinSheen: 0xf7b99a,
    skinRoughness: 0.46,
    nail: 0xecd0be,
    garment: 0x31372b, // Findora Deep Black Olive tailored blazer/knit
    garmentSheen: 0x5c6652,
    garmentInner: 0xf6f1e6,
    garmentAccent: 0xd8c39e, // Brushed Champagne Gold
    hair: 0x1d1613,
    hairSheen: 0x574339,
    lip: 0xa65a52,
    jointAccent: 0xcd9673,
    jointMetalness: 0.01,
  },
  kavin: {
    skin: 0xb07856,
    skinCrease: 0x956042,
    skinSheen: 0xe6a17c,
    skinRoughness: 0.48,
    nail: 0xd7ab91,
    garment: 0x252a21, // Obsidian Olive tailored knit
    garmentSheen: 0x4e5846,
    garmentInner: 0xefe9db,
    garmentAccent: 0xf95c4b, // Signature Coral
    hair: 0x161210,
    hairSheen: 0x42352e,
    lip: 0x8e4e46,
    jointAccent: 0xb07856,
    jointMetalness: 0.01,
  },
  sculpted: {
    skin: 0xeee6d8, // Warm Alabaster Editorial Portrait
    skinCrease: 0xd9cebc,
    skinSheen: 0xfff5ea,
    skinRoughness: 0.34,
    nail: 0xf8f3ea,
    garment: 0x31372b,
    garmentSheen: 0x626c58,
    garmentInner: 0xfaf7ee,
    garmentAccent: 0xd4b483,
    hair: 0xd6cab6,
    hairSheen: 0xf7efe2,
    lip: 0xd0b49d,
    jointAccent: 0xd4b483,
    jointMetalness: 0.45,
  },
};

// Pre-allocated math helpers (Zero GC inside animation loop)
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _rightPalmPos = new THREE.Vector3();
const _leftPalmPos = new THREE.Vector3();
const _focusMid = new THREE.Vector3();
const _headWorldPos = new THREE.Vector3();
const _toCamera = new THREE.Vector3();
const _tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ');
const _tmpQuat = new THREE.Quaternion();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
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

/**
 * Procedural lifelike skin albedo texture with subtle warm cheek/nose blush & micro-pore grain.
 */
function createLifelikeSkinTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);

  // Subtle subsurface warmth gradients across face & hands
  const warmCenter = ctx.createRadialGradient(
    size * 0.5,
    size * 0.46,
    size * 0.05,
    size * 0.5,
    size * 0.5,
    size * 0.52
  );
  warmCenter.addColorStop(0, 'rgba(255, 224, 210, 0.22)');
  warmCenter.addColorStop(0.55, 'rgba(248, 216, 198, 0.10)');
  warmCenter.addColorStop(1, 'rgba(216, 186, 170, 0.08)');
  ctx.fillStyle = warmCenter;
  ctx.fillRect(0, 0, size, size);

  // Fine natural skin micro-grain (deterministic pseudo-random — zero flicker)
  for (let i = 0; i < 4200; i++) {
    const x = (i * 197 + (i % 7) * 13) % size;
    const y = (i * 313 + (i % 11) * 17) % size;
    const warm = i % 3 === 0;
    ctx.fillStyle = warm ? 'rgba(255, 244, 236, 0.055)' : 'rgba(135, 84, 62, 0.028)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Procedural skin roughness variation map (slightly smoother nose/forehead, softer matte cheeks).
 */
function createSkinRoughnessTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#c8c8c8';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1800; i++) {
    const x = (i * 97) % size;
    const y = (i * 173) % size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(110,110,110,0.06)';
    ctx.fillRect(x, y, 3, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Procedural directional hair strand texture for natural silk-like sheen across individual locks.
 */
function createHairStrandTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);

  for (let x = 0; x < size; x += 2) {
    const shade = (Math.sin(x * 0.42) + 1) * 0.5;
    ctx.fillStyle =
      shade > 0.55
        ? `rgba(255, 245, 238, ${(shade - 0.5) * 0.28})`
        : `rgba(18, 12, 10, ${(0.6 - shade) * 0.24})`;
    ctx.fillRect(x, 0, 1.5, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Procedural tailored knit/twill fabric texture + soft draped fold shading.
 */
function createTailoredFabricTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);

  // Subtle woven twill diagonal threads
  for (let y = 0; y < size; y += 3) {
    for (let x = 0; x < size; x += 3) {
      const diag = ((x + y) / 3) % 2 === 0;
      ctx.fillStyle = diag ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.055)';
      ctx.fillRect(x, y, 2, 2);
    }
  }

  // Gentle vertical draped fold shadows
  for (let i = 0; i < 6; i++) {
    const gx = (i + 0.5) * (size / 6);
    const fold = ctx.createLinearGradient(gx - 18, 0, gx + 18, 0);
    fold.addColorStop(0, 'rgba(0,0,0,0)');
    fold.addColorStop(0.5, 'rgba(0,0,0,0.055)');
    fold.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fold;
    ctx.fillRect(gx - 18, 0, 36, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Procedural high-clarity human eye texture (warm sclera vignette, limbal ring, golden-espresso iris fibers, crisp pupil, dual catchlights).
 */
function createRealisticEyeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  // Natural warm sclera with subtle edge falloff (never sterile chalk white)
  const scleraGrad = ctx.createRadialGradient(cx, cy, size * 0.14, cx, cy, size * 0.5);
  scleraGrad.addColorStop(0, '#fcfaf5');
  scleraGrad.addColorStop(0.75, '#f2eae0');
  scleraGrad.addColorStop(1, '#dfc9bc');
  ctx.fillStyle = scleraGrad;
  ctx.fillRect(0, 0, size, size);

  // Deep limbal ring + layered amber-espresso iris
  const irisR = size * 0.41;
  const irisGrad = ctx.createRadialGradient(cx, cy, irisR * 0.22, cx, cy, irisR);
  irisGrad.addColorStop(0, '#6a472e');
  irisGrad.addColorStop(0.42, '#432b1c');
  irisGrad.addColorStop(0.82, '#22160f');
  irisGrad.addColorStop(0.96, '#140d09');
  irisGrad.addColorStop(1, '#0e0907');

  ctx.beginPath();
  ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
  ctx.fillStyle = irisGrad;
  ctx.fill();

  // Delicate radial iris crypts & golden-amber fibers
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 64; i++) {
    ctx.rotate((Math.PI * 2) / 64);
    ctx.strokeStyle =
      i % 3 === 0
        ? 'rgba(182, 130, 82, 0.28)'
        : i % 2 === 0
          ? 'rgba(116, 76, 46, 0.24)'
          : 'rgba(20, 12, 8, 0.34)';
    ctx.lineWidth = i % 3 === 0 ? 1.6 : 1.2;
    ctx.beginPath();
    ctx.moveTo(irisR * 0.34, 0);
    ctx.lineTo(irisR * 0.88, 0);
    ctx.stroke();
  }
  ctx.restore();

  // Crisp deep pupil
  ctx.beginPath();
  ctx.arc(cx, cy, irisR * 0.4, 0, Math.PI * 2);
  ctx.fillStyle = '#070606';
  ctx.fill();

  // Primary softbox catchlight + secondary warm bounce catchlight
  ctx.beginPath();
  ctx.arc(cx + irisR * 0.24, cy - irisR * 0.24, irisR * 0.145, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 253, 248, 0.94)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx - irisR * 0.2, cy + irisR * 0.22, irisR * 0.062, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 232, 222, 0.58)';
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createTravertinePlinthTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#EAE2D3';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 5) {
    ctx.fillStyle = y % 10 === 0 ? 'rgba(49,55,43,0.038)' : 'rgba(255,252,245,0.22)';
    ctx.fillRect(0, y, size, 2 + (y % 3));
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createRadialContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(34, 38, 30, 0.44)');
  grad.addColorStop(0.52, 'rgba(34, 38, 30, 0.16)');
  grad.addColorStop(1, 'rgba(34, 38, 30, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Anatomically sculpted realistic human head:
 * brow ridge, temporal taper, cheekbones, orbital recesses, philtrum dimple, defined mandible & soft chin.
 */
function createRealisticHeadGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.112, 60, 46);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Natural vertical cranial proportion
    y *= 1.19;

    // Occipital fullness at upper-rear skull
    if (y > 0.015 && z < 0) {
      z *= 1.1;
      x *= 1.015;
    }

    // Subtle temporal narrowing above cheekbones
    if (y > 0.025 && y < 0.075 && Math.abs(x) > 0.07 && z > -0.01) {
      x *= 0.955;
    }

    // Supraorbital brow ridge above eye sockets
    if (z > 0.065 && y > 0.036 && y < 0.064 && Math.abs(x) < 0.072) {
      const browBump = Math.cos(((y - 0.049) / 0.016) * (Math.PI / 2));
      const xFall = Math.cos((Math.abs(x) / 0.072) * (Math.PI / 2));
      z += Math.max(0, browBump * xFall) * 0.0052;
    }

    // Refined jawline & chin projection
    if (y < -0.008) {
      const lowerT = THREE.MathUtils.clamp((-y - 0.008) / 0.125, 0, 1);
      const jawTaper = 1 - Math.pow(lowerT, 1.85) * 0.46;
      x *= jawTaper;

      if (z > 0) {
        // Gentle chin point & mandible plane
        const centerWeight = Math.max(0, 1 - Math.abs(x) / 0.095);
        z += Math.sin(lowerT * Math.PI) * 0.015 * centerWeight;
      } else {
        // Taper clean neck-to-jaw transition underneath
        z *= 1 - lowerT * 0.28;
      }
    }

    // Zygomatic cheekbone sculpt
    if (z > 0.03 && y > -0.028 && y < 0.034 && Math.abs(x) > 0.034 && Math.abs(x) < 0.094) {
      const cheekY = Math.cos(((y - 0.004) / 0.032) * (Math.PI / 2));
      const cheekX = Math.sin(((Math.abs(x) - 0.034) / 0.06) * Math.PI);
      const bump = Math.max(0, cheekY * cheekX) * 0.0075;
      z += bump;
      x += Math.sign(x) * bump * 0.42;
    }

    // Orbital eye-socket hollows
    if (z > 0.055) {
      const dL = Math.hypot(x - 0.036, y - 0.024);
      const dR = Math.hypot(x + 0.036, y - 0.024);
      const dEye = Math.min(dL, dR);
      if (dEye < 0.028) {
        const recess = Math.pow(1 - dEye / 0.028, 1.3) * 0.011;
        z -= recess;
      }
    }

    // Subtle philtrum indent above upper lip
    if (z > 0.08 && y > -0.056 && y < -0.024 && Math.abs(x) < 0.014) {
      const pDepth = (1 - Math.abs(x) / 0.014) * Math.sin(((y + 0.056) / 0.032) * Math.PI);
      z -= pDepth * 0.0028;
    }

    pos.setXYZ(i, x, y + 0.135, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Tapered organic limb segment with realistic muscular contour & subtle tailored sleeve fold profile.
 */
function createOrganicLimbGeometry(
  length: number,
  topR: number,
  midR: number,
  botR: number,
  radialSegments = 26,
  fabricFolds = false
): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const swell = Math.sin(t * Math.PI) * (midR - (topR + botR) * 0.5);
    const foldWave = fabricFolds ? Math.sin(t * Math.PI * 5) * 0.0014 : 0;
    const baseR = THREE.MathUtils.lerp(topR, botR, t);
    const r = Math.max(0.004, baseR + swell + foldWave);
    pts.push(new THREE.Vector2(r, -t * length));
  }
  const geo = new THREE.LatheGeometry(pts, radialSegments);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Organic tapered phalanx geometry with soft anatomical pads and rounded tips.
 */
function createOrganicPhalanxGeometry(length: number, baseR: number, tipR: number): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0.0025),
    new THREE.Vector2(baseR * 0.92, 0.0),
    new THREE.Vector2(baseR, -length * 0.16),
    new THREE.Vector2((baseR + tipR) * 0.49, -length * 0.52),
    new THREE.Vector2(tipR * 1.01, -length * 0.85),
    new THREE.Vector2(tipR * 0.72, -length * 0.96),
    new THREE.Vector2(0.001, -length - 0.002),
  ];
  const geo = new THREE.LatheGeometry(pts, 14);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a tapered organic hair ribbon/lock mesh along a 3D curve (root fuller, tip softly tapered — ZERO helmet caps!).
 */
function createTaperedHairStrandGeometry(
  points: Array<[number, number, number]>,
  rootRadius: number,
  tipRadius: number,
  tubularSegments = 18,
  radialSegments = 8
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const geo = new THREE.TubeGeometry(curve, tubularSegments, 1, radialSegments, false);
  const pos = geo.attributes.position;
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const center = new THREE.Vector3();
  const offset = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, center);
    // Natural hair lock taper: fuller through mid-crown, gracefully tapering to a fine tip
    const profile =
      t < 0.15
        ? THREE.MathUtils.lerp(rootRadius * 0.75, rootRadius, t / 0.15)
        : THREE.MathUtils.lerp(rootRadius, tipRadius, Math.pow((t - 0.15) / 0.85, 1.35));

    const binormal = frames.binormals[i];
    const normal = frames.normals[i];

    for (let j = 0; j <= radialSegments; j++) {
      const idx = i * (radialSegments + 1) + j;
      const angle = (j / radialSegments) * Math.PI * 2;
      // Slightly flattened ribbon cross-section (1.28x wide, 0.72x thick) for realistic hair lock layering
      const rx = Math.cos(angle) * profile * 1.28;
      const ry = Math.sin(angle) * profile * 0.72;
      offset.copy(normal).multiplyScalar(rx).addScaledVector(binormal, ry);
      pos.setXYZ(idx, center.x + offset.x, center.y + offset.y, center.z + offset.z);
    }
  }

  geo.computeVertexNormals();
  return geo;
}

function cloneArmPose(src: ArmPose): ArmPose {
  return {
    ...src,
    fingers: [...src.fingers] as [number, number, number, number, number],
  };
}

function clonePose(src: AvatarPose): AvatarPose {
  return {
    rightArm: cloneArmPose(src.rightArm),
    leftArm: cloneArmPose(src.leftArm),
    head: { ...src.head },
  };
}

function lerpArmPose(a: ArmPose, b: ArmPose, t: number, out: ArmPose): void {
  out.shoulderPitch = THREE.MathUtils.lerp(a.shoulderPitch, b.shoulderPitch, t);
  out.shoulderAbduct = THREE.MathUtils.lerp(a.shoulderAbduct, b.shoulderAbduct, t);
  out.shoulderYaw = THREE.MathUtils.lerp(a.shoulderYaw, b.shoulderYaw, t);
  out.elbowFlex = THREE.MathUtils.lerp(a.elbowFlex, b.elbowFlex, t);
  out.forearmTwist = THREE.MathUtils.lerp(a.forearmTwist, b.forearmTwist, t);
  out.wristPitch = THREE.MathUtils.lerp(a.wristPitch, b.wristPitch, t);
  out.wristYaw = THREE.MathUtils.lerp(a.wristYaw, b.wristYaw, t);
  out.wristRoll = THREE.MathUtils.lerp(a.wristRoll, b.wristRoll, t);
  out.spread = THREE.MathUtils.lerp(a.spread, b.spread, t);
  out.thumbOppose = THREE.MathUtils.lerp(a.thumbOppose, b.thumbOppose, t);
  for (let i = 0; i < 5; i++) {
    out.fingers[i] = THREE.MathUtils.lerp(a.fingers[i], b.fingers[i], t);
  }
}

function lerpHeadPose(a: HeadFacePose, b: HeadFacePose, t: number, out: HeadFacePose): void {
  out.headPitch = THREE.MathUtils.lerp(a.headPitch, b.headPitch, t);
  out.headYaw = THREE.MathUtils.lerp(a.headYaw, b.headYaw, t);
  out.headRoll = THREE.MathUtils.lerp(a.headRoll, b.headRoll, t);
  out.eyebrows = THREE.MathUtils.lerp(a.eyebrows, b.eyebrows, t);
  out.smile = THREE.MathUtils.lerp(a.smile, b.smile, t);
  out.mouthOpen = THREE.MathUtils.lerp(a.mouthOpen, b.mouthOpen, t);
  out.torsoPitch = THREE.MathUtils.lerp(a.torsoPitch, b.torsoPitch, t);
  out.torsoYaw = THREE.MathUtils.lerp(a.torsoYaw, b.torsoYaw, t);
}

/**
 * Frame-rate independent Quaternion SLERP helper (Zero GC via pre-allocated _tmpEuler / _tmpQuat).
 */
function slerpJointEuler(
  obj: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  order: THREE.EulerOrder,
  lambda: number,
  dt: number
): void {
  _tmpEuler.set(x, y, z, order);
  _tmpQuat.setFromEuler(_tmpEuler);
  const alpha = 1 - Math.exp(-lambda * dt);
  obj.quaternion.slerp(_tmpQuat, alpha);
}

/**
 * Builds the Cinema-Grade Realistic Human Signer with layered hair locks (zero helmet caps),
 * multi-part ears/nose/eyes/eyelids, tailored clothing folds, and anatomical 5-finger hands
 * with metacarpal tendon ridges and knuckle crease detailing.
 */
function buildCinemaRealisticHumanoid(
  preset: AvatarPresetId,
  skinTexture: THREE.CanvasTexture,
  skinRoughnessTex: THREE.CanvasTexture,
  fabricTexture: THREE.CanvasTexture,
  hairTexture: THREE.CanvasTexture,
  irisTexture: THREE.CanvasTexture
): AvatarRig {
  const palette = AVATAR_PALETTES[preset];

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: palette.skin,
    map: skinTexture,
    roughnessMap: skinRoughnessTex,
    roughness: palette.skinRoughness,
    metalness: 0.0,
    sheen: 0.56, // Warm subsurface-scattering feel along grazing edges
    sheenRoughness: 0.58,
    sheenColor: new THREE.Color(palette.skinSheen),
    clearcoat: 0.06,
    clearcoatRoughness: 0.65,
    specularIntensity: 0.38,
  });

  const skinCreaseMat = new THREE.MeshPhysicalMaterial({
    color: palette.skinCrease,
    roughness: palette.skinRoughness + 0.14,
    metalness: 0.0,
    sheen: 0.25,
    sheenColor: new THREE.Color(palette.skinSheen),
  });

  const nailMat = new THREE.MeshPhysicalMaterial({
    color: palette.nail,
    roughness: 0.2,
    metalness: 0.02,
    clearcoat: 0.72,
    clearcoatRoughness: 0.16,
  });

  const garmentMat = new THREE.MeshPhysicalMaterial({
    color: palette.garment,
    map: fabricTexture,
    roughness: 0.85,
    metalness: 0.02,
    sheen: 0.65,
    sheenRoughness: 0.74,
    sheenColor: new THREE.Color(palette.garmentSheen),
  });

  const garmentInnerMat = new THREE.MeshPhysicalMaterial({
    color: palette.garmentInner,
    map: fabricTexture,
    roughness: 0.88,
    metalness: 0.0,
    sheen: 0.32,
    sheenRoughness: 0.8,
  });

  const garmentAccentMat = new THREE.MeshPhysicalMaterial({
    color: palette.garmentAccent,
    roughness: 0.26,
    metalness: 0.74,
    clearcoat: 0.35,
  });

  const hairMat = new THREE.MeshPhysicalMaterial({
    color: palette.hair,
    map: hairTexture,
    roughness: 0.42,
    metalness: 0.05,
    sheen: 0.78, // Natural silk-hair highlight sweep
    sheenRoughness: 0.38,
    sheenColor: new THREE.Color(palette.hairSheen),
  });

  const lipMat = new THREE.MeshPhysicalMaterial({
    color: palette.lip,
    roughness: 0.34,
    metalness: 0.0,
    clearcoat: 0.24,
    clearcoatRoughness: 0.38,
    sheen: 0.34,
    sheenColor: new THREE.Color(0xf6b5a8),
  });

  const mouthInteriorMat = new THREE.MeshStandardMaterial({
    color: 0x3b1a18,
    roughness: 0.86,
    metalness: 0.0,
  });

  const jointAccentMat = new THREE.MeshPhysicalMaterial({
    color: palette.jointAccent,
    map: preset === 'sculpted' ? null : skinTexture,
    roughness: preset === 'sculpted' ? 0.3 : palette.skinRoughness,
    metalness: palette.jointMetalness,
    sheen: preset === 'sculpted' ? 0.2 : 0.48,
    sheenColor: new THREE.Color(palette.skinSheen),
  });

  const eyeSurfaceMat = new THREE.MeshPhysicalMaterial({
    map: irisTexture,
    roughness: 0.07,
    metalness: 0.0,
    clearcoat: 1.0, // Wet corneal catchlight reflection
    clearcoatRoughness: 0.03,
  });

  const root = new THREE.Group();

  // --- 1. Sculpted Organic Torso & Tailored Garment with Draped Folds ---
  const torso = new THREE.Group();
  torso.position.set(0, 0.78, 0);
  root.add(torso);

  const torsoProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.168, 0.01),
    new THREE.Vector2(0.175, 0.1),
    new THREE.Vector2(0.165, 0.22),
    new THREE.Vector2(0.188, 0.35),
    new THREE.Vector2(0.214, 0.47),
    new THREE.Vector2(0.224, 0.545),
    new THREE.Vector2(0.178, 0.61),
    new THREE.Vector2(0.112, 0.642),
    new THREE.Vector2(0.072, 0.65),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoProfile, 44);
  torsoGeo.scale(1.08, 1.0, 0.66);
  // Subtle organic clothing drape waves along chest & waist
  const tPos = torsoGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const y = tPos.getY(i);
    const z = tPos.getZ(i);
    if (z > 0.04 && y > 0.12 && y < 0.55) {
      const drape = Math.sin(x * 26 + y * 9) * 0.0022;
      tPos.setZ(i, z + drape);
    }
  }
  torsoGeo.computeVertexNormals();
  const torsoMesh = new THREE.Mesh(torsoGeo, garmentMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torso.add(torsoMesh);

  // Breathing upper-chest group
  const chest = new THREE.Group();
  chest.position.set(0, 0.45, 0);
  torso.add(chest);

  // Inner editorial shirt crew/V collar
  const innerTeeGeo = new THREE.CylinderGeometry(0.084, 0.102, 0.115, 28);
  innerTeeGeo.scale(1.0, 1.0, 0.85);
  const innerTee = new THREE.Mesh(innerTeeGeo, garmentInnerMat);
  innerTee.position.set(0, 0.172, 0.014);
  chest.add(innerTee);

  // Tailored sculpted blazer lapels with organic fold curvature
  const collarCurveL = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.012, 0.11, 0.132),
    new THREE.Vector3(0.068, 0.184, 0.098),
    new THREE.Vector3(0.094, 0.214, 0.016),
    new THREE.Vector3(0.056, 0.224, -0.075),
    new THREE.Vector3(0.0, 0.228, -0.088),
  ]);
  const collarCurveR = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.012, 0.11, 0.132),
    new THREE.Vector3(-0.068, 0.184, 0.098),
    new THREE.Vector3(-0.094, 0.214, 0.016),
    new THREE.Vector3(-0.056, 0.224, -0.075),
    new THREE.Vector3(0.0, 0.228, -0.088),
  ]);
  const leftLapel = new THREE.Mesh(new THREE.TubeGeometry(collarCurveL, 22, 0.017, 12, false), garmentMat);
  const rightLapel = new THREE.Mesh(new THREE.TubeGeometry(collarCurveR, 22, 0.017, 12, false), garmentMat);
  leftLapel.castShadow = true;
  rightLapel.castShadow = true;
  chest.add(leftLapel, rightLapel);

  // Tailored chest pocket welt + subtle lapel enamel pin
  const pocketWelt = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.008, 0.006), garmentAccentMat);
  pocketWelt.position.set(0.092, 0.04, 0.136);
  pocketWelt.rotation.y = 0.28;
  chest.add(pocketWelt);

  const coralPinMat = new THREE.MeshPhysicalMaterial({
    color: 0xf95c4b,
    roughness: 0.2,
    metalness: 0.22,
    clearcoat: 0.9,
  });
  const lapelPin = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.0045, 18), coralPinMat);
  lapelPin.rotation.x = Math.PI / 2;
  lapelPin.position.set(0.072, 0.096, 0.132);
  chest.add(lapelPin);

  // --- 2. Organic Neck & Cinema-Grade Realistic Human Head ---
  const neck = new THREE.Group();
  neck.position.set(0, 0.642, 0.006);
  torso.add(neck);

  const neckProfile = [
    new THREE.Vector2(0.088, 0.0),
    new THREE.Vector2(0.066, 0.032),
    new THREE.Vector2(0.054, 0.082),
    new THREE.Vector2(0.057, 0.125),
    new THREE.Vector2(0.048, 0.145),
  ];
  const neckGeo = new THREE.LatheGeometry(neckProfile, 28);
  neckGeo.scale(0.98, 1.0, 1.04);
  const neckMesh = new THREE.Mesh(neckGeo, skinMat);
  neckMesh.castShadow = true;
  neck.add(neckMesh);

  const head = new THREE.Group();
  head.position.set(0, 0.118, 0.008);
  neck.add(head);

  const headGeo = createRealisticHeadGeometry();
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  head.add(headMesh);

  // Realistic Sculpted Nose (bridge + rounded tip + alar wings + subtle shadowed nostrils)
  const noseBridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.03, 8, 16), skinMat);
  noseBridge.position.set(0, 0.133, 0.11);
  noseBridge.rotation.x = -0.25;
  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.0118, 18, 14), skinMat);
  noseTip.position.set(0, 0.113, 0.117);
  noseTip.scale.set(1.12, 0.84, 0.94);
  const noseWingL = new THREE.Mesh(new THREE.SphereGeometry(0.0072, 12, 10), skinMat);
  noseWingL.position.set(0.0105, 0.11, 0.109);
  const noseWingR = new THREE.Mesh(new THREE.SphereGeometry(0.0072, 12, 10), skinMat);
  noseWingR.position.set(-0.0105, 0.11, 0.109);
  const nostrilL = new THREE.Mesh(new THREE.SphereGeometry(0.0032, 8, 8), skinCreaseMat);
  nostrilL.position.set(0.0065, 0.106, 0.111);
  nostrilL.scale.set(1.1, 0.45, 0.8);
  const nostrilR = new THREE.Mesh(new THREE.SphereGeometry(0.0032, 8, 8), skinCreaseMat);
  nostrilR.position.set(-0.0065, 0.106, 0.111);
  nostrilR.scale.set(1.1, 0.45, 0.8);
  head.add(noseBridge, noseTip, noseWingL, noseWingR, nostrilL, nostrilR);

  // Multi-Part Anatomical Ears (outer helix ridge + concha recess + soft earlobe)
  const buildEar = (xSign: 1 | -1) => {
    const earGroup = new THREE.Group();
    earGroup.position.set(xSign * 0.105, 0.134, -0.007);
    earGroup.rotation.y = xSign * 0.24;
    earGroup.rotation.z = -xSign * 0.06;

    const earShell = new THREE.Mesh(new THREE.SphereGeometry(0.022, 16, 14), skinMat);
    earShell.scale.set(0.38, 1.24, 0.72);
    earGroup.add(earShell);

    const helixCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.012, 0.01),
      new THREE.Vector3(xSign * 0.004, 0.024, 0.0),
      new THREE.Vector3(xSign * 0.005, 0.01, -0.013),
      new THREE.Vector3(xSign * 0.003, -0.014, -0.01),
      new THREE.Vector3(0, -0.023, 0.002),
    ]);
    const helix = new THREE.Mesh(new THREE.TubeGeometry(helixCurve, 14, 0.0042, 8, false), skinMat);
    earGroup.add(helix);

    const concha = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 10), skinCreaseMat);
    concha.scale.set(0.32, 1.05, 0.7);
    concha.position.set(xSign * 0.004, 0.0, 0.002);
    earGroup.add(concha);

    head.add(earGroup);
  };
  buildEar(1);
  buildEar(-1);

  // Detailed Realistic Eyes (Sclera + Radial Iris + Catchlight + Eyelids + Delicate Lashes)
  const buildEye = (xSign: 1 | -1) => {
    const eyeSocket = new THREE.Group();
    eyeSocket.position.set(xSign * 0.036, 0.157, 0.093);
    head.add(eyeSocket);

    const eyeBallGroup = new THREE.Group();
    eyeSocket.add(eyeBallGroup);

    const eyeSphere = new THREE.Mesh(new THREE.SphereGeometry(0.0146, 24, 20), eyeSurfaceMat);
    eyeSphere.rotation.y = -Math.PI / 2;
    eyeBallGroup.add(eyeSphere);

    // Sculpted Upper Eyelid with natural fold crease
    const upperLidGeo = new THREE.SphereGeometry(0.0162, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.56);
    const upperLid = new THREE.Mesh(upperLidGeo, skinMat);
    upperLid.scale.set(1.16, 0.96, 0.92);
    upperLid.rotation.x = -0.68;
    eyeSocket.add(upperLid);

    // Sculpted Lower Eyelid
    const lowerLidGeo = new THREE.SphereGeometry(
      0.0158,
      20,
      10,
      0,
      Math.PI * 2,
      Math.PI * 0.65,
      Math.PI * 0.35
    );
    const lowerLid = new THREE.Mesh(lowerLidGeo, skinMat);
    lowerLid.scale.set(1.14, 0.92, 0.88);
    eyeSocket.add(lowerLid);

    // Subtle dark upper lash contour
    const lashCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.0155, 0.001, 0.0105),
      new THREE.Vector3(0.0, 0.0072, 0.0154),
      new THREE.Vector3(0.0155, 0.001, 0.0105),
    ]);
    const lash = new THREE.Mesh(new THREE.TubeGeometry(lashCurve, 14, 0.0016, 6, false), hairMat);
    upperLid.add(lash);

    return { eyeBallGroup, upperLid, lowerLid };
  };

  const leftEyeBuilt = buildEye(1);
  const rightEyeBuilt = buildEye(-1);

  // Expressive Tapered Eyebrows
  const buildBrow = (xSign: 1 | -1) => {
    const browGeo = createTaperedHairStrandGeometry(
      [
        [-xSign * 0.018, -0.0022, 0.0045],
        [-xSign * 0.004, 0.0038, 0.0068],
        [xSign * 0.009, 0.0042, 0.005],
        [xSign * 0.021, -0.0032, -0.0025],
      ],
      0.0036,
      0.0014,
      14,
      8
    );
    const brow = new THREE.Mesh(browGeo, hairMat);
    brow.position.set(xSign * 0.038, 0.181, 0.097);
    head.add(brow);
    return brow;
  };
  const leftBrow = buildBrow(1);
  const rightBrow = buildBrow(-1);

  // Sculpted Upper & Lower Lips with Cupid's Bow + Mouth Cavity
  const upperLipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.021, -0.0022, -0.0045),
    new THREE.Vector3(-0.008, 0.0038, 0.0042),
    new THREE.Vector3(0.0, 0.0016, 0.0056),
    new THREE.Vector3(0.008, 0.0038, 0.0042),
    new THREE.Vector3(0.021, -0.0022, -0.0045),
  ]);
  const upperLip = new THREE.Mesh(new THREE.TubeGeometry(upperLipCurve, 20, 0.0042, 10, false), lipMat);
  upperLip.position.set(0, 0.079, 0.101);

  const lowerLipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.0195, 0.001, -0.0045),
    new THREE.Vector3(-0.0085, -0.0042, 0.0042),
    new THREE.Vector3(0.0, -0.0054, 0.0056),
    new THREE.Vector3(0.0085, -0.0042, 0.0042),
    new THREE.Vector3(0.0195, 0.001, -0.0045),
  ]);
  const lowerLip = new THREE.Mesh(new THREE.TubeGeometry(lowerLipCurve, 20, 0.0048, 10, false), lipMat);
  lowerLip.position.set(0, 0.0738, 0.1);

  const mouthCavity = new THREE.Mesh(new THREE.SphereGeometry(0.0155, 14, 10), mouthInteriorMat);
  mouthCavity.scale.set(1.12, 0.24, 0.52);
  mouthCavity.position.set(0, 0.076, 0.096);
  head.add(mouthCavity, upperLip, lowerLip);

  // --- NATURAL LAYERED HAIR STRANDS (ZERO HELMET CAPS!) ---
  // Tight scalp under-layer purely to prevent scalp skin peek-through between locks
  const buildScalpUnderlayer = (parent: THREE.Group, yOffset: number, coveragePhi: number) => {
    const scalpGeo = new THREE.SphereGeometry(0.111, 28, 20, 0, Math.PI * 2, 0, Math.PI * coveragePhi);
    scalpGeo.scale(1.005, 1.15, 1.045);
    const scalp = new THREE.Mesh(scalpGeo, hairMat);
    scalp.position.set(0, yOffset, -0.008);
    parent.add(scalp);
  };

  // 1) Aria: Natural Side-Parted Layered Editorial Waves (24 sculpted individual tapered hair locks)
  const hairAriaGroup = new THREE.Group();
  buildScalpUnderlayer(hairAriaGroup, 0.16, 0.46);

  const ariaLocks: Array<{ pts: Array<[number, number, number]>; r0: number; r1: number }> = [
    // Soft side-swept front curtain layers from natural left-of-center part (-0.025, 0.268)
    { pts: [[-0.024, 0.268, 0.048], [0.026, 0.252, 0.092], [0.078, 0.205, 0.082], [0.108, 0.125, 0.032], [0.102, 0.032, -0.012]], r0: 0.017, r1: 0.006 },
    { pts: [[-0.02, 0.266, 0.062], [0.036, 0.238, 0.098], [0.092, 0.175, 0.064], [0.112, 0.088, 0.015], [0.096, 0.005, -0.022]], r0: 0.015, r1: 0.005 },
    { pts: [[-0.028, 0.265, 0.052], [-0.066, 0.238, 0.084], [-0.102, 0.176, 0.052], [-0.112, 0.096, 0.008], [-0.094, 0.012, -0.026]], r0: 0.016, r1: 0.0055 },
    { pts: [[-0.032, 0.262, 0.032], [-0.082, 0.222, 0.055], [-0.112, 0.146, 0.015], [-0.108, 0.058, -0.018], [-0.088, -0.01, -0.035]], r0: 0.018, r1: 0.0065 },
    // Crown volume sweeping locks (both sides)
    { pts: [[-0.022, 0.272, 0.015], [0.045, 0.258, 0.035], [0.104, 0.195, 0.024], [0.116, 0.102, -0.015], [0.098, 0.012, -0.045]], r0: 0.022, r1: 0.008 },
    { pts: [[-0.025, 0.272, -0.008], [0.054, 0.252, -0.018], [0.108, 0.184, -0.034], [0.108, 0.086, -0.056], [0.088, -0.006, -0.066]], r0: 0.024, r1: 0.009 },
    { pts: [[-0.03, 0.27, 0.005], [-0.076, 0.244, 0.018], [-0.114, 0.172, -0.005], [-0.112, 0.08, -0.035], [-0.092, -0.008, -0.052]], r0: 0.022, r1: 0.008 },
    { pts: [[-0.028, 0.269, -0.022], [-0.072, 0.242, -0.042], [-0.106, 0.165, -0.058], [-0.098, 0.07, -0.074], [-0.076, -0.012, -0.078]], r0: 0.024, r1: 0.009 },
    // Layered back locks cascading softly over occipital & upper neck
    { pts: [[0.0, 0.272, -0.035], [0.022, 0.236, -0.092], [0.032, 0.148, -0.118], [0.026, 0.055, -0.108], [0.018, -0.018, -0.088]], r0: 0.028, r1: 0.011 },
    { pts: [[0.0, 0.272, -0.035], [-0.024, 0.236, -0.092], [-0.034, 0.148, -0.118], [-0.028, 0.055, -0.108], [-0.02, -0.018, -0.088]], r0: 0.028, r1: 0.011 },
    { pts: [[0.028, 0.262, -0.045], [0.072, 0.214, -0.094], [0.086, 0.128, -0.105], [0.074, 0.038, -0.092], [0.058, -0.022, -0.074]], r0: 0.026, r1: 0.01 },
    { pts: [[-0.032, 0.262, -0.045], [-0.074, 0.214, -0.094], [-0.088, 0.128, -0.105], [-0.076, 0.038, -0.092], [-0.06, -0.022, -0.074]], r0: 0.026, r1: 0.01 },
    // Delicate temple face-framing wisps
    { pts: [[0.058, 0.232, 0.082], [0.094, 0.175, 0.068], [0.1, 0.11, 0.042], [0.09, 0.058, 0.018]], r0: 0.008, r1: 0.0025 },
    { pts: [[-0.058, 0.232, 0.08], [-0.094, 0.175, 0.065], [-0.1, 0.11, 0.038], [-0.09, 0.058, 0.014]], r0: 0.008, r1: 0.0025 },
  ];

  ariaLocks.forEach((lock) => {
    const mesh = new THREE.Mesh(createTaperedHairStrandGeometry(lock.pts, lock.r0, lock.r1, 16, 8), hairMat);
    mesh.castShadow = true;
    hairAriaGroup.add(mesh);
  });
  head.add(hairAriaGroup);

  // 2) Kavin: Natural Groomed Textured Short Hair (directional swept locks + natural tapered sides — ZERO helmet!)
  const hairKavinGroup = new THREE.Group();
  buildScalpUnderlayer(hairKavinGroup, 0.162, 0.44);

  const kavinLocks: Array<{ pts: Array<[number, number, number]>; r0: number; r1: number }> = [
    // Swept textured quiff/front locks
    { pts: [[-0.058, 0.24, 0.052], [-0.018, 0.274, 0.078], [0.042, 0.268, 0.072], [0.078, 0.234, 0.048]], r0: 0.016, r1: 0.007 },
    { pts: [[-0.068, 0.236, 0.028], [-0.012, 0.28, 0.048], [0.052, 0.272, 0.038], [0.094, 0.224, 0.018]], r0: 0.018, r1: 0.008 },
    { pts: [[-0.072, 0.234, 0.0], [0.0, 0.282, 0.012], [0.064, 0.268, 0.002], [0.102, 0.212, -0.014]], r0: 0.019, r1: 0.008 },
    { pts: [[-0.07, 0.234, -0.03], [0.0, 0.278, -0.028], [0.068, 0.258, -0.038], [0.1, 0.198, -0.05]], r0: 0.02, r1: 0.009 },
    // Groomed crown-to-nape tapered layers
    { pts: [[0.0, 0.272, -0.04], [0.0, 0.228, -0.104], [0.0, 0.156, -0.116], [0.0, 0.094, -0.098]], r0: 0.026, r1: 0.012 },
    { pts: [[0.042, 0.26, -0.042], [0.066, 0.212, -0.092], [0.064, 0.146, -0.098], [0.048, 0.092, -0.084]], r0: 0.024, r1: 0.01 },
    { pts: [[-0.042, 0.26, -0.042], [-0.066, 0.212, -0.092], [-0.064, 0.146, -0.098], [-0.048, 0.092, -0.084]], r0: 0.024, r1: 0.01 },
    // Clean tapered temple & sideburn contours
    { pts: [[0.072, 0.224, 0.042], [0.098, 0.186, 0.022], [0.102, 0.142, 0.006]], r0: 0.013, r1: 0.005 },
    { pts: [[-0.072, 0.224, 0.042], [-0.098, 0.186, 0.022], [-0.102, 0.142, 0.006]], r0: 0.013, r1: 0.005 },
  ];

  kavinLocks.forEach((lock) => {
    const mesh = new THREE.Mesh(createTaperedHairStrandGeometry(lock.pts, lock.r0, lock.r1, 14, 8), hairMat);
    mesh.castShadow = true;
    hairKavinGroup.add(mesh);
  });
  head.add(hairKavinGroup);

  // 3) Sculpted: Fine Editorial Swept Coif (layered swept strands — ZERO helmet cap!)
  const hairSculptedGroup = new THREE.Group();
  buildScalpUnderlayer(hairSculptedGroup, 0.164, 0.43);
  const sculptedLocks: Array<{ pts: Array<[number, number, number]>; r0: number; r1: number }> = [
    { pts: [[0.0, 0.258, 0.076], [0.045, 0.266, 0.05], [0.09, 0.22, -0.006], [0.088, 0.142, -0.06]], r0: 0.018, r1: 0.007 },
    { pts: [[0.0, 0.258, 0.076], [-0.045, 0.266, 0.05], [-0.09, 0.22, -0.006], [-0.088, 0.142, -0.06]], r0: 0.018, r1: 0.007 },
    { pts: [[0.0, 0.274, 0.028], [0.0, 0.264, -0.048], [0.0, 0.194, -0.108], [0.0, 0.108, -0.102]], r0: 0.026, r1: 0.01 },
    { pts: [[0.036, 0.266, 0.012], [0.058, 0.238, -0.064], [0.054, 0.16, -0.104], [0.038, 0.095, -0.088]], r0: 0.022, r1: 0.009 },
    { pts: [[-0.036, 0.266, 0.012], [-0.058, 0.238, -0.064], [-0.054, 0.16, -0.104], [-0.038, 0.095, -0.088]], r0: 0.022, r1: 0.009 },
  ];
  sculptedLocks.forEach((lock) => {
    const mesh = new THREE.Mesh(createTaperedHairStrandGeometry(lock.pts, lock.r0, lock.r1, 14, 8), hairMat);
    mesh.castShadow = true;
    hairSculptedGroup.add(mesh);
  });
  head.add(hairSculptedGroup);

  hairAriaGroup.visible = preset === 'aria';
  hairKavinGroup.visible = preset === 'kavin';
  hairSculptedGroup.visible = preset === 'sculpted';

  // --- 3. Clavicle-Rigged Bilateral Arms & True Anatomical 5-Finger Articulated Hands ---
  const buildArm = (side: 1 | -1): ArmRig => {
    const clavicle = new THREE.Group();
    clavicle.position.set(side * 0.055, 0.578, 0.006);
    torso.add(clavicle);

    const shoulderCap = new THREE.Mesh(new THREE.CapsuleGeometry(0.061, 0.11, 10, 18), garmentMat);
    shoulderCap.rotation.z = Math.PI / 2;
    shoulderCap.position.set(side * 0.095, -0.004, 0);
    shoulderCap.scale.set(1.0, 0.9, 0.88);
    shoulderCap.castShadow = true;
    clavicle.add(shoulderCap);

    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.176, -0.01, 0.004);
    clavicle.add(shoulder);

    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.063, 22, 18), garmentMat);
    deltoid.scale.set(0.94, 1.08, 0.95);
    deltoid.castShadow = true;
    shoulder.add(deltoid);

    const upperLen = 0.278;
    const upperArmGeo = createOrganicLimbGeometry(upperLen, 0.058, 0.055, 0.044, 24, true);
    const upperArm = new THREE.Mesh(upperArmGeo, garmentMat);
    upperArm.castShadow = true;
    upperArm.receiveShadow = true;
    shoulder.add(upperArm);

    // Rolled tailored sleeve cuff band
    const sleeveCuff = new THREE.Mesh(new THREE.TorusGeometry(0.0462, 0.0062, 10, 26), garmentAccentMat);
    sleeveCuff.rotation.x = Math.PI / 2;
    sleeveCuff.position.set(0, -upperLen + 0.022, 0);
    shoulder.add(sleeveCuff);

    const elbow = new THREE.Group();
    elbow.position.set(0, -upperLen, 0);
    shoulder.add(elbow);

    const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.042, 18, 16), jointAccentMat);
    elbowJoint.castShadow = true;
    elbow.add(elbowJoint);

    const forearmTwistGroup = new THREE.Group();
    elbow.add(forearmTwistGroup);

    const forearmLen = 0.256;
    const forearmGeo = createOrganicLimbGeometry(forearmLen, 0.0415, 0.0405, 0.0285, 24, false);
    const forearm = new THREE.Mesh(forearmGeo, skinMat);
    forearm.castShadow = true;
    forearm.receiveShadow = true;
    forearmTwistGroup.add(forearm);

    if (side === 1) {
      const watchBand = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.0046, 10, 24), garmentAccentMat);
      watchBand.rotation.x = Math.PI / 2;
      watchBand.position.set(0, -forearmLen + 0.028, 0);
      forearmTwistGroup.add(watchBand);

      const watchDial = new THREE.Mesh(new THREE.CylinderGeometry(0.0115, 0.0115, 0.0042, 18), garmentAccentMat);
      watchDial.rotation.z = Math.PI / 2;
      watchDial.position.set(0.0315, -forearmLen + 0.028, 0);
      forearmTwistGroup.add(watchDial);
    }

    const wrist = new THREE.Group();
    wrist.position.set(0, -forearmLen, 0);
    forearmTwistGroup.add(wrist);

    const wristJoint = new THREE.Mesh(new THREE.SphereGeometry(0.028, 16, 14), jointAccentMat);
    wristJoint.scale.set(0.84, 0.92, 1.06);
    wrist.add(wristJoint);

    // Sculpted Anatomical Palm + Distinct Dorsal Metacarpal Tendon Ridges + Palm Crease
    const palmShape = new THREE.Shape();
    palmShape.moveTo(-0.032, 0.004);
    palmShape.quadraticCurveTo(-0.044, -0.042, -0.041, -0.088);
    palmShape.quadraticCurveTo(0.0, -0.098, 0.043, -0.087);
    palmShape.quadraticCurveTo(0.045, -0.04, 0.033, 0.004);
    palmShape.closePath();

    const palmGeo = new THREE.ExtrudeGeometry(palmShape, {
      depth: 0.0185,
      bevelEnabled: true,
      bevelThickness: 0.0072,
      bevelSize: 0.0058,
      bevelSegments: 5,
    });
    palmGeo.center();
    palmGeo.rotateY(Math.PI / 2);
    palmGeo.computeVertexNormals();

    const palmMesh = new THREE.Mesh(palmGeo, skinMat);
    palmMesh.position.set(0, -0.047, 0);
    palmMesh.castShadow = true;
    palmMesh.receiveShadow = true;
    wrist.add(palmMesh);

    // 4 Dorsal Metacarpal Bones (subtle anatomical ridges on back of hand)
    const metaZOffsets = [0.028, 0.009, -0.01, -0.028];
    metaZOffsets.forEach((mz) => {
      const metaRidge = new THREE.Mesh(new THREE.CapsuleGeometry(0.0044, 0.056, 6, 10), skinMat);
      metaRidge.position.set(side * 0.0115, -0.052, mz);
      wrist.add(metaRidge);
    });

    // Subtle palmar skin crease + thenar & hypothenar muscle pads
    const palmCrease = new THREE.Mesh(new THREE.CapsuleGeometry(0.0014, 0.054, 4, 8), skinCreaseMat);
    palmCrease.rotation.x = Math.PI / 2 + 0.12;
    palmCrease.position.set(-side * 0.0145, -0.068, 0.002);
    wrist.add(palmCrease);

    const thenarPad = new THREE.Mesh(new THREE.SphereGeometry(0.0185, 14, 12), skinMat);
    thenarPad.scale.set(0.68, 1.38, 0.92);
    thenarPad.position.set(-side * 0.011, -0.034, 0.024);
    wrist.add(thenarPad);

    const hypoPad = new THREE.Mesh(new THREE.SphereGeometry(0.0155, 14, 12), skinMat);
    hypoPad.scale.set(0.62, 1.42, 0.78);
    hypoPad.position.set(-side * 0.009, -0.044, -0.025);
    wrist.add(hypoPad);

    const palmRef = new THREE.Object3D();
    palmRef.position.set(-side * 0.014, -0.084, 0.014);
    wrist.add(palmRef);

    // Anatomical 3-Phalanx Finger Builder with subtle joint skin creases & pearlescent nails
    const buildFinger = (
      zOffset: number,
      totalLen: number,
      baseRadius: number,
      baseSpreadAngle: number
    ): FingerRig => {
      const mcp = new THREE.Group();
      mcp.position.set(0, -0.092, zOffset);
      wrist.add(mcp);

      const p1Len = totalLen * 0.44;
      const p2Len = totalLen * 0.31;
      const p3Len = totalLen * 0.25;

      const knuckle = new THREE.Mesh(new THREE.SphereGeometry(baseRadius * 1.06, 12, 10), skinMat);
      mcp.add(knuckle);

      const p1Mesh = new THREE.Mesh(
        createOrganicPhalanxGeometry(p1Len, baseRadius, baseRadius * 0.88),
        skinMat
      );
      p1Mesh.castShadow = true;
      mcp.add(p1Mesh);

      const pip = new THREE.Group();
      pip.position.set(0, -p1Len, 0);
      mcp.add(pip);

      const pipJoint = new THREE.Mesh(new THREE.SphereGeometry(baseRadius * 0.91, 10, 10), skinMat);
      pip.add(pipJoint);

      // Subtle dorsal knuckle crease ring at PIP
      const pipCrease = new THREE.Mesh(new THREE.TorusGeometry(baseRadius * 0.84, 0.001, 6, 12), skinCreaseMat);
      pipCrease.rotation.x = Math.PI / 2;
      pip.add(pipCrease);

      const p2Mesh = new THREE.Mesh(
        createOrganicPhalanxGeometry(p2Len, baseRadius * 0.88, baseRadius * 0.78),
        skinMat
      );
      p2Mesh.castShadow = true;
      pip.add(p2Mesh);

      const dip = new THREE.Group();
      dip.position.set(0, -p2Len, 0);
      pip.add(dip);

      const dipCrease = new THREE.Mesh(new THREE.TorusGeometry(baseRadius * 0.74, 0.0009, 6, 12), skinCreaseMat);
      dipCrease.rotation.x = Math.PI / 2;
      dip.add(dipCrease);

      const p3Mesh = new THREE.Mesh(
        createOrganicPhalanxGeometry(p3Len, baseRadius * 0.78, baseRadius * 0.64),
        skinMat
      );
      dip.add(p3Mesh);

      const nailGeo = new THREE.SphereGeometry(baseRadius * 0.65, 10, 8);
      nailGeo.scale(0.32, 1.35, 0.9);
      const nail = new THREE.Mesh(nailGeo, nailMat);
      nail.position.set(side * (baseRadius * 0.6), -p3Len * 0.62, 0);
      dip.add(nail);

      return { mcp, pip, dip, baseSpreadAngle };
    };

    const indexFinger = buildFinger(0.031, 0.084, 0.0086, 0.25);
    const middleFinger = buildFinger(0.01, 0.092, 0.0088, 0.06);
    const ringFinger = buildFinger(-0.011, 0.085, 0.0083, -0.1);
    const pinkyFinger = buildFinger(-0.031, 0.068, 0.0072, -0.28);

    // Anatomical Opposable 3-Segment Thumb (Metacarpal CMC -> MCP -> IP)
    const cmc = new THREE.Group();
    cmc.position.set(-side * 0.012, -0.028, 0.037);
    wrist.add(cmc);

    const thumbMeta = new THREE.Mesh(createOrganicPhalanxGeometry(0.034, 0.0112, 0.0096), skinMat);
    thumbMeta.rotation.x = 0.56;
    cmc.add(thumbMeta);

    const thumbMcp = new THREE.Group();
    thumbMcp.position.set(0, -0.029, 0.018);
    cmc.add(thumbMcp);

    const thumbMcpJoint = new THREE.Mesh(new THREE.SphereGeometry(0.0098, 10, 10), skinMat);
    thumbMcp.add(thumbMcpJoint);

    const thumbProx = new THREE.Mesh(createOrganicPhalanxGeometry(0.028, 0.0096, 0.0086), skinMat);
    thumbProx.rotation.x = 0.25;
    thumbMcp.add(thumbProx);

    const thumbIp = new THREE.Group();
    thumbIp.position.set(0, -0.027, 0.007);
    thumbMcp.add(thumbIp);

    const thumbDist = new THREE.Mesh(createOrganicPhalanxGeometry(0.024, 0.0086, 0.0072), skinMat);
    thumbIp.add(thumbDist);

    const thumbNailGeo = new THREE.SphereGeometry(0.0054, 10, 8);
    thumbNailGeo.scale(0.34, 1.35, 0.92);
    const thumbNail = new THREE.Mesh(thumbNailGeo, nailMat);
    thumbNail.position.set(side * 0.005, -0.015, 0.001);
    thumbIp.add(thumbNail);

    return {
      side,
      clavicle,
      shoulder,
      elbow,
      forearmTwistGroup,
      wrist,
      palmRef,
      thumb: { cmc, mcp: thumbMcp, ip: thumbIp },
      fingers: [indexFinger, middleFinger, ringFinger, pinkyFinger],
    };
  };

  const rightArm = buildArm(-1);
  const leftArm = buildArm(1);

  return {
    root,
    torso,
    chest,
    head: {
      neck,
      head,
      leftEye: leftEyeBuilt.eyeBallGroup,
      rightEye: rightEyeBuilt.eyeBallGroup,
      leftUpperLid: leftEyeBuilt.upperLid,
      rightUpperLid: rightEyeBuilt.upperLid,
      leftLowerLid: leftEyeBuilt.lowerLid,
      rightLowerLid: rightEyeBuilt.lowerLid,
      leftBrow,
      rightBrow,
      upperLip,
      lowerLip,
      mouthCavity,
      hairAriaGroup,
      hairKavinGroup,
      hairSculptedGroup,
    },
    rightArm,
    leftArm,
    materials: {
      skin: skinMat,
      skinCrease: skinCreaseMat,
      nail: nailMat,
      garment: garmentMat,
      garmentInner: garmentInnerMat,
      garmentAccent: garmentAccentMat,
      hair: hairMat,
      lip: lipMat,
      jointAccent: jointAccentMat,
    },
  };
}

/**
 * Applies an ArmPose onto an ArmRig via smooth Quaternion SLERP with natural
 * multi-speed human hierarchy (clavicle/shoulder leads -> elbow lags -> wrist follows -> crisp fingers).
 */
function slerpArmRigToPose(
  rig: ArmRig,
  pose: ArmPose,
  breathShoulderLift: number,
  baseLambda: number,
  dt: number
): void {
  const s = rig.side;
  const shoulderL = baseLambda * 1.04;
  const elbowL = baseLambda * 0.86;
  const wristL = baseLambda * 0.8;
  const fingerL = baseLambda * 1.55;

  // Automatic clavicle elevation & counter-rotation
  const armLift =
    Math.max(0, pose.shoulderPitch - 0.35) * 0.12 + Math.max(0, pose.shoulderAbduct - 0.25) * 0.1;
  const armReachIn = THREE.MathUtils.clamp(pose.shoulderYaw * 0.14, -0.1, 0.16);
  slerpJointEuler(rig.clavicle, 0, -s * armReachIn, s * (armLift + breathShoulderLift), 'YXZ', shoulderL, dt);

  // Shoulder ball joint (YXZ avoids gimbal lock across chest/overhead arcs)
  slerpJointEuler(
    rig.shoulder,
    -pose.shoulderPitch,
    -s * (pose.shoulderYaw - armReachIn * 0.6),
    s * Math.max(-0.1, pose.shoulderAbduct - armLift * 0.65),
    'YXZ',
    shoulderL,
    dt
  );

  // Elbow flexion & anatomical forearm pronation/supination
  slerpJointEuler(rig.elbow, -pose.elbowFlex, 0, 0, 'XYZ', elbowL, dt);
  slerpJointEuler(rig.forearmTwistGroup, 0, s * pose.forearmTwist, 0, 'XYZ', elbowL * 1.08, dt);

  // Wrist articulation with soft follow-through
  slerpJointEuler(rig.wrist, pose.wristYaw, s * pose.wristRoll, -s * pose.wristPitch, 'XYZ', wristL, dt);

  // 4 fingers (Index, Middle, Ring, Pinky) — 3 phalanges each via Quaternion SLERP
  for (let i = 0; i < 4; i++) {
    const fRig = rig.fingers[i];
    const curl = pose.fingers[i + 1];
    slerpJointEuler(fRig.mcp, fRig.baseSpreadAngle * pose.spread, 0, -s * (curl * 1.48), 'XYZ', fingerL, dt);
    slerpJointEuler(fRig.pip, 0, 0, -s * (curl * 1.56), 'XYZ', fingerL, dt);
    slerpJointEuler(fRig.dip, 0, 0, -s * (curl * 1.08), 'XYZ', fingerL, dt);
  }

  // Opposable Thumb (CMC -> MCP -> IP)
  const thumbCurl = pose.fingers[0];
  slerpJointEuler(
    rig.thumb.cmc,
    0,
    -s * (0.24 + pose.thumbOppose * 0.94),
    -s * (0.1 + pose.thumbOppose * 0.56),
    'YXZ',
    fingerL,
    dt
  );
  slerpJointEuler(rig.thumb.mcp, 0, 0, -s * (thumbCurl * 0.96), 'XYZ', fingerL, dt);
  slerpJointEuler(rig.thumb.ip, 0, 0, -s * (thumbCurl * 1.06), 'XYZ', fingerL, dt);
}

/**
 * Applies facial expressions, syllable lip movement, blinking, breathing, subtle torso sway,
 * and smooth eye-contact gaze tracking via Quaternion SLERP.
 */
function slerpHeadAndFaceToPose(
  rig: AvatarRig,
  pose: HeadFacePose,
  currentHead: HeadFacePose,
  blinkWeight: number,
  breathY: number,
  torsoSwayZ: number,
  syllableMouth: number,
  eyeLookYaw: number,
  eyeLookPitch: number,
  dt: number
): void {
  // Smooth head facial scalar channels
  currentHead.headPitch = THREE.MathUtils.damp(currentHead.headPitch, pose.headPitch, 7.6, dt);
  currentHead.headYaw = THREE.MathUtils.damp(currentHead.headYaw, pose.headYaw, 7.6, dt);
  currentHead.headRoll = THREE.MathUtils.damp(currentHead.headRoll, pose.headRoll, 7.6, dt);
  currentHead.eyebrows = THREE.MathUtils.damp(currentHead.eyebrows, pose.eyebrows, 9.8, dt);
  currentHead.smile = THREE.MathUtils.damp(currentHead.smile, pose.smile, 7.8, dt);
  currentHead.mouthOpen = THREE.MathUtils.damp(currentHead.mouthOpen, pose.mouthOpen, 12.0, dt);
  currentHead.torsoPitch = THREE.MathUtils.damp(currentHead.torsoPitch, pose.torsoPitch, 5.5, dt);
  currentHead.torsoYaw = THREE.MathUtils.damp(currentHead.torsoYaw, pose.torsoYaw, 5.5, dt);

  slerpJointEuler(rig.torso, currentHead.torsoPitch, currentHead.torsoYaw, torsoSwayZ, 'YXZ', 6.5, dt);
  rig.chest.position.y = 0.45 + breathY;
  rig.chest.scale.z = 1 + breathY * 2.4;

  slerpJointEuler(rig.head.neck, currentHead.headPitch * 0.38, currentHead.headYaw * 0.44, 0, 'YXZ', 8.2, dt);
  slerpJointEuler(
    rig.head.head,
    currentHead.headPitch * 0.62,
    currentHead.headYaw * 0.56,
    currentHead.headRoll,
    'YXZ',
    8.5,
    dt
  );

  // Eye-contact gaze tracking
  rig.head.leftEye.rotation.y = eyeLookYaw;
  rig.head.rightEye.rotation.y = eyeLookYaw;
  rig.head.leftEye.rotation.x = eyeLookPitch;
  rig.head.rightEye.rotation.x = eyeLookPitch;

  // Expressive Eyebrows
  const browY = 0.181 + currentHead.eyebrows * 0.0088;
  const browTilt = currentHead.eyebrows * 0.2;
  rig.head.leftBrow.position.y = browY;
  rig.head.rightBrow.position.y = browY;
  rig.head.leftBrow.rotation.z = browTilt;
  rig.head.rightBrow.rotation.z = -browTilt;

  // Eyelid Blink
  const upperAngle = THREE.MathUtils.lerp(-0.68, 0.24, blinkWeight);
  rig.head.leftUpperLid.rotation.x = upperAngle;
  rig.head.rightUpperLid.rotation.x = upperAngle;
  rig.head.leftLowerLid.position.y = blinkWeight * 0.0022;
  rig.head.rightLowerLid.position.y = blinkWeight * 0.0022;

  // Lip articulation synced to sign rhythm + warm smile
  const openAmt = THREE.MathUtils.clamp(currentHead.mouthOpen + syllableMouth, 0, 0.62);
  const smileWidth = 1 + currentHead.smile * 0.14;
  const cornerLift = currentHead.smile * 0.0044;

  rig.head.upperLip.position.y = 0.079 + openAmt * 0.0038 + cornerLift * 0.35;
  rig.head.upperLip.scale.set(smileWidth, 1 + Math.max(0, currentHead.smile) * 0.15, 1);

  rig.head.lowerLip.position.y = 0.0738 - openAmt * 0.0108 + cornerLift * 0.25;
  rig.head.lowerLip.scale.set(smileWidth * 0.98, 1 + openAmt * 0.24, 1);

  rig.head.mouthCavity.visible = openAmt > 0.055;
  rig.head.mouthCavity.scale.set(1.04 * smileWidth, 0.14 + openAmt * 0.72, 0.52);
  rig.head.mouthCavity.position.y = 0.076 - openAmt * 0.003;
}

/**
 * 4-Phase Human Kinematics Curve Engine (`anticipation -> stroke -> hold -> recovery`):
 *   0.00 -> 0.16 : Anticipation (subtle natural preparatory counter-lift & wrist pre-coil)
 *   0.16 -> 0.42 : Stroke (smooth quintic drive into primary sign geometry)
 *   0.42 -> 0.80 : Hold (crystal-clear legible sign apex + expressive kinetic motion)
 *   0.80 -> 1.00 : Recovery (fluid co-articulation into next sign)
 */
function computeFourPhaseHumanPose(
  prevPose: AvatarPose,
  kf: SignKeyframe,
  nextPose: AvatarPose,
  localProgress: number,
  out: AvatarPose
): number {
  const t = THREE.MathUtils.clamp(localProgress, 0, 1);
  const antiEnd = kf.isFingerspell ? 0.12 : 0.16;
  const strokeEnd = kf.isFingerspell ? 0.36 : 0.42;
  const holdEnd = kf.isFingerspell ? 0.84 : 0.8;

  if (t < antiEnd) {
    // Phase 1: Anticipation
    const u = THREE.MathUtils.smootherstep(t, 0, antiEnd);
    lerpArmPose(prevPose.rightArm, kf.pose.rightArm, u * 0.22, out.rightArm);
    lerpArmPose(prevPose.leftArm, kf.pose.leftArm, u * 0.22, out.leftArm);
    lerpHeadPose(prevPose.head, kf.pose.head, u * 0.25, out.head);

    const prepArc = Math.sin(u * Math.PI) * (kf.isFingerspell ? 0.025 : 0.065);
    out.rightArm.shoulderPitch -= prepArc * 0.35;
    out.rightArm.wristPitch -= prepArc * 1.15;
  } else if (t < strokeEnd) {
    // Phase 2: Stroke
    const u = THREE.MathUtils.smootherstep(t, antiEnd, strokeEnd);
    const blend = 0.22 + u * 0.78;
    lerpArmPose(prevPose.rightArm, kf.pose.rightArm, blend, out.rightArm);
    lerpArmPose(prevPose.leftArm, kf.pose.leftArm, blend, out.leftArm);
    lerpHeadPose(prevPose.head, kf.pose.head, 0.25 + u * 0.75, out.head);

    const liftArc = Math.sin(u * Math.PI) * (kf.isFingerspell ? 0.022 : 0.055);
    out.rightArm.shoulderPitch += liftArc;
  } else if (t <= holdEnd) {
    // Phase 3: Hold
    out.rightArm = cloneArmPose(kf.pose.rightArm);
    out.leftArm = cloneArmPose(kf.pose.leftArm);
    out.head = { ...kf.pose.head };
  } else {
    // Phase 4: Recovery & Co-articulation
    const u = THREE.MathUtils.smootherstep(t, holdEnd, 1);
    const coArticulate = u * 0.36;
    lerpArmPose(kf.pose.rightArm, nextPose.rightArm, coArticulate, out.rightArm);
    lerpArmPose(kf.pose.leftArm, nextPose.leftArm, coArticulate, out.leftArm);
    lerpHeadPose(kf.pose.head, nextPose.head, coArticulate, out.head);
  }

  // Secondary expressive kinetic stroke across stroke + hold phases
  const kineticT = THREE.MathUtils.clamp((t - antiEnd * 0.6) / Math.max(0.1, 1 - antiEnd), 0, 1);
  const env = THREE.MathUtils.smootherstep(Math.sin(kineticT * Math.PI), 0, 1);
  const amp = kf.motionAmplitude || 0.2;
  const phase = kineticT * Math.PI * 2;

  switch (kf.motionType) {
    case 'wave': {
      const wave = Math.sin(phase * 1.85) * amp * env;
      const trail = Math.sin(phase * 1.85 - 0.55) * amp * env;
      out.rightArm.shoulderAbduct += wave * 0.22;
      out.rightArm.wristYaw += trail * 1.18;
      out.head.torsoYaw += wave * 0.08;
      break;
    }
    case 'circle': {
      const cx = Math.cos(phase * 1.45) * amp * 0.52 * env;
      const cy = Math.sin(phase * 1.45) * amp * 0.52 * env;
      out.rightArm.shoulderPitch += cy;
      out.rightArm.shoulderAbduct += cx;
      out.rightArm.elbowFlex += cy * 0.42;
      out.rightArm.wristPitch -= cy * 0.35;
      out.head.torsoYaw += cx * 0.12;
      break;
    }
    case 'tap': {
      const tap = Math.pow(Math.abs(Math.sin(phase * 1.5)), 1.35) * amp * env;
      out.rightArm.shoulderPitch -= tap * 0.42;
      out.rightArm.elbowFlex += tap * 0.38;
      out.rightArm.wristPitch += tap * 0.32;
      break;
    }
    case 'arc': {
      const arc = Math.sin(kineticT * Math.PI) * amp;
      const trail = Math.sin(Math.max(0, kineticT - 0.08) * Math.PI) * amp;
      out.rightArm.shoulderPitch += arc * 0.42;
      out.rightArm.elbowFlex -= arc * 0.58;
      out.rightArm.shoulderYaw -= arc * 0.32;
      out.rightArm.wristPitch -= trail * 0.35;
      out.head.torsoPitch += arc * 0.06;
      break;
    }
    case 'nod': {
      const nod = Math.sin(phase * 1.5) * amp * env;
      out.rightArm.wristPitch += nod * 0.95;
      out.head.headPitch += nod * 0.44;
      break;
    }
    case 'shake': {
      const sh = Math.sin(phase * 1.9) * amp * env;
      out.rightArm.forearmTwist += sh * 0.92;
      out.head.headYaw += sh * 0.52;
      break;
    }
    case 'pulse': {
      const p = Math.sin(phase) * amp * 0.5 * env;
      out.rightArm.shoulderPitch += p;
      out.leftArm.shoulderPitch += p * 0.85;
      out.head.torsoPitch += p * 0.08;
      break;
    }
    case 'sweep': {
      const sw = (THREE.MathUtils.smootherstep(kineticT, 0, 1) - 0.5) * amp * 1.55;
      out.rightArm.shoulderAbduct += sw;
      out.leftArm.shoulderAbduct += sw * 0.78;
      out.head.torsoYaw -= sw * 0.14;
      break;
    }
    case 'static':
    default:
      break;
  }

  out.head.torsoYaw += (out.rightArm.shoulderYaw - 0.25) * 0.12;

  const syllableCount = kf.isFingerspell ? 1 : Math.min(2, Math.max(1, Math.round(kf.displayLabel.length / 6)));
  const syllablePulse = Math.max(0, Math.sin(kineticT * Math.PI * syllableCount)) * env;
  return kf.isFingerspell ? syllablePulse * 0.08 : syllablePulse * 0.22;
}

/**
 * Determines the cinematographic framing shot for the current sign keyframe:
 *  - 'hands': Intricate finger-spelling (`SPELL:*`) or fine two-hand gestures
 *  - 'portrait': Conversational, emotional, or facial-grammar signs (greetings, questions, thank you, love)
 *  - 'wide': Sweeping wide arm arcs or rest
 */
function classifyCinematicShot(kf: SignKeyframe | undefined): 'hands' | 'portrait' | 'wide' {
  if (!kf) return 'wide';
  if (kf.isFingerspell || kf.gloss.startsWith('SPELL:')) return 'hands';

  const g = kf.gloss.toUpperCase();
  const isFacialGrammar =
    Math.abs(kf.pose.head.eyebrows) >= 0.35 ||
    kf.pose.head.smile >= 0.35 ||
    kf.motionType === 'nod' ||
    kf.motionType === 'shake' ||
    /HELLO|THANK|LOVE|PLEASE|SORRY|WHERE|WHAT|WHO|WHY|HOW|HELP|YES|NO|GOOD|WELCOME|FRIEND/.test(g);

  if (isFacialGrammar) return 'portrait';

  // Intricate two-hand or fine finger articulation signs -> zoom smoothly to hands
  const leftElevated = kf.pose.leftArm.shoulderPitch > 0.32 || kf.pose.leftArm.elbowFlex > 0.9;
  const fingerVariance =
    Math.max(...kf.pose.rightArm.fingers) - Math.min(...kf.pose.rightArm.fingers);
  if (leftElevated && kf.motionType !== 'sweep') return 'hands';
  if (fingerVariance > 0.65 && (kf.motionType === 'static' || kf.motionType === 'tap')) return 'hands';

  if (kf.motionType === 'sweep' || kf.motionType === 'arc') return 'wide';
  return 'portrait';
}

export const SignLanguageAvatar3D: React.FC<SignLanguageAvatar3DProps> = ({
  keyframes,
  isPlaying,
  playbackSpeed,
  loop,
  activeIndex,
  seekNonce,
  avatarPreset,
  cameraPreset,
  cameraResetNonce,
  showHandTrail,
  autoZoomEnabled = true,
  onActiveIndexChange,
  onPlaybackComplete,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const stateRef = useRef({
    keyframes,
    isPlaying,
    playbackSpeed,
    loop,
    activeIndex,
    showHandTrail,
    cameraPreset,
    autoZoomEnabled,
    onActiveIndexChange,
    onPlaybackComplete,
  });
  stateRef.current = {
    keyframes,
    isPlaying,
    playbackSpeed,
    loop,
    activeIndex,
    showHandTrail,
    cameraPreset,
    autoZoomEnabled,
    onActiveIndexChange,
    onPlaybackComplete,
  };

  const playbackRef = useRef({
    currentIndex: activeIndex,
    elapsedInTokenMs: 0,
    lastReportedIndex: activeIndex,
  });

  const avatarRigRef = useRef<AvatarRig | null>(null);

  const cameraDirectorRef = useRef<{
    manualPresetActive: boolean;
    userOverrideUntilSec: number;
    targetPos: THREE.Vector3;
    targetLookAt: THREE.Vector3;
    targetFov: number;
  }>({
    manualPresetActive: false,
    userOverrideUntilSec: 0,
    targetPos: new THREE.Vector3(...CAMERA_PRESETS.front.pos),
    targetLookAt: new THREE.Vector3(...CAMERA_PRESETS.front.lookAt),
    targetFov: CAMERA_PRESETS.front.fov,
  });

  useEffect(() => {
    playbackRef.current.currentIndex = Math.max(0, Math.min(activeIndex, Math.max(0, keyframes.length - 1)));
    playbackRef.current.elapsedInTokenMs = 0;
    playbackRef.current.lastReportedIndex = playbackRef.current.currentIndex;
  }, [seekNonce, keyframes]);

  // Live avatar preset switching without rebuilding WebGL scene
  useEffect(() => {
    const rig = avatarRigRef.current;
    if (!rig) return;
    const p = AVATAR_PALETTES[avatarPreset];
    rig.materials.skin.color.setHex(p.skin);
    rig.materials.skin.sheenColor.setHex(p.skinSheen);
    rig.materials.skin.roughness = p.skinRoughness;
    rig.materials.skinCrease.color.setHex(p.skinCrease);
    rig.materials.nail.color.setHex(p.nail);
    rig.materials.garment.color.setHex(p.garment);
    rig.materials.garment.sheenColor.setHex(p.garmentSheen);
    rig.materials.garmentInner.color.setHex(p.garmentInner);
    rig.materials.garmentAccent.color.setHex(p.garmentAccent);
    rig.materials.hair.color.setHex(p.hair);
    rig.materials.hair.sheenColor.setHex(p.hairSheen);
    rig.materials.lip.color.setHex(p.lip);
    rig.materials.jointAccent.color.setHex(p.jointAccent);
    rig.materials.jointAccent.metalness = p.jointMetalness;

    rig.head.hairAriaGroup.visible = avatarPreset === 'aria';
    rig.head.hairKavinGroup.visible = avatarPreset === 'kavin';
    rig.head.hairSculptedGroup.visible = avatarPreset === 'sculpted';
  }, [avatarPreset]);

  // Trigger camera preset / re-engage cinematic auto-zoom
  useEffect(() => {
    cameraDirectorRef.current.userOverrideUntilSec = 0;
    if (cameraPreset === 'auto') {
      cameraDirectorRef.current.manualPresetActive = false;
    } else {
      const presetTarget = CAMERA_PRESETS[cameraPreset] || CAMERA_PRESETS.front;
      cameraDirectorRef.current.targetPos.set(...presetTarget.pos);
      cameraDirectorRef.current.targetLookAt.set(...presetTarget.lookAt);
      cameraDirectorRef.current.targetFov = presetTarget.fov;
      cameraDirectorRef.current.manualPresetActive = true;
    }
  }, [cameraPreset, cameraResetNonce, autoZoomEnabled]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let isDisposed = false;
    let frameId = 0;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglError('3D WebGL viewport is currently unavailable on this browser.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.07;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const initWidth = Math.max(container.clientWidth, 320);
    const initHeight = Math.max(container.clientHeight, 320);
    renderer.setSize(initWidth, initHeight, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('3D studio context paused. Restoring...');
    };
    const handleContextRestored = () => setWebglError(null);
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored, false);

    // Warm Editorial Luxury Studio Backdrop + Seamless Horizon Fog
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf3ede1);
    scene.fog = new THREE.FogExp2(0xf3ede1, 0.08);

    // Studio IBL Environment Map (RoomEnvironment)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmremGenerator.dispose();

    // Camera & OrbitControls
    const camera = new THREE.PerspectiveCamera(33, initWidth / initHeight, 0.1, 40);
    camera.position.set(...CAMERA_PRESETS.front.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.front.lookAt);
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.068;
    controls.minDistance = 0.92;
    controls.maxDistance = 3.2;
    controls.minPolarAngle = Math.PI * 0.28;
    controls.maxPolarAngle = Math.PI * 0.62;
    controls.minAzimuthAngle = -Math.PI * 0.55;
    controls.maxAzimuthAngle = Math.PI * 0.55;

    let elapsedTotalSec = 0;
    const onControlsStart = () => {
      cameraDirectorRef.current.manualPresetActive = false;
      // Yield auto-zoom smoothly for 8 seconds whenever the user manually orbits/zooms
      cameraDirectorRef.current.userOverrideUntilSec = elapsedTotalSec + 8.0;
    };
    controls.addEventListener('start', onControlsStart);
    controls.update();

    // Cinema Three-Point Editorial Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xf6f9fd, 0xd4c2a6, 0.88);
    scene.add(hemiLight);

    // 1. Warm Alabaster #FAF7EE Key Light
    const keyLight = new THREE.DirectionalLight(0xfaf7ee, 1.56);
    keyLight.position.set(2.35, 3.45, 2.75);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 10;
    keyLight.shadow.camera.left = -1.6;
    keyLight.shadow.camera.right = 1.6;
    keyLight.shadow.camera.top = 2.4;
    keyLight.shadow.camera.bottom = -0.5;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.018;
    scene.add(keyLight);

    // 2. Warm Signature Coral #F95C4B Rim Backlight (crisp silhouette separation)
    const coralRimLight = new THREE.DirectionalLight(0xf95c4b, 0.56);
    coralRimLight.position.set(-2.3, 2.25, -1.85);
    scene.add(coralRimLight);

    // 3. Soft Cool-Champagne Front-Left Fill Light (gentle cheek & hand shading)
    const fillLight = new THREE.DirectionalLight(0xfff1e4, 0.48);
    fillLight.position.set(-2.0, 1.55, 2.1);
    scene.add(fillLight);

    // Procedural Textures
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const skinTex = createLifelikeSkinTexture(maxAniso);
    const skinRoughTex = createSkinRoughnessTexture(maxAniso);
    const fabricTex = createTailoredFabricTexture(maxAniso);
    const hairTex = createHairStrandTexture(maxAniso);
    const irisTex = createRealisticEyeTexture(maxAniso);
    const plinthTex = createTravertinePlinthTexture(maxAniso);
    const contactShadowTex = createRadialContactShadowTexture();

    // Grounded Studio Floor & Contact Shadow
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(14, 48),
      new THREE.MeshStandardMaterial({
        color: 0xeee7da,
        roughness: 0.92,
        metalness: 0.02,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    floor.receiveShadow = true;
    scene.add(floor);

    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.55, 1.55),
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.45,
      })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.004;
    scene.add(contactShadow);

    // Architectural Travertine Studio Plinth
    const plinthGroup = new THREE.Group();
    const plinthMat = new THREE.MeshStandardMaterial({
      map: plinthTex,
      color: 0xf4eee2,
      roughness: 0.72,
      metalness: 0.04,
    });
    const brassRingMat = new THREE.MeshPhysicalMaterial({
      color: 0xc9ae82,
      roughness: 0.24,
      metalness: 0.85,
      clearcoat: 0.4,
    });

    const plinthColumn = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.74, 40), plinthMat);
    plinthColumn.position.y = 0.37;
    plinthColumn.castShadow = true;
    plinthColumn.receiveShadow = true;
    plinthGroup.add(plinthColumn);

    const plinthCap = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.25, 0.04, 40), plinthMat);
    plinthCap.position.y = 0.76;
    plinthCap.receiveShadow = true;
    plinthGroup.add(plinthCap);

    const plinthTrim = new THREE.Mesh(new THREE.TorusGeometry(0.268, 0.0055, 10, 48), brassRingMat);
    plinthTrim.rotation.x = Math.PI / 2;
    plinthTrim.position.y = 0.778;
    plinthGroup.add(plinthTrim);

    const baseRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.0065, 10, 48), brassRingMat);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.025;
    plinthGroup.add(baseRing);

    const studioArc = new THREE.Mesh(
      new THREE.RingGeometry(0.58, 0.594, 64),
      new THREE.MeshBasicMaterial({
        color: 0xf95c4b,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    studioArc.rotation.x = -Math.PI / 2;
    studioArc.position.y = 0.022;
    plinthGroup.add(studioArc);

    scene.add(plinthGroup);

    // Build Cinema-Grade Realistic Humanoid Signer
    const avatarRig = buildCinemaRealisticHumanoid(
      avatarPreset,
      skinTex,
      skinRoughTex,
      fabricTex,
      hairTex,
      irisTex
    );
    avatarRigRef.current = avatarRig;
    scene.add(avatarRig.root);

    // Gossamer Coral Motion-Arc Trail (Zero GC)
    const TRAIL_POINTS = 32;
    const trailPositions = new Float32Array(TRAIL_POINTS * 3);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
    const trailMat = new THREE.LineBasicMaterial({
      color: 0xf95c4b,
      transparent: true,
      opacity: 0.54,
    });
    const trailLine = new THREE.Line(trailGeo, trailMat);
    trailLine.frustumCulled = false;
    scene.add(trailLine);
    let trailInitialized = false;

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Pre-allocated Pose Buffers (Zero GC)
    const currentHead: HeadFacePose = { ...IDLE_POSE.head };
    const targetPose: AvatarPose = clonePose(IDLE_POSE);
    let lastTimeMs = performance.now();
    let nextBlinkSec = 3.0;
    let blinkProgress = 0;
    let currentEyeYaw = 0;
    let currentEyePitch = 0;

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || isDisposed) return;
      const w = Math.max(1, Math.floor(entry.contentRect.width));
      const h = Math.max(1, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    resizeObserver.observe(container);

    function afterDraw(cb: () => void) {
      if (isDisposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (isDisposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    }

    function tick() {
      if (isDisposed) return;
      const nowMs = performance.now();
      const dt = Math.min(0.08, Math.max(0.001, (nowMs - lastTimeMs) / 1000));
      lastTimeMs = nowMs;
      elapsedTotalSec += dt;

      const s = stateRef.current;
      const kfs = s.keyframes;
      let syllableMouth = 0;
      let activeKf: SignKeyframe | undefined;

      // 1. Advance 4-Phase Human Kinematics (`anticipation -> stroke -> hold -> recovery`)
      if (kfs.length > 0) {
        let idx = Math.max(0, Math.min(playbackRef.current.currentIndex, kfs.length - 1));
        activeKf = kfs[idx];
        const tokenDuration = Math.max(340, activeKf.durationMs / Math.max(0.4, s.playbackSpeed));

        if (s.isPlaying) {
          playbackRef.current.elapsedInTokenMs += dt * 1000;
          if (playbackRef.current.elapsedInTokenMs >= tokenDuration) {
            if (idx + 1 < kfs.length) {
              idx += 1;
              playbackRef.current.currentIndex = idx;
              playbackRef.current.elapsedInTokenMs = 0;
              if (playbackRef.current.lastReportedIndex !== idx) {
                playbackRef.current.lastReportedIndex = idx;
                s.onActiveIndexChange?.(idx);
              }
            } else if (s.loop) {
              idx = 0;
              playbackRef.current.currentIndex = 0;
              playbackRef.current.elapsedInTokenMs = 0;
              if (playbackRef.current.lastReportedIndex !== 0) {
                playbackRef.current.lastReportedIndex = 0;
                s.onActiveIndexChange?.(0);
              }
            } else {
              playbackRef.current.elapsedInTokenMs = tokenDuration;
              s.onPlaybackComplete?.();
            }
          }
        }

        activeKf = kfs[idx];
        const prevPose = idx > 0 ? kfs[idx - 1].pose : IDLE_POSE;
        const nextPose = idx + 1 < kfs.length ? kfs[idx + 1].pose : s.loop ? kfs[0].pose : IDLE_POSE;
        const durNow = Math.max(340, activeKf.durationMs / Math.max(0.4, s.playbackSpeed));
        const localProgress = Math.min(1, playbackRef.current.elapsedInTokenMs / durNow);

        syllableMouth = computeFourPhaseHumanPose(
          prevPose,
          activeKf,
          nextPose,
          s.isPlaying ? localProgress : 0.55,
          targetPose
        );
      } else {
        targetPose.rightArm = cloneArmPose(IDLE_POSE.rightArm);
        targetPose.leftArm = cloneArmPose(IDLE_POSE.leftArm);
        targetPose.head = { ...IDLE_POSE.head };
      }

      // 2. Natural Idle Life (micro head sway, gentle torso breathing shift)
      const microHeadYaw = Math.sin(elapsedTotalSec * 0.54) * 0.03 + Math.sin(elapsedTotalSec * 1.1) * 0.011;
      const microHeadRoll = Math.sin(elapsedTotalSec * 0.42 + 0.8) * 0.02;
      const torsoSwayZ = Math.sin(elapsedTotalSec * 0.62) * 0.014;
      targetPose.head.headYaw += microHeadYaw;
      targetPose.head.headRoll += microHeadRoll;

      // 3. Natural Blinking (every 3.0–4.3s) & Dual-Harmonic Breathing
      if (elapsedTotalSec >= nextBlinkSec) {
        blinkProgress += dt * 8.4;
        if (blinkProgress >= Math.PI) {
          blinkProgress = 0;
          const jitter = (Math.sin(elapsedTotalSec * 17.3) + 1) * 0.65;
          nextBlinkSec = elapsedTotalSec + 3.0 + jitter;
        }
      }
      const blinkWeight = blinkProgress > 0 ? Math.sin(blinkProgress) : 0;
      const breathPhase = Math.sin(elapsedTotalSec * 1.62) + 0.24 * Math.sin(elapsedTotalSec * 3.24);
      const breathY = breathPhase * 0.0046;
      const breathShoulderLift = breathPhase * 0.013;

      // 4. Quaternion SLERP Arm, Hand, Torso & Face Articulation
      const baseLambda = activeKf?.isFingerspell ? 14.2 : 10.6;
      slerpArmRigToPose(avatarRig.rightArm, targetPose.rightArm, breathShoulderLift, baseLambda, dt);
      slerpArmRigToPose(avatarRig.leftArm, targetPose.leftArm, breathShoulderLift, baseLambda, dt);

      // Gentle live eye-contact gaze tracking
      avatarRig.head.head.getWorldPosition(_headWorldPos);
      _toCamera.subVectors(camera.position, _headWorldPos).normalize();
      const targetEyeYaw = THREE.MathUtils.clamp(
        Math.atan2(_toCamera.x, _toCamera.z) * 0.32 - currentHead.headYaw * 0.45,
        -0.22,
        0.22
      );
      const targetEyePitch = THREE.MathUtils.clamp(
        -_toCamera.y * 0.25 - currentHead.headPitch * 0.35,
        -0.16,
        0.16
      );
      currentEyeYaw = THREE.MathUtils.damp(currentEyeYaw, targetEyeYaw, 6.0, dt);
      currentEyePitch = THREE.MathUtils.damp(currentEyePitch, targetEyePitch, 6.0, dt);

      slerpHeadAndFaceToPose(
        avatarRig,
        targetPose.head,
        currentHead,
        blinkWeight,
        breathY,
        torsoSwayZ,
        syllableMouth,
        currentEyeYaw,
        currentEyePitch,
        dt
      );

      // Update world matrices once for both Hand Trail & Cinematic Auto-Zoom Camera tracking
      avatarRig.root.updateMatrixWorld(true);
      avatarRig.rightArm.palmRef.getWorldPosition(_rightPalmPos);
      avatarRig.leftArm.palmRef.getWorldPosition(_leftPalmPos);

      // 5. Update Gossamer Coral Hand-Motion Trail (Zero GC)
      trailLine.visible = s.showHandTrail && kfs.length > 0;
      if (trailLine.visible) {
        if (!trailInitialized) {
          for (let i = 0; i < TRAIL_POINTS; i++) {
            trailPositions[i * 3] = _rightPalmPos.x;
            trailPositions[i * 3 + 1] = _rightPalmPos.y;
            trailPositions[i * 3 + 2] = _rightPalmPos.z;
          }
          trailInitialized = true;
        } else {
          for (let i = TRAIL_POINTS - 1; i > 0; i--) {
            trailPositions[i * 3] = trailPositions[(i - 1) * 3];
            trailPositions[i * 3 + 1] = trailPositions[(i - 1) * 3 + 1];
            trailPositions[i * 3 + 2] = trailPositions[(i - 1) * 3 + 2];
          }
          trailPositions[0] = _rightPalmPos.x;
          trailPositions[1] = _rightPalmPos.y;
          trailPositions[2] = _rightPalmPos.z;
        }
        trailGeo.attributes.position.needsUpdate = true;
      } else {
        trailInitialized = false;
      }

      // 6. CINEMATIC AUTO-ZOOM MOTION CAMERA DIRECTOR
      const director = cameraDirectorRef.current;
      const allowAutoDirector =
        s.autoZoomEnabled &&
        s.cameraPreset === 'auto' &&
        elapsedTotalSec >= director.userOverrideUntilSec;

      if (allowAutoDirector) {
        const shot = classifyCinematicShot(activeKf);
        // Subtle Steadicam organic parallax drift (motion-video feel)
        const parallaxX = Math.sin(elapsedTotalSec * 0.42) * 0.085;
        const parallaxY = Math.cos(elapsedTotalSec * 0.34) * 0.024;

        if (shot === 'hands' && activeKf) {
          // Track active hand(s) smoothly and dolly in close so every finger is crystal clear
          const useBothHands =
            !activeKf.isFingerspell &&
            (activeKf.pose.leftArm.shoulderPitch > 0.3 || activeKf.pose.leftArm.elbowFlex > 0.85);
          if (useBothHands) {
            _focusMid.addVectors(_rightPalmPos, _leftPalmPos).multiplyScalar(0.5);
          } else {
            _focusMid.copy(_rightPalmPos);
          }

          // Clamp focus target comfortably inside the signing space so camera stays graceful
          const tx = THREE.MathUtils.clamp(_focusMid.x * 0.65, -0.24, 0.24);
          const ty = THREE.MathUtils.clamp(_focusMid.y, 1.06, 1.44);
          const tz = THREE.MathUtils.clamp(_focusMid.z, 0.14, 0.34);

          _camGoalTarget.set(tx, ty, tz);
          _camGoalPos.set(tx * 0.7 + 0.09 + parallaxX * 0.6, ty + 0.06 + parallaxY * 0.6, 1.24);
          director.targetFov = 30.5;
        } else if (shot === 'portrait') {
          // Conversational / emotional / facial-grammar shot: frame upper chest, face & hands together
          _camGoalTarget.set(0.0, 1.32, 0.09);
          _camGoalPos.set(parallaxX * 1.15, 1.41 + parallaxY, 1.76);
          director.targetFov = 32.5;
        } else {
          // Wide balanced editorial studio frame for sweeping gestures or idle rest
          _camGoalTarget.set(0.0, 1.26, 0.08);
          _camGoalPos.set(parallaxX * 1.3, 1.38 + parallaxY, 2.08);
          director.targetFov = 33.5;
        }

        const camLambda = shot === 'hands' ? 3.2 : 2.5;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _camGoalPos.x, camLambda, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _camGoalPos.y, camLambda, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _camGoalPos.z, camLambda, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _camGoalTarget.x, camLambda + 0.4, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _camGoalTarget.y, camLambda + 0.4, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _camGoalTarget.z, camLambda + 0.4, dt);

        if (Math.abs(camera.fov - director.targetFov) > 0.04) {
          camera.fov = THREE.MathUtils.damp(camera.fov, director.targetFov, 2.6, dt);
          camera.updateProjectionMatrix();
        }
      } else if (director.manualPresetActive) {
        _camGoalPos.copy(director.targetPos);
        _camGoalTarget.copy(director.targetLookAt);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _camGoalPos.x, 5.8, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _camGoalPos.y, 5.8, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _camGoalPos.z, 5.8, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _camGoalTarget.x, 5.8, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _camGoalTarget.y, 5.8, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _camGoalTarget.z, 5.8, dt);

        if (Math.abs(camera.fov - director.targetFov) > 0.04) {
          camera.fov = THREE.MathUtils.damp(camera.fov, director.targetFov, 5.0, dt);
          camera.updateProjectionMatrix();
        }

        if (
          camera.position.distanceToSquared(_camGoalPos) < 0.0004 &&
          controls.target.distanceToSquared(_camGoalTarget) < 0.0004
        ) {
          director.manualPresetActive = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      isDisposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlsStart);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh || (obj as THREE.Line).isLine) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry?.dispose();
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((m) => m.dispose());
          } else {
            mesh.material?.dispose();
          }
        }
      });
      skinTex.dispose();
      skinRoughTex.dispose();
      fabricTex.dispose();
      hairTex.dispose();
      irisTex.dispose();
      plinthTex.dispose();
      contactShadowTex.dispose();
      envRT.dispose();
      renderer.dispose();
      avatarRigRef.current = null;
    };
    // Mount WebGL studio once; reactive props flow via refs without canvas teardown
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="relative w-full h-full bg-[#F3EDE1] overflow-hidden select-none">
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {webglError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#FAF7EE] text-[#31372B] p-6 text-center z-20">
          <p className="font-editorial text-lg font-bold">{webglError}</p>
        </div>
      )}
    </div>
  );
};

export default SignLanguageAvatar3D;
