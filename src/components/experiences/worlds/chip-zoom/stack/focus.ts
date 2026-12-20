import { Effect, EffectAttribute } from 'postprocessing'
import { Uniform } from 'three'

/** Macro depth of field in one pass: a gather blur over a golden-angle disc whose radius is the
 * circle of confusion of a thin lens, |1 − focus / distance| × aperture. A sample only spreads over
 * this pixel if its own blur disc reaches it, and one behind this pixel no further than this pixel's
 * own blur, so sharp things in front never smear into the blurred background (and the other way).
 *
 * It stays in the chain from the first frame (switching an effect in or out rebuilds every post
 * shader, a long frame); each shot only moves its focus and aperture. Aperture 0 skips the work. */
const FRAGMENT = /* glsl */`
uniform float uFocus;
uniform float uAperture;
uniform float uNear;
uniform float uFar;
uniform float uNearK;
uniform float uMaxPx;
// The camera's near and far planes change every frame (they follow the distance): read them from
// our own uniforms, not the pass's copy taken when it was built.
float czZ(const in float depth) { return -perspectiveDepthToViewZ(depth, uNear, uFar); }
float czCoc(const in float depth) {
  float d = max(czZ(depth), 1e-4);
  float c = 1.0 - uFocus / d;
  // In front of the focus the blur grows faster (a macro lens), behind it slower.
  c = c < 0.0 ? -c * uNearK : c;
  return min(c * uAperture * resolution.y, uMaxPx);
}
void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  if (uAperture <= 0.0) { outputColor = inputColor; return; }
  float c0 = czCoc(depth);
  if (c0 < 0.4) { outputColor = inputColor; return; }
  float z0 = czZ(depth);
  vec3 sum = inputColor.rgb;
  float total = 1.0;
  for (int i = 1; i < CZ_TAPS; i++) {
    float t = (float(i) + 0.5) / float(CZ_TAPS);
    float r = sqrt(t) * c0;
    float a = float(i) * 2.39996323;
    vec2 at = uv + vec2(cos(a), sin(a)) * r * texelSize;
    float sd = readDepth(at);
    float cs = czCoc(sd);
    float behind = step(z0, czZ(sd));
    float spread = mix(cs, min(cs, c0), behind);
    float w = smoothstep(r - 1.0, r + 0.5, spread);
    sum += texture2D(inputBuffer, at).rgb * w;
    total += w;
  }
  outputColor = vec4(sum / total, inputColor.a);
}`

export class MacroFocusEffect extends Effect {
  constructor(taps = 20) {
    super('MacroFocusEffect', FRAGMENT, {
      attributes: EffectAttribute.DEPTH | EffectAttribute.CONVOLUTION,
      defines: new Map([['CZ_TAPS', String(taps)]]),
      uniforms: new Map<string, Uniform>([
        ['uFocus', new Uniform(1)],
        // Blur radius at infinity as a fraction of the picture height.
        ['uAperture', new Uniform(0)],
        ['uNearK', new Uniform(1.6)],
        ['uMaxPx', new Uniform(14)],
        ['uNear', new Uniform(0.1)],
        ['uFar', new Uniform(1000)],
      ]),
    })
  }
  set focus(v: number) { this.uniforms.get('uFocus')!.value = v }
  get focus() { return this.uniforms.get('uFocus')!.value as number }
  set aperture(v: number) { this.uniforms.get('uAperture')!.value = v }
  get aperture() { return this.uniforms.get('uAperture')!.value as number }
  set nearK(v: number) { this.uniforms.get('uNearK')!.value = v }
  set maxPx(v: number) { this.uniforms.get('uMaxPx')!.value = v }
  /** The camera's clipping planes this frame. */
  planes(near: number, far: number) { this.uniforms.get('uNear')!.value = near; this.uniforms.get('uFar')!.value = far }
}
