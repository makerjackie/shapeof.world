/** The gas of the star as a few hundred thousand specks, moved and drawn on the graphics card. */
import { bendGlsl, FAR } from './bend'
import { FULL, makeProgram, makeTexture, Target, useProgram, type Program, type Uniform } from './gl'
import { eyeGlsl, fireGlsl, noiseGlsl } from './looks'
import { outlineGlsl, tideGlsl } from './tide'

const MOVE = /* glsl */`
uniform sampler2D uPos, uVel, uHome; uniform vec3 uHoleV; uniform float uDt, uFeed, uReach, uSeed, uTime, uCalm, uBind, uAge; uniform vec4 uInlet; uniform vec3 uInletV;
${tideGlsl}${noiseGlsl}
in vec2 vUv; layout(location = 0) out vec4 oP; layout(location = 1) out vec4 oV;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); vec4 P = texelFetch(uPos, at, 0), V = texelFetch(uVel, at, 0), H = texelFetch(uHome, at, 0); vec3 p = P.xyz, v = V.xyz; float r0 = length(H.xyz), age = V.w;
  // P.w: below zero once it is gone. V.w: time since it left the star.
  if (P.w < 0.) { if (uFeed > 0. && hash(vec2(at) + uSeed) < uDt * uFeed) { vec3 k = vec3(hash(vec2(at.yx) + uSeed), hash(vec2(at) - uSeed), hash(vec2(at) * 1.7 + uSeed)) - .5; oP = uInlet.w > 0. ? vec4(uInlet.xyz + H.xyz * uInlet.w * (.35 + H.w) + uInletV * k.x * .16, 1.) : vec4(H.xyz, 1.); oV = uInlet.w > 0. ? vec4(uInletV * (1. + .02 * k.y), .9) : vec4(0.); } else { oP = P; oV = V; } return; }
  vec3 a = pullAt(p, v, r0); float r = length(p), within = smoothstep(1.32, 1.08, r / max(uBody, .05)) * step(.03, uMass);
  float quiet = 1. - within;
  // Gas is never quite even: a little stirring makes strands out of it.
  if (quiet > 0.) { vec3 k = p * 1.9 + vec3(0., 0., uTime * .23); vec3 stir = (vec3(noise(k), noise(k.yzx + 19.), noise(k.zxy + 41.)) - .5) * .8; k *= 3.1; stir += (vec3(noise(k), noise(k.yzx + 19.), noise(k.zxy + 41.)) - .5) * 1.3; a += stir * quiet * uCalm; }
  // Once nothing holds the star together, the heat inside it pushes it apart.
  if (uMass < .06 && age == 0.) { v += (H.xyz * .5 + (vec3(H.w, fract(H.w * 7.13), fract(H.w * 31.7)) - .5) * .7) * uCalm; age = 1e-3; }
  v += a * uDt; v *= mix(1., exp(-2.4 * uDt), within);
  // Close to the hole the gas rubs against itself, settles into a flat disc and slowly sinks.
  vec3 q = p - uHole; float s = max(length(q), 1e-3), near = smoothstep(uReach, uReach * .42, s) * smoothstep(2.3 * uRs, 3. * uRs, s), round_ = sqrt(uPull * s) / max(s - uRs, .4 * uRs), turn = round_ / s;
  if (near > 0.) { vec3 along = normalize(cross(uAxis, q) + 1e-5); vec3 want = along * round_ - q / s * round_ * .010 - uAxis * dot(q, uAxis) * turn * .7; want += (vec3(H.w, fract(H.w * 7.13), fract(H.w * 31.7)) - .5) * round_ * .075; v = mix(v, want, 1. - exp(-uDt * near * min(turn * uBind, 22.))); }
  // What breaks loose does not all go the same way.
  if (age == 0. && r > 1.12 * uBody) { vec3 k = vec3(fract(H.w * 17.3), fract(H.w * 7.13), fract(H.w * 31.7)) - .5; v += (H.xyz * .30 + k * (.45 + 1.6 * step(.93, fract(H.w * 41.9)))) * uCalm; }
  p += v * uDt + uHoleV * uDt * smoothstep(uReach * 1.15, uReach * .3, s);
  age = r > 1.12 * uBody || uMass < .03 ? age + uDt * uAge : 0.;
  float far = length(p); bool gone = s < 1.25 * uRs || far > 26. / max(1. - uFree, .01) || (uFeed > 0. && age > 9. + 5. * H.w && s > uReach);
  oP = vec4(p, gone ? -1. : 1.); oV = vec4(v, age);
}`

