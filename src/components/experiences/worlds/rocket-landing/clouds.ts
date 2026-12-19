/**
 * Two cloud layers over the sea, drawn on a large inside-out sphere that follows the camera:
 * broken cumulus around 1.8 km and wisps of cirrus around 9 km. Rays are intersected with
 * spherical shells, so the layers bend down to the horizon; coverage is fBm noise fixed to the
 * sea (it does not swim with the camera). Lit by the same low sun as everything else: the side
 * toward the sun warm, the far side blue-grey, cirrus near the sun pink-orange.
 *
 * 示意 (art, not weather): heights, coverage and colours are choices for the golden-hour look.
 * The sky above the droneship is kept clear (no cloud within about 4 km of the ship) so the
 * downward and upward shots of the landing are not hidden.
 */

import * as T from 'three'

import { bakeTextures } from './bake'
import { NOISE_GLSL } from './glsl'
import { EARTH } from './vehicle-spec'

const VERT = /* glsl */ `
varying vec3 vDir;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vDir = world.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}
`

const FRAG = /* glsl */ `
uniform mat3 worldToShip;
uniform vec2 cameraXZ;
uniform float cameraHeight;
uniform vec3 sunShip;
uniform vec3 sunColor;
uniform vec3 skyColor;
uniform vec3 hazeColor;
uniform vec3 hazeSun;
uniform float uTime;
uniform float clearRadius;
varying vec3 vDir;
#include <common>
#include <logdepthbuf_pars_fragment>
${NOISE_GLSL}

const float RE = ${EARTH.radius.toFixed(1)};

float shellDistance(vec3 d, float h) {
  float rc = RE + cameraHeight;
  float rh = RE + h;
  float b = rc * d.y;
  float disc = b * b + rh * rh - rc * rc;
  if (disc < 0.0) return -1.0;
  return -b + sqrt(disc);
}

// Coverage field of the broken cumulus (0..1, above about 0.5 there is cloud), baked once over
// 60 km round the ship (CLOUD_BAKE); its excess over the threshold sets how tall the cloud stands
// above its 1.8 km base (up to about 900 m), so seen edge-on the layer reads as heaped puffs, not
// flat streaks. The layer drifts east at under a metre a second.
uniform sampler2D cumulusTex;
vec2 cumulusUv(vec2 p) {
  return (p - vec2(uTime * 0.76, 0.0)) / 60000.0 + 0.5;
}
float cumulusField(vec2 p) {
  return texture2D(cumulusTex, cumulusUv(p)).r * 1.25;
}
// The same field, coarser (for the shadow toward the sun).
float cumulusShadow(vec2 p) {
  return texture2D(cumulusTex, cumulusUv(p), 2.0).r * 1.25;
}

float cirrus(vec2 p) {
  // Wisps drawn out along the upper wind (roughly south-west to north-east), broken up.
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  vec2 q = rot * p;
  q *= vec2(1.0 / 9000.0, 1.0 / 3200.0);
  float n = rlFbm2(q + vec2(uTime * 0.0004, 0.0), OCTAVES - 1);
  float m = rlNoise2(p / 22000.0 + 4.0);
  float breakup = rlFbm2(p / 1800.0 + 9.0, 3);
  return smoothstep(0.56, 0.82, n) * smoothstep(0.42, 0.7, m) * smoothstep(0.3, 0.65, breakup);
}

void main() {
  #include <logdepthbuf_fragment>
  vec3 d = normalize(worldToShip * normalize(vDir));
  // Below the horizon the sea hides the layers: stop before any noise (the dome writes log
  // depth, so the depth test cannot cull it early).
  if (d.y < -0.02) discard;
  vec3 sun = normalize(sunShip);
  vec2 sunH = normalize(sun.xz + 1e-5);
  float toSun = dot(normalize(d.xz + 1e-5), sunH);
  float sunScatter = pow(max(dot(d, sun), 0.0), 6.0);
  vec3 color = vec3(0.0);
  float alpha = 0.0;

  // Cirrus (behind).
  float tc = shellDistance(d, 9000.0);
  if (tc > 0.0) {
    vec2 p = cameraXZ + d.xz * tc;
    float c = cirrus(p) * 0.2;
    float far = 1.0 - exp(-tc / 90000.0);
    vec3 lit = sunColor * vec3(1.0, 0.8, 0.68) * (0.08 + 0.25 * max(toSun, 0.0) + 0.6 * sunScatter);
    vec3 col = mix(lit + skyColor * 0.3, mix(hazeColor, hazeSun, max(toSun, 0.0)), far * 0.7);
    float a = c * smoothstep(-0.005, 0.05, d.y);
    color = col * a;
    alpha = a;
  }

  // Broken cumulus (in front): three shells through the layer, top down, each showing the clouds
  // that reach that high. Sunlit tops warm (#FFD2A0), bases blue-grey (#5B6782), shaded where
  // the cloud toward the sun is taller.
  if (cameraHeight < 1800.0) {
    float cover = 0.52;
    for (int k = SHELLS - 1; k >= 0; k--) {
      float level = SHELLS > 1 ? float(k) / float(SHELLS - 1) : 0.0;
      float h = 1800.0 + 820.0 * level;
      float tl = shellDistance(d, h);
      if (tl <= 0.0) continue;
      vec2 p = cameraXZ + d.xz * tl;
      float clear = smoothstep(clearRadius, clearRadius * 2.2, length(p));
      if (clear < 0.001) continue;
      float f = cumulusField(p);
      // Height this cloud reaches, as a share of the layer.
      float tall = (f - cover) / 0.2;
      float dens = smoothstep(level - 0.05, level + 0.18, tall) * clear;
      if (dens < 0.002) continue;
      float towardSun = (cumulusShadow(p + sunH * 320.0) - cover) / 0.2;
      float shadow = smoothstep(level, level + 0.5, towardSun);
      float lit = clamp(0.35 + 0.65 * level + 0.35 * (tall - level) - 0.65 * shadow, 0.0, 1.0);
      vec3 sunSide = sunColor * vec3(1.0, 0.82, 0.63) * (0.22 + 0.55 * sunScatter) * (0.65 + 0.55 * max(toSun, 0.0));
      vec3 shade = skyColor * vec3(0.82, 0.9, 1.08) * (0.5 + 0.25 * level);
      vec3 col = mix(shade, sunSide + skyColor * 0.25, lit);
      float far = 1.0 - exp(-tl / 26000.0);
      col = mix(col, mix(hazeColor, hazeSun, max(toSun, 0.0)), far);
      float a = dens * (0.9 - 0.8 * far) * smoothstep(0.0, 0.06, d.y);
      color = col * a + color * (1.0 - a);
      alpha = a + alpha * (1.0 - a);
    }
  }
  if (alpha < 0.002) discard;
  gl_FragColor = vec4(color, alpha);
}
`

