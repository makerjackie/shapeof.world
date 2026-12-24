/** Ejecta on the landing site. The terrain is measured, the individual blocks are procedural. */
import * as T from 'three'
import { cloud3 } from './fire'
import type { GroundLight, GroundPatch } from './ground'
import { dice, vec } from './math'

type Stone = { x: number; z: number; r: number }

/** Keep every hazardous rock in the same place, even if the phone draws less gravel. */
export function ejecta(crater: Stone, light: boolean) {
  const roll = dice(1969), list: Stone[] = []
  for (let i = 0; i < 1700;) {
    const near = roll() < 0.8, a = roll() * 6.283
    const d = near ? crater.r * (0.75 + 2.3 * roll() ** 1.7) : 0
    const x = near ? crater.x + Math.cos(a) * d : -300 + roll() * 1100
    const z = near ? crater.z + Math.sin(a) * d : -420 + roll() * 840
    const r = near ? 0.22 + 2.1 * roll() ** 5 : 0.12 + 0.7 * roll() ** 6
    if (Math.hypot(x, z) < 16 && r > 0.3) continue
    if (!light || i < 900 || r > 0.75) list.push({ x, z, r })
    i++
  }
  const gravel = dice(380)
  for (let i = 0; i < (light ? 240 : 520); i++) {
    const a = gravel() * Math.PI * 2, d = 4 + 60 * gravel() ** 1.6
    list.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, r: 0.035 + 0.165 * gravel() ** 3 })
  }
  return list
}

/** Intersect the two rendered triangles of the cell, including the Moon's curvature. */
export function surface(patch: GroundPatch, step: number) {
  const { tile, mesh } = patch, pos = mesh.geometry.attributes.position
  const nx = Math.floor((tile.w - 1) / step) + 1, ny = Math.floor((tile.h - 1) / step) + 1
  const col = (x: number) => (x - tile.west) / (step * tile.stepX)
  const row = (z: number) => (z + tile.north) / (step * tile.stepY)
  const height = (x: number, z: number) => {
    const u = col(x), v = row(z), i = Math.floor(u), j = Math.floor(v)
    if (i < 0 || j < 0 || i + 1 >= nx || j + 1 >= ny) return
    const k = j * nx + i, f = u - i, g = v - j
    const b = pos.getY(k + 1), c = pos.getY(k + nx)
    return f + g < 1
      ? (1 - f - g) * pos.getY(k) + f * b + g * c
      : (f + g - 1) * pos.getY(k + nx + 1) + (1 - g) * b + (1 - f) * c
  }
  return { height, pos, col, row, nx, ny }
}

/** Chip flat faces into a distorted block and soften the normal only along shared edges. */
function block(seed: number, detail: number) {
  const g = new T.IcosahedronGeometry(1, detail), p = g.attributes.position
  const roll = dice(seed), v = vec(), edges = new Map<string, T.Vector3>()
  const cuts = Array.from({ length: 10 }, () => ({
    n: vec(roll() - 0.5, roll() - 0.5, roll() - 0.5).normalize(), reach: 0.54 + roll() * 0.35,
  }))
  const keys: string[] = []
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    v.multiplyScalar(1 + 0.11 * Math.sin(v.x * 5 + seed) * Math.cos(v.z * 8 - v.y * 6))
    for (const { n, reach } of cuts) v.addScaledVector(n, -Math.max(0, v.dot(n) - reach))
    p.setXYZ(i, v.x, v.y, v.z)
    const key = [v.x, v.y, v.z].map(x => Math.round(x * 1000)).join('/')
    keys.push(key)
    if (!edges.has(key)) edges.set(key, vec())
  }
  g.computeVertexNormals()
  const normal = g.attributes.normal
  keys.forEach((key, i) => edges.get(key)!.add(v.fromBufferAttribute(normal, i)))
  for (const n of edges.values()) n.normalize()
  keys.forEach((key, i) => {
    v.fromBufferAttribute(normal, i).lerp(edges.get(key)!, 0.77).normalize()
    normal.setXYZ(i, v.x, v.y, v.z)
  })
  return g
}

