/** Brass, blued steel, bright steel and ruby. Turned brass is a set of fine grooves, so it mirrors the lamp in a fan that moves with the wheel. */
import * as T from 'three'
import { FLOOR, light, LIGHT, NOISE } from './light'

export const METALS = {
  brass: { f0: [0.93, 0.66, 0.29], rough: 0.16, spread: 0.3, kind: 0 },
  polished: { f0: [0.98, 0.72, 0.34], rough: 0.07, spread: 0, kind: 0 },
  blue: { f0: [0.035, 0.085, 0.42], rough: 0.13, spread: 0, kind: 0 },
  steel: { f0: [0.6, 0.6, 0.62], rough: 0.12, spread: 0, kind: 0 },
  ruby: { f0: [0.08, 0.08, 0.08], rough: 0.05, spread: 0, kind: 1 },
  wood: { f0: [0.04, 0.04, 0.04], rough: 0.3, spread: 0, kind: 2 },
  black: { f0: [0.05, 0.05, 0.055], rough: 0.12, spread: 0, kind: 3 },
} as const
export type Metal = keyof typeof METALS

const place = /* glsl */`
#ifdef USE_INSTANCING
  mat4 m = modelMatrix * instanceMatrix;
#else
  mat4 m = modelMatrix;
#endif`
export function metal(name: Metal) {
  const { f0, rough, spread, kind } = METALS[name]
  return new T.ShaderMaterial({
    name, uniforms: { ...light, uF0: { value: new T.Vector3(...f0) }, uRough: { value: rough }, uSpread: { value: spread } }, defines: { KIND: kind },
    vertexShader: /* glsl */`varying vec3 vP, vN, vL, vX, vY; void main() { ${place}
  vec4 w = m * vec4(position, 1.); vP = w.xyz; vL = position; mat3 r = mat3(m); vec3 s2 = max(vec3(dot(r[0], r[0]), dot(r[1], r[1]), dot(r[2], r[2])), 1e-12); vN = r * (normal / s2); vX = r[0]; vY = r[1]; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`${NOISE}${LIGHT} varying vec3 vP, vN, vL, vX, vY; uniform vec3 uF0; uniform float uRough, uSpread;
vec3 seen(vec3 n, vec3 V, float rough, float dark) { vec3 r = reflect(-V, n); return bulb(r, vP, rough) * (1. - dark) + room(r, rough) + vec3(1., .8, .54) * .34 * smoothstep(.5, 1., dot(r, vec3(.12, .5, .857))) * (1. - dark * .6); }
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP); if (dot(N, V) < 0.) N = -N; float dark = shadow(vP) * .94, nv = clamp(dot(N, V), 0., 1.); vec3 c;
#if KIND == 0
  vec3 F = uF0 + (1. - uF0) * pow(1. - nv, 5.);
  float top = uSpread > 0. ? smoothstep(.96, .995, abs(N.z)) : 0.;
  if (top > .5) {
    vec2 l = vL.xy / max(length(vL.xy), 1e-4); vec3 R = normalize(vX * l.x + vY * l.y); float g = length(vP - (vP - (vX * vL.x + vY * vL.y))) , w = fwidth(g), mark = (noise(vec2(g * 420., 1.)) - .5) * smoothstep(.0022, .0008, w) + (noise(vec2(g * 130., 5.)) - .5) * smoothstep(.007, .0024, w);
    c = vec3(0.); for (int k = -2; k <= 2; k++) { float t = float(k) * .5; c += seen(normalize(N + R * (t * uSpread + mark * .10)), V, uRough + .05, dark) * (.32 - .18 * abs(t)); } c *= 1. / 1.06; c *= 1. + mark * .3;
  } else c = seen(N, V, uRough, dark);
  float age = noise(vL.xy * 7. + vP.z * 40.); c *= F * (.86 + .2 * age);
#elif KIND == 1
  vec3 q = refract(-V, N, 1. / 1.76), b = reflect(q, normalize(vec3(-N.xy, .4))); float F = .08 + .92 * pow(1. - nv, 5.);
  c = seen(N, V, .04, dark) * F + vec3(.9, .02, .05) * (.05 + .5 * room(-b, .2).r * 4. + .07 * bulb(-b, vP, .3).r * (1. - dark)) + vec3(.5, .01, .02) * pool(vP) * (1. - dark) * .35;
#elif KIND == 2
  float ring = noise(vec2(vL.x * 14., vL.y * 90. + vL.z * 90.)); vec3 wood = mix(paintbox(70., 38., 24.), paintbox(120., 72., 42.), ring); vec3 L = normalize(uLamp - vP);
  c = wood * (WARM * max(0., dot(N, L)) * pool(vP) * 1.2 * (1. - dark) + vec3(.05, .05, .06)) + seen(N, V, .28, dark) * (.035 + .4 * pow(1. - nv, 5.));
#else
  c = vec3(.004) + seen(N, V, uRough, dark) * (uF0 + .95 * pow(1. - nv, 5.));
#endif
  gl_FragColor = vec4(min(c, vec3(30.)), 1.);
}`,
  })
}

/** Everything that hangs above the sheet, flattened along the lamp's rays onto it: far parts red, middle green, near blue. */
export const flatten = () => new T.ShaderMaterial({
  uniforms: { uLamp: light.uLamp }, depthTest: false, depthWrite: false, side: T.DoubleSide, transparent: true, blending: T.CustomBlending, blendEquation: T.MaxEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor,
  vertexShader: /* glsl */`uniform vec3 uLamp; varying float vZ; void main() { ${place}
  vec4 w = m * vec4(position, 1.); vZ = w.z; vec2 g = uLamp.xy + (w.xy - uLamp.xy) * uLamp.z / max(uLamp.z - w.z, .2); gl_Position = vec4(g / vec2(${FLOOR.x.toFixed(2)}, ${FLOOR.y.toFixed(2)}), 0., 1.); }`,
  fragmentShader: 'varying float vZ; void main() { float far = smoothstep(.22, .34, vZ), near = smoothstep(.15, .07, vZ); gl_FragColor = vec4(far, (1. - far) * (1. - near), near, 1.); }',
})
/** Softens the three depths by as much as the size of the lamp asks for. */
export const soften = /* glsl */`uniform sampler2D uFrom; uniform vec2 uStep; varying vec2 vUv;
void main() { vec3 s = vec3(0.); float n = 0.; for (int i = -8; i <= 8; i++) { float t = float(i) / 8., w = exp(-t * t * 2.6); n += w; s.r += w * texture2D(uFrom, vUv + uStep * t * .062).r; s.g += w * texture2D(uFrom, vUv + uStep * t * .032).g; s.b += w * texture2D(uFrom, vUv + uStep * t * .012).b; } gl_FragColor = vec4(s / n, 1.); }`
