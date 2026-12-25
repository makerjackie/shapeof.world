/**
 * The eye from very close: two photographs, cut into layers by `tools/photo.py` and stood up in space, so that the eyeball can turn
 * behind the lids. Millimetres; the eyeball's centre is the origin and it looks along +z. From the front every layer falls
 * exactly where it was in the photograph. The pupil, the turning, the blink and what the cornea mirrors are ours.
 */
import { BufferAttribute, BufferGeometry, CanvasTexture, DataTexture, Euler, FloatType, Group, Matrix3, Matrix4, Mesh, MirroredRepeatWrapping, Quaternion, RGBAFormat, ShaderMaterial, SRGBColorSpace, TextureLoader, Vector3, type PerspectiveCamera } from 'three'
import trace from './art/lids.json'
import lidsUrl from './art/lids.webp?url'
import lidsSmallUrl from './art/lids-small.webp?url'
import whiteUrl from './art/white.webp?url'
import whiteSmallUrl from './art/white-small.webp?url'
import { film, noise } from './glsl'
import { irisGlsl, type createIris } from './iris'
import { clamp, damp, dice, mix, smooth } from './math'
import { brightness, pupilFor, rodShare } from './optics'
import type { Control, Place } from './places'

const ball = 11.6, clear = 7.8, plane = 9.7, from = 39.7
/** Pixels of the traced picture to millimetres around the middle of the iris. */
const [midX, midY, rim] = trace.iris as [number, number, number], one = rim / 5.9, mmX = (x: number) => (x - midX) / one, mmY = (y: number) => (midY - y) / one
const frame = (x0: number, y0: number, x1: number, y1: number) => `vec4(${[mmX(x0), mmY(y1), (x1 - x0) / one, (y1 - y0) / one].map(x => x.toFixed(4)).join(', ')})`

/** The window the eye looks at, with someone standing in it: only ever seen as a small reflection. */
function drawWindow() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 680; const g = c.getContext('2d')!, d = dice(5)
  const sky = g.createLinearGradient(0, 0, 0, 680); sky.addColorStop(0, '#c3dcff'); sky.addColorStop(0.5, '#f4f7ff'); sky.addColorStop(0.72, '#fff3df'); sky.addColorStop(1, '#d9c7ae'); g.fillStyle = sky; g.fillRect(0, 0, 512, 680)
  g.filter = 'blur(6px)'
  g.fillStyle = '#8d98a8'; for (let i = 0; i < 9; i++) { const x = i * 62 - 20, h = 60 + d() * 90; g.fillRect(x, 560 - h, 58, 240) }
  g.fillStyle = '#4c5348'; for (let i = 0; i < 90; i++) { g.beginPath(); g.arc(20 + d() * 200, 520 + d() * 170, 6 + d() * 20, 0, 7); g.fill() }
  // Someone at the window, waving.
  g.filter = 'blur(3px)'; g.fillStyle = '#14110f'
  const shape = (start: [number, number], curves: number[][]) => { g.beginPath(); g.moveTo(...start); for (const [a, b, e, f, x, y] of curves) g.bezierCurveTo(a!, b!, e!, f!, x!, y!); g.closePath(); g.fill() }
  // Thicker at one end than at the other: an arm, a finger.
  const limb = (x0: number, y0: number, r0: number, x1: number, y1: number, r1: number) => { const l = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / l, ny = (x1 - x0) / l; g.beginPath(); g.moveTo(x0 + nx * r0, y0 + ny * r0); g.lineTo(x1 + nx * r1, y1 + ny * r1); g.lineTo(x1 - nx * r1, y1 - ny * r1); g.lineTo(x0 - nx * r0, y0 - ny * r0); g.fill(); g.beginPath(); g.arc(x0, y0, r0, 0, 7); g.arc(x1, y1, r1, 0, 7); g.fill() }
  shape([343, 246], [[372, 246, 387, 268, 386, 297], [385, 326, 368, 360, 344, 362], [320, 360, 303, 326, 302, 297], [301, 268, 314, 246, 343, 246]]); shape([352, 254], [[338, 246, 334, 222, 352, 216], [374, 212, 384, 238, 368, 252], [364, 256, 358, 257, 352, 254]])
  shape([322, 340], [[322, 372, 320, 384, 300, 394], [270, 408, 240, 412, 232, 450], [222, 510, 246, 590, 244, 680], [310, 680, 380, 680, 444, 680], [444, 590, 466, 510, 454, 450], [446, 412, 418, 408, 388, 394], [368, 384, 366, 372, 366, 340]])
  limb(252, 442, 25, 196, 478, 18); limb(196, 478, 18, 178, 372, 11.5); shape([167, 372], [[160, 352, 160, 338, 166, 326], [176, 320, 190, 321, 196, 328], [200, 344, 196, 358, 189, 374], [182, 378, 174, 378, 167, 372]])
  for (const [x, y, u, v] of [[168, 330, 156, 292], [176, 326, 171, 282], [185, 326, 187, 283], [193, 330, 203, 294]] as const) limb(x, y, 5, u, v, 3.8); limb(193, 354, 6, 214, 334, 4.4)
  g.fillStyle = '#17120f'; g.fillRect(0, 0, 512, 14); g.fillRect(0, 662, 512, 18); g.fillRect(0, 0, 14, 680); g.fillRect(498, 0, 14, 680); g.fillRect(249, 0, 14, 680); g.fillRect(0, 170, 512, 11)
  // The eye's own lashes hang into the picture, far out of focus.
  g.filter = 'blur(4px)'; g.lineCap = 'round'; g.strokeStyle = 'rgba(16,10,8,.8)'; for (let i = 0; i < 17; i++) { const x = i * 32 + d.from(-9, 9), lean = (x - 200) * 0.16, l = d.from(70, 150); g.lineWidth = d.from(4, 8); g.beginPath(); g.moveTo(x, -10); g.quadraticCurveTo(x + lean * 0.2, l * 0.6, x + lean, l); g.stroke() }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t
}

