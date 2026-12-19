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

float cumulus(vec2 p) {
  vec2 q = p / 1300.0 + vec2(uTime * 0.0008, 0.0);
  vec2 warp = vec2(rlFbm2(q * 0.6 + 3.1, 2), rlFbm2(q * 0.6 + 8.7, 2)) - 0.5;
  float n = rlFbm2(q + warp * 0.8, OCTAVES);
  float big = rlNoise2(p / 16000.0 + 1.7);
  float cover = 0.6 - 0.12 * smoothstep(0.35, 0.7, big);
  return smoothstep(cover, cover + 0.09, n);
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
    float c = cirrus(p) * 0.32;
    float far = 1.0 - exp(-tc / 90000.0);
    vec3 lit = sunColor * vec3(1.0, 0.72, 0.62) * (0.08 + 0.25 * max(toSun, 0.0) + 0.6 * sunScatter);
    vec3 col = mix(lit + skyColor * 0.3, mix(hazeColor, hazeSun, max(toSun, 0.0)), far * 0.7);
    float a = c * smoothstep(-0.005, 0.05, d.y);
    color = col * a;
    alpha = a;
  }

  // Broken cumulus (in front).
  float tl = shellDistance(d, 1800.0);
  if (tl > 0.0 && cameraHeight < 1800.0) {
    vec2 p = cameraXZ + d.xz * tl;
    float clear = smoothstep(clearRadius, clearRadius * 2.2, length(p));
    float dens = clear > 0.001 ? cumulus(p) * clear : 0.0;
    if (dens > 0.001) {
      // Self-shadow from the low sun: compare with the density a little toward the sun.
      float towardSun = smoothstep(0.45, 0.75, rlFbm2((p + sunH * 260.0) / 1300.0 + vec2(uTime * 0.0008, 0.0), 3)) * clear;
      float lit = clamp(0.62 + 1.6 * (dens - towardSun), 0.0, 1.0);
      float base = rlFbm2(p / 700.0 + 11.0, 3);
      vec3 sunSide = sunColor * vec3(1.0, 0.8, 0.66) * (0.16 + 0.5 * sunScatter) * (0.7 + 0.5 * max(toSun, 0.0));
      vec3 shade = skyColor * (0.55 + 0.25 * base);
      vec3 col = mix(shade, sunSide + skyColor * 0.35, lit);
      float far = 1.0 - exp(-tl / 26000.0);
      col = mix(col, mix(hazeColor, hazeSun, max(toSun, 0.0)), far);
      float a = dens * (0.85 - 0.6 * far) * smoothstep(-0.004, 0.03, d.y);
      color = col * a + color * (1.0 - a);
      alpha = a + alpha * (1.0 - a);
    }
  }
  if (alpha < 0.002) discard;
  gl_FragColor = vec4(color, alpha);
}
`

export function buildClouds(quality: 'high' | 'low' = 'high') {
  const material = new T.ShaderMaterial({
    defines: { OCTAVES: quality === 'high' ? 5 : 3 },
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
    },
  }
}

export type Clouds = ReturnType<typeof buildClouds>
