import * as THREE from 'three'
import { BAR_KG, platesFor } from '@/lib/gear'
import type { Hold, Move } from '@/lib/moves'
import { MUSCLES, type Muscle } from '@/lib/muscles'
import { COLORS, sampleBody, SIZES, type Bone } from './body'
import { empty, floor, mat, mesh, type SceneDef } from './engine'
import { PLATE_WIDTH, plateMaker } from './objects'

/**
 * The scanned figure doing the exercise. Each move is written as a few numbers (where the
 * hips, hands and feet are at the start and the end of a rep); the elbows and knees are
 * worked out from those, so every move uses the same body.
 */

export interface MoverProps {
  move: Move
  hold: Hold
  kg: number
  primary: Muscle[]
  secondary: Muscle[]
  /** Changing this starts the reps again. */
  reps: number
}

type V = [number, number, number]
interface Pose {
  /** Middle of the hips, and how far the back leans forward (degrees; -90 is lying on the back). */
  hip: V
  lean: number
  /** Right and left hand and ankle. One value is mirrored to both sides. */
  hand: V | [V, V]
  foot: V | [V, V]
  /** Which way the elbows and knees point. */
  elbow?: V
  knee?: V
  /** Toes pointing down, degrees. */
  toe?: number
  /** Where the bar is, when it isn't in the hands. */
  bar?: V
}
interface Moving {
  pose: (p: number, phase: number) => Pose
  /** Turn of the body towards the camera, degrees. */
  view: number
  /** Seconds for one rep. */
  tempo?: number
  /** Benches, seats and pads: centre, size, tilt. */
  props?: [V, V, number?][]
  /** Where a cable comes from. */
  from?: V
}

const rad = (d: number) => (d * Math.PI) / 180
const mix = (a: number, b: number, p: number) => a + (b - a) * p
const UPPER = 0.31
const FORE = 0.325
const THIGH = 0.412
const SHIN = 0.402

/** A point given on the upright body, moved with the hips and the lean. */
const onTorso = (hip: V, lean: number, [x, y, z]: V): V => {
  const c = Math.cos(rad(lean))
  const s = Math.sin(rad(lean))
  return [hip[0] + x, hip[1] + y * c - z * s, hip[2] + y * s + z * c]
}
const shoulderAt = (hip: V, lean: number) => onTorso(hip, lean, [0.215, 0.5, 0])
const plus = (a: V, x: number, y: number, z: number): V => [a[0] + x, a[1] + y, a[2] + z]

const STAND: V = [0.13, 0.07, 0]
const SEAT: [V, V, number?][] = [[[0, 0.38, -0.02], [0.36, 0.08, 0.42]], [[0, 0.17, -0.02], [0.08, 0.34, 0.08]]]
const BACKREST: [V, V, number?] = [[0, 0.82, -0.2], [0.3, 0.72, 0.07]]
const BENCH: [V, V, number?][] = [[[0, 0.36, -0.22], [0.3, 0.09, 1.15]], [[0, 0.16, -0.6], [0.3, 0.32, 0.07]], [[0, 0.16, 0.2], [0.3, 0.32, 0.07]]]
const SEATED: V = [0, 0.52, 0]
const SEATED_FEET: V = [0.17, 0.07, 0.42]
/** The forearm swinging round a fixed elbow: 0 hangs down, 90 points forward, 180 is up. */
const swing = (elbow: V, deg: number, x = 0): V => plus(elbow, x, -FORE * Math.cos(rad(deg)), FORE * Math.sin(rad(deg)))

const stride = (phase: number, len: number, lift: number): V => {
  const a = phase * Math.PI * 2
  return [0.08, 0.08 + Math.max(0, Math.sin(a)) * lift, -Math.cos(a) * len]
}

