/**
 * How each surface takes the light. Everything is worked out as seen from the
 * camera, so the numbers stay small and exact however far the planets are.
 */
import * as T from 'three'
import { BODIES, type BodyId } from './bodies'

/** Saturn's rings in km, inner edge and outer edge of the picture strip. */
export const RING_KM = [74000, 141000] as const
/** Uranus: thin dark rings; the outermost, epsilon, is the widest. Radius in km, width in km, opacity. */
const URANUS_RINGS = [[41837, 40, .35], [42234, 40, .35], [42571, 40, .35], [44718, 60, .45], [45661, 70, .45], [47176, 40, .3], [47627, 45, .4], [48300, 55, .45], [51149, 160, .9]] as const
export const URANUS_KM = [41000, 52000] as const

// Coarse bands from our 74000–141000 km strip. Both the visible rings and
// their shadow use this profile until the two Cassini maps finish streaming.
const RING_PROFILE = /* glsl */`
float ringOpacity(float u, float w) {
  float b = smoothstep(.254 - w, .254 + w, u);
  float gap = smoothstep(.65 - w, .65 + w, u) - smoothstep(.70 - w, .70 + w, u);
  float a = smoothstep(.70 - w, .70 + w, u);
  float tau = mix(.35 * smoothstep(0., .18, u), .96, b) - .68 * gap - .16 * a;
  tau *= 1. - smoothstep(.941 - w, .941 + w, u);
  return clamp(tau, 0., .96);
}
`

