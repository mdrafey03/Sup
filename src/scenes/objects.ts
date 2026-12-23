import * as THREE from 'three'
import type { FoodKind } from '@/lib/foods'
import { platesFor } from '@/lib/gear'
import { drawn, ease, empty, floor, lathe, mat, mesh, type SceneDef } from './engine'

/** The three real things the app shows in 3D: an hourglass, a thali, and a bar or dumbbell. */

const TAU = Math.PI * 2
const rnd = (a: number, b: number) => a + Math.random() * (b - a)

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

/* ---------- Thali: what was eaten ---------- */

export interface ThaliProps {
  items: FoodKind[]
}

type Place = 'plate' | 'bowl' | 'small' | 'beside'
const PLACE: Record<FoodKind, Place> = {
  roti: 'plate', rice: 'plate', meat: 'plate',
  dal: 'bowl', curd: 'bowl', paneer: 'bowl', sabzi: 'bowl', oats: 'bowl', covered: 'bowl',
  eggs: 'small', salad: 'small', fruit: 'small', nuts: 'small',
  drink: 'beside',
}
const SPOTS: Record<Place, [number, number][]> = {
  plate: [[-1.35, 0.85], [1.4, 0.8]],
  bowl: [[-1.75, -1.25], [0, -2.05], [1.75, -1.25]],
  small: [[0.05, 2.2], [0.02, -0.5]],
  beside: [[3.35, -2.55]],
}