const MOVING: Record<Move, Moving> = {
  bench: {
    view: -58,
    props: BENCH,
    pose: (p) => ({ hip: [0, 0.51, 0.22], lean: -90, hand: [0.38, mix(0.7, 1.11, p), mix(-0.18, -0.27, p)], elbow: [1, -0.9, 0.35], foot: [0.27, 0.07, 0.6], knee: [0.2, 1, 0.3] }),
  },
  incline: {
    view: -58,
    props: [[[0, 0.36, 0.08], [0.3, 0.09, 0.36]], [[0, 0.66, -0.36], [0.3, 0.09, 0.84], 44], [[0, 0.16, 0.08], [0.3, 0.32, 0.07]]],
    pose: (p) => ({ hip: [0, 0.51, 0.08], lean: -46, hand: [0.36, mix(0.98, 1.4, p), mix(-0.13, -0.22, p)], elbow: [1, -0.8, 0.2], foot: [0.25, 0.07, 0.5], knee: [0.2, 1, 0.4] }),
  },
  pushup: {
    view: -68,
    pose: (p) => {
      const a = Math.asin((mix(0.27, 0.62, p) - 0.1) / 1.3)
      return { hip: [0, 0.1 + Math.sin(a) * 0.8, -0.75 + Math.cos(a) * 0.8], lean: 90 - (a * 180) / Math.PI, hand: [0.31, 0.06, 0.5], elbow: [0.8, 0.3, -1], foot: [0.09, 0.1, -0.75], knee: [0, -1, 0.2], toe: 62 }
    },
  },
  chestpress: {
    view: -52,
    props: [...SEAT, BACKREST],
    from: [0, 0.98, -0.42],
    pose: (p) => ({ hip: SEATED, lean: -4, hand: [mix(0.34, 0.24, p), 0.97, mix(0.2, 0.55, p)], elbow: [1, -0.25, -0.5], foot: SEATED_FEET, knee: [0.1, 1, 0.6] }),
  },
  fly: {
    view: -28,
    pose: (p) => {
      const a = rad(mix(8, 84, p))
      return { hip: [0, 0.88, 0], lean: 8, hand: [0.215 + Math.cos(a) * 0.58 - p * 0.2, mix(1.3, 1.22, p), 0.07 + Math.sin(a) * 0.55], elbow: [0.6, -0.3, -1], foot: [[0.12, 0.07, 0.16], [-0.12, 0.07, -0.14]], knee: [0, 0, 1] }
    },
  },
  benchfly: {
    view: -50,
    props: BENCH,
    pose: (p) => {
      const a = rad(mix(8, 80, p))
      return { hip: [0, 0.51, 0.22], lean: -90, hand: [0.215 + Math.cos(a) * 0.58 - p * 0.2, 0.53 + Math.sin(a) * 0.58, -0.27], elbow: [0.6, -1, 0.2], foot: [0.27, 0.07, 0.6], knee: [0.2, 1, 0.3] }
    },
  },
  ohp: { view: -32, pose: (p) => ({ hip: [0, 0.87, 0], lean: -3, hand: [0.31, mix(1.44, 1.94, p), mix(0.13, -0.01, p)], elbow: [0.5, -1, 0.35], foot: [0.16, 0.07, 0], knee: [0, 0, 1] }) },
  seatedpress: { view: -36, props: [...SEAT, BACKREST], pose: (p) => ({ hip: SEATED, lean: -4, hand: [mix(0.36, 0.26, p), mix(1.1, 1.58, p), mix(0.08, -0.02, p)], elbow: [0.8, -1, 0.2], foot: SEATED_FEET, knee: [0.1, 1, 0.6] }) },
  lateral: {
    view: -14,
    pose: (p) => {
      const a = rad(mix(8, 86, p))
      return { hip: [0, 0.88, 0], lean: 4, hand: [0.215 + Math.sin(a) * 0.61, 1.38 - Math.cos(a) * 0.61, 0.07], elbow: [0.2, -0.3, -1], foot: STAND, knee: [0, 0, 1] }
    },
  },
  front: {
    view: -62,
    pose: (p) => {
      const a = rad(mix(8, 88, p))
      return { hip: [0, 0.88, 0], lean: 0, hand: [0.2, 1.4 - Math.cos(a) * 0.61, Math.sin(a) * 0.61], elbow: [0.6, -0.6, -0.6], foot: STAND, knee: [0, 0, 1] }
    },
  },
  rearfly: {
    view: -26,
    pose: (p) => {
      const hip: V = [0, 0.82, -0.22]
      const sh = shoulderAt(hip, 66)
      const a = rad(mix(4, 82, p))
      return { hip, lean: 66, hand: plus(sh, Math.sin(a) * 0.59, -Math.cos(a) * 0.59, 0.03), elbow: [0.3, 0.6, -1], foot: STAND, knee: [0, 0, 1] }
    },
  },
  row: {
    view: -58,
    pose: (p) => {
      const hip: V = [0, 0.8, -0.24]
      const sh = shoulderAt(hip, 56)
      return { hip, lean: 56, hand: [mix(0.27, 0.29, p), mix(sh[1] - 0.6, sh[1] - 0.2, p), mix(sh[2] - 0.02, sh[2] - 0.2, p)], elbow: [0.35, 0.8, -1], foot: STAND, knee: [0, 0, 1] }
    },
  },
  seatedrow: {
    view: -62,
    props: SEAT,
    from: [0, 0.8, 1.15],
    pose: (p) => ({ hip: SEATED, lean: mix(16, -6, p), hand: [0.1, mix(0.86, 0.8, p), mix(0.68, 0.22, p)], elbow: [0.25, -0.4, -1], foot: [0.13, 0.22, 0.76], knee: [0, 1, 0.2] }),
  },
  pulldown: {
    view: -34,
    props: SEAT,
    from: [0, 2.15, 0.12],
    pose: (p) => ({ hip: SEATED, lean: -12, hand: [mix(0.42, 0.38, p), mix(1.55, 1.12, p), mix(0.02, 0.1, p)], elbow: [0.7, -1, -0.15], foot: SEATED_FEET, knee: [0.1, 1, 0.6] }),
  },
  pullup: {
    view: 150,
    props: [[[0, 2.0, 0], [1.3, 0.035, 0.035]]],
    pose: (p) => {
      const y = mix(0.92, 1.3, p)
      return { hip: [0, y, -0.02], lean: -6, hand: [0.36, 1.98, 0], elbow: [0.8, -1, 0], foot: [0.07, y - 0.7, -0.26], knee: [0, 0, 1], toe: 35 }
    },
  },
  curl: { view: -48, pose: (p) => ({ hip: [0, 0.88, 0], lean: 0, hand: swing([0.225, 1.07, 0.02], mix(12, 138, p), 0.01), elbow: [0.05, -0.4, -1], foot: STAND, knee: [0, 0, 1] }) },
  pushdown: {
    view: -58,
    from: [0, 2.0, 0.42],
    pose: (p) => ({ hip: [0, 0.87, 0], lean: 10, hand: swing([0.19, 1.07, 0.09], mix(112, 14, p), -0.05), elbow: [0.05, -0.4, -1], foot: STAND, knee: [0, 0, 1] }),
  },
  overhead: { view: -62, pose: (p) => ({ hip: [0, 0.88, 0], lean: 0, hand: swing([0.17, 1.69, 0.05], mix(292, 184, p), -0.1), elbow: [0.05, 1, 0.5], foot: STAND, knee: [0, 0, 1] }) },
  skull: {
    view: -60,
    props: BENCH,
    pose: (p) => ({ hip: [0, 0.51, 0.22], lean: -90, hand: swing([0.2, 0.82, -0.3], mix(278, 184, p), -0.02), elbow: [0.05, 1, 0.3], foot: [0.27, 0.07, 0.6], knee: [0.2, 1, 0.3] }),
  },
  squat: {
    view: -52,
    pose: (p) => {
      const hip: V = [0, mix(0.47, 0.87, p), mix(-0.27, -0.02, p)]
      const lean = mix(38, 5, p)
      const bar = onTorso(hip, lean, [0, 0.53, -0.115])
      return { hip, lean, bar, hand: plus(bar, 0.36, 0, 0), elbow: [0.3, -1, -0.5], foot: [0.19, 0.07, 0], knee: [0.35, 0, 1] }
    },
  },
  frontsquat: {
    view: -46,
    pose: (p) => {
      const hip: V = [0, mix(0.47, 0.87, p), mix(-0.23, 0, p)]
      const lean = mix(24, 2, p)
      const bar = onTorso(hip, lean, [0, 0.52, 0.15])
      return { hip, lean, bar, hand: plus(bar, 0.25, 0, 0), elbow: [0.3, -0.2, 1], foot: [0.19, 0.07, 0], knee: [0.35, 0, 1] }
    },
  },
  goblet: {
    view: -42,
    pose: (p) => {
      const hip: V = [0, mix(0.47, 0.87, p), mix(-0.23, 0, p)]
      const lean = mix(26, 2, p)
      return { hip, lean, bar: onTorso(hip, lean, [0, 0.38, 0.23]), hand: onTorso(hip, lean, [0.05, 0.4, 0.23]), elbow: [0.4, -1, 0], foot: [0.2, 0.07, 0], knee: [0.4, 0, 1] }
    },
  },
  hinge: {
    view: -60,
    pose: (p) => {
      const hip: V = [0, mix(0.68, 0.87, p), mix(-0.32, 0, p)]
      const lean = mix(64, 0, p)
      const sh = shoulderAt(hip, lean)
      return { hip, lean, hand: [0.27, sh[1] - 0.61, mix(sh[2] - 0.03, 0.09, p)], elbow: [0.1, 0, -1], foot: [0.13, 0.07, 0], knee: [0, 0, 1] }
    },
  },
  lunge: {
    view: -62,
    pose: (p) => {
      const hip: V = [0, mix(0.52, 0.82, p), 0]
      return { hip, lean: 6, hand: [0.27, hip[1] - 0.09, 0.05], elbow: [0.1, 0, -1], foot: [[0.11, 0.07, 0.36], [-0.11, 0.13, -0.42]], knee: [0, 0, 1] }
    },
  },
  legpress: {
    view: -66,
    props: [[[0, 0.26, -0.02], [0.4, 0.09, 0.42]], [[0, 0.52, -0.42], [0.4, 0.09, 0.78], 38]],
    pose: (p) => {
      const d = mix(0.45, 0.76, p)
      return { hip: [0, 0.42, 0], lean: -52, bar: [0, 0.42 + d * 0.72 + 0.03, d * 0.72 + 0.05], hand: [0.25, 0.36, 0.02], elbow: [0.4, 0, -1], foot: [0.15, 0.42 + d * 0.72, d * 0.72], knee: [0.25, 1, -0.4], toe: -45 }
    },
  },
  legext: {
    view: -64,
    props: [...SEAT.slice(0, 1), [[0, 0.18, -0.02], [0.1, 0.34, 0.1]], BACKREST],
    pose: (p) => ({ hip: SEATED, lean: -8, hand: [0.26, 0.44, 0], elbow: [0.3, 0, -1], foot: [0.1, 0.55 - Math.cos(rad(mix(8, 84, p))) * 0.4, 0.4 + Math.sin(rad(mix(8, 84, p))) * 0.4], knee: [0, 1, 0.3], toe: mix(0, -50, p) }),
  },
  legcurl: {
    view: -64,
    props: [...SEAT.slice(0, 1), [[0, 0.18, -0.02], [0.1, 0.34, 0.1]], BACKREST],
    pose: (p) => ({ hip: SEATED, lean: -8, hand: [0.26, 0.44, 0], elbow: [0.3, 0, -1], foot: [0.1, 0.55 - Math.cos(rad(mix(72, -28, p))) * 0.4, 0.4 + Math.sin(rad(mix(72, -28, p))) * 0.4], knee: [0, 1, 0.3], toe: mix(-40, 20, p) }),
  },
  thrust: {
    view: -64,
    props: [[[0, 0.2, -0.62], [0.9, 0.38, 0.3]]],
    pose: (p) => {
      const b = rad(mix(32, -2, p))
      const hip: V = [0, 0.48 - Math.sin(b) * 0.5, -0.56 + Math.cos(b) * 0.5]
      return { hip, lean: -(90 - (b * 180) / Math.PI), bar: plus(hip, 0, 0.13, 0.02), hand: plus(hip, 0.33, 0.13, 0.02), elbow: [0.4, 0, -1], foot: [0.16, 0.07, 0.42], knee: [0.15, 1, 0.2] }
    },
  },
  calf: { view: -60, tempo: 2.2, pose: (p) => ({ hip: [0, mix(0.87, 0.95, p), 0], lean: 0, hand: [0.27, mix(0.76, 0.84, p), 0.05], elbow: [0.1, 0, -1], foot: [0.1, mix(0.07, 0.15, p), 0], knee: [0, 0, 1], toe: mix(0, 38, p) }) },
  crunch: {
    view: -62,
    pose: (p) => {
      const hip: V = [0, 0.12, -0.05]
      const lean = mix(-88, -42, p)
      return { hip, lean, hand: onTorso(hip, lean, [0.11, 0.73, -0.03]), elbow: [1, 0.3, 0.3], foot: [0.12, 0.07, 0.5], knee: [0, 1, 0] }
    },
  },
  legraise: {
    view: -60,
    props: [[[0, 2.0, 0], [1.1, 0.035, 0.035]]],
    pose: (p) => {
      const a = rad(mix(0, 88, p))
      return { hip: [0, 0.9, -0.04], lean: 0, hand: [0.3, 1.98, 0], elbow: [0.5, 0, -1], foot: [0.07, 0.9 - Math.cos(a) * 0.79, -0.04 + Math.sin(a) * 0.79], knee: [0, 1, 1], toe: 30 }
    },
  },
  plank: {
    view: -68,
    tempo: 5,
    pose: (p) => {
      const a = Math.asin((mix(0.36, 0.38, p) - 0.1) / 1.3)
      return { hip: [0, 0.1 + Math.sin(a) * 0.8, -0.75 + Math.cos(a) * 0.8], lean: 90 - (a * 180) / Math.PI, hand: [0.13, 0.06, 0.82], elbow: [0.1, -1, -0.2], foot: [0.09, 0.1, -0.75], knee: [0, -1, 0.2], toe: 62 }
    },
  },
  dip: {
    view: -56,
    props: [[[0.33, 0.95, 0], [0.04, 0.04, 0.7]], [[-0.33, 0.95, 0], [0.04, 0.04, 0.7]]],
    pose: (p) => {
      const y = mix(0.76, 1.08, p)
      return { hip: [0, y, -0.06], lean: 16, hand: [0.32, 0.98, 0.03], elbow: [0.2, 0.3, -1], foot: [0.07, y - 0.62, -0.34], knee: [0, 0, 1], toe: 35 }
    },
  },
  shrug: { view: -30, tempo: 2.4, pose: (p) => ({ hip: [0, 0.88, 0], lean: 0, hand: [0.29, mix(0.77, 0.85, p), 0.04], elbow: [0.5, 0, -1], foot: STAND, knee: [0, 0, 1] }) },
  run: {
    view: -64,
    tempo: 0.72,
    pose: (_, t) => {
      const leg = (o: number): V => {
        const [x, y, z] = stride(t + o, 0.36, 0.34)
        return [o ? -x : x, y, z - Math.max(0, Math.sin((t + o) * Math.PI * 2)) * 0.12]
      }
      const arm = (o: number): V => {
        const k = Math.cos((t + o) * Math.PI * 2)
        return [o ? -0.2 : 0.2, 1.1 + k * 0.13, 0.13 + k * 0.24]
      }
      return { hip: [0, 0.83 + Math.abs(Math.sin(t * Math.PI * 2)) * 0.04, 0], lean: 11, hand: [arm(0), arm(0.5)], elbow: [0.2, -0.3, -1], foot: [leg(0), leg(0.5)], knee: [0, 0.1, 1], toe: 14 }
    },
  },
  walk: {
    view: -64,
    tempo: 1.15,
    pose: (_, t) => {
      const leg = (o: number): V => {
        const [x, y, z] = stride(t + o, 0.24, 0.1)
        return [o ? -x : x, y, z]
      }
      const arm = (o: number): V => {
        const k = Math.cos((t + o) * Math.PI * 2)
        return [o ? -0.26 : 0.26, 0.83 + Math.abs(k) * 0.04, 0.05 + k * 0.2]
      }
      return { hip: [0, 0.86, 0], lean: 4, hand: [arm(0), arm(0.5)], elbow: [0.1, 0, -1], foot: [leg(0), leg(0.5)], knee: [0, 0, 1] }
    },
  },
  cycle: {
    view: -64,
    tempo: 1,
    props: [[[0, 0.84, -0.14], [0.16, 0.06, 0.26]], [[0, 0.52, -0.14], [0.05, 0.6, 0.05]], [[0, 0.78, 0.52], [0.05, 0.62, 0.05]], [[0, 1.08, 0.52], [0.46, 0.035, 0.035]], [[0, 0.26, 0.2], [0.05, 0.05, 0.85]]],
    pose: (_, t) => {
      const foot = (o: number): V => [o ? -0.11 : 0.11, 0.34 + Math.sin(-(t + o) * Math.PI * 2) * 0.16, 0.14 + Math.cos((t + o) * Math.PI * 2) * 0.16]
      return { hip: [0, 0.96, -0.12], lean: 34, hand: [0.2, 1.11, 0.52], elbow: [0.4, -1, 0], foot: [foot(0), foot(0.5)], knee: [0, 0.4, 1] }
    },
  },
  // Recovery: a slow seated stretch.
  rest: {
    view: -58,
    tempo: 7,
    pose: (p) => ({ hip: [0, 0.12, -0.35], lean: mix(12, 48, p), hand: [0.13, mix(0.36, 0.22, p), mix(0.18, 0.36, p)], elbow: [0.6, 0.2, -0.6], foot: [0.1, 0.1, 0.44], knee: [0, 1, 0], toe: -70 }),
  },
}

