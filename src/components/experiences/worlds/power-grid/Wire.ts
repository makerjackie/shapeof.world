/**
 * A house wire under the microscope: 2.5 mm² copper, one side ground flat, polished and etched so its crystals show, a
 * human hair lying across it, and one row of electrons dyed blue. Everything is drawn to scale, in micrometres; the shake
 * of the electrons is slowed, never enlarged.
 */
import * as T from 'three'
import facts from './desk.json'
import { BRIGHT, FINISH, HASH, picture, SCREEN, screen, type Place, type Size } from './load'
import { currentOf, drift, HOUSE, MAINS_HZ, shake, TAU, wattsAt } from './model'

/** Radius of the wire, µm. */
const RADIUS = Math.sqrt(HOUSE.wire / Math.PI) * 1e6
/** One beat of the mains takes this many times longer on screen. */
export const SLOWED = 50
export const KETTLE = 1800
export type Flow = 'kettle' | 'lamp' | 'walk'
export const WATTS: Record<Flow, number> = { kettle: KETTLE, lamp: 10, walk: KETTLE }
/** Height of the picture, µm, from the slider's 0 to 1. */
const FAR = 3400, NEAR = 26
export const fieldAt = (zoom: number) => FAR * (NEAR / FAR) ** zoom
/** Where the hair crosses, µm left of the blue row. */
const HAIR = -58