function dish(kind: FoodKind, steel: THREE.Material): THREE.Group {
  const g = new THREE.Group()
  const dot = (m: THREE.Material, x: number, y: number, z: number, s: number) => mesh(new THREE.SphereGeometry(0.1 * s, 14, 10), m, x, y, z)
  const bowl = (color: string, rough = 0.35) => {
    g.add(mesh(lathe([[0, 0.02], [0.5, 0.02], [0.66, 0.2], [0.73, 0.52], [0.78, 0.54], [0.78, 0.5], [0.71, 0.18], [0.54, -0.02], [0, -0.02]], 48), steel))
    g.add(mesh(lathe([[0, 0.43], [0.45, 0.43], [0.7, 0.41]], 40), mat(color, rough, 0, { side: THREE.DoubleSide })))
  }
  const scatter = (m: THREE.Material, n: number, s: number) => {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, TAU)
      const r = Math.sqrt(Math.random()) * 0.52
      const d = dot(m, Math.cos(a) * r, 0.44, Math.sin(a) * r, s)
      d.scale.set(1.35, 0.7, 0.9)
      d.rotation.y = a
      g.add(d)
    }
  }
  const herb = () => mat('#3f7a2c', 0.8)
  switch (kind) {
    case 'roti': {
      const face = drawn(256, 256, (c) => {
        c.fillStyle = '#deb67c'
        c.fillRect(0, 0, 256, 256)
        for (let i = 0; i < 70; i++) {
          const a = rnd(0, TAU)
          const r = Math.sqrt(Math.random()) * 112
          const q = rnd(3, 15)
          c.fillStyle = `rgba(${rnd(95, 150) | 0},${rnd(52, 85) | 0},25,${rnd(0.15, 0.6)})`
          c.beginPath()
          c.ellipse(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, q, q * rnd(0.5, 1), a, 0, 7)
          c.fill()
        }
      })
      for (let i = 0; i < 2; i++) {
        const edge = mat('#cfa266', 0.9)
        const r = mesh(new THREE.CylinderGeometry(1.1, 1.08, 0.075, 48), [edge, new THREE.MeshStandardMaterial({ map: face, roughness: 0.9 }), edge], i * 0.14, 0.05 + i * 0.085, -i * 0.12)
        r.rotation.y = i * 2
        g.add(r)
      }
      break
    }
    case 'rice': {
      const heap = mesh(new THREE.SphereGeometry(0.86, 36, 18, 0, TAU, 0, Math.PI / 2), mat('#fbf6ea', 0.9))
      heap.scale.y = 0.5
      const grains = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.024, 0.1, 3, 6), mat('#fffdf6', 0.7), 520)
      const o = new THREE.Object3D()
      for (let i = 0; i < 520; i++) {
        const a = rnd(0, TAU)
        const e = Math.acos(Math.random())
        o.position.set(Math.cos(a) * Math.sin(e) * 0.87, Math.cos(e) * 0.435, Math.sin(a) * Math.sin(e) * 0.87)
        o.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3))
        o.updateMatrix()
        grains.setMatrixAt(i, o.matrix)
      }
      grains.castShadow = true
      g.add(heap, grains)
      break
    }
    case 'meat':
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05
        const r = i ? 0.55 : 0
        const m = mesh(new THREE.SphereGeometry(0.36, 20, 14), mat(i % 2 ? '#b8622a' : '#a44f22', 0.6), Math.cos(a) * r, 0.17, Math.sin(a) * r)
        m.scale.set(1.15, 0.55, 0.8)
        m.rotation.y = a * 2
        g.add(m)
        const char = mesh(new THREE.BoxGeometry(0.42, 0.02, 0.05), mat('#4a2010', 0.8), m.position.x, 0.365, m.position.z)
        char.rotation.y = a * 2 + 0.5
        g.add(char)
      }
      break
    case 'dal':
      bowl('#e3a11f')
      scatter(mat('#f2c14c', 0.6), 16, 0.45)
      scatter(herb(), 9, 0.35)
      scatter(mat('#a8281a', 0.4), 4, 0.55)
      break
    case 'curd':
      bowl('#fffdf7', 0.28)
      g.add(dot(mat('#fffdf7', 0.28), 0, 0.43, 0, 1.8))
      scatter(mat('#8c5a2b', 0.9), 7, 0.18)
      break
    case 'paneer':
      bowl('#c9501f', 0.4)
      for (let i = 0; i < 8; i++) {
        const a = i * 2.4
        const r = 0.17 * Math.sqrt(i)
        const c = mesh(new THREE.BoxGeometry(0.27, 0.2, 0.27), mat('#fff3d9', 0.6), Math.cos(a) * r, 0.5 + (i % 2) * 0.04, Math.sin(a) * r)
        c.rotation.set(rnd(-0.2, 0.2), a, rnd(-0.2, 0.2))
        g.add(c)
      }
      scatter(herb(), 8, 0.35)
      break
    case 'sabzi':
      bowl('#6f7d2a', 0.6)
      scatter(mat('#4f8a2f', 0.7), 16, 1.1)
      scatter(mat('#e08a2c', 0.6), 7, 0.9)
      scatter(mat('#e8d9a0', 0.7), 6, 1)
      break
    case 'oats':
      bowl('#e6d3ae', 0.8)
      scatter(mat('#d3b680', 0.9), 26, 0.45)
      scatter(mat('#3a4a8c', 0.4), 6, 0.9)
      break
    case 'covered': {
      bowl('#cfc7b4')
      const lid = mesh(lathe([[0, 0.98], [0.3, 0.93], [0.6, 0.76], [0.8, 0.55], [0.82, 0.52]], 48), (steel as THREE.MeshStandardMaterial).clone())
      ;(lid.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide
      g.add(lid, dot(steel, 0, 1.06, 0, 1.1))
      break
    }
    case 'eggs':
      for (const s of [-1, 1]) {
        const egg = new THREE.Group()
        const white = mesh(new THREE.SphereGeometry(0.4, 28, 14, 0, TAU, Math.PI / 2, Math.PI / 2), mat('#fffdf8', 0.35), 0, 0.31)
        white.scale.set(0.92, 0.75, 1.2)
        const cut = mesh(new THREE.CircleGeometry(0.4, 32), mat('#fffdf8', 0.35), 0, 0.31)
        cut.rotation.x = -Math.PI / 2
        cut.scale.set(0.92, 1.2, 1)
        const yolk = mesh(new THREE.SphereGeometry(0.2, 20, 12), mat('#f4a81d', 0.5), 0, 0.31)
        yolk.scale.y = 0.45
        egg.add(white, cut, yolk)
        egg.position.x = s * 0.43
        egg.rotation.y = s * 0.35
        g.add(egg)
      }
      break
    case 'salad':
      for (let i = 0; i < 9; i++) {
        const a = i * 0.9
        const r = i < 6 ? 0.36 : 0.12
        const k = i % 3
        const m = mesh(
          new THREE.CylinderGeometry(0.23, 0.23, 0.055, 24),
          [mat(['#3d8b3a', '#c92f22', '#e2701d'][k], 0.5), mat(['#cfe8a4', '#e8503c', '#f28a35'][k], 0.5), mat('#cfe8a4')],
          Math.cos(a) * r, 0.07 + i * 0.035, Math.sin(a) * r,
        )
        m.rotation.set(rnd(-0.35, 0.35), 0, rnd(-0.35, 0.35))
        g.add(m)
      }
      break
    case 'fruit': {
      const apple = mesh(lathe([[0, 0.05], [0.16, 0], [0.34, 0.14], [0.4, 0.36], [0.33, 0.56], [0.14, 0.63], [0, 0.55]], 32), mat('#c22d22', 0.35), -0.26, 0, 0)
      const stalk = mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.2, 8), mat('#5a3a1c'), -0.26, 0.66, 0)
      const bend = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0.1, 0.16, -0.55), new THREE.Vector3(0.75, 0.16, 0), new THREE.Vector3(0.1, 0.16, 0.55))
      const banana = mesh(new THREE.TubeGeometry(bend, 24, 0.13, 10), mat('#f2c832', 0.55))
      for (const z of [-0.55, 0.55]) g.add(dot(mat('#7a5a20'), 0.1, 0.16, z, 1.2))
      g.add(apple, stalk, banana)
      break
    }
    case 'nuts':
      for (let i = 0; i < 14; i++) {
        const a = i * 2.4
        const r = 0.13 * Math.sqrt(i)
        const n = mesh(new THREE.SphereGeometry(0.13, 14, 10), mat(i % 3 ? '#9c5a2c' : '#d9b27a', 0.75), Math.cos(a) * r, 0.09 + (i < 5 ? 0.12 : 0), Math.sin(a) * r)
        n.scale.set(1.35, 0.7, 0.8)
        n.rotation.y = a
        g.add(n)
      }
      break
    case 'drink':
      g.add(mesh(lathe([[0, -0.1], [0.46, -0.1], [0.5, 0.2], [0.62, 1.5], [0.66, 1.52], [0.65, 1.46], [0.54, 0.2]], 48), steel))
      g.add(mesh(lathe([[0, 1.28], [0.6, 1.28]], 40), mat('#efe0c8', 0.4, 0, { side: THREE.DoubleSide })))
      break
  }
  return g
}

