/**
 * Findora AI — 3D Sign Language Kinematics, Gloss Dictionary & A–Z Fingerspelling Engine
 *
 * Shared between the Three.js articulated upper-body avatar (`SignLanguageAvatarCanvas.tsx`)
 * and the multilingual AI translation route (`server/signLanguageRoutes.ts`).
 *
 * Coordinate convention (Three.js right-handed, avatar facing +Z toward camera):
 *  - Shoulder: [pitch (forward/up -X raises arm forward), yaw (in/out), roll (abduction away from torso)]
 *    - Right arm abduction outward = negative Z roll; Left arm abduction outward = positive Z roll.
 *    - To make pose authoring intuitive and symmetric, `ArmPose` uses anatomical signed values:
 *      - `shoulderPitch`: radians, positive = raise arm FORWARD/UP (0 = relaxed at side, 1.57 = straight forward, 2.5 = overhead)
 *      - `shoulderAbduct`: radians, positive = raise arm OUTWARD away from torso (0 = against ribs, 1.4 = T-pose)
 *      - `shoulderYaw`: radians, positive = rotate arm INWARD across chest, negative = outward
 *      - `elbowFlex`: radians, 0 = straight arm, 2.2 = deeply bent toward shoulder/face
 *      - `forearmTwist`: radians, 0 = palm facing inward toward midline, +1.5 = palm facing avatar/up, -1.5 = palm facing viewer/out
 *      - `wristPitch`: radians, + = flex palm forward/down, - = extend back
 *      - `wristYaw`: radians, + = ulnar tilt, - = radial tilt
 *      - `wristRoll`: radians, fine rotation around forearm axis
 *      - `fingers`: [thumb, index, middle, ring, pinky] curl in 0..1 (0 = straight, 1 = fully curled into palm)
 *      - `spread`: 0..1 finger splay
 *      - `thumbOppose`: 0..1 thumb opposition across palm (0 = beside index, 1 = touching fingertips/across palm)
 */

export type SignDialect = 'SLSL' | 'ASL' | 'ISL';

export type SignMotionType =
  | 'static'
  | 'wave'
  | 'nod'
  | 'circle'
  | 'tap'
  | 'arc'
  | 'pulse'
  | 'shake'
  | 'sweep';

export interface ArmPose {
  shoulderPitch: number;
  shoulderAbduct: number;
  shoulderYaw: number;
  elbowFlex: number;
  forearmTwist: number;
  wristPitch: number;
  wristYaw: number;
  wristRoll: number;
  /** [thumb, index, middle, ring, pinky] 0 = extended, 1 = curled */
  fingers: [number, number, number, number, number];
  /** 0 = fingers closed together, 1 = splayed wide */
  spread: number;
  /** 0 = thumb out to side, 1 = thumb opposed across palm */
  thumbOppose: number;
}

export interface HeadFacePose {
  /** + = nod down, - = tilt chin up */
  headPitch: number;
  /** + = look left, - = look right */
  headYaw: number;
  /** + = tilt ear left, - = tilt ear right */
  headRoll: number;
  /** -1 = furrowed (WH-question), 0 = neutral, +1 = raised (yes/no or greeting) */
  eyebrows: number;
  /** -0.6 = concerned, 0 = neutral, +1 = warm smile */
  smile: number;
  /** 0..0.7 mouth opening */
  mouthOpen: number;
  /** subtle upper-torso pitch & yaw */
  torsoPitch: number;
  torsoYaw: number;
}

export interface AvatarPose {
  rightArm: ArmPose;
  leftArm: ArmPose;
  head: HeadFacePose;
}

export interface SignKeyframe {
  id: string;
  gloss: string;
  displayLabel: string;
  nativeHint?: string;
  durationMs: number;
  holdRatio: number;
  motionType: SignMotionType;
  motionAmplitude: number;
  facialCue: string;
  isFingerspell?: boolean;
  letter?: string;
  pose: AvatarPose;
}

export interface SignTranslationResponse {
  success: boolean;
  originalText: string;
  detectedLanguage: string;
  normalizedEnglish: string;
  signDialect: SignDialect;
  glossSequence: string[];
  keyframes: SignKeyframe[];
  notes?: string;
  source: 'gemini' | 'local_dictionary';
  modelUsed?: string | null;
}

export const RELAXED_RIGHT_ARM: ArmPose = {
  shoulderPitch: 0.14,
  shoulderAbduct: 0.12,
  shoulderYaw: 0.08,
  elbowFlex: 0.42,
  forearmTwist: 0.1,
  wristPitch: 0.04,
  wristYaw: 0,
  wristRoll: 0,
  fingers: [0.22, 0.25, 0.3, 0.35, 0.4],
  spread: 0.12,
  thumbOppose: 0.2,
};

export const RELAXED_LEFT_ARM: ArmPose = {
  shoulderPitch: 0.14,
  shoulderAbduct: 0.12,
  shoulderYaw: 0.08,
  elbowFlex: 0.42,
  forearmTwist: 0.1,
  wristPitch: 0.04,
  wristYaw: 0,
  wristRoll: 0,
  fingers: [0.22, 0.25, 0.3, 0.35, 0.4],
  spread: 0.12,
  thumbOppose: 0.2,
};

export const NEUTRAL_HEAD: HeadFacePose = {
  headPitch: 0.02,
  headYaw: 0,
  headRoll: 0,
  eyebrows: 0.08,
  smile: 0.22,
  mouthOpen: 0.04,
  torsoPitch: 0,
  torsoYaw: 0,
};

export const IDLE_POSE: AvatarPose = {
  rightArm: { ...RELAXED_RIGHT_ARM, fingers: [...RELAXED_RIGHT_ARM.fingers] as [number, number, number, number, number] },
  leftArm: { ...RELAXED_LEFT_ARM, fingers: [...RELAXED_LEFT_ARM.fingers] as [number, number, number, number, number] },
  head: { ...NEUTRAL_HEAD },
};

function makeArm(partial: Partial<ArmPose>): ArmPose {
  return {
    ...RELAXED_RIGHT_ARM,
    ...partial,
    fingers: partial.fingers
      ? ([...partial.fingers] as [number, number, number, number, number])
      : ([...RELAXED_RIGHT_ARM.fingers] as [number, number, number, number, number]),
  };
}

