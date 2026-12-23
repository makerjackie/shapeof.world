/**
 * The Earth from space: one ball of air, traced ray by ray, with the ground, the
 * sea, the clouds and the city lights inside it.
 */
import * as T from 'three'
import { CHAPMAN, FINISH, NOISE } from './glsl'
import { FILES, monthFile, type Pictures } from './textures'

const SHELL = 1.5
const FRAGMENT = /* glsl */`
precision highp float;
uniform vec3 uEye, uSun;
uniform sampler2D uDay, uNight, uClouds, uA, uB, uMean;
uniform float uDayOn, uNightOn, uCloudsOn, uMonthOn, uMeanOn, uMonth, uSeason, uDrift, uCloudy, uFar;
varying vec3 vAt;
const float PI = 3.14159265;
${NOISE}${CHAPMAN}
// The real air is a skin 8 km deep. Here it is drawn about three times deeper, with the same colour overhead.
const float HR = .0040, HM = .0015, TOP = 1.030;
const vec3 RAYLEIGH = vec3(.046, .108, .265) / HR, OZONE = vec3(.014, .034, .003) / HR; const float MIE = .016 / HM;
vec3 sunThrough(float r, float c) { return exp(-(RAYLEIGH + OZONE) * HR * chapman(1. / HR, (r - 1.) / HR, c) - MIE * 1.1 * HM * chapman(1. / HM, (r - 1.) / HM, c)); }
void air(vec3 o, vec3 d, float a, float b, float shake, out vec3 light, out vec3 through) {
  float s = max(b - a, 0.) / float(STEPS), mu = dot(d, uSun);
  vec3 depth = vec3(0.), R = vec3(0.), M = vec3(0.), again = vec3(0.);
  for (int i = 0; i < STEPS; i++) {
    vec3 p = o + d * (a + (float(i) + shake) * s); float r = length(p), c = dot(p, uSun) / r;
    float dR = exp(-(r - 1.) / HR) * s, dM = exp(-(r - 1.) / HM) * s;
    vec3 step_ = (RAYLEIGH + OZONE) * dR + MIE * 1.1 * dM, t = exp(-depth - step_ * .5), sun = t * sunThrough(r, c);
    depth += step_; R += sun * dR; M += sun * dM; again += t * dR * smoothstep(-.13, .28, c);
  }
  float g = .76, pr = 3. / (16. * PI) * (1. + mu * mu), pm = 3. / (8. * PI) * (1. - g * g) * (1. + mu * mu) / ((2. + g * g) * pow(max(1. + g * g - 2. * g * mu, 1e-3), 1.5));
  light = R * RAYLEIGH * pr + M * MIE * pm + again * RAYLEIGH * vec3(.7, .85, 1.) * .012;
  through = exp(-depth);
}
vec2 where_(vec3 p) { return vec2(atan(-p.z, p.x) / (2. * PI) + .5, acos(clamp(p.y, -1., 1.)) / PI); }
vec2 seam(vec2 d) { d.x -= floor(d.x + .5); return d; }
float grey(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
void main() {
  vec3 d = normalize(vAt - uEye); float along = -dot(uEye, d); vec3 near = uEye + d * along;
  float b = length(near), wide = max(fwidth(b), 1e-6), solid = clamp(.5 + (1. - b) / wide, 0., 1.);
  float inside = sqrt(max(1. - b * b, 0.)), shell = sqrt(max(TOP * TOP - b * b, 0.));
  float t0 = max(along - shell, 0.), t1 = b < 1. ? along - inside : along + shell;
  vec3 light = vec3(0.), through = vec3(1.), colour = vec3(0.);
  if (b < TOP) air(uEye, d, t0, t1, .5 + (grain(gl_FragCoord.xy) - .5) * .3, light, through);

  vec3 p = normalize(uEye + d * (along - inside)); vec2 uv = where_(p), dx = seam(dFdx(uv)), dy = seam(dFdy(uv));
  // The clouds float a little above, so they slide over the ground as the ball turns.
  const float UP = 1.0045; float insideC = sqrt(max(UP * UP - b * b, 0.));
  vec3 q = normalize(uEye + d * (along - insideC)); vec2 cv = where_(q); cv.x += uDrift; vec2 cx = seam(dFdx(cv)), cy = seam(dFdy(cv));
  float mu = max(-dot(d, p), 0.), sunny = dot(p, uSun);

  // Twelve small monthly pictures give the colour, snow and sea ice; the large one gives the fine detail.
  vec3 fine = textureGrad(uDay, uv, dx, dy).rgb;
  float level = log2(max(length(dx * vec2(4096., 2048.)), length(dy * vec2(4096., 2048.))) + 1e-6);
  vec3 soft = textureLod(uDay, uv, max(level, 2.4)).rgb;
  vec3 season = mix(textureGrad(uA, uv, dx, dy).rgb, textureGrad(uB, uv, dx, dy).rgb, uMonth);
  season = mix(season, mix(textureGrad(uMean, uv, dx, dy).rgb, season, uSeason), uMeanOn);
  float white = smoothstep(.22, .62, grey(season));
  vec3 ground = season * mix(vec3(1.), clamp(fine / (soft + .006), .4, 2.4), 1. - .72 * white);
  ground = mix(ground, mix(vec3(grey(ground)), ground, 1.24) * vec3(1.5, 1.42, 1.34), 1. - white);
  ground = mix(fine * vec3(.95, .92, .86), ground, uMonthOn);
  ground = mix(vec3(.05, .08, .10), ground, max(uMonthOn, uDayOn));
  float sea = smoothstep(.004, .022, fine.b - max(fine.r, fine.g)) * uDayOn;
  float ice = smoothstep(.06, .34, grey(season)) * uMonthOn; sea *= 1. - ice;
  vec3 water = vec3(.0045, .021, .058) + max(fine - vec3(.004, .004, .046), 0.) * vec3(.5, .8, .7);
  ground = mix(ground, water, sea);

  // Clouds: a composite photograph, with finer curls added when we are close.
  vec3 ct = textureGrad(uClouds, cv, cx * 1.5, cy * 1.5).rgb; float c0 = ct.r;
  float close = smoothstep(.0011, .0004, length(cx) + length(cy));
  if (close > .01) c0 += (fbm(q * 95.) - .47) * 1.1 * close * c0 * (1. - c0) * 1.6;
  vec3 east = normalize(vec3(p.z, 0., -p.x) + 1e-5), south = cross(east, p);
  vec2 toSun = vec2(dot(uSun, east), dot(uSun, south)); toSun = toSun / max(length(toSun), .2) * vec2(1. / max(sqrt(1. - p.y * p.y), .15), 2.) * .0009;
  float ahead = textureGrad(uClouds, cv + toSun * 1.4, cx, cy).r;
  float cover = smoothstep(.07, .78, c0) * uCloudsOn * uCloudy, shaded = smoothstep(.1, .85, textureGrad(uClouds, where_(p) + vec2(uDrift, 0.) + toSun * 2.4 / max(sunny, .3), dx, dy).r) * uCloudsOn * uCloudy;
  float relief = clamp(1. - (ahead - c0) * 1.5, .5, 1.18);

  vec3 sun = sunThrough(1.0005, sunny) * max(sunny, 0.), sky = vec3(.42, .66, 1.) * .11 * smoothstep(-.12, .3, sunny);
  vec3 lit = ground / PI * (sun * (1. - .62 * shaded) + sky);
  // Sunlight on waves: Cox and Munk's slopes for a fresh breeze.
  vec3 h = normalize(uSun - d); float up = max(dot(h, p), .05), flat_ = (1. - up * up) / (up * up), rough = .034;
  float mirror = .02 + .98 * pow(1. - max(dot(h, -d), 0.), 5.);
  float glint = mirror * exp(-flat_ / rough) / (PI * rough) / (4. * max(mu, .12) * up * up * up * up);
  lit += sea * sunThrough(1.0005, sunny) * smoothstep(-.02, .1, sunny) * min(glint, 6.) * (1. - .8 * shaded) * .85;
  lit += sea * (.02 + .5 * pow(1. - mu, 5.)) * sky * .8;
  // Cities at night.
  float lamp = max(textureGrad(uNight, uv, dx, dy).r - .025, 0.);
  float dark = 1. - smoothstep(-.12, .015, sunny);
  lit += vec3(1., .66, .30) * pow(lamp, 1.35) * 1.75 * dark * uNightOn;
  lit += ground * vec3(.022, .034, .062) + vec3(.0006, .0014, .0036);
  float topSun = dot(q, uSun);
  vec3 cloud = vec3(.86) / PI * (sunThrough(1.004, topSun) * smoothstep(-.03, .10, topSun) * max(topSun + .06, 0.) * relief + sky * 1.5) + vec3(.0016, .0026, .0050);
  lit = mix(lit, cloud, cover * .95);

  colour = lit * through * solid + light;
  float cloak = mix(1. - dot(through, vec3(.3333)), 1., solid);
  // A soft glow beyond the air, as a lens would give it.
  float off = max(b - 1., 0.), day = smoothstep(-.45, .75, dot(near / max(b, 1e-4), uSun));
  colour += vec3(.10, .25, .52) * (exp(-off * 17.) * .055 + exp(-off * 5.) * .022) * day * day * (1. - smoothstep(${(SHELL - 1).toFixed(2)} * .5, ${(SHELL - 1).toFixed(2)}, off)) * (1. - solid);
  gl_FragColor = vec4(colour * 6.3, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += (grain(gl_FragCoord.xy + 7.) - .5) / 255.;
  gl_FragColor = vec4(gl_FragColor.rgb * uFar, cloak * uFar);
}`

