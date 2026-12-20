/**
 * The sea around the droneship.
 *
 * Waves: a Phillips spectrum (wind speed and direction from SEA in vehicle-spec.ts, scaled to
 * the sea-state-3 significant wave height) evolved with the deep-water dispersion relation and
 * turned into height, slopes and the divergence of the horizontal displacement by an inverse
 * FFT on the GPU every frame (Tessendorf, "Simulating Ocean Water", 2001). Two real fields are
 * packed into each complex transform, so one RGBA texture carries all four.
 *
 * Shading: a takram atmosphere material. The reflection samples the physical sky captured at the
 * droneship (Bruneton's precomputed scattering, rendered once into a cube map), and the sun and
 * sky irradiance come from the same atmosphere, with Schlick Fresnel, a GGX sun glint whose
 * roughness widens with distance (the glitter path), a deep-water body colour, whitecaps where
 * the surface compresses, and the white water of the droneship's four thrusters. 示意: the
 * thruster wash and whitecap thresholds are art choices.
 */

import { AtmosphereMaterialBase } from '@takram/three-atmosphere'
import { common, definitions, runtime } from '@takram/three-atmosphere/shaders/bruneton'
import { resolveIncludes } from '@takram/three-geospatial'
import { raySphereIntersection } from '@takram/three-geospatial/shaders'
import * as T from 'three'

import { NOISE_GLSL } from './glsl'
import { DRONESHIP, EARTH, SEA } from './vehicle-spec'

const FULLSCREEN = new T.BufferGeometry()
FULLSCREEN.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))

const PASS_VERT = /* glsl */ `
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
`

const CMUL = /* glsl */ `
vec2 cmul(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
`

const SPECTRUM_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D h0Tex;
uniform float uTime;
uniform float uN;
uniform float uL;
out vec4 outColor;
${CMUL}
void main() {
  vec2 coord = floor(gl_FragCoord.xy);
  vec2 n = vec2(coord.x < uN * 0.5 ? coord.x : coord.x - uN, coord.y < uN * 0.5 ? coord.y : coord.y - uN);
  vec2 k = 6.283185307 * n / uL;
  float kl = max(length(k), 1e-6);
  vec4 h0 = texelFetch(h0Tex, ivec2(coord), 0);
  float w = sqrt(9.81 * kl);
  float c = cos(w * uTime);
  float s = sin(w * uTime);
  vec2 hk = cmul(h0.xy, vec2(c, s)) + cmul(h0.zw, vec2(c, -s));
  vec2 ikx = vec2(-k.x * hk.y, k.x * hk.x);
  vec2 ikz = vec2(-k.y * hk.y, k.y * hk.x);
  vec2 dv = kl * hk;
  // Two real fields per complex transform: A + iB.
  vec2 c1 = hk + vec2(-ikx.y, ikx.x);
  vec2 c2 = ikz + vec2(-dv.y, dv.x);
  if (n.x == 0.0 && n.y == 0.0) { c1 = vec2(0.0); c2 = vec2(0.0); }
  outColor = vec4(c1, c2);
}
`

const BUTTERFLY_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uInput;
uniform float uN;
uniform float uSub;
out vec4 outColor;
${CMUL}
void main() {
  #ifdef HORIZONTAL
  float index = floor(gl_FragCoord.x);
  #else
  float index = floor(gl_FragCoord.y);
  #endif
  float halfSub = uSub * 0.5;
  float evenIndex = floor(index / uSub) * halfSub + mod(index, halfSub);
  #ifdef HORIZONTAL
  vec4 even = texelFetch(uInput, ivec2(int(evenIndex), int(gl_FragCoord.y)), 0);
  vec4 odd = texelFetch(uInput, ivec2(int(evenIndex + uN * 0.5), int(gl_FragCoord.y)), 0);
  #else
  vec4 even = texelFetch(uInput, ivec2(int(gl_FragCoord.x), int(evenIndex)), 0);
  vec4 odd = texelFetch(uInput, ivec2(int(gl_FragCoord.x), int(evenIndex + uN * 0.5)), 0);
  #endif
  // Inverse transform: positive exponent.
  float arg = 6.283185307 * index / uSub;
  vec2 tw = vec2(cos(arg), sin(arg));
  outColor = vec4(even.xy + cmul(tw, odd.xy), even.zw + cmul(tw, odd.zw));
}
`