const NOISE = /* glsl */`
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
`
const VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vUv; varying vec3 vN, vLocal, vView, vEast, vNorth;
void main() {
  vUv = vec2(uv.x, 1. - uv.y); vLocal = position;
  vN = normalMatrix * normal;
  vEast = normalMatrix * vec3(position.z, 0., -position.x);
  vNorth = normalMatrix * cross(position, vec3(position.z, 0., -position.x));
  vec4 mv = modelViewMatrix * vec4(position, 1.);
  vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`
const FINISH = /* glsl */`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`

export type SurfaceUniforms = {
  uMap: T.IUniform<T.Texture | null>; uReady: T.IUniform<number>; uTone: T.IUniform<T.Color>
  uSun: T.IUniform<T.Vector3>; uSunLocal: T.IUniform<T.Vector3>; uTime: T.IUniform<number>
  uAir: T.IUniform<T.Vector4>; uLight: T.IUniform<number>; uShadow: T.IUniform<T.Vector4>
  uRelief: T.IUniform<T.Texture | null>; uReliefReady: T.IUniform<number>
  uNight: T.IUniform<T.Texture | null>; uNightReady: T.IUniform<number>; uClouds: T.IUniform<T.Texture | null>; uCloudsReady: T.IUniform<number>
  uRing: T.IUniform<T.Texture | null>; uRingKm: T.IUniform<T.Vector3>; uMix: T.IUniform<number>
}

const SKINS: Record<string, string> = {
  map: /* glsl */`
    vec2 mapAt = vUv;
    #ifdef JOVIAN
      // Small, bounded differential motion of the jets. Do not smear the mapped Great Red Spot.
      float band = vLocal.y;
      float shear = sin(band * 59. + .58 * sin(band * 173.)) * .00165 + sin(band * 136.) * .00036;
      mapAt.x += shear * sin(uTime * .108) * smoothstep(.04, .38, abs(band + .34));
    #endif
    // Coarse, seamless preview. Lined up with the colour map, including
    // the Great Red Spot, so neither a slow first visit nor a retry blinks.
    vec3 base = uTone;
    #ifdef JOVIAN
      if (uReady < 1.) {
        float y = band + .009 * sin(vLocal.x * 21. + vLocal.z * 15. + 27. * band);
        vec2 deltaGRS = (mapAt - vec2(.367, .617)) * vec2(36., 45.);
        float storm = length(deltaGRS);
        y += .055 * exp(-sq(storm * .64));
        float tanBelt = .87 * exp(-sq((y - .196) * 8.6)) + .71 * exp(-sq((y + .231) * 9.3));
        base = mix(vec3(.59, .58, .54), vec3(.36, .20, .097), tanBelt);
        base = mix(base, vec3(.19, .16, .12), smoothstep(.4, .94, abs(y)));
        base *= 1. + .11 * sin(y * 49.) + .05 * sin(y * 139.);
        base = mix(base, vec3(.63, .27, .074), 1. - smoothstep(.46, 1.17, storm));
      }
    #endif
    #ifdef RINGED
      if (uReady < 1.) {
        float lat = abs(vLocal.y);
        base *= 1.15 - .43 * exp(-sq((lat - .29) * 12.)) - .38 * smoothstep(.49, 1., lat);
      }
    #endif
    vec3 albedo = mix(base, texture2D(uMap, mapAt).rgb, uReady);
    #ifdef JOVIAN
      float luminance = dot(albedo, vec3(.23, .66, .11));
      albedo = max(vec3(.001), mix(vec3(luminance), albedo, 1.10) * vec3(1.04, 1., .97));
    #endif
    #ifdef RINGED
      // Zonal average from OPAL, with subtle latitude ripples, and a stylised polar jet.
      float theta = atan(vLocal.z, vLocal.x);
      float y = vLocal.y + .0024 * sin(theta * 7. + vLocal.y * 53. + uTime * .1);
      float belts = sin(y * 130.) + .68 * sin(y * 328. + .46) + .3 * sin(y * 526.);
      float hex = length(vLocal.xz) * (1. + .032 * cos(6. * theta));
      albedo *= 1. + .031 * belts * (1. - smoothstep(.004, .025, fwidth(y)));
      albedo *= .89 * mix(vec3(1.03, 1., .965), vec3(.58, .72, .78), smoothstep(.65, .98, y));
      albedo *= 1. - .26 * (1. - smoothstep(.19, .23, hex)) * step(.5, y);
    #endif`,
  earth: /* glsl */`
    vec3 albedo = mix(uTone, texture2D(uMap, vUv).rgb, uReady);
    albedo = mix(vec3(dot(albedo, vec3(.3, .6, .1))), albedo, 1.12) * vec3(1.02, 1., .98);`,
  venus: /* glsl */`
    vec3 q = normalize(vLocal);
    float flow = .042 * sin(uTime * .075) * (1. - q.y * q.y);
    q.xz = mat2(cos(flow), -sin(flow), sin(flow), cos(flow)) * q.xz;
    q.y *= 2.3; q.xz *= .8;
    vec3 bend = vec3(fbm(q * 1.6 + 3.), 0., fbm(q * 1.6 + 9.)) - .5;
    float streak = fbm(vec3(q.x, q.y * 2.2, q.z) * 1.9 + bend * 2.4 + abs(vLocal.y) * vec3(1.4, 0., -.8));
    float filament = noise(vec3(q.xz * 10., q.y * 38.) + streak * 9.);
    vec3 cloud = mix(vec3(.65, .47, .24), vec3(.96, .86, .62), smoothstep(.19, .75, streak + .044 * filament));
    cloud += vec3(.064, .056, .043) * smoothstep(.67, .97, abs(vLocal.y));
    vec3 radar = texture2D(uMap, vUv).rgb * 1.15;
    // The clouds part where they are thinnest first.
    float open = smoothstep(0., .25, uMix * 1.3 * uReady - fbm(vLocal * 3.1) * .9 - .02 + uMix * uReady * .2);
    vec3 albedo = mix(cloud, radar, open);`,
  uranus: /* glsl */`
    float band = vLocal.y;
    vec3 albedo = mix(vec3(.36, .68, .76), vec3(.67, .88, .85), smoothstep(.35, .95, band));
    float wisps = fbm(vec3(vLocal.xz * 2.5, vLocal.y * 19.));
    albedo *= 1. + .026 * sin(band * 21. + .28 * wisps) + .042 * (wisps - .5);
    albedo += vec3(.08, .068, .06) * exp(-sq((band - .71) * 31.));`,
  neptune: /* glsl */`
    float lat = vLocal.y;
    float stir = fbm(vec3(vLocal.x * 2., lat * 9., vLocal.z * 2.));
    vec3 albedo = mix(vec3(.26, .50, .69), vec3(.36, .67, .82), .5 + .5 * sin(lat * 9. + stir * 2.6));
    albedo *= .93 + .14 * stir;
    albedo *= 1. - .16 * smoothstep(.55, .8, -lat);
    float dx = atan(vLocal.x, vLocal.z) - .29 + .04 * sin(uTime * .22);
    vec2 storm = vec2(dx, (lat + .34 + .05 * dx) * 2.4);
    storm.y += .017 * sin(dx * 24. + uTime * .22) + (stir - .5) * .052;
    // The vortex is broad, with a sharper southern edge and bright companion clouds.
    float vortex = dot(storm, storm);
    albedo *= 1. - .49 * (1. - smoothstep(.009, .055, vortex));
    albedo += vec3(.034, .056, .081) * exp(-sq((vortex - .053) * 40.));
    float wisp = fbm(vec3(vLocal.x * 5., lat * 34., vLocal.z * 5.) + stir);
    float nearStorm = exp(-sq(dx * 2.7));
    float where = exp(-sq((lat + .47) * 19.)) + .8 * exp(-sq((lat + .24) * 20.)) + .55 * exp(-sq((lat - .42) * 17.));
    where += 2.1 * nearStorm * exp(-sq((storm.y - .207) * 20.));
    where += 1.45 * nearStorm * exp(-sq((storm.y + .23) * 14.));
    albedo = mix(albedo, vec3(.95, .98, 1.), min(1., smoothstep(.51, .73, wisp) * where * .82));`,
  titan: /* glsl */`
    float latitude = vLocal.y;
    float high = fbm(vec3(vLocal.xz * 2., latitude * 26. + .013 * uTime)) - .47;
    vec3 albedo = mix(vec3(.82, .38, .091), vec3(.59, .292, .067), smoothstep(-.22, .42, latitude + .027 * high));
    albedo *= .97 + .064 * high + .03 * sin(latitude * 15. + .5 * high);
    albedo *= mix(vec3(1.), vec3(.61, .72, 1.04), smoothstep(.70, .97, latitude));
    albedo += vec3(.024, .02, .016) * exp(-sq((latitude - .72) * 24.));`,
}

