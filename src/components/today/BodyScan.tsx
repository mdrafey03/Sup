import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import type { Muscle, MuscleLevels } from '@/lib/muscles'

/**
 * The body scan on Today: an athletic figure drawn as points on scanner slices, with each
 * muscle lit by how hard it was trained. Loaded on its own (three.js is large), only here.
 * Respects "reduce motion": one still frame, no sway or sweep.
 */

const BACK_MUSCLES: Muscle[] = ['lats', 'upperBack', 'rearDelts', 'triceps', 'glutes', 'hamstrings']

type Tag = (p: THREE.Vector3) => Muscle | null

interface Part {
  kind: 'e' | 'c'
  a: [number, number, number]
  b: [number, number, number]
  r: number
  n: number
  tag: Tag
}

const isBack = (p: THREE.Vector3) => p.z < -0.005
const none: Tag = () => null

function parts(): Part[] {
  const e = (c: [number, number, number], r: [number, number, number], n: number, tag: Tag): Part => ({ kind: 'e', a: c, b: r, r: 0, n, tag })
  const c = (a: [number, number, number], b: [number, number, number], r: number, n: number, tag: Tag): Part => ({ kind: 'c', a, b, r, n, tag })
  const list: Part[] = [
    e([0, 1.645, 0.005], [0.082, 0.104, 0.094], 1300, none),
    c([0, 1.5, -0.005], [0, 1.57, 0], 0.05, 320, none),
    e([0, 1.47, -0.03], [0.15, 0.05, 0.065], 900, () => 'upperBack'),
    e([0, 1.27, 0], [0.195, 0.175, 0.112], 3400, (p) => (isBack(p) ? (p.y > 1.36 ? 'upperBack' : 'lats') : p.y > 1.24 ? 'chest' : 'core')),
    e([0, 1.06, 0.012], [0.132, 0.135, 0.088], 2200, (p) => (isBack(p) ? 'lats' : 'core')),
    e([0, 0.92, 0], [0.148, 0.075, 0.1], 1100, (p) => (isBack(p) ? 'glutes' : 'core')),
  ]
  for (const s of [-1, 1]) {
    list.push(
      e([0.078 * s, 1.33, 0.06], [0.088, 0.066, 0.055], 900, () => 'chest'),
      e([0.135 * s, 1.18, -0.03], [0.07, 0.13, 0.06], 1300, () => 'lats'),
      e([0.07 * s, 0.875, -0.055], [0.075, 0.07, 0.06], 700, () => 'glutes'),
      e([0.215 * s, 1.4, 0], [0.072, 0.066, 0.072], 1000, (p) => (p.z < -0.02 ? 'rearDelts' : p.z > 0.02 ? 'frontDelts' : 'sideDelts')),
      c([0.235 * s, 1.37, 0], [0.258 * s, 1.1, 0.008], 0.05, 1100, (p) => (isBack(p) ? 'triceps' : 'biceps')),
      e([0.245 * s, 1.225, 0.026], [0.04, 0.072, 0.04], 600, () => 'biceps'),
      c([0.26 * s, 1.07, 0.01], [0.285 * s, 0.84, 0.045], 0.043, 1000, () => 'forearms'),
      e([0.29 * s, 0.78, 0.055], [0.032, 0.05, 0.028], 260, none),
      e([0.085 * s, 0.66, 0.012], [0.078, 0.2, 0.078], 2300, (p) => (p.z > 0 ? 'quads' : 'hamstrings')),
      c([0.088 * s, 0.47, 0], [0.092 * s, 0.07, -0.005], 0.036, 700, () => 'calves'),
      e([0.09 * s, 0.3, -0.022], [0.05, 0.13, 0.054], 1200, () => 'calves'),
      e([0.095 * s, 0.03, 0.035], [0.036, 0.022, 0.075], 300, none),
    )
  }
  return list
}

/** Points on every part, each tagged with its muscle. Seeded, so the figure never jitters. */
function sample() {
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
  for (const part of parts()) {
    if (part.kind === 'e') {
      const [cx, cy, cz] = part.a
      const [rx, ry, rz] = part.b
      for (let i = 0; i < part.n; i++) {
        const d = dir()
        const p = new THREE.Vector3(cx + d.x * rx, cy + d.y * ry, cz + d.z * rz)
        pts.push(p)
        tags.push(part.tag(p))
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
      }
    }
  }
  // Most points sit on horizontal slices, like a body scanner.
  pts.forEach((p, i) => {
    if (i % 10 < 7) p.y = Math.round(p.y / 0.014) * 0.014
  })
  return { pts, tags }
}

const COLORS = [new THREE.Color('#5d7a68'), new THREE.Color('#8fb14a'), new THREE.Color('#d6ff7a')]
const SIZES = [0.8, 0.95, 1.15]

