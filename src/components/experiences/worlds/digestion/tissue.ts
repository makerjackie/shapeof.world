import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Vec } from './lens'

export const turn = 2 * Math.PI
export const v3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
export const mix = (a: number, b: number, r: number) => a + (b - a) * r
export const loop = (u: number) => u - Math.floor(u)
export const random = (key: number) => () => {
  key = (Math.imul(key, 1664525) + 1013904223) >>> 0
  return key / 4294967296
}

export function part<M extends T.Material>(parent: T.Object3D, geometry: T.BufferGeometry, material: M, inspect?: string) {
  const obj = new T.Mesh(geometry, material)
  if (inspect) obj.userData.inspect = inspect
  parent.add(obj)
  return obj
}
export function group(parent: T.Object3D, inspect?: string) {
  const obj = new T.Group()
  if (inspect) obj.userData.inspect = inspect
  parent.add(obj)
  return obj
}

type Trace = (u: number, v: number, p: T.Vector3, ink: T.Color) => void
/** A stitched parametric surface. At u=0 and 1, use a common seam normal
 * but retain independent UVs. Colours are baked for cavity occlusion. */
export function sheet(nx: number, ny: number, trace: Trace, stitch = true) {
  const geo = new T.BufferGeometry(), pos: number[] = [], uv: number[] = [], tri: number[] = [], color: number[] = []
  const p = v3(), ink = new T.Color(), row = nx + 1
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      const u = i / nx, v = j / ny
      trace(u, v, p, ink.set(0xffffff))
      pos.push(p.x, p.y, p.z)
      uv.push(u, v)
      color.push(ink.r, ink.g, ink.b)
      const k = j * row + i
      if (i < nx && j < ny) tri.push(k, k + 1, k + row, k + 1, k + row + 1, k + row)
    }
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(tri)
  geo.computeVertexNormals()
  if (stitch) {
    const normals = geo.getAttribute('normal'), right = v3()
    for (let j = 0; j <= ny; j++) {
      const k = j * row
      p.fromBufferAttribute(normals, k).add(right.fromBufferAttribute(normals, k + nx)).normalize()
      normals.setXYZ(k, p.x, p.y, p.z)
      normals.setXYZ(k + nx, p.x, p.y, p.z)
    }
  }
  return geo
}

export function join(pieces: T.BufferGeometry[]) {
  const result = mergeGeometries(pieces)
  for (const g of pieces) g.dispose()
  return result
}

export function tube(points: Vec[], r: number, segments = 28, sides = 8, closed = false) {
  return new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p => v3(...p)), closed), segments, r, sides, closed)
}