export function surfaceMaterial(id: BodyId): T.ShaderMaterial {
  const body = BODIES[id], [air, , strength] = body.air ?? ['#000000', 0, 0], tint = new T.Color(air)
  const gas = !['map', 'earth'].includes(body.skin) || id === 'jupiter' || id === 'saturn'
  const uniforms: SurfaceUniforms = {
    uMap: { value: null }, uReady: { value: 0 }, uTone: { value: new T.Color(body.tone) },
    uSun: { value: new T.Vector3(1, 0, 0) }, uSunLocal: { value: new T.Vector3(1, 0, 0) }, uTime: { value: 0 },
    uAir: { value: new T.Vector4(tint.r, tint.g, tint.b, strength) }, uLight: { value: 1 }, uShadow: { value: new T.Vector4() },
    uRelief: { value: null }, uReliefReady: { value: 0 },
    uNight: { value: null }, uNightReady: { value: 0 }, uClouds: { value: null }, uCloudsReady: { value: 0 },
    uRing: { value: null }, uRingKm: { value: new T.Vector3(RING_KM[0] / body.km, RING_KM[1] / body.km, 0) }, uMix: { value: 0 },
  }
  return new T.ShaderMaterial({
    uniforms, vertexShader: VERTEX,
    defines: { [`SKIN_${body.skin.toUpperCase()}`]: 1, ...(gas ? { GAS: 1 } : {}), ...(id === 'jupiter' ? { JOVIAN: 1 } : {}), ...(body.relief ? { RELIEF: 1 } : {}), ...(id === 'saturn' ? { RINGED: 1 } : {}), ...(id === 'enceladus' ? { ICY: 1 } : {}) },
    fragmentShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uMap, uRelief, uNight, uClouds, uRing;
uniform float uReady, uReliefReady, uNightReady, uCloudsReady, uTime, uLight, uMix;
uniform vec3 uTone, uSun, uSunLocal, uRingKm; uniform vec4 uAir, uShadow;
varying vec2 vUv; varying vec3 vN, vLocal, vView, vEast, vNorth;
${body.skin === 'map' ? '' : NOISE}
${id === 'saturn' ? RING_PROFILE : ''}
float sq(float x) { return x * x; }
float slope(float s) { s = s * 2. - 1.; return sign(s) * pow(abs(s), 1.43) * .5; }
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN), v = normalize(vView), l = uSun;
  float mu = clamp(dot(n, v), 0., 1.), smoothSun = dot(n, l);
  ${SKINS[body.skin]}
  #ifdef RELIEF
    vec2 t = vec2(slope(texture2D(uRelief, vec2(vUv.x, clamp(vUv.y, .002, .998) * .5)).r), slope(texture2D(uRelief, vec2(vUv.x, clamp(vUv.y, .002, .998) * .5 + .5)).r));
    n = normalize(n - uReliefReady * 2.2 * (t.x * normalize(vEast) - t.y * normalize(vNorth)));
  #endif
  float mu0 = dot(n, l);
  #ifdef GAS
    // Light goes a little way into cloud before it comes back, which softens the evening line and darkens the edge.
    float day = pow(max((mu0 + .055) / 1.055, 0.), .89) * pow(max(mu, .015), .34);
    day *= 1. - .11 * (1. - smoothstep(.0, .48, mu));
  #else
    // Bare ground is as bright at the edge as in the middle: a full Moon looks flat.
    float day = max(mu0, 0.) * mix(1., 1.7 / (1. + 1.7 * (max(mu0, 0.) / (max(mu0, 0.) + mu + .05))), .55);
    day *= smoothstep(-.02, .05, smoothSun);
  #endif
  float shade = 1.;
  #ifdef JOVIAN
    // Project a Galilean moon along the incident light ray in the spinning body's coordinates.
    vec3 p = vLocal * vec3(1., .93513, 1.), delta = uShadow.xyz - p;
    float closest = length(delta - uSunLocal * dot(delta, uSunLocal));
    float feather = max(.0038, fwidth(closest) * .7);
    float core = 1. - smoothstep(uShadow.w - feather, uShadow.w + feather, closest);
    shade *= 1. - .94 * core * step(.0001, uShadow.w) * step(0., dot(delta, uSunLocal));
  #endif
  #ifdef RINGED
    // The rings throw their own shadow, thin where they are thin.
    vec3 p = vLocal * vec3(1., 1. - ${body.flat.toFixed(5)}, 1.), s = uSunLocal;
    float k = -p.y / (abs(s.y) < 1e-4 ? 1e-4 : s.y);
    if (k > 0.) {
      float r = length((p + s * k).xz), u = (r - uRingKm.x) / (uRingKm.y - uRingKm.x);
      if (u > 0. && u < 1.) {
        float tau = textureLod(uRing, vec2(u, .5), 1.9).a;
        if (uRingKm.z < 1.) tau = mix(ringOpacity(u, .009), tau, uRingKm.z);
        shade = .075 + .925 * pow(1. - tau, .78 / max(.24, abs(s.y)));
      }
    }
  #endif
  #ifdef SKIN_EARTH
    vec2 drift = vec2(vUv.x - uTime * .0006, vUv.y);
    float cloud = smoothstep(.032, .84, texture2D(uClouds, drift).r) * uCloudsReady;
    vec2 away = vec2(dot(l, normalize(vEast)), -dot(l, normalize(vNorth))) * .0035;
    float under = smoothstep(.1, .9, texture2D(uClouds, drift + away).r) * uCloudsReady;
    float sea = smoothstep(.01, .06, albedo.b - max(albedo.r, albedo.g)) * uReady;
    float path = pow(1. - mu, 2.);
    vec3 colour = albedo * day * 2.03 * (1. - .54 * under);
    colour = mix(colour, vec3(.11, .26, .48) * day, path * .49);
    vec3 h = normalize(l + v);
    float glint = pow(max(dot(n, h), 0.), 60.) * .55 + pow(max(dot(n, h), 0.), 9.) * .10;
    colour += vec3(1., .93, .82) * glint * sea * smoothstep(0., .2, smoothSun) * (1. - cloud);
    colour = mix(colour, vec3(1.02, 1., .98) * (day * 2.05), cloud * .93);
    float dusk = exp(-sq((smoothSun - .03) * 9.));
    colour *= mix(vec3(1.), vec3(1.25, .82, .58), dusk * .55);
    colour += vec3(.065, .024, .009) * dusk * (.2 + path * .8);
    vec3 lamps = texture2D(uNight, vUv).rgb;
    float lamp = max(lamps.r - .034, 0.);
    colour += vec3(1., .69, .34) * pow(lamp, 1.2) * 5.75 * (1. - smoothstep(-.16, .0, smoothSun)) * uNightReady * (1. - cloud * .75);
    colour += albedo * vec3(.035, .051, .081) + vec3(.002, .004, .009) * (.84 + cloud * .92);
    float pools = textureLod(uNight, vUv, 2.4).r;
    colour += vec3(.36, .15, .044) * smoothstep(.024, .50, pools) * (1. - smoothstep(-.15, .0, smoothSun)) * uNightReady;
  #else
    vec3 colour = albedo * day * shade * ${body.skin === 'map' ? (gas ? '1.66' : '1.96') : '1.27'};
    #ifdef ICY
      // Faint indirect light reflected by Saturn.
      colour += albedo * vec3(.012, .011, .010) * (.18 + .82 * mu);
    #endif
    #ifdef GAS
      colour *= mix(vec3(1.), vec3(1.2, .86, .66), .32 * exp(-sq(mu0 * 6.)));
    #endif
  #endif
  // Looking along the edge there is more air to see.
  float rim = pow(1. - mu, 3.75) * uAir.w * smoothstep(-.12, .35, smoothSun) * mix(1., shade, .7);
  colour = mix(colour, uAir.rgb * 1.1, clamp(rim * .64, 0., .74));
  // A slight floor avoids a hole punched through the sky on the night side.
  colour += vec3(.00045, .0006, .001) * (1. - smoothstep(-.4, .04, smoothSun));
  gl_FragColor = vec4(max(colour, vec3(0.)) * uLight, 1.);
  ${FINISH}
}`,
  })
}

/** The glow above the edge. Drawn on a slightly larger ball, from how close each line of sight passes. */
export function airMaterial(id: BodyId): T.ShaderMaterial | null {
  const { air } = BODIES[id]
  if (!air) return null
  const [colour, thick, strength] = air
  return new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.BackSide,
    defines: { [`AIR_${id.toUpperCase()}`]: 1 },
    uniforms: { uSunLocal: { value: new T.Vector3(1, 0, 0) }, uEyeLocal: { value: new T.Vector3(0, 0, 9) }, uColour: { value: new T.Color(colour) }, uThick: { value: thick }, uStrength: { value: strength }, uShell: { value: shellOf(thick) } },
    vertexShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vAt;
void main() {
  vAt = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  #include <logdepthbuf_vertex>
}`,
    fragmentShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uSunLocal, uEyeLocal, uColour; uniform float uThick, uStrength, uShell;
varying vec3 vAt;
void main() {
  #include <logdepthbuf_fragment>
  // Measured in the planet's own flattened space, where it is a perfect ball of radius 1 / uShell.
  vec3 d = normalize(vAt - uEyeLocal), near = vAt - d * dot(vAt, d);
  float b = length(near) * uShell, h = max(b - 1., 0.) / uThick;
  float edge = 1. - smoothstep(1. + (uShell - 1.) * .55, uShell, b);
  vec3 up = near / max(length(near), 1e-5);
  float angle = dot(up, uSunLocal), lit = smoothstep(-.24, .48, angle);
  float through = pow(max(dot(d, uSunLocal), 0.), 10.);
  float glow = exp(-h * 1.75) * edge * (lit * .48 + through * 1.6 * smoothstep(-.85, .18, angle));
  vec3 light = uColour * glow;
  #ifdef AIR_EARTH
    light *= mix(vec3(1.36, 1.24, 1.08), vec3(.47, .77, 1.15), smoothstep(.1, 1.1, h));
    light += vec3(1., .25, .035) * .34 * exp(-h * 5. - angle * angle * 76.);
  #endif
  #ifdef AIR_TITAN
    // Forward scattering also lights the far limb during solar occultation.
    float opposite = smoothstep(.78, .997, -dot(normalize(uEyeLocal), uSunLocal));
    float back = opposite * pow(max(dot(d, uSunLocal), 0.), 19.);
    float hood = smoothstep(.60, .98, up.y);
    float layer = (h - 1.53 - .24 * hood) / max(.132, fwidth(h));
    float blue = exp(-layer * layer);
    float stratum = exp(-pow(abs((h - .63 - .08 * hood) * 4.9), 2.));
    vec3 tint = mix(vec3(.95, .34, .064), vec3(.24, .42, .95), smoothstep(.09, 1.2, h));
    light = tint * exp(-h * 2.4) * (.46 * lit + 3.9 * back) * edge;
    light += vec3(.081, .121, .204) * (.85 * blue + .64 * stratum) * (.38 * lit + 2.36 * back);
  #endif
  gl_FragColor = vec4(light * uStrength, 1.);
  ${FINISH}
}`,
  })
}
export const shellOf = (thick: number) => 1 + thick * 5

export function ringMaterial(id: 'saturn' | 'uranus'): T.ShaderMaterial {
  const { km, flat } = BODIES[id], [from, to] = id === 'saturn' ? RING_KM : URANUS_KM
  return new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true,
    defines: { [`RINGS_${id.toUpperCase()}`]: 1 },
    uniforms: { uLit: { value: null }, uUnlit: { value: null }, uReady: { value: 0 }, uSunLocal: { value: new T.Vector3(1, .2, 0) }, uEyeLocal: { value: new T.Vector3(0, 1, 0) }, uKm: { value: new T.Vector2(from / km, to / km) }, uSquash: { value: 1 / (1 - flat) }, uShow: { value: 1 } },
    vertexShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vLocal;
void main() {
  vLocal = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.);
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`,
    fragmentShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uLit, uUnlit; uniform float uReady, uSquash, uShow; uniform vec3 uSunLocal, uEyeLocal; uniform vec2 uKm;
varying vec3 vLocal;
${id === 'saturn' ? RING_PROFILE : ''}
void main() {
  #include <logdepthbuf_fragment>
  float r = length(vLocal.xz), u = (r - uKm.x) / (uKm.y - uKm.x);
  if (u < 0. || u > 1.) discard;
  // A ring seen nearly edge-on can cross many Cassini pixels in a screen pixel.
  // One-dimensional gradients avoid the crawling spokes of an unfiltered strip.
  float footprint = max(fwidth(u) * .56, .00001);
  vec2 gx = vec2(footprint, 0.), gy = vec2(0., 0.);
  vec4 lit = textureGrad(uLit, vec2(u, .5), gx, gy);
  vec3 unlit = textureGrad(uUnlit, vec2(u, .5), gx, gy).rgb;
  #ifdef RINGS_SATURN
    if (uReady < 1.) {
      float tau = ringOpacity(u, min(.055, footprint + .002));
      float stripe = .037 * sin(u * 488.) * (1. - smoothstep(.001, .009, footprint));
      vec3 broad = vec3(.70, .50, .33) * (.32 + .72 * tau + stripe - .28 * step(.7, u));
      lit = mix(vec4(broad, tau), lit, uReady);
      unlit = mix(vec3(.19, .15, .12) * (.4 + 1.4 * step(.7, u)), unlit, uReady);
    }
  #endif
  vec3 s = uSunLocal, e = normalize(uEyeLocal - vLocal);
  bool same = s.y * e.y > 0.;
  float sun = smoothstep(0., .22, abs(s.y)) * .45 + .55;
  // Which side is it? Cassini photographed both.
  float ahead = pow(max(-dot(e, s), 0.), 6.);
  vec3 colour = same ? pow(lit.rgb, vec3(1.12)) * 1.62 * sun : pow(unlit, vec3(1.12)) * (1.16 + 1.9 * ahead) * sun;
  float alpha = 1. - pow(1. - lit.a, .68 / max(.23, abs(e.y)));
  if (!same) alpha = max(alpha * .96, dot(colour, vec3(.33)) * .91);
  #ifdef RINGS_URANUS
    // Dark particles; the narrowest rings are broadened for visibility.
    colour = vec3(.21, .23, .25) * (1. + 1.45 * ahead) * sun;
    alpha = min(.88, max(0., lit.a - .009) * 2.62);
  #else
    colour *= mix(vec3(.84, .89, .98), vec3(1.04, 1., .95), smoothstep(.0, .26, alpha));
  #endif
  // The planet's own shadow falls across them.
  vec3 p = vLocal * vec3(1., uSquash, 1.), q = normalize(s * vec3(1., uSquash, 1.));
  float along = dot(p, q), off = length(p - q * along);
  float feather = max(.003, fwidth(off) * .68);
  float dark = along < 0. ? smoothstep(1. - feather, 1. + feather, off) : 1.;
  colour *= mix(.012, 1., dark);
  gl_FragColor = vec4(colour, alpha * uShow);
  ${FINISH}
}`,
  })
}
/** Uranus's rings as a strip of numbers; there is nothing to download. */
export function uranusStrip(): T.DataTexture {
  const n = 1024, data = new Uint8Array(n * 4)
  for (let i = 0; i < n; i++) {
    const km = URANUS_KM[0] + (i + .5) / n * (URANUS_KM[1] - URANUS_KM[0])
    let a = .015
    for (const [r, w, o] of URANUS_RINGS) a = Math.max(a, o * Math.exp(-(((km - r) / (w * .8 + 8)) ** 2)))
    data.set([92, 92, 96, a * 255], i * 4)
  }
  const strip = new T.DataTexture(data, n, 1); strip.magFilter = T.LinearFilter; strip.minFilter = T.LinearMipmapLinearFilter; strip.generateMipmaps = true; strip.needsUpdate = true
  return strip
}

export function sunMaterial(): T.ShaderMaterial {
  return new T.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uFine: { value: 1 } }, vertexShader: VERTEX,
    fragmentShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uTime, uFine;
varying vec2 vUv; varying vec3 vN, vLocal, vView, vEast, vNorth;
${NOISE}
float spot(vec3 p, vec3 c, float r) { float d = length(p - normalize(c)) + (noise(p * 90.) - .5) * r * .5; return .45 * (1. - smoothstep(r * .8, r * 1.7, d)) + .5 * (1. - smoothstep(r * .35, r * .75, d)); }
// The grain gets finer the closer we are, one octave melting into the next.
float grain(vec3 q) { return noise(q * 95. + uTime * .05) * .5 + noise(q * 210. - uTime * .07) * .32 + noise(q * 430.) * .18; }
void main() {
  #include <logdepthbuf_fragment>
  vec3 p = normalize(vLocal);
  float mu = max(dot(normalize(vN), normalize(vView)), 0.);
  vec3 q = p + .05 * (vec3(noise(p * 9. + uTime * .02), noise(p * 9. + 5.), noise(p * 9. + 11.)) - .5);
  float level = floor(uFine), part = fract(uFine), f = exp2(level), cells = mix(grain(q * f), grain(q * f * 2.), part);
  float lat = (abs(p.y) - .3) * 5.;
  float plage = smoothstep(.52, .78, fbm(q * 3.4 + 2.)) * exp(-lat * lat);
  float lane = 1. - smoothstep(.025, .23, abs(cells - .47));
  float veils = noise(q * 14.5 + 1.7 * cells + uTime * .025);
  float dark = min(spot(p, vec3(-.35, .2, .91), .026) + spot(p, vec3(-.27, .18, .94), .016) + spot(p, vec3(.42, -.25, .85), .02) + spot(p, vec3(.5, -.27, -.83), .022), .93);
  float limb = .27 + .73 * pow(mu, .68);
  vec3 colour = mix(vec3(1., .14, .012), vec3(1., .49, .123), pow(mu, .55));
  float pores = smoothstep(.45, .98, dark) * noise(q * 114.);
  colour *= limb * (.43 + 1.11 * cells - .12 * lane + .095 * veils + .52 * plage) * (1. - dark) * 1.68;
  colour *= 1. - .71 * pores;
  colour += vec3(1., .18, .026) * exp(-mu * 32.) * (.2 + .28 * veils);
  gl_FragColor = vec4(colour, 1.);
  ${FINISH}
}`,
  })
}

