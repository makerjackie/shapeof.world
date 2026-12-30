/**
 * Printing. Behind stands a piece of the mask, 1,280 nanometres wide; in front lies the piece of wafer it lands on,
 * 320 nanometres wide: the picture shrinks four times. What stands on the wafer is worked out in litho.ts. One unit is
 * 160 nm. The six mirrors in between are left out, and the light is drawn as if it went straight.
 */
import { AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, DataTexture, DataUtils, Group, HalfFloatType, LinearFilter, Matrix4, Mesh, RepeatWrapping, RGBAFormat, ShaderMaterial, SphereGeometry, Vector2, Vector3, type PerspectiveCamera } from 'three'
import { createPrinter, drawCircuit, drawLines, drawStroke, grid, lineWidth, pairs } from './litho'
import { clamp, mix, smooth } from './math'
import type { Machine } from './model'
import { hall, noise } from './noise'
import type { Place, Size } from './places'
import { createVirus } from './virus'

export type Pattern = 'lines' | 'circuit' | 'own'
export type PrintReport = { machine: Machine; pattern: Pattern; count: number; width: number; contrast: number; wrong: number; verdict: 'sharp' | 'rough' | 'gone'; busy: boolean; empty: boolean; /** Drawn by the visitor, not the smile it starts with. */ mine: boolean }
/** The mask is drawn four times as large; it stands behind and leans over. */
const shrink = 4, lean = 0.88, center = new Vector3(0, 4.45, -9.5), thick = 0.165
/** Seconds: the slit of light runs over the wafer once, then what stayed dark is washed away. */
const show = { sweep: 2, wash: 1.5 }

const common = /* glsl */ `${noise}${hall}
  uniform float uClock, uSlit, uBeam;
  const vec3 lamp = vec3(.52, .70, .49);
  float slit(float v) { return .30 + 1.05 * exp(-pow((v - uSlit) / .10, 2.)); }
`