const FINAL_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uInput;
out vec4 outColor;
void main() {
  vec4 r = texelFetch(uInput, ivec2(gl_FragCoord.xy), 0);
  // (dh/dx, dh/dz, h, divergence of the horizontal displacement)
  outColor = vec4(r.y, r.z, r.x, r.w);
}
`

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Initial spectrum h0(k) and conj(h0(−k)), scaled to the significant wave height. */
export function buildSpectrum(size: number, patch: number) {
  const random = mulberry32(20261219)
  const gauss = () => {
    const u = Math.max(1e-9, random())
    const v = random()
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
  }
  const g = 9.81
  const windLength = (SEA.windSpeed * SEA.windSpeed) / g
  const toward = (SEA.windTowardDeg * Math.PI) / 180
  // Ship frame: X north, Z east. Texture u follows X, v follows Z.
  const wx = Math.cos(toward)
  const wz = Math.sin(toward)
  const small = 0.4 // m, suppress capillary-scale waves
  const h0re = new Float32Array(size * size)
  const h0im = new Float32Array(size * size)
  let variance = 0
  for (let m = 0; m < size; m++) {
    for (let n = 0; n < size; n++) {
      const kx = (2 * Math.PI * (n < size / 2 ? n : n - size)) / patch
      const kz = (2 * Math.PI * (m < size / 2 ? m : m - size)) / patch
      const k = Math.hypot(kx, kz)
      let p = 0
      if (k > 1e-6) {
        const cos = (kx * wx + kz * wz) / k
        p = (Math.exp(-1 / ((k * windLength) ** 2)) / k ** 4) * cos * cos * Math.exp(-((k * small) ** 2))
        if (cos < 0) p *= 0.2
      }
      const amp = Math.sqrt(p / 2)
      const i = m * size + n
      h0re[i] = gauss() * amp
      h0im[i] = gauss() * amp
      variance += 2 * (h0re[i] ** 2 + h0im[i] ** 2)
    }
  }
  const scale = SEA.significantWaveHeight / 4 / Math.sqrt(Math.max(variance, 1e-12))
  const data = new Float32Array(size * size * 4)
  for (let m = 0; m < size; m++) {
    for (let n = 0; n < size; n++) {
      const i = m * size + n
      const j = ((size - m) % size) * size + ((size - n) % size)
      data[i * 4] = h0re[i] * scale
      data[i * 4 + 1] = h0im[i] * scale
      data[i * 4 + 2] = h0re[j] * scale
      data[i * 4 + 3] = -h0im[j] * scale
    }
  }
  return data
}

/** GPU inverse FFT of the evolving spectrum. */
export class OceanWaves {
  readonly size: number
  readonly patch: number
  readonly texture: T.Texture
  private readonly h0: T.DataTexture
  private readonly ping: T.WebGLRenderTarget
  private readonly pong: T.WebGLRenderTarget
  private readonly output: T.WebGLRenderTarget
  private readonly scene = new T.Scene()
  private readonly camera = new T.Camera()
  private readonly quad: T.Mesh
  private readonly spectrum: T.RawShaderMaterial
  private readonly horizontal: T.RawShaderMaterial
  private readonly vertical: T.RawShaderMaterial
  private readonly finalize: T.RawShaderMaterial

  constructor(renderer: T.WebGLRenderer, size = 256, patch = 250) {
    this.size = size
    this.patch = patch
    const floatOk = renderer.extensions.has('EXT_color_buffer_float')
    const type = floatOk ? T.FloatType : T.HalfFloatType
    this.h0 = new T.DataTexture(buildSpectrum(size, patch), size, size, T.RGBAFormat, T.FloatType)
    this.h0.minFilter = T.NearestFilter
    this.h0.magFilter = T.NearestFilter
    this.h0.needsUpdate = true
    const target = () =>
      new T.WebGLRenderTarget(size, size, {
        type,
        format: T.RGBAFormat,
        minFilter: T.NearestFilter,
        magFilter: T.NearestFilter,
        depthBuffer: false,
        generateMipmaps: false,
      })
    this.ping = target()
    this.pong = target()
    this.output = new T.WebGLRenderTarget(size, size, {
      type: T.HalfFloatType,
      format: T.RGBAFormat,
      minFilter: T.LinearMipmapLinearFilter,
      magFilter: T.LinearFilter,
      wrapS: T.RepeatWrapping,
      wrapT: T.RepeatWrapping,
      depthBuffer: false,
      generateMipmaps: true,
      anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
    })
    this.texture = this.output.texture
    const raw = (fragmentShader: string, uniforms: Record<string, T.IUniform>, defines: Record<string, string> = {}) =>
      new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: PASS_VERT, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false })
    this.spectrum = raw(SPECTRUM_FRAG, {
      h0Tex: { value: this.h0 },
      uTime: { value: 0 },
      uN: { value: size },
      uL: { value: patch },
    })
    this.horizontal = raw(BUTTERFLY_FRAG, { uInput: { value: null }, uN: { value: size }, uSub: { value: 2 } }, { HORIZONTAL: '1' })
    this.vertical = raw(BUTTERFLY_FRAG, { uInput: { value: null }, uN: { value: size }, uSub: { value: 2 } })
    this.finalize = raw(FINAL_FRAG, { uInput: { value: null } })
    this.quad = new T.Mesh(FULLSCREEN, this.spectrum)
    this.quad.frustumCulled = false
    this.scene.add(this.quad)
  }

  update(renderer: T.WebGLRenderer, time: number) {
    const previous = renderer.getRenderTarget()
    const autoClear = renderer.autoClear
    renderer.autoClear = false
    let read = this.ping
    let write = this.pong
    this.spectrum.uniforms.uTime.value = time
    this.quad.material = this.spectrum
    renderer.setRenderTarget(read)
    renderer.render(this.scene, this.camera)
    const passes = Math.round(Math.log2(this.size))
    for (const material of [this.horizontal, this.vertical]) {
      this.quad.material = material
      for (let i = 0; i < passes; i++) {
        material.uniforms.uInput.value = read.texture
        material.uniforms.uSub.value = 2 ** (i + 1)
        renderer.setRenderTarget(write)
        renderer.render(this.scene, this.camera)
        const swap = read
        read = write
        write = swap
      }
    }
    this.quad.material = this.finalize
    this.finalize.uniforms.uInput.value = read.texture
    renderer.setRenderTarget(this.output)
    renderer.render(this.scene, this.camera)
    renderer.setRenderTarget(previous)
    renderer.autoClear = autoClear
  }

  dispose() {
    this.h0.dispose()
    this.ping.dispose()
    this.pong.dispose()
    this.output.dispose()
    this.spectrum.dispose()
    this.horizontal.dispose()
    this.vertical.dispose()
    this.finalize.dispose()
  }
}

const OCEAN_VERT = /* glsl */ `
precision highp float;
uniform mat4 modelMatrix;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
uniform sampler2D oceanTex;
uniform float patchSize;
uniform float earthRadius;
uniform float displacement;
uniform float deckHeight;
uniform vec3 cameraLocal;
uniform float uTime;
in vec3 position;
out vec3 vWorld;
out vec2 vLocal;
out float vFragDepth;
void main() {
  vec2 xz = position.xz;
  float d = length(xz - cameraLocal.xz);
  float r = length(xz);
  // The polar grid's spacing grows with the distance from the ship; sample the wave height from
  // a mip level as coarse as the grid, and let the swell go where the grid can no longer carry it
  // (sampled too sparsely both drew concentric moiré rings on the far sea).
  float spacing = 0.045 * (r + 10.87);
  float lod = log2(max(1.0, spacing / (patchSize / 256.0)));
  float w = displacement * (1.0 - smoothstep(250.0, 900.0, d));
  float h = textureLod(oceanTex, xz / patchSize, lod).z * w;
  // Long swell under the wind sea (示意: 80 m and 115 m, 0.3 m and 0.18 m amplitude).
  vec2 k1 = vec2(cos(1.48), sin(1.48)) * 0.0785;
  vec2 k2 = vec2(cos(1.15), sin(1.15)) * 0.0546;
  h += (0.3 * sin(dot(k1, xz) - 0.878 * uTime) + 0.18 * sin(dot(k2, xz) - 0.732 * uTime + 1.7)) * (1.0 - smoothstep(300.0, 650.0, r));
  // Far away, lift the sea well above the sky model's sea level (the deck height): its ground
  // horizon carries a thin artifact line that otherwise shows wherever our horizon dips below it.
  float lift = deckHeight * smoothstep(1000.0, 5000.0, r) + 25.0 * smoothstep(4000.0, 30000.0, r);
  vec3 p = vec3(xz.x, h + lift - dot(xz, xz) / (2.0 * earthRadius), xz.y);
  vec4 world = modelMatrix * vec4(p, 1.0);
  vWorld = world.xyz;
  vLocal = xz;
  gl_Position = projectionMatrix * viewMatrix * world;
  vFragDepth = 1.0 + gl_Position.w;
}
`

const OCEAN_FRAG = /* glsl */ `
precision highp float;
precision highp sampler3D;

