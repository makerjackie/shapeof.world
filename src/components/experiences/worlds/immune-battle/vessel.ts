/**
 * A small vein, cut open along its length. White blood cells roll along the
 * wall, stop where the wall calls for help, and squeeze out between two of its
 * cells. Lengths are micrometres; the flow runs towards +x, the wall is lowest
 * at y = 0 and the cut is just in front of z = 0.
 */
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, LatheGeometry, Mesh, Quaternion, Sphere, Vector2, Vector3, type PerspectiveCamera } from 'three'
import { surface, type Light } from './light'
import { clamp, ease, mix, seeded, smooth } from './math'
import { ball } from './mesh'
import type { Place, Size } from './places'
import type { Shot } from './rig'

/** A vein just behind the capillaries, about 38 micrometres wide; its wall is less than one micrometre thick. */
const tube = 19, thick = 0.85, cutAt = 1.7, half = 78
/** A neutrophil is about 9 micrometres across. */
const radius = 4.5
/** Rolling is shown at its real speed, micrometres per second. Later steps are sped up. */
export const roll = 5
const lasts = { stop: 1.4, crawl: 2.2, cross: 8, leave: 9 }
/** Squeezing through takes about six minutes in life (Woodfin et al. 2011, mice). */
export const hurry = Math.round(6 * 60 / lasts.cross / 5) * 5
export type VesselStep = 'roll' | 'stop' | 'cross' | 'out'
export type VesselReport = { step: VesselStep; through: number }
type White = { step: 'wait' | 'roll' | 'stop' | 'crawl' | 'cross' | 'leave' | 'away'; clock: number; x: number; y: number; z: number; turn: number; aside: number; pace: number; seed: number; flat: number; speed: number }