/** The bend between two points: where the elbow or knee goes. */
function bend(a: THREE.Vector3, b: THREE.Vector3, l1: number, l2: number, pole: V, side: number, out: THREE.Vector3) {
  const d = b.clone().sub(a)
  const reach = (l1 + l2) * 0.999
  if (d.length() > reach) b.copy(a).add(d.setLength(reach))
  const len = Math.max(0.05, d.length())
  const dir = d.clone().normalize()
  const along = (l1 * l1 - l2 * l2 + len * len) / (2 * len)
  const off = Math.sqrt(Math.max(0, l1 * l1 - along * along))
  const p = new THREE.Vector3(pole[0] * side, pole[1], pole[2])
  p.addScaledVector(dir, -p.dot(dir)).normalize()
  return out.copy(a).addScaledVector(dir, along).addScaledVector(p, off)
}

/** Where each bone starts and points on the standing figure. */
const RIGHT = {
  upper: { from: [0.225, 1.4, 0], to: [0.258, 1.09, 0.008] },
  fore: { from: [0.258, 1.09, 0.008], to: [0.29, 0.77, 0.055] },
  thigh: { from: [0.085, 0.88, 0], to: [0.088, 0.47, 0] },
  shin: { from: [0.088, 0.47, 0], to: [0.092, 0.07, 0] },
} as const

