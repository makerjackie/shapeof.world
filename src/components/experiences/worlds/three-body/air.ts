/**
 * Light of three suns scattered in the air. The planet has an atmosphere like the Earth's, with a little more dust.
 * Method after Hillaire 2020 (a small picture of the whole sky, refreshed every frame). Distances in kilometres.
 */
import * as T from 'three'
import { Fill, lightTarget } from './stage'

export const GROUND = 6371
const TOP = 6471
export const airGlsl = /* glsl */`
const float GROUND = ${GROUND.toFixed(1)}, TOP = ${TOP.toFixed(1)}, PI = 3.14159265;
const vec3 RAY = vec3(.005802, .013558, .0331); const float MIE = .0062, MIE_LOST = .0068; const vec3 OZONE = vec3(.00065, .001881, .000085);
vec3 thick(float h) { return RAY * exp(-h / 8.) + MIE_LOST * exp(-h / 1.25) + OZONE * max(0., 1. - abs(h - 25.) / 15.); }
float toBall(float r, float mu, float ball) { float d = r * r * (mu * mu - 1.) + ball * ball; return d < 0. ? -1. : -r * mu + sqrt(d); }
bool hitsGround(float r, float mu) { return mu < 0. && r * r * (mu * mu - 1.) + GROUND * GROUND >= 0.; }`
const lookups = /* glsl */`
uniform sampler2D uThrough, uAgain;
vec3 through(float r, float mu) { return texture2D(uThrough, vec2(mu * .5 / (.18 + abs(mu)) * 1.18 + .5, sqrt(clamp((r - GROUND) / (TOP - GROUND), 0., 1.)))).rgb; }
vec3 again(float r, float mu) { return texture2D(uAgain, vec2(clamp(mu * .5 + .5, .016, .984), clamp((r - GROUND) / (TOP - GROUND), .016, .984))).rgb; }`

/** Reads the picture of the whole sky; d is east, up, south. */
export const skyGlsl = /* glsl */`
uniform sampler2D uSky; uniform float uDip;
vec3 skyAt(vec3 d) { float e = asin(clamp(d.y, -1., 1.)) + uDip, s = sqrt(min(1., abs(e) / 1.5707963)); return texture2D(uSky, vec2(atan(d.x, -d.z) / 6.2831853, .5 + .5 * sign(e) * s)).rgb; }`

export class Air {
  readonly sky = lightTarget(384, 200)
  /** Light from the sky on a surface facing each of six ways: ±x, ±y, ±z. */
  readonly around = lightTarget(6, 1, { minFilter: T.NearestFilter, magFilter: T.NearestFilter })
  readonly uniforms
  private through = lightTarget(256, 64)
  private again = lightTarget(32, 32)
  private march: Fill
  private gather: Fill
  private ready = false

  constructor() {
    this.sky.texture.wrapS = T.RepeatWrapping
    const three = () => ({ value: [new T.Vector3(0, 1, 0), new T.Vector3(0, 1, 0), new T.Vector3(0, 1, 0)] })
    /** Shared by every shader outdoors. uWay: towards each sun (east, up, south). uLight: its light above the air, already exposed. */
    this.uniforms = { uSky: { value: this.sky.texture }, uDip: { value: 0 }, uThrough: { value: this.through.texture }, uAgain: { value: this.again.texture }, uWay: three(), uLight: three(), uHalf: { value: new T.Vector3() }, uUp: { value: 0.002 }, uAround: { value: this.around.texture } }
    this.march = new Fill(/* glsl */`${airGlsl}${lookups} varying vec2 vUv; uniform vec3 uWay[3], uLight[3]; uniform float uUp, uDip;
void main() {
  float az = vUv.x * 6.2831853, s = vUv.y * 2. - 1., e = sign(s) * s * s * 1.5707963 - uDip; vec3 d = vec3(sin(az) * cos(e), sin(e), -cos(az) * cos(e));
  float r = GROUND + max(uUp, .002), far = toBall(r, d.y, TOP); bool ground = e < -uDip; if (ground) far = max(0., -r * d.y - sqrt(max(0., r * r * (d.y * d.y - 1.) + GROUND * GROUND)));
  // Seen from above the air, the light starts where the line of sight enters it.
  float begin = 0.; if (r > TOP) { float q = r * r * (d.y * d.y - 1.) + TOP * TOP; if (q < 0. || d.y > 0.) far = -1.; else begin = -r * d.y - sqrt(q); }
  vec3 clear = vec3(1.), sum = vec3(0.); float at = begin;
  if (far > begin) for (int i = 0; i < 30; i++) {
    float f = (float(i) + 1.) / 30., next = begin + (far - begin) * (begin > 0. ? f : f * f), dt = next - at, t = at + dt * .5; at = next;
    vec3 p = vec3(0., r, 0.) + d * t; float q = length(p), h = q - GROUND; vec3 up = p / q, lost = thick(h), ray = RAY * exp(-h / 8.); float dust = MIE * exp(-h / 1.25); vec3 lit = vec3(0.);
    for (int k = 0; k < 3; k++) {
      float mu = dot(up, uWay[k]), c = dot(d, uWay[k]), g = .78, dusty = (1. - g * g) / (4. * PI * pow(1. + g * g - 2. * g * c, 1.5));
      lit += uLight[k] * (through(q, mu) * (ray * .0596831 * (1. + c * c) + dust * (dusty * .82 + .18 * .0796)) + again(q, mu) * (ray + dust));
    }
    vec3 gone = exp(-lost * dt); sum += clear * lit * (1. - gone) / max(lost, vec3(1e-7)); clear *= gone;
  }
  // Below the horizon only far ground shows; the land drawn on top covers it nearby.
  if (ground && far > 0.) { vec3 n = normalize(vec3(0., r, 0.) + d * far), g = vec3(0.); for (int k = 0; k < 3; k++) g += uLight[k] * (through(GROUND, dot(n, uWay[k])) * max(0., dot(n, uWay[k])) + again(GROUND + .1, dot(n, uWay[k])) * .8) / PI; sum += clear * g * vec3(.34, .27, .2); }
  gl_FragColor = vec4(sum, 1.);
}`, { ...this.uniforms })
    this.gather = new Fill(/* glsl */`${skyGlsl} varying vec2 vUv;
void main() {
  int k = int(vUv.x * 6.); vec3 n = k == 0 ? vec3(1., 0., 0.) : k == 1 ? vec3(-1., 0., 0.) : k == 2 ? vec3(0., 1., 0.) : k == 3 ? vec3(0., -1., 0.) : k == 4 ? vec3(0., 0., 1.) : vec3(0., 0., -1.); vec3 sum = vec3(0.);
  for (int i = 0; i < 96; i++) { float y = 1. - (float(i) + .5) / 48., a = float(i) * 2.399963, c = sqrt(max(0., 1. - y * y)); vec3 d = vec3(cos(a) * c, y, sin(a) * c); float w = max(0., dot(n, d)); if (w > 0.) sum += min(skyAt(d), vec3(30.)) * w; }
  gl_FragColor = vec4(sum / 24., 1.);
}`, { ...this.uniforms })
  }

