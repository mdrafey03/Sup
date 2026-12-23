import * as THREE from 'three'
import type { Muscle } from '@/lib/muscles'

/** The scanned figure: points on body parts, shared by the body scan and the moving figure. */

type Side = 'L' | 'R'
export type Bone = 'torso' | `${'upper' | 'fore' | 'thigh' | 'shin' | 'foot'}${Side}`

type Tag = (p: THREE.Vector3) => Muscle | null

interface Part {
  kind: 'e' | 'c'
  a: [number, number, number]
  b: [number, number, number]
  r: number
  n: number
  tag: Tag
  bone: Bone
}

const isBack = (p: THREE.Vector3) => p.z < -0.005
const none: Tag = () => null

function parts(): Part[] {
  const e = (c: [number, number, number], r: [number, number, number], n: number, tag: Tag, bone: Bone = 'torso'): Part => ({ kind: 'e', a: c, b: r, r: 0, n, tag, bone })
  const c = (a: [number, number, number], b: [number, number, number], r: number, n: number, tag: Tag, bone: Bone = 'torso'): Part => ({ kind: 'c', a, b, r, n, tag, bone })
  const list: Part[] = [
    e([0, 1.645, 0.005], [0.082, 0.104, 0.094], 1300, none),
    c([0, 1.5, -0.005], [0, 1.57, 0], 0.05, 320, none),
    e([0, 1.47, -0.03], [0.15, 0.05, 0.065], 900, () => 'upperBack'),
    e([0, 1.27, 0], [0.195, 0.175, 0.112], 3400, (p) => (isBack(p) ? (p.y > 1.36 ? 'upperBack' : 'lats') : p.y > 1.24 ? 'chest' : 'core')),
    e([0, 1.06, 0.012], [0.132, 0.135, 0.088], 2200, (p) => (isBack(p) ? 'lats' : 'core')),
    e([0, 0.92, 0], [0.148, 0.075, 0.1], 1100, (p) => (isBack(p) ? 'glutes' : 'core')),
  ]
  for (const s of [-1, 1] as const) {
    const side = s < 0 ? 'L' : 'R'
    list.push(
      e([0.078 * s, 1.33, 0.06], [0.088, 0.066, 0.055], 900, () => 'chest'),
      e([0.135 * s, 1.18, -0.03], [0.07, 0.13, 0.06], 1300, () => 'lats'),
      e([0.07 * s, 0.875, -0.055], [0.075, 0.07, 0.06], 700, () => 'glutes'),
      e([0.215 * s, 1.4, 0], [0.072, 0.066, 0.072], 1000, (p) => (p.z < -0.02 ? 'rearDelts' : p.z > 0.02 ? 'frontDelts' : 'sideDelts')),
      c([0.235 * s, 1.37, 0], [0.258 * s, 1.1, 0.008], 0.05, 1100, (p) => (isBack(p) ? 'triceps' : 'biceps'), `upper${side}`),
      e([0.245 * s, 1.225, 0.026], [0.04, 0.072, 0.04], 600, () => 'biceps', `upper${side}`),
      c([0.26 * s, 1.07, 0.01], [0.285 * s, 0.84, 0.045], 0.043, 1000, () => 'forearms', `fore${side}`),
      e([0.29 * s, 0.78, 0.055], [0.032, 0.05, 0.028], 260, none, `fore${side}`),
      e([0.085 * s, 0.66, 0.012], [0.078, 0.2, 0.078], 2300, (p) => (p.z > 0 ? 'quads' : 'hamstrings'), `thigh${side}`),
      c([0.088 * s, 0.47, 0], [0.092 * s, 0.07, -0.005], 0.036, 700, () => 'calves', `shin${side}`),
      e([0.09 * s, 0.3, -0.022], [0.05, 0.13, 0.054], 1200, () => 'calves', `shin${side}`),
      e([0.095 * s, 0.03, 0.035], [0.036, 0.022, 0.075], 300, none, `foot${side}`),
    )
  }
  return list
}

/** Points on every part, each tagged with its muscle and bone. Seeded, so the figure never jitters. */
export function sampleBody() {
  let seed = 7
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1
  const dir = () => {
    for (;;) {
      const v = new THREE.Vector3(rand(), rand(), rand())
      const l = v.lengthSq()
      if (l <= 1 && l > 0.01) return v.normalize()
    }
  }
  const pts: THREE.Vector3[] = []
  const tags: (Muscle | null)[] = []
  const bones: Bone[] = []
  for (const part of parts()) {
    if (part.kind === 'e') {
      const [cx, cy, cz] = part.a
      const [rx, ry, rz] = part.b
      for (let i = 0; i < part.n; i++) {
        const d = dir()
        const p = new THREE.Vector3(cx + d.x * rx, cy + d.y * ry, cz + d.z * rz)
        pts.push(p)
        tags.push(part.tag(p))
        bones.push(part.bone)
      }
    } else {
      const a = new THREE.Vector3(...part.a)
      const b = new THREE.Vector3(...part.b)
      const axis = b.clone().sub(a)
      const len = axis.length()
      axis.normalize()
      const u = axis.clone().cross(Math.abs(axis.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize()
      const w = axis.clone().cross(u).normalize()
      for (let i = 0; i < part.n; i++) {
        const t = (rand() + 1) / 2
        const ang = (rand() + 1) * Math.PI
        const r = part.r * (1 - 0.18 * t)
        const p = a.clone().add(axis.clone().multiplyScalar(t * len)).add(u.clone().multiplyScalar(Math.cos(ang) * r)).add(w.clone().multiplyScalar(Math.sin(ang) * r))
        pts.push(p)
        tags.push(part.tag(p))
        bones.push(part.bone)
      }
    }
  }
  // Most points sit on horizontal slices, like a body scanner.
  pts.forEach((p, i) => {
    if (i % 10 < 7) p.y = Math.round(p.y / 0.014) * 0.014
  })
  return { pts, tags, bones }
}

export const COLORS = [new THREE.Color('#5d7a68'), new THREE.Color('#8fb14a'), new THREE.Color('#d6ff7a')]
export const SIZES = [0.8, 0.95, 1.15]