/**
 * Lets every speck fall freely round the hole for any length of time in one step: the exact Kepler way, found with
 * universal variables. uHole is where the hole was, uNext where it is after the step (the star stays at the origin);
 * uStarV and uNextV are the speeds of the star.
 */
const COAST = /* glsl */`
uniform sampler2D uPos, uVel; uniform vec3 uHole, uNext, uStarV, uNextV; uniform float uPull, uDt, uEat; layout(location = 0) out vec4 oP; layout(location = 1) out vec4 oV;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); vec4 P = texelFetch(uPos, at, 0), V = texelFetch(uVel, at, 0); if (P.w < 0.) { oP = P; oV = V; return; }
  vec3 p = P.xyz - uHole; float r0 = length(p), k = sqrt(uPull / (r0 * r0 * r0)), t = uDt * k; vec3 w = (V.xyz + uStarV) / (r0 * k); p /= r0;
  float a = 2. - dot(w, w), d = dot(p, w), s = t / (1. + .5 * t * abs(d)), c2 = .5, c3 = 1. / 6., r = 1.;
  for (int i = 0; i < 9; i++) {
    float z = a * s * s; if (z > .05) { float q = sqrt(z); c2 = (1. - cos(q)) / z; c3 = (q - sin(q)) / (q * z); } else if (z < -.05) { float q = min(sqrt(-z), 30.); c2 = (cosh(q) - 1.) / -z; c3 = (sinh(q) - q) / (q * -z); } else { c2 = .5 - z / 24. + z * z / 720.; c3 = 1. / 6. - z / 120. + z * z / 5040.; }
    r = max(1. - z * c2 + d * s * (1. - z * c3) + s * s * c2, 1e-4); s -= (s * (1. - z * c3) + d * s * s * c2 + s * s * s * c3 - t) / r;
  }
  float z = a * s * s, f = 1. - s * s * c2, g = t - s * s * s * c3; vec3 q = (f * p + g * w) * r0, v = ((s * (z * c3 - 1.)) / r * p + (1. - s * s * c2 / r) * w) * (r0 * k);
  // Back at the hole: from there on it feeds the disc.
  bool gone = d < 0. && (length(q) < uEat || dot(q, v) > 0.) || !(dot(q, q) < 1e14);
  oP = vec4(q + uNext, gone ? -1. : 1.); oV = vec4(v - uNextV, mix(V.w, .9, .02));
}`
/** At the end of the passage: each speck gets the energy its place in the star gives it when the tide wins (Rees 1988), and what is still inside the star is left to the star. */
const SPREAD = /* glsl */`
uniform sampler2D uPos, uVel; uniform vec3 uHole, uStarV, uNextV; uniform float uPull, uRs, uMost, uTypical, uKeep; layout(location = 0) out vec4 oP; layout(location = 1) out vec4 oV;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); vec4 P = texelFetch(uPos, at, 0), V = texelFetch(uVel, at, 0); vec3 q = P.xyz - uHole, v = V.xyz + uStarV; float r = length(q), E = .5 * dot(v, v) - uPull / (r - uRs), x = E / uTypical;
  E = uMost * x / pow(1. + pow(abs(x), 6.), 1. / 6.); v *= sqrt(max(2. * (E + uPull / r), 0.) / max(dot(v, v), 1e-9));
  oP = vec4(P.xyz, length(P.xyz) < uKeep ? -1. : P.w); oV = vec4(v - uNextV, V.w);
}`