/** Light spilling round the Sun in the lens. Always faces the camera. */
export function glareMaterial(): T.ShaderMaterial {
  return new T.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: true, blending: T.AdditiveBlending,
    // uDisc is the edge of the Sun as a share of the half-width of the square.
    uniforms: { uDisc: { value: .2 }, uPower: { value: 1 }, uTime: { value: 0 } },
    vertexShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vAt;
void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  #include <logdepthbuf_vertex>
}`,
    fragmentShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uDisc, uPower, uTime; varying vec2 vAt;
void main() {
  #include <logdepthbuf_fragment>
  float r = length(vAt), out_ = max(r - uDisc, 0.) / (1. - uDisc), a = atan(vAt.y, vAt.x);
  if (r > 1.) discard;
  float time = uTime * .082;
  float rays = .8 + .21 * sin(a * 6. + .6 + time) * sin(a * 11. + 2.);
  float hairs = .58 + .22 * sin(a * 119. + time) * cos(a * 57. - time) + .2 * sin(a * 291. + out_ * 16.);
  float corona = smoothstep(.065, .29, uDisc) * (hairs * .5 + .3 * sin(a * 21. - time) + .46);
  float glow = (exp(-out_ * 44.) * (.57 + .62 * corona) + exp(-out_ * 9.5) * (.26 * rays + .06 * corona) + exp(-out_ * 3.2) * .048) * pow(1. - out_, 1.5);
  glow *= mix(smoothstep(uDisc * .9, uDisc, r), 1., step(uDisc, .06));
  gl_FragColor = vec4(mix(vec3(1., .58, .22), vec3(1., .32, .07), smoothstep(0., .4, out_)) * glow * uPower, 1.);
  #include <colorspace_fragment>
}`,
  })
}
