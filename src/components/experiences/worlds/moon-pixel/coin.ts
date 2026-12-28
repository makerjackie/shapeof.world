/** A post in the grass with a one-cent coin on it. The face of the coin is our own drawing after the wheat cent of 1909. Metres. */
import * as T from 'three'
import type { PlanetId } from './model'
import { BEAD, COIN, onCoin, restOf } from './stand'

/** Height of the relief: white stands out, black is the field. */
function relief() {
  const c = document.createElement('canvas'), S = c.width = c.height = 1024, x = c.getContext('2d')!, M = S / 2
  x.fillStyle = '#000'; x.fillRect(0, 0, S, S); x.strokeStyle = '#fff'; x.lineWidth = 38; x.beginPath(); x.arc(M, M, M - 18, 0, 7); x.stroke()
  x.fillStyle = '#e6e6e6'; x.textAlign = 'center'; x.textBaseline = 'middle'
  const line = (text: string, y: number, size: number, wide: number) => { x.font = `700 ${size}px Georgia, "Times New Roman", serif`; const k = wide / x.measureText(text).width; x.save(); x.translate(M, y); x.scale(k, 1); x.fillText(text, 0, 0); x.restore() }
  line('ONE', 330, 178, 350); line('CENT', 480, 178, 440); line('UNITED STATES', 632, 74, 430); line('OF AMERICA', 716, 74, 340)
  x.font = '700 58px Georgia, "Times New Roman", serif'; const motto = 'E·PLURIBUS·UNUM'; for (let i = 0; i < motto.length; i++) { const a = (i - (motto.length - 1) / 2) * .112; x.save(); x.translate(M, M); x.rotate(a); x.fillText(motto[i], 0, -M + 92); x.restore() }
  // Two ears of wheat, bent along the edge.
  for (const side of [-1, 1]) {
    x.lineWidth = 9; x.strokeStyle = '#bbb'; x.beginPath(); x.arc(M, M, 372, Math.PI / 2 + side * .12, Math.PI / 2 + side * 1.2, side < 0); x.stroke()
    for (let i = 0; i < 15; i++) for (const row of [-1, 0, 1]) { const a = Math.PI / 2 + side * (.98 + i * .088 + (row ? .044 : 0)), r = 372 + row * 24, tip = 1 - Math.max(0, i - 11) * .16; x.save(); x.translate(M + Math.cos(a) * r, M + Math.sin(a) * r); x.rotate(a + side * (Math.PI / 2) + row * side * -.34); x.fillStyle = row ? '#cfcfcf' : '#fff'; x.beginPath(); x.ellipse(0, 0, 25 * tip, 11 * tip, 0, 0, 7); x.fill(); x.restore() }
  }
  const t = new T.CanvasTexture(c); t.colorSpace = T.NoColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; return t
}
const NOISE = /* glsl */`float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1)), f.x), f.y); }`
/** What the metal mirrors: evening sky, lamps along the horizon, brightest where the ball stands, dark grass below. */
const AROUND = /* glsl */`vec3 around(vec3 d) {
  vec3 c = mix(vec3(.16, .17, .24), vec3(.035, .055, .13), smoothstep(.05, .8, d.y)); float to = smoothstep(-.2, 1., -d.z);
  c += vec3(1., .56, .24) * exp(-pow((d.y - .20) / .20, 2.)) * (.16 + .70 * to * to); c += vec3(.72, .84, 1.) * .55 * smoothstep(.62, .97, dot(d, normalize(vec3(-.52, .74, .28))));
  return mix(vec3(.020, .034, .012), c, smoothstep(-.10, .06, d.y));
}
/** Darker where the planet touches, and on the side away from the ball. */
float under(vec3 at, vec4 ball) { vec2 d = at.xz - ball.xy; float r = ball.z, touch = 1. - .92 * pow(r * r / (dot(d, d) + r * r), 1.6), back = exp(-d.x * d.x / (r * r) * 1.3) * smoothstep(0., r, d.y) * exp(-max(d.y, 0.) / (r * 5.)); return touch * (1. - .62 * back); }`
const VERTEX = 'varying vec3 vP, vW, vN; void main() { vP = position; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }'

