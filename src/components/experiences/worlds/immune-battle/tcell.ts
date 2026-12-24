/**
 * A lymphocyte: a ball about 7 micrometres wide, covered in short fingers. The
 * fingers are drawn at their measured length and number (0.3 to 0.4 micrometres,
 * 2 to 4 on every square micrometre; Majstoravich et al. 2004), a little thicker
 * than in life so that they show.
 */
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Sphere, Vector3, type PerspectiveCamera } from 'three'
import { surface, type Light } from './light'
import { cloud, seeded } from './math'
import { ball, spread } from './mesh'

export const lymphocyte = { radius: 3.5, fingerLength: 0.35, fingersPerArea: 3 }

/** `sides` 0 leaves the fingers out and lets the picture suggest them. */
function build(detail: number, sides: number, share: number, rings: number) {
  const random = seeded(11), { radius, fingerLength, fingersPerArea } = lymphocyte
  const points: number[] = [], normals: number[] = [], open: number[] = [], index: number[] = []
  const height = (d: Vector3) => radius * (1 + (cloud(d.x * 2.1 + 7, d.y * 2.1, d.z * 2.1) - 0.5) * 0.12 + (cloud(d.x * 6 + 3, d.y * 6, d.z * 6) - 0.5) * 0.035)
  const body = ball(detail), at = body.getAttribute('position'), d = new Vector3()
  for (let i = 0; i < at.count; i++) {
    d.fromBufferAttribute(at, i).normalize()
    const h = height(d), e = 0.02, a = new Vector3(d.z, 0, -d.x).normalize(), b = a.clone().cross(d)
    const slopeA = (height(d.clone().addScaledVector(a, e).normalize()) - h) / e / h, slopeB = (height(d.clone().addScaledVector(b, e).normalize()) - h) / e / h
    const n = d.clone().addScaledVector(a, -slopeA).addScaledVector(b, -slopeB).normalize()
    points.push(d.x * h, d.y * h, d.z * h); normals.push(n.x, n.y, n.z); open.push(sides ? 0.34 : 0.62)
  }
  index.push(...(body.getIndex()!.array as unknown as number[]))
  if (sides) {
    const count = Math.round(4 * Math.PI * radius * radius * fingersPerArea * share)
    for (const root of spread(count, random)) {
      root.x += (random() - 0.5) * 0.13; root.y += (random() - 0.5) * 0.13; root.z += (random() - 0.5) * 0.13; root.normalize()
      // They stand in loose tufts, as in the photographs.
      if (cloud(root.x * 4 + 20, root.y * 4, root.z * 4) < 0.24) continue
      const lean = new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(0.95), axis = root.clone().add(lean).normalize()
      const u = new Vector3(axis.z, 0, -axis.x).normalize(), v = axis.clone().cross(u), length = fingerLength * (0.75 + random() * 0.8), wide = 0.088 * (0.85 + random() * 0.4) / Math.sqrt(Math.min(1, share * 1.4))
      const base = root.clone().multiplyScalar(height(root) - 0.05), start = points.length / 3, bend = u.clone().multiplyScalar((random() - 0.5) * 0.22)
      for (let r = 0; r <= rings; r++) {
        const t = r / rings, thick = wide * (r === 0 ? 1.3 : r === rings ? 0.72 : 0.98)
        for (let s = 0; s < sides; s++) {
          const turn = s / sides * Math.PI * 2, out = u.clone().multiplyScalar(Math.cos(turn)).addScaledVector(v, Math.sin(turn)), p = base.clone().addScaledVector(axis, length * t).addScaledVector(bend, t * t).addScaledVector(out, thick)
          out.addScaledVector(axis, r === rings ? 0.9 : 0.1).normalize()
          points.push(p.x, p.y, p.z); normals.push(out.x, out.y, out.z); open.push((sides > 3 ? 0.4 : 0.3) + (sides > 3 ? 0.6 : 0.7) * t)
        }
      }
      const p = base.clone().addScaledVector(axis, length + wide * 0.55).add(bend), tip = points.length / 3
      points.push(p.x, p.y, p.z); normals.push(axis.x, axis.y, axis.z); open.push(1)
      for (let r = 0; r < rings; r++) for (let s = 0; s < sides; s++) {
        const a = start + r * sides + s, b = start + r * sides + (s + 1) % sides
        index.push(a, b, a + sides, b, b + sides, a + sides)
      }
      for (let s = 0; s < sides; s++) index.push(start + rings * sides + s, start + rings * sides + (s + 1) % sides, tip)
    }
  }
  const made = new BufferGeometry()
  made.setAttribute('position', new BufferAttribute(new Float32Array(points), 3))
  made.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3))
  made.setAttribute('aOpen', new BufferAttribute(new Float32Array(open), 1))
  made.setIndex(points.length / 3 > 65535 ? new BufferAttribute(new Uint32Array(index), 1) : new BufferAttribute(new Uint16Array(index), 1))
  return made
}

