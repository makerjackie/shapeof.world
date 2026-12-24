/**
 * The eye from very close. Millimetres; the eyeball's centre is the origin and it looks along +z.
 * The cornea really bends the view of the iris (index 1.336) and mirrors the window. The iris is a landscape of heights that
 * is walked through ray by ray, so its fibres hide and shade each other.
 */
import { BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Euler, Group, InstancedBufferAttribute, InstancedBufferGeometry, Matrix3, Matrix4, Mesh, PlaneGeometry, Quaternion, ShaderMaterial, SRGBColorSpace, Vector3, type PerspectiveCamera } from 'three'
import { noise } from './glsl'
import { irisGlsl, type createIris } from './iris'
import { clamp, damp, dice, mix, smooth } from './math'
import { brightness, pupilFor, rodShare } from './optics'
import type { Control, Place } from './places'

export const ball = 11.6
/** The window the eye looks at, with someone standing in it: only ever seen as a small reflection. */
function drawWindow() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 680; const g = c.getContext('2d')!, d = dice(5)
  const sky = g.createLinearGradient(0, 0, 0, 680); sky.addColorStop(0, '#b9d6f5'); sky.addColorStop(0.45, '#f3f1ea'); sky.addColorStop(0.72, '#ffd9a0'); sky.addColorStop(1, '#e8a566'); g.fillStyle = sky; g.fillRect(0, 0, 512, 680)
  g.filter = 'blur(3px)'
  g.fillStyle = '#8a8f98'; for (let i = 0; i < 9; i++) { const x = i * 62 - 20, h = 60 + d() * 90; g.fillRect(x, 560 - h, 58, 200) }
  g.fillStyle = '#4b4a3c'; for (let i = 0; i < 90; i++) { g.beginPath(); g.arc(20 + d() * 200, 500 + d() * 170, 6 + d() * 20, 0, 7); g.fill() }
  // Someone at the window, waving.
  g.filter = 'blur(1.6px)'; g.fillStyle = '#0c0a0c'
  const shape = (start: [number, number], curves: number[][]) => { g.beginPath(); g.moveTo(...start); for (const [a, b, e, f, x, y] of curves) g.bezierCurveTo(a!, b!, e!, f!, x!, y!); g.closePath(); g.fill() }
  // Thicker at one end than at the other: an arm, a finger.
  const limb = (x0: number, y0: number, r0: number, x1: number, y1: number, r1: number) => { const l = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / l, ny = (x1 - x0) / l; g.beginPath(); g.moveTo(x0 + nx * r0, y0 + ny * r0); g.lineTo(x1 + nx * r1, y1 + ny * r1); g.lineTo(x1 - nx * r1, y1 - ny * r1); g.lineTo(x0 - nx * r0, y0 - ny * r0); g.fill(); g.beginPath(); g.arc(x0, y0, r0, 0, 7); g.arc(x1, y1, r1, 0, 7); g.fill() }
  shape([343, 246], [[372, 246, 387, 268, 386, 297], [385, 326, 368, 360, 344, 362], [320, 360, 303, 326, 302, 297], [301, 268, 314, 246, 343, 246]]); shape([352, 254], [[338, 246, 334, 222, 352, 216], [374, 212, 384, 238, 368, 252], [364, 256, 358, 257, 352, 254]])
  shape([322, 340], [[322, 372, 320, 384, 300, 394], [270, 408, 240, 412, 232, 450], [222, 510, 246, 590, 244, 680], [310, 680, 380, 680, 444, 680], [444, 590, 466, 510, 454, 450], [446, 412, 418, 408, 388, 394], [368, 384, 366, 372, 366, 340]])
  limb(252, 442, 25, 196, 478, 18); limb(196, 478, 18, 178, 372, 11.5); shape([167, 372], [[160, 352, 160, 338, 166, 326], [176, 320, 190, 321, 196, 328], [200, 344, 196, 358, 189, 374], [182, 378, 174, 378, 167, 372]])
  for (const [x, y, u, v] of [[168, 330, 156, 292], [176, 326, 171, 282], [185, 326, 187, 283], [193, 330, 203, 294]] as const) limb(x, y, 5, u, v, 3.8); limb(193, 354, 6, 214, 334, 4.4)
  g.filter = 'none'; g.fillStyle = '#0b0808'; g.fillRect(0, 0, 512, 26); g.fillRect(0, 656, 512, 24); g.fillRect(0, 0, 24, 680); g.fillRect(488, 0, 24, 680); g.fillRect(247, 0, 18, 680); g.fillRect(0, 212, 512, 14); g.fillRect(0, 440, 512, 12)
  for (const [x, w] of [[24, 86], [402, 86]] as const) for (let i = 0; i < w; i += 2) { g.fillStyle = `rgba(${205 + 40 * Math.sin(i * 0.33)}, ${190 + 34 * Math.sin(i * 0.33)}, 168, .62)`; g.fillRect(x + i, 26, 2, 630) }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t
}
/** Fine red vessels over the white, running in from both corners. */
function drawVeins() {
  const c = document.createElement('canvas'); c.width = 1536; c.height = 768; const g = c.getContext('2d')!, d = dice(23); g.fillStyle = '#000'; g.fillRect(0, 0, 1536, 768); g.lineCap = 'round'
  const run = (x: number, y: number, a: number, w: number, left: number) => {
    let bend = 0
    while (left > 0 && w > 0.35) {
      const step = 7; bend = bend * 0.8 + d.bell() * 0.16; a += bend * 0.5; const nx = x + Math.cos(a) * step, ny = y + Math.sin(a) * step
      g.strokeStyle = `rgba(255,255,255,${Math.min(0.9, 0.25 + w * 0.2)})`; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); x = nx; y = ny; left -= step; w *= 0.992
      if (d() < 0.05) run(x, y, a + (d() < 0.5 ? -1 : 1) * d.from(0.4, 0.9), w * d.from(0.45, 0.75), left * d.from(0.3, 0.8))
      const r = Math.hypot((x - 768) / 768 * 17, (y - 384) / 768 * 17); if (r < 6.4) left = Math.min(left, 24)
    }
  }
  for (let i = 0; i < 46; i++) { const s = i % 2 ? 1 : -1; run(768 + s * d.from(600, 780), 384 + d.bell() * 130, s > 0 ? Math.PI + d.bell() * 0.25 : d.bell() * 0.25, d.from(1, 3.4), d.from(260, 620)) }
  const t = new CanvasTexture(c); t.anisotropy = 4; t.generateMipmaps = true; return t
}

