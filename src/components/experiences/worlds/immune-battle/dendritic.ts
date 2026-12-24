/**
 * A dendritic cell: the scout that carries pieces of the virus into the lymph
 * node and holds them out on long arms. Its skin is worked out here from a set
 * of tapering limbs with thin webs between them.
 */
import { BufferAttribute, BufferGeometry, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Quaternion, Sphere, Vector3 } from 'three'
import { surface, type Light } from './light'
import { clamp, cloud, mix, seeded, smooth } from './math'
import { ball, skin, spread, type Grid } from './mesh'

export const arms = 13
const half = 23
type Limb = { arm: number; from: number; line: Vector3[]; thick: number; thin: number }

function skeleton() {
  const random = seeded(29), limbs: Limb[] = [], tips: Vector3[] = []
  const ways = spread(arms, random)
  ways.forEach((way, arm) => {
    way.y *= 0.92; way.z *= 0.86; way.normalize()
    const length = 14 + random() * 7.5, side = new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).cross(way).normalize(), lift = side.clone().cross(way), curl = (random() - 0.5) * 9, twist = (random() - 0.5) * 7
    const line = Array.from({ length: 9 }, (_, i) => { const t = i / 8; return way.clone().multiplyScalar(2.5 + (length - 2.5) * t).addScaledVector(side, curl * t * t + Math.sin(t * 5 + arm) * 0.7 * t).addScaledVector(lift, twist * t * t) })
    limbs.push({ arm, from: 0, line, thick: 2.1 + random() * 0.7, thin: 0.42 })
    tips.push(line[8]!.clone())
    // Many arms fork.
    for (const at of random() < 0.75 ? [4, 6] : [5]) {
      const root = line[at]!, out = line[at + 1]!.clone().sub(root).normalize().addScaledVector(side, (random() < 0.5 ? -1 : 1) * (0.8 + random() * 0.5)).addScaledVector(lift, (random() - 0.5) * 1.4).normalize(), reach = 3.6 + random() * 4
      limbs.push({ arm, from: at / 8, line: Array.from({ length: 5 }, (_, i) => root.clone().addScaledVector(out, reach * i / 4).addScaledVector(side, Math.sin(i * 0.9) * 0.35)), thick: 0.85, thin: 0.32 })
    }
  })
  return { limbs, tips, ways }
}

