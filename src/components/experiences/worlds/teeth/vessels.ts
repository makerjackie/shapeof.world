import * as T from 'three'
import { distanceAt } from './anatomy'
import { canalAt, clamp, mix, sectionZ, type Canal } from './model'
import { studio, type TissueUniforms } from './tissues'

type Branch = [number, number, number, number]
type Bundle = 0 | 1 | 2
const kinds = [0, 1, 2] as const

/**
 * The pulp contains a plexus, not three pipes with identical end points.
 * The cut exposes this near-side network in relief. Radii are exaggerated.
 * Each daughter strand starts on one actual ring of its parent. All the
 * rings share a single geometry, including the fine terminal twigs.
 */
export function neurovascularBundle(uniforms: TissueUniforms) {
  const field = uniforms.volume.value.image.data as Uint8Array
  const positions: number[] = [],
    indices: number[] = [],
    kind: number[] = [],
    normals: number[] = []
  const thickness: number[] = []
  let seed = 59741
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const point = (x: number, y: number, depth: number, r: number): Branch => [x, y, sectionZ(x, y, 1) + depth, r]
  const at = (x: number, y: number) => distanceAt(field, x, y, sectionZ(x, y, 1), 2)

  // Find the local limit of a pulp horn on this view's gently curved section.
  function roof(x: number) {
    let lo = 0,
      hi = 2.59
    for (let i = 0; i < 10; i++) {
      const mid = (lo + hi) * 0.5
      if (at(x, mid) < -0.065) lo = mid
      else hi = mid
    }
    return lo
  }
  function strand(points: Branch[], type: Bundle) {
    const path = new T.CatmullRomCurve3(points.map(([x, y, z]) => new T.Vector3(x, y, z)))
    const large = points.some((p) => p[3] > 0.037)
    const between = large ? 5 : 3,
      rings = (points.length - 1) * between
    const steps = large ? 10 : 6
    const p = new T.Vector3(),
      tangent = new T.Vector3(),
      normal = new T.Vector3()
    const up = new T.Vector3(0, 0, 1),
      side = new T.Vector3(),
      lift = new T.Vector3()
    const phase = random() * 6.28
    for (let i = 0; i <= rings; i++) {
      const t = i / rings,
        k = Math.min(points.length - 2, Math.floor(i / between))
      path.getPoint(t, p)
      path.getTangent(t, tangent)
      side.crossVectors(tangent, up).normalize()
      lift.crossVectors(side, tangent).normalize()
      const radius = mix(points[k][3], points[k + 1][3], i / between - k) * (0.99 + 0.043 * Math.cos(phase + i * 0.31))
      for (let j = 0; j < steps; j++) {
        const a = (j * Math.PI * 2) / steps
        normal.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(lift, Math.sin(a))
        const n = positions.length / 3
        positions.push(p.x + normal.x * radius, p.y + normal.y * radius, p.z + normal.z * radius)
        normals.push(normal.x, normal.y, normal.z)
        thickness.push(radius)
        kind.push(type)
        const b = j === steps - 1 ? n - j : n + 1
        if (i < rings) indices.push(n, b, n + steps, b, b + steps, n + steps)
      }
    }
  }
  function root(id: Canal, type: Bundle) {
    const points: Branch[] = []
    const tip = id === 'd' ? -12.88 : -13.8
    const r = type === 2 ? 0.046 : type === 1 ? 0.063 : 0.072,
      offset = type - 1
    for (let i = 0; i <= 45; i++) {
      const t = i / 45,
        y = mix(tip, -0.79, t)
      const { x, z, radius } = canalAt(id, y)
      const curve =
        offset * radius * 0.327 + Math.sin(y * 1.94 + offset * 0.68) * 0.049 * t + Math.sin(y * 5.11 + type) * 0.019 * t
      const bulge = 0.89 + 0.14 * Math.cos(i * 0.66 + type)
      points.push([
        x + curve,
        y,
        z + (0.063 + 0.032 * type) * clamp(t * 2.5 + 0.23) + 0.019 * Math.sin(t * 15 + type),
        mix(0.011, r, t ** 0.83) * bulge,
      ])
    }
    if (id === 'ml') {
      points.push(
        [-1.87 + offset * 0.11, -0.37, -1.21, r * 0.91],
        [-1.81, -0.04, -1.32, r * 0.6],
        [-1.57 + offset * 0.2, 0.55, -1.16, 0.016],
        [-1.7, 0.65, -1.08, 0.002],
      )
    } else {
      const sign = id === 'mb' ? -1 : 1,
        shift = offset * 0.139,
        depth = 0.083 + 0.037 * type
      const x = sign * (1.84 + 0.13 * random()) + shift
      const top = roof(x)
      points.push(
        point(1.935 * sign + shift, -0.55, depth, r),
        point(1.81 * sign + shift, -0.26 + offset * 0.044, depth + 0.027, r * 0.86),
        point(1.76 * sign + shift, 0.033 + offset * 0.047, depth - 0.015, r * 0.69),
        point(1.78 * sign + shift + 0.076 * Math.sin(type * 9), top * 0.33, depth, r * 0.51),
        point(x - 0.029 * sign, top * 0.59, depth - 0.014, r * 0.34),
        point(x + 0.037 * sign, top * 0.79, 0.06, r * 0.19),
        point(x, top * 0.965, 0.027, 0.002),
      )
    }
    strand(points, type)
    return points
  }
  // A branch is drawn towards, and ends just short of, the dentin boundary.
  function fan(from: Branch, tipX: number, tipY: number, type: Bundle, r: number, divide = true) {
    const [x, y, z] = from
    const depth = z - sectionZ(x, y, 1)
    const length = Math.hypot(tipX - x, tipY - y)
    if (length < 0.052) return
    const bend = (random() - 0.5) * Math.min(0.19, length * 0.46)
    const points: Branch[] = [[x, y, z, r]]
    const ux = (tipX - x) / length,
      uy = (tipY - y) / length
    const phase = random() * 6.28
    for (let j = 1; j <= 6; j++) {
      const t = j / 6
      const drift = Math.sin(Math.PI * t) * (bend + 0.051 * Math.sin(phase + t * 7.4) * Math.min(1, length * 1.5))
      const a = x + t * (tipX - x) + uy * drift,
        b = y + t * (tipY - y) - ux * drift
      if (at(a, b) > -0.022) break
      points.push(point(a, b, mix(depth, 0.016, t) + 0.016 * Math.sin(t * 5 + phase), mix(r, 0.0023, t ** 0.93)))
    }
    if (points.length < 3) return
    points[points.length - 1][3] = 0.0021
    strand(points, type)
    if (!divide || points.length < 5) return
    for (const i of [2, 4]) {
      if (i >= points.length - 1) continue
      const side = (i === 2 ? 1 : -1) * (0.087 + random() * 0.188)
      const tx = clamp(points[i][0] + ux * 0.124 + uy * side, -2.74, 2.73)
      const ty = Math.min(roof(tx) * 0.976, points[i][1] + uy * 0.162 - ux * side)
      fan(points[i], tx, ty, type, points[i][3] * 0.66, false)
    }
  }

  for (const type of kinds) {
    const left = root('mb', type),
      right = root('d', type)
    root('ml', type)
    // A shallow venous loop, a narrower arterial arch and two fans of
    // nerve fibres. The three paths intentionally diverge in the chamber.
    const forks: Branch[] = []
    const n = 18
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const x = mix(left[47][0], right[47][0], t)
      const h =
        type === 0
          ? -0.394 + 0.161 * Math.cos(x * 3.26 + 0.2)
          : type === 1
            ? -0.043 + 0.106 * Math.sin(x * 4.27)
            : 0.201 + 0.067 * Math.sin(x * 5.31 - 0.6)
      const y = mix(mix(left[47][1], right[47][1], t), h, Math.sin(Math.PI * t) ** 0.7) + 0.082 * (random() - 0.5)
      const r = (type === 0 ? 0.044 : type === 1 ? 0.039 : 0.023) * (0.64 + 0.36 * Math.abs(t - 0.5) * 2)
      forks.push(point(x, y, 0.071 + 0.059 * type + 0.037 * Math.cos(3.48 * x + type), r))
    }
    for (const [a, k] of [
      [left, 0],
      [right, n],
    ] as const) {
      const [x, y, z] = a[47]
      forks[k] = [x, y, z, a[47][3] * 0.66]
      const sign = k === 0 ? -1 : 1
      for (let i = 0; i < 10; i++) {
        const start = a[45 + Math.floor(i * 0.6)]
        const q = i / 9
        const tx = sign * (2.31 + 0.38 * Math.sin(Math.PI * q) + 0.13 * (random() - 0.5))
        fan(start, tx, mix(-0.43, roof(tx) * 0.96, q) + 0.082 * (random() - 0.5), type, start[3] * (0.31 + 0.28 * random()))
      }
      for (let i = 0; i < 5; i++) {
        const tx = sign * (0.81 + 0.164 * i + 0.163 * random())
        fan(a[47 + Math.floor(i * 0.6)], tx, roof(tx) * (0.7 + 0.25 * random()), type, 0.028 - i * 0.0022)
      }
    }
    strand(forks, type)
    for (let i = 1; i < n; i++) {
      const x = clamp(forks[i][0] + (random() - 0.5) * 0.51, -2.25, 2.25)
      const up = type === 2 || random() > 0.34
      const y = (up ? roof(x) : -0.74) * (0.68 + 0.3 * random())
      fan(forks[i], x, y, type, forks[i][3] * (0.51 + 0.26 * random()))
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  g.setAttribute('strand', new T.Float32BufferAttribute(kind, 1))
  g.setAttribute('calibre', new T.Float32BufferAttribute(thickness, 1))
  g.setIndex(indices)
  const m = new T.ShaderMaterial({
    uniforms,
    side: T.DoubleSide,
    vertexShader: `
      attribute float strand, calibre;
      varying float vKind,vRadius;
      varying vec3 vN, vPos, vV;
      void main(){
        vKind=strand;
        vRadius=calibre;
        vN=normal;
        vPos=position;
        vV=cameraPosition-position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      uniform float uPhase,uHover,uGhost;
      uniform vec3 uEdges;
      uniform sampler2D grain;
      uniform highp sampler3D volume;
      uniform vec3 origin,span;
      varying float vKind,vRadius;
      varying vec3 vN,vPos,vV;
      float sat(float x){return clamp(x,0.,1.);}
      ${studio}
      void main(){
        if(vPos.y>uEdges.x) discard;
        if(texture(volume,(vPos-vec3(0.,0.,.083)-origin)/span).b>.506) discard;
        vec3 ink=vKind<.5?vec3(.37,.105,.203):vKind<1.5?vec3(.897,.138,.105):vec3(1.,.743,.345);
        float beat=pow(.5+.5*sin(4.42*uPhase-.85*vPos.y-.31*vPos.x),5.);
        float small=1.-smoothstep(.006,.044,vRadius);
        vec3 color=lightbox(normalize(vN),normalize(vV),ink,.74,.94);
        color+=vKind<1.5?vec3(.135,.028,.011)*beat:vec3(.085,.044,.011);
        color=mix(color,vec3(.812,.235,.178),.42*small);
        gl_FragColor=vec4(highlight(color,vKind>1.5?4.:3.),1.);
      }`,
  })
  const mesh = new T.Mesh(g, m)
  mesh.name = 'neurovascular'
  mesh.userData.part = 'nerve'
  return mesh
}