export const thali: SceneDef<ThaliProps> = {
  camera: [0, 8.4, 8.6],
  look: [0, 0, 0.1],
  fit: 1.05,
  build(rig, scene) {
    const steel = mat('#d3d8d6', 0.24, 1)
    floor(scene, -0.2, 0.3)
    rig.add(mesh(lathe([[0, 0], [2.85, 0], [3.05, 0.06], [3.2, 0.34], [3.3, 0.36], [3.32, 0.3], [3.14, -0.05], [2.9, -0.12], [0, -0.12]], 96), steel))
    interface Served { kind: FoodKind; place: Place; spot: number; group: THREE.Group; h: number; v: number; going: boolean }
    let served: Served[] = []
    let first = true
    let seen: FoodKind[] | null = null
    return ({ props, dt, still, wake }) => {
      if (props.items !== seen) {
        seen = props.items
        for (const s of served) if (!props.items.includes(s.kind)) s.going = true
        for (const kind of props.items) {
          const old = served.find((s) => s.kind === kind)
          if (old) {
            old.going = false
            continue
          }
          const place = PLACE[kind]
          const spot = SPOTS[place].findIndex((_, i) => !served.some((s) => s.place === place && s.spot === i && !s.going))
          if (spot < 0) continue // the plate is full there
          const group = dish(kind, steel)
          const [x, z] = SPOTS[place][spot]
          group.position.set(x, 0.02, z)
          rig.add(group)
          served.push({ kind, place, spot, group, h: first || still ? 0 : 4, v: 0, going: false })
        }
        first = false
      }
      let moving = false
      served = served.filter((s) => {
        if (s.going) {
          s.h = still ? 5 : s.h + dt * 9
          s.group.scale.setScalar(Math.max(0.01, 1 - s.h / 4.4))
          if (s.h > 4.2) {
            // The steel is shared by every bowl, so only the shapes go.
            s.group.removeFromParent()
            s.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
            return false
          }
          moving = true
        } else if (s.h > 0 || s.v !== 0) {
          s.group.scale.setScalar(1)
          s.v -= 24 * dt
          s.h += s.v * dt
          if (s.h <= 0) {
            s.h = 0
            s.v = s.v < -1.5 ? -s.v * 0.3 : 0
          }
          moving = moving || s.h > 0 || s.v !== 0
        }
        s.group.position.y = 0.02 + s.h
        return true
      })
      if (moving) wake()
    }
  },
}