function sculpt(step: number) {
  const { limbs, tips, ways } = skeleton(), n = Math.ceil(half * 2 / step) + 1, grid: Grid = { size: [n, n, n], low: [-half, -half, -half], step, field: new Float32Array(n * n * n) }
  const { field } = grid, k = 2.6, web = new Float32Array(field.length)
  /** Adds one round-ended rod to the field, thinner towards its end. */
  const rod = (a: Vector3, b: Vector3, ra: number, rb: number, into = field, fused = true) => {
    const reach = Math.max(ra, rb) + 1.7, lo = [Math.min(a.x, b.x), Math.min(a.y, b.y), Math.min(a.z, b.z)].map(v => Math.max(0, Math.floor((v - reach + half) / step))), hi = [Math.max(a.x, b.x), Math.max(a.y, b.y), Math.max(a.z, b.z)].map(v => Math.min(n - 1, Math.ceil((v + reach + half) / step)))
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, long = dx * dx + dy * dy + dz * dz || 1e-6
    for (let z = lo[2]!; z <= hi[2]!; z++) for (let y = lo[1]!; y <= hi[1]!; y++) for (let x = lo[0]!; x <= hi[0]!; x++) {
      const px = x * step - half - a.x, py = y * step - half - a.y, pz = z * step - half - a.z, t = clamp((px * dx + py * dy + pz * dz) / long)
      const d = Math.sqrt((px - dx * t) ** 2 + (py - dy * t) ** 2 + (pz - dz * t) ** 2) - mix(ra, rb, t); if (d > 1.7) continue
      const at = x + n * (y + n * z), value = Math.exp(-k * d)
      if (fused) into[at]! += value; else if (value > into[at]!) into[at] = value
    }
  }
  rod(new Vector3(-2.6, -0.6, 0), new Vector3(2.6, 0.7, 0.3), 4.6, 4.1)
  for (const { line, thick, thin } of limbs) for (let i = 0; i + 1 < line.length; i++) { const last = line.length - 1, at = (j: number) => mix(thick, thin, (j / last) ** 0.62) * (0.86 + 0.3 * cloud(j * 1.7 + thick * 40, 0, 0)); rod(line[i]!, line[i + 1]!, at(i), at(i + 1)) }
  // Webs between arms that leave the body close together.
  const main = limbs.filter(limb => limb.from === 0)
  for (let i = 0; i < arms; i++) for (let j = i + 1; j < arms; j++) {
    if (ways[i]!.angleTo(ways[j]!) > 0.98) continue
    const a = main[i]!.line, b = main[j]!.line, point = (line: Vector3[], t: number) => { const s = t * 8, m = Math.min(7, Math.floor(s)); return line[m]!.clone().lerp(line[m + 1]!, s - m) }
    for (let t = 0.06; t < 0.62; t += 0.02) for (let s = 0.04; s < 0.97; s += 0.028) {
      // The free edge hangs between the arms like a sail.
      if (t > 0.6 - 0.34 * Math.sin(s * Math.PI) + 0.1 * cloud(s * 5 + i * 3, j * 3, 0)) continue
      const p = point(a, t).lerp(point(b, t), s), out = p.clone().normalize(), wave = (cloud(p.x * 0.42 + i * 5, p.y * 0.42, p.z * 0.42) - 0.5) * 3.4 * Math.sin(s * Math.PI)
      p.add(new Vector3().crossVectors(out, new Vector3().subVectors(b[4]!, a[4]!)).normalize().multiplyScalar(wave))
      rod(p, p, 0.22, 0.22, web, false)
    }
  }
  for (let i = 0; i < field.length; i++) field[i] = field[i]! + web[i]! - 1
  const made = skin(grid), at = made.getAttribute('position'), normal = made.getAttribute('normal'), count = at.count
  const arm = new Float32Array(count), along = new Float32Array(count), open = new Float32Array(count), p = new Vector3(), q = new Vector3(), near = new Vector3()
  const belongs = (p: Vector3) => {
    let best = 1e9, whose = 0, far = 0
    for (const { arm: a, line, from } of limbs) for (let i = 0; i + 1 < line.length; i++) {
      const start = line[i]!, d = q.subVectors(line[i + 1]!, start), t = clamp(near.subVectors(p, start).dot(d) / d.lengthSq()), away = near.addScaledVector(d, -t).length()
      if (away < best) { best = away; whose = a; far = from === 0 ? (i + t) / (line.length - 1) : from + (1 - from) * (i + t) / (line.length - 1) }
    }
    return [whose, far * smooth(4.5, 8, p.length())] as const
  }
  const inside = (x: number, y: number, z: number) => { const i = Math.round((x + half) / step), j = Math.round((y + half) / step), l = Math.round((z + half) / step); return i < 0 || j < 0 || l < 0 || i >= n || j >= n || l >= n ? 0 : +(field[i + n * (j + n * l)]! > 0) }
  const rays = spread(18)
  for (let i = 0; i < count; i++) {
    p.fromBufferAttribute(at, i); const [a, t] = belongs(p); arm[i] = a; along[i] = t
    // How much of the open side is blocked by other parts of the cell.
    let clear = 0, all = 0; q.fromBufferAttribute(normal, i)
    for (const ray of rays) { const w = ray.dot(q); if (w < 0.1) continue; all += w; let free = 1; for (const d of [1.2, 2.3, 3.8, 6]) if (inside(p.x + ray.x * d + q.x * 0.35, p.y + ray.y * d + q.y * 0.35, p.z + ray.z * d + q.z * 0.35)) { free = 0.12 + d * 0.07; break } clear += w * free }
    open[i] = clear / all
  }
  made.setAttribute('aArm', new BufferAttribute(arm, 1)); made.setAttribute('aAlong', new BufferAttribute(along, 1)); made.setAttribute('aOpen', new BufferAttribute(open, 1))
  return { made, tips, limbs, belongs }
}