export default function BodyScan({ levels, className }: { levels: MuscleLevels; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50)
    camera.position.set(0, 0.95, 3.85)
    camera.lookAt(0, 0.92, 0)

    const { pts, tags } = sample()
    const pos = new Float32Array(pts.length * 3)
    const col = new Float32Array(pts.length * 3)
    const size = new Float32Array(pts.length)
    pts.forEach((p, i) => {
      const level = tags[i] ? levels[tags[i]!] : 0
      pos.set([p.x, p.y, p.z], i * 3)
      const c = COLORS[level]
      col.set([c.r, c.g, c.b], i * 3)
      size[i] = SIZES[level]
    })
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    geo.setAttribute('size', new THREE.BufferAttribute(size, 1))
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
      uniforms: { uScan: { value: -1 }, uPix: { value: renderer.getPixelRatio() } },
      vertexShader: `attribute float size; varying vec3 vC; varying float vS; uniform float uScan; uniform float uPix;
        void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0);
          float band = smoothstep(0.06, 0.0, abs(position.y - uScan)); vS = band;
          gl_PointSize = (size * (2.2 + band * 0.9)) * uPix * (3.6 / -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vC; varying float vS;
        void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d); if(r > 0.5) discard;
          float a = smoothstep(0.5, 0.0, r); gl_FragColor = vec4(vC + vS * 0.12, a * (0.6 + vS * 0.15)); }`,
    })
    const rig = new THREE.Group()
    rig.add(new THREE.Points(geo, mat))
    scene.add(rig)

    const ring = (r: number, y: number, tilt: number, opacity: number) => {
      const g = new THREE.BufferGeometry().setFromPoints(
        Array.from({ length: 181 }, (_, i) => {
          const a = (i / 180) * Math.PI * 2
          return new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)
        }),
      )
      const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: '#8fd0a4', transparent: true, opacity }))
      line.position.y = y
      line.rotation.x = tilt
      scene.add(line)
      return line
    }
    const r1 = ring(0.62, 0.95, 0.18, 0.28)
    const r2 = ring(0.9, 0.95, -0.42, 0.12)
    ring(0.42, 0, 0, 0.35)
    const sweep = ring(0.36, 0.9, 0, reduced ? 0 : 0.5)

    // Face the side that worked harder: the back on pull and leg days, the front otherwise.
    const backScore = BACK_MUSCLES.reduce((n, m) => n + levels[m], 0)
    const frontScore = (Object.keys(levels) as Muscle[]).filter((m) => !BACK_MUSCLES.includes(m)).reduce((n, m) => n + levels[m], 0)
    const base = backScore > frontScore ? Math.PI : 0

    // Pointer state lives in one object, so the handlers can update it after render.
    const pointer = { drag: null as number | null, offset: 0, frame: 0 }
    const down = (e: PointerEvent) => {
      pointer.drag = e.clientX
      canvas.setPointerCapture(e.pointerId)
    }
    const move = (e: PointerEvent) => {
      if (pointer.drag === null) return
      pointer.offset += (e.clientX - pointer.drag) * 0.01
      pointer.drag = e.clientX
      if (reduced) draw(0)
    }
    const up = () => {
      pointer.drag = null
    }
    canvas.addEventListener('pointerdown', down)
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerup', up)

    const resize = () => {
      const box = canvas.getBoundingClientRect()
      if (!box.width || !box.height) return
      renderer.setSize(box.width, box.height, false)
      camera.aspect = box.width / box.height
      camera.updateProjectionMatrix()
    }
    const observer = new ResizeObserver(() => {
      resize()
      if (reduced) draw(0)
    })
    observer.observe(canvas)
    resize()

    function draw(t: number) {
      rig.rotation.y = base + (reduced ? 0 : Math.sin(t * 0.35) * 0.7) + pointer.offset
      r1.rotation.z = t * 0.15
      r2.rotation.z = -t * 0.1
      const y = reduced ? -1 : 0.05 + ((Math.sin(t * 0.6) + 1) / 2) * 1.65
      mat.uniforms.uScan.value = y
      sweep.position.y = y
      renderer.render(scene, camera)
    }

    const t0 = performance.now()
    const loop = () => {
      draw((performance.now() - t0) / 1000)
      pointer.frame = requestAnimationFrame(loop)
    }
    if (reduced) draw(0)
    else pointer.frame = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(pointer.frame)
      observer.disconnect()
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up)
      geo.dispose()
      mat.dispose()
      renderer.dispose()
    }
  }, [levels])

  return <canvas ref={ref} className={className} aria-label="Body scan: muscles trained, brighter means harder" role="img" />
}
