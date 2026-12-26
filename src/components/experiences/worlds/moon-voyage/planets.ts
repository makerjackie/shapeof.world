/** The Earth with its air, clouds and sea, the Moon, the Sun and the stars, all at their true size and place. */
import * as T from 'three'
import { Fill, over } from './stage'

export type Bodies = {
  /** From the eye to the middle of the body, in kilometres. */
  earth: T.Vector3
  moon: T.Vector3
  /** Toward the Sun. */
  sun: T.Vector3
  /** Turns a direction into the body's own axes: longitude 0 on the equator is x, the north pole is z. */
  earthTurn: T.Matrix3
  moonTurn: T.Matrix3
}
export const newBodies = (): Bodies => ({ earth: new T.Vector3(0, 0, -1e7), moon: new T.Vector3(0, 0, 1e7), sun: new T.Vector3(1, 0, 0), earthTurn: new T.Matrix3(), moonTurn: new T.Matrix3() })

export const lookGlsl = /* glsl */`
uniform vec3 uRight, uOver, uAhead; uniform vec4 uLens;
vec3 rayAt(vec2 at) { vec2 q = at * 2. - 1.; return normalize(uAhead + uRight * (q.x - uLens.z) * uLens.x + uOver * (q.y - uLens.w) * uLens.y); }`
export const lookUniforms = () => ({ uRight: { value: new T.Vector3() }, uOver: { value: new T.Vector3() }, uAhead: { value: new T.Vector3() }, uLens: { value: new T.Vector4() } })
/** `shift` moves the middle of the picture, in half pictures. */
export function setLook(u: ReturnType<typeof lookUniforms>, camera: T.PerspectiveCamera, shift: T.Vector2) {
  const e = camera.matrixWorld.elements, t = Math.tan((camera.fov * Math.PI) / 360)
  u.uRight.value.set(e[0], e[1], e[2]); u.uOver.value.set(e[4], e[5], e[6]); u.uAhead.value.set(-e[8], -e[9], -e[10]); u.uLens.value.set(t * camera.aspect, t, shift.x, shift.y)
}

const noise = /* glsl */`
float hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float wave(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash2(i), hash2(i + vec2(1., 0.)), f.x), mix(hash2(i + vec2(0., 1.)), hash2(i + vec2(1.)), f.x), f.y); }`

