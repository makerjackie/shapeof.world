import * as THREE from 'three'
import { named } from './merchandise-geometry'
import { smooth, mix } from './model'

type XYZ = [number, number, number]
const pi = Math.PI
const v = (p: XYZ) => new THREE.Vector3(...p)

/** Sweep an elliptical section around the bones. Short overlapping ellipsoids
 * at the knuckles avoid hard creases and let the thumb flex independently. */
function sweep(points: XYZ[], widths: number[], thickness: number[], mat: THREE.Material, rings = 30) {
  const section = 18
  const path = new THREE.CatmullRomCurve3(points.map(v))
  const positions: number[] = [],
    indices: number[] = [],
    uvs: number[] = []
  let across = new THREE.Vector3(0, 1, 0)
  for (let j = 0; j <= rings; j++) {
    const f = j / rings,
      p = path.getPoint(f),
      tangent = path.getTangent(f)
    const vertical = new THREE.Vector3().crossVectors(tangent, across).normalize()
    across = new THREE.Vector3().crossVectors(vertical, tangent).normalize()
    const w = f * (widths.length - 1),
      k = Math.min(widths.length - 2, Math.floor(w))
    const a = mix(widths[k], widths[k + 1], w - k),
      b = mix(thickness[k], thickness[k + 1], w - k)
    for (let i = 0; i <= section; i++) {
      const u = i / section
      const pos = p
        .clone()
        .addScaledVector(across, Math.cos(2 * pi * u) * a)
        .addScaledVector(vertical, Math.sin(2 * pi * u) * b)
      positions.push(pos.x, pos.y, pos.z)
      uvs.push(u, f)
      if (j < rings && i < section) {
        const n = j * (section + 1) + i,
          m = n + section + 1
        indices.push(n, n + 1, m, n + 1, m + 1, m)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  for (let i = 0; i <= rings; i++) {
    const n = i * (section + 1),
      attr = g.getAttribute('normal')
    const axis = new THREE.Vector3()
      .fromBufferAttribute(attr, n)
      .add(new THREE.Vector3().fromBufferAttribute(attr, n + section))
      .normalize()
    for (const j of [n, n + section]) attr.setXYZ(j, axis.x, axis.y, axis.z)
  }
  return new THREE.Mesh(g, mat)
}

function knit() {
  const el = document.createElement('canvas')
  el.width = el.height = 128
  const c = el.getContext('2d')!
  c.fillStyle = '#19655b'
  c.fillRect(0, 0, 128, 128)
  for (let i = 0; i < 16; i++)
    for (let j = -1; j < 14; j++) {
      c.strokeStyle = i % 2 ? '#226e5c' : '#2b7666'
      c.lineWidth = 2.5
      c.beginPath()
      c.moveTo(i * 8 + 1, j * 10)
      c.lineTo(i * 8 + 4, j * 10 + 8)
      c.lineTo(i * 8 + 7, j * 10)
      c.stroke()
    }
  const map = new THREE.CanvasTexture(el)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.repeat.set(5, 10)
  return map
}

export function createHand() {
  const hand = named('Hand · grip'),
    arm = named('Wrist')
  const skin = new THREE.MeshStandardMaterial({ color: '#d99a74', roughness: 0.71 })
  const nail = new THREE.MeshStandardMaterial({ color: '#f4bfab', roughness: 0.48 })
  const sleeve = new THREE.MeshStandardMaterial({ map: knit(), roughness: 1 })
  const ribbing = new THREE.MeshStandardMaterial({ color: '#0c5049', roughness: 0.91 })
  const stripe = new THREE.MeshStandardMaterial({ color: '#f6ba62', roughness: 0.88 })
  const mesh = new THREE.SphereGeometry(1, 24, 18)
  function pill(parent: THREE.Object3D, p: XYZ, size: XYZ, material: THREE.Material, rz = 0, ry = 0) {
    const l = new THREE.Mesh(mesh, material)
    l.position.set(...p)
    l.scale.set(...size)
    l.rotation.order = 'YXZ'
    l.rotation.set(0, ry, rz)
    parent.add(l)
  }
  hand.add(arm)
  // Wrist and palm, with the index side above the other three fingers.
  arm.add(
    sweep(
      [
        [0.205, 0.009, 0.18],
        [0.14, 0.041, 0.108],
        [0.103, 0.065, 0.068],
        [0.079, 0.077, 0.033],
        [0.069, 0.086, 0.001],
        [0.065, 0.087, -0.023],
        [0.064, 0.086, -0.034],
      ],
      [0.042, 0.033, 0.032, 0.04, 0.044, 0.038, 0.017],
      [0.038, 0.028, 0.026, 0.025, 0.021, 0.016, 0.003],
      skin,
    ),
  )
  pill(arm, [0.079, 0.086, 0.031], [0.026, 0.037, 0.027], skin, 0.07, 0.25)
  const fingers = named('Four fingers')
  hand.add(fingers)
  for (let i = 0; i < 4; i++) {
    const y = 0.121 - 0.021 * i
    const f = [0.0107, 0.0108, 0.0102, 0.0088][i]
    const tip = [0.019, 0.014, 0.022, 0.035][i]
    const shape: XYZ[] = [
      [0.069, y - 0.004, -0.008],
      [0.065, y, -0.026],
      [0.061, y + 0.001, -0.044],
      [0.055, y, -0.055],
      [0.041, y, -0.06],
      [tip + 0.006, y - 0.001, -0.061],
      [tip, y - 0.002, -0.059],
      [tip - 0.004, y - 0.002, -0.057],
    ]
    const radius = [1, 1, 0.94, 0.98, 0.85, 0.79, 0.6, 0.04].map((n) => n * f)
    fingers.add(sweep(shape, radius, radius, skin, 22))
  }
  const thumb = named('Thumb')
  thumb.position.set(0.084, 0.081, 0.045)
  hand.add(thumb)
  thumb.add(
    sweep(
      [
        [0.006, 0.007, -0.021],
        [0.001, 0.011, -0.003],
        [-0.009, 0.017, 0.009],
        [-0.025, 0.022, 0.018],
        [-0.042, 0.026, 0.018],
        [-0.056, 0.032, 0.016],
        [-0.064, 0.035, 0.015],
        [-0.069, 0.036, 0.015],
      ],
      [0.024, 0.024, 0.019, 0.0145, 0.0134, 0.0121, 0.0097, 0.001],
      [0.019, 0.02, 0.017, 0.014, 0.013, 0.0118, 0.0087, 0.001],
      skin,
    ),
  )
  pill(thumb, [-0.055, 0.032, 0.026], [0.0106, 0.0076, 0.00147], nail, -0.31, -0.095)
  // Ribbed cuff, deliberately separated from the carton silhouette.
  arm.position.set(0, 0, 0)
  const axis = new THREE.Vector3(0.716, -0.286, 0.639).normalize()
  const start = new THREE.Vector3(0.137, 0.041, 0.112)
  function band(distance: number, height: number, a: number, b: number, mat: THREE.Material) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(b, a, height, 42), mat)
    ring.position.copy(start).addScaledVector(axis, distance)
    ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis)
    arm.add(ring)
  }
  band(0.245, 0.436, 0.049, 0.079, sleeve)
  band(0.012, 0.052, 0.041, 0.045, ribbing)
  for (let i = 0; i < 9; i++)
    band(-0.009 + i * 0.0052, 0.0037, 0.0418 + i * 0.00049, 0.0422 + i * 0.00049, i === 2 || i === 3 ? stripe : ribbing)
  return {
    group: hand,
    reach(progress: number) {
      const approach = smooth(progress / 0.3),
        grip = smooth((progress - 0.225) / 0.123)
      hand.visible = progress < 0.001 ? false : true
      hand.position.set((1 - approach) ** 1.85 * 0.178, (1 - approach) * -0.095, (1 - approach) * 0.33)
      thumb.rotation.y = 0.67 * (1 - grip)
      // Flex about the base of the index finger, clear of the box.
      const a = -0.61 * (1 - grip),
        s = Math.sin(a),
        d = 1 - Math.cos(a)
      fingers.rotation.y = a
      fingers.position.set(0.069 * d + 0.008 * s, 0, -0.008 * d + 0.069 * s)
    },
  }
}
