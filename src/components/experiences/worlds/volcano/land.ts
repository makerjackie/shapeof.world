/**
 * The mountain and the country round it, with a slice taken out that always faces the visitor.
 * Heights come from land.bin on a polar grid (tools/land.mjs). Kilometres; the vent stands at x = z = 0, y is up.
 */
import * as T from 'three'
import { rockGlsl } from './rock'
import { adding, over } from './stage'
import { skyGlsl } from './dusk'

export const LAND = { wide: 1024, long: 512, radius: 13.2, power: 1.5 } as const
/** Height of the crater floor, and of the rim around it. */
export const VENT = 2.36, RIM = { r: 0.34, y: 2.64 } as const
export const CITY = { x: 6.5, z: 1.55, a: 1.75, b: 1.05 } as const
/** The melt below, drawn far shallower than in life. */
export const STORE = { y: -2.45, wide: 2.35, high: 0.62 } as const

export type LandData = { heights: Float32Array; slopes: Uint8Array; a: HTMLImageElement | ImageBitmap; b: HTMLImageElement | ImageBitmap }
const picture = async (url: string) => createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
export async function loadLand(urls: { land: string; a: string; b: string }): Promise<LandData> {
  const [raw, a, b] = await Promise.all([fetch(urls.land).then(async r => { if (!r.ok || !r.body) throw new Error('land'); const buffer = await r.arrayBuffer(), head = new Uint8Array(buffer, 0, 2); return head[0] === 0x1f && head[1] === 0x8b ? new Uint8Array(await new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) : new Uint8Array(buffer) }), picture(urls.a), picture(urls.b)])
  const { wide: W, long: H, radius, power } = LAND, ints = new Int32Array(W * H), heights = new Float32Array(W * H); let at = 0
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const q = j * W + i, l = i ? ints[q - 1] : j ? ints[q - W] : 0, u = j ? ints[q - W] : l, c = i && j ? ints[q - W - 1] : u; let z = raw[at++]; if (z === 255) { z = raw[at] | (raw[at + 1] << 8); at += 2 } ints[q] = l + u - c + (z & 1 ? -(z + 1) / 2 : z / 2); heights[q] = ints[q] / 1000 }
  // Slopes towards +x and +z, for the light.
  const slopes = new Uint8Array(W * H * 4), R = (j: number) => radius * ((j + 0.5) / H) ** power
  for (let j = 0; j < H; j++) { const up = Math.min(H - 1, j + 1), down = Math.max(0, j - 1), r = R(j), dr = R(up) - R(down), da = (Math.PI * 4) / W; for (let i = 0; i < W; i++) { const q = j * W + i, wide = r < 0.35 ? 6 : r < 1 ? 3 : 1, gr = (heights[up * W + i] - heights[down * W + i]) / dr, ga = (heights[j * W + ((i + wide) % W)] - heights[j * W + ((i - wide + W) % W)]) / (da * wide * r), a = ((i + 0.5) / W) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); slopes[q * 4] = Math.max(0, Math.min(255, 127.5 + (gr * s + ga * c) * 80)); slopes[q * 4 + 1] = Math.max(0, Math.min(255, 127.5 + (gr * c - ga * s) * 80)); slopes[q * 4 + 3] = 255 } }
  return { heights, slopes, a, b }
}