function makeHead(partial: Partial<HeadFacePose>): HeadFacePose {
  return { ...NEUTRAL_HEAD, ...partial };
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

export function sanitizeArmPose(raw?: Partial<ArmPose> | null, fallback: ArmPose = RELAXED_RIGHT_ARM): ArmPose {
  if (!raw || typeof raw !== 'object') {
    return { ...fallback, fingers: [...fallback.fingers] as [number, number, number, number, number] };
  }
  const f = Array.isArray(raw.fingers) && raw.fingers.length >= 5 ? raw.fingers : fallback.fingers;
  return {
    shoulderPitch: clamp(Number(raw.shoulderPitch ?? fallback.shoulderPitch), -0.45, 2.55),
    shoulderAbduct: clamp(Number(raw.shoulderAbduct ?? fallback.shoulderAbduct), -0.15, 1.85),
    shoulderYaw: clamp(Number(raw.shoulderYaw ?? fallback.shoulderYaw), -1.1, 1.35),
    elbowFlex: clamp(Number(raw.elbowFlex ?? fallback.elbowFlex), 0.05, 2.45),
    forearmTwist: clamp(Number(raw.forearmTwist ?? fallback.forearmTwist), -1.75, 1.75),
    wristPitch: clamp(Number(raw.wristPitch ?? fallback.wristPitch), -1.0, 1.0),
    wristYaw: clamp(Number(raw.wristYaw ?? fallback.wristYaw), -0.75, 0.75),
    wristRoll: clamp(Number(raw.wristRoll ?? fallback.wristRoll), -1.2, 1.2),
    fingers: [
      clamp(Number(f[0] ?? fallback.fingers[0]), 0, 1),
      clamp(Number(f[1] ?? fallback.fingers[1]), 0, 1),
      clamp(Number(f[2] ?? fallback.fingers[2]), 0, 1),
      clamp(Number(f[3] ?? fallback.fingers[3]), 0, 1),
      clamp(Number(f[4] ?? fallback.fingers[4]), 0, 1),
    ],
    spread: clamp(Number(raw.spread ?? fallback.spread), 0, 1),
    thumbOppose: clamp(Number(raw.thumbOppose ?? fallback.thumbOppose), 0, 1),
  };
}

export function sanitizeHeadPose(raw?: Partial<HeadFacePose> | null): HeadFacePose {
  if (!raw || typeof raw !== 'object') return { ...NEUTRAL_HEAD };
  return {
    headPitch: clamp(Number(raw.headPitch ?? NEUTRAL_HEAD.headPitch), -0.45, 0.45),
    headYaw: clamp(Number(raw.headYaw ?? NEUTRAL_HEAD.headYaw), -0.55, 0.55),
    headRoll: clamp(Number(raw.headRoll ?? NEUTRAL_HEAD.headRoll), -0.35, 0.35),
    eyebrows: clamp(Number(raw.eyebrows ?? NEUTRAL_HEAD.eyebrows), -1, 1),
    smile: clamp(Number(raw.smile ?? NEUTRAL_HEAD.smile), -0.6, 1),
    mouthOpen: clamp(Number(raw.mouthOpen ?? NEUTRAL_HEAD.mouthOpen), 0, 0.7),
    torsoPitch: clamp(Number(raw.torsoPitch ?? 0), -0.25, 0.25),
    torsoYaw: clamp(Number(raw.torsoYaw ?? 0), -0.3, 0.3),
  };
}

/**
 * Complete A–Z 3D Fingerspelling Handshapes (dominant right hand in clear signing box)
 */
const FS_BASE: Omit<ArmPose, 'fingers' | 'spread' | 'thumbOppose'> = {
  shoulderPitch: 0.62,
  shoulderAbduct: 0.32,
  shoulderYaw: 0.1,
  elbowFlex: 1.72,
  forearmTwist: -1.15, // Palm facing outward toward viewer
  wristPitch: -0.08,
  wristYaw: 0,
  wristRoll: 0,
};

export const FINGERSPELL_HANDSHAPES: Record<string, ArmPose> = {
  A: makeArm({ ...FS_BASE, fingers: [0.1, 0.98, 0.98, 0.98, 0.98], spread: 0.0, thumbOppose: 0.25 }),
  B: makeArm({ ...FS_BASE, fingers: [0.85, 0.02, 0.02, 0.02, 0.02], spread: 0.05, thumbOppose: 0.92 }),
  C: makeArm({ ...FS_BASE, forearmTwist: -0.5, fingers: [0.38, 0.45, 0.46, 0.48, 0.48], spread: 0.12, thumbOppose: 0.65 }),
  D: makeArm({ ...FS_BASE, fingers: [0.52, 0.02, 0.85, 0.88, 0.9], spread: 0.1, thumbOppose: 0.82 }),
  E: makeArm({ ...FS_BASE, fingers: [0.88, 0.72, 0.74, 0.76, 0.78], spread: 0.04, thumbOppose: 0.92 }),
  F: makeArm({ ...FS_BASE, fingers: [0.55, 0.68, 0.04, 0.04, 0.04], spread: 0.38, thumbOppose: 0.82 }),
  G: makeArm({ ...FS_BASE, forearmTwist: -0.25, wristPitch: 0.32, fingers: [0.15, 0.04, 0.95, 0.96, 0.96], spread: 0.12, thumbOppose: 0.35 }),
  H: makeArm({ ...FS_BASE, forearmTwist: -0.25, wristPitch: 0.32, fingers: [0.65, 0.04, 0.04, 0.96, 0.96], spread: 0.08, thumbOppose: 0.75 }),
  I: makeArm({ ...FS_BASE, fingers: [0.75, 0.96, 0.96, 0.96, 0.02], spread: 0.1, thumbOppose: 0.85 }),
  J: makeArm({ ...FS_BASE, wristRoll: 0.45, fingers: [0.75, 0.96, 0.96, 0.96, 0.02], spread: 0.1, thumbOppose: 0.85 }),
  K: makeArm({ ...FS_BASE, fingers: [0.28, 0.02, 0.16, 0.95, 0.95], spread: 0.48, thumbOppose: 0.52 }),
  L: makeArm({ ...FS_BASE, fingers: [0.02, 0.02, 0.96, 0.96, 0.96], spread: 0.45, thumbOppose: 0.08 }),
  M: makeArm({ ...FS_BASE, fingers: [0.85, 0.82, 0.84, 0.84, 0.96], spread: 0.05, thumbOppose: 0.95 }),
  N: makeArm({ ...FS_BASE, fingers: [0.82, 0.8, 0.82, 0.96, 0.96], spread: 0.05, thumbOppose: 0.92 }),
  O: makeArm({ ...FS_BASE, forearmTwist: -0.55, fingers: [0.56, 0.64, 0.66, 0.68, 0.7], spread: 0.06, thumbOppose: 0.88 }),
  P: makeArm({ ...FS_BASE, wristPitch: 0.65, fingers: [0.25, 0.04, 0.25, 0.95, 0.95], spread: 0.42, thumbOppose: 0.55 }),
  Q: makeArm({ ...FS_BASE, wristPitch: 0.72, fingers: [0.12, 0.06, 0.96, 0.96, 0.96], spread: 0.15, thumbOppose: 0.35 }),
  R: makeArm({ ...FS_BASE, fingers: [0.78, 0.04, 0.1, 0.96, 0.96], spread: 0.0, thumbOppose: 0.88 }),
  S: makeArm({ ...FS_BASE, fingers: [0.88, 0.98, 0.98, 0.98, 0.98], spread: 0.0, thumbOppose: 0.95 }),
  T: makeArm({ ...FS_BASE, fingers: [0.62, 0.88, 0.96, 0.96, 0.96], spread: 0.04, thumbOppose: 0.78 }),
  U: makeArm({ ...FS_BASE, fingers: [0.76, 0.02, 0.02, 0.96, 0.96], spread: 0.02, thumbOppose: 0.86 }),
  V: makeArm({ ...FS_BASE, fingers: [0.76, 0.02, 0.02, 0.96, 0.96], spread: 0.65, thumbOppose: 0.86 }),
  W: makeArm({ ...FS_BASE, fingers: [0.78, 0.02, 0.02, 0.02, 0.94], spread: 0.55, thumbOppose: 0.88 }),
  X: makeArm({ ...FS_BASE, fingers: [0.78, 0.52, 0.96, 0.96, 0.96], spread: 0.08, thumbOppose: 0.82 }),
  Y: makeArm({ ...FS_BASE, fingers: [0.02, 0.96, 0.96, 0.96, 0.02], spread: 0.72, thumbOppose: 0.08 }),
  Z: makeArm({ ...FS_BASE, wristYaw: 0.25, fingers: [0.78, 0.02, 0.96, 0.96, 0.96], spread: 0.08, thumbOppose: 0.85 }),
};

interface DictionarySignSpec {
  displayLabel: string;
  durationMs: number;
  holdRatio?: number;
  motionType: SignMotionType;
  motionAmplitude: number;
  facialCue: string;
  pose: AvatarPose;
}

/**
 * Curated 3D Gloss Pose Library (Everyday, Sri Lanka Travel, Commerce, Emergency & Courtesy)
 */
export const SIGN_DICTIONARY: Record<string, DictionarySignSpec> = {
  HELLO: {
    displayLabel: 'Hello / Greetings',
    durationMs: 1150,
    motionType: 'wave',
    motionAmplitude: 0.34,
    facialCue: 'Warm smile · raised brows',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 1.15,
        shoulderAbduct: 0.68,
        shoulderYaw: -0.18,
        elbowFlex: 1.75,
        forearmTwist: -1.25,
        wristPitch: -0.1,
        fingers: [0.08, 0.02, 0.02, 0.02, 0.02],
        spread: 0.42,
        thumbOppose: 0.15,
      }),
      leftArm: makeArm({ shoulderPitch: 0.18, shoulderAbduct: 0.14, elbowFlex: 0.55 }),
      head: makeHead({ headPitch: -0.04, headRoll: -0.06, eyebrows: 0.55, smile: 0.85, mouthOpen: 0.12 }),
    },
  },
  GOOD_MORNING: {
    displayLabel: 'Good Morning',
    durationMs: 1350,
    motionType: 'arc',
    motionAmplitude: 0.26,
    facialCue: 'Bright smile · open posture',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 1.25,
        shoulderAbduct: 0.45,
        shoulderYaw: 0.12,
        elbowFlex: 1.55,
        forearmTwist: -0.85,
        fingers: [0.05, 0.02, 0.02, 0.02, 0.02],
        spread: 0.35,
        thumbOppose: 0.15,
      }),
      leftArm: makeArm({
        shoulderPitch: 0.52,
        shoulderAbduct: 0.22,
        shoulderYaw: 0.58,
        elbowFlex: 1.45,
        forearmTwist: 0.9,
        fingers: [0.1, 0.04, 0.04, 0.04, 0.04],
        spread: 0.1,
      }),
      head: makeHead({ headPitch: -0.06, eyebrows: 0.6, smile: 0.9 }),
    },
  },
  THANK_YOU: {
    displayLabel: 'Thank You',
    durationMs: 1150,
    motionType: 'arc',
    motionAmplitude: 0.32,
    facialCue: 'Grateful nod · gentle smile',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 1.05,
        shoulderAbduct: 0.24,
        shoulderYaw: 0.48,
        elbowFlex: 1.75,
        forearmTwist: 0.95,
        wristPitch: -0.15,
        fingers: [0.12, 0.02, 0.02, 0.02, 0.02],
        spread: 0.06,
        thumbOppose: 0.2,
      }),
      leftArm: makeArm({ shoulderPitch: 0.18, shoulderAbduct: 0.12, elbowFlex: 0.5 }),
      head: makeHead({ headPitch: 0.14, eyebrows: 0.3, smile: 0.88, torsoPitch: 0.05 }),
    },
  },
  PLEASE: {
    displayLabel: 'Please',
    durationMs: 1200,
    motionType: 'circle',
    motionAmplitude: 0.22,
    facialCue: 'Polite warm expression',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 0.74,
        shoulderAbduct: 0.18,
        shoulderYaw: 0.72,
        elbowFlex: 1.92,
        forearmTwist: 1.15,
        fingers: [0.1, 0.03, 0.03, 0.03, 0.03],
        spread: 0.08,
        thumbOppose: 0.22,
      }),
      leftArm: makeArm({ shoulderPitch: 0.16, shoulderAbduct: 0.12, elbowFlex: 0.45 }),
      head: makeHead({ headPitch: 0.06, headRoll: 0.06, eyebrows: 0.35, smile: 0.72 }),
    },
  },
  SORRY: {
    displayLabel: 'Sorry',
    durationMs: 1200,
    motionType: 'circle',
    motionAmplitude: 0.2,
    facialCue: 'Apologetic tilted brows',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 0.72,
        shoulderAbduct: 0.16,
        shoulderYaw: 0.76,
        elbowFlex: 1.95,
        forearmTwist: 1.15,
        fingers: [0.22, 0.96, 0.96, 0.96, 0.96],
        spread: 0.0,
        thumbOppose: 0.45,
      }),
      leftArm: makeArm({ shoulderPitch: 0.16, shoulderAbduct: 0.1, elbowFlex: 0.5 }),
      head: makeHead({ headPitch: 0.12, headRoll: 0.12, eyebrows: -0.45, smile: -0.35 }),
    },
  },
  YES: {
    displayLabel: 'Yes',
    durationMs: 950,
    motionType: 'nod',
    motionAmplitude: 0.35,
    facialCue: 'Affirmative head nod',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 0.75,
        shoulderAbduct: 0.35,
        shoulderYaw: 0.15,
        elbowFlex: 1.65,
        forearmTwist: -1.1,
        wristPitch: 0.28,
        fingers: [0.82, 0.98, 0.98, 0.98, 0.98],
        spread: 0.0,
        thumbOppose: 0.9,
      }),
      leftArm: makeArm({}),
      head: makeHead({ headPitch: 0.16, eyebrows: 0.25, smile: 0.65 }),
    },
  },
  NO: {
    displayLabel: 'No',
    durationMs: 950,
    motionType: 'shake',
    motionAmplitude: 0.26,
    facialCue: 'Gentle head shake',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 0.78,
        shoulderAbduct: 0.36,
        shoulderYaw: 0.12,
        elbowFlex: 1.55,
        forearmTwist: -0.7,
        fingers: [0.42, 0.38, 0.38, 0.96, 0.96],
        spread: 0.12,
        thumbOppose: 0.75,
      }),
      leftArm: makeArm({}),
      head: makeHead({ headYaw: 0.22, eyebrows: -0.3, smile: -0.15 }),
    },
  },
  HELP: {
    displayLabel: 'Help',
    durationMs: 1200,
    motionType: 'pulse',
    motionAmplitude: 0.24,
    facialCue: 'Attentive raised lift',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 0.72,
        shoulderAbduct: 0.22,
        shoulderYaw: 0.56,
        elbowFlex: 1.52,
        forearmTwist: 0.25,
        fingers: [0.02, 0.95, 0.95, 0.95, 0.95], // Thumbs-up resting on left palm
        spread: 0.05,
        thumbOppose: 0.2,
      }),
      leftArm: makeArm({
        shoulderPitch: 0.58,
        shoulderAbduct: 0.18,
        shoulderYaw: 0.6,
        elbowFlex: 1.48,
        forearmTwist: 1.35, // Flat upward palm
        fingers: [0.1, 0.04, 0.04, 0.04, 0.04],
        spread: 0.08,
        thumbOppose: 0.2,
      }),
      head: makeHead({ headPitch: -0.04, eyebrows: 0.45, smile: 0.15, torsoPitch: 0.04 }),
    },
  },
  EMERGENCY: {
    displayLabel: 'Emergency / Urgent',
    durationMs: 1150,
    motionType: 'shake',
    motionAmplitude: 0.36,
    facialCue: 'Urgent wide eyes · intense brows',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 1.15,
        shoulderAbduct: 0.52,
        shoulderYaw: 0.05,
        elbowFlex: 1.65,
        forearmTwist: -1.1,
        fingers: [0.85, 0.72, 0.74, 0.76, 0.78],
        spread: 0.08,
        thumbOppose: 0.9,
      }),
      leftArm: makeArm({
        shoulderPitch: 0.82,
        shoulderAbduct: 0.45,
        elbowFlex: 1.45,
        forearmTwist: -1.1,
        fingers: [0.1, 0.04, 0.04, 0.04, 0.04],
        spread: 0.5,
      }),
      head: makeHead({ headPitch: -0.05, eyebrows: -0.8, smile: -0.5, mouthOpen: 0.24 }),
    },
  },
  WHERE: {
    displayLabel: 'Where?',
    durationMs: 1100,
    motionType: 'wave',
    motionAmplitude: 0.32,
    facialCue: 'Furrowed brows · WH-question tilt',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 0.85,
        shoulderAbduct: 0.4,
        shoulderYaw: 0.05,
        elbowFlex: 1.68,
        forearmTwist: -1.15,
        fingers: [0.78, 0.02, 0.96, 0.96, 0.96], // Upright index finger wag
        spread: 0.08,
        thumbOppose: 0.85,
      }),
      leftArm: makeArm({ shoulderPitch: 0.24, shoulderAbduct: 0.18, elbowFlex: 0.65 }),
      head: makeHead({ headPitch: -0.06, headRoll: 0.14, eyebrows: -0.78, smile: -0.05, mouthOpen: 0.1 }),
    },
  },
  WHAT: {
    displayLabel: 'What?',
    durationMs: 1100,
    motionType: 'shake',
    motionAmplitude: 0.22,
    facialCue: 'Furrowed brows · open palms question',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 0.64,
        shoulderAbduct: 0.42,
        shoulderYaw: -0.1,
        elbowFlex: 1.35,
        forearmTwist: 1.32,
        fingers: [0.12, 0.1, 0.1, 0.12, 0.14],
        spread: 0.42,
        thumbOppose: 0.18,
      }),
      leftArm: makeArm({
        shoulderPitch: 0.64,
        shoulderAbduct: 0.42,
        shoulderYaw: -0.1,
        elbowFlex: 1.35,
        forearmTwist: 1.32,
        fingers: [0.12, 0.1, 0.1, 0.12, 0.14],
        spread: 0.42,
        thumbOppose: 0.18,
      }),
      head: makeHead({ headPitch: -0.06, headRoll: -0.12, eyebrows: -0.75, smile: -0.08 }),
    },
  },
  WHO: {
    displayLabel: 'Who?',
    durationMs: 1050,
    motionType: 'circle',
    motionAmplitude: 0.18,
    facialCue: 'Furrowed brows · inquisitive tilt',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 1.02,
        shoulderAbduct: 0.26,
        shoulderYaw: 0.45,
        elbowFlex: 1.92,
        forearmTwist: 0.65,
        fingers: [0.65, 0.18, 0.95, 0.96, 0.96],
        spread: 0.08,
        thumbOppose: 0.72,
      }),
      leftArm: makeArm({}),
      head: makeHead({ headRoll: 0.12, eyebrows: -0.72, smile: 0, mouthOpen: 0.14 }),
    },
  },
  WHEN: {
    displayLabel: 'When?',
    durationMs: 1150,
    motionType: 'circle',
    motionAmplitude: 0.24,
    facialCue: 'Furrowed brows · time query',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 0.76,
        shoulderAbduct: 0.24,
        shoulderYaw: 0.42,
        elbowFlex: 1.62,
        forearmTwist: -0.4,
        fingers: [0.78, 0.02, 0.96, 0.96, 0.96],
        spread: 0.08,
        thumbOppose: 0.85,
      }),
      leftArm: makeArm({
        shoulderPitch: 0.68,
        shoulderAbduct: 0.2,
        shoulderYaw: 0.48,
        elbowFlex: 1.55,
        forearmTwist: 0.1,
        fingers: [0.78, 0.02, 0.96, 0.96, 0.96],
        spread: 0.08,
        thumbOppose: 0.85,
      }),
      head: makeHead({ headRoll: 0.1, eyebrows: -0.72, smile: 0 }),
    },
  },
  HOW_MUCH: {
    displayLabel: 'How Much / Price?',
    durationMs: 1200,
    motionType: 'pulse',
    motionAmplitude: 0.24,
    facialCue: 'Questioning brows · upward finger bloom',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 0.7,
        shoulderAbduct: 0.34,
        shoulderYaw: 0.18,
        elbowFlex: 1.45,
        forearmTwist: 1.25,
        fingers: [0.35, 0.22, 0.22, 0.25, 0.28],
        spread: 0.55,
        thumbOppose: 0.45,
      }),
      leftArm: makeArm({
        shoulderPitch: 0.7,
        shoulderAbduct: 0.34,
        shoulderYaw: 0.18,
        elbowFlex: 1.45,
        forearmTwist: 1.25,
        fingers: [0.35, 0.22, 0.22, 0.25, 0.28],
        spread: 0.55,
        thumbOppose: 0.45,
      }),
      head: makeHead({ headPitch: -0.05, headRoll: 0.1, eyebrows: -0.68, smile: 0.05 }),
    },
  },
  MONEY: {
    displayLabel: 'Money / Cost',
    durationMs: 1100,
    motionType: 'tap',
    motionAmplitude: 0.2,
    facialCue: 'Focused clear gesture',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 0.62,
        shoulderAbduct: 0.22,
        shoulderYaw: 0.52,
        elbowFlex: 1.6,
        forearmTwist: 1.0,
        fingers: [0.55, 0.52, 0.54, 0.58, 0.62],
        spread: 0.06,
        thumbOppose: 0.82,
      }),
      leftArm: makeArm({
        shoulderPitch: 0.56,
        shoulderAbduct: 0.2,
        shoulderYaw: 0.56,
        elbowFlex: 1.48,
        forearmTwist: 1.35,
        fingers: [0.1, 0.04, 0.04, 0.04, 0.04],
        spread: 0.08,
      }),
      head: makeHead({ headPitch: 0.05, eyebrows: 0.1, smile: 0.25 }),
    },
  },
  BUY: {
    displayLabel: 'Buy / Purchase',
    durationMs: 1150,
    motionType: 'arc',
    motionAmplitude: 0.28,
    facialCue: 'Forward offering motion',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 0.78,
        shoulderAbduct: 0.26,
        shoulderYaw: 0.35,
        elbowFlex: 1.32,
        forearmTwist: 1.1,
        fingers: [0.45, 0.48, 0.5, 0.54, 0.58],
        spread: 0.08,
        thumbOppose: 0.72,
      }),
      leftArm: makeArm({
        shoulderPitch: 0.58,
        shoulderAbduct: 0.2,
        shoulderYaw: 0.52,
        elbowFlex: 1.48,
        forearmTwist: 1.35,
        fingers: [0.1, 0.04, 0.04, 0.04, 0.04],
        spread: 0.08,
      }),
      head: makeHead({ headPitch: 0.04, eyebrows: 0.2, smile: 0.45 }),
    },
  },
  BUS_STATION: {
    displayLabel: 'Bus Station',
    durationMs: 1300,
    motionType: 'circle',
    motionAmplitude: 0.22,
    facialCue: 'Driving wheel + stop marker',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 0.82,
        shoulderAbduct: 0.38,
        shoulderYaw: 0.25,
        elbowFlex: 1.32,
        forearmTwist: 0.15,
        fingers: [0.72, 0.94, 0.94, 0.94, 0.94],
        spread: 0.05,
        thumbOppose: 0.75,
      }),
      leftArm: makeArm({
        shoulderPitch: 0.82,
        shoulderAbduct: 0.38,
        shoulderYaw: 0.25,
        elbowFlex: 1.32,
        forearmTwist: 0.15,
        fingers: [0.72, 0.94, 0.94, 0.94, 0.94],
        spread: 0.05,
        thumbOppose: 0.75,
      }),
      head: makeHead({ headPitch: 0.02, eyebrows: 0.22, smile: 0.2 }),
    },
  },
  BUS: {
    displayLabel: 'Bus',
    durationMs: 1150,
    motionType: 'wave',
    motionAmplitude: 0.2,
    facialCue: 'Steering wheel motion',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 0.84,
        shoulderAbduct: 0.4,
        shoulderYaw: 0.22,
        elbowFlex: 1.34,
        forearmTwist: 0.12,
        fingers: [0.72, 0.95, 0.95, 0.95, 0.95],
        spread: 0.04,
        thumbOppose: 0.75,
      }),
      leftArm: makeArm({
        shoulderPitch: 0.84,
        shoulderAbduct: 0.4,
        shoulderYaw: 0.22,
        elbowFlex: 1.34,
        forearmTwist: 0.12,
        fingers: [0.72, 0.95, 0.95, 0.95, 0.95],
        spread: 0.04,
        thumbOppose: 0.75,
      }),
      head: makeHead({ headPitch: 0.02, eyebrows: 0.15, smile: 0.25 }),
    },
  },
  TRAIN: {
    displayLabel: 'Train / Railway',
    durationMs: 1150,
    motionType: 'sweep',
    motionAmplitude: 0.24,
    facialCue: 'Gliding rail track motion',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 0.68,
        shoulderAbduct: 0.22,
        shoulderYaw: 0.52,
        elbowFlex: 1.5,
        forearmTwist: -0.45,
        fingers: [0.78, 0.04, 0.04, 0.95, 0.95],
        spread: 0.06,
        thumbOppose: 0.85,
      }),
      leftArm: makeArm({
        shoulderPitch: 0.58,
        shoulderAbduct: 0.22,
        shoulderYaw: 0.52,
        elbowFlex: 1.5,
        forearmTwist: -0.45,
        fingers: [0.78, 0.04, 0.04, 0.95, 0.95],
        spread: 0.06,
        thumbOppose: 0.85,
      }),
      head: makeHead({ headPitch: 0.04, eyebrows: 0.18, smile: 0.2 }),
    },
  },
  DOCTOR: {
    displayLabel: 'Doctor / Clinic',
    durationMs: 1200,
    motionType: 'tap',
    motionAmplitude: 0.2,
    facialCue: 'Pulse-check on inner wrist',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 0.66,
        shoulderAbduct: 0.22,
        shoulderYaw: 0.58,
        elbowFlex: 1.65,
        forearmTwist: -0.5,
        fingers: [0.5, 0.18, 0.18, 0.2, 0.22],
        spread: 0.06,
        thumbOppose: 0.6,
      }),
      leftArm: makeArm({
        shoulderPitch: 0.6,
        shoulderAbduct: 0.2,
        shoulderYaw: 0.58,
        elbowFlex: 1.48,
        forearmTwist: 1.35,
        fingers: [0.2, 0.16, 0.18, 0.2, 0.22],
        spread: 0.1,
      }),
      head: makeHead({ headPitch: 0.08, eyebrows: -0.25, smile: 0.05 }),
    },
  },
  HOSPITAL: {
    displayLabel: 'Hospital',
    durationMs: 1200,
    motionType: 'tap',
    motionAmplitude: 0.22,
    facialCue: 'Cross emblem on upper arm',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 0.78,
        shoulderAbduct: 0.16,
        shoulderYaw: 0.95,
        elbowFlex: 1.85,
        forearmTwist: 0.45,
        fingers: [0.76, 0.04, 0.04, 0.95, 0.95],
        spread: 0.04,
        thumbOppose: 0.85,
      }),
      leftArm: makeArm({ shoulderPitch: 0.26, shoulderAbduct: 0.16, elbowFlex: 0.55 }),
      head: makeHead({ headPitch: 0.05, eyebrows: -0.25, smile: 0.0 }),
    },
  },
  WATER: {
    displayLabel: 'Water',
    durationMs: 1100,
    motionType: 'tap',
    motionAmplitude: 0.18,
    facialCue: 'W-handshape at chin',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 1.05,
        shoulderAbduct: 0.26,
        shoulderYaw: 0.46,
        elbowFlex: 1.98,
        forearmTwist: 0.15,
        fingers: [0.8, 0.02, 0.02, 0.02, 0.94],
        spread: 0.52,
        thumbOppose: 0.88,
      }),
      leftArm: makeArm({}),
      head: makeHead({ headPitch: 0.04, eyebrows: 0.2, smile: 0.35 }),
    },
  },
  FOOD: {
    displayLabel: 'Food / Eat',
    durationMs: 1100,
    motionType: 'tap',
    motionAmplitude: 0.2,
    facialCue: 'Fingertips gathered toward mouth',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 1.02,
        shoulderAbduct: 0.24,
        shoulderYaw: 0.5,
        elbowFlex: 1.96,
        forearmTwist: 0.75,
        fingers: [0.52, 0.52, 0.54, 0.56, 0.58],
        spread: 0.05,
        thumbOppose: 0.85,
      }),
      leftArm: makeArm({}),
      head: makeHead({ headPitch: 0.06, eyebrows: 0.15, smile: 0.4, mouthOpen: 0.15 }),
    },
  },
  TEA: {
    displayLabel: 'Tea (Ceylon Tea)',
    durationMs: 1150,
    motionType: 'circle',
    motionAmplitude: 0.16,
    facialCue: 'Gentle stirring cup motion',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 0.76,
        shoulderAbduct: 0.26,
        shoulderYaw: 0.48,
        elbowFlex: 1.65,
        forearmTwist: -0.2,
        fingers: [0.55, 0.62, 0.12, 0.14, 0.16],
        spread: 0.22,
        thumbOppose: 0.82,
      }),
      leftArm: makeArm({
        shoulderPitch: 0.58,
        shoulderAbduct: 0.22,
        shoulderYaw: 0.54,
        elbowFlex: 1.52,
        forearmTwist: 0.45,
        fingers: [0.4, 0.46, 0.48, 0.5, 0.52],
        spread: 0.08,
        thumbOppose: 0.7,
      }),
      head: makeHead({ headPitch: 0.05, eyebrows: 0.25, smile: 0.6 }),
    },
  },
  I: {
    displayLabel: 'I / Me',
    durationMs: 850,
    motionType: 'tap',
    motionAmplitude: 0.14,
    facialCue: 'Index to chest',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 0.68,
        shoulderAbduct: 0.16,
        shoulderYaw: 0.78,
        elbowFlex: 2.02,
        forearmTwist: 1.05,
        fingers: [0.78, 0.02, 0.96, 0.96, 0.96],
        spread: 0.06,
        thumbOppose: 0.86,
      }),
      leftArm: makeArm({}),
      head: makeHead({ headPitch: 0.04, eyebrows: 0.12, smile: 0.3 }),
    },
  },
  YOU: {
    displayLabel: 'You',
    durationMs: 850,
    motionType: 'pulse',
    motionAmplitude: 0.14,
    facialCue: 'Direct friendly point forward',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 0.95,
        shoulderAbduct: 0.22,
        shoulderYaw: 0.12,
        elbowFlex: 0.72,
        forearmTwist: -0.35,
        fingers: [0.78, 0.02, 0.96, 0.96, 0.96],
        spread: 0.06,
        thumbOppose: 0.86,
      }),
      leftArm: makeArm({}),
      head: makeHead({ headPitch: 0.0, eyebrows: 0.25, smile: 0.45 }),
    },
  },
  WANT: {
    displayLabel: 'Want / Need',
    durationMs: 1100,
    motionType: 'pulse',
    motionAmplitude: 0.2,
    facialCue: 'Drawing open curved hands inward',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 0.72,
        shoulderAbduct: 0.32,
        shoulderYaw: 0.24,
        elbowFlex: 1.38,
        forearmTwist: 1.25,
        fingers: [0.35, 0.48, 0.5, 0.52, 0.54],
        spread: 0.36,
        thumbOppose: 0.45,
      }),
      leftArm: makeArm({
        shoulderPitch: 0.72,
        shoulderAbduct: 0.32,
        shoulderYaw: 0.24,
        elbowFlex: 1.38,
        forearmTwist: 1.25,
        fingers: [0.35, 0.48, 0.5, 0.52, 0.54],
        spread: 0.36,
        thumbOppose: 0.45,
      }),
      head: makeHead({ headPitch: 0.04, eyebrows: 0.2, smile: 0.22 }),
    },
  },
  GOOD: {
    displayLabel: 'Good / Great',
    durationMs: 1050,
    motionType: 'arc',
    motionAmplitude: 0.26,
    facialCue: 'Positive smile · open palm forward',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 0.92,
        shoulderAbduct: 0.24,
        shoulderYaw: 0.38,
        elbowFlex: 1.52,
        forearmTwist: 1.1,
        fingers: [0.08, 0.02, 0.02, 0.02, 0.02],
        spread: 0.1,
        thumbOppose: 0.18,
      }),
      leftArm: makeArm({
        shoulderPitch: 0.52,
        shoulderAbduct: 0.2,
        shoulderYaw: 0.46,
        elbowFlex: 1.4,
        forearmTwist: 1.25,
        fingers: [0.08, 0.02, 0.02, 0.02, 0.02],
        spread: 0.1,
      }),
      head: makeHead({ headPitch: 0.08, eyebrows: 0.4, smile: 0.85 }),
    },
  },
  LOVE: {
    displayLabel: 'Love / Care',
    durationMs: 1200,
    motionType: 'pulse',
    motionAmplitude: 0.16,
    facialCue: 'Warm embrace across heart',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 0.78,
        shoulderAbduct: 0.1,
        shoulderYaw: 0.92,
        elbowFlex: 2.02,
        forearmTwist: 1.2,
        fingers: [0.78, 0.96, 0.96, 0.96, 0.96],
        spread: 0.0,
        thumbOppose: 0.85,
      }),
      leftArm: makeArm({
        shoulderPitch: 0.74,
        shoulderAbduct: 0.1,
        shoulderYaw: 0.92,
        elbowFlex: 2.02,
        forearmTwist: 1.2,
        fingers: [0.78, 0.96, 0.96, 0.96, 0.96],
        spread: 0.0,
        thumbOppose: 0.85,
      }),
      head: makeHead({ headPitch: 0.06, headRoll: -0.1, eyebrows: 0.35, smile: 0.95 }),
    },
  },
  STOP: {
    displayLabel: 'Stop',
    durationMs: 1000,
    motionType: 'tap',
    motionAmplitude: 0.24,
    facialCue: 'Firm steady posture',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 0.76,
        shoulderAbduct: 0.24,
        shoulderYaw: 0.45,
        elbowFlex: 1.48,
        forearmTwist: 0.0,
        fingers: [0.1, 0.02, 0.02, 0.02, 0.02],
        spread: 0.05,
        thumbOppose: 0.2,
      }),
      leftArm: makeArm({
        shoulderPitch: 0.58,
        shoulderAbduct: 0.2,
        shoulderYaw: 0.56,
        elbowFlex: 1.45,
        forearmTwist: 1.35,
        fingers: [0.1, 0.02, 0.02, 0.02, 0.02],
        spread: 0.05,
      }),
      head: makeHead({ headPitch: 0.0, eyebrows: -0.35, smile: -0.2 }),
    },
  },
  GO: {
    displayLabel: 'Go / Directions',
    durationMs: 1050,
    motionType: 'arc',
    motionAmplitude: 0.28,
    facialCue: 'Dual forward guiding sweep',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 0.92,
        shoulderAbduct: 0.28,
        shoulderYaw: 0.15,
        elbowFlex: 1.05,
        forearmTwist: -0.35,
        fingers: [0.78, 0.02, 0.96, 0.96, 0.96],
        spread: 0.06,
        thumbOppose: 0.84,
      }),
      leftArm: makeArm({
        shoulderPitch: 0.92,
        shoulderAbduct: 0.28,
        shoulderYaw: 0.15,
        elbowFlex: 1.05,
        forearmTwist: -0.35,
        fingers: [0.78, 0.02, 0.96, 0.96, 0.96],
        spread: 0.06,
        thumbOppose: 0.84,
      }),
      head: makeHead({ headPitch: 0.02, eyebrows: 0.2, smile: 0.3 }),
    },
  },
  HOME: {
    displayLabel: 'Home / House',
    durationMs: 1150,
    motionType: 'arc',
    motionAmplitude: 0.18,
    facialCue: 'Warm familiar gesture',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 1.05,
        shoulderAbduct: 0.34,
        shoulderYaw: 0.36,
        elbowFlex: 1.72,
        forearmTwist: 0.35,
        fingers: [0.08, 0.02, 0.02, 0.02, 0.02],
        spread: 0.05,
        thumbOppose: 0.2,
      }),
      leftArm: makeArm({
        shoulderPitch: 1.05,
        shoulderAbduct: 0.34,
        shoulderYaw: 0.36,
        elbowFlex: 1.72,
        forearmTwist: 0.35,
        fingers: [0.08, 0.02, 0.02, 0.02, 0.02],
        spread: 0.05,
        thumbOppose: 0.2,
      }),
      head: makeHead({ headPitch: 0.02, eyebrows: 0.25, smile: 0.55 }),
    },
  },
  SHOP: {
    displayLabel: 'Shop / Store',
    durationMs: 1150,
    motionType: 'sweep',
    motionAmplitude: 0.24,
    facialCue: 'Open showcase palms',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 0.82,
        shoulderAbduct: 0.42,
        shoulderYaw: 0.12,
        elbowFlex: 1.35,
        forearmTwist: 0.85,
        fingers: [0.22, 0.28, 0.3, 0.32, 0.34],
        spread: 0.18,
        thumbOppose: 0.48,
      }),
      leftArm: makeArm({
        shoulderPitch: 0.82,
        shoulderAbduct: 0.42,
        shoulderYaw: 0.12,
        elbowFlex: 1.35,
        forearmTwist: 0.85,
        fingers: [0.22, 0.28, 0.3, 0.32, 0.34],
        spread: 0.18,
        thumbOppose: 0.48,
      }),
      head: makeHead({ headPitch: 0.0, eyebrows: 0.3, smile: 0.5 }),
    },
  },
  FRIEND: {
    displayLabel: 'Friend',
    durationMs: 1150,
    motionType: 'tap',
    motionAmplitude: 0.2,
    facialCue: 'Interlocking friendly gesture',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 0.74,
        shoulderAbduct: 0.24,
        shoulderYaw: 0.54,
        elbowFlex: 1.68,
        forearmTwist: 0.35,
        fingers: [0.75, 0.52, 0.96, 0.96, 0.96],
        spread: 0.06,
        thumbOppose: 0.82,
      }),
      leftArm: makeArm({
        shoulderPitch: 0.68,
        shoulderAbduct: 0.24,
        shoulderYaw: 0.54,
        elbowFlex: 1.62,
        forearmTwist: 0.65,
        fingers: [0.75, 0.52, 0.96, 0.96, 0.96],
        spread: 0.06,
        thumbOppose: 0.82,
      }),
      head: makeHead({ headRoll: -0.08, eyebrows: 0.4, smile: 0.8 }),
    },
  },
  WAIT: {
    displayLabel: 'Wait / One Moment',
    durationMs: 1150,
    motionType: 'wave',
    motionAmplitude: 0.16,
    facialCue: 'Patient calm posture',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 0.72,
        shoulderAbduct: 0.38,
        shoulderYaw: 0.08,
        elbowFlex: 1.32,
        forearmTwist: 1.25,
        fingers: [0.14, 0.12, 0.14, 0.16, 0.18],
        spread: 0.45,
        thumbOppose: 0.2,
      }),
      leftArm: makeArm({
        shoulderPitch: 0.68,
        shoulderAbduct: 0.34,
        shoulderYaw: 0.16,
        elbowFlex: 1.38,
        forearmTwist: 1.25,
        fingers: [0.14, 0.12, 0.14, 0.16, 0.18],
        spread: 0.45,
        thumbOppose: 0.2,
      }),
      head: makeHead({ headPitch: 0.03, eyebrows: 0.18, smile: 0.35 }),
    },
  },
  UNDERSTAND: {
    displayLabel: 'Understand',
    durationMs: 1100,
    motionType: 'pulse',
    motionAmplitude: 0.22,
    facialCue: 'Aha nod · index flick near temple',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 1.28,
        shoulderAbduct: 0.42,
        shoulderYaw: 0.28,
        elbowFlex: 2.02,
        forearmTwist: 0.45,
        fingers: [0.72, 0.02, 0.95, 0.95, 0.95],
        spread: 0.08,
        thumbOppose: 0.82,
      }),
      leftArm: makeArm({}),
      head: makeHead({ headPitch: 0.14, eyebrows: 0.55, smile: 0.72 }),
    },
  },
  NAME: {
    displayLabel: 'Name',
    durationMs: 1050,
    motionType: 'tap',
    motionAmplitude: 0.18,
    facialCue: 'Crossed H-fingers tap',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 0.7,
        shoulderAbduct: 0.24,
        shoulderYaw: 0.48,
        elbowFlex: 1.62,
        forearmTwist: 0.1,
        fingers: [0.74, 0.04, 0.04, 0.95, 0.95],
        spread: 0.04,
        thumbOppose: 0.84,
      }),
      leftArm: makeArm({
        shoulderPitch: 0.64,
        shoulderAbduct: 0.24,
        shoulderYaw: 0.48,
        elbowFlex: 1.56,
        forearmTwist: 0.1,
        fingers: [0.74, 0.04, 0.04, 0.95, 0.95],
        spread: 0.04,
        thumbOppose: 0.84,
      }),
      head: makeHead({ headPitch: 0.02, eyebrows: 0.25, smile: 0.42 }),
    },
  },
  FINDORA: {
    displayLabel: 'Findora AI',
    durationMs: 1200,
    motionType: 'arc',
    motionAmplitude: 0.24,
    facialCue: 'Discovery aperture gesture',
    pose: {
      rightArm: makeArm({
        shoulderPitch: 0.92,
        shoulderAbduct: 0.36,
        shoulderYaw: 0.2,
        elbowFlex: 1.55,
        forearmTwist: -0.95,
        fingers: [0.55, 0.68, 0.04, 0.04, 0.04], // Clean "F" emblem handshape
        spread: 0.38,
        thumbOppose: 0.82,
      }),
      leftArm: makeArm({
        shoulderPitch: 0.52,
        shoulderAbduct: 0.22,
        shoulderYaw: 0.35,
        elbowFlex: 1.3,
        forearmTwist: 1.15,
        fingers: [0.1, 0.04, 0.04, 0.04, 0.04],
        spread: 0.2,
      }),
      head: makeHead({ headPitch: -0.03, eyebrows: 0.4, smile: 0.82 }),
    },
  },
};

