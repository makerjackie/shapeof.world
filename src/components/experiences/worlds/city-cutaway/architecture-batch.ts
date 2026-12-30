import * as T from 'three'

import { lampLight } from './architecture-light'
import { mainsPower, supply, twilight } from './light-cycle'
import { seeded as randomSequence, type XYZ as Point } from './workshop'

export { randomSequence, type Point }
export type UV = [number, number, number, number]
const one: UV = [0, 0, 1, 1]
const up = new T.Vector3(0, 1, 0)

/** Build the bespoke skins from ordered corners. A floor, not a vertex, is our UV unit on towers. */
export class Skin {
  private readonly vertices: number[] = []
  private readonly normals: number[] = []
  private readonly colors: number[] = []
  private readonly texture: number[] = []
  private readonly indices: number[] = []
  private readonly x = new T.Vector3()
  private readonly y = new T.Vector3()
  private readonly tint = new T.Color()

  quad(a: Point, b: Point, c: Point, d: Point, rgb: number, uv = one, intensity = 1) {
    const o = this.vertices.length / 3
    const [u0, v0, u1, v1] = uv
    const n = this.x.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
      .cross(this.y.set(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize()
    const color = this.tint.setHex(rgb).multiplyScalar(intensity)
    this.vertices.push(...a, ...b, ...c, ...d)
    for (let i = 0; i < 4; i++) {
      this.normals.push(n.x, n.y, n.z)
      this.colors.push(color.r, color.g, color.b)
    }
    this.texture.push(u0, v0, u1, v0, u1, v1, u0, v1)
    this.indices.push(o, o + 1, o + 2, o, o + 2, o + 3)
  }

  front(x: number, y: number, z: number, w: number, h: number, rgb: number, uv = one, intensity = 1) {
    const l = x - w / 2, r = x + w / 2, b = y - h / 2, t = y + h / 2
    this.quad([l, b, z], [r, b, z], [r, t, z], [l, t, z], rgb, uv, intensity)
  }

  finish(parent: T.Group, label: string, material: T.Material) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.vertices, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.texture, 2))
    g.setIndex(this.indices)
    this.vertices.length = this.normals.length = this.colors.length = this.texture.length = this.indices.length = 0
    const mesh = new T.Mesh(g, material)
    mesh.name = label
    parent.add(mesh)
    return mesh
  }
}

class Elements {
  private readonly colors: number[] = []
  private readonly transforms: number[] = []
  private readonly tint = new T.Color()

  append(m: T.Matrix4, color: number, intensity: number) {
    this.transforms.push(...m.elements)
    const c = this.tint.setHex(color).multiplyScalar(intensity)
    this.colors.push(c.r, c.g, c.b)
  }

  finish(parent: T.Group, name: string, shape: T.BufferGeometry, material: T.Material) {
    const mesh = new T.InstancedMesh(shape, material, this.colors.length / 3)
    mesh.instanceMatrix.array.set(this.transforms)
    mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(this.colors), 3)
    this.transforms.length = this.colors.length = 0
    mesh.name = name
    parent.add(mesh)
    return mesh
  }
}

/** A single instance stream for the unlit strips, another for structural details, a third for pipework. */
export class Street {
  readonly glazing = new Skin()
  readonly displays = new Skin()
  readonly shopGlass = new Skin()
  readonly leaves = new Skin()
  readonly footfalls: T.Vector3[] = []
  readonly pavementMarks: [number, number, number, number, number, number][] = []

  /** Soft contact shade under trees, planters and people. */
  footprint(x: number, z: number, rx: number, rz: number, weight: number, channel = 0) {
    this.pavementMarks.push([x, z, rx, rz, weight, channel])
  }
  private readonly walls = new Elements()
  private readonly light = new Elements()
  private readonly tubes = new Elements()
  private readonly mat = new T.Matrix4()
  private readonly axis = new T.Vector3()
  private readonly q = new T.Quaternion()
  private readonly pos = new T.Vector3()
  private readonly scale = new T.Vector3()

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, glow = 0) {
    this.mat.makeScale(w, h, d).setPosition(x, y, z)
    const stream = glow ? this.light : this.walls
    stream.append(this.mat, color, glow || 1)
  }

  // Cross-section is square for framing, round for masts, stems and railings.
  rod(a: Point, b: Point, radius: number, rgb: number, square = false, glow = 0) {
    const axis = this.axis.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const span = axis.length()
    if (span < 1e-5) return
    const middle = this.pos.set((a[0] + b[0]) * .5, (a[1] + b[1]) * .5, (a[2] + b[2]) * .5)
    const q = this.q.setFromUnitVectors(up, axis.normalize())
    this.mat.compose(middle, q, this.scale.set(2 * radius, span, 2 * radius))
    const stream = glow ? this.light : square ? this.walls : this.tubes
    stream.append(this.mat, rgb, glow || 1)
  }

  finish(parent: T.Group, mobile: boolean) {
    const metal = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .66, metalness: .04, envMapIntensity: .6 })
    // Everything in the recess behind a shop front is lit by the shop.
    metal.customProgramCacheKey = () => 'shop-recess'
    metal.onBeforeCompile = p => {
      p.uniforms.uPower = mainsPower
      p.uniforms.uDusk = twilight
      p.vertexShader = 'varying vec3 vSpot;\n' + p.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vSpot = (instanceMatrix * vec4(position, 1.)).xyz;
      `)
      p.fragmentShader = supply+'varying vec3 vSpot;\nuniform float uDusk;\n' + p.fragmentShader.replace('#include <opaque_fragment>', `
        float recess = step(vSpot.z,-11.9)*step(-17.25,vSpot.z)*step(vSpot.y,3.11);
        float lit = feed(vSpot.x);
        outgoingLight *= 1. - .67 * recess * (1. - lit);
        outgoingLight += (diffuseColor.rgb+.053)*vec3(1.68,.72,.23)*lit*recess*uDusk;
        #include <opaque_fragment>
      `)
    }
    const cube = new T.BoxGeometry()
    this.walls.finish(parent, 'Cladding, fins and street furniture', cube, metal)
    this.tubes.finish(parent, 'Branches and street hardware', new T.CylinderGeometry(.5, .5, 1, mobile ? 5 : 8), metal)
    this.light.finish(parent, 'Canopy and soffit lights', cube, lampLight(new T.MeshBasicMaterial()))
  }
}