export function createVessel(light: Light, detail: number) {
  const group = new Group(), random = seeded(17), rough = detail < 1, trash: { dispose(): void }[] = []
  const whites: White[] = Array.from({ length: 5 }, (_, i) => ({ step: 'wait', clock: 0, x: 0, y: 0, z: 0, turn: random() * 6, aside: [0, 7, -6, 4, -9][i]!, pace: 0.85 + random() * 0.3, seed: random(), flat: 0, speed: 0 }))
  const state = { seconds: 0, site: 6, alarm: 1, x: -6, next: 0, near: 0, slim: false }
  Object.assign(whites[0]!, { step: 'roll', x: -14 }); Object.assign(whites[1]!, { step: 'roll', x: -62 }); state.next = 19
  const holes = { value: whites.map(() => new Vector2(0, 0)) }, call = { value: new Vector2(state.site, 1) }, along = { value: 0 }

  // The wall: thin cells, long in the direction of the flow, joined edge to edge.
  const wide = rough ? 200 : 320, inside = rough ? 76 : 108, rim = 6, below = 12, rows = inside + rim + below, wall = new BufferGeometry()
  { const p: number[] = [], index: number[] = []
    for (let r = 0; r <= rows; r++) {
      const over = clamp((r - inside) / rim), under = Math.max(0, r - inside - rim) / below, t = Math.min(1, r / inside), arc = r <= inside ? mix(-tube * 2.8, cutAt, 1 - (1 - t) ** 1.7) : cutAt + Math.sin(over * Math.PI) * 0.4 - under * 9, deep = (1 - Math.cos(over * Math.PI)) / 2
      for (let c = 0; c <= wide; c++) { p.push((c / wide - 0.5) * 2 * half, arc, deep); if (r < rows && c < wide) { const i = r * (wide + 1) + c; index.push(i, i + wide + 1, i + 1, i + 1, i + wide + 1, i + wide + 2) } }
    }
    wall.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); wall.setIndex(new BufferAttribute(new Uint32Array(index), 1)); wall.boundingSphere = new Sphere(new Vector3(), 1e5) }
  const tiles = /* glsl */ `
    /* Where on its cell a point lies: along, across, and a number of its own. */
    vec3 tile(vec2 at) { at.y += .5 * sin(at.x * .19) + .35 * sin(at.x * .47 + 1.); float row = floor(at.y / 11.), x = at.x / 37. + row * .43 + .06 * sin(at.y * 1.1); return vec3(fract(x), fract(at.y / 11.), hash(vec3(floor(x), row, 3.))); }
    float seam(vec3 t) { return min(min(t.x, 1. - t.x) * 37., min(t.y, 1. - t.y) * 11.); }`
  const wallSkin = surface(light, {
    side: 2, uniforms: { uHole: holes, uCall: call, uAlong: along },
    vertexShader: /* glsl */ `${tiles} uniform vec2 uHole[5], uCall; uniform float uAlong; varying vec3 vNormal, vView; varying vec2 vAt; varying float vDeep;
      vec3 sheet(vec2 at, float deep) {
        vec3 t = tile(at); float edge = seam(t), h = .28 * exp(-edge * edge * 5.) + 1.5 * exp(-pow((t.x - .5) * 37. / 5., 2.) - pow((t.y - .5) * 11. / 2.5, 2.)) + .22 * cloud(vec3(at * .9, 1.));
        vec2 to = at; float cut = 0.;
        for (int i = 0; i < 5; i++) { vec2 off = at - vec2(uHole[i].x, 0.); float d = length(off), open = uHole[i].y * 1.35; to += off / max(d, .05) * open * exp(-d * .55); h += uHole[i].y * .75 * exp(-pow((d - .7) * .8, 2.)); cut += uHole[i].y * exp(-pow(off.x / 2.6, 2.)); }
        to.y -= cut * 1.9 * smoothstep(-7., 1.7, at.y);
        h -= deep * ${thick.toFixed(2)} + deep * h; float a = to.y / ${tube.toFixed(1)}, r = ${tube.toFixed(1)} - h; return vec3(to.x, ${tube.toFixed(1)} - r * cos(a), r * sin(a)); }
      void main() { vec2 at = vec2(position.x + uAlong, position.y); vec3 p = sheet(at, position.z), a = sheet(at + vec2(.18, 0.), position.z) - p, b = sheet(at + vec2(0., .18), position.z) - p; vec3 n = normalize(cross(b, a)); n = mix(n, vec3(0., 0., 1.), sin(position.z * 3.1416)); if (position.z > .9) n = -n;
        vec4 seen = modelViewMatrix * vec4(p, 1.); vNormal = normalMatrix * n; vView = -seen.xyz; vAt = at; vDeep = position.z; gl_Position = projectionMatrix * seen; }`,
    fragmentShader: /* glsl */ `${tiles} uniform vec2 uCall; varying vec3 vNormal, vView; varying vec2 vAt; varying float vDeep;
      void main() { vec3 n = normalize(vNormal), v = normalize(vView), t = tile(vAt); if (dot(n, v) < 0.) n = -n; float edge = seam(t); vec3 q = vec3(vAt * vec2(1.4, 2.6), vDeep * 3.); vec3 b = bumps(q) * .8; n = normalize(n - (b - dot(b, n) * n) * .45);
        float called = uCall.y * exp(-pow((vAt.x - uCall.x) / 13., 2.) - pow(vAt.y / 15., 2.));
        vec3 colour = mix(vec3(.80, .43, .42), vec3(.88, .55, .48), t.z); colour = mix(colour, vec3(1., .74, .42), called * .7); colour = mix(colour, vec3(.95, .70, .62), exp(-edge * edge * 6.) * .5);
        // The wall calls by putting sticky molecules on its surface.
        float dots = smoothstep(.70, .82, cloud(vec3(vAt * 2.6, 4.))) * called; vec3 c = lit(colour, n, v, .72 - .4 * exp(-edge * edge * 9.) + .3 * t.z, .4) + vec3(1., .62, .25) * (dots * .42 + called * .07);
        gl_FragColor = vec4(haze(c, length(vView), gl_FragCoord.xy), 1.); }`,
  })
  const wallMesh = new Mesh(wall, wallSkin); wallMesh.frustumCulled = false; group.add(wallMesh); trash.push(wall, wallSkin)

  // Outside: ropes of collagen, in tiles that repeat along the vessel.
  const span = 104, ropes = new InstancedBufferGeometry()
  { const p: number[] = [], n: number[] = [], index: number[] = [], sides = 5, steps = 30
    for (let k = 0; k < (rough ? 46 : 84); k++) {
      const z = 5 - random() ** 1.3 * 62, wideR = 0.14 + random() ** 3 * 0.75, y = -2.6 - wideR - random() * 27 + (z < -16 ? (random() * 0.8) * (-16 - z) * 0.9 : 0), lean = Math.round((random() - 0.5) * 1.2), rise = (random() - 0.5) * 7, a = random() * 6.3, b = random() * 6.3, first = p.length / 3, way = random() < 0.24 ? 1 : 0
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, w = t * Math.PI * 2, x = way ? k * 7.3 % span + Math.sin(w + a) * 6 : (t - 0.5) * span, cy = Math.min(-2.2 - wideR, way ? -3 - t * 40 : y + Math.sin(w + a) * rise * 0.5 + Math.sin(w * 2 + b) * 0.9) , cz = way ? z + Math.cos(w * 0.5 + b) * 6 : z + Math.sin(w + b) * 3 + lean * 0
        const u = way ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0), v = new Vector3(0, 0, 1)
        for (let s = 0; s < sides; s++) { const q = s / sides * Math.PI * 2, o = u.clone().multiplyScalar(Math.cos(q)).addScaledVector(v, Math.sin(q)); p.push(x + o.x * wideR, (z < -tube - 3 ? cy : Math.min(cy, -2.2 - wideR)) + o.y * wideR, cz + o.z * wideR); n.push(o.x, o.y, o.z); if (i < steps) { const e = first + i * sides + s, f = first + i * sides + (s + 1) % sides; index.push(e, f, e + sides, f, f + sides, e + sides) } }
      }
    }
    ropes.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); ropes.setAttribute('normal', new BufferAttribute(new Float32Array(n), 3)); ropes.setIndex(index); ropes.setAttribute('iTile', new InstancedBufferAttribute(new Float32Array([0, 1, -1]), 1)); ropes.instanceCount = 3; ropes.boundingSphere = new Sphere(new Vector3(), 1e5) }
  const ropeSkin = surface(light, {
    side: 2, uniforms: { uAlong: along },
    vertexShader: /* glsl */ `attribute float iTile; uniform float uAlong; varying vec3 vNormal, vView, vOwn; void main() { vec3 p = position; p.x += (iTile + floor(uAlong / ${span.toFixed(1)} + .5)) * ${span.toFixed(1)}; vec4 seen = modelViewMatrix * vec4(p, 1.); vNormal = normalMatrix * normal; vView = -seen.xyz; vOwn = p; gl_Position = projectionMatrix * seen; }`,
    fragmentShader: /* glsl */ `varying vec3 vNormal, vView, vOwn; void main() { vec3 n = normalize(vNormal), v = normalize(vView), b = bumps(vOwn * vec3(.6, 4., 4.)); n = normalize(n - (b - dot(b, n) * n) * .5); gl_FragColor = vec4(haze(lit(vec3(.82, .66, .56), n, v, .55 + .4 * smoothstep(-24., -2., vOwn.y), .5), length(vView), gl_FragCoord.xy), 1.); }`,
  })
  const ropeMesh = new Mesh(ropes, ropeSkin); ropeMesh.frustumCulled = false; group.add(ropeMesh); trash.push(ropes, ropeSkin)

  // Red cells: the measured resting shape (Evans and Fung 1972), 7.8 micrometres across.
  const many = rough ? 150 : 300, profile = Array.from({ length: 23 }, (_, i) => { const s = i / 22, r = Math.sin(s * Math.PI / 2), h = 0.5 * Math.sqrt(Math.max(0, 1 - r * r)) * (0.207 + 2.003 * r * r - 1.123 * r ** 4); return new Vector2(r * 3.91, h * 3.91) }), lathe = new LatheGeometry([...profile, ...profile.slice(0, -1).reverse().map(v => new Vector2(v.x, -v.y))].reverse(), rough ? 18 : 28)
  const reds = new InstancedBufferGeometry(); reds.index = lathe.index; reds.setAttribute('position', lathe.getAttribute('position')); reds.setAttribute('normal', lathe.getAttribute('normal'))
  const redAt = new InstancedBufferAttribute(new Float32Array(many * 4), 4), redTurn = new InstancedBufferAttribute(new Float32Array(many * 4), 4); redAt.setUsage(DynamicDrawUsage); redTurn.setUsage(DynamicDrawUsage); reds.setAttribute('iAt', redAt); reds.setAttribute('iTurn', redTurn); reds.instanceCount = many; reds.boundingSphere = new Sphere(new Vector3(), 1e5)
  const flow = Array.from({ length: many }, () => { let y = 0, z = 0, off = 99; while (off > tube - 4.6 || (z > -7 && y < 12.5) || (z > 1 && y < 19)) { y = random() * 2 * tube; z = (random() * 2 - 1) * tube; off = Math.hypot(y - tube, z) } return { x: (random() * 2 - 1) * half, y, z, speed: 16 + 62 * (1 - (off / tube) ** 2), axis: new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize(), spin: (random() - 0.5) * 2.4, turn: random() * 6 } })
  const redSkin = surface(light, {
    side: 2,
    vertexShader: /* glsl */ `attribute vec4 iAt, iTurn; varying vec3 vNormal, vView; varying float vSeed; void main() { vec3 p = position; p.y += .35 * sin(iAt.w * 40.) * (p.x * p.x - p.z * p.z) * .07; vec4 seen = modelViewMatrix * vec4(spin(iTurn, p) + iAt.xyz, 1.); vNormal = normalMatrix * spin(iTurn, normal); vView = -seen.xyz; vSeed = iAt.w; gl_Position = projectionMatrix * seen; }`,
    fragmentShader: /* glsl */ `varying vec3 vNormal, vView; varying float vSeed; void main() { vec3 n = normalize(vNormal), v = normalize(vView); if (dot(n, v) < 0.) n = -n; gl_FragColor = vec4(haze(lit(mix(vec3(.78, .10, .07), vec3(.90, .20, .11), vSeed), n, v, .85, .55), length(vView), gl_FragCoord.xy), 1.); }`,
  })
  const redMesh = new Mesh(reds, redSkin); redMesh.frustumCulled = false; group.add(redMesh); trash.push(lathe, reds, redSkin)

  // The white cells: a skin thrown into folds, able to sit, spread out and pour itself through a gap.
  const orb = ball(rough ? 30 : 46), bodies = new InstancedBufferGeometry(); bodies.index = orb.index; bodies.setAttribute('position', orb.getAttribute('position'))
  const bodyAt = new InstancedBufferAttribute(new Float32Array(whites.length * 4), 4), bodyHow = new InstancedBufferAttribute(new Float32Array(whites.length * 4), 4); bodyAt.setUsage(DynamicDrawUsage); bodyHow.setUsage(DynamicDrawUsage); bodies.setAttribute('iAt', bodyAt); bodies.setAttribute('iHow', bodyHow); bodies.instanceCount = whites.length; bodies.boundingSphere = new Sphere(new Vector3(), 1e5)
  const bodySkin = surface(light, {
    vertexShader: /* glsl */ `attribute vec4 iAt, iHow; varying vec3 vNormal, vView, vOwn; varying float vFold; const float R = ${radius.toFixed(1)};
      float fold(vec3 m) { m += (vec3(cloud(m * 1.7 + 3.), cloud(m * 1.7 + 9.), cloud(m * 1.7 + 15.)) - .5) * .9; float a = 1. - abs(2. * cloud(m * 3.1) - 1.), b = 1. - abs(2. * cloud(m * 6.3 + 5.) - 1.); return pow(clamp(a, 0., 1.), 3.5) * .72 + pow(clamp(b, 0., 1.), 3.) * .34; }
      /* iHow: how far turned, how flat, how much of it is through, and how much it crawls. */
      vec4 body(vec3 d) {
        float c = cos(iHow.x), s = sin(iHow.x), f = iHow.z, flat_ = iHow.y, cut = 2. * f - 1.; vec3 m = vec3(d.x * c - d.y * s, d.x * s + d.y * c, d.z) + iAt.w * 30. + vec3(0., 0., uSeconds * .05); float edge = fold(m);
        bool above = d.y >= cut; float mine = R * pow(clamp(above ? 1. - f : f, .0001, 1.), .3333), k = above ? (d.y - cut) / max(1. - cut, .0001) : (cut - d.y) / max(cut + 1., .0001), up = 2. * k - 1., ring = sqrt(max(0., 1. - up * up)); vec2 way = normalize(d.xz + vec2(1e-5, 0.));
        float neck = f > .0005 && f < .9995 ? min(1.05, mine) : 0.; ring = max(ring * mine, neck * (1. - smoothstep(0., .25, k)));
        float puff = mine * .24 * (edge - .28) * (1. - (1. - smoothstep(0., .16, k)) * step(.0005, f) * step(f, .9995));
        float low = above ? 1. - .44 * flat_ : 1. - .1 * flat_, spread = above ? 1. + .27 * flat_ : 1.04; vec3 p = vec3(way.x * (ring + puff * ring / mine) * spread, (up * mine + puff * up) * low, way.y * (ring + puff * ring / mine) * spread);
        // The leading edge: a thin sheet pushed ahead.
        float ahead = smoothstep(.1, 1., way.x) * ring / mine; p.x += iHow.w * ahead * (above ? 1. - smoothstep(-.5, .5, up) : .8) * mine * (.55 + .5 * cloud(vec3(way * 4., uSeconds * .4))); p.z *= 1. - .16 * iHow.w; p.x -= iHow.w * smoothstep(.2, 1., -way.x) * ring * .28;
        if (above) { p.y += mine * low * .97; p.y = max(p.y, .12 + .05 * edge); } else p.y -= ${thick.toFixed(2)} + mine * low * .97 - .1;
        return vec4(p, edge); }
      void main() { vec3 d = normalize(position), a = normalize(abs(d.y) < .9 ? cross(d, vec3(0., 1., 0.)) : cross(d, vec3(1., 0., 0.))), b = cross(d, a); vec4 q = body(d); vec3 n = cross(body(normalize(d + a * .022)).xyz - q.xyz, body(normalize(d + b * .022)).xyz - q.xyz); n = dot(n, n) > 1e-12 ? normalize(n) : d;
        vec4 seen = modelViewMatrix * vec4(q.xyz + iAt.xyz, 1.); vNormal = normalMatrix * n; vView = -seen.xyz; vOwn = d * R; vFold = q.w; gl_Position = projectionMatrix * seen; }`,
    fragmentShader: /* glsl */ `varying vec3 vNormal, vView, vOwn; varying float vFold; void main() { vec3 n = normalize(vNormal), v = normalize(vView), b = bumps(vOwn * 5.); if (!gl_FrontFacing) n = -n; n = normalize(n - (b - dot(b, n) * n) * .3); gl_FragColor = vec4(haze(lit(mix(vec3(.56, .62, .78), vec3(.95, .95, 1.), smoothstep(.1, .7, vFold)), n, v, .3 + .8 * smoothstep(.05, .7, vFold), .45), length(vView), gl_FragCoord.xy), 1.); }`,
    side: 2,
  })
  const bodyMesh = new Mesh(bodies, bodySkin); bodyMesh.frustumCulled = false; group.add(bodyMesh); trash.push(orb, bodies, bodySkin)

  const turn = new Quaternion(), ray = new Vector3(), at = new Vector3()
  const through = (w: White) => w.step === 'cross' ? ease(clamp(w.clock / lasts.cross)) : w.step === 'leave' ? 1 : 0
  const busy = (w: White) => w.step === 'stop' || w.step === 'crawl' || w.step === 'cross' || (w.step === 'leave' && w.clock < 1.8)
  /** The one to watch: furthest on its way out, or else the nearest to the place that calls. */
  const lead = () => { let best = whites[0]!, score = -1e9; for (const w of whites) { const s = w.step === 'wait' || w.step === 'away' ? -1e6 : busy(w) ? 1000 + (w.step === 'cross' ? 500 : 0) + w.clock * 10 : w.step === 'leave' ? -500 : w.x - state.site; if (s > score) { score = s; best = w } } return best }

  return {
    group, state,
    read(): VesselReport { const w = lead(); return { step: w.step === 'cross' ? 'cross' : w.step === 'stop' || w.step === 'crawl' ? 'stop' : w.step === 'leave' ? 'out' : 'roll', through: through(w) } },
    tint(light: Light) { light.uNear.value.set('#ff7a52'); light.uMiddle.value.set('#8c1f2c'); light.uFar.value.set('#1c0710'); light.uShade.value.set('#4e3350'); light.uRim.value.set('#ffa184'); light.uLampColor.value.set('#fff1e4'); light.uGlow.value.set(0.7, 0.72, 0.66) },
    shot({ upright, low }: Size): Shot {
      const close = state.near; state.slim = upright
      return { at: at.set(state.x, mix(5.2, 1.4, close), 0), distance: (upright ? 66 : low ? 48 : 47) * mix(1, 0.78, close), yaw: -0.2 + Math.sin(state.seconds * 0.07) * 0.1, pitch: 0.2, x: upright ? 0.5 : 0.56, y: upright ? 0.55 : 0.5, open: 0.02, pace: 1.2, turn: [0.8, 0.12, 0.5] }
    },
    /** The wall calls from wherever it is touched. */
    tap(point: Vector2, camera: PerspectiveCamera) {
      ray.set(point.x, point.y, 0.5).unproject(camera).sub(camera.position).normalize(); const t = ray.y < -0.02 ? -camera.position.y / ray.y : (4 - camera.position.z) / ray.z, x = camera.position.x + ray.x * clamp(t, 0, (camera.position.z + tube) / Math.max(0.1, -ray.z))
      state.site = clamp(x, state.x - 17, state.x + 17); state.alarm = 0
      for (const w of whites) if (w.step === 'roll' && w.x > state.site + w.aside * 0.5 + 0.4) { w.step = 'away'; w.clock = 0 }
      if (!whites.some(w => w.step === 'roll' && w.x > state.site - 40)) state.next = 0
    },
    update(delta: number) {
      state.seconds += delta; state.alarm = Math.min(1, state.alarm + delta * 0.9); state.next -= delta
      if (state.next <= 0) { const free = whites.find(w => w.step === 'wait'); if (free) { Object.assign(free, { step: 'roll', clock: 0, x: state.site - 34, y: 0, z: 0, flat: 0, speed: 0, pace: 0.85 + random() * 0.3 }); state.next = 19 } }
      whites.forEach((w, i) => {
        w.clock += delta; let goal = state.site + w.aside * 0.5
        // Whoever comes later waits behind the one still on the wall.
        for (const o of whites) if (o !== w && o.x > w.x && (o.step === 'roll' || o.step === 'stop' || o.step === 'crawl' || (o.step === 'cross' && o.clock < lasts.cross * 0.62))) goal = Math.min(goal, o.x - radius * 2.7)
        const next = (step: White['step']) => { w.step = step; w.clock = 0 }
        if (w.step === 'roll') {
          // Bonds catch and let go again, so the cell moves in small jerks.
          const jerk = 0.45 + 0.9 * (0.5 + 0.5 * Math.sin(state.seconds * 5.1 + i * 2)) * (0.6 + 0.4 * Math.sin(state.seconds * 2.3 + i)), v = roll * w.pace * jerk * smooth(-0.6, 3.5, goal - w.x + 0.2) + (goal > w.x ? 0.25 : 0)
          w.x += v * delta; w.turn += v * delta / radius; w.flat = mix(w.flat, 0.14, 1 - Math.exp(-delta * 2)); if (w.x >= state.site + w.aside * 0.5 - 0.3) next('stop')
        } else if (w.step === 'stop') { w.flat = mix(w.flat, 0.55, 1 - Math.exp(-delta * 1.6)); if (w.clock > lasts.stop) next('crawl') }
        else if (w.step === 'crawl') { w.flat = mix(w.flat, 1, 1 - Math.exp(-delta * 1.6)); w.speed = smooth(0, 0.8, w.clock) * (1 - smooth(lasts.crawl - 0.7, lasts.crawl, w.clock)); if (w.clock > lasts.crawl) next('cross') }
        else if (w.step === 'cross') { w.speed = 0; w.flat = mix(w.flat, 0.75, 1 - Math.exp(-delta)); if (w.clock > lasts.cross) next('leave') }
        else if (w.step === 'leave') { w.speed = mix(w.speed, 1, 1 - Math.exp(-delta * 0.8)); w.x += w.speed * delta * 1.7; w.y -= w.speed * delta * 1.5; w.z -= w.speed * delta * 1.1; if (w.clock > lasts.leave) { next('wait'); holes.value[i]!.y = 0 } }
        else if (w.step === 'away') { const v = 6 + w.clock * 22; w.x += v * delta; w.y += v * delta * 0.3; w.turn += delta * 2; w.flat *= Math.exp(-delta * 3); if (w.clock > 2.6) next('wait') }
        const f = through(w), fade = w.step === 'leave' ? 1 - smooth(lasts.leave - 2.5, lasts.leave, w.clock) : 1
        holes.value[i]!.set(w.x, w.step === 'cross' ? smooth(0, 0.08, f) * (1 - 0.8 * smooth(0.93, 1, f)) : 0)
        if (w.step === 'wait') bodyAt.setXYZW(i, 0, -400, 0, w.seed); else bodyAt.setXYZW(i, w.x, w.y - (1 - fade) * 4, w.z, w.seed)
        bodyHow.setXYZW(i, w.turn, w.flat, f, w.speed)
      })
      bodyAt.needsUpdate = bodyHow.needsUpdate = true
      const front = lead(), rolls = front.step === 'roll' ? 1 : 0, aim = front.step === 'wait' ? state.site : clamp(front.x + (state.slim ? 0 : 2) + rolls * 3, state.site - 14, state.site + 4), slow = 1 - Math.exp(-delta * 1.4); state.x = mix(state.x, aim, slow); state.near = mix(state.near, front.step === 'cross' || front.step === 'crawl' ? 1 : 0, 1 - Math.exp(-delta * 0.8))
      call.value.set(state.site, ease(state.alarm)); along.value = state.x
      flow.forEach((r, i) => { r.x += r.speed * delta; if (r.x - state.x > half) r.x -= half * 2; else if (r.x - state.x < -half) r.x += half * 2; r.turn += r.spin * delta; turn.setFromAxisAngle(r.axis, r.turn); redAt.setXYZW(i, r.x, r.y + Math.sin(state.seconds + i) * 0.3, r.z, (i * 0.618) % 1); redTurn.setXYZW(i, turn.x, turn.y, turn.z, turn.w) }); redAt.needsUpdate = redTurn.needsUpdate = true
    },
    dispose() { for (const thing of trash) thing.dispose() },
  } satisfies Place & Record<string, unknown>
}
export type Vessel = ReturnType<typeof createVessel>
