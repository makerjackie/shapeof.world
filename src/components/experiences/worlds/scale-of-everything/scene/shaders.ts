/**
 * Shared shader plumbing for every material in the world.
 *
 * - Every material is a ShaderMaterial with `clipping: true` (the focus sink splits tissue
 *   with a clip plane) and the log-depth chunks (only active in the dbg:naive control).
 * - Normals go through mat3(modelViewMatrix), not three's normalMatrix: the model-view
 *   matrix is R·k with k anywhere from 1e-3 to 1e3, and the inverse-transpose would carry 1/k.
 * - One light for the whole world: `uSunDir`, the view-space direction from the object to
 *   the Sun, set per object from the scale graph (doubles) every frame.
 * - `uDbg` tints an object for the dbg:k overlay (rgb, mix).
 * - Colours are linear; `colorspace_fragment` encodes for the screen (render targets stay linear).
 */
import {
  AdditiveBlending,
  DoubleSide,
  FrontSide,
  ShaderMaterial,
  Vector3,
  Vector4,
  type Blending,
  type IUniform,
  type Side,
} from 'three'

export const VERT_HEAD = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
`

/** Needs a `vec4 mvPosition` in scope and gl_Position already written. */
export const VERT_TAIL = /* glsl */ `
#include <logdepthbuf_vertex>
#include <clipping_planes_vertex>
`

export const FRAG_HEAD = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
uniform vec3 uSunDir;
uniform vec4 uDbg;
// Wrapped Lambert: one directional Sun plus a dim sky term (no second light).
vec3 sunShade(vec3 albedo, vec3 n, float wrap, float ambient) {
  float d = dot(n, uSunDir);
  float diff = max(0.0, (d + wrap) / (1.0 + wrap));
  return albedo * (ambient + (1.0 - ambient) * diff);
}
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
}
// Detail that is smaller than ~1.5 px merges into the average look (no fading by scale band):
// weight of a feature of size 'size' given the pixel footprint 'fw' (same units).
float detailWeight(float size, float fw) {
  return smoothstep(1.5, 4.0, size / max(fw, 1e-30));
}
`

export const FRAG_START = /* glsl */ `
#include <clipping_planes_fragment>
#include <logdepthbuf_fragment>
`

export const FRAG_END = /* glsl */ `
gl_FragColor.rgb = mix(gl_FragColor.rgb, uDbg.rgb, uDbg.a);
#include <colorspace_fragment>
`

export interface MaterialOptions {
  vertexShader: string
  fragmentShader: string
  uniforms?: Record<string, IUniform>
  transparent?: boolean
  additive?: boolean
  blending?: Blending
  side?: Side
  doubleSided?: boolean
  depthWrite?: boolean
  depthTest?: boolean
  defines?: Record<string, string | number>
}

/** A world material: clipping on, per-object uniforms present. */
export function worldMaterial(o: MaterialOptions): ShaderMaterial {
  const m = new ShaderMaterial({
    vertexShader: o.vertexShader,
    fragmentShader: o.fragmentShader,
    uniforms: {
      uSunDir: { value: new Vector3(0, 0, 1) },
      uDbg: { value: new Vector4(0, 0, 0, 0) },
      ...o.uniforms,
    },
    defines: o.defines,
    transparent: o.transparent ?? o.additive ?? false,
    blending: o.additive ? AdditiveBlending : o.blending,
    side: o.doubleSided ? DoubleSide : o.side ?? FrontSide,
    depthWrite: o.depthWrite ?? !o.additive,
    depthTest: o.depthTest ?? true,
    clipping: true,
  })
  return m
}

/** Standard lit-surface vertex shader: passes view position, view normal and object position. */
export const LIT_VERT = /* glsl */ `
${VERT_HEAD}
varying vec3 vViewPos;
varying vec3 vViewNormal;
varying vec3 vObjPos;
void main() {
  vObjPos = position;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vViewPos = mvPosition.xyz;
  vViewNormal = normalize(mat3(modelViewMatrix) * normal);
  gl_Position = projectionMatrix * mvPosition;
  ${VERT_TAIL}
}
`

/** Instanced variant: instanceMatrix applied in node units before the model-view matrix. */
export const LIT_INSTANCED_VERT = /* glsl */ `
${VERT_HEAD}
attribute vec3 aTint;
varying vec3 vViewPos;
varying vec3 vViewNormal;
varying vec3 vObjPos;
varying vec3 vTint;
varying vec3 vLocal;
varying vec3 vNodeUp;
void main() {
  vLocal = position;
  vNodeUp = normalize(mat3(modelViewMatrix) * vec3(0.0, 0.0, 1.0));
  vec4 p = instanceMatrix * vec4(position, 1.0);
  vObjPos = p.xyz;
  vTint = aTint;
  vec4 mvPosition = modelViewMatrix * p;
  vViewPos = mvPosition.xyz;
  vViewNormal = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * normal);
  gl_Position = projectionMatrix * mvPosition;
  ${VERT_TAIL}
}
`

/**
 * Point sprites with a constant pixel size (stars, galaxies, the cosmic web).
 * aSize is the sprite diameter in CSS px, aColor linear rgb (pre-scaled brightness).
 * uGain: size-driven merge weight (weights.ts). uDimFull > 0: inverse-square dimming with the
 * distance from the eye in U (full brightness within uDimFull U).
 */
export const POINT_VERT = /* glsl */ `
${VERT_HEAD}
attribute float aSize;
attribute vec3 aColor;
uniform float uPxScale;
uniform float uSizeGain;
uniform float uGain;
uniform float uDimFull;
varying vec3 vColor;
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  float dim = 1.0;
  if (uDimFull > 0.0) { float q = uDimFull / max(length(mvPosition.xyz), 1e-30); dim = min(1.0, q * q); }
  vColor = aColor * uGain * dim;
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = max(1.0, aSize * uSizeGain * uPxScale);
  ${VERT_TAIL}
}
`

export const POINT_FRAG = /* glsl */ `
${FRAG_HEAD}
varying vec3 vColor;
void main() {
  ${FRAG_START}
  vec2 c = gl_PointCoord - 0.5;
  float r2 = dot(c, c) * 4.0;
  float a = exp(-r2 * 3.0);
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor * a, 1.0);
  ${FRAG_END}
}
`

export function pointMaterial(pxScale: { value: number }, sizeGain = 1, dimFull = 0): ShaderMaterial {
  return worldMaterial({
    vertexShader: POINT_VERT,
    fragmentShader: POINT_FRAG,
    uniforms: { uPxScale: pxScale, uSizeGain: { value: sizeGain }, uGain: { value: 1 }, uDimFull: { value: dimFull } },
    additive: true,
  })
}

export { DoubleSide }