export function soft(tint: T.ColorRepresentation, opts: T.MeshStandardMaterialParameters = {}) {
  const m = new T.MeshStandardMaterial({ color: tint, roughness: .46, metalness: .015, ...opts })
  // A thin transmitted fringe, strongest in grazing light. No screen-space blur,
  // so small silhouettes (brush border, alveolar walls) stay crisp in motion.
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      float fringe = pow(max(0.,1.-abs(dot(normal, normalize(vViewPosition)))),2.35);
      outgoingLight += diffuseColor.rgb * (vec3(.74,.39,.28)*fringe + vec3(.07,.038,.03));
      #include <opaque_fragment>
    `)
  }
  return m
}

/** Tiling, seeded height fields for fine connective tissue and low creases.
 * Shared within a lens, never across independently disposed scenes. */
export function relief(seed: number, xrepeat: number, yrepeat: number) {
  const size = 128, data = new Uint8Array(size * size)
  const rnd = random(seed)
  for (let period = 4; period <= size; period *= 2) {
    const n = Float32Array.from({ length: period ** 2 }, () => rnd())
    const sample = (a: number, b: number) => n[(a % period) + period * (b % period)]
    const amplitude = 67 * (4 / period) ** .35
    for (let j = 0; j < size; j++) {
      const y = j * period / size, b = Math.floor(y)
      for (let i = 0; i < size; i++) {
        const x = i * period / size, a = Math.floor(x)
        data[i + j * size] += Math.round(amplitude * mix(
          mix(sample(a, b), sample(a+1, b), x-a), mix(sample(a, b+1), sample(a+1, b+1), x-a), y-b,
        ))
      }
    }
  }
  const map = new T.DataTexture(data, size, size, T.RedFormat)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.repeat.set(xrepeat, yrepeat)
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

export function field(parent: T.Object3D, geo: T.BufferGeometry, mat: T.Material, count: number, inspect?: string) {
  const cloud = new T.InstancedMesh(geo, mat, count)
  if (inspect) cloud.userData.inspect = inspect
  cloud.frustumCulled = false
  parent.add(cloud)
  const o = new T.Object3D()
  function place(id: number, x: number, y: number, z: number, w: number, h = w, d = w, rx = 0, ry = 0, rz = 0) {
    o.position.set(x, y, z)
    o.scale.set(w, h, d)
    o.rotation.set(rx, ry, rz)
    o.updateMatrix()
    cloud.setMatrixAt(id, o.matrix)
  }
  function update() { cloud.instanceMatrix.needsUpdate = true; cloud.boundingSphere = null }
  return { cloud, place, update }
}

export function glowMap() {
  const w = 64, data = new Uint8Array(w * w * 4)
  for (let i = 0; i < w*w; i++) {
    const x = ((i % w) + .5) / w * 2 - 1, y = (Math.floor(i / w) + .5) / w * 2 - 1
    const d = Math.min(1, Math.sqrt(x*x + y*y))
    const a = .36 * (1 - d) ** 2.7 + .64 * Math.exp(-28*d*d)
    data.set([255,255,255, Math.round(255*a)], i*4)
  }
  const map = new T.DataTexture(data, w, w)
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

export function glow(parent: T.Object3D, tint: string, width: number, strength = 1, map = glowMap()) {
  const m = new T.SpriteMaterial({
    color: tint, map, transparent: true, depthWrite: false, toneMapped: false,
    blending: T.AdditiveBlending, opacity: strength,
  })
  const s = new T.Sprite(m)
  s.scale.setScalar(width)
  parent.add(s)
  return s
}

/** Suspended specks are dim points, not nutrient packets. */
export function specks(parent: T.Object3D, radius: number, count: number, tint: string, alpha: number, width = .09) {
  const rnd = random(count), pos: number[] = []
  for (let i = 0; i < count; i++) pos.push((rnd()-.5)*2*radius, (rnd()-.5)*1.5*radius, (rnd()-.5)*1.6*radius)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  const o = new T.Points(g, new T.PointsMaterial({
    size: width, transparent: true, depthWrite: false, map: glowMap(), color: tint,
    opacity: alpha, blending: T.AdditiveBlending,
  }))
  parent.add(o)
  return o
}

/** A linear O=C=O molecule. Only its carbon carries the gold tracer. */
export function dioxide(parent: T.Object3D, radius: number, hydrate = false) {
  const g = group(parent, 'co2')
  const c = soft('#ffd178', { emissive: '#dd7c21', emissiveIntensity: .68, roughness: .28 })
  const oxygen = soft('#eb5a4c', { roughness: .32 })
  const bond = soft('#ffe5b5', { roughness: .44 })
  const ball = new T.SphereGeometry(1, 26, 18)
  const core = part(g, ball, c)
  core.scale.setScalar(radius)
  function oxygenArm(side: number) {
    const arm = group(g)
    const o = part(arm, ball, oxygen)
    o.position.x = 2.3 * radius * side
    o.scale.setScalar(radius * .88)
    const b = part(arm, new T.CylinderGeometry(.17*radius, .17*radius, 1.1*radius, 10), bond)
    b.rotation.z = Math.PI * .5
    b.position.x = side * 1.16 * radius
    return arm
  }
  const left = oxygenArm(-1), right = oxygenArm(1)
  // A bicarbonate symbol has a third oxygen and a small white H. Preserve
  // the centre throughout. Bond order, water and ion partners are omitted.
  const hydroxyl = hydrate ? oxygenArm(1) : null
  if (hydroxyl) {
    hydroxyl.rotation.z = -Math.PI / 2
    const h = part(hydroxyl, ball, soft('#f4fbff', {roughness:.26}))
    h.position.set(3.12 * radius, .82 * radius, 0)
    h.scale.setScalar(.56*radius)
  }
  glow(g, '#ffac36', radius * 7, .56)
  return {
    root:g, core, left, right,
    bicarbonate(amount: number) {
      if (!hydroxyl) return
      hydroxyl.visible = amount > .001
      hydroxyl.scale.setScalar(amount)
      left.rotation.z = -amount * Math.PI / 6
      right.rotation.z = amount * Math.PI / 6
    },
  }
}

/** A smooth biconcave surface of revolution, not a torus. One unit is a radius. */
export function erythrocyte(steps = 32) {
  return sheet(steps, 24, (u, v, p, ink) => {
    const a = turn * u, t = Math.PI * v, rho = Math.max(.0001, Math.sin(t))
    const r2 = rho * rho
    const height = -.5 * Math.cos(t) * (.207 + 2.003*r2 - 1.123*r2*r2)
    p.set(Math.sin(a)*rho, height, Math.cos(a)*rho)
    ink.setRGB(.68 + .32*r2, .48 + .52*r2, .45 + .55*r2)
  })
}