#include "core/raySphereIntersection"
#include "bruneton/definitions"

uniform AtmosphereParameters ATMOSPHERE;
uniform vec3 SUN_SPECTRAL_RADIANCE_TO_LUMINANCE;
uniform vec3 SKY_SPECTRAL_RADIANCE_TO_LUMINANCE;
uniform sampler2D transmittance_texture;
uniform sampler3D scattering_texture;
uniform sampler2D irradiance_texture;
uniform sampler3D single_mie_scattering_texture;
uniform sampler3D higher_order_scattering_texture;

#include "bruneton/common"
#include "bruneton/runtime"

uniform mat4 modelMatrix;
uniform vec3 cameraPosition;
uniform mat4 worldToECEFMatrix;
uniform vec3 altitudeCorrection;
uniform vec3 sunDirection;
uniform float logDepthBufFC;
uniform sampler2D oceanTex;
uniform float patchSize;
uniform float earthRadius;
uniform float uTime;
uniform vec3 plumeLightPos;
uniform vec3 plumeLightColor;
uniform vec3 deckLightPos;
uniform vec3 deckLightColor;
uniform vec4 thrusters[4];
uniform vec2 hullHalf;
uniform float foamAmount;
uniform samplerCube skyCube;
uniform float seaTilt;
uniform float glintMax;