const paint = `
varying vec2 vAt; uniform vec2 uCentre, uHalf, uLight; uniform float uMove, uDpr, uGlow, uInset, uBlur; uniform vec3 uLens; uniform vec4 uCrop, uRect; uniform vec2 uPixels; uniform sampler2D uDesk, uLamp;
${BRIGHT}${FINISH}${HASH}
const float R = ${RADIUS.toFixed(1)}, FLAT = ${(RADIUS * 0.86).toFixed(1)}, H = ${(HOUSE.hair * 5e5).toFixed(1)};
/** Crystals: which one, how far from its edge (µm). */
vec3 grains(vec2 p, float size, out vec2 id) {
  vec2 q = p / size, i = floor(q), f = fract(q); float a = 9.; vec2 best = vec2(0.), way = vec2(0.); 
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = g + hash2(i + g) * .86 + .07 - f; float d = dot(o, o); if (d < a) { a = d; best = i + g; way = o; } }
  float edge = 9.;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 g = vec2(x, y), c = i + g; if (c == best) continue; vec2 o = g + hash2(c) * .86 + .07 - f; edge = min(edge, dot(.5 * (way + o), normalize(o - way))); }
  id = best; return vec3(edge * size, way * size);
}
vec3 tint(float t) {
  // The colours polished copper takes when it is etched: straw, copper, rose, violet-brown.
  vec3 a = vec3(.93, .56, .25), b = vec3(.80, .31, .12), c = vec3(.90, .44, .30), d = vec3(.42, .15, .10), e = vec3(.98, .70, .42);
  t *= 5.; return t < 1. ? mix(a, b, t) : t < 2. ? mix(b, c, t - 1.) : t < 3. ? mix(c, d, t - 2.) : t < 4. ? mix(d, e, t - 3.) : mix(e, a, t - 4.);
}
vec3 metal(vec2 p, float px) {
  vec2 warp = p + 5. * (vec2(noise(p / 13.), noise(p / 13. + 31.)) - .5); vec2 id; vec3 g = grains(warp, 34., id); float k = hash(id), turn = hash(id + 7.3) * 6.283;
  // Straight bands inside a crystal are twins: the same crystal, mirrored.
  vec2 along = vec2(cos(turn), sin(turn)); float across = dot(p, along) / (4. + 9. * hash(id + 3.1)) + hash(id + 5.) * 7., band = floor(across), twin = step(.62, hash(id + 11.)) * step(.5, hash(vec2(band, k * 91.)));
  float t = fract(k + twin * .37), tilt = hash(id + 1.7) + twin * .4;
  vec3 c = tint(t); vec2 facet = vec2(cos(turn * 3. + twin * 2.), sin(turn * 3. + twin * 2.));
  float shine = pow(clamp(.5 + .5 * dot(facet, uLight), 0., 1.), 5.); c *= vec3(1., .82, .66) * (.24 + .92 * shine + .20 * tilt);
  float close = smoothstep(9., .9, px), fine = smoothstep(.8, .06, px);
  c *= 1. - .62 * close * smoothstep(.9 + px, .15, g.x); c += vec3(.5, .28, .14) * close * .22 * smoothstep(1.1, .3, abs(g.x - 1.5));
  float line = abs(fract(across) - .5); c *= 1. - .25 * close * twin * smoothstep(.06, .0, abs(line - .47));
  // Polishing scratches and etch pits, only seen from close up.
  c *= 1. - fine * .22 * (noise(vec2(p.x * .35 + p.y * .05, p.y * 5.)) - .4); vec2 pit = floor(p / 1.7); float s = hash(pit + 9.), rr = length(fract(p / 1.7) - .3 - .4 * hash2(pit)); c *= 1. - fine * .55 * step(.80, s) * smoothstep(.17, .05, rr);
  return mix(c, vec3(.60, .27, .13) * (.45 + .5 * uLight.y), smoothstep(4., 30., px) * .55);
}
void main() {
  vec2 p = uCentre + vAt * uHalf; float px = uHalf.y * 2. / uPixels.y; vec3 c;
  // The bench below.
  float far = noise(p / 900.) * .6 + noise(p / 260.) * .25; c = vec3(.012, .016, .024) * (1. + far) + vec3(.05, .032, .02) * exp(-dot(p - vec2(2600., 1500.), p - vec2(2600., 1500.)) / 9e6);
  c *= 1. - .8 * smoothstep(R * 1.55, R * .95, abs(p.y + 190.));
  float strip = -2350. + 26. * noise(vec2(p.y / 60., 2.)), y = p.y / R;
  if (abs(y) < 1.) {
    float nz = sqrt(1. - y * y); vec3 n = vec3(0., y, nz), l = normalize(vec3(uLight * .5, .75));
    float d = max(dot(n, l), 0.), h = pow(clamp(n.y * .62 + n.z * .78, 0., 1.), 40.), h2 = pow(clamp(-n.y * .8 + n.z * .6, 0., 1.), 24.);
    float draw = noise(vec2(p.x / 700., p.y / 5.)); c = vec3(.78, .32, .14) * (.05 + .38 * d * (.7 + .5 * draw)) + vec3(1., .62, .38) * h * .8 + vec3(.25, .32, .5) * h2 * .3;
    float flatEdge = FLAT + 3. * noise(vec2(p.x / 40., 4.));
    if (abs(p.y) < flatEdge) { c = metal(p, px); c = mix(c, vec3(1., .66, .4) * .9, .5 * smoothstep(px * 2. + 5., 0., flatEdge - p.y)); }
    // Electrons. A sprinkle of them everywhere, and one row dyed so it can be followed: all move as one.
    if (abs(p.y) < flatEdge) {
      vec2 e = vec2(p.x - uMove, p.y); float show = smoothstep(.55, .12, px);
      vec2 cell = floor(e / 3.2), o = fract(e / 3.2) - .25 - .5 * hash2(cell); float dot1 = smoothstep(.10 + px * .3, .06, length(o)) * step(.35, hash(cell + 2.)); c = mix(c, vec3(.05, .26, .98), dot1 * show * .80);
      float wide = max(.42, px * 1.7), row = abs(e.x + .35 * (noise(vec2(p.y * .9, 1.)) - .5) * smoothstep(1., .1, px)); float ink = smoothstep(wide + uBlur, wide * .45, row) * wide / (wide + uBlur * .6); 
      float clump = mix(1., .62 + .6 * noise(vec2(e.x * 5., p.y * 3.4)), smoothstep(.25, .04, px)); c = mix(c, vec3(.03, .20, .95) * clump, ink * .96); c += vec3(.02, .09, .30) * exp(-row / max(2.4, px * 3.)) * .5;
    }
  }
  if (p.x < strip) {
    // Blue plastic round the wire, where it has not been stripped.
    float Y = p.y / (R + 800.); if (abs(Y) < 1.) { float nz = sqrt(1. - Y * Y); float d = clamp(Y * .55 + nz * .7, 0., 1.); c = vec3(.012, .075, .20) * (.12 + 1.1 * d) + vec3(.5, .6, .8) * pow(clamp(Y * .62 + nz * .78, 0., 1.), 26.) * .22; c *= 1. - .5 * smoothstep(90., 0., strip - p.x) * step(abs(p.y), R * 1.02); }
  } else c *= 1. - .55 * smoothstep(260., 0., p.x - strip) * step(abs(p.y), R + 800.);
  // The hair.
  float mid = ${HAIR.toFixed(1)} + .30 * p.y + 34. * sin(p.y / 610.), slope = .30 + 34. / 610. * cos(p.y / 610.), s = (p.x - mid) / sqrt(1. + slope * slope);
  float shadow = (p.x - mid - 20.) / sqrt(1. + slope * slope); if (abs(p.y) < R * 1.0) c *= 1. - .72 * smoothstep(H + 26., H - 6., abs(shadow));
  if (abs(s) < H + px) {
    float x = clamp(s / H, -1., 1.), nz = sqrt(max(0., 1. - x * x)), t = (p.y + s * slope) * 1.05;
    // Scales like roof tiles, every edge ragged.
    float round1 = asin(x) * H, rag = 2.6 * noise(vec2(round1 / 7., floor(t / 7.) * 3.1)) + 1.6 * noise(vec2(round1 / 2.6, 9.)), tile = fract((t + rag) / 7.), lip = smoothstep(.0, .10, tile) * smoothstep(1., .93, tile);
    float detail = smoothstep(2.4, .4, px), lift = mix(1., .55 + .5 * lip + .16 * tile, detail);
    float d = clamp(x * uLight.x * .4 + nz * .8, 0., 1.), gloss = pow(clamp(x * .42 + nz * .9, 0., 1.), 34.), back = pow(1. - nz, 3.);
    vec3 hair = vec3(.052, .024, .013) * (.25 + 1.4 * d) * lift + vec3(.55, .42, .34) * gloss * .42 * mix(1., .4 + lip, detail) * (.75 + .5 * noise(vec2(t / 3., round1 / 14.))) + vec3(.42, .17, .07) * back * .42;
    c = mix(c, hair, smoothstep(H + px * .6, H - px * .6, abs(s)));
  }
  // Round window: the lamp at the other end of the wire.
  vec2 at = gl_FragCoord.xy; float rim = length(at - uLens.xy);
  if (uInset > .001) {
    if (rim < uLens.z + 1.) { vec2 q = (at - uLens.xy) / uLens.z, g = uCrop.xy + q * uCrop.z, uv = (g - uRect.xz) / (uRect.yw - uRect.xz); vec3 v = bright(texture2D(uDesk, uv).rgb) * .55 + bright(texture2D(uLamp, uv).rgb) * uGlow + vec3(1., .5, .17) * uGlow * .10 * exp(-dot(q, q) * 3.); c = mix(c, v, uInset * smoothstep(uLens.z + .7, uLens.z - .7, rim)); }
    c = mix(c, vec3(.9, .55, .28), uInset * .8 * smoothstep(1.6 * uDpr, .4 * uDpr, abs(rim - uLens.z - .6 * uDpr))); c *= 1. - uInset * .5 * smoothstep(16. * uDpr, 0., rim - uLens.z) * step(uLens.z + 1.6 * uDpr, rim);
  }
  gl_FragColor = vec4(finish(c * 1.05, gl_FragCoord.xy), 1.);
}`