const polar = /* glsl */`
uniform sampler2D uHeights, uSlopes, uMapA, uMapB; uniform vec2 uCut;
vec2 spot(float az, float r) { return vec2(az / 6.2831853, pow(clamp(r / ${LAND.radius.toFixed(1)}, 0., 1.), ${(1 / LAND.power).toFixed(5)})); }
float landHeight(float az, float r) {
  vec2 t = spot(az, r) * vec2(${LAND.wide}., ${LAND.long}.) - .5, i = floor(t), f = t - i; ivec2 a = ivec2(i); ivec2 m = ivec2(${LAND.wide}, ${LAND.long});
  #define AT(I, J) texelFetch(uHeights, ivec2(((a.x + I) % m.x + m.x) % m.x, clamp(a.y + J, 0, m.y - 1)), 0).r
  float h = mix(mix(AT(0, 0), AT(1, 0), f.x), mix(AT(0, 1), AT(1, 1), f.x), f.y); return mix(h, .03, smoothstep(${LAND.radius.toFixed(1)} * .93, ${LAND.radius.toFixed(1)} * 1.2, r));
}
/** Rows close together in the middle, then out to the horizon. */
float rowRadius(float v) { return v < .9 ? ${LAND.radius.toFixed(1)} * pow(v / .9, ${LAND.power.toFixed(1)}) : ${LAND.radius.toFixed(1)} * exp((v - .9) * 28.); }`
/** Light on anything out in the open. */
const daylight = /* glsl */`
uniform vec3 uFire; uniform vec4 uFlash[2]; uniform vec3 uEye;
vec3 lightOn(vec3 p, vec3 n, float open) {
  vec3 c = vec3(.045, .070, .155) * (.55 + .45 * n.y) * open * 2.3; c += vec3(.105, .150, .290) * 1.25 * pow(max(dot(n, vec3(-.72, .42, .55)), 0.), 1.5) * open; vec3 west = normalize(vec3(SUN.x, .16, SUN.z)); c += vec3(.62, .235, .125) * max(dot(n, west), 0.) * open * open; c += vec3(.11, .085, .15) * max(dot(n, vec3(-west.x, .2, .6)), 0.) * open;
  vec3 v = vec3(0., ${(VENT + 0.62).toFixed(2)}, 0.) - p; float d2 = dot(v, v); c += uFire * max(dot(n, v) / sqrt(d2) * .75 + .25, 0.) / (d2 * 1.4 + .22) * (.35 + .65 * open);
  for (int k = 0; k < 2; k++) { vec3 f = uFlash[k].xyz - p; float g = dot(f, f); c += vec3(.62, .64, 1.) * uFlash[k].w * max(dot(n, f) / sqrt(g) * .8 + .2, 0.) / (g * .12 + 1.) * .30; }
  return c;
}
uniform float uAir;
vec3 hazy(vec3 c, vec3 p) { vec3 d = p - uEye; float far = length(d) / uAir; return mix(c, skyClear(normalize(vec3(d.x, max(d.y, 0.) + .03 * far, d.z))) * .92, 1. - exp(-pow(max(far - 9., 0.) / 34., 1.4))); }`

