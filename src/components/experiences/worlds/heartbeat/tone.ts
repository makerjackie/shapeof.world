/** The film the picture is taken on: AgX, as in three.js, with a little more contrast, a soft falloff to the corners and fine grain. */
import { BlendFunction, Effect } from 'postprocessing'
import { Uniform } from 'three'

const SHADER = `
uniform float uExposure, uContrast, uSaturation, uGrain;
vec3 curve(vec3 x) { vec3 a = x * x, b = a * a; return 15.5 * b * a - 40.14 * b * x + 31.96 * b - 6.868 * a * x + .4298 * a + .1191 * x - .00232; }
float speck(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec2 d = (uv - .5) * vec2(1.05, 1.); vec3 c = inputColor.rgb * uExposure * (1. - .55 * smoothstep(.3, .85, length(d)));
  c = mat3(.6274, .0691, .0164, .3293, .9195, .0880, .0433, .0113, .8956) * c;
  c = mat3(.856627153, .137318973, .111898213, .095121241, .761241991, .076799419, .048251606, .101439036, .811302368) * c;
  c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.499999, 0., 1.); c = clamp((c - .606) * uContrast + .606, 0., 1.); c = curve(c);
  float grey = dot(c, vec3(.2126, .7152, .0722)); c = grey + (c - grey) * uSaturation;
  c = mat3(1.127100582, -.141329763, -.141329763, -.110606643, 1.157823702, -.110606643, -.016493939, -.016493939, 1.251936407) * c;
  c = pow(max(c, 0.), vec3(2.2)); c = mat3(1.6605, -.1246, -.0182, -.5876, 1.1329, -.1006, -.0728, -.0083, 1.1187) * c;
  c = clamp(c, 0., 1.); float n = speck(gl_FragCoord.xy) - .5; c *= 1. + n * uGrain; outputColor = vec4(clamp(c, 0., 1.), 1.);
}`
export class Film extends Effect {
  constructor({ exposure = 1, contrast = 1.16, saturation = 1.04, grain = .05 } = {}) {
    super('Film', SHADER, { blendFunction: BlendFunction.SRC, uniforms: new Map<string, Uniform>([['uExposure', new Uniform(exposure)], ['uContrast', new Uniform(contrast)], ['uSaturation', new Uniform(saturation)], ['uGrain', new Uniform(grain)]]) })
  }
}