const vertexShader = /* glsl */ `
  attribute float aOpen; attribute vec4 iPlace, iTurn, iBody, iLook;
  /* iPlace: where, and how large. iTurn: which way it heads. iBody: how stretched, how far apart the two halves of a dividing cell are, which side is flat, a number of its own.
     iLook: hue, how worn, how golden, how much it is a mere picture. */
  varying vec3 vNormal, vView, vOwn; varying float vOpen; varying vec4 vLook; varying float vOwnSeed;
  void main() {
    vec3 p = position, n = normal; float r = ${lymphocyte.radius.toFixed(2)}, t = p.x / r, s = iBody.x;
    // A crawling lymphocyte: broad in front, drawn out to a stub behind.
    float slim = mix(1., .9 + .16 * t - .34 * smoothstep(.1, -1., t), s), reach = mix(1., 1.16 + .3 * smoothstep(-.15, -1., t), s);
    p = vec3(p.x * reach, p.yz * slim); n = normalize(vec3(n.x / reach, n.yz / slim));
    float sway = uSeconds * 1.7 + iBody.w * 40.;
    p.y += s * r * .34 * t * t * sin(sway); p.z += s * r * .3 * t * t * cos(sway * .83 + 1.);
    // Fingers sway a little, and the whole outline is never still.
    float loose = smoothstep(.4, 1., aOpen);
    p += (vec3(cloud(position * 1.7 + uSeconds * .9), cloud(position * 1.7 + 9. + uSeconds * .8), cloud(position * 1.7 + 19. - uSeconds * .85)) - .5) * loose * .2;
    vec3 way = normalize(position); float swell = cloud(way * 1.4 + iBody.w * 60. + uSeconds * .32) - .5; p += way * swell * r * .16;
    // Two halves coming apart: each is flat where it faces the other.
    if (iBody.z != 0.) {
      float side = iBody.z, gap = p.x * side + iBody.y * r;
      if (gap < 0.) { p.x -= gap * side * .96; n = normalize(mix(n, vec3(-side, 0., 0.), .7)); }
    }
    vec4 seen = modelViewMatrix * vec4(iPlace.xyz + spin(iTurn, p) * iPlace.w, 1.);
    vNormal = normalMatrix * spin(iTurn, n); vView = -seen.xyz; vOwn = position; vOpen = aOpen; vLook = iLook; vOwnSeed = iBody.w;
    gl_Position = projectionMatrix * seen;
  }`
const fragmentShader = /* glsl */ `
  varying vec3 vNormal, vView, vOwn; varying float vOpen; varying vec4 vLook; varying float vOwnSeed;
  uniform float uDim;
  vec3 family(float h) {
    // Every cell carries a receptor of its own, so every cell has a tint of its own. Gold is kept for the one that fits.
    vec3 a = vec3(.36, .50, .80), b = vec3(.52, .46, .84), c = vec3(.30, .62, .74), d = vec3(.72, .52, .78);
    h = fract(h) * 4.; return h < 1. ? mix(a, b, h) : h < 2. ? mix(b, c, h - 1.) : h < 3. ? mix(c, d, h - 2.) : mix(d, a, h - 3.);
  }
  void main() {
    vec3 v = normalize(vView), n = normalize(vNormal);
    float open = vOpen;
    #ifdef FAR
      vec3 b = bumps(vOwn * 5.6 + vOwnSeed * 30.) * .8 + bumps(vOwn * 1.9 + vOwnSeed * 30.) * .35; n = normalize(n - (b - dot(b, n) * n) * .5);
      open = .3 + .68 * cloud(vOwn * 5.6 + vOwnSeed * 30.);
    #else
      vec3 b = bumps(vOwn * 5.); n = normalize(n - (b - dot(b, n) * n) * .16);
    #endif
    vec3 colour = family(vLook.x) * (.86 + .28 * fract(vLook.x * 17.));
    colour = mix(colour, vec3(dot(colour, vec3(.3, .5, .2))) * vec3(.62, .58, .66), vLook.y * .72);
    vec3 gold = mix(vec3(.95, .52, .10), vec3(1.25, .86, .34), open);
    colour = mix(colour, gold, vLook.z);
    vec3 c = lit(colour, n, v, open, .5);
    c += gold * vLook.z * (.12 + .5 * pow(1. - clamp(dot(n, v), 0., 1.), 2.5)) * vLook.w;
    c *= 1. - uDim * (1. - vLook.z);
    gl_FragColor = vec4(haze(c, length(vView), gl_FragCoord.xy), 1.);
  }`

/** What is known about each cell to draw it: 16 numbers, in the order of the shader above. */
export const width = 16
const kinds = [
  // How large a cell must look, in parts of the height of the picture, to be drawn this well.
  { from: 0.2, detail: 26, sides: 7, share: 1, rings: 4, most: 9 },
  { from: 0.075, detail: 12, sides: 4, share: 1, rings: 2, most: 90 },
  { from: 0.03, detail: 6, sides: 3, share: 1, rings: 1, most: 460 },
  { from: 0, detail: 3, sides: 0, share: 0, rings: 1, most: 8192 },
] as const