/**
 * Alias mapping for natural multilingual & synonym matching into the canonical pose dictionary.
 */
const GLOSS_SYNONYMS: Record<string, string> = {
  HI: 'HELLO',
  HEY: 'HELLO',
  VANAKKAM: 'HELLO',
  AYUBOWAN: 'HELLO',
  GREETINGS: 'HELLO',
  WELCOME: 'HELLO',
  MORNING: 'GOOD_MORNING',
  THANKS: 'THANK_YOU',
  THANK: 'THANK_YOU',
  NANDRI: 'THANK_YOU',
  STHUTHI: 'THANK_YOU',
  EXCUSE: 'PLEASE',
  APOLOGIZE: 'SORRY',
  OK: 'YES',
  OKAY: 'YES',
  SURE: 'YES',
  ASSIST: 'HELP',
  ASSISTANCE: 'HELP',
  SUPPORT: 'HELP',
  UDHAVI: 'HELP',
  UDAV: 'HELP',
  URGENT: 'EMERGENCY',
  DANGER: 'EMERGENCY',
  POLICE: 'EMERGENCY',
  LOCATION: 'WHERE',
  ENGA: 'WHERE',
  KOHEDA: 'WHERE',
  PRICE: 'HOW_MUCH',
  COST: 'HOW_MUCH',
  HOW: 'HOW_MUCH',
  PAY: 'MONEY',
  CASH: 'MONEY',
  RUPEES: 'MONEY',
  LKR: 'MONEY',
  PURCHASE: 'BUY',
  ORDER: 'BUY',
  STORE: 'SHOP',
  MARKET: 'SHOP',
  BUS_STAND: 'BUS_STATION',
  BUS_HALT: 'BUS_STATION',
  STATION: 'BUS_STATION',
  RIDE: 'BUS',
  TAXI: 'BUS',
  TUK: 'BUS',
  CAR: 'BUS',
  RAILWAY: 'TRAIN',
  CLINIC: 'DOCTOR',
  MEDICINE: 'DOCTOR',
  SICK: 'DOCTOR',
  MEDICAL: 'HOSPITAL',
  DRINK: 'WATER',
  THIRSTY: 'WATER',
  EAT: 'FOOD',
  HUNGRY: 'FOOD',
  RICE: 'FOOD',
  RESTAURANT: 'FOOD',
  COFFEE: 'TEA',
  ME: 'I',
  MY: 'I',
  YOUR: 'YOU',
  NEED: 'WANT',
  LIKE: 'WANT',
  GREAT: 'GOOD',
  FINE: 'GOOD',
  NICE: 'GOOD',
  HAPPY: 'GOOD',
  CARE: 'LOVE',
  HALT: 'STOP',
  TRAVEL: 'GO',
  WALK: 'GO',
  HOUSE: 'HOME',
  HOTEL: 'HOME',
  ROOM: 'HOME',
  STAY: 'HOME',
  BUDDY: 'FRIEND',
  HOLD: 'WAIT',
  MOMENT: 'WAIT',
  KNOW: 'UNDERSTAND',
};