export type WireNow = { /** Watts that the hand is worth right now. */ watts: number; held: boolean; pushed: boolean; hair: readonly [number, number]; row: readonly [number, number]; lens: readonly [number, number, number]; moved: number }

export class Wire implements Place {
  readonly now: WireNow = { watts: 0, held: false, pushed: false, hair: [0, 0], row: [0, 0], lens: [0, 0, 0], moved: 0 }
  readonly camera = new T.Camera(); flow: Flow = 'kettle'; zoom = 0
  private shown = -1; private time = 0; private move = 0; private hand = 0; private last = 0; private speed = 0; private perPixel = 1; private look = new T.Vector2(); private light = new T.Vector2(.3, .6); private glow = 0; private scene = new T.Scene()
  private desk: T.Texture; private lamp: T.Texture
  private material = new T.ShaderMaterial({ vertexShader: SCREEN, fragmentShader: paint, depthTest: false, depthWrite: false, toneMapped: false, uniforms: {
    uCentre: { value: new T.Vector2() }, uHalf: { value: new T.Vector2() }, uLight: { value: this.light }, uMove: { value: 0 }, uDpr: { value: 1 }, uGlow: { value: 0 }, uInset: { value: 1 }, uBlur: { value: 0 }, uLens: { value: new T.Vector3() },
    uCrop: { value: new T.Vector4(facts.lamps[0][0], facts.lamps[0][1] - 0.7, 4.3, 0) }, uRect: { value: new T.Vector4() }, uPixels: { value: new T.Vector2() }, uDesk: { value: null as T.Texture | null }, uLamp: { value: null as T.Texture | null },
  } })
  constructor(tall: boolean) {
    const frame = tall ? 'tall' : 'wide'; this.desk = picture(`/assets/power-grid/v1/desk-${frame}.webp`); this.lamp = picture(`/assets/power-grid/v1/desk-${frame}-a.webp`); const u = this.material.uniforms
    u.uDesk.value = this.desk; u.uLamp.value = this.lamp; u.uRect.value.set(...facts[frame]); this.scene.add(screen(this.material))
  }
  ready() { return true }
  dispose() { this.desk.dispose(); this.lamp.dispose(); this.material.dispose() }
  point(x: number, y: number) { this.look.set(x, y) }
  choose(flow: Flow) { this.flow = flow; this.time = 0; this.move = 0; this.hand = 0; this.now.pushed = false }
  private grip = 0
  grab(x: number) { this.now.held = this.now.pushed = true; this.grip = this.hand - x * this.perPixel; this.last = this.hand }
  drag(x: number) { if (this.now.held) this.hand = this.grip + x * this.perPixel }
  release() { this.now.held = false }
  frame(gl: T.WebGLRenderer, size: Size, dt: number) {
    const u = this.material.uniforms, now = this.now; this.time += dt
    if (this.shown < 0) this.shown = this.zoom
    this.shown += (this.zoom - this.shown) * (1 - Math.exp(-4.5 * dt)); const high = fieldAt(this.shown), wide = high * size.width / size.height; this.perPixel = high / size.height
    const amps = currentOf(WATTS[this.flow]), rated = drift(amps, HOUSE.wire); let speed = 0
    if (now.held || Math.abs(this.speed) > 1e-9) {
      // Metres a second the finger really moves the electrons, at this magnification.
      if (dt > 0) { const v = (this.hand - this.last) * 1e-6 / dt; this.speed += (v - this.speed) * (1 - Math.exp(-dt / 0.06)); this.last = this.hand }
      if (!now.held && Math.abs(this.speed) < rated * 0.01) this.speed = 0
      speed = Math.abs(this.speed)
    }
    if (now.held) this.move = this.hand
    else if (this.flow === 'walk') { this.move += rated * 1e6 * dt; this.hand = this.move; speed = rated }
    else if (now.pushed && this.speed !== 0) this.move = this.hand
    else { const angle = this.time * TAU * MAINS_HZ / SLOWED; this.move = shake(amps) * 1e6 / 2 * Math.sin(angle); this.hand = this.last = this.move; speed = rated }
    now.watts = wattsAt(speed, WATTS[this.flow]); now.moved = this.move
    this.glow += (Math.min(1.35, now.watts / WATTS[this.flow]) - this.glow) * (1 - Math.exp(-dt / 0.07))
    // The row walks out of the picture and comes back in on the other side.
    const span = wide * 1.2, wrap = this.flow === 'walk' && !now.held ? T.MathUtils.euclideanModulo(this.move + span * 0.5, span) - span * 0.5 : this.move
    this.light.x += (0.3 + this.look.x * 0.8 - this.light.x) * (1 - Math.exp(-3 * dt)); this.light.y += (0.6 + this.look.y * 0.35 - this.light.y) * (1 - Math.exp(-3 * dt))
    const aside = size.tall ? 0 : size.height <= 510 ? 0.36 : 0.26, up = size.tall ? 0.12 : 0, cx = -aside * wide / 2, cy = up * high / 2
    u.uCentre.value.set(cx, cy); u.uHalf.value.set(wide / 2, high / 2); u.uPixels.value.set(size.width * size.dpr, size.height * size.dpr); u.uDpr.value = size.dpr; u.uMove.value = wrap; u.uGlow.value = this.glow
    const r = size.tall ? Math.min(size.width * 0.155, 66) : Math.min(size.height * 0.125, 118), lx = size.width - r - (size.tall ? 22 : Math.max(30, size.width * 0.05)), ly = size.tall ? size.height * 0.47 : size.height <= 510 ? size.height * 0.4 : size.height * 0.27
    now.lens = [lx, ly, r]; u.uLens.value.set(lx * size.dpr, (size.height - ly) * size.dpr, r * size.dpr)
    const place = (x: number, y: number) => [((x - cx) / wide + 0.5) * size.width, (0.5 - (y - cy) / high) * size.height] as const, hy = cy - high * (size.tall ? 0.16 : 0.25)
    now.hair = place(Math.max(HAIR + 0.3 * hy + 34 * Math.sin(hy / 610), cx - wide * 0.36), hy); now.row = place(wrap, cy + high * (size.tall ? -0.02 : 0.10))
    gl.render(this.scene, this.camera)
  }
}
