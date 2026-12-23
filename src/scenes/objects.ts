import * as THREE from 'three'
import { lathe, mat, mesh, type SceneDef } from './engine'

/** The three real things the app shows in 3D: an hourglass, a thali, and the plates of a bar. */

const TAU = Math.PI * 2

/* ---------- Hourglass: the day filling up ---------- */

export interface HourglassProps {
  /** 0 to 1: how much of the day is done. At 1 the glass makes one full turn. */
  amount: number
}

const GLASS: [number, number][] = [[0.13, 0], [0.18, 0.3], [0.5, 0.78], [1, 1.35], [1.42, 1.95], [1.56, 2.4], [1.46, 2.82], [1.2, 3.05]]

export const hourglass: SceneDef<HourglassProps> = {
  camera: [0, 1.1, 14.2],
  look: [0, 0, 0],
  fit: 0.72,
  build(rig) {
    const curve = new THREE.CatmullRomCurve3(GLASS.map(([x, y]) => new THREE.Vector3(x, y, 0))).getPoints(70).map((p) => [p.x, p.y])
    const body = new THREE.Group()
    rig.add(body)
    const glass = mesh(
      lathe([...curve].reverse().map(([x, y]) => [x, -y]).concat(curve.slice(1)), 80),
      new THREE.MeshPhysicalMaterial({ color: '#dff5ea', roughness: 0.04, transparent: true, opacity: 0.2, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 2 }),
    )
    glass.castShadow = glass.receiveShadow = false
    glass.renderOrder = 3
    body.add(glass)
    const cap = mat('#173a28', 0.28, 0.75)
    const lime = mat('#c8f26a', 0.35, 0.2, { emissive: '#5c7d1c', emissiveIntensity: 0.5 })
    for (const s of [1, -1]) {
      body.add(mesh(lathe([[0, -0.17], [1.8, -0.17], [1.9, -0.09], [1.9, 0.09], [1.8, 0.17], [0, 0.17]]), cap, 0, s * 3.22))
      const rim = mesh(new THREE.TorusGeometry(1.9, 0.035, 10, 80), lime, 0, s * 3.22)
      rim.rotation.x = Math.PI / 2
      body.add(rim)
    }
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.55
      body.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 6.2, 16), cap, Math.cos(a) * 1.72, 0, Math.sin(a) * 1.72))
    }

    // Sand follows the inside of the glass. `vol` is the volume below each height, so equal
    // logs pour equal sand whatever the shape of the glass there.
    const sand = mat('#a3d336', 0.95, 0, { emissive: '#5f8418', emissiveIntensity: 0.3 })
    const inside = curve.map(([x, y]) => [x * 0.93, y]).filter((p) => p[1] < 2.98)
    const vol = [0]
    for (let i = 1; i < inside.length; i++) vol.push(vol[i - 1] + inside[i][0] ** 2 * (inside[i][1] - inside[i - 1][1]))
    const whole = vol[vol.length - 1]
    const load = whole * 0.72
    const top = mesh(new THREE.BufferGeometry(), sand)
    const bottom = mesh(new THREE.BufferGeometry(), sand)
    body.add(top, bottom)
    const fill = (p: number) => {
      const up = inside.filter((_, i) => vol[i] <= load * (1 - p))
      top.visible = up.length > 2
      if (top.visible) {
        const [r, y] = up[up.length - 1]
        top.geometry.dispose()
        top.geometry = lathe([...up, [r * 0.5, y - 0.12 * r], [0, y - 0.3 * r]], 48)
      }
      const down = inside.filter((_, i) => whole - vol[i] <= load * p).reverse().map(([x, y]) => [x, -y])
      bottom.visible = down.length > 1
      if (bottom.visible) {
        const [r, y] = down[down.length - 1]
        const heap = Math.min(0.42, p * 2)
        bottom.geometry.dispose()
        bottom.geometry = lathe([[0, -2.97], ...down, [r * 0.5, y + r * heap * 0.7], [0, y + r * heap]], 48)
      }
    }

    const N = 130
    const spots = new Float32Array(N * 3)
    const seeds = Array.from({ length: N }, () => [Math.random(), Math.random() * TAU, Math.random()])
    const stream = new THREE.BufferGeometry()
    stream.setAttribute('position', new THREE.BufferAttribute(spots, 3))
    const grains = new THREE.Points(stream, new THREE.PointsMaterial({ color: '#e4ff9c', size: 0.055 }))
    grains.frustumCulled = false
    body.add(grains)

    let p = -1
    let shown = -1
    let spin = 0
    return ({ props, dt, now, still, wake }) => {
      const goal = Math.max(0, Math.min(1, props.amount))
      // First look shows today as it is; only new logs pour.
      if (p < 0 || still) p = goal
      const before = p
      p += Math.sign(goal - p) * Math.min(Math.abs(goal - p), dt * (goal < p ? 0.6 : 0.14))
      if (before < 1 && p >= 1 && !still && shown >= 0) spin = 1
      if (spin > 0) {
        spin = Math.max(0, spin - dt / 1.6)
        const k = 1 - spin
        body.rotation.z = (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2) * TAU
        if (spin === 0) body.rotation.z = 0
      }
      const moving = p !== goal
      if (Math.abs(p - shown) > 0.003 || (!moving && shown !== p)) {
        fill(p)
        shown = p
      }
      grains.visible = moving && goal > p
      if (grains.visible) {
        for (let i = 0; i < N; i++) {
          const s = (seeds[i][0] + now / 900) % 1
          const w = (0.05 + s * 0.07) * seeds[i][2]
          spots[i * 3] = Math.cos(seeds[i][1]) * w
          spots[i * 3 + 1] = -0.05 - s * (2.75 - p * 1.5)
          spots[i * 3 + 2] = Math.sin(seeds[i][1]) * w
        }
        stream.attributes.position.needsUpdate = true
      }
      if (moving || spin > 0) wake()
    }
  },
}
