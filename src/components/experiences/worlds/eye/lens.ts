/** The camera: things off the plane in focus go soft, bright spots bloom a little, and a blink covers the change from one place to the next. */
import { HalfFloatType, Uniform, Vector2, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three'
import { BlendFunction, BloomEffect, Effect, EffectAttribute, EffectComposer, EffectPass, RenderPass } from 'postprocessing'
import { film } from './glsl'

class Blur extends Effect {
  /** `widest` is the largest circle, as a share of the height of the picture. */
  constructor(taps: number, widest: number, share: number) {
    super('Blur', /* glsl */ `
      uniform float uFocus, uOpen, uTall; uniform vec2 uRange;
      float away(float d) { float z = d * 2. - 1.; return 2. * uRange.x * uRange.y / (uRange.y + uRange.x - z * (uRange.y - uRange.x)); }
      float circle(float z) { return clamp(uOpen * abs(z - uFocus) / z, 0., MOST) * uTall * SHARE; }
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
        if (uOpen < .0002) { outputColor = inputColor; return; }
        float here = away(depth), own = circle(here); vec3 sum = inputColor.rgb; float weight = 1., reach = uTall * MOST * SHARE, most = own;
        // Where neither this point nor its surroundings are out of focus there is nothing to do.
        for (int i = 0; i < 10; i++) { float a = float(i) * 2.39996 + .4, r = sqrt((float(i) + .6) / 10.) * reach; most = max(most, circle(away(readDepth(uv + vec2(cos(a), sin(a)) * r * texelSize)))); }
        if (most < .9) { outputColor = inputColor; return; }
        for (int i = 1; i <= TAPS; i++) {
          float r = sqrt(float(i) / float(TAPS)) * reach, a = float(i) * 2.39996; vec2 at = uv + vec2(cos(a), sin(a)) * r * texelSize;
          float z = away(readDepth(at)), c = circle(z);
          // What lies behind must not spill over what is in front of it.
          if (z > here) c = min(c, own * 1.6 + 1.);
          float w = smoothstep(r - 1.4, r + 1.4, c); sum += min(texture2D(inputBuffer, at).rgb, vec3(8.)) * w; weight += w;
        }
        outputColor = vec4(sum / weight, 1.);
      }`, { attributes: EffectAttribute.DEPTH | EffectAttribute.CONVOLUTION, blendFunction: BlendFunction.NORMAL, defines: new Map([['TAPS', String(taps)], ['MOST', widest.toFixed(5)], ['SHARE', share.toFixed(5)]]), uniforms: new Map<string, Uniform>([['uFocus', new Uniform(80)], ['uOpen', new Uniform(0.012)], ['uTall', new Uniform(900)], ['uRange', new Uniform(new Vector2(0.2, 400))]]) })
  }
}
class Finish extends Effect {
  constructor() {
    super('Finish', /* glsl */ `
      ${film}
      uniform float uClock, uShut, uRods, uGain, uWide;
      float speck(vec2 p) { return fract(sin(dot(mod(p, 1024.), vec2(12.9898, 78.233))) * 43758.5453); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = max(inputColor.rgb, 0.) * uGain;
        // Rods see no colour. They respond best to blue-green, so reds go black first.
        vec3 night = dot(c, vec3(.05, .62, .33)) * vec3(.74, .90, 1.12);
        c = mix(c, night, uRods);
        c *= mix(.70, 1., smoothstep(1.25, .35, length((uv - .5) * vec2(1.25, 1.05))));
        c = develop(c);
        float grain = speck(floor(uv * resolution * mix(1., .5, uRods)) + floor(uClock * 24.) * 7.) - .5; c += grain * mix(.010, .05, uRods) * (.35 + sqrt(c));
        // Two lids close, the upper one doing most of the way.
        float bend = (uv.x - .5) * (uv.x - .5) * 4., top = mix(1.25 - bend * .1, .30 + bend * .10, uShut), low = mix(-.25 + bend * .1, .32 + bend * .10, uShut);
        float lid = max(smoothstep(-.05, .06, uv.y - top), smoothstep(.05, -.06, uv.y - low)); lid = max(lid, smoothstep(.93, 1., uShut));
        c = mix(c, vec3(.030, .0085, .0055), lid);
        outputColor = vec4(clamp(c, 0., 1.), 1.);
      }`, { uniforms: new Map([['uClock', new Uniform(0)], ['uShut', new Uniform(0)], ['uRods', new Uniform(0)], ['uGain', new Uniform(1)], ['uWide', new Uniform(1)]]) })
  }
  override update(_gl: unknown, _in: unknown, delta = 0) { const clock = this.uniforms.get('uClock')!; clock.value = (clock.value + delta) % 100 }
}

export function createLens(gl: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, detail: number) {
  const composer = new EffectComposer(gl, { frameBufferType: HalfFloatType, multisampling: detail < 1 ? 2 : 4 }), widest = 0.03
  // A second, small pass fills the gaps the first one leaves between its samples.
  const blur = new Blur(detail < 1 ? 26 : 52, widest, 1), even = new Blur(8, widest, 0.2), finish = new Finish(), bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.9, luminanceSmoothing: 0.4, intensity: 0.6, radius: 0.72 })
  composer.addPass(new RenderPass(scene, camera)); const soft = [new EffectPass(camera, blur), new EffectPass(camera, even)]; for (const pass of soft) composer.addPass(pass); composer.addPass(new EffectPass(camera, bloom, finish))
  const set = (name: string, value: number) => { finish.uniforms.get(name)!.value = value }
  const made = {
    focus: 80, open: 0.012, shut: 0, rods: 0, gain: 1, glow: 0.6,
    resize(width: number, height: number, dpr: number) { composer.setSize(width, height); for (const pass of [blur, even]) pass.uniforms.get('uTall')!.value = height * dpr },
    render(delta: number) {
      for (const pass of soft) pass.enabled = made.open > 0.0003
      for (const pass of [blur, even]) { pass.uniforms.get('uFocus')!.value = made.focus; pass.uniforms.get('uOpen')!.value = made.open; (pass.uniforms.get('uRange')!.value as Vector2).set(camera.near, camera.far) }
      set('uShut', made.shut); set('uRods', made.rods); set('uGain', made.gain); bloom.intensity = made.glow
      composer.render(delta)
    },
    dispose() { composer.dispose() },
  }
  return made
}
