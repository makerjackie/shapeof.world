import * as THREE from 'three'
import { quiet } from '../quiet'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export type Point = [number, number, number]
export const TAU = Math.PI * 2
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
export const signedPower = (x: number, exponent: number) => Math.sign(x) * Math.pow(Math.abs(x), exponent)

/** Rings are welded around the azimuth to keep the specular highlight continuous. */
export function rings(
  rows: number,
  columns: number,
  sample: (row: number, theta: number) => Point,
  reverse = false,
): THREE.BufferGeometry {
  const vertices = new Float32Array(rows * columns * 3)
  const indices = new Uint16Array((rows - 1) * columns * 6)
  let k = 0
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const a = row * columns + col
      vertices.set(sample(row, TAU * col / columns), a * 3)
      if (row === rows - 1) continue
      const b = row * columns + (col + 1) % columns
      const c = a + columns, d = b + columns
      indices[k++] = a
      indices[k++] = reverse ? c : b
      indices[k++] = reverse ? b : c
      indices[k++] = d
      indices[k++] = reverse ? b : c
      indices[k++] = reverse ? c : b
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3))
  geometry.setIndex(new THREE.BufferAttribute(indices, 1))
  geometry.computeVertexNormals()
  return geometry
}

export function oval(center: Point, radii: Point, detail = 14, rotation?: Point) {
  const shape = new THREE.SphereGeometry(1, detail, Math.max(5, Math.ceil(detail / 2)))
  shape.scale(...radii)
  if (rotation) shape.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rotation)))
  return shape.translate(...center)
}

/** A variable-radius sweep. The caps close both ends for plane intersections. */
export function cord(
  path: Point[], radius: number | ((u: number) => number), steps = 16, sides = 7, verticalScale = 1,
) {
  const curve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p)))
  curve.arcLengthDivisions = Math.max(steps * 2, 20)
  const frames = curve.computeFrenetFrames(steps, false)
  const points = curve.getSpacedPoints(steps)
  const offset = new THREE.Vector3()
  return rings(steps + 3, sides, (row, a) => {
    const i = Math.max(0, Math.min(steps, row - 1))
    const size = (row === 0 || row === steps + 2) ? 0 : typeof radius === 'number' ? radius : radius(i / steps)
    offset.copy(frames.normals[i]).multiplyScalar(Math.cos(a) * size)
    offset.addScaledVector(frames.binormals[i], Math.sin(a) * size)
    const p = points[i]
    return [p.x + offset.x, p.y + offset.y * verticalScale, p.z + offset.z]
  })
}

/** Pre-transform all static pieces in a moving subassembly into one indexed, vertex-coloured mesh. */
export class Batch {
  private positions: number[] = []
  private normals: number[] = []
  private colors: number[] = []
  private indices: number[] = []

  add(geometry: THREE.BufferGeometry, tint: number, shade?: (x: number, y: number, z: number) => number) {
    const color = quiet(new THREE.Color(tint))
    const p = geometry.getAttribute('position'), n = geometry.getAttribute('normal')
    const start = this.positions.length / 3
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
      const l = shade ? shade(x, y, z) : 1
      this.positions.push(x, y, z)
      this.normals.push(n.getX(i), n.getY(i), n.getZ(i))
      this.colors.push(color.r * l, color.g * l, color.b * l)
    }
    const index = geometry.index
    if (index) {
      for (let i = 0; i < index.count; i++) this.indices.push(start + index.getX(i))
    } else {
      for (let i = 0; i < p.count; i++) this.indices.push(start + i)
    }
  }

  box(center: Point, size: Point, tint: number, fillet = 0, rotation?: Point, bevels = 1) {
    const g = fillet ? new RoundedBoxGeometry(...size, bevels, fillet) : new THREE.BoxGeometry(...size)
    if (rotation) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rotation)))
    this.add(g.translate(...center), tint)
  }

  ball(center: Point, radii: Point, tint: number, detail = 14, rotation?: Point) {
    this.add(oval(center, radii, detail, rotation), tint)
  }

  tube(points: Point[], radius: number | ((u: number) => number), tint: number, steps = 14, sides = 6) {
    this.add(cord(points, radius, steps, sides), tint)
  }

  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    g.setIndex(this.indices)
    return g
  }

  mount(parent: THREE.Object3D, material: THREE.Material, name: string) {
    const mesh = new THREE.Mesh(this.geometry(), material)
    mesh.name = name
    parent.add(mesh)
    return mesh
  }
}