function basalt(light: GroundLight, grain: T.Texture) {
  const { uSun, uShadow, uShadowTo, uCraft } = light
  return new T.ShaderMaterial({
    uniforms: { uSun, uShadow, uShadowTo, uCraft, uGrain: { value: grain } },
    vertexShader: /* glsl */`
      varying vec3 vAt, vN;
      varying float vBase;
      void main() {
        mat3 m = mat3(instanceMatrix);
        vN = normalize(m * (normal / vec3(dot(m[0],m[0]), dot(m[1],m[1]), dot(m[2],m[2]))));
        vec4 p = instanceMatrix * vec4(position, 1.);
        vAt = p.xyz;
        vBase = (p.y - instanceMatrix[3].y) / length(m[1]);
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: /* glsl */`
      ${cloud3}
      uniform vec3 uSun;
      uniform sampler2D uShadow;
      uniform mat4 uShadowTo;
      uniform vec4 uCraft;
      varying vec3 vAt, vN;
      varying float vBase;
      void main() {
        vec3 eye = normalize(cameraPosition - vAt);
        float pixel = length(fwidth(vAt));
        float grit = (puff(vAt * 78.) - .5) * (1. - smoothstep(.006, .035, pixel));
        float vein = puff(vAt * 2.8) * .48 + puff(vAt * 8.3) * .30 + puff(vAt * 24.) * .22;
        float depth = vein * .058 + .024 * grit;
        vec3 n = normalize(vN), a = cross(dFdy(vAt),n), b = cross(n,dFdx(vAt));
        float det = dot(dFdx(vAt),a);
        vec3 slope = sign(det) * (dFdx(depth) * a + dFdy(depth) * b);
        n = normalize(n - slope / max(abs(det),.0000002));
        float sun = max(0.,dot(uSun,n)), look = max(.06,dot(eye,n));
        float light = 1.;
        vec2 uv = (uShadowTo * vec4(vAt,1.)).xy * .5 + .5;
        if (all(lessThan(abs(uv-.5),vec2(.5))) && dot(vAt-uCraft.xyz,uSun)<0.)
          light -= textureLod(uShadow,uv,1.).r * uCraft.w;
        float bounce = .027 + .018 * (1.-n.y);
        float base = mix(.38,1.,smoothstep(-.33,.29,vBase));
        vec3 color = vec3(.124,.121,.116) * (.44 + 1.03*vein + .34*grit);
        gl_FragColor = vec4(color * base * (bounce + light * 2.22 * sun / (sun + look)), 1.);
      }`,
  })
}

/** A low Sun casts long shadows. Repeat the actual ground triangles under each
 * block, then measure how close the ray to the Sun passes to its centre in
 * the block's own coordinates. One draw, no second high-resolution shadow map. */
function casts(ground: ReturnType<typeof surface>, sun: T.Vector3) {
  const { col, row, nx, ny, pos } = ground
  const points: number[] = [], rays: number[] = [], corners: number[] = []
  const inv = new T.Matrix4(), d = vec(), p = vec()
  function add({ x, z, r }: Stone, at: T.Matrix4) {
    inv.copy(at).invert()
    d.copy(sun).transformDirection(inv)
    const reach = r * 1.42 / sun.y, dx = -reach * sun.x, dz = -reach * sun.z
    const x0 = Math.max(0, Math.floor(col(x + Math.min(0, dx) - r)))
    const x1 = Math.min(nx - 1, Math.ceil(col(x + Math.max(0, dx) + r)))
    const z0 = Math.max(0, Math.floor(row(z + Math.min(0, dz) - r)))
    const z1 = Math.min(ny - 1, Math.ceil(row(z + Math.max(0, dz) + r)))
    const span = x1 - x0 + 1
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      const k = points.length / 3
      p.fromBufferAttribute(pos, j * nx + i)
      points.push(p.x, p.y, p.z)
      p.applyMatrix4(inv)
      const along = p.dot(d)
      p.addScaledVector(d, -along)
      rays.push(p.x, p.y, p.z, along)
      if (i < x1 && j < z1) corners.push(k, k + span, k + 1, k + 1, k + span, k + span + 1)
    }
  }
  function finish() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    g.setAttribute('ray', new T.Float32BufferAttribute(rays, 4))
    g.setIndex(corners)
    const m = new T.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      vertexShader: /* glsl */`
        invariant gl_Position;
        attribute vec4 ray;
        varying vec4 vRay;
        void main() {
          vRay = ray;
          vec4 p = modelMatrix * vec4(position,1.);
          gl_Position = projectionMatrix * viewMatrix * p;
        }`,
      fragmentShader: /* glsl */`
        varying vec4 vRay;
        void main() {
          vec3 p = abs(vRay.xyz);
          float r = mix(length(p),max(p.x,max(p.y,p.z)),.35);
          float edge = clamp(.018 - .006 * vRay.w + .55 * fwidth(r), .018, .27);
          float alpha = (1. - smoothstep(.743-edge,.743+edge,r)) * (1. - smoothstep(0.,.58,vRay.w));
          if (alpha < .005) discard;
          gl_FragColor = vec4(.001,.001,.0018,.918*alpha);
        }`,
    })
    const mesh = new T.Mesh(g, m)
    mesh.renderOrder = 1
    return mesh
  }
  return { add, finish }
}

export function scatter(scene: T.Scene, patch: GroundPatch, step: number, rocks: Stone[], light: GroundLight, grain: T.Texture) {
  const ground = surface(patch, step), shadows = casts(ground, light.uSun.value)
  const material = basalt(light, grain), at = new T.Matrix4()
  const groups: Stone[][] = [[], [], [], [], [], []]
  for (const s of rocks) {
    const size = s.r < 0.28 ? 0 : s.r < 0.75 ? 2 : 4
    groups[size + (s.x < Math.floor(s.x) + 0.5 ? 0 : 1)].push(s)
  }
  groups.forEach((group, index) => {
    const geometry = block(61 + index, Math.floor(index / 2) + 1)
    const mesh = new T.InstancedMesh(geometry, material, group.length)
    let k = 0
    for (const s of group) {
      const { x, z, r } = s, base = ground.height(x, z)
      if (base === undefined) continue
      const roll = dice(Math.floor(1e4 * (x + z * 7)))
      const scale = vec(r, r * (0.48 + 0.39 * roll()), r * (0.64 + 0.35 * roll()))
      const q = new T.Quaternion().setFromEuler(new T.Euler(roll() * 0.52 - 0.26, roll() * 6.28, roll() * 0.6 - 0.3))
      at.compose(vec(x, base + scale.y * 0.15, z), q, scale)
      mesh.setMatrixAt(k++, at)
      shadows.add(s, at)
    }
    mesh.count = k
    scene.add(mesh)
  })
  const shade = shadows.finish()
  scene.add(shade)
  return shade
}
