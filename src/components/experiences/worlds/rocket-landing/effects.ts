/**
 * Post effects of this world (postprocessing v6 `Effect`s, merged into the composer's passes).
 *
 * - SanitizeEffect: first in the chain. Any non-finite or absurdly bright pixel is replaced before
 *   bloom can spread it across the frame (one NaN pixel turns a mip-chain bloom into a black
 *   screen). A guard, not a fix: see the atmosphere lift in Scene.tsx for the cause found in C1.
 * - SunFlareEffect: a glare and a few aperture ghosts when the sun is in the picture, faded by how
 *   much of the sun the scene hides (depth taps around it).
 * - OnboardLensEffect: the character of a small wide-angle camera on the stage: slight barrel
 *   distortion and colour fringing toward the corners. Strength 0 leaves the image untouched.
 */

import { BlendFunction, Effect, EffectAttribute } from 'postprocessing'
import * as T from 'three'

const SANITIZE_FRAG = /* glsl */ `
bool rlNotFinite(float x) {
  uint u = floatBitsToUint(x);
  return (u & 0x7f800000u) == 0x7f800000u;
}
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec4 c = inputColor;
  if (rlNotFinite(c.r) || rlNotFinite(c.g) || rlNotFinite(c.b) || rlNotFinite(c.a)) c = vec4(0.0, 0.0, 0.0, 1.0);
  outputColor = vec4(clamp(c.rgb, 0.0, 3000.0), clamp(c.a, 0.0, 1.0));
}
`

export class SanitizeEffect extends Effect {
  constructor() {
    super('RocketSanitize', SANITIZE_FRAG, { blendFunction: BlendFunction.SET })
  }
}

const FLARE_FRAG = /* glsl */ `
uniform vec2 sunUv;
uniform float sunOn;
uniform vec3 flareColor;
uniform float exposureScale;
uniform float sunRadius; // angular radius of the sun, in frame heights
uniform vec3 sunFx;      // disc, corona and halo strengths
uniform vec2 skyGrade; // sky only (depth at the far plane): exposure, saturation

float hexDist(vec2 p) {
  p = abs(p);
  return max(p.x * 0.8660254 + p.y * 0.5, p.y);
}

vec3 rlSkyGrade(vec3 c, float depth) {
  // Deeper, bluer golden-hour sky (about -0.3 EV and x1.15 saturation) behind everything that
  // writes depth; the stage, the flame and the sea keep their exposure.
  if (depth < 0.99999) return c;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return max(mix(vec3(l), c, skyGrade.y), 0.0) * skyGrade.x;
}

void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  vec3 base = rlSkyGrade(inputColor.rgb, depth);
  if (sunOn < 0.001) { outputColor = vec4(base * exposureScale, inputColor.a); return; }
  // How much of the sun the scene hides: depth taps on a small ring around it.
  float seen = 0.0;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.7853982;
    vec2 o = vec2(cos(a), sin(a)) * vec2(1.0 / aspect, 1.0) * 0.006;
    seen += step(0.99995, readDepth(clamp(sunUv + o, 0.001, 0.999)));
  }
  seen += 2.0 * step(0.99995, readDepth(clamp(sunUv, 0.001, 0.999)));
  float vis = sunOn * seen / 10.0;
  vec2 d = (uv - sunUv) * vec2(aspect, 1.0);
  float r = length(d);
  // The sun itself. The sky draws none: its disc, ten thousand times the sky, reached the bloom
  // unclipped (the bloom reads this pass's input) and became a white ball a hand wide. Here it is
  // its true size (0.53°), clipped white, with a tight corona and a faint wide veil, hidden
  // wherever the stage, the ship or the sea stands in front of it.
  float open = step(0.99999, depth);
  float disc = smoothstep(sunRadius * 1.25, sunRadius * 0.8, r) * open;
  float corona = exp(-r / (sunRadius * 1.6));
  float veil = exp(-r / (sunRadius * 14.0));
  vec3 white = vec3(1.0, 0.95, 0.86) * dot(flareColor, vec3(0.3333));
  vec3 c = white * disc * sunFx.x + flareColor * (corona * sunFx.y + veil * sunFx.z) * vis;
  c += flareColor * (0.11 * exp(-r * 9.0) + 0.035 * exp(-r * 2.6));
  // Six-point starburst, faint.
  float ang = atan(d.y, d.x);
  c += flareColor * 0.02 * pow(abs(cos(ang * 3.0)), 60.0) * exp(-r * 5.0);
  // Ghosts along the line through the frame centre, tinted by the lens coatings.
  vec2 axis = vec2(0.5) - sunUv;
  vec3 tints[4];
  tints[0] = vec3(0.55, 0.85, 0.5);
  tints[1] = vec3(0.9, 0.55, 0.35);
  tints[2] = vec3(0.45, 0.6, 1.0);
  tints[3] = vec3(1.0, 0.8, 0.5);
  float place[4];
  place[0] = 0.55; place[1] = 1.05; place[2] = 1.45; place[3] = 1.9;
  float size[4];
  size[0] = 0.025; size[1] = 0.06; size[2] = 0.035; size[3] = 0.09;
  for (int i = 0; i < 4; i++) {
    vec2 g = (uv - (sunUv + axis * place[i])) * vec2(aspect, 1.0);
    float h = hexDist(g);
    float disc = smoothstep(size[i], size[i] * 0.82, h);
    c += flareColor * tints[i] * 0.012 * disc * (0.6 + 0.4 * smoothstep(0.0, size[i], h));
  }
  outputColor = vec4((base + c * vis) * exposureScale, inputColor.a);
}
`

