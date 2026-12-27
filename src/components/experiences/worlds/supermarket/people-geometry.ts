import * as T from 'three'

type Ring = [height: number, halfWidth: number, halfDepth: number, forward?: number]

/** Stacked oval sections. Heights and radii are measured from the part's pivot. */
export function profile(rings: Ring[], sides = 10, arc = Math.PI, square = 1) {
  const vertices: number[] = []
  const index: number[] = []
  const n = sides + (arc === Math.PI ? 0 : 1)
  const power = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), square)
  for (const [row, [y, w, d, z = 0]] of rings.entries()) {
    for (let j = 0; j < n; j++) {
      const a = arc * ((2 * j) / sides - 1)
      vertices.push(power(Math.sin(a)) * w, y, z + power(Math.cos(a)) * d)
      if (!row || j >= sides) continue
      const a0 = (row - 1) * n + j,
        a1 = (row - 1) * n + ((j + 1) % n)
      index.push(a0, a1, a0 + n, a1, a1 + n, a0 + n)
    }
  }
  if (arc === Math.PI) {
    const k = (rings.length - 1) * n
    for (let i = 1; i < n - 1; i++) index.push(0, i + 1, i, k, k + i, k + i + 1)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

const unitBox = new T.BoxGeometry()
const bead = new T.SphereGeometry(0.5, 8, 5)
const rod = new T.CylinderGeometry(0.5, 0.5, 1, 6, 1, true)
const up = new T.Vector3(0, 1, 0)

/** Bake many small, coloured parts into one reusable indexed mesh. This is
 * run when the world is built. Animated joints never rebuild their geometry. */
export class Parts {
  private positions: number[] = []
  private normals: number[] = []
  private colors: number[] = []
  private triangles: number[] = []

  private bake(part: T.BufferGeometry, tint: number, matrix: T.Matrix4) {
    const offset = this.positions.length / 3
    const v = new T.Vector3(),
      color = new T.Color(tint)
    const normal = new T.Matrix3().getNormalMatrix(matrix)
    for (let i = 0; i < part.attributes.position.count; i++) {
      v.fromBufferAttribute(part.attributes.position, i).applyMatrix4(matrix)
      this.positions.push(v.x, v.y, v.z)
      v.fromBufferAttribute(part.attributes.normal, i).applyNormalMatrix(normal)
      this.normals.push(v.x, v.y, v.z)
      this.colors.push(color.r, color.g, color.b)
    }
    const idx = part.getIndex()
    if (idx) for (let i = 0; i < idx.count; i++) this.triangles.push(offset + idx.getX(i))
    else for (let i = 0; i < part.attributes.position.count; i++) this.triangles.push(offset + i)
  }
  part(shape: T.BufferGeometry, color = 0xffffff, x = 0, y = 0, z = 0, w = 1, h = 1, d = 1, rx = 0, ry = 0, rz = 0) {
    const matrix = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz, 'YXZ'))
    matrix.scale(new T.Vector3(w, h, d)).setPosition(x, y, z)
    this.bake(shape, color, matrix)
  }
  box(color: number, x: number, y: number, z: number, w: number, h: number, d: number, rx = 0, ry = 0, rz = 0) {
    this.part(unitBox, color, x, y, z, w, h, d, rx, ry, rz)
  }
  oval(color: number, x: number, y: number, z: number, w: number, h: number, d: number, rx = 0, ry = 0, rz = 0) {
    this.part(bead, color, x, y, z, w, h, d, rx, ry, rz)
  }
  bar(
    color: number,
    diameter: number,
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    square = false,
  ) {
    const delta = new T.Vector3(bx - ax, by - ay, bz - az)
    const length = delta.length()
    const q = new T.Quaternion().setFromUnitVectors(up, delta.normalize())
    const matrix = new T.Matrix4().makeRotationFromQuaternion(q).scale(new T.Vector3(diameter, length, diameter))
    matrix.setPosition((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2)
    this.bake(square ? unitBox : rod, color, matrix)
  }
  finish() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setIndex(this.triangles)
    return g
  }
}

// Fade from the heel or caster outwards. Vertex alpha avoids a texture fetch.
export function contact() {
  const g = new T.RingGeometry(0, 0.5, 12, 4).rotateX(-Math.PI / 2)
  const p = g.attributes.position,
    colors = []
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getX(i), p.getZ(i)) * 2
    colors.push(1, 1, 1, 0.38 * (1 - r * r) ** 3)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 4))
  return g
}
