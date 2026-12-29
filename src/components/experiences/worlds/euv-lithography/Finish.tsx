/** The last touch on every picture: a film curve, a soft dark edge, grain, and the darkness between two places. */
import { Effect } from 'postprocessing'
import { Uniform, Vector4 } from 'three'

export class Finish extends Effect {
  constructor() {
    super('Finish', /* glsl */ `
      uniform float uClock, uVeil, uExposure, uCalm, uDeep; uniform vec4 uQuiet;
      float grain(vec2 p) { return fract(sin(dot(mod(p, 1024.), vec2(12.9898, 78.233))) * 43758.5453); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = max(inputColor.rgb, 0.) * uExposure;
        // Room for words: one side, or the top, sinks slowly into the dark. Highlights are held back before the film curve, so they keep their colour and no edge shows.
        float side = uQuiet.x * smoothstep(uQuiet.y, .225, uv.x), top = max(uQuiet.z * smoothstep(.435, .685, uv.y), uQuiet.x * .68 * smoothstep(.89, .988, uv.y));
        float quiet = max(max(side, top), uQuiet.w * smoothstep(.34, .02, uv.y)); quiet *= quiet * (3. - 2. * quiet) * .5 + .5;
        c *= mix(1., uDeep, quiet); c /= 1. + max(c.r, max(c.g, c.b)) * 10. * quiet * quiet;
        float peak = max(c.r, max(c.g, c.b)) + 1e-5, held = 1. - exp(-peak * 1.4);
        c = mix(c / peak * held, vec3(held), smoothstep(.95, 3.4, peak) * .72);
        c = mix(c, c * c * (3. - 2. * c), .28);
        c = mix(c, vec3(.012, .012, .03), uVeil);
        c *= mix(.6, 1., smoothstep(1.25, .32, length((uv - .5) * vec2(1.3, 1.1))));
        c += (grain(floor(uv * resolution) + floor(uClock * 24.) * 7.) - .5) * .011 * mix(1., .16 + .84 * smoothstep(0., .22, max(c.r, max(c.g, c.b))), uCalm);
        outputColor = vec4(clamp(c, 0., 1.), 1.);
      }`, { uniforms: new Map<string, Uniform>([['uClock', new Uniform(0)], ['uVeil', new Uniform(0)], ['uExposure', new Uniform(1)], ['uCalm', new Uniform(0)], ['uDeep', new Uniform(0.5)], ['uQuiet', new Uniform(new Vector4(1, 0.6, 0, 0.8))]]) })
  }
  override update(_gl: unknown, _in: unknown, delta = 0) { const clock = this.uniforms.get('uClock')!; clock.value = (clock.value + delta) % 100 }
  set veil(value: number) { this.uniforms.get('uVeil')!.value = value }
  /** Where the words are: how much and how far in from the left, how much at the top, how much at the bottom. */
  get quiet() { return this.uniforms.get('uQuiet')!.value as Vector4 }
  /** What is left of the light there. */
  set deep(value: number) { this.uniforms.get('uDeep')!.value = value }
  /** Less grain where the picture is dark. */
  set calm(value: number) { this.uniforms.get('uCalm')!.value = value }
  set exposure(value: number) { this.uniforms.get('uExposure')!.value = value }
}