export function resolveCanonicalGloss(rawGloss: string): string | null {
  const normalized = String(rawGloss || '')
    .toUpperCase()
    .trim()
    .replace(/[^A-Z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');

  if (!normalized) return null;
  if (SIGN_DICTIONARY[normalized]) return normalized;
  if (GLOSS_SYNONYMS[normalized]) return GLOSS_SYNONYMS[normalized];
  return null;
}

/**
 * Expands a `SPELL:WORD` token into smooth sequential A–Z fingerspelling keyframes
 * with slight left-to-right hand progression so consecutive letters read clearly.
 */
export function expandFingerspellWord(
  word: string,
  baseId: string,
  nativeHint?: string
): SignKeyframe[] {
  const letters = String(word || '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 14)
    .split('');

  if (letters.length === 0) return [];

  return letters.map((letter, idx) => {
    const baseHand = FINGERSPELL_HANDSHAPES[letter] || FINGERSPELL_HANDSHAPES.A;
    // Slight horizontal lateral sweep across the signing box as the word progresses
    const stepOffset = (idx - (letters.length - 1) / 2) * 0.045;
    const isRepeatLetter = idx > 0 && letters[idx - 1] === letter;

    return {
      id: `${baseId}_fs_${idx}_${letter}`,
      gloss: `SPELL:${word.toUpperCase()}`,
      displayLabel: `${word.toUpperCase()} · "${letter}"`,
      nativeHint: nativeHint || `Fingerspelling "${word}" (${idx + 1}/${letters.length})`,
      durationMs: isRepeatLetter ? 560 : 520,
      holdRatio: 0.58,
      motionType: letter === 'J' || letter === 'Z' ? 'arc' : isRepeatLetter ? 'pulse' : 'static',
      motionAmplitude: letter === 'J' || letter === 'Z' ? 0.22 : 0.09,
      facialCue: `Fingerspelling letter "${letter}"`,
      isFingerspell: true,
      letter,
      pose: {
        rightArm: {
          ...baseHand,
          shoulderAbduct: clamp(baseHand.shoulderAbduct + stepOffset, 0.14, 0.72),
          fingers: [...baseHand.fingers] as [number, number, number, number, number],
        },
        leftArm: makeArm({
          shoulderPitch: 0.18,
          shoulderAbduct: 0.12,
          elbowFlex: 0.52,
        }),
        head: makeHead({
          headPitch: 0.02,
          headYaw: -0.05,
          eyebrows: 0.18,
          smile: 0.28,
        }),
      },
    };
  });
}

/**
 * Generates a natural deterministic pose for any custom gloss token not in our static dictionary
 * (used when Gemini generates custom poses or during offline local translation).
 */
export function buildKeyframeFromGloss(
  rawGloss: string,
  idx: number,
  overrides?: Partial<{
    displayLabel: string;
    nativeHint: string;
    durationMs: number;
    motionType: SignMotionType;
    motionAmplitude: number;
    facialCue: string;
    pose: Partial<{
      rightArm: Partial<ArmPose>;
      leftArm: Partial<ArmPose>;
      head: Partial<HeadFacePose>;
    }>;
  }>
): SignKeyframe[] {
  const trimmed = String(rawGloss || '').trim();
  if (!trimmed) return [];

  // Handle explicit SPELL:WORD tokens
  if (/^SPELL:/i.test(trimmed)) {
    const word = trimmed.replace(/^SPELL:/i, '').trim();
    return expandFingerspellWord(word, `kf_${idx}`, overrides?.nativeHint);
  }

  const canonical = resolveCanonicalGloss(trimmed);
  if (canonical && SIGN_DICTIONARY[canonical]) {
    const dict = SIGN_DICTIONARY[canonical];
    return [
      {
        id: `kf_${idx}_${canonical}`,
        gloss: canonical,
        displayLabel: overrides?.displayLabel || dict.displayLabel,
        nativeHint: overrides?.nativeHint,
        durationMs: clamp(Number(overrides?.durationMs || dict.durationMs), 550, 2200),
        holdRatio: dict.holdRatio ?? 0.5,
        motionType: overrides?.motionType || dict.motionType,
        motionAmplitude: clamp(Number(overrides?.motionAmplitude ?? dict.motionAmplitude), 0.05, 0.5),
        facialCue: overrides?.facialCue || dict.facialCue,
        pose: {
          rightArm: {
            ...dict.pose.rightArm,
            fingers: [...dict.pose.rightArm.fingers] as [number, number, number, number, number],
          },
          leftArm: {
            ...dict.pose.leftArm,
            fingers: [...dict.pose.leftArm.fingers] as [number, number, number, number, number],
          },
          head: { ...dict.pose.head },
        },
      },
    ];
  }

  // Single alphabet letter not in SIGN_DICTIONARY -> direct fingerspelling handshape
  if (/^[A-Za-z]$/.test(trimmed)) {
    return expandFingerspellWord(trimmed, `kf_${idx}`, overrides?.nativeHint);
  }

  // If Gemini supplied a bespoke articulated 3D pose for this sign, sanitize & use it directly!
  if (overrides?.pose && (overrides.pose.rightArm || overrides.pose.leftArm)) {
    return [
      {
        id: `kf_${idx}_${trimmed.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`,
        gloss: trimmed.toUpperCase().replace(/\s+/g, '_'),
        displayLabel: overrides.displayLabel || trimmed.replace(/_/g, ' '),
        nativeHint: overrides.nativeHint,
        durationMs: clamp(Number(overrides.durationMs || 1100), 600, 2200),
        holdRatio: 0.48,
        motionType: overrides.motionType || 'arc',
        motionAmplitude: clamp(Number(overrides.motionAmplitude ?? 0.22), 0.05, 0.45),
        facialCue: overrides.facialCue || 'Expressive signing posture',
        pose: {
          rightArm: sanitizeArmPose(overrides.pose.rightArm, SIGN_DICTIONARY.GOOD.pose.rightArm),
          leftArm: sanitizeArmPose(overrides.pose.leftArm, RELAXED_LEFT_ARM),
          head: sanitizeHeadPose(overrides.pose.head),
        },
      },
    ];
  }

  // Unknown proper noun / location word -> automatically fingerspell cleanly!
  const cleanLetters = trimmed.replace(/[^A-Za-z]/g, '');
  if (cleanLetters.length >= 2 && cleanLetters.length <= 12) {
    return expandFingerspellWord(cleanLetters, `kf_${idx}`, overrides?.nativeHint);
  }

  // Final graceful fallback gesture
  return [
    {
      id: `kf_${idx}_GESTURE`,
      gloss: trimmed.toUpperCase().replace(/\s+/g, '_'),
      displayLabel: overrides?.displayLabel || trimmed,
      nativeHint: overrides?.nativeHint,
      durationMs: 1050,
      holdRatio: 0.45,
      motionType: 'arc',
      motionAmplitude: 0.2,
      facialCue: 'Open communicative gesture',
      pose: SIGN_DICTIONARY.GOOD.pose,
    },
  ];
}

/**
 * Deterministic multilingual local fallback translator (works instantly even offline).
 */
const MULTILINGUAL_QUICK_MAP: Array<[RegExp, string]> = [
  [/வணக்கம்|vanakkam|ayubowan|ආයුබෝවන්/gi, 'hello'],
  [/நன்றி|nandri|ස්තූතියි|sthuthi/gi, 'thank you'],
  [/உதவி|udhavi|උදව්|udav/gi, 'help'],
  [/தயவுசெய்து|කරුණාකර|karunakara/gi, 'please'],
  [/எங்கே|enga|කොහෙද|koheda/gi, 'where'],
  [/எவ்வளவு|evvalavu|කීයද|kiyada/gi, 'how much'],
  [/மருத்துவர்|doctor|වෛද්‍යවරයා/gi, 'doctor'],
  [/மருத்துவமனை|hospital|රෝහල/gi, 'hospital'],
  [/தண்ணீர்|thanni|වතුර|wathura/gi, 'water'],
  [/உணவு|saapadu|කෑම|kaema/gi, 'food'],
  [/தேநீர்|tea|තේ/gi, 'tea'],
  [/பேருந்து நிலையம்|bus stand|bus halt|බස් නැවතුම/gi, 'bus station'],
  [/பேருந்து|බස්/gi, 'bus'],
  [/ரயில்|දුම්රිය/gi, 'train'],
  [/மன்னிக்கவும்|සමාවෙන්න/gi, 'sorry'],
  [/நல்ல|හොඳ/gi, 'good'],
  [/வவுனியா|vavuniya/gi, 'Vavuniya'],
  [/கொழும்பு|colombo/gi, 'Colombo'],
  [/கண்டி|kandy/gi, 'Kandy'],
  [/யாழ்ப்பாணம்|jaffna/gi, 'Jaffna'],
  [/காலி|galle/gi, 'Galle'],
];

const STOP_WORDS = new Set([
  'THE', 'A', 'AN', 'IS', 'ARE', 'AM', 'TO', 'OF', 'IN', 'ON', 'AT', 'FOR', 'DO', 'DOES', 'CAN', 'COULD', 'WOULD', 'THIS', 'THAT', 'IT', 'BE', 'WITH',
]);

export function translateLocallyToSignKeyframes(
  rawText: string,
  dialect: SignDialect = 'SLSL'
): SignTranslationResponse {
  const input = String(rawText || '').trim();
  let detectedLanguage = 'English';
  if (/[\u0B80-\u0BFF]/.test(input)) detectedLanguage = 'Tamil';
  else if (/[\u0D80-\u0DFF]/.test(input)) detectedLanguage = 'Sinhala';
  else if (/\b(vanakkam|enga|irukku|nandri|udhavi|evvalavu|thanni)\b/i.test(input)) detectedLanguage = 'Tanglish';
  else if (/\b(ayubowan|koheda|kiyada|sthuthi|wathura|karunakara)\b/i.test(input)) detectedLanguage = 'Singlish';

  let englishish = input;
  for (const [pattern, replacement] of MULTILINGUAL_QUICK_MAP) {
    englishish = englishish.replace(pattern, ` ${replacement} `);
  }

  // Collapse multi-word sign phrases first
  const phraseNormalized = englishish
    .replace(/\bgood\s+morning\b/gi, 'GOOD_MORNING')
    .replace(/\bthank\s+you\b/gi, 'THANK_YOU')
    .replace(/\bhow\s+much\b/gi, 'HOW_MUCH')
    .replace(/\bbus\s+(?:station|stand|stop|halt)\b/gi, 'BUS_STATION');

  const rawWords = phraseNormalized
    .split(/[^A-Za-z0-9_]+/)
    .map((w) => w.trim())
    .filter(Boolean);

  const glossSequence: string[] = [];
  const keyframes: SignKeyframe[] = [];

  // Reorder WH-questions toward the end (authentic Sign Language topic-comment syntax!)
  const whTokens: string[] = [];
  const bodyTokens: string[] = [];

  for (const word of rawWords) {
    const upper = word.toUpperCase();
    if (STOP_WORDS.has(upper)) continue;
    const canonical = resolveCanonicalGloss(upper);
    if (canonical && ['WHERE', 'WHAT', 'WHO', 'WHEN', 'HOW_MUCH'].includes(canonical)) {
      whTokens.push(canonical);
    } else if (canonical) {
      bodyTokens.push(canonical);
    } else if (/^[A-Za-z]{2,12}$/.test(word)) {
      bodyTokens.push(`SPELL:${upper}`);
    }
  }

  const orderedTokens = [...bodyTokens, ...whTokens].slice(0, 10);
  if (orderedTokens.length === 0) {
    orderedTokens.push('HELLO');
  }

  orderedTokens.forEach((tok, i) => {
    glossSequence.push(tok);
    keyframes.push(...buildKeyframeFromGloss(tok, i));
  });

  return {
    success: true,
    originalText: input,
    detectedLanguage,
    normalizedEnglish: englishish.replace(/\s+/g, ' ').trim() || input,
    signDialect: dialect,
    glossSequence,
    keyframes,
    notes: 'Translated using Findora local sign kinematics lexicon.',
    source: 'local_dictionary',
    modelUsed: null,
  };
}
