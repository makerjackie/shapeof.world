import * as THREE from 'three'
import { shippingLabels, type Label } from './logistics-labels'

export type Point = [number, number, number]
type Tone = number
type Rotation = [rx?: number, ry?: number, rz?: number]

/** Bake all rigid parts into indexed meshes. Only parts with different motion,
 * surface finish or visibility need their own draw call. All positions in metres. */
class Batch {
  private p: number[] = []
  private n: number[] = []
  private c: number[] = []
  private u: number[] = []
  private idx: number[] = []
  private matrix = new THREE.Matrix4()
  private normal = new THREE.Matrix3()
  private vector = new THREE.Vector3()
  private tint = new THREE.Color()
  private rotation = new THREE.Euler()

  private add(shape: THREE.BufferGeometry, tint: Tone, m: THREE.Matrix4, uv?: number[]) {
    const offset = this.p.length / 3
    const { position, normal, uv: coords } = shape.attributes
    this.tint.setHex(tint)
    this.normal.getNormalMatrix(m)
    for (let i = 0; i < position.count; i++) {
      const v = this.vector.fromBufferAttribute(position, i).applyMatrix4(m)
      this.p.push(v.x, v.y, v.z)
      v.fromBufferAttribute(normal, i).applyNormalMatrix(this.normal)
      this.n.push(v.x, v.y, v.z)
      this.c.push(this.tint.r, this.tint.g, this.tint.b)
      if (uv) this.u.push(uv[0] + uv[2] * coords.getX(i), uv[1] + uv[3] * coords.getY(i))
    }
    const index = shape.getIndex()
    if (index) for (let i = 0; i < index.count; i++) this.idx.push(offset + index.getX(i))
    else for (let i = 0; i < position.count; i++) this.idx.push(offset + i)
  }

  private place(x: number, y: number, z: number, w: number, h: number, d: number, [a = 0, b = 0, c = 0]: Rotation) {
    return this.matrix
      .makeRotationFromEuler(this.rotation.set(a, b, c))
      .scale(this.vector.set(w, h, d))
      .setPosition(x, y, z)
  }

  box = (tint: Tone, x: number, y: number, z: number, w: number, h: number, d: number, ...rotate: Rotation) => {
    this.add(cube, tint, this.place(x, y, z, w, h, d, rotate))
  }

  /** Cylinder along local +Y. */
  round = (tint: Tone, x: number, y: number, z: number, diameter: number, h: number, ...rotate: Rotation) => {
    this.add(drum, tint, this.place(x, y, z, diameter, h, diameter, rotate))
  }

  rod = (tint: Tone, a: Point, b: Point, diameter: number) => {
    const end = new THREE.Vector3(...b)
    const start = new THREE.Vector3(...a)
    const axis = end.clone().sub(start)
    const centre = start.add(end).multiplyScalar(0.5)
    const scale = new THREE.Vector3(diameter, axis.length(), diameter)
    const spin = new THREE.Quaternion().setFromUnitVectors(up, axis.normalize())
    this.add(tube, tint, this.matrix.compose(centre, spin, scale))
  }

  /** Extrude a side elevation, useful for fairings and cab glazing. */
  profile = (tint: Tone, z: number, depth: number, outline: [number, number][], bevel = 0) => {
    const path = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)))
    const body = new THREE.ExtrudeGeometry(path, {
      depth,
      bevelEnabled: bevel > 0,
      bevelSegments: 2,
      bevelThickness: bevel,
      bevelSize: bevel,
    })
    this.add(body, tint, this.matrix.makeTranslation(0, 0, z - depth / 2))
    body.dispose()
  }

  decal(uv: number[], x: number, y: number, z: number, w: number, h: number, rotate: Rotation) {
    this.add(quad, 0xffffff, this.place(x, y, z, w, h, 1, rotate), uv)
  }

  mesh() {
    if (!this.p.length) return null
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3))
    if (this.u.length) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2))
    geometry.setIndex(this.idx)
    geometry.computeBoundingSphere()
    return geometry
  }
}

// Shared CPU-side stencils. They are never attached to a scene or uploaded.
const cube = new THREE.BoxGeometry()
const quad = new THREE.PlaneGeometry()
const drum = new THREE.CylinderGeometry(0.5, 0.5, 1, 20)
const tube = new THREE.CylinderGeometry(0.5, 0.5, 1, 7, 1, true)
const up = new THREE.Vector3(0, 1, 0)
export const half = Math.PI / 2
export const signs = [-1, 1] as const

export function workshop(en: boolean) {
  const labels = shippingLabels(en)
  const materials = [
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.63, metalness: 0.04 }),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.33, metalness: 0.34 }),
    new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    new THREE.MeshStandardMaterial({ vertexColors: true, map: labels.map, roughness: 0.55 }),
    new THREE.MeshBasicMaterial({ vertexColors: true, map: labels.map, toneMapped: false }),
  ]

  function part() {
    const layers = materials.map(() => new Batch())
    function tag(id: Label, x: number, y: number, z: number, w: number, h: number, ry = 0, rx = 0, lit = false) {
      layers[lit ? 4 : 3].decal(labels.uv[id], x, y, z, w, h, [rx, ry, 0])
    }
    const bake = () =>
      layers.flatMap((layer, i) => {
        const geometry = layer.mesh()
        return geometry ? [{ geometry, material: materials[i], solid: i < 2 }] : []
      })
    function mount(parent: THREE.Group, casts = true) {
      for (const { geometry, material, solid } of bake()) {
        const mesh = new THREE.Mesh(geometry, material)
        mesh.castShadow = solid && casts
        mesh.receiveShadow = solid || material === materials[3]
        parent.add(mesh)
      }
    }
    function repeat(parent: THREE.Group, positions: Point[], casts = false) {
      const matrix = new THREE.Matrix4()
      const meshes = bake().map(({ geometry, material, solid }) => {
        const mesh = new THREE.InstancedMesh(geometry, material, positions.length)
        positions.forEach(([x, y, z], i) => mesh.setMatrixAt(i, matrix.makeTranslation(x, y, z)))
        mesh.instanceMatrix.needsUpdate = true
        mesh.castShadow = solid && casts
        mesh.receiveShadow = solid || material === materials[3]
        mesh.computeBoundingSphere()
        parent.add(mesh)
        return mesh
      })
      return (count: number) => {
        for (const mesh of meshes) {
          mesh.count = Math.min(mesh.instanceMatrix.count, count)
          mesh.visible = mesh.count > 0
        }
      }
    }
    return {
      box: layers[0].box,
      round: layers[0].round,
      rod: layers[0].rod,
      profile: layers[0].profile,
      steel: layers[1],
      lamp: layers[2],
      tag,
      mount,
      repeat,
    }
  }
  return { part }
}

export type Shop = ReturnType<typeof workshop>
export type Part = ReturnType<Shop['part']>