const REPS = 10
/** Brightness of a resting, a helping and a working muscle. */
const GLOW = [1.3, 1.3, 0.95]
const LOW = new Set<Move>(['bench', 'benchfly', 'incline', 'pushup', 'skull', 'legpress', 'thrust', 'crunch', 'plank', 'rest'])

export const mover: SceneDef<MoverProps> = {
  camera: [0, 1.5, 5.2],
  look: [0, 0.93, 0],
  fit: 0.92,
  build(rig) {
    const stage = new THREE.Group()
    floor(stage, 0, 0.45)
    const gear = new THREE.Group()
    const seat = new THREE.Group()
    rig.add(stage)
    stage.add(gear, seat)
    const steel = mat('#c9cfcc', 0.25, 1)
    const pad = mat('#1d2b24', 0.75)

    // The body: one cloud of points per bone, each around its own joint.
    const { pts, tags, bones } = sampleBody()
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
      uniforms: { uPix: { value: Math.min(window.devicePixelRatio, 2) } },
      vertexShader: `attribute float size; varying vec3 vC; uniform float uPix;
        void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0);
          gl_PointSize = size * 2.5 * uPix * (4.4 / -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vC;
        void main(){ float r = length(gl_PointCoord - 0.5); if(r > 0.5) discard; gl_FragColor = vec4(vC, smoothstep(0.5, 0.0, r) * 0.7); }`,
    })
    interface Limb {
      group: THREE.Group
      rest: THREE.Vector3
      colour: THREE.BufferAttribute
      size: THREE.BufferAttribute
      tags: (Muscle | null)[]
    }
    const limbs = {} as Record<Bone, Limb>
    for (const bone of new Set(bones)) {
      const side = bone.endsWith('L') ? -1 : 1
      const kind = bone.slice(0, -1) as keyof typeof RIGHT
      const joint = bone === 'torso' ? new THREE.Vector3(0, 0.9, 0) : bone.startsWith('foot') ? new THREE.Vector3(0.092 * side, 0.07, 0) : new THREE.Vector3(RIGHT[kind].from[0] * side, RIGHT[kind].from[1], RIGHT[kind].from[2])
      const end = RIGHT[kind]?.to
      const mine = pts.map((_, i) => i).filter((i) => bones[i] === bone)
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(mine.flatMap((i) => pts[i].clone().sub(joint).toArray())), 3))
      const colour = new THREE.BufferAttribute(new Float32Array(mine.length * 3), 3)
      const size = new THREE.BufferAttribute(new Float32Array(mine.length), 1)
      geo.setAttribute('color', colour)
      geo.setAttribute('size', size)
      const cloud = new THREE.Points(geo, material)
      cloud.frustumCulled = false
      cloud.renderOrder = 2
      const group = new THREE.Group()
      group.add(cloud)
      stage.add(group)
      limbs[bone] = { group, colour, size, tags: mine.map((i) => tags[i]), rest: end ? new THREE.Vector3(end[0] * side, end[1], end[2]).sub(joint).normalize() : new THREE.Vector3(0, 1, 0) }
    }

    const light = (primary: Muscle[], secondary: Muscle[]) => {
      const level = new Map(MUSCLES.map((m) => [m, primary.includes(m) ? 2 : secondary.includes(m) ? 1 : 0]))
      for (const limb of Object.values(limbs)) {
        limb.tags.forEach((tag, i) => {
          const l = tag ? (level.get(tag) ?? 0) : 0
          // Quieter than the standing scan, so the working muscles stand out while moving.
          const k = GLOW[l]
          limb.colour.setXYZ(i, COLORS[l].r * k, COLORS[l].g * k, COLORS[l].b * k)
          limb.size.setX(i, SIZES[l])
        })
        limb.colour.needsUpdate = limb.size.needsUpdate = true
      }
    }

    const rod = (r: number, l: number, x = 0, m: THREE.Material = steel) => {
      const c = mesh(new THREE.CylinderGeometry(r, r, l, 20), m, x)
      c.rotation.z = Math.PI / 2
      return c
    }
    const plate = plateMaker()
    const bar = (kg: number) => {
      const g = new THREE.Group()
      g.add(rod(0.014, 1.5))
      for (const s of [1, -1]) g.add(rod(0.024, 0.28, s * 0.62), rod(0.036, 0.02, s * 0.475))
      let x = 0.49
      for (const k of platesFor(kg).side) {
        const w = PLATE_WIDTH(k) * 0.21
        for (const s of [1, -1]) {
          const p = plate(k)
          p.scale.setScalar(0.21)
          p.position.x = s * (x + w / 2)
          g.add(p)
        }
        x += w + 0.003
      }
      return g
    }
    const dumbbell = (kg: number, along: 'x' | 'z') => {
      const g = new THREE.Group()
      const size = 0.05 + Math.min(1, kg / 45) * 0.05
      const rubber = mat('#39453e', 0.55)
      g.add(rod(0.015, 0.16))
      for (const s of [1, -1]) {
        const head = mesh(new THREE.CylinderGeometry(size, size, size * 1.3, 6), rubber, s * (0.065 + size * 0.65))
        head.rotation.z = Math.PI / 2
        g.add(head)
      }
      if (along === 'z') g.rotation.y = Math.PI / 2
      return g
    }

    let key = ''
    let lit = ''
    let started = -1
    let done = REPS
    let phase = 0
    let held: { hands: THREE.Object3D[]; bar: THREE.Object3D | null; cable: THREE.Line | null } = { hands: [], bar: null, cable: null }

    const equip = ({ move, hold, kg }: MoverProps) => {
      empty(gear)
      empty(seat)
      held = { hands: [], bar: null, cable: null }
      const def = MOVING[move]
      for (const [at, size, tilt] of def.props ?? []) {
        const thin = Math.min(size[0], size[1], size[2]) <= 0.05
        const b = mesh(new THREE.BoxGeometry(...size), thin ? steel.clone() : pad.clone(), ...at)
        b.rotation.x = rad(tilt ?? 0)
        seat.add(b)
      }
      if (move === 'legpress') {
        held.bar = mesh(new THREE.BoxGeometry(0.56, 0.5, 0.05), mat('#33473c', 0.5, 0.3))
        held.bar.rotation.x = rad(-45)
      } else if (move === 'goblet') {
        held.bar = dumbbell(Math.max(kg, 10), 'x')
        held.bar.rotation.z = Math.PI / 2
      } else if (hold === 'barbell') held.bar = bar(Math.max(kg, BAR_KG))
      else if (hold === 'cable') held.bar = rod(0.014, move === 'pulldown' ? 1 : 0.4)
      else if (hold === 'dumbbell') held.hands = [0, 1].map(() => dumbbell(kg || 10, ['curl', 'shrug', 'lunge', 'hinge', 'row', 'calf'].includes(move) ? 'z' : 'x'))
      if (hold === 'cable' && ['fly', 'lateral', 'rearfly', 'front'].includes(move)) held.bar = null
      if (held.bar) gear.add(held.bar)
      for (const h of held.hands) gear.add(h)
      if (def.from && held.bar) {
        held.cable = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...def.from), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: '#9fb0a6' }))
        held.cable.frustumCulled = false
        gear.add(held.cable)
      }
      stage.rotation.y = rad(def.view)
      // Moves close to the floor come nearer and sit in the middle of the picture.
      const low = LOW.has(move)
      const high = move === 'pullup' || move === 'legraise'
      stage.scale.setScalar(low ? 1.5 : high ? 1.04 : 1.24)
      stage.position.y = low ? 0.18 : high ? -0.08 : -0.2
    }

    const a = new THREE.Vector3()
    const m = new THREE.Vector3()
    const b = new THREE.Vector3()
    const dir = new THREE.Vector3()
    const aim = (bone: Bone, from: THREE.Vector3, to: THREE.Vector3) => {
      const { group, rest } = limbs[bone]
      group.position.copy(from)
      group.quaternion.setFromUnitVectors(rest, dir.copy(to).sub(from).normalize())
    }
    const place = (def: Moving, p: number, t: number) => {
      const pose = def.pose(p, t)
      limbs.torso.group.position.set(...pose.hip)
      limbs.torso.group.rotation.x = rad(pose.lean)
      const pair = (v: V | [V, V]): [V, V] => (Array.isArray(v[0]) ? (v as [V, V]) : [v as V, [-(v as V)[0], (v as V)[1], (v as V)[2]]])
      const hands = pair(pose.hand)
      const feet = pair(pose.foot)
      ;(['R', 'L'] as const).forEach((side, i) => {
        const s = i ? -1 : 1
        const shoulder = shoulderAt(pose.hip, pose.lean)
        a.set(shoulder[0] * s, shoulder[1], shoulder[2])
        b.set(...hands[i])
        bend(a, b, UPPER, FORE, pose.elbow ?? [0, 0, -1], s, m)
        aim(`upper${side}`, a, m)
        aim(`fore${side}`, m, b)
        held.hands[i]?.position.copy(b)
        const hip = onTorso(pose.hip, pose.lean, [0.085 * s, -0.02, 0])
        a.set(...hip)
        b.set(...feet[i])
        bend(a, b, THIGH, SHIN, pose.knee ?? [0, 0, 1], s, m)
        aim(`thigh${side}`, a, m)
        aim(`shin${side}`, m, b)
        limbs[`foot${side}`].group.position.copy(b)
        limbs[`foot${side}`].group.rotation.x = rad(pose.toe ?? 0)
      })
      if (held.bar) {
        const mid: V = pose.bar ?? [0, (hands[0][1] + hands[1][1]) / 2, (hands[0][2] + hands[1][2]) / 2]
        held.bar.position.set(...mid)
        held.cable?.geometry.attributes.position.setXYZ(1, ...mid)
        if (held.cable) held.cable.geometry.attributes.position.needsUpdate = true
      }
    }

    return ({ props, dt, still, wake }) => {
      const next = `${props.move}:${props.hold}:${props.kg}`
      if (next !== key) {
        if (key.split(':')[0] !== props.move) phase = 0
        key = next
        equip(props)
        done = 0
      }
      const colours = props.primary.join() + '/' + props.secondary.join()
      if (colours !== lit) {
        lit = colours
        light(props.primary, props.secondary)
      }
      if (props.reps !== started) {
        started = props.reps
        done = 0
      }
      const def = MOVING[props.move]
      // A set of ten, then a rest: the figure never drains the phone while you do yours.
      const limit = def.tempo && def.tempo < 1.2 ? REPS * 3 : REPS
      if (!still && done < limit) {
        const before = Math.floor(phase)
        phase += dt / (def.tempo ?? 3.2)
        if (Math.floor(phase) > before) done++
        wake()
      }
      const t = still ? 0.2 : phase % 1
      place(def, still ? 0.55 : (1 - Math.cos(t * Math.PI * 2)) / 2, t)
    }
  },
}