/** Heights of the edges of the two lids and of the fold above them, for every place across the picture. */
const span = 512, left = -22, wide = 48
function drawEdges() {
  const read = (line: number[][], x: number) => { const p = line.map(([a, b]) => [mmX(a!), mmY(b!)] as const); if (x <= p[0]![0]) return p[0]![1]; for (let i = 1; i < p.length; i++) if (x <= p[i]![0]) return mix(p[i - 1]![1], p[i]![1], (x - p[i - 1]![0]) / (p[i]![0] - p[i - 1]![0])); return p[p.length - 1]![1] }
  const soft = (line: number[][], x: number) => { let sum = 0; for (let i = -4; i <= 4; i++) sum += read(line, x + i * 0.07); return sum / 9 }
  const data = new Float32Array(span * 4); for (let i = 0; i < span; i++) { const x = left + i / (span - 1) * wide, up = soft(trace.upper, x), slope = (soft(trace.upper, x + 0.1) - soft(trace.upper, x - 0.1)) / 0.2; data.set([up, Math.min(up, soft(trace.lower, x)), soft(trace.fold, x), 1 / Math.hypot(1, slope)], i * 4) }
  const t = new DataTexture(data, span, 1, RGBAFormat, FloatType); t.needsUpdate = true; return t
}

const shared = /* glsl */ `
  uniform sampler2D uEdges; uniform float uShut, uDay, uShown;
  /* Where a point stands in the photograph, seen from where it was taken. */
  vec2 front(vec3 p) { return p.xy * ${(from - plane).toFixed(2)} / (${from.toFixed(1)} - p.z); }
  vec4 edgesAt(float x) { float i = clamp((x - (${left.toFixed(1)})) / ${wide.toFixed(1)}, 0., 1.) * ${(span - 1).toFixed(1)}; int k = int(i); return mix(texelFetch(uEdges, ivec2(k, 0), 0), texelFetch(uEdges, ivec2(min(k + 1, ${span - 1}), 0), 0), fract(i)); }
  /* The lids meet low down: the upper one goes nearly all the way. */
  vec2 openAt(vec4 e) { float meet = mix(e.g, e.r, .10); return vec2(mix(e.r, meet, uShut), mix(e.g, meet, max(0., uShut))); }
  ${film}
  /* The camera will develop this like film; a photograph has been developed once already. */
  vec3 undo(vec3 c) { c = min(c / (1. + max(c - .75, 0.) * .9), vec3(.985)); vec3 a = 2.51 - 2.43 * c, b = .03 - .59 * c; return (sqrt(b * b + .56 * a * c) - b) / (2. * a); }
  vec4 done(vec3 c, float cover) { return vec4(undo(c * uDay) * uShown, cover); }
`
export function createMacro(control: Control, iris: ReturnType<typeof createIris>, detail: number): Place & { pupil(): number } {
  const group = new Group(), windowPicture = drawWindow(), edges = drawEdges(), loader = new TextureLoader()
  let ready = 0
  const [lidsPicture, whitePicture] = (detail < 1 ? [lidsSmallUrl, whiteSmallUrl] : [lidsUrl, whiteUrl]).map(url => { const t = loader.load(url, () => { ready++ }); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; t.wrapS = t.wrapT = MirroredRepeatWrapping; return t })
  const common = { uEdges: { value: edges }, uShut: { value: 0 }, uDay: { value: 1 }, uShown: { value: 0 } }

  // ---------- the eyeball, with the bulge of the cornea in front; far out it flattens, so that there is white right into the corners
  const rings = 100, around = 120, at = new Float32Array((rings + 1) * (around + 1) * 3), faces: number[] = []
  for (let i = 0; i <= rings; i++) for (let k = 0; k <= around; k++) {
    const r = 19 * (i / rings) ** 1.25, a = k / around * Math.PI * 2, white = r < 7.6 ? Math.sqrt(ball * ball - r * r) : 8.76 - 0.6 * (r - 7.6), dome = 4.89 + Math.sqrt(Math.max(0, clear * clear - Math.min(r, 7.7) ** 2)), z = r < 7.5 ? mix(dome, white, smooth(5.2, 6.7, r)) : white
    at.set([Math.cos(a) * r, Math.sin(a) * r, z], (i * (around + 1) + k) * 3)
    if (i < rings && k < around) { const p = i * (around + 1) + k; faces.push(p, p + around + 1, p + 1, p + 1, p + around + 1, p + around + 2) }
  }
  const globe = new BufferGeometry(); globe.setAttribute('position', new BufferAttribute(at, 3)); globe.setIndex(faces)
  const eyeball = new ShaderMaterial({
    uniforms: { ...common, uIris: { value: iris.map }, uWhite: { value: whitePicture }, uWindow: { value: windowPicture }, uWindowAt: { value: new Vector3(-0.20, 0.29, 0.93).normalize() }, uMirror: { value: 1 }, uPupil: { value: 2 }, uSeconds: { value: 0 }, uFrom: { value: new Vector3() }, uTurn: { value: new Matrix3() } },
    vertexShader: 'varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `
      ${noise} ${shared} ${irisGlsl}
      varying vec3 vAt; uniform sampler2D uWhite, uWindow; uniform vec3 uFrom, uWindowAt; uniform mat3 uTurn; uniform float uSeconds, uMirror;
      const vec4 PART = ${frame(...trace.white as [number, number, number, number])};
      vec3 mirrored(vec3 r) {
        vec3 side = normalize(cross(vec3(0., 1., 0.), uWindowAt)), up = cross(uWindowAt, side); float ahead = dot(r, uWindowAt);
        vec2 o = vec2(dot(r, side), dot(r, up)) / max(ahead, .05) / vec2(.27, .35);
        // A round mirror bows what is straight. The light is strongest high up in the sky.
        o.x += o.y * .07; o *= 1. + .15 * dot(o, o); vec2 on = o * .5 + .5, d = min(on, 1. - on);
        float within = smoothstep(-.02, .09, d.x) * smoothstep(-.02, .09, d.y) * step(.05, ahead) * mix(.35, 1.1, smoothstep(1.05, .15, length((on - vec2(.36, .80)) * vec2(.8, 1.))));
        // The room behind is dark but for a little light from the wall.
        return within * textureLod(uWindow, on, clamp(log2(512. * fwidth(on.x)) + 1.8, 2.2, 5.)).rgb + vec3(.030, .024, .020) * smoothstep(-.2, .9, r.y);
      }
      void main() {
        float out_ = length(vAt.xy); vec3 ray = normalize(vAt - uFrom), here = uTurn * vAt;
        vec2 p = front(here), lids = openAt(edgesAt(p.x)); float under = lids.x - p.y;
        if (min(under, p.y - lids.y) < -4.) discard;    // well under a lid, even seen from the side
        // Through the cornea the iris seems to lie in a plane a little in front of where it is.
        vec2 q = vAt.xy + ray.xy * ((${plane.toFixed(1)} - vAt.z) / ray.z), on = mix(q, front(vAt), smoothstep(5.6, 6.8, out_));
        vec3 c = texture2D(uWhite, (on - PART.xy) / PART.zw).rgb;
        float t, ring = smoothstep(RIM, RIM * .80, length(q));
        if (ring > 0.) {
          // The light of the first photograph falls on the iris of the second.
          vec2 w = q / RIM; vec3 deep = irisAt(q, vec2(${mmX(trace.pupil[0]!).toFixed(3)}, ${mmY(trace.pupil[1]!).toFixed(3)}), t) * exp(-2.086 + dot(vec2(.478, -.761), w) - 1.507 * w.x * w.x + .497 * w.x * w.y - 2.169 * w.y * w.y) * GAIN;
          deep += vec3(.0022, .0030, .0042); c = mix(c, deep, ring);
        }
        c *= mix(1., mix(.30, 1., smoothstep(0., 2.4, under)), clamp(uShut * 2., 0., 1.));
        vec3 n = normalize(mix(normalize(vAt - vec3(0., 0., 4.89)), normalize(vAt), smoothstep(5.2, 6.7, out_)) + (bumps(vAt * .8 + uSeconds * .03) - .5) * .004);
        c += mirrored(uTurn * reflect(ray, n)) * MIRROR * uMirror * smoothstep(5.8, 5.0, out_) * smoothstep(.2, 1.6, under);
        gl_FragColor = done(c, 1.);
      }`,
    defines: { GAIN: '12.2', MIRROR: '.40' },
  })
  const eye = new Mesh(globe, eyeball); group.add(eye)

  // ---------- the lids and the skin around them
  const cols = 96, rows = 64, sheet = new BufferGeometry(), spots = new Float32Array((cols + 1) * (rows + 1) * 3), places = new Float32Array((cols + 1) * (rows + 1) * 2), cells: number[] = []
  for (let i = 0; i <= cols; i++) for (let k = 0; k <= rows; k++) {
    const x = (i / cols - 0.5) * 84, y = (k / rows - 0.5) * 64, r = Math.hypot(x, y * 1.15), z = Math.sqrt(12.9 ** 2 - Math.min(r, 8.2) ** 2) - 2.2 * smooth(8.2, 15, r) + 2.4 * smooth(8, 20, y) + 1.8 * smooth(10, 22, x), s = (from - z) / (from - plane), p = i * (rows + 1) + k
    spots.set([x * s, y * s, z], p * 3); places.set([x, y], p * 2); if (i < cols && k < rows) cells.push(p, p + rows + 1, p + 1, p + 1, p + rows + 1, p + rows + 2)
  }
  sheet.setAttribute('position', new BufferAttribute(spots, 3)); sheet.setAttribute('aOn', new BufferAttribute(places, 2)); sheet.setIndex(cells)
  const skin = new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...common, uLids: { value: lidsPicture } },
    vertexShader: 'attribute vec2 aOn; varying vec2 vOn; void main() { vOn = aOn; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `
      ${shared} varying vec2 vOn; uniform sampler2D uLids;
      const vec4 PART = ${frame(0, 0, trace.wide, trace.tall)};
      /* The photograph; near its edge it goes dark, and past it it is mirrored and soft. The step between pixels is given, for the lids cut the picture in two. A soft above 0 blurs over that many millimetres. */
      vec2 stepX, stepY;
      vec3 at(float y, float soft) {
        vec2 uv = (vec2(vOn.x, y) - PART.xy) / PART.zw, off = (abs(uv - .5) - .5) * PART.zw; float past = length(max(off, 0.)), wide = exp2(min(6., past * 2.));
        return (soft > 0. ? textureGrad(uLids, uv, vec2(soft, 0.) / PART.zw, vec2(0., soft) / PART.zw) : textureGrad(uLids, uv, stepX * wide, stepY * wide)).rgb * exp(-.40 * length(max(off + 1.6, 0.)));
      }
      void main() {
        stepX = dFdx(vOn) / PART.zw; stepY = dFdy(vOn) / PART.zw; vec4 e = edgesAt(vOn.x); vec2 lids = openAt(e); float y = vOn.y, over = y - lids.x, below = lids.y - y;
        float cover = min(1., smoothstep(-.13, .13, over * e.a) + smoothstep(-.13, .13, below) + smoothstep(.3, .1, lids.x - lids.y)); if (cover < .004) discard;
        vec3 c;
        if (over > below) {
          // A glance moves the lid a little: the skin up to the fold stretches. In a blink the lashes ride down with the edge, and smooth skin unrolls behind them.
          float gap = e.b - lids.x, was = e.b - e.r, near = y; if (over < gap) near = e.r + over * was / gap;
          c = at(near, 0.); float far = smoothstep(.05, .22, uShut);
          if (far > 0.) { vec3 plain = at(near, 2.6); vec3 ride = mix(plain / (.9 + 2.5 * plain.g), at(e.r + over, 0.), smoothstep(4.6, 2.8, over)); c = mix(c, mix(ride, at(y, 0.), smoothstep(gap - .5, gap + .3, over)), far); }
        } else c = at(y - (lids.y - e.g) * smoothstep(6., 0., below), 0.);
        gl_FragColor = done(c, cover);
      }`,
  })
  const lids = new Mesh(sheet, skin); lids.renderOrder = 1; group.add(lids)

  const gaze = { x: 0, y: 0, toX: 0, toY: 0, wait: 1 }, state = { pupil: 2, next: 6, clock: 0, shown: 0 }, turn = new Euler(), q = new Quaternion(), back = new Matrix4(), centre = new Vector3(0, 0, plane), blink = { shut: 0.10, open: 0.26 }
  return {
    group, pupil: () => state.pupil,
    shot(size) {
      if (control.flight > 0) return { at: centre, distance: 2.4, yaw: 0, pitch: 0, x: 0.5, y: 0.5, fov: 32, pace: 3.1, turn: [0, 0, 0], near: [0, 0] }
      const aspect = size.width / size.height, tall = size.upright ? Math.max(24.4, 12.9 / aspect) : size.low ? 15.8 : Math.min(18, 33 / aspect), distance = tall / 2 / Math.tan(16 * Math.PI / 180)
      return { at: centre, distance, yaw: 0, pitch: 0, x: size.upright ? 0.5 : control.set.opening ? 0.65 : 0.63, y: size.upright ? 0.55 : 0.5, fov: 32, pace: 1.6, turn: [0.16, 0.1, 0.12], near: [-0.05, 0.85] }
    },
    update(delta, camera) {
      const s = control.set, level = brightness(s.light), rods = rodShare(level), flying = control.flight > 0; state.clock += delta
      // The pupil shuts in a second and opens over several; it never quite stands still. What we see of it is what the cornea shows, as in the formula.
      const want = (flying ? 9.6 : pupilFor(level)) / 2 * (1 + 0.012 * Math.sin(state.clock * 1.7) + 0.009 * Math.sin(state.clock * 4.1 + 1)); state.pupil = damp(state.pupil, want, want < state.pupil ? 4.2 : flying ? 3.2 : 1.3, delta)
      gaze.wait -= delta; if (gaze.wait < 0) { gaze.wait = 0.5 + Math.random() * 2.2; gaze.toX = control.pointer.x * 0.11 + (Math.random() - 0.5) * 0.03; gaze.toY = control.pointer.y * 0.07 + (Math.random() - 0.5) * 0.02 }
      if (flying) gaze.toX = gaze.toY = 0
      gaze.x = damp(gaze.x, gaze.toX, 26, delta); gaze.y = damp(gaze.y, gaze.toY, 26, delta)
      state.next -= delta; const into = -state.next; if (into > blink.shut + blink.open || flying) state.next = 5 + Math.random() * 5
      const b = into <= 0 || flying ? 0 : into < blink.shut ? smooth(0, blink.shut, into) : 1 - smooth(0, blink.open, into - blink.shut)
      // The upper lid goes along when the eye looks up or down.
      common.uShut.value = clamp(b - gaze.y * 0.55 * (1 - b), -0.05, 1)
      if (ready === 2 && iris.ready) state.shown = Math.min(1, state.shown + delta * 2.5); common.uShown.value = smooth(0, 1, state.shown)
      eye.quaternion.copy(q.setFromEuler(turn.set(-gaze.y, gaze.x, 0))); eye.updateMatrixWorld()
      const u = eyeball.uniforms; back.copy(eye.matrixWorld).invert(); (u.uFrom!.value as Vector3).copy(camera.position).applyMatrix4(back); (u.uTurn!.value as Matrix3).setFromMatrix4(eye.matrixWorld)
      u.uPupil!.value = state.pupil; u.uSeconds!.value = state.clock; u.uMirror!.value = smooth(16, 24, camera.position.length())
      common.uDay.value = mix(0.24, 1, smooth(0.12, 0.62, s.light)) * mix(1, 1.45, smooth(0.62, 1, s.light)) * (1 - 0.25 * rods)
    },
    mood: () => ({ rods: control.flight > 0 ? 0 : rodShare(brightness(control.set.light)), gain: 1, glow: 0.45 }),
    dispose() { for (const x of [globe, eyeball, sheet, skin, windowPicture, edges, lidsPicture!, whitePicture!]) x.dispose() },
  }
}
