/** The clear body of the cell, the wall of its nucleus, and the small things floating around the spindle. */
import * as T from 'three'
import { lens, optics } from './glass'

const add = { transparent: true, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneFactor } as const
const over = { ...add, blendDst: T.OneMinusSrcAlphaFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor } as const

/** Two ends, `rows` rings between them. */
function hull(rows: number, round: number) { const at: number[] = [], index: number[] = []; for (let i = 0; i <= rows; i++) for (let j = 0; j <= round; j++) { at.push(i / rows, j / round, 0); if (i < rows && j < round) { const a = i * (round + 1) + j, b = a + round + 1; index.push(a, b, a + 1, a + 1, b, b + 1) } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setIndex(index); return g }

export class Flesh {
  readonly shell = new T.Group(); readonly light = new T.Group()
  readonly own = { uRough: { value: 0 }, uWall: { value: 1 }, uNew: { value: 0 }, uNest: { value: 7.5 }, uNestSize: { value: 3.4 }, uCrowd: { value: 1 }, uSpindle: { value: 1 }, uPole: { value: 6 } }
  private things: { dispose(): void }[] = []

  constructor(fine: boolean) {
    const skin = hull(fine ? 150 : 100, fine ? 96 : 64), outside = new T.ShaderMaterial({ glslVersion: T.GLSL3, side: T.DoubleSide, ...add, uniforms: { ...lens, ...this.own }, vertexShader: /* glsl */`${optics} uniform float uRough; out vec3 vN, vAt, vIn;
vec3 skin(vec2 q) { float a = q.x * 3.14159265, x = -cos(a) * uReach, r = radiusAt(x), f = q.y * 6.28318; vec3 p = vec3(x, cos(f) * r, sin(f) * r), d = normalize(p + vec3(0., .001, 0.)); p += d * ((noise(d * 2.3 + vec3(0., 0., uTime * .05)) - .5) * (.55 + uRough * 2.2) + (noise(p * .9 + vec3(uTime * .07)) - .5) * .32) * smoothstep(0., 2.5, r); return p * uFlat; }
void main() { vec2 q = position.xy; vec3 p = skin(q), a = skin(q + vec2(.006, 0.)) - skin(q - vec2(.006, 0.)), b = skin(q + vec2(0., .01)) - skin(q - vec2(0., .01)), n = cross(b, a); if (length(n) < 1e-7) n = vec3(sign(position.x - .5), 0., 0.); vec4 at = modelViewMatrix * vec4(p, 1.); vN = normalMatrix * normalize(n); vAt = at.xyz; vIn = p; gl_Position = projectionMatrix * at; }`, fragmentShader: /* glsl */`${optics} in vec3 vN, vAt, vIn; out vec4 oColour;
void main() {
  float z = -vAt.z, d = eye(texelFetch(uSolid, ivec2(gl_FragCoord.xy), 0).r), front = gl_FrontFacing ? 1. : 0., way = min(z, d) * (gl_FrontFacing ? -1. : 1.);
  vec3 n = normalize(vN); n *= sign(dot(n, -vAt)); vec3 fine = vec3(noise(vIn * 3.1), noise(vIn * 3.1 + 31.), noise(vIn * 3.1 + 57.)) - .5; vec3 m = normalize(n + fine * .22);
  float nv = clamp(dot(m, normalize(-vAt)), 0., 1.), seen = step(z, d + .05), rim = (pow(1. - nv, 3.6) * .46 + pow(1. - nv, 1.4) * .035) * smoothstep(.0, .16, abs(dot(n, normalize(-vAt)))); vec3 h = normalize(normalize(vec3(-.5, .8, .55)) + normalize(-vAt));
  float wet = pow(clamp(dot(m, h), 0., 1.), 70.) * .22 * front + pow(clamp(dot(m, h), 0., 1.), 9.) * .035 * front;
  oColour = vec4(way, rim * seen * mix(.45, 1., front) * (.35 + .65 * clamp(m.y * .6 + .5, 0., 1.)), wet * seen, 1.);
}` })
    const cell = new T.Mesh(skin, outside); cell.frustumCulled = false; this.shell.add(cell); this.things.push(skin, outside)

    // The wall of the nucleus, with its pores. It tears open, and two new ones close around the new sets.
    const ball = new T.SphereGeometry(1, fine ? 72 : 48, fine ? 48 : 32), wall = new T.InstancedBufferGeometry(); wall.setIndex(ball.index); wall.setAttribute('position', ball.getAttribute('position')); wall.instanceCount = 3; wall.setAttribute('aWhich', new T.InstancedBufferAttribute(new Float32Array([0, -1, 1]), 1))
    const film = new T.ShaderMaterial({ glslVersion: T.GLSL3, side: T.DoubleSide, ...over, uniforms: { ...lens, ...this.own }, vertexShader: /* glsl */`${optics} in float aWhich; uniform float uNest, uNestSize; out vec3 vN, vAt, vOn; out float vWhich;
void main() { vec3 q = position; float w = noise(q * 1.9 + aWhich * 9.) - .5; vec3 p = aWhich == 0. ? q * (6.15 + w * .5) * uFlat : vec3(aWhich * uNest, 0., 0.) + q * vec3(.88, 1.02, 1.02) * (uNestSize + .45 + w * .5); vec4 at = modelViewMatrix * vec4(p, 1.); vN = normalMatrix * q; vAt = at.xyz; vOn = q; vWhich = aWhich; gl_Position = projectionMatrix * at; }`, fragmentShader: /* glsl */`${optics} uniform float uWall, uNew; in vec3 vN, vAt, vOn; in float vWhich; out vec4 oColour;
void main() {
  float have = vWhich == 0. ? uWall : uNew; if (have <= 0.) discard; float z = -vAt.z, d = eye(texelFetch(uSolid, ivec2(gl_FragCoord.xy), 0).r); if (z > d) discard;
  float torn = noise(vOn * 4.) * .65 + noise(vOn * 11.) * .35, keep = smoothstep(have * 1.25 - .02, have * 1.25 - .14, torn), edge = keep * smoothstep(have * 1.25 - .22, have * 1.25 - .06, torn) * step(have, .97); if (keep <= 0.) discard;
  float nv = min(1., abs(dot(normalize(vN), normalize(-vAt)))), rim = pow(1. - nv, 2.2), dots = smoothstep(.62, .8, noise(vOn * 34.)); float a = (.07 + rim * .5 + dots * .13 * (.4 + nv)) * keep * (gl_FrontFacing ? 1. : .5);
  vec3 c = mix(vec3(.24, .34, .78), vec3(.62, .78, 1.1), rim) + dots * vec3(.25, .22, .1) + edge * vec3(1.2, .6, .4); oColour = vec4(c * (a + edge * .25), a * .8);
}` })
    const walls = new T.Mesh(wall, film); walls.frustumCulled = false; walls.renderOrder = 1; this.light.add(walls); this.things.push(ball, wall, film)

    // Bags and power plants of the cell. They are kept out of the spindle, which is why it looks clear in a real microscope.
    const many = fine ? 1300 : 560, quad = new T.InstancedBufferGeometry(); quad.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]); quad.instanceCount = many
    const seed = new Float32Array(many * 4), more = new Float32Array(many * 4); for (let i = 0; i < many * 4; i++) { seed[i] = Math.random(); more[i] = Math.random() } quad.setAttribute('aSeed', new T.InstancedBufferAttribute(seed, 4)); quad.setAttribute('aMore', new T.InstancedBufferAttribute(more, 4))
    const drift = new T.ShaderMaterial({ glslVersion: T.GLSL3, ...over, uniforms: { ...lens, ...this.own }, vertexShader: /* glsl */`${optics} in vec4 aSeed, aMore; uniform float uCrowd, uSpindle, uPole, uWall, uNew, uNest, uNestSize; out vec2 vOn; out vec4 vColour; out float vDepth, vRound, vSoft; out vec2 vBend;
void main() {
  float x = placeAt(clamp(aSeed.x + (noise(vec3(uTime * .06, aMore.y * 60., 1.)) - .5) * .03, .025, .975)), most = max(radiusAt(x) - mix(.7, 1.25, step(.55, aMore.w)), .1), a = aSeed.z * 6.28318 + (noise(vec3(uTime * .05, aMore.x * 60., 2.)) - .5) * .5, share = sqrt(aSeed.y);
  // The room that the spindle, or a nucleus, takes up.
  float u = x / (uPole + .6), clear = uSpindle * 5.7 * pow(max(0., 1. - u * u), .55); clear = max(clear, uWall * sqrt(max(0., 6.7 * 6.7 - x * x))); float n = abs(x) - uNest, size = uNestSize + .7; clear = max(clear, uNew * sqrt(max(0., size * size - n * n)));
  float r = mix(min(clear, most * .97), most, share), rod = step(.55, aMore.w); vec3 p = vec3(x, cos(a) * r, sin(a) * r) * uFlat, way = normalize(vec3(aMore.xyz - .5)); vec4 at = modelViewMatrix * vec4(p, 1.); float z = -at.z, soft = spread(z);
  float size0 = mix(.08 + .20 * aSeed.w * aSeed.w * aSeed.w, .125, rod), drawn = mix(1., 3.5 + aSeed.w * 6., rod), px = uScale * size0 / z, wide = px + soft * .9; vec2 dir = normalize((modelViewMatrix * vec4(way, 0.)).xy + .001); float reach = wide + px * (drawn - 1.);
  vOn = position.xy * vec2(reach / wide, 1.) * 1.3; vRound = (reach / wide - 1.) ; vec2 off = (dir * position.x * reach + vec2(-dir.y, dir.x) * position.y * (wide + (reach - wide) * .35)) * 1.3; vBend = vec2((aMore.x - .5) * 1.1, (wide + (reach - wide) * .35) / wide); vec4 clip = projectionMatrix * at; clip.xy += off / uPixels * 2. * clip.w; gl_Position = clip; vDepth = z; vSoft = clamp(soft / max(px, 1.), 0., 1.);
  float lit = clamp(.62 + p.y * .05 + (uFocus - z) * .02, .15, 1.2); vec3 c = mix(mix(vec3(.10, .30, .56), vec3(.30, .55, .80), aMore.z), mix(vec3(.10, .40, .50), vec3(.30, .25, .62), step(.72, aMore.z)), rod); float front = smoothstep(1., 6., uFocus - z) * smoothstep(9.5, 4., length((modelViewMatrix * vec4(0., 0., 0., 1.)).xy - at.xy));
  vColour = vec4(c * lit, .62 * uCrowd * (px * px) / (wide * wide) * mix(1., 1.35, rod) * (1. - .86 * front * uSpindle));
}`, fragmentShader: /* glsl */`${optics} in vec2 vOn; in vec4 vColour; in float vDepth, vRound, vSoft; in vec2 vBend; out vec4 oColour;
void main() { vec2 p = vOn; float t = vRound > .01 ? p.x / (vRound + 1.) : 0.; p.y = p.y * vBend.y - (t * t - .4) * vBend.x * vRound - .25 * sin(t * 5. + vBend.x * 9.) * min(vRound, 1.); p.x = max(abs(p.x) - vRound, 0.); float r = length(p); if (r > 1.3) discard; float d = eye(texelFetch(uSolid, ivec2(gl_FragCoord.xy), 0).r); float a = vColour.a * mix(smoothstep(1.05, .75, r), exp(-r * r * 2.), vSoft) * smoothstep(-.2, .2, d - vDepth); float lit = 1. + .8 * clamp(1. - length(p - vec2(-.25, .4)), 0., 1.) * (1. - vSoft) - .35 * smoothstep(.3, 1., r); oColour = vec4(vColour.rgb * lit * a, a * .8); }` })
    const crowd = new T.Mesh(quad, drift); crowd.frustumCulled = false; crowd.renderOrder = 2; this.light.add(crowd); this.things.push(quad, drift)
  }
  dispose() { this.things.forEach(t => t.dispose()) }
}