/** Draws many cells at once, the near ones finely and the far ones simply. */
export function createFlock(light: Light, detail: number, most = 4200) {
  const group = new Group(), dim = { value: 0 }
  const levels = kinds.map(kind => {
    const shape = build(Math.max(2, Math.round(kind.detail * (detail < 1 ? 0.75 : 1))), kind.sides, kind.share * (detail < 1 ? 0.8 : 1), kind.rings), room = Math.min(most, Math.ceil(kind.most * (kind.from ? detail : 1)))
    const geometry = new InstancedBufferGeometry()
    geometry.index = shape.index
    for (const name of ['position', 'normal', 'aOpen']) geometry.setAttribute(name, shape.getAttribute(name))
    const lists = ['iPlace', 'iTurn', 'iBody', 'iLook'].map(name => { const list = new InstancedBufferAttribute(new Float32Array(room * 4), 4); list.setUsage(DynamicDrawUsage); geometry.setAttribute(name, list); return list })
    geometry.instanceCount = 0; geometry.boundingSphere = new Sphere(new Vector3(), 1e5)
    const material = surface(light, { vertexShader, fragmentShader, uniforms: { uDim: dim }, ...(kind.sides ? {} : { defines: { FAR: 1 } }) }), mesh = new Mesh(geometry, material)
    mesh.frustumCulled = false; group.add(mesh)
    return { ...kind, room, geometry, lists, material, used: 0 }
  })
  const eye = new Vector3(), ahead = new Vector3(), up = new Vector3(), right = new Vector3(), tally = new Uint16Array(256), who = new Uint32Array(most), how = new Float32Array(most)
  return {
    group, dim,
    /** `cells` holds 16 numbers for each cell; those outside the picture are left out. The largest in the picture are drawn best, and from `first` on they go before the others. */
    draw(cells: Float32Array, count: number, camera: PerspectiveCamera, first = count) {
      camera.updateMatrixWorld(); eye.setFromMatrixPosition(camera.matrixWorld); camera.getWorldDirection(ahead)
      const tall = 1 / Math.tan(camera.fov * Math.PI / 360); up.setFromMatrixColumn(camera.matrixWorld, 1); right.setFromMatrixColumn(camera.matrixWorld, 0)
      for (const level of levels) level.used = 0
      tally.fill(0); let shown = 0
      const x0 = camera.view?.enabled ? camera.view.offsetX / camera.view.fullWidth * 2 : 0, y0 = camera.view?.enabled ? -camera.view.offsetY / camera.view.fullHeight * 2 : 0
      for (let i = 0, at = 0; i < count; i++, at += width) {
        const size = cells[at + 3]!; if (size <= 0) continue
        const x = cells[at]! - eye.x, y = cells[at + 1]! - eye.y, z = cells[at + 2]! - eye.z, deep = x * ahead.x + y * ahead.y + z * ahead.z, reach = lymphocyte.radius * size * 1.7
        if (deep < 1.5 + reach) continue
        const edge = (deep + reach) / tall
        if (Math.abs(x * up.x + y * up.y + z * up.z - y0 * deep / tall) > edge + reach || Math.abs(x * right.x + y * right.y + z * right.z - x0 * deep / tall * camera.aspect) > edge * camera.aspect + reach) continue
        const seen = lymphocyte.radius * size * tall / deep * (i >= first ? 1.35 : 1); who[shown] = at; how[shown++] = seen; tally[Math.min(255, Math.floor(seen * 700))]!++
      }
      // How large a cell must look to be among those drawn best.
      const bars = [0, 0, 0], last = levels.length - 1; let sum = 0, rooms = levels[0]!.room
      for (let b = 255, k = 0; b >= 0 && k < last; b--) { sum += tally[b]!; while (k < last && sum > rooms * 0.98) { bars[k++] = (b + 1) / 700; rooms += levels[k]!.room } }
      for (let n = 0; n < shown; n++) {
        const seen = how[n]!; let k = 0; while (k < last && (seen < bars[k]! || seen < levels[k]!.from || levels[k]!.used >= levels[k]!.room)) k++
        const level = levels[k]!; if (level.used >= level.room) continue
        for (let l = 0; l < 4; l++) { const list = level.lists[l]!.array as Float32Array, to = level.used * 4, from = who[n]! + l * 4; list[to] = cells[from]!; list[to + 1] = cells[from + 1]!; list[to + 2] = cells[from + 2]!; list[to + 3] = cells[from + 3]! }
        level.used++
      }
      for (const level of levels) { level.geometry.instanceCount = level.used; for (const list of level.lists) { list.clearUpdateRanges(); list.addUpdateRange(0, level.used * 4); list.needsUpdate = true } }
    },
    counts: () => levels.map(level => level.used),
    dispose() { for (const level of levels) { level.geometry.dispose(); level.material.dispose() } },
  }
}