export function createPrintPlace(detail: number) {
  const group = new Group(), print = createPrinter(), virus = createVirus(detail)
  const masks = { lines: new Float32Array(grid * grid), circuit: new Float32Array(grid * grid), own: new Float32Array(grid * grid) }, data = new Uint16Array(grid * grid * 4), cover = new Uint16Array(grid * grid * 4)
  const sheet = (bits: Uint16Array<ArrayBuffer>) => { const map = new DataTexture(bits, grid, grid, RGBAFormat, HalfFloatType); map.wrapS = map.wrapT = RepeatWrapping; map.magFilter = map.minFilter = LinearFilter; return map }
  const printed = sheet(data), drawn = sheet(cover)
  const shared = { uClock: { value: 0 }, uSlit: { value: 0.4 }, uBeam: { value: 1 }, uPrint: { value: printed }, uMask: { value: drawn }, uMix: { value: 1 }, uWash: { value: 1 }, uBall: { value: new Vector3(-1.62, 0.375, 0.15) }, uBallSize: { value: 0.375 } }

  // ---- the wafer: a slab of silicon with the resist on it, found along each line of sight
  const slab = { left: -2.12, right: 1.14, deep: 0.62, back: -1.14, front: 1.14 }
  const waferPaint = new ShaderMaterial({
    uniforms: shared, defines: { STEPS: detail < 1 ? 34 : 60 },
    vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `${common}
      uniform sampler2D uPrint; uniform float uMix, uWash, uBallSize; uniform vec3 uBall; varying vec3 vP;
      const float thick = ${thick.toFixed(4)};
      vec2 seen(vec2 q) { vec4 t = texture2D(uPrint, q * .5 + .5); return mix(t.ba, t.rg, uMix); }
      float inPatch(vec2 q) { return step(max(abs(q.x), abs(q.y)), 1.); }
      float washed(vec2 q) { float n = cloud(vec3(q * 2.3, 4.)) * .35; return smoothstep(n, n + .5, uWash * 1.0); }
      float high(vec2 q) { return inPatch(q) * thick * mix(1., seen(q).x, washed(q)); }
      float shade(vec3 p) { float s = 1.; vec3 l = normalize(lamp); for (int i = 1; i <= 12; i++) { vec3 q = p + l * (float(i) * .021); s = min(s, 1. - smoothstep(-.006, .02, high(q.xz) - q.y)); } vec3 b = p - uBall; float along = dot(-b, l), miss = length(b + l * along); if (uBallSize > 0. && along > 0.) s *= smoothstep(uBallSize * .75, uBallSize * 1.08, miss); return s; }
      float open(vec3 p) { float s = 0.; for (int i = 0; i < 8; i++) { float a = float(i) * 2.39996 + 1., r = .018 + float(i) * .0085; s += clamp((high(p.xz + vec2(cos(a), sin(a)) * r) - p.y) / thick, 0., 1.); } float ball = uBallSize > 0. ? .8 * smoothstep(uBallSize * 1.5, .0, length(p.xz - uBall.xz)) : 0.; return (1. - s / 8. * .82) * (1. - ball); }
      void main() {
        vec3 d = normalize(vP - cameraPosition), p = vP, v = -d, c; float skin = 0.; vec3 n = vec3(0., 1., 0.); bool hit = false;
        if (vP.y < -.0005) {
          // The cut side of the slab: thin films on top, then plain silicon.
          float y = -vP.y; vec3 film = y < .045 ? vec3(.20, .11, .24) : y < .13 ? vec3(.035, .06, .13) : y < .15 ? vec3(.26, .24, .36) : vec3(.075, .08, .105) + .012 * cloud(vP * vec3(60., 6., 60.));
          vec3 side = abs(vP.x) > abs(vP.z) + .0 && (vP.x < ${(slab.left + 0.001).toFixed(3)} || vP.x > ${(slab.right - 0.001).toFixed(3)}) ? vec3(sign(vP.x), 0., 0.) : vec3(0., 0., 1.);
          c = film * (.35 + 1.7 * clamp(dot(side, normalize(lamp)), 0., 1.)) + hall(reflect(d, side)) * .10 + vec3(.2, .1, .8) * .05 * smoothstep(.4, .0, y); c *= smoothstep(${slab.deep.toFixed(2)}, .12, y) * .85 + .15; gl_FragColor = vec4(c, 1.); return;
        }
        float down = (p.y) / max(1e-4, -d.y), long_ = min(down, 1.4), dt = long_ / float(STEPS); vec3 last_ = p;
        if (high(p.xz) >= p.y - 1e-4 && inPatch(p.xz) > .5) hit = true; else for (int i = 0; i < STEPS; i++) { last_ = p; p += d * dt; if (high(p.xz) > p.y && p.y > 0.) { hit = true; break; } }
        if (hit) for (int i = 0; i < 6; i++) { vec3 m = (last_ + p) * .5; if (high(m.xz) > m.y) p = m; else last_ = m; }
        else { p = vP + d * down; if (p.x < ${slab.left.toFixed(2)} || p.x > ${slab.right.toFixed(2)} || p.z < ${slab.back.toFixed(2)} || p.z > ${slab.front.toFixed(2)}) discard; }
        vec2 q = p.xz; float violet = inPatch(q) * uBeam * slit(q.y * .5 + .5) * seen(q).y; vec3 l = normalize(lamp);
        if (hit) {
          float e = .0065; vec2 g = vec2(high(q + vec2(e, 0.)) - high(q - vec2(e, 0.)), high(q + vec2(0., e)) - high(q - vec2(0., e))) / (2. * e);
          n = normalize(vec3(-g.x, 1., -g.y)); if (abs(vP.y - p.y) < 1e-4 && vP.y < thick - .002) n = abs(vP.x) > .999 ? vec3(sign(vP.x), 0., 0.) : vec3(0., 0., 1.);
          vec3 w = p * 46.; n = normalize(n + (vec3(cloud(w), cloud(w + 7.), cloud(w + 15.)) - .5) * .34);
          float up = clamp(p.y / thick, 0., 1.), s = shade(p + n * .006), key = clamp(dot(n, l), 0., 1.) * s, wrap = clamp(dot(n, l) * .5 + .5, 0., 1.), rim = pow(clamp(1. - dot(n, v), 0., 1.), 3.);
          float latent = mix(.72 + .5 * seen(q).x, 1., washed(q));
          vec3 gold = mix(vec3(.30, .10, .025), vec3(.86, .46, .13), .25 + .75 * up) * latent;
          c = gold * (.07 + 1.25 * key + .20 * wrap * up) + vec3(1., .55, .22) * .10 * wrap * (1. - s) * up + hall(reflect(d, n)) * (.10 + .55 * rim) * (.4 + .6 * up);
          c += vec3(.26, .12, 1.) * violet * (.30 + .5 * clamp(n.y, 0., 1.)) * mix(1., .55, washed(q)) + vec3(.8, .7, 1.) * violet * violet * .10;
        } else {
          float o = open(p), s = shade(p + vec3(0., .002, 0.)); vec3 r = reflect(d, normalize(vec3((cloud(vec3(q * 60., 1.)) - .5) * .014, 1., (cloud(vec3(q * 60., 8.)) - .5) * .014)));
          c = vec3(.040, .036, .085) * (.4 + 1.2 * s) * o + hall(r) * (.28 + .5 * pow(1. - clamp(v.y, 0., 1.), 4.)) * o * (.35 + .65 * s);
          c += vec3(.22, .10, 1.) * violet * .42 * o;
        }
        gl_FragColor = vec4(c, 1.);
      }`,
  })
  const slabShape = new BoxGeometry(slab.right - slab.left, slab.deep + thick, slab.front - slab.back); slabShape.translate((slab.left + slab.right) / 2, (thick - slab.deep) / 2, 0)
  const wafer = new Mesh(slabShape, waferPaint); group.add(wafer)

  // ---- the mask: forty pairs of layers that reflect, and dark metal where the light should go missing
  const board = { half: 1.16, deep: 0.56, metal: 0.094 }
  const maskPaint = new ShaderMaterial({
    uniforms: { ...shared, uFrom: { value: new Vector3() }, uTurn: { value: new Matrix4() } }, defines: { STEPS: detail < 1 ? 24 : 40 },
    vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `${common}
      uniform sampler2D uMask; uniform vec3 uFrom; uniform mat4 uTurn; varying vec3 vP; const float metal = ${board.metal.toFixed(3)};
      float bare(vec2 q) { return step(max(abs(q.x), abs(q.y)), 1.) * smoothstep(.30, .70, texture2D(uMask, q * .5 + .5).r); }
      float high(vec2 q) { return metal * (1. - bare(q)); }
      void main() {
        vec3 d = normalize(vP - uFrom), p = vP, c;
        if (vP.y < -.0005) {
          float y = -vP.y, stack = ${(278 / 640).toFixed(4)}; float stripe = smoothstep(.25, .45, abs(fract(y / stack * 40.) - .5)); vec3 side = abs(vP.z) > ${(board.half - 0.001).toFixed(3)} ? vec3(0., 0., sign(vP.z)) : vec3(sign(vP.x), 0., 0.);
          float faint = smoothstep(.12, .4, fwidth(y / stack * 40.)); c = y < stack ? mix(vec3(.045, .032, .11), vec3(.16, .13, .30), mix(stripe, .5, faint)) : vec3(.022, .026, .045);
          c = c * (.5 + .7 * abs(dot(side, normalize(vec3(.4, .2, .8))))) + vec3(.24, .12, .9) * .16 * smoothstep(.3, .0, y); c *= smoothstep(${board.deep.toFixed(2)}, .2, y); gl_FragColor = vec4(c, 1.); return;
        }
        float down = p.y / max(1e-4, -d.y), dt = min(down, 1.2) / float(STEPS); bool hit = high(p.xz) >= p.y - 1e-4; vec3 last_ = p;
        if (!hit) for (int i = 0; i < STEPS; i++) { last_ = p; p += d * dt; if (high(p.xz) > p.y && p.y > 0.) { hit = true; break; } }
        if (hit) for (int i = 0; i < 5; i++) { vec3 m = (last_ + p) * .5; if (high(m.xz) > m.y) p = m; else last_ = m; } else p = vP + d * down;
        vec2 q = p.xz; if (max(abs(q.x), abs(q.y)) > ${board.half.toFixed(2)}) discard;
        float s = slit(q.y * .5 + .5);
        if (hit) {
          float e = .006; vec2 g = vec2(high(q + vec2(e, 0.)) - high(q - vec2(e, 0.)), high(q + vec2(0., e)) - high(q - vec2(0., e))) / (2. * e); vec3 n = normalize(vec3(-g.x, 1., -g.y)); 
          vec3 r = mat3(uTurn) * reflect(d, n), w = mat3(uTurn) * n; float top = smoothstep(.6, .95, n.y), grain = cloud(vec3(q * 9., 2.)) * .6 + cloud(vec3(q * 31., 5.)) * .4;
          float glow = 0.; for (int i = 0; i < 6; i++) { float a = float(i) * 1.0472 + .4; glow += bare(q + vec2(cos(a), sin(a)) * .055); }
          c = vec3(.020, .019, .036) * (.6 + 1.1 * clamp(dot(w, normalize(vec3(.3, .5, .8))), 0., 1.)) * (.75 + .5 * grain) + hall(r) * .10 + vec3(.20, .09, 1.) * (glow / 6. * .16 * top + (1. - top) * .75) * s * uBeam;
        } else c = (vec3(.32, .17, 1.) * 1.05 + vec3(.62, .48, 1.) * .50 * s) * s * mix(.25, 1., uBeam) * (.86 + .14 * cloud(vec3(q * 14., uClock * .3)));
        gl_FragColor = vec4(c * smoothstep(${board.half.toFixed(2)}, 1.02, max(abs(q.x), abs(q.y))), 1.);
      }`,
  })
  const boardShape = new BoxGeometry(board.half * 2, board.deep + board.metal, board.half * 2); boardShape.translate(0, (board.metal - board.deep) / 2, 0)
  const mask = new Mesh(boardShape, maskPaint), across = new Vector3(1, 0, 0), along = new Vector3(0, -Math.cos(lean), Math.sin(lean)), face = new Vector3().crossVectors(along, across)
  mask.matrix.makeBasis(across, face, along).scale(new Vector3(shrink, shrink, shrink)).setPosition(center); mask.matrixAutoUpdate = false; group.add(mask); maskPaint.uniforms.uTurn!.value.makeBasis(across, face, along)
  const toMask = mask.matrix.clone().invert(); mask.onBeforeRender = (_gl, _scene, camera) => { maskPaint.uniforms.uFrom!.value.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(toMask); maskPaint.uniformsNeedUpdate = true }

  // ---- the light between them: slices from the mask to the wafer, each carrying the picture
  const corner = (t: number, u: number, v: number) => new Vector3(u * mix(1, shrink, t), mix(thick, center.y, t), mix(0, center.z, t)).addScaledVector(new Vector3(0, along.y * shrink * t, mix(1, along.z * shrink, t)), v), hull: number[] = []
  const eight = [0, 1].flatMap(t => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => corner(t, u!, v!))); for (const f of [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]]) for (const k of [0, 1, 2, 0, 2, 3]) hull.push(...eight[f[k]!]!.toArray())
  const shaft = new BufferGeometry(); shaft.setAttribute('position', new BufferAttribute(new Float32Array(hull), 3))
  const beam = new ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false, depthTest: false, side: BackSide, blending: AdditiveBlending, defines: { SLICES: detail < 1 ? 26 : 52 },
    vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `${common}
      uniform sampler2D uPrint, uMask; uniform float uMix, uBallSize; uniform vec3 uBall; varying vec3 vP;
      void main() {
        vec3 o = cameraPosition, d = normalize(vP - o); float sum = 0., shift = speck(gl_FragCoord.xy + fract(uClock) * 61.);
        vec3 b = o - uBall; float ab = dot(b, d), disc = ab * ab - dot(b, b) + uBallSize * uBallSize, wall = uBallSize > 0. && disc > 0. && ab < 0. ? -ab - sqrt(disc) : 1e9;
        vec3 top = vec3(0., ${center.y.toFixed(3)}, ${center.z.toFixed(3)}), dirMask = vec3(0., ${(along.y * shrink).toFixed(4)}, ${(along.z * shrink).toFixed(4)});
        for (int i = 0; i < SLICES; i++) {
          float t = (float(i) + shift) / float(SLICES); vec3 c = mix(vec3(0., ${thick.toFixed(3)}, 0.), top, t), e = mix(vec3(0., 0., 1.), dirMask, t), n = normalize(vec3(0., -e.z, e.y));
          float slope = dot(d, n), far = dot(c - o, n) / slope; if (far < 0. || far > wall) continue; vec3 p = o + d * far - c; vec2 q = vec2(p.x / mix(1., 4., t), dot(p, e) / dot(e, e)); if (max(abs(q.x), abs(q.y)) > 1.) continue;
          vec2 uv = q * .5 + .5; vec4 w = texture2D(uPrint, uv); float land = mix(w.a, w.g, uMix), start = smoothstep(.3, .7, texture2D(uMask, uv).r), body = mix(land, start, smoothstep(.12, .85, t));
          float gap = length(mix(vec3(0., ${thick.toFixed(3)}, 0.), top, 1.) - vec3(0., ${thick.toFixed(3)}, 0.)) / float(SLICES); float dust = .65 + .7 * cloud(vec3(p.xy + c.xy, p.z + c.z) * 1.7 + vec3(0., uClock * .12, 0.));
          sum += body * slit(uv.y) * gap * min(4., 1. / max(.12, abs(slope))) / mix(1., 2.6, t) * dust;
        }
        gl_FragColor = vec4((mix(vec3(.12, .05, .95), vec3(.32, .18, 1.), clamp(sum * .4, 0., 1.)) * sum * .15 + vec3(.5, .4, .7) * sum * sum * .009) * uBeam, 1.);
      }`,
  })
  const light = new Mesh(shaft, beam); light.renderOrder = 6; light.frustumCulled = false; group.add(light)

  // ---- the dark hall behind
  const roomShape = new SphereGeometry(60, 32, 20), roomPaint = new ShaderMaterial({ side: BackSide, depthWrite: false, uniforms: { uClock: shared.uClock }, vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: /* glsl */ `${noise} varying vec3 vP; uniform float uClock;
    void main() { vec3 d = normalize(vP); vec3 c = mix(vec3(.0035, .0035, .011), vec3(.018, .011, .024), exp(-pow((d.y + .02) * 2.6, 2.))) ; vec2 g = vec2(atan(d.x, -d.z) * 5., d.y * 9.), id = floor(g), f = fract(g) - .5; float h = hash(vec3(id, 3.)); vec2 at = (vec2(hash(vec3(id, 7.)), hash(vec3(id, 11.))) - .5) * .5; float r = .10 + .22 * hash(vec3(id, 5.)), disc = smoothstep(r, r - .05, length(f - at)) * (.6 + .4 * smoothstep(r - .10, r, length(f - at)));
      c += mix(vec3(.9, .42, .12), vec3(.45, .28, .9), step(.72, h)) * disc * step(.45, h) * .035 * exp(-pow((d.y - .02) * 2.6, 2.)) * (.7 + .3 * sin(uClock * .5 + h * 40.)); gl_FragColor = vec4(c, 1.); }` })
  const room = new Mesh(roomShape, roomPaint); room.renderOrder = -5; group.add(room)
  virus.group.scale.setScalar(0.375); virus.group.position.copy(shared.uBall.value); group.add(virus.group)

  const state = { machine: 'low' as Machine, pattern: 'lines' as Pattern, count: 12, time: 99, virus: true }
  let stale = true, blend = 1, wait = 0, result = { contrast: 1, wrong: 0 }, pen: [number, number] | null = null, touched = false, clock = 0
  const look = new Vector3(0, 0.1, 0), point = new Vector3(), ray = new Vector3()
  /** A face to begin with, for those who would rather change something than start from nothing. */
  const smile = () => { const own = masks.own, w = lineWidth(state.count) * 1.3; own.fill(0); const round = (cx: number, cy: number, r: number, a: number, b: number, n: number) => { for (let i = 0; i < n; i++) { const s = mix(a, b, i / n), e = mix(a, b, (i + 1) / n); drawStroke(own, [cx + Math.cos(s) * r, cy + Math.sin(s) * r], [cx + Math.cos(e) * r, cy + Math.sin(e) * r], w) } }; round(0.5, 0.5, 0.36, 0, Math.PI * 2, 64); round(0.5, 0.5, 0.21, 0.35, Math.PI - 0.35, 26); for (const x of [0.38, 0.62]) drawStroke(own, [x, 0.36], [x, 0.44], w * 1.25) }
  smile()
  const develop = () => {
    const now = masks[state.pattern]; if (state.pattern === 'lines') drawLines(now, state.count); else if (state.pattern === 'circuit') drawCircuit(now, state.count)
    const made = print(now, state.machine, state.pattern === 'lines' ? 'poles' : 'ring', detail < 1 ? 2 : 3); result = { contrast: made.contrast, wrong: made.wrong }
    // While a slider is moving the old picture stays put, so nothing jumps.
    const half = DataUtils.toHalfFloat, settled = blend > 0.5
    for (let i = 0; i < grid * grid; i++) { if (settled) { data[i * 4 + 2] = data[i * 4]!; data[i * 4 + 3] = data[i * 4 + 1]! } data[i * 4] = half(made.left[i]!); data[i * 4 + 1] = half(Math.max(0, made.light[i]!)); cover[i * 4] = half(now[i]!) }
    printed.needsUpdate = drawn.needsUpdate = true; if (settled) blend = 0
  }
  /** Where a finger points on the mask, from 0 to 1 each way. */
  const onMask = (at: Vector2, camera: PerspectiveCamera): [number, number] | null => { ray.set(at.x, at.y, 0.5).unproject(camera).sub(camera.position).normalize(); const t = point.copy(center).sub(camera.position).dot(face) / ray.dot(face); if (t < 0) return null; point.copy(camera.position).addScaledVector(ray, t).applyMatrix4(toMask); return Math.max(Math.abs(point.x), Math.abs(point.z)) > 1.02 ? null : [point.x * 0.5 + 0.5, point.z * 0.5 + 0.5] }
  const api = {
    group, near: 0.1, far: 140, state,
    onPlate: undefined as (() => void) | undefined,
    /** Something was chosen: print it anew. */
    change(what: Partial<Pick<typeof state, 'machine' | 'pattern' | 'count' | 'virus'>>) {
      if (what.pattern && what.pattern !== state.pattern || what.machine && what.machine !== state.machine) api.onPlate?.()
      Object.assign(state, what); state.count = clamp(Math.round(state.count), pairs.least, pairs.most); if (state.pattern === 'own' && !touched) smile(); stale = true },
    /** The slit runs once more over fresh resist. */
    expose() { state.time = 0; api.onPlate?.() },
    wipe() { masks.own.fill(0); touched = true; stale = true },
    smile() { touched = false; smile(); stale = true },
    enter() { state.time = 0; stale = true },
    draw(at: Vector2, camera: PerspectiveCamera, step: 'down' | 'move' | 'up') {
      if (state.pattern !== 'own') return false
      if (step === 'up') { pen = null; return true }
      const spot = onMask(at, camera); if (step === 'down') { if (!spot) return false; pen = spot }
      if (spot) { drawStroke(masks.own, pen ?? spot, spot, lineWidth(state.count) * 1.3); touched = true; stale = true } pen = spot; return true
    },
    shot(size: Size) {
      const own = state.pattern === 'own'; look.set(-0.4, 1.7, -1.4)
      return size.upright ? { at: look, tall: own ? size.height < 720 ? 17.8 : 16 : 11.6, yaw: 0.05, pitch: own ? 0.16 : 0.33, x: own ? 0.392 : 0.45, y: own ? 0.589 : 0.52, fov: 46, pace: 2.6, turn: [0.6, 0.3, 0.7] as const, near: [-0.25, 1.4] as const }
        : { at: look, tall: size.low ? 14.4 : own ? 8.7 : 7.8, yaw: 0.2, pitch: 0.29, x: size.low ? 0.62 : 0.64, y: size.low ? 0.503 : own ? 0.455 : 0.42, fov: 46, pace: 2.6, turn: [0.6, 0.3, 0.7] as const, near: [-0.25, 1.4] as const }
    },
    update(delta: number) {
      clock = (clock + delta) % 512; shared.uClock.value = clock; state.time += delta; wait -= delta
      if (stale && wait <= 0) { const from = performance.now(); develop(); stale = false; wait = Math.min(0.25, (performance.now() - from) / 1000 * 1.5) }
      blend = Math.min(1, blend + delta * 5); shared.uMix.value = blend * blend * (3 - 2 * blend)
      const t = state.time, sweeping = t < show.sweep; shared.uSlit.value = sweeping ? mix(-0.2, 1.2, t / show.sweep) : 0.5 + 0.62 * Math.sin((t - show.sweep) * 0.55 - 1.2)
      shared.uWash.value = smooth(show.sweep, show.sweep + show.wash, t) * 1.0; shared.uBeam.value = sweeping ? 1.25 : 1.0; virus.violet = 0.35
      shared.uBallSize.value = state.virus ? 0.375 : 0; virus.group.visible = state.virus; virus.group.rotation.set(0.3, clock * 0.05, 0.1)
    },
    read(): PrintReport { const { contrast, wrong } = result; return { machine: state.machine, pattern: state.pattern, count: state.count, width: lineWidth(state.count), contrast, wrong, verdict: wrong < 0.11 ? 'sharp' : wrong < 0.21 ? 'rough' : 'gone', busy: state.time < show.sweep + show.wash, empty: state.pattern === 'own' && !masks.own.some(x => x > 0.5), mine: touched } },
    dispose() { virus.dispose(); printed.dispose(); drawn.dispose(); for (const one of [slabShape, boardShape, shaft, roomShape]) one.dispose(); for (const one of [waferPaint, maskPaint, beam, roomPaint]) one.dispose() },
  }
  return api satisfies Place & Record<string, unknown>
}
export type PrintPlace = ReturnType<typeof createPrintPlace>
