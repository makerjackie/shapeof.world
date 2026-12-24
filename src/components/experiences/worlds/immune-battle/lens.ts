/** The camera lens: things in front of and behind the plane in focus go soft, and bright spots bloom a little. */
import { HalfFloatType, Uniform, Vector2, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three'
import { BlendFunction, BloomEffect, Effect, EffectAttribute, EffectComposer, EffectPass, RenderPass } from 'postprocessing'
import type { Light } from './light'

class Blur extends Effect {
  /** `widest` is the largest circle, as a share of the height of the picture. */
  constructor(near: number, far: number, taps: number, widest: number) {
    super('Blur', /* glsl */ `
      uniform float uFocus, uOpen, uTall; uniform vec2 uRange;
      float away(float d) { float z = d * 2. - 1.; return 2. * uRange.x * uRange.y / (uRange.y + uRange.x - z * (uRange.y - uRange.x)); }
      float circle(float z) { return clamp(uOpen * abs(z - uFocus) / z, 0., .021) * uTall * WIDEST / .021; }
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
        float here = away(depth), own = circle(here); vec3 sum = inputColor.rgb; float weight = 1.;
        float reach = uTall * WIDEST;
        for (int i = 1; i <= TAPS; i++) {
          float r = sqrt(float(i) / float(TAPS)) * reach, a = float(i) * 2.39996; vec2 at = uv + vec2(cos(a), sin(a)) * r * texelSize;
          float z = away(readDepth(at)), c = circle(z);
          // What lies behind must not spill over what is in front of it.
          if (z > here) c = min(c, own * 1.6 + 1.);
          float w = smoothstep(r - 1.2, r + 1.2, c); sum += min(texture2D(inputBuffer, at).rgb, vec3(6.)) * w; weight += w;
        }
        outputColor = vec4(sum / weight, 1.);
      }`, { attributes: EffectAttribute.DEPTH | EffectAttribute.CONVOLUTION, blendFunction: BlendFunction.NORMAL, defines: new Map([['TAPS', String(taps)], ['WIDEST', widest.toFixed(5)]]), uniforms: new Map<string, Uniform>([['uFocus', new Uniform(80)], ['uOpen', new Uniform(0.012)], ['uTall', new Uniform(900)], ['uRange', new Uniform(new Vector2(near, far))]]) })
  }
}
class Finish extends Effect {
  constructor() {
    super('Finish', /* glsl */ `
      uniform float uClock, uVeil;
      float speck(vec2 p) { return fract(sin(dot(mod(p, 1024.), vec2(12.9898, 78.233))) * 43758.5453); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = max(inputColor.rgb, 0.); float peak = max(c.r, max(c.g, c.b)) + 1e-5, held = 1. - exp(-peak * 1.42);
        c = mix(c / peak * held, vec3(held), smoothstep(.85, 2.4, peak) * .6);
        c = mix(c, c * c * (3. - 2. * c), .35);
        c = mix(c, vec3(.20, .045, .055) * (1.2 - length(uv - .5)), uVeil);
        c *= mix(.62, 1., smoothstep(1.2, .3, length((uv - .5) * vec2(1.3, 1.1))));
        c += (speck(floor(uv * resolution) + floor(uClock * 24.) * 7.) - .5) * .012;
        outputColor = vec4(clamp(c, 0., 1.), 1.);
      }`, { uniforms: new Map([['uClock', new Uniform(0)], ['uVeil', new Uniform(0)]]) })
  }
  override update(_gl: unknown, _in: unknown, delta = 0) { const clock = this.uniforms.get('uClock')!; clock.value = (clock.value + delta) % 100 }
}

export function createLens(gl: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, light: Light, detail: number) {
  const composer = new EffectComposer(gl, { frameBufferType: HalfFloatType, multisampling: detail < 1 ? 2 : 4 }), blur = new Blur(camera.near, camera.far, detail < 1 ? 22 : 40, 0.021), even = new Blur(camera.near, camera.far, 8, 0.0048), finish = new Finish()
  composer.addPass(new RenderPass(scene, camera)); composer.addPass(new EffectPass(camera, blur)); composer.addPass(new EffectPass(camera, even)); composer.addPass(new EffectPass(camera, new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.75, luminanceSmoothing: 0.4, intensity: 0.7, radius: 0.7 }), new Finish()))
  const made = {
    focus: 80, open: 0.012, veil: 0,
    resize(width: number, height: number, dpr: number) { composer.setSize(width, height); light.uViewport.value.set(Math.round(width * dpr), Math.round(height * dpr)); for (const pass of [blur, even]) pass.uniforms.get('uTall')!.value = height * dpr },
    render(delta: number) { for (const pass of [blur, even]) { pass.uniforms.get('uFocus')!.value = made.focus; pass.uniforms.get('uOpen')!.value = made.open } finish.uniforms.get('uVeil')!.value = made.veil; composer.render(delta) },
    dispose() { composer.dispose() },
  }
  return made
}