/* ---------- Bar and dumbbell: the weight for this set ---------- */

export interface LiftProps {
  gear: 'barbell' | 'dumbbell'
  kg: number
  /** Goes up by one each time a set is ticked: the bar is lifted once. */
  reps: number
}

const PLATE_LOOK: Record<number, [string, number, number]> = {
  25: ['#d8362f', 1, 0.2],
  20: ['#2563c9', 1, 0.17],
  15: ['#e9b824', 0.88, 0.15],
  10: ['#2f9b57', 0.74, 0.13],
  5: ['#eee9dd', 0.54, 0.1],
  2.5: ['#2a2f2c', 0.42, 0.08],
  1.25: ['#8d9691', 0.34, 0.06],
}

const face = (text: string, color: string, ink: string) =>
  drawn(512, 512, (c) => {
    c.fillStyle = color
    c.fillRect(0, 0, 512, 512)
    c.strokeStyle = 'rgba(0,0,0,.2)'
    c.lineWidth = 10
    c.beginPath()
    c.arc(256, 256, 205, 0, 7)
    c.stroke()
    c.fillStyle = ink
    c.textAlign = 'center'
    c.font = '700 86px "Geist Variable", sans-serif'
    c.fillText(text, 256, 132)
    c.font = '600 40px "Geist Variable", sans-serif'
    c.fillText('KAIRIX', 256, 436)
    c.fillStyle = '#b9c0bc'
    c.beginPath()
    c.arc(256, 256, 72, 0, 7)
    c.fill()
  })