export class Earth {
  /** Local y is the pole and local x points at 0° N 0° E. */
  readonly spin = new T.Group()
  private ball: T.Mesh<T.SphereGeometry, T.ShaderMaterial>
  private guard: T.Mesh<T.SphereGeometry, T.MeshBasicMaterial>
  private eye = new T.Vector3()
  private turned = new T.Quaternion()
  constructor(light: boolean) {
    const u = (value: unknown) => ({ value })
    this.ball = new T.Mesh(new T.SphereGeometry(SHELL, 64, 40), new T.ShaderMaterial({
      side: T.BackSide, transparent: true, depthWrite: false, depthTest: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
      defines: { STEPS: light ? 9 : 13 },
      uniforms: {
        uEye: u(new T.Vector3(0, 0, 5)), uSun: u(new T.Vector3(1, 0, 0)), uDay: u(null), uNight: u(null), uClouds: u(null), uA: u(null), uB: u(null), uMean: u(null),
        uDayOn: u(0), uNightOn: u(0), uCloudsOn: u(0), uMonthOn: u(0), uMeanOn: u(0), uMonth: u(0), uSeason: u(1), uDrift: u(0), uCloudy: u(1), uFar: u(1),
      },
      vertexShader: 'varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: FRAGMENT,
    }))
    // Nothing to see, but it hides whatever passes behind the Earth.
    this.guard = new T.Mesh(new T.SphereGeometry(.997, 96, 60), new T.MeshBasicMaterial({ colorWrite: false }))
    this.ball.renderOrder = 1; this.guard.renderOrder = 0; this.ball.frustumCulled = false
    this.spin.add(this.guard, this.ball)
  }
  get uniforms() { return this.ball.material.uniforms }
  /** `when` counts months from the middle of January: 0 to 12. `swingOfYear` is 1 for real seasons and 0 for none. */
  update(camera: T.Camera, sun: T.Vector3, pictures: Pictures, when: number, swingOfYear: number, delta: number) {
    const u = this.uniforms
    this.spin.updateWorldMatrix(true, false)
    u.uEye.value.copy(this.spin.worldToLocal(this.eye.copy(camera.position)))
    u.uSun.value.copy(sun).applyQuaternion(this.spin.getWorldQuaternion(this.turned).invert())
    u.uSeason.value = swingOfYear; u.uMonth.value = when - Math.floor(when)
    const ease = (key: string, rate = 1.6) => { u[key].value = Math.min(1, u[key].value + delta * rate) }
    const wear = (map: string, on: string, url: string, data = false) => { const t = pictures.get(url, data); if (t) { u[map].value = t; ease(on) } }
    const first = Math.floor(when) % 12, a = pictures.get(monthFile(first + 1)), b = pictures.get(monthFile((first + 1) % 12 + 1))
    // Until the next month has arrived, the last one stays on.
    if (a) u.uA.value = a; else if (b) u.uA.value = b
    if (b) u.uB.value = b; else if (a) u.uB.value = a
    if (u.uA.value && u.uB.value) ease('uMonthOn')
    wear('uDay', 'uDayOn', FILES.day)
    if (u.uDay.value && u.uA.value) { wear('uClouds', 'uCloudsOn', FILES.clouds, true); wear('uNight', 'uNightOn', FILES.night) }
    if (swingOfYear < 1) wear('uMean', 'uMeanOn', monthFile(0))
  }
  get ready() { return this.uniforms.uMonthOn.value > .5 && this.uniforms.uDayOn.value > .5 }
  dispose() { this.ball.geometry.dispose(); this.ball.material.dispose(); this.guard.geometry.dispose(); this.guard.material.dispose() }
}