in vec3 vWorld;
in vec2 vLocal;
in float vFragDepth;

layout(location = 0) out vec4 outColor;
#include <mrt_layout>

${NOISE_GLSL}

float ggx(float NoH, float a) {
  float a2 = a * a;
  float d = NoH * NoH * (a2 - 1.0) + 1.0;
  return a2 / (PI * d * d);
}
float smithG(float NoV, float NoL, float a) {
  float k = a * 0.5;
  return NoL / (NoL * (1.0 - k) + k) * NoV / (NoV * (1.0 - k) + k);
}

float thrusterWash(vec2 p) {
  float total = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 origin = thrusters[i].xy;
    vec2 dir = vec2(cos(thrusters[i].z), sin(thrusters[i].z));
    vec2 d = p - origin;
    float along = dot(d, dir);
    float across = dot(d, vec2(-dir.y, dir.x));
    // Short, churned white water off the thruster (15-30 m), spreading as it goes, and a boil.
    float width = 2.2 + 0.35 * max(along, 0.0);
    float jet = smoothstep(1.0, 0.35, abs(across) / width) * exp(-max(along, 0.0) / (11.0 * thrusters[i].w)) * smoothstep(-4.0, 1.0, along);
    float boil = exp(-dot(d, d) / 16.0);
    total += max(jet, boil) * thrusters[i].w;
  }
  return total;
}