export const lift: SceneDef<LiftProps> = {
  camera: [6.6, 2.1, 6.4],
  look: [0.55, -0.05, 0],
  fit: 1.1,
  build(rig, scene) {
    const steel = mat('#c9cfcc', 0.22, 1)
    floor(scene, -1.02, 0.45)
    const bar = new THREE.Group()
    const bell = new THREE.Group()
    rig.add(bar, bell)
    const rod = (r: number, l: number, x: number, m: THREE.Material = steel) => {
      const c = mesh(new THREE.CylinderGeometry(r, r, l, 32), m, x)
      c.rotation.z = Math.PI / 2
      return c
    }
    bar.add(rod(0.07, 5.4, 0))
    for (const s of [1, -1]) bar.add(rod(0.12, 1.75, s * 2.35), rod(0.19, 0.1, s * 1.45))

    const faces = new Map<number, THREE.Texture>()
    const plate = (kg: number) => {
      const [color, r, w] = PLATE_LOOK[kg]
      if (!faces.has(kg)) faces.set(kg, face(String(kg), color, kg === 5 || kg === 1.25 ? '#12291d' : '#ffffff'))
      const g = new THREE.Group()
      const ring = mesh(lathe([[0.12, -w / 2], [r * 0.94, -w / 2], [r, -w / 2 + 0.03], [r, w / 2 - 0.03], [r * 0.94, w / 2], [0.12, w / 2]], 72), mat(color, 0.5))
      ring.rotation.z = Math.PI / 2
      g.add(ring)
      for (const s of [1, -1]) {
        const f = mesh(new THREE.CircleGeometry(r * 0.94, 64), new THREE.MeshStandardMaterial({ map: faces.get(kg), roughness: 0.5 }), s * (w / 2 + 0.004))
        f.rotation.y = (s * Math.PI) / 2
        f.castShadow = false
        g.add(f)
      }
      return g
    }

    interface On { kg: number; a: THREE.Group; b: THREE.Group; x: number; p: number }
    let on: On[] = []
    let off: On[] = []
    const load = (kg: number, still: boolean) => {
      const want = platesFor(kg).side
      let same = 0
      while (same < on.length && same < want.length && on[same].kg === want[same]) same++
      off.push(...on.slice(same))
      on = on.slice(0, same)
      let x = 1.5
      want.forEach((k, n) => {
        const w = PLATE_LOOK[k][2]
        if (n >= same) {
          const a = plate(k)
          const b = plate(k)
          bar.add(a, b)
          on.push({ kg: k, a, b, x: x + w / 2, p: still ? x + w / 2 : 4.6 + (n - same) * 0.35 })
        }
        x += w + 0.012
      })
    }

    /** One hex dumbbell; the heads grow with the weight and carry the number. */
    const forge = (kg: number) => {
      empty(bell)
      const size = 0.42 + Math.min(1, kg / 45) * 0.42
      const rubber = mat('#1d2320', 0.7)
      const grip = 0.85
      bell.add(rod(0.13, grip * 2 + 0.2, 0, mat('#c9cfcc', 0.22, 1)))
      const end = drawn(256, 256, (c) => {
        c.fillStyle = '#1d2320'
        c.fillRect(0, 0, 256, 256)
        c.fillStyle = '#c8f26a'
        c.textAlign = 'center'
        c.font = '700 92px "Geist Variable", sans-serif'
        c.fillText(String(kg), 128, 146)
        c.fillStyle = '#e8efe9'
        c.font = '600 28px "Geist Variable", sans-serif'
        c.fillText('kg', 128, 184)
      })
      for (const s of [1, -1]) {
        const long = size * 1.25
        const head = mesh(new THREE.CylinderGeometry(size, size, long, 6), rubber, s * (grip + long / 2))
        head.rotation.z = Math.PI / 2
        const label = mesh(new THREE.CircleGeometry(size * 0.84, 6), new THREE.MeshStandardMaterial({ map: end, roughness: 0.6 }), s * (grip + long + 0.004))
        label.rotation.y = (s * Math.PI) / 2
        label.castShadow = false
        bell.add(head, label)
      }
      bell.userData.rest = -1.02 + size * 0.87
    }

    let key = ''
    let reps: number | null = null
    let up = 0
    return ({ props, dt, still, wake }) => {
      const next = `${props.gear}:${props.kg}`
      if (next !== key) {
        key = next
        bar.visible = props.gear === 'barbell'
        bell.visible = !bar.visible
        if (bar.visible) load(props.kg, still)
        else forge(props.kg)
      }
      let moving = false
      for (const o of on) {
        o.p = ease(o.p, o.x, dt, still, 7)
        o.a.position.x = o.p
        o.b.position.x = -o.p
        moving = moving || o.p !== o.x
      }
      off = off.filter((o) => {
        o.p += dt * 9
        o.a.position.x = o.p
        o.b.position.x = -o.p
        const k = Math.max(0.01, 1 - (o.p - o.x) / 3)
        o.a.scale.setScalar(k)
        o.b.scale.setScalar(k)
        if (!still && o.p < o.x + 3) return true
        for (const g of [o.a, o.b]) {
          g.removeFromParent()
          g.traverse((c) => (c as THREE.Mesh).geometry?.dispose())
        }
        return false
      })
      if (reps !== null && props.reps > reps && !still) up = 1
      reps = props.reps
      up = Math.max(0, up - dt / 1.1)
      const raise = Math.sin(up * Math.PI) * 0.8
      bar.position.y = raise
      bell.position.y = ((bell.userData.rest as number | undefined) ?? 0) + raise
      bell.rotation.y = 0.35
      if (moving || off.length > 0 || up > 0) wake()
    }
  },
}

export const SCENES = { hourglass, thali, lift }
export interface SceneProps {
  hourglass: HourglassProps
  thali: ThaliProps
  lift: LiftProps
}
