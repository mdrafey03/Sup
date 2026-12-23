import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import type { Muscle, MuscleLevels } from '@/lib/muscles'
import { COLORS, sampleBody, SIZES } from '@/scenes/body'

/**
 * The body scan on Today: an athletic figure drawn as points on scanner slices, with each
 * muscle lit by how hard it was trained. Loaded on its own (three.js is large), only here.
 * Respects "reduce motion": one still frame, no sway or sweep.
 */

const BACK_MUSCLES: Muscle[] = ['lats', 'upperBack', 'rearDelts', 'triceps', 'glutes', 'hamstrings']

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

    const { pts, tags } = sampleBody()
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