const shader = (steps: number) => /* glsl */`
precision highp float;
varying vec2 vUv; ${lookGlsl} ${noise}
uniform vec3 uEarth, uMoon, uSun; uniform mat3 uEarthTurn, uMoonTurn; uniform sampler2D uDay, uNight, uClouds, uPatch, uMoonMap, uMoonShape, uPits; uniform float uHasPits, uAirglow; uniform vec4 uBox; uniform float uPatchOn, uCorona, uGround, uNightGain, uMoonGain, uCloudTurn, uAir;
const float PI = 3.14159265, RE = 6371., AIR = 100., RM = 1737.4;
const vec3 BLUE = vec3(5.6e-3, 13.2e-3, 32.4e-3), OZONE = vec3(.75e-3, 2.1e-3, .1e-3); const float DUST = 3.4e-3;
/** Entry and exit of a ball around c. */
vec2 ball(vec3 c, vec3 d, float r) { float b = dot(c, d); vec3 q = c - b * d; float h = r * r - dot(q, q); if (h < 0.) return vec2(1e9, -1e9); h = sqrt(h); return vec2(b - h, b + h); }
/** How much more air there is along a slanted line than straight up (Schueler 2012). */
float distanceInLayer(vec2 hits, float a, float b) {
  return max(0.,min(hits.y,b)-max(hits.x,a));
}
float slant(float x, float up) { float c = sqrt(1.5708 * x); if (up >= 0.) return c / ((c - 1.) * up + 1.); float s = sqrt(max(0., 1. - up * up)); return 2. * exp(min(x - x * s, 60.)) * sqrt(1.5708 * x * s) - c / ((c - 1.) * -up + 1.); }
vec3 sunlight(float r, float up) { float h = max(r - RE, 0.); return exp(-(BLUE + OZONE) * 8. * exp(-h / 8.) * slant(r / 8., up) - DUST * 1.1 * 1.4 * exp(-h / 1.4) * slant(r / 1.4, up)); }
vec2 onMap(vec3 g) { return vec2(atan(g.y, g.x) / (2. * PI) + .5, asin(clamp(g.z, -1., 1.)) / PI + .5); }
/** How far one pixel reaches on the map. */
vec4 reach(vec3 g, vec3 gx, vec3 gy) { float r = max(dot(g.xy, g.xy), 1e-5), z = sqrt(r); return vec4((g.x * gx.y - g.y * gx.x) / r / (2. * PI), gx.z / z / PI, (g.x * gy.y - g.y * gy.x) / r / (2. * PI), gy.z / z / PI); }
vec4 mapped(sampler2D map, vec2 uv, vec3 g, vec3 gx, vec3 gy) { vec4 k = reach(g, gx, gy); return textureGrad(map, uv, k.xy, k.zw); }
/** Slopes of the Moon toward east and south. The picture holds two maps: east in its upper half, south in its lower half. */
float steep(float s) { s = s * 2. - 1.; return sign(s) * pow(abs(s), 1.43) * .5; }
vec2 slopes(vec2 uv, vec3 g, vec3 gx, vec3 gy) {
  vec4 k = reach(g, gx, gy) * vec4(1., .5, 1., .5); float rim = clamp(max(abs(k.y), abs(k.w)), .001, .1), y = clamp(uv.y * .5, rim, .5 - rim);
  return vec2(steep(textureGrad(uMoonShape, vec2(uv.x, y + .5), k.xy, k.zw).r), steep(textureGrad(uMoonShape, vec2(uv.x, y), k.xy, k.zw).r));
}
vec3 paint(vec3 c) { return c * c * (c * .3 + .7); }
void main() {
  vec3 d = rayAt(vUv), c = vec3(0.); float alpha = 0., toSun = dot(d, uSun);
  // The Sun: a small disc, and its corona when the Moon covers it.
  float away = acos(clamp(toSun, -1., 1.)) * 57.29578 / .2667;
  vec2 hm = ball(uMoon, d, RM); bool onMoon = hm.x < 1e8 && hm.x > 0.;
  vec2 he = ball(uEarth, d, RE); bool onEarth = he.x < 1e8 && he.x > 0. && (!onMoon || he.x < hm.x); if (onEarth) onMoon = false;
  if (!onMoon && !onEarth) {
    c += vec3(1., .95, .88) * smoothstep(1.02, .97, away) * 900.;
    if (uCorona > 0. && away < 40.) {
      vec3 side = normalize(d - uSun * toSun), a = normalize(cross(uSun, vec3(0., 0., 1.))), b = cross(uSun, a); float t = atan(dot(side, b), dot(side, a)), x = max(away, 1.);
      float ray = .55 + .45 * wave(vec2(t * 3. + 7., x * .12)) + .5 * pow(wave(vec2(t * 9., x * .05 + 3.)), 3.) + .6 * pow(abs(cos(t - .4)), 6.);
      c += vec3(.95, .97, 1.) * uCorona * (3.2 / pow(x, 3.2) + .16 / pow(x, 1.55) * ray) * smoothstep(40., 12., away);
    }
  }
  // The Moon seen from far away.
  if (hm.x < 1e8) {
    vec3 n = normalize(d * hm.x - uMoon), g = uMoonTurn * n, gx = dFdx(g), gy = dFdy(g);
    if (onMoon && uGround < .5) {
      vec2 uv = onMap(g); vec3 map = paint(mapped(uMoonMap, uv, g, gx, gy).rgb); vec2 bend = slopes(uv, g, gx, gy);
      // Below the resolution of the global mosaic, layer the same seeded
      // crater field as the landing site. Gradients are in surface space,
      // so the relief remains attached to the Moon as the camera moves.
      if (uHasPits > .5 && hm.x < 1400.) {
        vec4 dk = reach(g,gx,gy)*vec4(97.,-48.5,97.,-48.5);
        vec2 a = (uv-.5)*vec2(97.,-48.5);
        mat2 spin = mat2(.8,.6,-.6,.8);
        vec3 sea = textureGrad(uPits,spin*a*.166-.18,spin*dk.xy*.166,spin*dk.zw*.166).rgb;
        vec3 one = textureGrad(uPits,a,dk.xy,dk.zw).rgb;
        vec3 two = textureGrad(uPits,spin*a*3.62+.31,spin*dk.xy*3.62,spin*dk.zw*3.62).rgb;
        vec3 three = textureGrad(uPits,a*12.8-.43,dk.xy*12.8,dk.zw*12.8).rgb;
        float w = .56 * (1.-smoothstep(460.,1400.,hm.x)) * (1.-smoothstep(.68,.89,abs(g.z)));
        vec2 lean = ((sea.rg-.5)*spin*.74 + (one.rg-.5) + (two.rg-.5)*spin*.88 + (three.rg-.5)*.76);
        bend -= lean*vec2(1.,-1.)*w;
        map *= 1.+(sea.b+one.b+two.b+three.b-2.)*.94*w;
      }
      vec3 east = normalize(vec3(-g.y, g.x, 1e-6)), north = cross(g, east), m = normalize(g - (east * bend.x - north * bend.y) * 2.2), s = uMoonTurn * uSun, v = uMoonTurn * -d;
      float sun = max(dot(m, s), 0.) * smoothstep(-.02, .05, dot(g, s)), eye = max(dot(g, v), .03); vec3 toEarth = normalize(uMoonTurn * (uEarth - uMoon));
      float shine = max(dot(m, toEarth), 0.) * smoothstep(-.02, .05, dot(g, toEarth));
      c = map * (vec3(1., .97, .92) * 2.1 * sun / (sun + eye + .06) * uMoonGain + vec3(.62, .8, 1.) * uCorona * .115 * shine / (shine + eye + .1) * 2.); alpha = 1.;
    }
  }
  // The Earth: ground, sea and clouds, then the air in front of them.
  vec2 air = ball(uEarth, d, RE + AIR); float near = max(air.x, 0.), far = air.y;
  if (far > near && !(onMoon && hm.x < near)) {
    vec3 behind = c, eye = -uEarth;
    if (he.x < 1e8) {
      vec3 n = normalize(d * he.x - uEarth), g = uEarthTurn * n, gx = dFdx(g), gy = dFdy(g);
      if (onEarth) {
        far = he.x; vec2 uv = onMap(g); vec3 ground = paint(mapped(uDay, uv, g, gx, gy).rgb); float up = dot(n, uSun), cover, lift = 0.;
        vec2 cv = uv + vec2(uCloudTurn, 0.); cover = mapped(uClouds, cv, g, gx, gy).r;
        vec3 east = normalize(vec3(-g.y, g.x, 1e-6)), north = cross(g, east), s = uEarthTurn * uSun; vec2 across = vec2(dot(s, east) / max(length(g.xy), .05) / (2. * PI), dot(s, north) / PI);
        float shade = mapped(uClouds, cv + across * .0016 / max(up, .25), g, gx, gy).r, sea = smoothstep(.012, .0, ground.r - ground.b * .55) * smoothstep(.16, .03, ground.g);
        // Finer lumps than the map holds, only where there is some cloud.
        float close = smoothstep(9000., 900., he.x); vec2 q = g.xy / (1. + abs(g.z)) * 900.;
        if (close > 0.) { float lump = wave(q) * .5 + wave(q * 2.3 + 4.) * .3 + wave(q * 5.1) * .2; cover = clamp(cover + (lump - .5) * 1.1 * close * smoothstep(.02, .3, cover) * smoothstep(1., .55, cover), 0., 1.); }
        cover = smoothstep(.04, .95, cover); vec3 light = sunlight(RE + 2., up);
        if (uPatchOn > 0.) {
          vec2 at = vec2((uv.x * 360. - 180. - uBox.x) * uBox.z, (uv.y * 180. - 90. - uBox.y) * uBox.w), in_ = smoothstep(vec2(0.), vec2(.1), at) * smoothstep(vec2(1.), vec2(.9), at); float here = in_.x * in_.y * uPatchOn;
          if (here > 0.) {
            vec2 px = dFdx(at), py = dFdy(at); if (abs(px.x) > .5) px = vec2(.001); if (abs(py.x) > .5) py = vec2(.001);
            vec3 photo = textureGrad(uPatch, at, px, py).rgb; float white = smoothstep(.26, .8, min(photo.r, photo.b)), grey = dot(photo, vec3(.3, .6, .1));
            vec3 lit = paint(photo) * 1.18; float toward = textureGrad(uPatch, at + across * vec2(360. * uBox.z, 180. * uBox.w) * .00022, px, py).g;
            // The photograph was taken with the Sun higher; turn its own bumps toward the Sun of this day.
            lit *= 1. + (grey - toward) * 1.6 * white; float wet = smoothstep(.03, -.02, photo.r - photo.b) * (1. - white);
            ground = mix(ground, lit, here); cover = mix(cover, 0., here); shade = mix(shade, 0., here); sea = mix(sea, wet, here);
          }
        }
        ground *= 1. - .55 * smoothstep(.1, .9, shade); float day = max(up, 0.);
        vec3 look = -d, h = normalize(look + uSun); float nh = max(dot(n, h), 0.), rough = .085, k = nh * nh * (rough - 1.) + 1., shine = rough / (PI * k * k) * (.02 + .98 * pow(1. - clamp(dot(look, h), 0., 1.), 5.)) / (4. * max(max(dot(n, look), day), .06));
        vec3 skylight = vec3(.05, .09, .16) * smoothstep(-.12, .25, up);
        vec3 land = ground * (light * day * 1.55 + skylight * 1.6) + sea * light * day * min(shine, 3.) * (1. - cover) * 1.3;
        float puff = .82 + .5 * (cover - shade); vec3 cloud = vec3(.98) * (light * (day * .9 + .1 * smoothstep(-.02, .2, up)) * 1.28 * puff + skylight * 1.3);
        c = mix(land, cloud, cover); float dark = smoothstep(.06, -.12, up);
        vec3 town = mapped(uNight, uv, g, gx, gy).rgb; c += vec3(1., .72, .42) * pow(max(town.r - .06, 0.) * 1.1, 1.7) * 3.4 * dark * (1. - cover * .8) * uNightGain + vec3(.0012, .002, .0042) * dark * (1. + cover * 3.);
        alpha = 1.; behind = c;
      }
    }
    // Light scattered by the air, sampled where the air is thickest.
    float mid = clamp(dot(uEarth, d), near, far); vec3 sum = vec3(0.), haze = vec3(0.), thick = vec3(0.); float angle = toSun, before = onEarth ? near : near;
    float rayleigh = .0597 * (1. + angle * angle), g2 = .5776, mie = .1194 * (1. - g2) * (1. + angle * angle) / ((2. + g2) * pow(1. + g2 - 1.52 * angle, 1.5));
    for (int i = 0; i < ${steps}; i++) {
      float u = float(i + 1) / float(${steps}), t; if (onEarth) t = far - (far - near) * (1. - u) * (1. - u); else { float w = u * 2. - 1.; t = w < 0. ? mid - (mid - near) * w * w : mid + (far - mid) * w * w; }
      float len = t - before; vec3 p = eye + d * (before + len * .5); before = t; if (len <= 0.) continue;
      float r = length(p), h = max(r - RE, 0.), a = exp(-h / 8.) * len, b = exp(-h / 1.4) * len, o = exp(-abs(h - 24.) / 9.) * len;
      vec3 step_ = BLUE * a + DUST * 1.1 * b + OZONE * o; vec3 lost = exp(-thick - step_ * .5) * sunlight(r, dot(p, uSun) / r); sum += lost * a; haze += lost * b; thick += step_;
    }
    vec3 glow = (sum * BLUE * rayleigh + haze * DUST * mie) * uAir;
    // Light bounced a second time keeps the lit edge from going too dark.
    glow += sum * BLUE * .02 * uAir; vec3 through = exp(-thick);
    if (uAirglow > 0.) {
      // Weak nightglow is visible for a long path along the limb. Take
      // differences of chord lengths instead of a narrow, aliased stripe.
      vec3 tip = normalize(eye + d * mid);
      float dark = 1. - smoothstep(-.16,.04,dot(tip,uSun));
      float upper = distanceInLayer(ball(uEarth,d,RE+99.),near,far);
      float lower = distanceInLayer(ball(uEarth,d,RE+89.),near,far);
      float low = distanceInLayer(ball(uEarth,d,RE+80.),near,far);
      vec3 emission = vec3(.024,.068,.049)*(upper-lower) + vec3(.065,.029,.013)*(lower-low);
      glow += uAirglow * dark * (.61 + .54*wave(tip.xy*67.)) * emission/705.;
    }
    c = behind * through + glow; alpha = max(alpha, 1. - dot(through, vec3(.333)));
  }
  gl_FragColor = vec4(c, alpha);
}`