/** Hair-thin feelers at the ends of the arms. */
function feelers(limbs: Limb[]) {
  const random = seeded(5), points: number[] = [], normals: number[] = [], arm: number[] = [], along: number[] = [], open: number[] = [], index: number[] = []
  for (const { arm: a, line, from, thick, thin } of limbs) for (let c = 0; c < (from ? 5 : 13); c++) {
    const t = 0.38 + 0.62 * random() ** 0.7, s = t * (line.length - 1), i = Math.min(line.length - 2, Math.floor(s)), root = line[i]!.clone().lerp(line[i + 1]!, s - i), run = line[i + 1]!.clone().sub(line[i]!).normalize()
    const axis = new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).cross(run).normalize().addScaledVector(run, 0.35 + random() * 0.9).normalize(), u = new Vector3(axis.z, 0, -axis.x).normalize(), v = axis.clone().cross(u)
    const long = 1.3 + random() ** 2 * 3.4, wide = 0.09 + random() * 0.05, bend = u.clone().multiplyScalar((random() - 0.5) * long * 0.6).addScaledVector(v, (random() - 0.5) * long * 0.6), first = points.length / 3, rings = 4, far = from === 0 ? t : from + (1 - from) * t
    root.addScaledVector(axis, mix(thick, thin, t ** 0.62) * 0.6)
    for (let r = 0; r <= rings; r++) for (let k = 0; k < 4; k++) {
      const h = r / rings, turn = k / 4 * Math.PI * 2, out = u.clone().multiplyScalar(Math.cos(turn)).addScaledVector(v, Math.sin(turn)), p = root.clone().addScaledVector(axis, long * h).addScaledVector(bend, h * h).addScaledVector(out, wide * (1.5 - h))
      points.push(p.x, p.y, p.z); normals.push(out.x, out.y, out.z); arm.push(a); along.push(far + h * 0.12); open.push(0.6 + 0.4 * h)
      if (r < rings) { const a0 = first + r * 4 + k, b0 = first + r * 4 + (k + 1) % 4; index.push(a0, b0, a0 + 4, b0, b0 + 4, a0 + 4) }
    }
  }
  const made = new BufferGeometry()
  for (const [name, list, size] of [['position', points, 3], ['normal', normals, 3], ['aArm', arm, 1], ['aAlong', along, 1], ['aOpen', open, 1]] as const) made.setAttribute(name, new BufferAttribute(new Float32Array(list), size))
  made.setIndex(index)
  return made
}

const move = /* glsl */ `
  uniform vec3 uReach[${arms}]; uniform float uLife;
  vec3 limb(vec3 p, float arm, float along) {
    vec3 reach = uReach[int(arm + .5)]; float far = along * along * (1.6 - .6 * along), clock = uSeconds * .55 + arm * 2.4;
    // Arms are never still; the wave runs out along them.
    vec3 sway = vec3(sin(clock + along * 2.6), sin(clock * .83 + along * 3.1 + 2.), cos(clock * .71 + along * 2.2)) * 1.25;
    return p + (reach + sway * uLife) * far;
  }`