export class Stands {
  readonly group = new T.Group()
  private things: { dispose(): void }[] = []
  constructor(at: readonly (readonly [PlanetId, number])[]) {
    const keep = <X extends { dispose(): void }>(x: X) => { this.things.push(x); return x }
    const { r: R, thick: H } = COIN, e = .00022, face = keep(relief())
    const disc = keep(new T.LatheGeometry([[0, 0], [R - e, 0], [R, e], [R, H - e], [R - e * .3, H - e * .3], [R - e, H], [R - e * 1.6, H], [0, H]].map(([x, y]) => new T.Vector2(x, y)), 160))
    for (const [id, z] of at) {
      const rest = restOf(id), wide = onCoin(id) ? rest.post : rest.post * 1.62, post = keep(new T.CylinderGeometry(wide, wide * 1.04, BEAD, 96, 1)), planet = new T.Vector4(rest.x, z, rest.r, 0), coin = new T.Vector3(rest.coinX, z + rest.coinZ, R)
      const wood = new T.Mesh(post, keep(new T.ShaderMaterial({ uniforms: { uBall: { value: planet }, uCoin: { value: coin }, uWide: { value: wide } }, vertexShader: VERTEX, fragmentShader: /* glsl */`uniform vec4 uBall; uniform vec3 uCoin; uniform float uWide; varying vec3 vP, vW, vN; ${NOISE} ${AROUND}
void main() {
  vec2 p = vP.xz * 1000.; float bent = noise(p * .16) * 2.2 + noise(p * .7) * .5, r = length(p + vec2(3.1, 2.2)) + bent, w = fwidth(r), ring = mix(smoothstep(.0, .7, abs(fract(r * .62) - .5) * 2.), .6, clamp(w * 1.2, 0., 1.)), grain = noise(p * 9.) * .6 + noise(p * 31.) * .4;
  float turn = atan(p.y, p.x), crack = 1. - smoothstep(.0, .055, abs(turn - 1.95 - .16 * noise(vec2(r * .5, 3.)))) * 1.; crack *= smoothstep(4., 9., r);
  vec3 tone = mix(vec3(.115, .066, .036), vec3(.30, .19, .110), ring) * (.72 + .5 * grain) * (1. - .75 * crack); float top = smoothstep(.6, .9, vN.y), bark = noise(vec2(turn * 26., vP.y * 260.)) * .7 + noise(vec2(turn * 80., vP.y * 900.)) * .3; tone = mix(vec3(.060, .040, .026) * (.4 + 1.2 * bark), tone, top);
  tone *= mix(1., .45, smoothstep(uWide * .93, uWide, length(vP.xz)) * top);
  float d = length(vW.xz - uCoin.xy) - uCoin.z, shade = (1. - .80 * exp(-max(d, 0.) / .0011)) * mix(1., under(vW, uBall), ${onCoin(id) ? '0.' : '1.'});
  float back = clamp(-vN.z * .8 + .35, 0., 1.); vec3 lit = vec3(.34, .40, .56) * (.35 + .65 * top) + vec3(1., .52, .20) * (.42 * top + 1.1 * back * (1. - top));
  gl_FragColor = vec4(tone * lit * mix(1., shade, top), 1.);
}` })))
      wood.position.set(0, BEAD / 2, z); if (!onCoin(id)) wood.position.x = -.0125; this.group.add(wood)
      const metal = new T.Mesh(disc, keep(new T.ShaderMaterial({ uniforms: { uRelief: { value: face }, uBall: { value: planet } }, vertexShader: VERTEX, fragmentShader: /* glsl */`uniform sampler2D uRelief; uniform vec4 uBall; varying vec3 vP, vW, vN; ${NOISE} ${AROUND}
float high(vec2 uv) { return texture2D(uRelief, uv, .6).r * .62 + texture2D(uRelief, uv, 2.8).r * .38; }
void main() {
  vec3 n = normalize(vN), v = normalize(cameraPosition - vW); float top = smoothstep(.96, .995, n.y); vec2 uv = vec2(vP.x, -vP.z) / ${(2 * R).toFixed(6)} + .5; float h = high(uv), s = .0017;
  vec2 slope = vec2(high(uv + vec2(s, 0.)) - high(uv - vec2(s, 0.)), high(uv + vec2(0., s)) - high(uv - vec2(0., s))), mm = vP.xz * 1000.;
  // Relief in the coin's own directions, then turned with it; a little wear everywhere.
  vec3 bend = vec3(-slope.x, 0., slope.y) * .95 + vec3(noise(mm * 5.) - .5, 0., noise(mm * 5. + 40.) - .5) * .030 + vec3(noise(mm * 38.) - .5, 0., noise(mm * 38. + 9.) - .5) * .034;
  vec3 worn = normalize(vec3(n.x, n.y, n.z) + mat3(TURN) * bend * top); vec3 r = reflect(-v, worn);
  float dull = noise(mm * .42 + 7.) * .6 + noise(mm * 1.7) * .4, rubbed = smoothstep(.15, .8, h) * top + (1. - top) * .7; vec3 copper = mix(vec3(.40, .185, .105), vec3(.98, .55, .345), clamp(.22 + .62 * rubbed + .34 * (dull - .4), 0., 1.));
  float hollow = 1. - .55 * clamp(texture2D(uRelief, uv, 3.6).r - h, 0., 1.) * top; vec3 c = copper * (around(r) * 1.12 + vec3(.050, .044, .046)) * hollow; c *= mix(1., under(vW, uBall), top * ${onCoin(id) ? '1.' : '0.'});
  // The edge turns towards the visitor and the dark lawn; a little of the sky keeps it copper.
  c += copper * (1. - top) * vec3(.16, .120, .100) * clamp(.6 - n.x * .5, .2, 1.);
  gl_FragColor = vec4(c, 1.);
}`.replace('mat3(TURN)', 'mat3(cos(uTurn), 0., -sin(uTurn), 0., 1., 0., sin(uTurn), 0., cos(uTurn))').replace('uniform vec4 uBall;', 'uniform vec4 uBall; uniform float uTurn;') })))
      metal.material.uniforms.uTurn = { value: .20 }; metal.rotation.y = .20; metal.position.set(rest.coinX, BEAD, z + rest.coinZ); this.group.add(metal)
    }
  }
  dispose() { this.things.forEach(t => t.dispose()) }
}
