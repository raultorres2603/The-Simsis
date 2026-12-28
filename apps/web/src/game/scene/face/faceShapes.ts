/**
 * TASK-089: the shapes a face can take. Names follow ARKit, and `scripts/makehuman/face.json` says how
 * each one was made: shapes without a side move both at once.
 */
export const FACE_SHAPES = [
  'eyeBlinkLeft',
  'eyeBlinkRight',
  'eyeWide',
  'eyeSquint',
  'browInnerUp',
  'browDown',
  'browOuterUpLeft',
  'browOuterUpRight',
  'jawOpen',
  'mouthClose',
  'mouthFunnel',
  'mouthPucker',
  'mouthSmileLeft',
  'mouthSmileRight',
  'mouthFrown',
  'mouthPress',
  'mouthUpperUp',
  'mouthLowerDown',
  'cheekPuff',
] as const;

/**
 * The body files hold each movement as a share of this many centimetres (the unit of the bind pose), so
 * a shape at full strength has this influence.
 */
export const SHAPE_REACH = 4;

export type FaceShape = (typeof FACE_SHAPES)[number];
export type FaceWeights = Partial<Record<FaceShape, number>>;

/** Mouth positions of speech, named after the Oculus set that voice tools give. */
export const VISEMES = {
  sil: {},
  PP: { mouthPress: 0.7, mouthPucker: 0.15 },
  FF: { jawOpen: 0.06, mouthPress: 0.3, mouthUpperUp: 0.3 },
  TH: { jawOpen: 0.14, mouthLowerDown: 0.2 },
  DD: { jawOpen: 0.12, mouthLowerDown: 0.25, mouthUpperUp: 0.12 },
  kk: { jawOpen: 0.18, mouthLowerDown: 0.15 },
  CH: { jawOpen: 0.1, mouthFunnel: 0.45 },
  SS: { jawOpen: 0.05, mouthLowerDown: 0.3, mouthSmileLeft: 0.15, mouthSmileRight: 0.15 },
  nn: { jawOpen: 0.1, mouthLowerDown: 0.18 },
  RR: { jawOpen: 0.12, mouthPucker: 0.3 },
  aa: { jawOpen: 0.42, mouthLowerDown: 0.2, mouthUpperUp: 0.12 },
  E: { jawOpen: 0.22, mouthSmileLeft: 0.25, mouthSmileRight: 0.25, mouthLowerDown: 0.2 },
  I: { jawOpen: 0.14, mouthSmileLeft: 0.35, mouthSmileRight: 0.35 },
  O: { jawOpen: 0.3, mouthFunnel: 0.5 },
  U: { jawOpen: 0.14, mouthPucker: 0.65 },
} as const satisfies Record<string, FaceWeights>;

export type Viseme = keyof typeof VISEMES;

/** What the person feels or does; the controller moves on top of it. */
export const EXPRESSIONS = {
  neutral: {},
  friendly: { mouthSmileLeft: 0.3, mouthSmileRight: 0.27, eyeSquint: 0.08 },
  happy: { mouthSmileLeft: 0.62, mouthSmileRight: 0.58, eyeSquint: 0.3, browOuterUpLeft: 0.12 },
  laughing: {
    mouthSmileLeft: 0.75,
    mouthSmileRight: 0.75,
    jawOpen: 0.24,
    eyeSquint: 0.55,
    mouthUpperUp: 0.2,
  },
  unsure: { browInnerUp: 0.5, mouthFrown: 0.35, mouthPress: 0.2, browOuterUpRight: 0.2 },
  relieved: {
    browInnerUp: 0.35,
    jawOpen: 0.08,
    mouthFunnel: 0.15,
    eyeBlinkLeft: 0.25,
    eyeBlinkRight: 0.25,
  },
  effort: { jawOpen: 0.09, eyeSquint: 0.16, browDown: 0.16 },
  focused: { browDown: 0.24, eyeSquint: 0.12, mouthPress: 0.12 },
  asleep: { eyeBlinkLeft: 1, eyeBlinkRight: 1, jawOpen: 0.035 },
} as const satisfies Record<string, FaceWeights>;

export type Expression = keyof typeof EXPRESSIONS;