/** The sun flare, and the per-shot exposure trim (a camera operator stops down into the sun). */
export class SunFlareEffect extends Effect {
  constructor() {
    super('RocketSunFlare', FLARE_FRAG, {
      blendFunction: BlendFunction.SET,
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map<string, T.Uniform>([
        ['sunUv', new T.Uniform(new T.Vector2(0.5, 0.5))],
        ['sunOn', new T.Uniform(0)],
        ['flareColor', new T.Uniform(new T.Vector3(1, 0.8, 0.6))],
        ['exposureScale', new T.Uniform(1)],
        ['skyGrade', new T.Uniform(new T.Vector2(0.62, 1.22))],
        ['sunRadius', new T.Uniform(0.007)],
        ['sunFx', new T.Uniform(new T.Vector3(400, 6, 0.6))],
      ]),
    })
  }
  /** Sky-only exposure and saturation. */
  get skyGrade(): T.Vector2 {
    return (this.uniforms.get('skyGrade') as T.Uniform<T.Vector2>).value
  }
  set exposureScale(value: number) {
    ;(this.uniforms.get('exposureScale') as T.Uniform<number>).value = value
  }
  get sunUv(): T.Vector2 {
    return (this.uniforms.get('sunUv') as T.Uniform<T.Vector2>).value
  }
  set sunOn(value: number) {
    ;(this.uniforms.get('sunOn') as T.Uniform<number>).value = value
  }
  get flareColor(): T.Vector3 {
    return (this.uniforms.get('flareColor') as T.Uniform<T.Vector3>).value
  }
  set sunRadius(value: number) {
    ;(this.uniforms.get('sunRadius') as T.Uniform<number>).value = value
  }
  get sunFx(): T.Vector3 {
    return (this.uniforms.get('sunFx') as T.Uniform<T.Vector3>).value
  }
}

const LENS_FRAG = /* glsl */ `
uniform float strength;
vec2 rlDistort(vec2 uv, float k) {
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  float r2 = dot(p, p);
  // Barrel: points move toward the centre as they go out; rescale so the corners stay filled.
  p *= (1.0 - k * r2) / (1.0 - k * 0.28);
  return p / vec2(aspect, 1.0) + 0.5;
}
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  if (strength <= 0.0) { outputColor = inputColor; return; }
  vec2 du = rlDistort(uv, 0.11 * strength);
  vec2 fromCentre = (du - 0.5) * vec2(aspect, 1.0);
  float edge = dot(fromCentre, fromCentre) * 2.0;
  vec2 dir = fromCentre / max(length(fromCentre), 1e-4);
  // About half a pixel of fringing mid-frame, two pixels in the corners.
  vec2 shift = dir / vec2(aspect, 1.0) * texelSize.y * (0.3 + 1.6 * edge) * strength;
  vec4 g = texture2D(inputBuffer, du);
  float r = texture2D(inputBuffer, du + shift).r;
  float b = texture2D(inputBuffer, du - shift).b;
  outputColor = vec4(r, g.g, b, g.a);
}
`

export class OnboardLensEffect extends Effect {
  constructor() {
    super('RocketOnboardLens', LENS_FRAG, {
      blendFunction: BlendFunction.SET,
      attributes: EffectAttribute.CONVOLUTION,
      uniforms: new Map<string, T.Uniform>([['strength', new T.Uniform(0)]]),
    })
  }
  set strength(value: number) {
    ;(this.uniforms.get('strength') as T.Uniform<number>).value = value
  }
}
