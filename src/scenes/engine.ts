import * as THREE from 'three'

/**
 * The small stage every 3D object in the app stands on: light, camera, drag to turn, and a
 * loop that only runs while something is moving, so it never drains a phone in the gym.
 * With "reduce motion" on, objects jump straight to their final state.
 */

export interface Frame<P> {
  props: P
  /** Seconds since the last frame, capped so a paused tab never jumps. */
  dt: number
  /** Milliseconds, from the page clock. */
  now: number
  still: boolean
  /** Keeps the loop running a little longer; call it while something is still moving. */
  wake: (ms?: number) => void
}

export interface SceneDef<P> {
  camera: [number, number, number]
  look: [number, number, number]
  /** Narrowest width-to-height ratio the object fits in; narrower stages move the camera back. */
  fit: number
  build: (rig: THREE.Group, scene: THREE.Scene) => (frame: Frame<P>) => void
}

export interface MountedScene<P> {
  update: (props: P) => void
  dispose: () => void
}

/** Moves a towards b, the same speed at any frame rate. */
export const ease = (a: number, b: number, dt: number, still: boolean, speed = 6) =>
  still || Math.abs(b - a) < 0.0005 ? b : a + (b - a) * (1 - Math.exp(-speed * dt))

const SWAY_MS = 7000

function studio(renderer: THREE.WebGLRenderer) {
  const env = new THREE.Scene()
  env.background = new THREE.Color('#3b4a41')
  const lamps = [
    [0, 9, 0, 9, 9, 9],
    [-9, 3, 4, 5, 8, 6],
    [9, 2, -3, 4, 8, 4],
    [0, 1, 10, 8, 2, 3],
  ]
  for (const [x, y, z, w, h, i] of lamps) {
    const lamp = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(i, i, i * 0.93), side: THREE.DoubleSide }))
    lamp.position.set(x, y, z)
    lamp.lookAt(0, 0, 0)
    env.add(lamp)
  }
  const pmrem = new THREE.PMREMGenerator(renderer)
  const target = pmrem.fromScene(env, 0.03)
  pmrem.dispose()
  empty(env)
  return target
}

/** Frees everything an object put on the graphics card. */
export function empty(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    mesh.geometry?.dispose()
    for (const m of Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : []) {
      ;(m as THREE.MeshStandardMaterial).map?.dispose()
      m.dispose()
    }
  })
  root.clear()
}

export function mountScene<P>(el: HTMLElement, def: SceneDef<P>, first: P): MountedScene<P> {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.72
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%'

  const scene = new THREE.Scene()
  const env = studio(renderer)
  scene.environment = env.texture
  const sun = new THREE.DirectionalLight('#fff3dc', 1.5)
  sun.position.set(-4, 8, 5)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 })
  sun.shadow.radius = 6
  sun.shadow.bias = -0.001
  sun.shadow.normalBias = 0.03
  scene.add(sun)

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60)
  const rig = new THREE.Group()
  scene.add(rig)
  const tick = def.build(rig, scene)
  el.append(renderer.domElement)

  let props = first
  let visible = false
  let running = false
  let last = 0
  let until = 0
  let raf = 0
  let drag: number | null = null
  let turn = 0
  let speed = 0
  let sway = 0

  const wake = (ms = 400) => {
    until = Math.max(until, performance.now() + ms)
    if (!running && visible) {
      running = true
      last = performance.now()
      raf = requestAnimationFrame(loop)
    }
  }

  function draw(now: number, dt: number) {
    if (drag === null) {
      turn += speed
      speed *= 0.94
      turn *= still ? 1 : 0.992
    }
    // A gentle sway that fades out instead of stopping dead.
    const left = Math.max(0, Math.min(1, (until - now) / 2500))
    if (!still) sway += (Math.sin(now / 2600) * 0.16 * left - sway) * Math.min(1, dt * 3)
    rig.rotation.y = turn + sway
    tick({ props, dt, now, still, wake })
    renderer.render(scene, camera)
  }

  function loop(now: number) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000))
    last = now
    draw(now, dt)
    if (visible && (now < until || drag !== null || Math.abs(speed) > 0.0005 || (!still && Math.abs(turn) > 0.002))) raf = requestAnimationFrame(loop)
    else running = false
  }

  const size = () => {
    const w = el.clientWidth
    const h = el.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    const back = Math.max(1, def.fit / camera.aspect)
    const [cx, cy, cz] = def.camera
    const [lx, ly, lz] = def.look
    camera.position.set(lx + (cx - lx) * back, ly + (cy - ly) * back, lz + (cz - lz) * back)
    camera.lookAt(lx, ly, lz)
    camera.updateProjectionMatrix()
    wake(200)
  }
  const sizes = new ResizeObserver(size)
  sizes.observe(el)

  const down = (e: PointerEvent) => {
    drag = e.clientX
    try {
      el.setPointerCapture(e.pointerId)
    } catch {
      /* the finger already left */
    }
    wake()
  }
  const move = (e: PointerEvent) => {
    if (drag === null) return
    speed = (e.clientX - drag) * 0.009
    turn += speed
    drag = e.clientX
  }
  const up = () => {
    drag = null
    wake(still ? 100 : SWAY_MS)
  }
  el.addEventListener('pointerdown', down)
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', up)
  el.addEventListener('pointercancel', up)

  const seen = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    if (visible) wake(still ? 100 : SWAY_MS)
  })
  seen.observe(el)
  size()

  return {
    update(next) {
      props = next
      wake(still ? 100 : SWAY_MS)
    },
    dispose() {
      visible = false
      cancelAnimationFrame(raf)
      sizes.disconnect()
      seen.disconnect()
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      empty(scene)
      env.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
    },
  }
}

/* ---------- Building blocks ---------- */

export const mat = (color: string, roughness = 0.6, metalness = 0, more: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more })

export function mesh(geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material)
  m.position.set(x, y, z)
  m.castShadow = true
  m.receiveShadow = true
  return m
}

export const lathe = (profile: number[][], segments = 64) => new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), segments)

export function drawn(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (ctx) paint(ctx)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

/** An invisible floor that only catches shadows. */
export function floor(scene: THREE.Object3D, y: number, opacity = 0.4) {
  const f = mesh(new THREE.CircleGeometry(16, 40), new THREE.ShadowMaterial({ opacity }), 0, y, 0)
  f.castShadow = false
  f.rotation.x = -Math.PI / 2
  scene.add(f)
}

/** The K of the logo, on a 100 × 100 grid, for painting onto things. */
export function paintK(c: CanvasRenderingContext2D, x: number, y: number, size: number, bar: string, wedge: string) {
  const s = size / 84
  c.fillStyle = bar
  c.fillRect(x, y, 18 * s, 84 * s)
  c.fillStyle = wedge
  c.beginPath()
  c.moveTo(x + 28 * s, y)
  c.lineTo(x + 84 * s, y)
  c.lineTo(x + 28 * s, y + 39.5 * s)
  c.closePath()
  c.moveTo(x + 28 * s, y + 84 * s)
  c.lineTo(x + 84 * s, y + 84 * s)
  c.lineTo(x + 28 * s, y + 44.5 * s)
  c.closePath()
  c.fill()
}
