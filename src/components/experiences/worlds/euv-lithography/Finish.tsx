/** The last touch on every picture: a film curve, a soft dark edge, grain, and the darkness between two places. */
import { Effect } from 'postprocessing'
import { Uniform } from 'three'

export class Finish extends Effect {
  constructor() {
    super('Finish', /* glsl */ `
      uniform float uClock, uVeil, uExposure;
      float grain(vec2 p) { return fract(sin(dot(mod(p, 1024.), vec2(12.9898, 78.233))) * 43758.5453); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = max(inputColor.rgb, 0.) * uExposure; float peak = max(c.r, max(c.g, c.b)) + 1e-5, held = 1. - exp(-peak * 1.4);
        c = mix(c / peak * held, vec3(held), smoothstep(.95, 3.4, peak) * .72);
        c = mix(c, c * c * (3. - 2. * c), .28);
        c = mix(c, vec3(.012, .012, .03), uVeil);
        c *= mix(.6, 1., smoothstep(1.25, .32, length((uv - .5) * vec2(1.3, 1.1))));
        c += (grain(floor(uv * resolution) + floor(uClock * 24.) * 7.) - .5) * .011;
        outputColor = vec4(clamp(c, 0., 1.), 1.);
      }`, { uniforms: new Map([['uClock', new Uniform(0)], ['uVeil', new Uniform(0)], ['uExposure', new Uniform(1)]]) })
  }
  override update(_gl: unknown, _in: unknown, delta = 0) { const clock = this.uniforms.get('uClock')!; clock.value = (clock.value + delta) % 100 }
  set veil(value: number) { this.uniforms.get('uVeil')!.value = value }
  set exposure(value: number) { this.uniforms.get('uExposure')!.value = value }
}