void main() {
  vec3 toCamera = cameraPosition - vWorld;
  float dist = length(toCamera);
  vec3 V = toCamera / dist;

  // Slopes from two scales of the same FFT patch (the second rotated) to hide the tiling.
  vec4 s1 = texture(oceanTex, vLocal / patchSize);
  mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
  vec4 s2 = texture(oceanTex, rot * vLocal / (patchSize * 0.27) + 0.37);
  // Large, slow variation (gusts and slicks) so the patch does not read as a tile from altitude.
  float macro = rlNoise2(vLocal * 0.0018 + 3.1);
  float slick = 0.6 * smoothstep(0.64, 0.8, rlFbm2(vLocal * vec2(0.0016, 0.0032) + 7.0, 2));
  // Far away the resolved bumps fade; what they did goes into the roughness instead: the fine
  // cascade is gone by 450 m, the coarse one mostly by 2.5 km (both repeat and draw moiré rings
  // at grazing angles otherwise).
  float far = smoothstep(120.0, 2600.0, dist);
  float fine = 1.0 - smoothstep(150.0, 450.0, dist);
  float coarse = mix(1.0, 0.22, smoothstep(300.0, 2500.0, dist));
  vec2 slope = (s1.xy * mix(0.75, 1.2, macro) * coarse + (transpose(rot) * s2.xy) * 0.5 * fine) * (1.0 - 0.45 * slick);
  // The swell's slope (same waves as the vertex shader).
  vec2 k1 = vec2(cos(1.48), sin(1.48)) * 0.0785;
  vec2 k2 = vec2(cos(1.15), sin(1.15)) * 0.0546;
  slope += k1 * (0.3 * cos(dot(k1, vLocal) - 0.878 * uTime)) + k2 * (0.18 * cos(dot(k2, vLocal) - 0.732 * uTime + 1.7));
  slope += vLocal / earthRadius;
  vec3 nLocal = normalize(vec3(-slope.x, 1.0, -slope.y));
  vec3 N = normalize(mat3(modelMatrix) * nLocal);
  vec3 up = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0));
  if (dot(N, V) < 0.02) N = normalize(N + V * (0.02 - dot(N, V)));

  mat3 toECEF = mat3(worldToECEFMatrix);
  vec3 pECEF = ((worldToECEFMatrix * vec4(vWorld, 1.0)).xyz + altitudeCorrection) * METER_TO_LENGTH_UNIT;
  vec3 sunWorld = normalize(transpose(toECEF) * sunDirection);

  // Sky reflected along the mirror direction, from the sky captured at the droneship (no sun
  // disc; the sun is the glint below). Kept at least 2° above the horizon: right at the
  // horizon the capture blends in the dark ground below it, which drew dark dashes where calm
  // patches lie flat on the horizon.
  // Masking: seen at a grazing angle, the wave faces turned toward the eye fill the view, and
  // they mirror sky well above the horizon. Where the waves are below a pixel (or faded out),
  // tilt the reflecting normal toward the eye by about the rms slope (sea state 3, Cox-Munk:
  // about 0.14 in one direction), so the far sea does not mirror the bright horizon sky.
  vec3 Vh = V - up * dot(V, up);
  float vh = length(Vh);
  vec3 Nr = N;
  if (vh > 1e-4) Nr = normalize(N + Vh / vh * seaTilt * (0.3 + 0.7 * (1.0 - fine)));
  vec3 R = reflect(-V, Nr);
  float below = dot(R, up);
  if (below < 0.035) R = normalize(R + up * (0.035 - below));
  float lodish = clamp(log2(max(dist, 1.0) / 12.0) / 9.0, 0.0, 1.0);
  vec3 sky = textureLod(skyCube, R, lodish * 2.0).rgb;

  float NoV = clamp(dot(N, V), 1e-3, 1.0);
  float fresnel = 0.02 + 0.98 * pow(1.0 - clamp(dot(Nr, V), 1e-3, 1.0), 5.0);

  // One atmosphere lookup: sun irradiance on a surface facing the sun, and the sky irradiance;
  // the normal-dependent parts are applied here.
  vec3 skyAtSun;
  vec3 sunPerp = GetSunAndSkyIrradiance(pECEF, sunDirection, sunDirection, skyAtSun);
  float sunUp = dot(sunWorld, up);
  vec3 skyBase = skyAtSun * 2.0 / (1.0 + sunUp);
  vec3 sunIrradiance = sunPerp * max(dot(N, sunWorld), 0.0);
  vec3 skyIrradiance = skyBase * (1.0 + dot(N, up)) * 0.5;

  // Deep water seen from above: a dark blue-green body colour, plus light scattered through
  // thin wave crests on the side away from the sun. The light that comes back out of the water
  // does not follow the slope of each facet: looking down from the stage a few hundred metres
  // up, shading the body by the facets drew the sea as brown wrinkled leather. Steep views use
  // the level surface; low views keep the facets (the deck cameras' sea is unchanged).
  float steep = smoothstep(0.25, 0.75, dot(V, up));
  vec3 Nb = normalize(mix(N, up, steep));
  vec3 bodyLight = sunPerp * max(dot(Nb, sunWorld), 0.0) + skyBase * (1.0 + dot(Nb, up)) * 0.5;
  vec3 body = mix(vec3(0.0035, 0.012, 0.018), vec3(0.003, 0.011, 0.02), steep) * bodyLight / PI;
  float crest = clamp(s1.z * 0.9 + 0.2, 0.0, 1.0);
  float through = pow(clamp(dot(V, -sunWorld) * 0.5 + 0.5, 0.0, 1.0), 4.0);
  body += vec3(0.003, 0.022, 0.02) * crest * through * dot(sunPerp, vec3(0.3333)) / PI * 0.35 * (1.0 - far);

  // Sun glint. Roughness grows with distance: unresolved waves widen the glitter path.
  // Unresolved waves become roughness rather than a pressed-paper pattern.
  float alpha = sqrt(0.065 * 0.065 + 0.018 * (1.0 - coarse) + 0.004 * (1.0 - fine)) * (1.0 - 0.3 * slick);
  vec3 H = normalize(sunWorld + V);
  float NoL = max(dot(N, sunWorld), 0.0);
  float NoH = max(dot(N, H), 0.0);
  float VoH = max(dot(V, H), 0.0);
  float fSun = 0.02 + 0.98 * pow(1.0 - VoH, 5.0);
  vec3 glint = ggx(NoH, alpha) * smithG(NoV, NoL, alpha) * fSun / (4.0 * NoV) * sunPerp;
  // Clipped like the sun itself, so the glitter path glows instead of blooming into a pillar.
  float gm = max(glint.r, max(glint.g, glint.b));
  if (gm > glintMax) glint *= glintMax / gm;

  vec3 color = mix(body, sky, fresnel) + glint;

  // Foam: compressed crests (whitecaps), and near the ship the thrusters' wash and the hull's
  // waterline (skipped further out, where it cannot show).
  float jacobian = 1.0 - 1.35 * (s1.w * mix(0.8, 1.15, macro) + s2.w * 0.5);
  float caps = smoothstep(0.42, 0.1, jacobian) * (0.55 + 0.45 * rlNoise2(vLocal * 0.35 + uTime * 0.15));
  // Far whitecaps are below a pixel; at grazing angles their diffuse white is darker than the
  // sky the water mirrors, so left in they read as dark dashes on the horizon.
  float foam = caps * 0.8 * (1.0 - smoothstep(700.0, 2500.0, dist));
  float nearShip = length(vLocal) < 260.0 ? 1.0 : 0.0;
  if (nearShip > 0.5) {
    vec2 outside = max(abs(vLocal) - hullHalf, 0.0);
    float hullDist = length(outside);
    float wash = thrusterWash(vLocal) * foamAmount;
    float churn = rlFbm2(vLocal * 0.18 + vec2(uTime * 0.4, -uTime * 0.25), 3);
    float hullFoam = exp(-hullDist / 2.2) * smoothstep(0.35, 0.75, rlFbm2(vLocal * 0.5 + uTime * 0.3, 2));
    foam += wash * smoothstep(0.3, 0.75, churn + wash * 0.25) + hullFoam * 0.7;
  }
  foam = clamp(foam, 0.0, 1.0) * (1.0 - smoothstep(1500.0, 6000.0, dist) * 0.7);
  vec3 foamColor = vec3(0.82, 0.86, 0.88) * (sunIrradiance + skyIrradiance) / PI;
  // Aerated water round the thrusters' white water: a pale green-blue under the surface.
  if (nearShip > 0.5) {
    float aerated = clamp(thrusterWash(vLocal * 0.85) * foamAmount * 1.3, 0.0, 1.0) * (1.0 - foam);
    color = mix(color, vec3(0.03, 0.12, 0.11) * (sunIrradiance + skyIrradiance) / PI + sky * 0.04, aerated * 0.55);
  }
  color = mix(color, foamColor, foam * 0.92);

  // The landing plume lights the water: diffuse on foam and body, and an orange glitter path.
  for (int i = 0; i < 2; i++) {
    vec3 lp = i == 0 ? plumeLightPos : deckLightPos;
    vec3 lc = i == 0 ? plumeLightColor : deckLightColor;
    vec3 toLight = lp - vWorld;
    float d2 = max(dot(toLight, toLight), 4.0);
    vec3 E = lc / d2;
    if (dot(E, vec3(1.0)) < 1e-5) continue;
    vec3 Lp = toLight * inversesqrt(d2);
    float nl = max(dot(N, Lp), 0.0);
    vec3 Hp = normalize(Lp + V);
    float a2 = 0.16;
    vec3 spec = ggx(max(dot(N, Hp), 0.0), a2) * smithG(NoV, nl, a2) * (0.02 + 0.98 * pow(1.0 - max(dot(V, Hp), 0.0), 5.0)) / (4.0 * NoV) * E * nl;
    color += spec + E * nl * (mix(vec3(0.004, 0.012, 0.016), vec3(0.8), foam)) / PI;
  }

  outColor = vec4(color, 1.0);
  gl_FragDepth = log2(vFragDepth) * logDepthBufFC * 0.5;
  #include <mrt_output>
}
`

export type OceanUniforms = {
  oceanTex: T.IUniform<T.Texture | null>
  patchSize: T.IUniform<number>
  earthRadius: T.IUniform<number>
  displacement: T.IUniform<number>
  deckHeight: T.IUniform<number>
  cameraLocal: T.IUniform<T.Vector3>
  uTime: T.IUniform<number>
  plumeLightPos: T.IUniform<T.Vector3>
  plumeLightColor: T.IUniform<T.Vector3>
  deckLightPos: T.IUniform<T.Vector3>
  deckLightColor: T.IUniform<T.Vector3>
  thrusters: T.IUniform<Array<T.Vector4>>
  hullHalf: T.IUniform<T.Vector2>
  foamAmount: T.IUniform<number>
  skyCube: T.IUniform<T.Texture | null>
  seaTilt: T.IUniform<number>
  glintMax: T.IUniform<number>
  logDepthBufFC: T.IUniform<number>
}

/**
 * Four thrusters at the hull corners: (x, z, direction the wash leaves in the xz plane,
 * strength). Holding station against the wind and the drift, they push the hull upwind, so the
 * wash leaves downwind, unevenly (some work harder than others). 示意
 */
function thrusterLayout(): Array<T.Vector4> {
  const x = DRONESHIP.hullWidth * 0.36
  const z = DRONESHIP.length * 0.43
  const downwind = Math.atan2(Math.sin((SEA.windTowardDeg * Math.PI) / 180), Math.cos((SEA.windTowardDeg * Math.PI) / 180))
  return [
    new T.Vector4(x, z, downwind + 0.25, 1.0),
    new T.Vector4(-x, z, downwind - 0.15, 0.55),
    new T.Vector4(x, -z, downwind + 0.4, 0.8),
    new T.Vector4(-x, -z, downwind - 0.3, 1.05),
  ]
}

export class OceanMaterial extends AtmosphereMaterialBase {
  declare uniforms: AtmosphereMaterialBase['uniforms'] & OceanUniforms

  constructor() {
    super({
      name: 'RocketLandingOcean',
      glslVersion: T.GLSL3,
      vertexShader: OCEAN_VERT,
      fragmentShader: resolveIncludes(OCEAN_FRAG, {
        core: { raySphereIntersection },
        bruneton: { common, definitions, runtime },
      }),
      uniforms: {
        oceanTex: { value: null },
        patchSize: { value: 250 },
        earthRadius: { value: EARTH.radius },
        displacement: { value: 1 },
        deckHeight: { value: DRONESHIP.freeboard },
        cameraLocal: { value: new T.Vector3() },
        uTime: { value: 0 },
        plumeLightPos: { value: new T.Vector3(0, 1e6, 0) },
        plumeLightColor: { value: new T.Vector3() },
        deckLightPos: { value: new T.Vector3(0, 1e6, 0) },
        deckLightColor: { value: new T.Vector3() },
        thrusters: { value: thrusterLayout() },
        hullHalf: { value: new T.Vector2(DRONESHIP.hullWidth / 2, DRONESHIP.length / 2) },
        foamAmount: { value: 1 },
        skyCube: { value: null },
        seaTilt: { value: 0.12 },
        glintMax: { value: 3 },
        logDepthBufFC: { value: 0 },
      },
      depthWrite: true,
      depthTest: true,
      // Near the horizon thin triangles can turn their backs to the camera; keep them.
      side: T.DoubleSide,
    })
  }
}

/** A polar grid around the ship, dense near the hull and reaching past the horizon. */
export function oceanGeometry(rings = 220, segments = 192, growth = 0.045, scale = 10.87) {
  const positions: Array<number> = [0, 0, 0]
  const indices: Array<number> = []
  for (let ring = 1; ring <= rings; ring++) {
    const r = scale * (Math.exp(growth * ring) - 1)
    for (let s = 0; s < segments; s++) {
      const a = ((s + (ring % 2) * 0.5) / segments) * Math.PI * 2
      positions.push(r * Math.cos(a), 0, r * Math.sin(a))
    }
  }
  const at = (ring: number, s: number) => (ring === 0 ? 0 : 1 + (ring - 1) * segments + (((s % segments) + segments) % segments))
  for (let s = 0; s < segments; s++) indices.push(0, at(1, s + 1), at(1, s))
  for (let ring = 1; ring < rings; ring++) {
    for (let s = 0; s < segments; s++) {
      const a = at(ring, s)
      const b = at(ring, s + 1)
      const c = at(ring + 1, s)
      const d = at(ring + 1, s + 1)
      indices.push(a, b, c, b, d, c)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.boundingSphere = new T.Sphere(new T.Vector3(), scale * (Math.exp(growth * rings) - 1))
  return geometry
}