export const PICTURES = { day: '/assets/solar-system/earth-bmng-4k.webp', night: '/assets/solar-system/earth-night.webp', moon: '/assets/solar-system/v2/moon-3k.webp', shape: '/assets/solar-system/v2/moon-normal.webp', stars: '/assets/solar-system/v2/stars.bin' }

export class Planets {
  readonly uniforms = {
    ...lookUniforms(), uEarth: { value: new T.Vector3() }, uMoon: { value: new T.Vector3() }, uSun: { value: new T.Vector3() }, uEarthTurn: { value: new T.Matrix3() }, uMoonTurn: { value: new T.Matrix3() },
    uDay: { value: null as T.Texture | null }, uNight: { value: null as T.Texture | null }, uClouds: { value: null as T.Texture | null }, uPatch: { value: null as T.Texture | null }, uMoonMap: { value: null as T.Texture | null }, uMoonShape: { value: null as T.Texture | null },
    uPits: { value: null as T.Texture | null }, uAirglow: { value: 0 }, uHasPits: { value: 0 },
    uBox: { value: new T.Vector4(0, 0, 1, 1) }, uPatchOn: { value: 0 }, uCorona: { value: 0 }, uGround: { value: 0 }, uNightGain: { value: 1 }, uMoonGain: { value: 1 }, uCloudTurn: { value: 0 }, uAir: { value: 9 },
  }
  /** How bright the stars are drawn. Beside sunlit things a camera hardly sees any. */
  starlight = 0
  private fill: Fill
  private stars: T.Points | null = null
  private starScene = new T.Scene()
  constructor(light: boolean) {
    const blank = (r: number, g: number, b: number) => { const t = new T.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t }, u = this.uniforms
    u.uDay.value = blank(12, 34, 70); u.uNight.value = blank(0, 0, 0); u.uClouds.value = blank(20, 20, 20); u.uPatch.value = blank(12, 34, 70); u.uMoonMap.value = blank(140, 136, 130); u.uMoonShape.value = blank(128, 128, 255)
    this.fill = new Fill(shader(light ? 9 : 14), u, over)
  }
  compile(gl: T.WebGLRenderer) { this.fill.compile(gl) }
  picture(slot: 'uDay' | 'uNight' | 'uClouds' | 'uPatch' | 'uMoonMap' | 'uMoonShape', map: T.Texture) {
    map.colorSpace = T.NoColorSpace; map.wrapS = slot === 'uPatch' ? T.ClampToEdgeWrapping : T.RepeatWrapping; map.anisotropy = 8; map.minFilter = T.LinearMipmapLinearFilter; map.generateMipmaps = true; this.uniforms[slot].value = map
  }
  /** Six bytes a star: right ascension, declination, brightness, colour (Yale Bright Star Catalogue). */
  plant(data: Uint8Array) {
    const n = Math.floor(data.length / 6), at = new Float32Array(n * 3), look = new Float32Array(n * 2)
    for (let i = 0; i < n; i++) {
      const o = i * 6, ra = ((data[o] * 256 + data[o + 1]) / 65535) * 2 * Math.PI, dec = ((data[o + 2] * 256 + data[o + 3]) / 65535 - 0.5) * Math.PI
      at.set([Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)], i * 3); look.set([T.MathUtils.clamp(1 - ((data[o + 4] / 255) * 7.5) / 8, 0, 1), T.MathUtils.clamp(((data[o + 5] / 255) * 2.4 - 0.2) / 1.8, 0, 1)], i * 2)
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(at, 3)); g.setAttribute('aLook', new T.BufferAttribute(look, 2))
    const m = new T.ShaderMaterial({ uniforms: { uStarlight: { value: 1 }, uSize: { value: 2 } }, transparent: true, depthTest: false, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: `attribute vec2 aLook; uniform float uStarlight, uSize; varying vec3 vLight; void main() { vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position * 100., 1.); gl_Position = p; float b = pow(aLook.x, 2.1) * 2.2; gl_PointSize = uSize * (1. + 1.6 * b); vLight = mix(vec3(.72, .82, 1.), vec3(1., .82, .62), aLook.y) * b * uStarlight; }`,
      fragmentShader: `varying vec3 vLight; void main() { float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vLight * exp(-r * r * 3.5), 1.); }` })
    this.stars = new T.Points(g, m); this.stars.frustumCulled = false; this.starScene.add(this.stars)
  }
  draw(gl: T.WebGLRenderer, camera: T.PerspectiveCamera, shift: T.Vector2, b: Bodies) {
    const u = this.uniforms; setLook(u, camera, shift)
    u.uEarth.value.copy(b.earth); u.uMoon.value.copy(b.moon); u.uSun.value.copy(b.sun); u.uEarthTurn.value.copy(b.earthTurn); u.uMoonTurn.value.copy(b.moonTurn)
    if (this.stars && this.starlight > 0) { const m = this.stars.material as T.ShaderMaterial; m.uniforms.uStarlight.value = this.starlight; m.uniforms.uSize.value = 1.8 * gl.getPixelRatio(); gl.render(this.starScene, camera) }
    this.fill.draw(gl)
  }
  dispose() { this.fill.dispose(); for (const slot of ['uDay', 'uNight', 'uClouds', 'uPatch', 'uMoonMap', 'uMoonShape'] as const) this.uniforms[slot].value?.dispose(); this.stars?.geometry.dispose(); (this.stars?.material as T.Material | undefined)?.dispose() }
}