/** The neighbours: cells that are not dividing just now, out of focus all around. */
export class Tissue {
  readonly mesh: T.Mesh; private geometry = new T.InstancedBufferGeometry(); private look: T.ShaderMaterial
  constructor(many = 64) {
    const g = this.geometry; g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = many
    let s = 77; const rand = () => (s = (s * 16807) % 2147483647) / 2147483647, place = new Float32Array(many * 4), seed = new Float32Array(many * 4), list: { d: number; p: number[] }[] = []
    for (let i = 0; i < many; i++) { const y = 1 - (i + 0.5) / many * 2, a = i * 2.39996 + rand() * 0.4, r = Math.sqrt(1 - y * y), d = 27 + 40 * rand() ** 1.4; list.push({ d, p: [Math.cos(a) * r * d, y * d * 0.95, Math.sin(a) * r * d, 10 + rand() * 5 + d * 0.05] }) }
    list.sort((a, b) => b.d - a.d).forEach(({ p }, i) => { place.set(p, i * 4); seed.set([rand(), rand(), rand(), rand()], i * 4) }); g.setAttribute('aPlace', new T.InstancedBufferAttribute(place, 4)); g.setAttribute('aSeed', new T.InstancedBufferAttribute(seed, 4))
    this.look = new T.ShaderMaterial({ glslVersion: T.GLSL3, ...over, uniforms: { ...lens }, vertexShader: /* glsl */`in vec4 aPlace, aSeed; uniform float uFocus; out vec2 vOn; out vec4 vSeed; out float vSeen, vFar, vUp;
void main() { vec4 at = modelViewMatrix * vec4(aPlace.xyz, 1.); float z = -at.z; at.xy += position.xy * aPlace.w * 1.25; vOn = position.xy * 1.25; vSeed = aSeed; vSeen = smoothstep(uFocus + 6., uFocus + 20., z); vFar = clamp((z - uFocus) / 70., 0., 1.); gl_Position = projectionMatrix * at; vUp = gl_Position.y / gl_Position.w; }`, fragmentShader: /* glsl */`${optics} in vec2 vOn; in vec4 vSeed; in float vSeen, vFar, vUp; out vec4 oColour;
void main() {
  if (vSeen <= 0.) discard; vec2 p = vOn; float a = atan(p.y, p.x), r = length(p), off = vSeed.x * 40., edge = .74 + .34 * (noise(vec3(cos(a) * 1.5 + off, sin(a) * 1.5, vSeed.y * 9.)) - .35), soft = .10 + vFar * .22;
  float inside = smoothstep(edge + soft, edge - soft, r); if (inside <= .002) discard;
  vec2 c = (vSeed.zw - .5) * .4; vec2 q = p - c; float turn = vSeed.y * 6.28; q = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * q; float core = smoothstep(.36 + soft * .8, .30 - soft * .8, length(q * vec2(1., 1.35))), way = atan(q.y, q.x), far = length(q);
  // Outside of a division the ropes run from the nucleus out to the edge.
  float bend = noise(vec3(p * 1.7, off)) * 3.4 + noise(vec3(p * 4.1, off + 5.)) * 1.2, lines = pow(noise(vec3(cos(way) * 9. + bend, sin(way) * 9. + bend, off + far * 2.2)), 2.6) * (1. - core) * inside * smoothstep(1.05, .3, far);
  float mottled = noise(vec3(q * 8., off)), light = .55 + .45 * vUp;
  vec3 body = mix(vec3(.018, .050, .125), vec3(.045, .050, .17), vSeed.w) * (.7 + light * .8); vec3 col = body + lines * vec3(.20, .105, .07) * (1.1 - vFar * .5) + core * mix(vec3(.055, .025, .10), vec3(.13, .045, .15), mottled) * (.8 + light * .5) + smoothstep(edge - .22, edge, r) * vec3(.03, .06, .11) * inside;
  float al = inside * .82 * vSeen; col = mix(col, vec3(.030, .032, .10) * (1. + light), vFar * .55); oColour = vec4(col * al, al);
}` })
    this.mesh = new T.Mesh(g, this.look); this.mesh.frustumCulled = false
  }
  dispose() { this.geometry.dispose(); this.look.dispose() }
}

/** The two little barrels in each pole, drawn one and a half times too large. */
export function barrels() {
  const group = new T.Group(), g = new T.CylinderGeometry(0.16, 0.16, 0.62, 18, 1), m = new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: 'out vec3 vN; out vec2 vOn; void main() { vN = normalMatrix * normal; vOn = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'in vec3 vN; in vec2 vOn; out vec4 oColour; void main() { float l = .45 + .7 * clamp(dot(normalize(vN), normalize(vec3(-.4, .8, .5))), 0., 1.), blade = .72 + .28 * step(.4, fract(vOn.x * 9.)); oColour = vec4(vec3(1.7, 1.15, .62) * l * blade, 1.); }' })
  for (const s of [0, 1]) { const pole = new T.Group(); for (const k of [0, 1]) { const b = new T.Mesh(g, m); b.position.set(k ? 0.3 : 0, k ? 0.12 : 0, k ? 0.1 : 0); if (k) b.rotation.z = Math.PI / 2 - 0.25; else b.rotation.x = 0.5; pole.add(b) } pole.rotation.set(s ? 0.6 : 0, s ? 2.6 : 0, 0.4); group.add(pole) }
  return { group, dispose() { g.dispose(); m.dispose() } }
}