const DRAW = /* glsl */`
uniform sampler2D uPos, uVel, uHome; uniform vec3 uHole, uAxis; uniform float uStrand, uThin, uScale, uDim, uRs, uPull, uShutter, uGain, uSide, uBody, uMass, uReach, uStar; uniform vec2 uSize; uniform ivec2 uGrid;
${eyeGlsl}${bendGlsl}${outlineGlsl}${noiseGlsl}${fireGlsl}
out vec3 vC; out vec2 vQ;
#ifdef GAS
out vec2 vFlow; out float vW;
#endif
/** Where a speck appears once its light has been bent. side 1: the light that comes straight; −1: what went round the other way. */
vec3 lensed(vec3 p, float side, out float b) {
  vec3 q = p - uHole, e = uEye - uHole; float d = length(e); e /= d; float r = length(q) / uRs, along = dot(q, e); vec3 w = q - e * along; float l = length(w); w = l > 1e-6 ? w / l : uU; float psi = acos(clamp(along / (r * uRs), -1., 1.)), straight = l / uRs, k = length(uEye - p) / d;
  if (side > 0.) { b = seen(r, psi); float bent = straight + (b - straight) * k * smoothstep(${FAR}., ${(FAR * 0.6).toFixed(1)}, r); return uHole + e * along + w * bent * uRs; }
  b = seen(r, 6.28318531 - psi); return uHole + e * along - w * b * k * uRs;
}
/** 0 behind or inside the star. p: where it is; look: where it appears. */
float shown(vec3 p, vec3 look) {
  if (uMass < .03) return 1.; float r = length(p); vec3 d = look - uEye; float t = length(d); d /= t; float n = clamp(-dot(uEye, d), 0., t);
  float solid = smoothstep(0., .5, uStar), own = mix(1., smoothstep(1., 1.09, r / rim(p / max(r, 1e-4)).x), solid); if (n >= t - 1e-4) return own;
  float low = 9.; for (int i = -1; i < 2; i++) { vec3 q = uEye + d * min(n + float(i) * .42 * uBody, t); float l = length(q); low = min(low, l / rim(q / max(l, 1e-4)).x); } return min(own, mix(1., smoothstep(.985, 1.012, low), solid));
}
void main() {
  gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; vC = vec3(0.); vQ = vec2(0.);
#ifdef GAS
  vFlow = vec2(0.); vW = 0.; int id = gl_VertexID;
#else
  int id = gl_InstanceID;
#endif
  ivec2 at = ivec2(id % uGrid.x, id / uGrid.x); vec4 P = texelFetch(uPos, at, 0); if (P.w < 0.) return;
  vec3 p = P.xyz; vec3 q = p - uHole; float s = length(q) / uRs; if (uSide < 0. && s > 16.) return;
  vec4 V = texelFetch(uVel, at, 0), H = texelFetch(uHome, at, 0); vec3 v = V.xyz; float b, b2;
  // A star that flies past is drawn out along one line; its strands run that way.
  v = mix(v, uLean * dot(v, uLean), uStrand);
  // The hole hides what falls in: only light from in front of it crosses its shadow.
  vec3 now = lensed(p, uSide, b); float seen_ = shown(p, uSide > 0. ? now : p); if (seen_ <= 0.) return; float speed = length(v); vec3 back = v * min(uShutter * uScale, min(.16 * uScale, .32 * s * uRs) / max(speed, 1e-3)); vec3 before = lensed(p - back, uSide, b2);
  vec3 A = project(now), B = project(before); if (A.z < .05 || abs(A.x) > 1.2 || abs(A.y) > 1.2) return;
  // Colour: heated on the way in, cooling on the way out; brighter where it comes towards the eye.
  float c = sqrt(2. * uPull / uRs), close = smoothstep(uReach, uReach * .3, s * uRs), toward = dot(v, normalize(uEye - p)) / c * close, shift = clamp(1. / (1. - .9 * clamp(toward, -.9, .75)), .5, 2.4);
  float hot = mix(.54 - .20 * smoothstep(.1, 4., V.w), .46 + .42 * pow(3. / max(s, 3.), .8), close) + (H.w - .5) * .16 + (shift - 1.) * .14 + .16 * smoothstep(.6, .1, length(H.xyz)) * smoothstep(3., .3, V.w) * (1. - close);
  float strand = noise(H.xyz * 7.) * .7 + noise(H.xyz * 23.) * .6; strand = .25 + 1.5 * strand * strand;
  vec3 light = fire(clamp(hot, .05, 1.)) * strand * shift * shift * seen_;
  // Stray gas in front of the shadow would only grey it; the disc itself may cross.
  if (b < EDGE && uSide > 0.) { float lift = dot(q, uAxis) / max(length(q), 1e-4); seen_ *= mix(1., exp(-lift * lift * 260.), smoothstep(EDGE, EDGE * .86, b) * smoothstep(45., 30., s)); light *= seen_; }
  if (uSide < 0.) light *= .16 * smoothstep(16., 11., s);
  vec2 px = (A.xy - B.xy) * uSize * .5; float L = length(px);
  // A speck whose picture is torn in two by the bending is not drawn as one stroke.
  float plain = length((project(p).xy - project(p - back).xy) * uSize * .5); if (L > 5. * plain + 3. * uSize.y / 900.) return;
#ifdef GAS
  // Thin gas spreads: fewer, wider, fainter spots, so that they always run together.
  float room = max(max(abs(b - EDGE) * .5, .10) * uRs, .004 * uScale), grown = 1. + 1.1 * min(V.w, 3.) * (1. - close), keep = 1. / (grown * grown); if (fract(H.w * 97.31) > keep) return;
  float wide = min(uGain * uScale * grown, room) * uSize.y / (uTan.y * A.z); gl_PointSize = clamp(wide, 1., 48.); float w = strand * seen_ * mix(exp(-V.w * .20), 1., close) * min(1., wide * wide) * uDim * pow(uScale * uSize.y / (uTan.y * A.z * 200.), 2.) / (gl_PointSize * gl_PointSize) / keep; if (uSide < 0.) w *= .2 * smoothstep(16., 11., s);
  vW = w * uThin * mix(1., .42, close); vC = fire(clamp(hot, .05, 1.)) * shift * shift * vW; vFlow = L > 1e-4 ? px / L : vec2(0.); gl_Position = vec4(A.xy, 0., 1.);
#else
  // A few specks are lumps: thicker, brighter, seen as sparks.
  float lump = step(.94, fract(H.w * 53.7)) * (1. - close) * smoothstep(.0, .35, V.w) * exp(-V.w * .35), w = (.62 + 2.6 * lump * pow(fract(H.w * 11.3), 2.5) * 5. * uScale / A.z) * uSize.y / 900.; w = max(w, .62); vec2 dir = L > 1e-3 ? px / L : vec2(1., 0.), side = vec2(-dir.y, dir.x), corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  float reach = L * .5 + w * 1.6; vec2 mid = (A.xy + B.xy) * .5, off = dir * corner.x * reach + side * corner.y * w * 1.9; vQ = corner; vC = light * uGain * uDim * (1. + 13. * lump) * (3. / (reach * 2.) + .035) * .5; gl_Position = vec4(mid + off * 2. / uSize, 0., 1.);
#endif
}`
const STREAK_LIGHT = /* glsl */`in vec3 vC; in vec2 vQ; out vec4 o; void main() { float d = exp(-vQ.y * vQ.y * 3.4) * smoothstep(1., .35, abs(vQ.x)); o = vec4(vC * d, 0.); }`
const GAS_LIGHT = /* glsl */`in vec3 vC; in vec2 vQ, vFlow; in float vW; layout(location = 0) out vec4 oC; layout(location = 1) out vec4 oF; void main() { vec2 q = gl_PointCoord * 2. - 1.; float d = dot(q, q); if (d > 1.) discard; d = (1. - d) * (1. - d); oC = vec4(vC, vW) * d; oF = vec4(vFlow, 1., 0.) * d * vW; }`

