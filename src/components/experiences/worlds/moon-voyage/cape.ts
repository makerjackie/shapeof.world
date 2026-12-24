/** Morning light over the Atlantic. Sky and water share the same view ray, even when
 * looking almost vertically up from a camera at the launch platform. */
import * as T from 'three'
import { cloud3 } from './fire'
import { lookGlsl, lookUniforms, setLook } from './planets'
import { Fill, over } from './stage'
import { vec } from './math'

const cumulus = /* glsl */`
float density(vec3 p) {
  float shape = puff(p * vec3(.59,.88,.59) + 21.);
  float w = puff(p * 2.05) * .48 + puff(p * 4.33) * .24 + puff(p * 9.7) * .16 + puff(p * 21.1) * .12;
  return clamp(4.2 * (shape * .67 + w * .58 - .692 - abs(p.y - 1.62) * .31), 0., 1.);
}
`

const cape = (light: boolean) => /* glsl */`
precision highp float;
varying vec2 vUv;
${lookGlsl}
${cloud3}
uniform vec3 uSun, uEye;
uniform float uTime, uFire;
float n(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
  return textureLod(uGrain, (i + f + .5) / 256., 0.).r;
}
float fbm(vec2 p) {
  mat2 turn = mat2(1.62, 1.21, -1.21, 1.62);
  float s = .51 * n(p); p = turn * p + 19.;
  s += .26 * n(p); p = turn * p;
  s += .145 * n(p); return s + .085 * n(turn * p);
}
vec3 water(vec2 p, vec3 d) {
  float glare = max(dot(reflect(d, vec3(0.,1.,0.)), uSun), 0.);
  float chop = fbm(p * vec2(.21, .75) + uTime * .22);
  return vec3(.045, .125, .15) * (.5 + chop) + vec3(2., 1.55, .96) * pow(glare,.82 * 64.) * (chop * chop + .1);
}
vec3 ground(vec3 d, vec3 haze) {
  float dist = (uEye.y + 14.62) / max(.00001, -d.y);
  vec2 p = uEye.xz + d.xz * dist;
  float r = length(p), rough = fbm(p * .038);
  float pond = fbm(p * .00192) + .12 * rough + .35 * smoothstep(900., 2300., p.y);
  vec3 grass = mix(vec3(.023,.045,.017), vec3(.14,.149,.055), rough);
  vec3 color = mix(grass, water(p,d), smoothstep(.55,.585,pond) * smoothstep(220.,340.,r));
  // Perimeter road, straight crawlerway, joints and weathering of the concrete apron.
  float yard = max(abs(p.x - 8.), abs(p.y) * 1.09);
  float road = min(abs(r - 236.) - 5., max(min(abs(p.y - 39.),abs(p.x - 66.)) - 5., r-236.));
  road = min(road,max(abs(p.y-37.)-14.,-p.x));
  float t = clamp(dot(p-vec2(18.3,0.),vec2(.63,-.49))/.637,0.,178.);
  float shadow = length(p-vec2(18.3,0.)-vec2(.63,-.49)*t);
  color = mix(color, vec3(.18, .17, .147), 1. - smoothstep(-1.,1.,road));
  vec2 tile = abs(fract(p * .118) - .5);
  float join = smoothstep(.49, .5, max(tile.x, tile.y)) * (1. - smoothstep(80., 390., dist));
  vec3 slab = vec3(.27, .265, .242) * (.56 + rough * .46 + .38 * fbm(p * .8) - join * .35);
  float trench = max(abs(p.x) - 8.7, abs(p.y) - 44.);
  slab *= mix(.1, 1., smoothstep(-.25,.4,trench)) * (.28 + .72 * smoothstep(20.,43.,r));
  color = mix(slab, color, smoothstep(101., 113., yard));
  color *= .57 + .43 * smoothstep(4.,11.,shadow);
  color += vec3(1.,.41,.11) * uFire * exp(-r * .024) * .32;
  return mix(color, haze, 1. - exp(-dist * .00038));
}
${cumulus}
vec3 sky(vec3 d, vec3 haze, float s) {
  float y = max(d.y, .01);
  vec3 air = mix(haze, vec3(.017,.103,.27), 1. - exp(-4.7 * y));
  air = mix(air, vec3(.006,.04,.136), smoothstep(.35, 1., y) * .87);
  air += vec3(1.,.83,.59) * (.095 * pow(s, 6.) + .34 * pow(s, 62.) + 1.5 * pow(s, 600.));
  vec2 cirrus = d.xz / (y + .04) * vec2(1.35,3.2) + vec2(uTime * .014, 2.61);
  float film = smoothstep(.41,.88,fbm(cirrus + fbm(cirrus * .44) * 1.8)) * .21;
  air += vec3(.49,.57,.61) * film * smoothstep(.008,.14,y);
  float cover = smoothstep(.025,.235,y) * (1. - smoothstep(.41,.87,y));
  if (cover > .001) {
    float stepY = 1.32 / float(${light ? 5 : 8});
    vec3 origin = uEye * .001 + vec3(.009 * uTime,0.,.004 * uTime);
    vec3 sum = vec3(0.);
    float clear = 1.;
    for (int i = 0; i < ${light ? 5 : 8}; i++) {
      vec3 p = origin + d * ((1.02 - origin.y + stepY * float(i)) / y);
      float f = density(p); if (f <= 0.) continue;
      float lit = clamp(.62 + (f - density(p + uSun * .22)) * 1.75, 0., 1.);
      vec3 c = mix(vec3(.143,.203,.28), vec3(1.43,1.31,1.14), lit * lit * smoothstep(.86,1.86,p.y));
      c += vec3(1.,.83,.65) * pow(s, 12.) * (1.-f) * .42;
      float weight = 1. - exp(-f * stepY * 3.1 / max(y,.19));
      sum += c * weight * clear; clear *= 1. - weight;
      if (clear < .035) break;
    }
    air = mix(air, air * clear + sum, cover);
  }
  return air + vec3(83.,74.,55.) * smoothstep(.99993, .99999, s);
}
void main() {
  vec3 d = rayAt(vUv);
  float s = max(0., dot(d,uSun));
  vec3 haze = mix(vec3(.396,.528,.635), vec3(.94,.764,.542), pow(s, 4.));
  vec3 c = d.y > 0. ? sky(d,haze,s) : ground(d,haze);
  gl_FragColor = vec4(c,1.);
}`