export function createScout(light: Light, detail: number) {
  const { made, tips, limbs } = sculpt(detail < 1 ? 0.5 : 0.36), group = new Group(), reach = { value: Array.from({ length: arms }, () => new Vector3()) }, life = { value: 1 }, own = { value: 0 }
  const vertexShader = /* glsl */ `
    attribute float aArm, aAlong, aOpen; varying vec3 vNormal, vView, vOwn; varying float vOpen, vAlong; ${move}
    void main() {
      vec3 folds = bumps(position * .85), n = normalize(normal - folds * .22), p = limb(position, aArm, aAlong);
      p += normal * (cloud(position * 1.15) - .5) * .5;
      vec4 seen = modelViewMatrix * vec4(p, 1.);
      vNormal = normalMatrix * n; vView = -seen.xyz; vOwn = position; vOpen = aOpen; vAlong = aAlong;
      gl_Position = projectionMatrix * seen;
    }`
  const fragmentShader = /* glsl */ `
    varying vec3 vNormal, vView, vOwn; varying float vOpen, vAlong; uniform float uOwn;
    void main() {
      vec3 v = normalize(vView), n = normalize(vNormal); if (!gl_FrontFacing) n = -n;
      vec3 b = bumps(vOwn * 2.6) * .55 + bumps(vOwn * 7.) * .3; n = normalize(n - (b - dot(b, n) * n) * .42);
      float grain = cloud(vOwn * 2.6), open = clamp(vOpen * (.62 + .55 * grain), 0., 1.);
      vec3 colour = mix(vec3(.84, .60, .52), vec3(1.02, .93, .82), smoothstep(.15, .85, vAlong * .7 + open * .5));
      vec3 c = lit(colour, n, v, open, .35 + vAlong * .5);
      gl_FragColor = vec4(haze(c, length(vView), gl_FragCoord.xy), 1.);
    }`
  const uniforms = { uReach: reach, uLife: life, uOwn: own }, coat = surface(light, { vertexShader, fragmentShader, uniforms, side: 2 }), fine = feelers(limbs)
  for (const shape of [made, fine]) { const mesh = new Mesh(shape, coat); mesh.frustumCulled = false; group.add(mesh) }

  // Pieces of the virus, held out on the arms. Drawn far larger than life.
  const random = seeded(77), at = made.getAttribute('position'), normal = made.getAttribute('normal'), along = made.getAttribute('aAlong'), arm = made.getAttribute('aArm'), chosen: number[] = []
  while (chosen.length < 520) { const i = Math.floor(random() * at.count); if (along.getX(i) > 0.12 && random() < 0.25 + along.getX(i)) chosen.push(i) }
  const knob = ball(1), pieces = new InstancedBufferGeometry(); pieces.index = knob.getIndex(); pieces.setAttribute('position', knob.getAttribute('position'))
  const where = new Float32Array(chosen.length * 4), facing = new Float32Array(chosen.length * 4), turn = new Quaternion(), up = new Vector3(0, 1, 0), n = new Vector3()
  chosen.forEach((i, k) => { n.fromBufferAttribute(normal, i); turn.setFromUnitVectors(up, n); where.set([at.getX(i) + n.x * 0.1, at.getY(i) + n.y * 0.1, at.getZ(i) + n.z * 0.1, arm.getX(i) + Math.min(0.49, along.getX(i) * 0.49)], k * 4); facing.set([turn.x, turn.y, turn.z, turn.w], k * 4) })
  pieces.setAttribute('iAt', new InstancedBufferAttribute(where, 4)); pieces.setAttribute('iTurn', new InstancedBufferAttribute(facing, 4)); pieces.instanceCount = chosen.length; pieces.boundingSphere = new Sphere(new Vector3(), 1e5)
  const glow = surface(light, {
    uniforms, vertexShader: /* glsl */ `
      attribute vec4 iAt, iTurn; varying vec3 vNormal, vView; ${move}
      void main() { float arm = floor(iAt.w + .25), along = clamp((iAt.w - arm) / .49, 0., 1.); vec3 p = limb(iAt.xyz, arm, along) + spin(iTurn, position * vec3(.15, .24, .15));
        vec4 seen = modelViewMatrix * vec4(p, 1.); vNormal = normalMatrix * spin(iTurn, normalize(position / vec3(.15, .24, .15))); vView = -seen.xyz; gl_Position = projectionMatrix * seen; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vNormal, vView;
      void main() { vec3 n = normalize(vNormal), v = normalize(vView), c = lit(vec3(.42, .95, .36), n, v, 1., .4) + vec3(.16, .55, .14) * .55; gl_FragColor = vec4(haze(c, length(vView), gl_FragCoord.xy), 1.); }`,
  })
  const dots = new Mesh(pieces, glow); dots.frustumCulled = false; group.add(dots)
  return { group, tips, reach: reach.value, life, dispose() { made.dispose(); fine.dispose(); pieces.dispose(); coat.dispose(); glow.dispose() } }
}
