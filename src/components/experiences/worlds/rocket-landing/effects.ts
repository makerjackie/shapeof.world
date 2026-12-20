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

import { NOISE_GLSL } from './glsl'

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
uniform float warmth;  // shot grade: + amber, - blue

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
  // The shot's grade: a white-balance shift that keeps the luminance.
  vec3 wb = vec3(1.0 + warmth, 1.0 + 0.15 * warmth, 1.0 - 1.2 * warmth);
  base *= wb / dot(wb, vec3(0.2126, 0.7152, 0.0722));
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
  float veil = exp(-r / (sunRadius * 12.0));
  vec3 white = vec3(1.0, 0.95, 0.86) * dot(flareColor, vec3(0.3333));
  vec3 c = white * disc * sunFx.x + flareColor * (corona * sunFx.y + veil * sunFx.z) * vis;
  // The lens's own glow round the sun: tight. (A wide term here, half a frame across, laid a
  // warm brown veil over the backlit stage that hid its paint and soot.)
  c += flareColor * (0.08 * exp(-r * 12.0) + 0.006 * exp(-r * 4.0));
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
        ['warmth', new T.Uniform(0)],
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
  set warmth(value: number) {
    ;(this.uniforms.get('warmth') as T.Uniform<number>).value = value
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

/*
 * The smoke and steam over the deck at touchdown as one soft volume: a dome on the deck round
 * where the jet lands, lit by the fire inside it and by the low sun behind it, its density broken
 * into slow billows. Single scattering, integrated in closed form along each pixel's view ray up to
 * the scene depth (the stage, the legs and the deck stand in it and hide what is behind them):
 * - the fire as a point light: the integral of 1/r^2 along the ray is (atan(t1') - atan(t0'))/h;
 * - the sun with a forward-scattering phase (Henyey-Greenstein, g 0.6): steam between the camera
 *   and the low sun glows, seen from the sun's side it is a pale grey;
 * - the sky as a dim blue-grey ambient.
 * The photographs: a large, pale pink-orange haze over the lower third of the frame with a small,
 * very bright pool of fire inside it. Sizes, density and colours are 示意.
 */
const HAZE_FRAG = /* glsl */ `
uniform mat4 projInv;
uniform mat3 viewToShip;
uniform vec3 camShip;
uniform vec3 hazeCenter;
uniform vec4 hazeShape; // radius, height, density, time
uniform vec3 firePos;
uniform vec3 fireColor;
uniform vec3 sunShip;
uniform vec3 sunColor;
uniform vec3 skyColor;
uniform vec3 hazeAlbedo;
uniform float hazeExposure;
${NOISE_GLSL}
void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  outputColor = inputColor;
  if (hazeShape.z <= 0.0) return;
  // The ray through this pixel from the near plane (the far plane, 1e7 m away, is degenerate in
  // single precision: it turned the low deck camera's frame black).
  vec4 pv = projInv * vec4(uv * 2.0 - 1.0, -1.0, 1.0);
  vec3 dirV = normalize(pv.xyz / pv.w);
  float viewZ = getViewZ(depth);
  float tHit = depth > 0.99999 ? 1e9 : viewZ / dirV.z;
  vec3 o = camShip;
  vec3 d = normalize(viewToShip * dirV);
  // The dome: an ellipsoid of radii (R, H, R) on the deck, cut at deck level.
  vec3 s = vec3(1.0 / hazeShape.x, 1.0 / hazeShape.y, 1.0 / hazeShape.x);
  vec3 oc = (o - hazeCenter) * s;
  vec3 ds = d * s;
  float a = dot(ds, ds);
  float b = dot(oc, ds);
  float c = dot(oc, oc) - 1.0;
  float disc = b * b - a * c;
  if (disc <= 0.0) return;
  disc = sqrt(disc);
  // The first few metres in front of the lens stay clear: from a camera standing in the steam
  // (the foot close-up) the whole frame was veiled, the black legs turned milky grey.
  float t0 = max((-b - disc) / a, 3.0);
  float t1 = min((-b + disc) / a, tHit);
  if (abs(d.y) > 1e-5) {
    float tDeck = (hazeCenter.y - o.y) / d.y;
    if (d.y < 0.0) t1 = min(t1, tDeck);
    else t0 = max(t0, tDeck);
  }
  if (t1 <= t0) return;
  float len = t1 - t0;
  // Density: falls to nothing at the dome's surface (with the chord's closest approach to its
  // centre, (1 - b^2)^1.5 is what a density of (1 - r^2) integrates to: no hard rim), thickest low
  // down, and broken into billows that drift and rise (noise at the middle of the chord).
  float b2 = clamp(c + 1.0 - b * b / a, 0.0, 1.0);
  float edge = pow(1.0 - b2, 1.5);
  vec3 mid = o + d * (0.5 * (t0 + t1));
  vec3 q = (mid - hazeCenter) * s;
  // ... and toward the dome's surface at the middle of the chord too (a ray down onto the deck
  // near the rim is short but its closest approach can be near the centre: a bright disc).
  float profile = edge * exp(-1.8 * max(q.y, 0.0)) * clamp(1.15 - dot(q, q), 0.0, 1.0);
  float bill = rlFbm3(mid * vec3(0.075, 0.11, 0.075) + vec3(0.0, -0.2 * hazeShape.w, 0.0), 4);
  float sigma = hazeShape.z * profile * mix(0.1, 2.0, smoothstep(0.3, 0.72, bill));
  // The fire: a point light, its 1/r^2 integrated in closed form along the chord.
  float tc = dot(firePos - o, d);
  float h = max(length(o + d * tc - firePos), 0.6);
  float fireInt = (atan((t1 - tc) / h) - atan((t0 - tc) / h)) / h;
  // The sun: forward scattering.
  float mu = dot(d, sunShip);
  const float g = 0.6;
  float hg = (1.0 - g * g) / (12.566371 * pow(1.0 + g * g - 2.0 * g * mu, 1.5));
  vec3 light = fireColor * fireInt * 0.0795775 + (sunColor * hg + skyColor) * len;
  float tau = sigma * len;
  float trans = exp(-0.55 * tau);
  // Scattered light: the optical depth saturates (a thick billow is opaque, not ever brighter).
  vec3 scatter = hazeAlbedo * light * sigma * (1.0 - exp(-tau)) / max(tau, 1e-4);
  outputColor = vec4(inputColor.rgb * trans + scatter * hazeExposure, inputColor.a);
}
`

/** The lit smoke and steam over the deck at touchdown (see HAZE_FRAG). Density 0 turns it off. */
export class FireHazeEffect extends Effect {
  constructor() {
    super('RocketFireHaze', HAZE_FRAG, {
      blendFunction: BlendFunction.SET,
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map<string, T.Uniform>([
        ['projInv', new T.Uniform(new T.Matrix4())],
        ['viewToShip', new T.Uniform(new T.Matrix3())],
        ['camShip', new T.Uniform(new T.Vector3())],
        ['hazeCenter', new T.Uniform(new T.Vector3())],
        ['hazeShape', new T.Uniform(new T.Vector4(20, 10, 0, 0))],
        ['firePos', new T.Uniform(new T.Vector3())],
        ['fireColor', new T.Uniform(new T.Vector3())],
        ['sunShip', new T.Uniform(new T.Vector3(0, 0.1, -1))],
        ['sunColor', new T.Uniform(new T.Vector3())],
        ['skyColor', new T.Uniform(new T.Vector3())],
        ['hazeAlbedo', new T.Uniform(new T.Vector3(0.9, 0.86, 0.82))],
        ['hazeExposure', new T.Uniform(1)],
      ]),
    })
  }
  uniform<V>(name: string): T.Uniform<V> {
    return this.uniforms.get(name) as T.Uniform<V>
  }
}

const LENS_FRAG = /* glsl */ `
uniform float strength;
uniform float fade;
vec2 rlDistort(vec2 uv, float k) {
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  float r2 = dot(p, p);
  // Barrel: points move toward the centre as they go out; rescale so the corners stay filled.
  p *= (1.0 - k * r2) / (1.0 - k * 0.28);
  return p / vec2(aspect, 1.0) + 0.5;
}
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  if (strength <= 0.0) { outputColor = vec4(inputColor.rgb * fade, inputColor.a); return; }
  vec2 du = rlDistort(uv, 0.11 * strength);
  vec2 fromCentre = (du - 0.5) * vec2(aspect, 1.0);
  float edge = dot(fromCentre, fromCentre) * 2.0;
  vec2 dir = fromCentre / max(length(fromCentre), 1e-4);
  // A quarter of a pixel of fringing mid-frame, about a pixel in the corners.
  vec2 shift = dir / vec2(aspect, 1.0) * texelSize.y * (0.15 + 0.8 * edge) * strength;
  vec4 g = texture2D(inputBuffer, du);
  float r = texture2D(inputBuffer, du + shift).r;
  float b = texture2D(inputBuffer, du - shift).b;
  outputColor = vec4(vec3(r, g.g, b) * fade, g.a);
}
`

/**
 * The onboard lens (strength), and the fade to black where the opening loop wraps (fade: 1 shows
 * the picture). The fade is applied here, after tone mapping, so the picture dims evenly: scaled
 * before it, the sun and its glitter (thousands of times the sky) stayed as glowing blobs on a
 * black frame.
 */
export class OnboardLensEffect extends Effect {
  constructor() {
    super('RocketOnboardLens', LENS_FRAG, {
      blendFunction: BlendFunction.SET,
      attributes: EffectAttribute.CONVOLUTION,
      uniforms: new Map<string, T.Uniform>([
        ['strength', new T.Uniform(0)],
        ['fade', new T.Uniform(1)],
      ]),
    })
  }
  set strength(value: number) {
    ;(this.uniforms.get('strength') as T.Uniform<number>).value = value
  }
  set fade(value: number) {
    ;(this.uniforms.get('fade') as T.Uniform<number>).value = value
  }
}