export class Land {
  readonly group = new T.Group()
  readonly uniforms: Record<string, T.IUniform>
  private free: { dispose(): void }[] = []
  constructor(readonly data: LandData, noise: T.Texture, cells: T.Texture, fine: number) {
    const keep = <X extends { dispose(): void }>(x: X) => { this.free.push(x); return x }
    const heights = keep(new T.DataTexture(data.heights, LAND.wide, LAND.long, T.RedFormat, T.FloatType)); heights.needsUpdate = true
    const slopes = keep(new T.DataTexture(data.slopes, LAND.wide, LAND.long, T.RGBAFormat, T.UnsignedByteType)), maps = [data.a, data.b].map(p => keep(new T.Texture(p as HTMLImageElement)))
    for (const t of [slopes, ...maps]) { t.wrapS = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.flipY = false; t.needsUpdate = true }
    const u = this.uniforms = { uHeights: { value: heights }, uSlopes: { value: slopes }, uMapA: { value: maps[0] }, uMapB: { value: maps[1] }, uNoise: { value: noise }, uCells: { value: cells }, uCut: { value: new T.Vector2(0, 0.7) }, uTime: { value: 0 }, uHot: { value: 1 }, uEye: { value: new T.Vector3() }, uFire: { value: new T.Color(0, 0, 0) }, uFlash: { value: [new T.Vector4(0, 5, 0, 0), new T.Vector4(0, 5, 0, 0)] }, uLava: { value: 0 }, uAsh: { value: 0 }, uFoam: { value: 0.6 }, uPixel: { value: 1 }, /** How clear the air is: larger is clearer. */ uAir: { value: 1 } }
    const material = (vertexShader: string, fragmentShader: string, extra: Partial<T.ShaderMaterialParameters> = {}) => keep(new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: `precision highp float; precision highp sampler2D; precision highp sampler3D; uniform mat4 projectionMatrix, viewMatrix; ${vertexShader}`, fragmentShader: `precision highp float; precision highp sampler2D; precision highp sampler3D; out vec4 o; ${fragmentShader}`, uniforms: u, ...extra }))
    const add = (mesh: T.Object3D) => { mesh.frustumCulled = false; this.group.add(mesh); return mesh }

    const sheet = (cols: number, rows: number) => { const g = keep(new T.PlaneGeometry(1, 1, cols, rows)); g.deleteAttribute('normal'); g.deleteAttribute('position'); g.setAttribute('position', new T.BufferAttribute(new Float32Array(g.attributes.uv.count * 3), 3)); return g }
    // The surface runs from one side of the slice round to the other, so that the cut edge is always clean.
    add(new T.Mesh(sheet(Math.round(640 * fine), Math.round(330 * fine)), material(/* glsl */`in vec2 uv; out vec3 p; out vec2 at; ${polar}
void main() { float az = mix(uCut.x + uCut.y, uCut.x - uCut.y + 6.2831853, uv.x), r = rowRadius(uv.y); p = vec3(sin(az) * r, landHeight(az, r), cos(az) * r); at = vec2(az, r); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`, /* glsl */`in vec3 p; in vec2 at; ${skyGlsl}${polar}${daylight}${rockGlsl}
uniform float uLava, uAsh;
void main() {
  vec2 uv = spot(at.x, at.y); vec4 s = textureGrad(uSlopes, uv, dFdx(vec2(at.x / 6.2831853, uv.y)), dFdy(vec2(at.x / 6.2831853, uv.y))), a = texture(uMapA, uv), b = texture(uMapB, uv); float inside = 1. - smoothstep(12.2, 13.2, at.y); vec2 g = (s.xy * 255. - 127.5) / 80. * inside; a = mix(vec4(.1, 0., 1., 1.), a, inside); b *= inside;
  float far = length(p - uEye), e = .004 + far * .0009; vec3 q = p * .9, k = p * 5.3; float n0 = rn(q), m0 = rn(k), near = smoothstep(16., 5., far);
  vec2 rough = vec2(rn(q + vec3(e * .9 * 3., 0., 0.)) - n0, rn(q + vec3(0., 0., e * .9 * 3.)) - n0) / (e * 3.) * .055 + vec2(rn(k + vec3(e * 5.3, 0., 0.)) - m0, rn(k + vec3(0., 0., e * 5.3)) - m0) / e * .010 * near;
  float y = p.y, wild = 1. - b.b; g = g * 1.15 + rough * wild * (1. + 1.6 * a.g); vec3 n = normalize(vec3(-g.x, 1., -g.y));
  float patchy = n0 - .5, small = m0 - .5, line = y + patchy * .75 + small * .3;
  vec3 dirt = mix(vec3(.17, .135, .12), vec3(.27, .20, .155), smoothstep(-.12, .15, patchy)), rock = mix(vec3(.125, .115, .125), vec3(.29, .17, .125), smoothstep(-.05, .12, small + patchy * .5)); vec3 c = mix(dirt, rock, smoothstep(.75, 1.5, line)); c = mix(c, vec3(.30, .115, .075), smoothstep(1.9, 2.5, y + small * .6) * .55);
  float wood = smoothstep(1.35, .85, line + a.g * 1.4) * smoothstep(-.17, -.02, patchy + .10 + a.r * .22) * wild; c = mix(c, vec3(.022, .046, .034) * (.75 + 1.6 * (small + .5)), wood * .92); float field = smoothstep(.22, .06, y) * (1. - wood) * wild; c = mix(c, mix(vec3(.10, .12, .055), vec3(.20, .165, .075), skyHash(floor((mat2(.94, .34, -.34, .94) * p.xz) * vec2(5.3, 8.7)))), field * .75);
  c = mix(c, vec3(.085, .078, .085) * (.8 + 1.2 * (small + .5) * .8), a.g * .8); c *= 1. - .45 * smoothstep(.42, .75, a.r) * (1. - field);
  // Snow lies high up, longest in the gullies and on the gentler ground; ash turns it grey near the top.
  float snow = smoothstep(1.62, 1.98, line * .82 + a.r * .55 - a.g * .5 + .16 - max(length(g) - .62, 0.) * .9) * wild; vec3 white = mix(vec3(.74, .80, .92), vec3(.36, .33, .34), clamp(uAsh * smoothstep(2.0, 2.62, y + patchy * 1.4) + uAsh * .35 * smoothstep(.0, .25, patchy), 0., 1.) * .9); c = mix(c, white, snow); rough *= 1. - snow * .6;
  float open = a.b * a.b * (.7 + .3 * smoothstep(-.3, .1, small)); vec3 lit = c * lightOn(p, n, open);
  // Water keeps still and gives back the sky.
  if (y < .0035 && at.y < 13.) { vec3 v = normalize(p - uEye); vec2 w = vec2(rn(vec3(p.xz * 3.1, uTime * .02)), rn(vec3(p.zx * 3.3, uTime * .02 + .5))) - .5; w += (vec2(rn(vec3(p.xz * 13., uTime * .05)), rn(vec3(p.zx * 13., uTime * .05 + .5))) - .5) * .5; vec3 m = reflect(v, normalize(vec3(w.x * .10, 1., w.y * .10))); m.y = abs(m.y); vec3 sky = skyClear(m); vec3 up = normalize(vec3(0., 3.1, 0.) - p); float lane = 1. - clamp(length(cross(normalize(vec3(m.x, 0., m.z)), normalize(vec3(up.x, 0., up.z)))) * 7., 0., 1.); sky += (uFire * .10 + vec3(.6, .6, 1.) * (uFlash[0].w + uFlash[1].w) * .06) * lane * smoothstep(.7, .1, m.y); vec3 town = vec3(${CITY.x.toFixed(1)}, .02, ${CITY.z.toFixed(2)}) - p; sky += vec3(1.2, .55, .2) * exp(-abs(length(town.xz) - .9) * 1.1) * .5 * (.6 + w.x * 3.); lit = mix(vec3(.01, .018, .04), sky, .28 + .72 * pow(clamp(1. - max(dot(-v, vec3(0., 1., 0.)), 0.), 0., 1.), 4.)); }
  // Fresh lava.
  if (uLava > .001) { float way = b.r * 8., front = uLava * 7.6, m = b.g * smoothstep(front, front - .5, way + small * .4), pulse = way * 5. - uTime * .42; float crust = texture(uCells, vec3(p.xz * 1.15, pulse * .06)).g, vein = texture(uNoise, vec3(p.xz * 6.5, pulse * .22)).r; float hot = smoothstep(.10, .62, m) * (1.12 - way * .075) * mix(1., .52, smoothstep(.1, .5, crust) * smoothstep(1., 3.5, way)) * (.62 + .76 * vein) * smoothstep(0., .4, front); lit = mix(lit, lit * .25, smoothstep(.04, .3, m)); lit += ember(min(hot, .95)) * 1.25; float spill = textureLod(uMapB, uv, 4.2).g * smoothstep(front + .4, front - .6, way < .01 ? at.y : way); lit += c * vec3(2.6, .62, .10) * spill * 1.1 * inside; }
  // Streets, seen from far away.
  if (b.b > .02) { vec2 t = mat2(.96, .28, -.28, .96) * p.xz * 4.4, f = abs(fract(t) - .5), z = floor(t); float road = smoothstep(.40, .5, max(f.x, f.y)); lit += vec3(1.25, .56, .19) * b.b * (road * .20 + .05) * (.4 + .9 * skyHash(z)) * smoothstep(.04, .5, b.b + patchy * .7); }
  o = vec4(hazy(lit, p), 1.);
}`, { side: T.DoubleSide })))

    // The two walls of the slice, each from the middle outwards.
    const wall = sheet(Math.round(8), Math.round(330 * fine)); for (const side of [-1, 1]) {
      const m = material(/* glsl */`in vec2 uv; out vec3 p; out vec3 at; ${polar} uniform float uSide;
void main() { float az = uCut.x + uCut.y * uSide, r = rowRadius(uv.y), h = landHeight(az, r); p = vec3(sin(az) * r, mix(-30., h, uv.x), cos(az) * r); at = vec3(r, p.y, h); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`, /* glsl */`in vec3 p; in vec3 at; ${skyGlsl}${polar}${daylight}${rockGlsl} uniform float uSide, uFoam;
/** Less than 1 inside the store of melt. */
float store(vec2 q, float side) { float w = rn(vec3(q * .33, side * .7)) - .5, v = rn(vec3(q * 1.1, side + .4)) - .5; vec2 e = vec2(q.x, q.y - ${STORE.y.toFixed(2)}) / vec2(${STORE.wide.toFixed(2)}, ${STORE.high.toFixed(2)}); e.y += .05 * e.x * e.x; float neck = q.x / (.10 + .5 * exp(-max(q.y - ${(STORE.y + STORE.high * 0.6).toFixed(2)}, 0.) * 5.)); float d = length(e) + w * .42 + v * .16; return q.y > ${STORE.y.toFixed(2)} ? min(d, max(neck, (q.y - ${(STORE.y + STORE.high + 0.5).toFixed(2)}) * 4.)) : d; }
void main() {
  float r = at.x, y = at.y, side = uSide * .5 + .5, bump; vec3 out_ = vec3(sin(uCut.x + uCut.y * uSide), 0., cos(uCut.x + uCut.y * uSide)), n = normalize(vec3(-out_.z, 0., out_.x) * uSide), v = normalize(p - uEye); if (dot(n, v) > 0.) n = -n;
  vec3 c = rockLayers(r, y, side, bump); float in_ = store(vec2(r, y), side), pipe = r / .085;
  // Heat soaks into the rock around the melt.
  float bake = exp(-max(in_ - 1., 0.) * 3.6) + exp(-max(r - .08, 0.) * 9.) * smoothstep(-2.6, -1.4, y), soot = exp(-max(in_ - 1., 0.) * 1.6); c = mix(c, c * vec3(1.05, .55, .42), clamp(soot * .7, 0., 1.)); n = normalize(n + vec3(0., dFdy(bump), 0.) * .0);
  float relief = .80 + .42 * bump; vec3 lamp = vec3(.105, .130, .225) * 1.25 * (.30 + .70 * smoothstep(-3.6, .8, y)) + vec3(.30, .17, .11) * .45 * smoothstep(-3., 2., y) * (side > .5 ? .5 : 1.); lamp += vec3(.62, .64, 1.) * (uFlash[0].w + uFlash[1].w) * .035;
  float toPipe = exp(-r * .95) * smoothstep(-3.2, -1.6, y) * smoothstep(3., 2., y); lamp += vec3(1.5, .46, .12) * uHot * (toPipe * 1.35 + .62 * exp(-max(in_ - 1., 0.) * 1.25));
  vec3 lit = c * lamp * relief * smoothstep(-6.4, -3.1, y + bump * .2); lit += ember(clamp(bake * .62 * uHot, 0., 1.)) * (.65 + .7 * bump) * .55;
  // Turf at the very top.
  lit = mix(lit, vec3(.05, .055, .05), smoothstep(.022, .010, at.z - y) * .8);
  float rim = smoothstep(1.03, .985, in_);
  if (rim > 0.) {
    // Not a cave full of liquid: grains packed together with melt between them, clearer towards the top. A short look into the depth.
    vec3 t = normalize(vec3(dot(v, out_), v.y, max(-dot(v, n), .25))), q = vec3(r, y, side * 5.) * 1.05; vec3 sum = vec3(0.); float clear = 1., melt = smoothstep(${(STORE.y - 0.30).toFixed(2)}, ${(STORE.y + 0.62).toFixed(2)}, y + (rn(vec3(r * .6, y, side)) - .5) * .7), grow = mix(.012, .30, melt);
    for (int k = 0; k < 14; k++) { float f = float(k); vec4 g = texture(uCells, q + vec3(0., 0., uTime * .0006) + t * f * .0085), h = texture(uCells, q * 1.9 + .37 + t * f * .016); float solid = smoothstep(grow, grow + .06, g.g) * step(g.b, 1.05 - melt * .55), tiny = smoothstep(.16, .24, h.g) * step(h.b, .32 - melt * .22); vec3 glow = mix(vec3(1.35, .27, .035), vec3(2.6, 1.02, .22), melt) * (.75 + .5 * rn(q * 1.7 + t * f * .01)); float kind = g.b; vec3 grain = kind < .45 ? vec3(.60, .40, .30) : kind < .7 ? vec3(.10, .085, .06) : vec3(.42, .20, .12); float shine = smoothstep(grow, grow + .35, g.g);
      grain = grain * (.22 + .5 * (1. - shine)) * vec3(1.25, .55, .28) + vec3(.55, .13, .02) * (1. - shine) * .6; float cover = max(solid, tiny * .8) * .72; sum += clear * (cover * grain + (1. - cover) * glow * .105); clear *= 1. - cover - (1. - cover) * .06; if (clear < .03) break; }
    sum += clear * mix(vec3(.9, .16, .02), vec3(2.2, .8, .16), melt) * .8; sum *= .55 + .45 * smoothstep(1., .75, in_); lit = mix(lit, sum * uHot, rim); }
  o = vec4(mix(hazy(lit, p), lit, .7), 1.);
}`, { side: T.DoubleSide }); m.uniforms = { ...u, uSide: { value: side } }; add(new T.Mesh(wall, m)) }

    // The pipe, left whole, standing where the two walls meet.
    const pipe = keep(new T.CylinderGeometry(1, 1, 1, 40, 160, true)); add(new T.Mesh(pipe, material(/* glsl */`in vec3 position; in vec2 uv; out vec3 p, n; out vec2 at;
float wide(float y) { return .078 + .17 * smoothstep(${(VENT - 0.42).toFixed(2)}, ${(VENT + 0.02).toFixed(2)}, y) * smoothstep(${(VENT - 0.42).toFixed(2)}, ${(VENT + 0.02).toFixed(2)}, y) + .10 * exp(-(y - ${(STORE.y + STORE.high * 0.55).toFixed(2)}) * 4.5) + .008 * sin(y * 9.) + .006 * sin(y * 23.); }
void main() { float y = mix(${(STORE.y + STORE.high * 0.55).toFixed(2)}, ${(VENT + 0.02).toFixed(2)}, uv.y), w = wide(y); p = vec3(position.x * w + .02 * sin(y * 2.1), y, position.z * w); n = vec3(position.x, 0., position.z); at = vec2(uv.x, y); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`, /* glsl */`in vec3 p, n; in vec2 at; uniform vec3 uEye; uniform float uFoam; ${rockGlsl}
void main() { vec3 v = normalize(p - uEye); float face = clamp(dot(normalize(n), -v), 0., 1.), y = at.y, high = smoothstep(-1.8, ${VENT.toFixed(2)}, y); float torn = smoothstep(${(VENT - 1.1).toFixed(2)}, ${(VENT - 0.5).toFixed(2)}, y) * uFoam;
  vec3 q = vec3(p.x, y - uTime * mix(.05, .5, torn), p.z) * mix(1.7, 1.1, high); vec4 g = texture(uCells, q * 1.6); float bubble = smoothstep(.62, .30, g.r / (.15 + high * .85)) * step(g.b, high * 1.3) * high; float streak = texture(uNoise, vec3(p.x * 5., (y - uTime * 1.3) * .8, p.z * 5.)).r;
  float heat = .62 + .34 * face * face + .13 * (streak - .5); vec3 c = ember(heat) * 1.25; c = mix(c, c * .42 + vec3(.9, .34, .08) * smoothstep(.2, .0, abs(g.r - .33 * (.15 + high * .85))), bubble * .75 * (1. - torn)); c = mix(c, ember(.62 + .7 * (streak - .28)) * 1.7, torn); o = vec4(c * uHot * (.55 + .45 * smoothstep(0., .35, face)), 1.); }`)))

    // Lights of the city.
    const spots: number[] = [], tint: number[] = []; let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
    for (let k = 0; k < 5200; k++) { const a = rnd() * Math.PI * 2, d = rnd() ** 0.72 * 1.22; let x = Math.cos(a) * d * CITY.a, z = Math.sin(a) * d * CITY.b; const u2 = x * 0.96 + z * 0.28, v2 = -x * 0.28 + z * 0.96, g = 4.4, line = rnd(), bend = 0.07 * Math.sin(v2 * 5 + 1) + 0.05 * Math.sin(u2 * 4), su = line < 0.34 ? (Math.round(u2 * g - 0.5) + 0.5) / g + bend : u2, sv = line > 0.34 && line < 0.62 ? (Math.round(v2 * g - 0.5) + 0.5) / g + bend : v2; x = CITY.x + su * 0.96 - sv * 0.28; z = CITY.z + su * 0.28 + sv * 0.96; const y = this.heightAt(x, z); if (y < 0.004) continue; const middle = Math.exp(-((x - CITY.x + 0.2) ** 2 + (z - CITY.z) ** 2) * 2.6), tall = rnd() < middle * 0.55 ? rnd() ** 1.5 * 0.14 : 0.006; spots.push(x, y + tall, z); const cool = rnd(), lamp = 0.25 + rnd() ** 4 * 2.8; tint.push(...(cool < 0.62 ? [1.05, 0.5, 0.17] : cool < 0.92 ? [0.9, 0.66, 0.42] : cool < 0.985 ? [0.62, 0.66, 0.72] : [1, 0.12, 0.07]).map(c => c * lamp)) }
    // A few villages, and a road round the foot of the mountain.
    for (let k = 0; k < 1500; k++) { const road = rnd() < 0.55, h = Math.floor(rnd() * 13), a = road ? rnd() * 6.283 : h * 2.399 + 0.4 + (rnd() - 0.5) * 0.05, r = road ? 7.3 + 0.7 * Math.sin(a * 3) + 0.35 * Math.sin(a * 7 + 1) : 7.6 + (h % 5) * 1.05 + (rnd() - 0.5) * 0.35, x = Math.sin(a) * r, z = Math.cos(a) * r, y = this.heightAt(x, z); if (y < 0.004) continue; const lamp = (road ? 0.35 : 0.8) * (0.4 + rnd()); spots.push(x, y + 0.006, z); tint.push(...[1.4, 0.68, 0.24].map(c => c * lamp)) }
    const points = keep(new T.BufferGeometry()); points.setAttribute('position', new T.Float32BufferAttribute(spots, 3)); points.setAttribute('tint', new T.Float32BufferAttribute(tint, 3))
    add(new T.Points(points, material(/* glsl */`in vec3 position, tint; out vec3 c; uniform float uPixel, uTime; uniform vec2 uCut; uniform vec3 uEye; uniform float uAir;
void main() { vec4 w = projectionMatrix * viewMatrix * vec4(position, 1.); float az = atan(position.x, position.z) - uCut.x, far = length(position - uEye); az -= 6.2831853 * floor(az / 6.2831853 + .5); float s = uPixel * .0062 / far, k = max(s, 1.1); c = tint * min(1., s * s / (k * k) + .05) * step(uCut.y, abs(az)) * (.9 + .1 * sin(uTime * 3. + position.x * 900.)) * exp(-far / uAir * .018) * 1.25; gl_Position = w; gl_PointSize = k * 1.9; }`, /* glsl */`in vec3 c; void main() { float d = length(gl_PointCoord - .5) * 2.; o = vec4(c * exp(-d * d * 3.2) * step(d, 1.), 0.); }`, { ...adding })))
    void over
  }
  /** Height of the ground at a place, in kilometres. */
  heightAt(x: number, z: number) { const r = Math.hypot(x, z), a = (Math.atan2(x, z) / (Math.PI * 2) + 1) % 1, i = Math.floor(a * LAND.wide) % LAND.wide, j = Math.min(LAND.long - 1, Math.floor((r / LAND.radius) ** (1 / LAND.power) * LAND.long)); return r > LAND.radius ? 0.03 : this.data.heights[j * LAND.wide + i] }
  dispose() { this.free.forEach(f => f.dispose()) }
}