export type Values = Record<string, Uniform>
export class Swarm {
  readonly across: number
  readonly down: number
  private now: Target
  private next: Target
  private home: WebGLTexture
  private move: Program
  private streaks: Program
  private gas: Program
  /** Rows in use: fewer on a machine that cannot keep up. */
  rows: number
  constructor(private gl: WebGL2RenderingContext, across: number, down: number) {
    this.across = across; this.rows = this.down = down; const n = across * down, home = new Float32Array(n * 4); let s = 7
    const next = () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return (s >>> 0) / 4294967296 }
    // More specks near the surface, which is what a passing hole takes first.
    for (let i = 0; i < n; i++) { const r = next() ** (1 / 3.7) * 0.995, z = next() * 2 - 1, a = next() * 2 * Math.PI, w = Math.sqrt(1 - z * z); home.set([r * w * Math.cos(a), r * w * Math.sin(a), r * z, next()], i * 4) }
    this.home = makeTexture(gl, across, down, gl.RGBA32F, gl.NEAREST, home); this.now = new Target(gl, [gl.RGBA32F, gl.RGBA32F], gl.NEAREST); this.next = new Target(gl, [gl.RGBA32F, gl.RGBA32F], gl.NEAREST); this.now.size(across, down); this.next.size(across, down)
    this.move = makeProgram(gl, 'move', FULL, MOVE); this.streaks = makeProgram(gl, 'streaks', DRAW, STREAK_LIGHT); this.gas = makeProgram(gl, 'gas', '#define GAS\n' + DRAW, GAS_LIGHT); this.fresh = makeProgram(gl, 'fresh', FULL, 'uniform sampler2D uHome; uniform float uAlive; layout(location = 0) out vec4 oP; layout(location = 1) out vec4 oV; void main() { oP = vec4(texelFetch(uHome, ivec2(gl_FragCoord.xy), 0).xyz, uAlive); oV = vec4(0.); }'); this.coasting = makeProgram(gl, 'coast', FULL, COAST); this.spreading = makeProgram(gl, 'spread', FULL, SPREAD)
  }
  private fresh: Program
  private coasting: Program
  private spreading: Program
  get programs() { return [this.move, this.streaks, this.gas, this.fresh, this.coasting, this.spreading] }
  /** Puts every speck back into a whole star, or takes them all away. */
  reset(alive = true) { const gl = this.gl; gl.disable(gl.BLEND); this.now.bind(); useProgram(gl, this.fresh, { uHome: this.home, uAlive: alive ? 1 : -1 }); gl.drawArrays(gl.TRIANGLES, 0, 3) }
  step(values: Values, dt: number) { this.run(this.move, values, dt) }
  /** Free fall round the hole, however long. */
  coast(values: Values, dt: number) { this.run(this.coasting, values, dt) }
  spread(values: Values) { this.run(this.spreading, values, 0) }
  private run(program: Program, values: Values, dt: number) {
    const gl = this.gl; gl.disable(gl.BLEND); this.next.bind(); gl.viewport(0, 0, this.across, this.rows); useProgram(gl, program, { ...values, uPos: this.now.textures[0], uVel: this.now.textures[1], uHome: this.home, uDt: dt, uSeed: Math.random() * 1000 }); gl.drawArrays(gl.TRIANGLES, 0, 3); [this.now, this.next] = [this.next, this.now]
  }
  private get all() { return { uPos: this.now.textures[0], uVel: this.now.textures[1], uHome: this.home, uGrid: [this.across, this.down] } }
  /** Fine bright strokes along the way each speck moves, added to the bound target. */
  drawStreaks(values: Values, side: number, share = 1) { const gl = this.gl; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); useProgram(gl, this.streaks, { ...values, ...this.all, uSide: side }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.floor(this.across * this.rows * share)); gl.disable(gl.BLEND) }
  /** Soft wide spots that run together into gas, with the way it flows. */
  drawGas(values: Values, side: number, share = 1) { const gl = this.gl; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); useProgram(gl, this.gas, { ...values, ...this.all, uSide: side }); gl.drawArrays(gl.POINTS, 0, Math.floor(this.across * this.rows * share)); gl.disable(gl.BLEND) }
  dispose() { this.now.dispose(); this.next.dispose(); this.gl.deleteTexture(this.home); for (const p of this.programs) this.gl.deleteProgram(p.program) }
}