  private tables(gl: T.WebGLRenderer) {
    const first = new Fill(/* glsl */`${airGlsl} varying vec2 vUv;
void main() {
  float x = (vUv.x - .5) / 1.18, mu = clamp(sign(x) * .18 * abs(x) / max(.5 - abs(x), 1e-4), -1., 1.), r = GROUND + vUv.y * vUv.y * (TOP - GROUND), far = toBall(r, mu, TOP), dt = far / 60.; vec3 sum = vec3(0.);
  for (int i = 0; i < 60; i++) { float t = (float(i) + .5) * dt; sum += thick(max(0., sqrt(r * r + t * t + 2. * r * mu * t) - GROUND)) * dt; }
  // The edge of the ground cuts the light off over about half a degree.
  float edge = -sqrt(max(0., 1. - GROUND * GROUND / (r * r))); gl_FragColor = vec4(exp(-min(sum, vec3(40.))) * smoothstep(edge - .0095, edge + .0045, mu), 1.);
}`, {}), second = new Fill(/* glsl */`${airGlsl}${lookups} varying vec2 vUv;
void main() {
  float mu = vUv.x * 2. - 1., r = GROUND + max(.02, vUv.y * (TOP - GROUND)); vec3 sun = vec3(sqrt(max(0., 1. - mu * mu)), mu, 0.), light = vec3(0.), kept = vec3(0.);
  for (int i = 0; i < 64; i++) {
    float y = 1. - (float(i) + .5) / 32., a = float(i) * 2.399963, c = sqrt(max(0., 1. - y * y)); vec3 d = vec3(cos(a) * c, y, sin(a) * c), clear = vec3(1.); bool ground = hitsGround(r, d.y);
    float far = ground ? -r * d.y - sqrt(max(0., r * r * (d.y * d.y - 1.) + GROUND * GROUND)) : toBall(r, d.y, TOP), dt = far / 20.;
    for (int j = 0; j < 20; j++) { vec3 p = vec3(0., r, 0.) + d * (float(j) + .3) * dt; float q = length(p), h = q - GROUND; vec3 lost = thick(h), sc = RAY * exp(-h / 8.) + MIE * exp(-h / 1.25), gone = exp(-lost * dt), part = clear * (1. - gone) / max(lost, vec3(1e-7)); light += part * sc * through(q, dot(p / q, sun)) / (4. * PI); kept += part * sc; clear *= gone; }
    if (ground && far > 0.) { vec3 n = normalize(vec3(0., r, 0.) + d * far); light += clear * through(GROUND, dot(n, sun)) * max(0., dot(n, sun)) * .3 / PI; }
  }
  gl_FragColor = vec4(light / 64. / (1. - min(kept / 64., vec3(.95))), 1.);
}`, { uThrough: this.uniforms.uThrough, uAgain: { value: null } })
    gl.setRenderTarget(this.through); first.draw(gl); gl.setRenderTarget(this.again); second.draw(gl); first.dispose(); second.dispose(); this.ready = true
  }

  /** `height` of the eye in kilometres. */
  draw(gl: T.WebGLRenderer, height: number) {
    if (!this.ready) this.tables(gl)
    this.uniforms.uUp.value = height; this.uniforms.uDip.value = Math.acos(GROUND / (GROUND + Math.max(height, 0.002)))
    gl.setRenderTarget(this.sky); this.march.draw(gl); gl.setRenderTarget(this.around); this.gather.draw(gl)
  }
  dispose() { for (const t of [this.sky, this.around, this.through, this.again]) t.dispose(); this.march.dispose(); this.gather.dispose() }
}