/** The cumulus coverage over 60 km (tiling: the field is cross-faded into itself at the edges). */
const CLOUD_BAKE = /* glsl */ `
float field(vec2 p) {
  vec2 q = p / 950.0;
  vec2 warp = vec2(rlFbm2(q * 0.6 + 3.1, 2), rlFbm2(q * 0.6 + 8.7, 2)) - 0.5;
  float n = rlFbm2(q + warp * 0.9, 5);
  float big = rlNoise2(p / 16000.0 + 1.7);
  return n + 0.12 * smoothstep(0.35, 0.7, big);
}
void bake(vec2 uv, out vec4 c[1]) {
  vec2 p = (uv - 0.5) * 60000.0;
  vec2 w = smoothstep(0.8, 1.0, uv);
  float a = mix(field(p), field(p - vec2(60000.0, 0.0)), w.x);
  float b = mix(field(p - vec2(0.0, 60000.0)), field(p - vec2(60000.0)), w.x);
  c[0] = vec4(mix(a, b, w.y) / 1.25, 0.0, 0.0, 1.0);
}
`

export function buildClouds(renderer: T.WebGLRenderer, quality: 'high' | 'low' = 'high') {
  const size = quality === 'high' ? 2048 : 1024
  const [cumulusTex] = bakeTextures(renderer, { width: size, height: size, outputs: 1, shader: CLOUD_BAKE, wrapT: T.RepeatWrapping, anisotropy: 8 })
  const material = new T.ShaderMaterial({
    defines: { OCTAVES: quality === 'high' ? 5 : 3, SHELLS: quality === 'high' ? 3 : 2 },
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      worldToShip: { value: new T.Matrix3() },
      cameraXZ: { value: new T.Vector2() },
      cameraHeight: { value: 10 },
      sunShip: { value: new T.Vector3(0, 0.12, -1) },
      sunColor: { value: new T.Vector3(1, 0.8, 0.6) },
      skyColor: { value: new T.Vector3(0.1, 0.12, 0.16) },
      hazeColor: { value: new T.Vector3(0.2, 0.2, 0.22) },
      hazeSun: { value: new T.Vector3(0.4, 0.3, 0.2) },
      uTime: { value: 0 },
      clearRadius: { value: 5500 },
      cumulusTex: { value: cumulusTex },
    },
    side: T.BackSide,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: T.CustomBlending,
    blendEquation: T.AddEquation,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
    blendSrcAlpha: T.OneFactor,
    blendDstAlpha: T.OneMinusSrcAlphaFactor,
  })
  const geometry = new T.SphereGeometry(150_000, 48, 24)
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = -2
  const m3 = new T.Matrix3()
  const m4 = new T.Matrix4()
  const local = new T.Vector3()
  return {
    mesh,
    material,
    /**
     * Follow the camera. `ship` is the ship frame (deck centre, +Y up); heights are above the
     * sea, which sits `freeboard` below the deck.
     */
    update(camera: T.Camera, ship: T.Matrix4, freeboard: number, sunWorld: T.Vector3, sunColor: T.Color, time: number) {
      mesh.position.copy(camera.position)
      mesh.updateMatrixWorld()
      m4.copy(ship).invert()
      m3.setFromMatrix4(m4)
      material.uniforms.worldToShip.value.copy(m3)
      local.copy(camera.position).applyMatrix4(m4)
      material.uniforms.cameraXZ.value.set(local.x, local.z)
      material.uniforms.cameraHeight.value = Math.max(1, local.y + freeboard)
      material.uniforms.sunShip.value.copy(sunWorld).applyMatrix3(m3).normalize()
      const e = (sunColor.r + sunColor.g + sunColor.b) / 3
      material.uniforms.sunColor.value.set(sunColor.r, sunColor.g, sunColor.b)
      material.uniforms.skyColor.value.set(0.075, 0.095, 0.14).multiplyScalar(e)
      material.uniforms.hazeColor.value.set(0.13, 0.13, 0.15).multiplyScalar(e)
      material.uniforms.hazeSun.value.set(0.3, 0.2, 0.12).multiplyScalar(e)
      material.uniforms.uTime.value = time
    },
    dispose() {
      geometry.dispose()
      material.dispose()
      cumulusTex.dispose()
    },
  }
}

export type Clouds = ReturnType<typeof buildClouds>