const lids = /* glsl */ `
  uniform float uBlink;
  const float G = 11.6;
  /* Height of the edge of a lid on the eyeball, in mm along the surface; s is 1 for the upper lid. */
  float edge(float x, float s) { float k = clamp(1. - pow(abs(x + .7) / 15.4, 2.2), 0., 1.); float open = s > 0. ? 4.35 * pow(k + 1e-4, .55) : -5.35 * pow(k + 1e-4, .8); float shut = -4.4 * pow(k + 1e-4, .8); return mix(open, shut + s * .05, uBlink * (s > 0. ? 1. : .9)); }
  /* A point of a lid: v runs from where it touches the eye, over its wet edge, and away over the skin. */
  vec3 lidAt(float x, float v, float s, out float away) {
    float m = clamp(v / .14, 0., 1.), k = clamp((v - .14) / .86, 0., 1.), bend = m * 1.5708, thick = s > 0. ? 1.7 : 1.35;
    float a = .75 * (1. - cos(bend)) + 17. * pow(k, 1.35), o = thick * sin(bend);
    float fold = s > 0. ? 3.3 - 1.4 * uBlink * 0. : 4.6; o += .55 * sin(min(a / fold, 1.) * 3.14159) * step(.0001, k);
    o -= (s > 0. ? .85 : .35) * exp(-pow((a - fold) / .42, 2.)); o += (s > 0. ? 1.7 : .3) * smoothstep(fold, fold + 2.4, a) + .035 * a * a;
    float up = (edge(x, s) + s * a) / G, side = x / G, r = G + .02 + o; away = a;
    return vec3(sin(side), cos(side) * sin(up), cos(side) * cos(up)) * r;
  }
`
const env = /* glsl */ `
  uniform sampler2D uWindow; uniform float uDay; uniform vec3 uWindowAt;
  /* What stands around the eye, for reflections. */
  vec3 around(vec3 r, float rough) {
    vec3 side = normalize(cross(vec3(0., 1., 0.), uWindowAt)), up = cross(uWindowAt, side); float ahead = dot(r, uWindowAt);
    vec2 at = vec2(dot(r, side), dot(r, up)) / max(ahead, .05) / vec2(.40, .53) * .5 + .5; vec2 d = min(at, 1. - at); float soft = .012 + rough;
    float within = smoothstep(0., soft, d.x) * smoothstep(0., soft, d.y) * step(.05, ahead);
    vec3 room = vec3(.020, .016, .014) * (1. + r.y) + vec3(.34, .15, .05) * smoothstep(.985, 1., dot(r, normalize(vec3(.70, -.12, .72)))) * 3.;
    return (room + within * textureLod(uWindow, at, rough * 24.).rgb * 13.) * uDay * (1. - .8 * smoothstep(.62, .85, r.y));
  }
`
export function createMacro(control: Control, iris: ReturnType<typeof createIris>, detail: number): Place & { pupil(): number } {
  const group = new Group(), windowPicture = drawWindow(), veins = drawVeins(), windowAt = new Vector3(-0.27, 0.33, 0.9).normalize()
  const shared = { uWindow: { value: windowPicture }, uDay: { value: 1 }, uWindowAt: { value: windowAt }, uBlink: { value: 0 }, uSeconds: { value: 0 }, uLamp: { value: new Vector3(-0.62, 0.44, 0.65).normalize() }, uLampColor: { value: new Color(1, 0.95, 0.88) } }

  // ---------- the eyeball
  const rings = 120, around = 160, at = new Float32Array((rings + 1) * (around + 1) * 3), faces: number[] = []
  for (let i = 0; i <= rings; i++) for (let k = 0; k <= around; k++) {
    const r = 11.5 * (i / rings), a = k / around * Math.PI * 2, white = Math.sqrt(Math.max(0, ball * ball - r * r)), clear = 4.89 + Math.sqrt(Math.max(0, 7.8 * 7.8 - Math.min(r, 7.7) ** 2)), z = r < 7.5 ? mix(clear, white, smooth(5.2, 6.7, r)) : white
    at.set([Math.cos(a) * r, Math.sin(a) * r, z], (i * (around + 1) + k) * 3)
    if (i < rings && k < around) { const p = i * (around + 1) + k; faces.push(p, p + around + 1, p + 1, p + 1, p + around + 1, p + around + 2) }
  }
  const globe = new BufferGeometry(); globe.setAttribute('position', new BufferAttribute(at, 3)); globe.setIndex(faces)
  const eyeball = new ShaderMaterial({
    defines: { TALL: '.36', WALK: detail < 1 ? 22 : 34 },
    uniforms: { ...shared, uIris: { value: iris.map }, uIrisSize: { value: iris.size }, uVeins: { value: veins }, uPupil: { value: 2 }, uFine: { value: 60 }, uFrom: { value: new Vector3() }, uTurn: { value: new Matrix3() }, uLampHere: { value: new Vector3() }, uClip: { value: new Matrix4() } },
    vertexShader: 'varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `
      ${noise} ${irisGlsl} ${lids} ${env}
      varying vec3 vAt; uniform sampler2D uVeins; uniform vec3 uFrom, uLampHere, uLampColor; uniform mat3 uTurn; uniform mat4 uClip; uniform float uSeconds;
      const float FLOOR = 9.05;
      vec3 irisAt(vec3 from, vec3 ray, out float seen) {
        // Walk down through the relief until the ray is under it.
        float top = FLOOR + .86, low = FLOOR - .30, t = (top - from.z) / ray.z, end = (low - from.z) / ray.z, step_ = (end - t) / float(WALK), before = t; vec3 p; bool hit = false;
        for (int i = 0; i <= WALK; i++) { p = from + ray * t; float r = length(p.xy); if (r > uPupil && p.z < FLOOR + relief(p.xy)) { hit = true; break; } before = t; t += step_; }
        seen = 0.; if (!hit) return vec3(0.);
        for (int i = 0; i < 6; i++) { float m = (before + t) * .5; p = from + ray * m; if (length(p.xy) > uPupil && p.z < FLOOR + relief(p.xy)) t = m; else before = m; }
        p = from + ray * t; float r = length(p.xy), k = clamp((r - uPupil) / (RIM - uPupil), 0., 1.); seen = 1.;
        float e = max(.012, 1.1 / uFine), hx = relief(p.xy + vec2(e, 0.)) - relief(p.xy - vec2(e, 0.)), hy = relief(p.xy + vec2(0., e)) - relief(p.xy - vec2(0., e));
        vec3 n = normalize(vec3(-hx, -hy, 2. * e)); vec4 s = strandAt(p.xy);
        float crease = clamp(.62 + (s.r - lowAt(p.xy, 5.)) * 2.1, 0., 1.35), broad = clamp(.55 + (lowAt(p.xy, 4.) - lowAt(p.xy, 7.)) * 3., .1, 1.4);
        // The lamp, bent by the cornea as well, and the shadows of the fibres.
        vec3 lamp = normalize(vec3(uLampHere.xy * .86, .62)); float shade = 1.;
        for (int i = 1; i <= 9; i++) { float go = float(i) * float(i) * .013; vec3 q = p + lamp * (go + .02); shade = min(shade, 1. - smoothstep(-.01, .10, FLOOR + relief(q.xy) - q.z)); }
        float facing = clamp(dot(n, lamp), 0., 1.), wrap = clamp(dot(n, lamp) * .6 + .4, 0., 1.);
        vec3 skin = pigment(s, k, p.xy);
        // The cornea gathers light onto the side away from the lamp: the glow that makes an eye look alive.
        float far = dot(p.xy / RIM, -normalize(uLampHere.xy)), glow = .50 + 1.75 * smoothstep(-.55, .95, far) * smoothstep(1.12, .55, r / RIM);
        vec3 c = skin * uLampColor * (facing * mix(.12, 1., shade) * 1.75 + wrap * wrap * .50) * glow * crease;
        c += skin * vec3(.62, .74, .95) * .34 * crease * broad; c += skin * skin * vec3(1.6, .9, .4) * glow * .5 * s.r;
        vec3 h = normalize(lamp - ray); c += vec3(.55, .42, .30) * pow(clamp(dot(n, h), 0., 1.), 30.) * shade * crease * .16 * glow;
        c *= mix(.30, 1., smoothstep(0., .5, crease)); c *= 1. - .55 * smoothstep(.78, 1.0, k);
        return c * uDay;
      }
      void main() {
        float r = length(vAt.xy), limb = smoothstep(5.2, 6.7, r); vec3 white = normalize(vAt), clear = normalize(vAt - vec3(0., 0., 4.89)), n = normalize(mix(clear, white, limb)), ray = normalize(vAt - uFrom);
        vec3 out_ = normalize(uTurn * vAt); float side = asin(clamp(out_.x, -1., 1.)) * G, up = atan(out_.y, out_.z) * G, over = edge(side, 1.) - up, under = up - edge(side, -1.);
        if (min(over, under) < -.8) discard;                                  // under a lid
        float shade = mix(.16, 1., smoothstep(-.2, 3.0, over)) * mix(.45, 1., smoothstep(-.1, 1.3, under)) * mix(.35, 1., smoothstep(15.5, 8., abs(side + .7)));
        // The white: not white at all, and laced with vessels.
        vec3 lampW = normalize(vec3(uLampHere.xy, .55)); float lit = clamp(dot(white, lampW) * .62 + .38, 0., 1.);
        vec3 bump = bumps(vAt * 1.6) * .05; float vein = texture2D(uVeins, vAt.xy / 34. * vec2(1., 2.) + .5).r, deep = clouds(vAt * .55);
        vec3 flesh = mix(vec3(.60, .54, .50), vec3(.62, .43, .37), smoothstep(7., 13., abs(vAt.x)) * .8 + .12 * deep);
        flesh = mix(flesh, vec3(.42, .055, .035), min(1., vein * 1.5) * .8 * smoothstep(6.1, 8.5, r)); flesh = mix(flesh, vec3(.30, .32, .38), .16 * smoothstep(8.5, 6.3, r));
        vec3 c = flesh * (uLampColor * lit * lit * 1.15 + vec3(.10, .10, .12)) * uDay;
        // The iris behind the cornea.
        float ring = smoothstep(6.45, 5.55, r + (cloud(vAt * 3.) - .5) * .22);
        if (ring > 0.) {
          float seen; vec3 into = refract(ray, n, 1. / 1.336), deepC = irisAt(vAt, into, seen);
          // At the very back of the pupil there is only a breath of red.
          if (seen < .5) deepC = vec3(.010, .0028, .0016) * uDay * smoothstep(3.6, 0., r);
          c = mix(c, deepC, ring);
        }
        c *= shade;
        // The wet front mirrors the room.
        vec3 wet = normalize(n + (bumps(vAt * .9 + uSeconds * .02) * .012 + bump * limb)), back = reflect(ray, wet); float fres = .021 + .979 * fifth(dot(wet, -ray));
        c += around(uTurn * back, .004 + .10 * limb) * fres * mix(1., .55, limb) * smoothstep(-.1, .5, over);
        // A line of tears rests on the lower lid.
        float tear = exp(-pow((under - .16) / .085, 2.)); c += vec3(.9, .93, 1.) * tear * (.06 + .75 * exp(-pow((side + 3.4) / 2.6, 2.)) + .25 * exp(-pow((side - 5.) / 1.5, 2.))) * uDay;
        gl_FragColor = vec4(c, 1.);
        // The iris and the reflections both stand in the plane of the iris, not on the cornea; the lens should know.
        vec4 deepAt = uClip * vec4(vAt.xy, mix(9.3, vAt.z, smoothstep(5.8, 7.4, r)), 1.); gl_FragDepth = deepAt.z / deepAt.w * .5 + .5;
      }`,
  })
  const eye = new Mesh(globe, eyeball); group.add(eye)

  // ---------- the lids
  const wide = 150, deep = 70, sheet = new BufferGeometry(), spots = new Float32Array((wide + 1) * (deep + 1) * 3), cells: number[] = []
  for (let i = 0; i <= wide; i++) for (let k = 0; k <= deep; k++) { spots.set([(i / wide * 2 - 1) * 17, (k / deep) ** 1.25, 0], (i * (deep + 1) + k) * 3); if (i < wide && k < deep) { const p = i * (deep + 1) + k; cells.push(p, p + 1, p + deep + 1, p + deep + 1, p + 1, p + deep + 2) } }
  sheet.setAttribute('position', new BufferAttribute(spots, 3)); sheet.setIndex(cells)
  const skins = [1, -1].map(s => new ShaderMaterial({
    side: DoubleSide, uniforms: { ...shared, uSide: { value: s } },
    vertexShader: /* glsl */ `
      ${lids} uniform float uSide; varying vec3 vN, vP; varying vec2 vOn;
      void main() {
        float a, b; vec3 p = lidAt(position.x, position.y, uSide, a), px = lidAt(position.x + .05, position.y, uSide, b), pv = lidAt(position.x, position.y + .004, uSide, b);
        vN = normalize(cross(px - p, pv - p)) * uSide; vP = p; vOn = vec2(position.x, a + min(position.y / .14, 1.) * 1.2); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: /* glsl */ `
      ${noise} ${env} varying vec3 vN, vP; varying vec2 vOn; uniform vec3 uLamp, uLampColor; uniform float uSide;
      void main() {
        float a = vOn.y; vec3 v = normalize(cameraPosition - vP), n = normalize(vN);
        float wetness = smoothstep(1.35, .75, a);
        float pore = cloud(vec3(vOn * vec2(5.5, 7.), 2.)) * .6 + cloud(vec3(vOn * vec2(13., 15.), 5.)) * .4, line = cloud(vec3(vOn.x * .7, vOn.y * 4.2 + cloud(vec3(vOn.x * .8, vOn.y, 1.)) * 1.6, 8.));
        n = normalize(n + (bumps(vec3(vOn * vec2(6., 8.), 2.)) * .10 + bumps(vec3(vOn.x * .8, vOn.y * 4.2, 8.)) * vec3(0., .085, .02)) * (1. - wetness * .8));
        vec3 tone = mix(vec3(.50, .235, .145), vec3(.62, .33, .215), pore) * (.89 + .17 * line); tone = mix(tone, vec3(.52, .215, .15), smoothstep(2.6, .9, a) * .6); tone = mix(tone, vec3(.60, .30, .235) * (.8 + .4 * pore), wetness);
        float face = dot(n, uLamp), lit = clamp(face * .7 + .3, 0., 1.); lit *= lit; vec3 scatter = vec3(1., .42, .26) * smoothstep(-.5, .25, face) * smoothstep(.9, .1, face) * .09;
        vec3 c = tone * (uLampColor * lit * 1.5 + scatter + vec3(.05, .05, .065));
        c *= mix(.35, 1., smoothstep(0., .9, a)); vec3 h = normalize(uLamp + v); c += vec3(.9, .85, .8) * pow(clamp(dot(n, h), 0., 1.), mix(18., 90., wetness)) * mix(.10, .85, wetness);
        c += around(reflect(-v, n), .30) * wetness * (.03 + .4 * fifth(dot(n, v)));
        c *= mix(.12, 1., smoothstep(17., 9., abs(vOn.x))) * mix(.25, 1., smoothstep(15., 5., a)); c = mix(c, tone * .24, smoothstep(14.4, 16.8, abs(vOn.x)) * smoothstep(1., 4., a));
        gl_FragColor = vec4(c * uDay, 1.);
      }`,
  }))
  for (const paint of skins) { const m = new Mesh(sheet, paint); m.frustumCulled = false; group.add(m) }

  // ---------- the hollow beside each corner, where the lids run out
  const cheek = new PlaneGeometry(90, 60), hollow = new ShaderMaterial({
    uniforms: shared, vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position + vec3(0., 0., .6), 1.); }',
    fragmentShader: /* glsl */ `
      ${noise} varying vec3 vP; uniform float uDay;
      void main() {
        vec2 q = vec2(abs(vP.x) - 11.6, vP.y + .4 + .02 * abs(vP.x)); float far = length(q * vec2(1., .8)), pore = cloud(vec3(vP.xy * vec2(2.4, 3.), 2.)) * .6 + cloud(vec3(vP.xy * 6., 5.)) * .4, line = cloud(vec3(vP.x * .3, vP.y * 1.6 + pore, 8.));
        vec3 tone = mix(vec3(.50, .235, .145), vec3(.62, .33, .215), pore) * (.85 + .25 * line);
        float seam = exp(-q.y * q.y / (.25 + .10 * max(q.x, 0.) * max(q.x, 0.))); gl_FragColor = vec4(tone * mix(.05, .24, smoothstep(0., 5., far)) * (1. - .55 * seam * smoothstep(12., 0., q.x)) * uDay, 1.);
      }`,
  })
  group.add(new Mesh(cheek, hollow))

  // ---------- the lashes
  const d = dice(3), sides = 5, along = 18, hair = new InstancedBufferGeometry(), skeleton: number[] = [], joints: number[] = [], who: number[] = [], how: number[] = []
  for (let i = 0; i <= along; i++) for (let k = 0; k < sides; k++) skeleton.push(i / along, k / sides * 6.28318, 0)
  for (let i = 0; i < along; i++) for (let k = 0; k < sides; k++) { const p = i * sides + k, q = i * sides + (k + 1) % sides; joints.push(p, q, p + sides, p + sides, q, q + sides) }
  for (const s of [1, -1]) for (let i = 0, n = s > 0 ? 210 : 84; i < n; i++) {
    const x = (i / n * 2 - 1) * 14.2 + d.bell() * 0.12, clump = Math.round(x / (s > 0 ? 0.62 : 0.9)) * (s > 0 ? 0.62 : 0.9), middle = 1 - Math.abs(x / 15) ** 2
    who.push(x, s, (s > 0 ? d.from(6.5, 9.8) : d.from(3.6, 5.6)) * (0.55 + 0.45 * middle), d.from(0.8, 1.2)); how.push(clump - x, d.from(0.10, 0.17), d.bell() * 0.13, d())
  }
  hair.setAttribute('position', new BufferAttribute(new Float32Array(skeleton), 3)); hair.setIndex(joints); hair.setAttribute('aWho', new InstancedBufferAttribute(new Float32Array(who), 4)); hair.setAttribute('aHow', new InstancedBufferAttribute(new Float32Array(how), 4)); hair.instanceCount = who.length / 4
  const lash = new ShaderMaterial({
    uniforms: shared,
    vertexShader: /* glsl */ `
      ${lids} attribute vec4 aWho, aHow; varying vec3 vN, vP; varying float vS;
      vec3 path(float s) {
        float a, x = aWho.x, side = aWho.y, len = aWho.z; vec3 root = lidAt(x, aHow.y, side, a), out_ = normalize(root); root -= out_ * .35; vec3 up = normalize(vec3(-out_.x * out_.y, 1. - out_.y * out_.y, -out_.y * out_.z));
        float curl = side > 0. ? mix(.95, .1, uBlink) : -.62; vec3 fan = vec3(1., 0., 0.) * (x * .045 + aHow.z * .7);
        vec3 p = root + (out_ * (s - .34 * s * s) * .95 + up * (curl * s * s * aWho.w * .72 - (side > 0. ? .30 : .12) * s) + fan * s) * len;
        p.x += aHow.x * 1.05 * smoothstep(.1, .95, s); return p;
      }
      void main() {
        float s = position.x; vec3 p = path(s), run = normalize(path(s + .02) - p), a = normalize(cross(run, vec3(.3, .2, 1.))), b = cross(run, a); vec3 n = a * cos(position.y) + b * sin(position.y);
        p += n * .047 * (1. - pow(s, 1.5)) * mix(.55, 1., smoothstep(0., .12, s)); vN = n; vP = p; vS = s; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: /* glsl */ `varying vec3 vN, vP; varying float vS; uniform vec3 uLamp; uniform float uDay; void main() { vec3 n = normalize(vN), v = normalize(cameraPosition - vP), h = normalize(uLamp + v); float l = clamp(dot(n, uLamp) * .5 + .5, 0., 1.); gl_FragColor = vec4((vec3(.010, .006, .005) * (l + .3) + vec3(.22, .17, .14) * pow(clamp(dot(n, h), 0., 1.), 22.) * .5) * uDay, 1.); }`,
  })
  const lashes = new Mesh(hair, lash); lashes.frustumCulled = false; group.add(lashes)

  const gaze = { x: 0, y: 0, toX: 0, toY: 0, wait: 1 }, state = { pupil: 2, blink: 0, next: 9, clock: 0 }, turn = new Euler(), q = new Quaternion(), back = new Matrix4(), centre = new Vector3(0, 0, 9.4)
  return {
    group, pupil: () => state.pupil,
    shot(size) {
      if (control.flight > 0) return { at: centre, distance: 2.4, yaw: 0, pitch: 0, x: 0.5, y: 0.5, fov: 32, open: 0.004, pace: 3.1, turn: [0, 0, 0], near: [0, 0] }
      const tall = size.upright ? Math.max(23, 11.9 * size.height / size.width) : size.low ? 14.2 : 13.6, distance = tall / 2 / Math.tan(16 * Math.PI / 180)
      return { at: centre, distance, yaw: 0, pitch: 0, x: size.upright ? 0.5 : control.set.opening ? 0.665 : 0.63, y: size.upright ? 0.55 : size.low ? 0.48 : 0.5, fov: 32, open: size.upright ? 0.085 : 0.075, pace: 1.6, turn: [0.42, 0.25, 0.3], near: [-0.12, 0.85] }
    },
    update(delta, camera, size) {
      const s = control.set, level = brightness(s.light), rods = rodShare(level); state.clock += delta
      // The pupil shuts in a second and opens over several; it never quite stands still.
      const want = (control.flight > 0 ? 8.6 : pupilFor(level)) / 1.13 / 2 * (1 + 0.012 * Math.sin(state.clock * 1.7) + 0.009 * Math.sin(state.clock * 4.1 + 1)); state.pupil = damp(state.pupil, want, want < state.pupil ? 4.2 : control.flight > 0 ? 3.2 : 1.3, delta)
      gaze.wait -= delta; if (gaze.wait < 0) { gaze.wait = 0.5 + Math.random() * 2.2; gaze.toX = control.pointer.x * 0.11 + (Math.random() - 0.5) * 0.035; gaze.toY = control.pointer.y * 0.07 + (Math.random() - 0.5) * 0.025 }
      if (control.flight > 0) gaze.toX = gaze.toY = 0
      gaze.x = damp(gaze.x, gaze.toX, 26, delta); gaze.y = damp(gaze.y, gaze.toY, 26, delta)
      state.next -= delta; if (state.next < -0.28) state.next = 5 + Math.random() * 5; const b = state.next < 0 && control.flight <= 0 ? -state.next / 0.28 : 0; shared.uBlink.value = Math.sin(clamp(b) * Math.PI) ** 0.8 * 0.97
      eye.quaternion.copy(q.setFromEuler(turn.set(-gaze.y, gaze.x, 0))); eye.updateMatrixWorld()
      const u = eyeball.uniforms; back.copy(eye.matrixWorld).invert(); (u.uFrom!.value as Vector3).copy(camera.position).applyMatrix4(back); (u.uTurn!.value as Matrix3).setFromMatrix4(eye.matrixWorld); (u.uLampHere!.value as Vector3).copy(shared.uLamp.value).transformDirection(back)
      ;(u.uClip!.value as Matrix4).multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(eye.matrixWorld); u.uPupil!.value = state.pupil; const far = camera.position.length() - 9; u.uFine!.value = size.height * (globalThis.devicePixelRatio > 1.5 ? 1.75 : 1) / (2 * Math.tan(camera.fov * Math.PI / 360) * Math.max(0.5, far)); shared.uSeconds.value = state.clock
      shared.uDay.value = mix(0.30, 1, smooth(0.12, 0.62, s.light)) * mix(1, 1.45, smooth(0.62, 1, s.light)) * (1 - 0.25 * rods)
    },
    mood: () => ({ rods: control.flight > 0 ? 0 : rodShare(brightness(control.set.light)), gain: 1.12, glow: 0.55 }),
    dispose() { for (const x of [globe, eyeball, sheet, cheek, hollow, ...skins, hair, lash, windowPicture, veins]) x.dispose() },
  }
}