export class Cape {
  private look = lookUniforms()
  private sky: Fill
  constructor(sun: T.Vector3, noise: T.Texture, light: boolean) {
    this.sky = new Fill(cape(light), {
      ...this.look, uSun: { value: sun }, uGrain: { value: noise }, uEye: { value: vec() },
      uTime: { value: 0 }, uFire: { value: 0 },
    })
  }
  draw(gl: T.WebGLRenderer, camera: T.PerspectiveCamera, shift: T.Vector2, time: number, power: number) {
    setLook(this.look, camera, shift)
    const u = this.sky.material.uniforms
    u.uTime.value = time; u.uFire.value = power; u.uEye.value.copy(camera.position)
    this.sky.draw(gl)
  }
  dispose() { this.sky.dispose() }
}

/** Nearby air that a global cloud map cannot resolve. Sample the same low cumulus
 * layer from below, within it, then from above, in an east/up/south frame (km). */
export class LowClouds {
  private look = lookUniforms()
  private layer: Fill
  constructor(noise: T.Texture, light: boolean) {
    const steps = light ? 5 : 9
    this.layer = new Fill(/* glsl */`
precision highp float;
varying vec2 vUv;
${lookGlsl}
${cloud3}
${cumulus}
uniform vec3 uSun, uEye;
void main() {
  vec3 d = rayAt(vUv);
  if (abs(d.y) < .002) discard;
  vec2 hits = (vec2(1., 2.4) - uEye.y) / d.y;
  float a = max(min(hits.x, hits.y), 0.), b = min(max(hits.x, hits.y), 120.);
  if (a >= b) discard;
  float stride = min((b-a) / float(${steps}), 1.6);
  vec3 sum = vec3(0.);
  float clear = 1.;
  for (int i = 0; i < ${steps}; ++i) {
    float r = a + (float(i) + .42) * stride;
    vec3 p = uEye + d * r;
    float f = density(p); if (f < .015) continue;
    float lit = clamp(.55 + (f - density(p + .175 * uSun)) * 1.36, 0., 1.);
    float opacity = (1. - exp(-f * stride * 3.35)) * (1. - smoothstep(25., 116., r));
    vec3 c = mix(vec3(.14,.209,.29), vec3(1.24,1.22,1.18), lit * lit * smoothstep(.95,1.88,p.y));
    c = mix(c, vec3(.28,.39,.57), 1. - exp(-r * .014));
    sum += c * clear * opacity;
    clear *= 1. - opacity;
    if (clear < .04) break;
  }
  gl_FragColor = vec4(sum, 1. - clear) * (1. - smoothstep(15., 40., uEye.y));
}`, { ...this.look, uSun: { value: vec() }, uEye: { value: vec() }, uGrain: { value: noise } }, over)
  }
  draw(gl: T.WebGLRenderer, camera: T.PerspectiveCamera, shift: T.Vector2, frame: T.Matrix3, sun: T.Vector3, offset: T.Vector3) {
    if (offset.y >= 40) return
    const u = this.layer.material.uniforms
    setLook(this.look, camera, shift)
    for (const v of [u.uRight, u.uOver, u.uAhead]) v.value.applyMatrix3(frame)
    u.uSun.value.copy(sun).applyMatrix3(frame)
    u.uEye.value.copy(camera.position).applyMatrix3(frame).multiplyScalar(0.001).add(offset)
    this.layer.draw(gl)
  }
  compile(gl: T.WebGLRenderer) { this.layer.compile(gl) }
  dispose() { this.layer.dispose() }
}
