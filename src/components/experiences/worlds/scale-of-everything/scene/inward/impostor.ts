/**
 * Sphere impostors for molecules, in the Goodsell manner: flat, warm colours, soft light from
 * the world's one Sun, and a dark outline only where there is a gap in depth (touching atoms
 * merge into one shape). Each sphere is one camera-facing quad with an exact ray–sphere hit
 * and its true depth, so spheres intersect correctly.
 *
 * Elements come from a template texture (nucleosome.ts): instance i draws element
 * base + i mod count of the molecule given by its per-instance attributes (divisor = count),
 * morphed from its parent element by t, so a level of detail grows out of the one before.
 *
 * Outline: the quad reaches uOutlinePx beyond the sphere; there the fragment is drawn dark at
 * the sphere's silhouette depth pushed back by uOutlineDepth (view units), so any neighbour
 * closer than that wins and no line is drawn between touching atoms.
 */
import { DataTexture, FloatType, InstancedBufferAttribute, InstancedBufferGeometry, BufferAttribute, NearestFilter, RGBAFormat, type ShaderMaterial, Vector3 } from 'three'
import { FRAG_END, FRAG_HEAD, FRAG_START, VERT_HEAD, VERT_TAIL, worldMaterial } from '../shaders'
import { TEXELS } from './nucleosome'

export const TEMPLATE_WIDTH = 2048

export function templateTexture(data: Float32Array, count: number): DataTexture {
  const texels = count * TEXELS
  const h = Math.ceil(texels / TEMPLATE_WIDTH)
  const buf = new Float32Array(TEMPLATE_WIDTH * h * 4)
  buf.set(data)
  const t = new DataTexture(buf, TEMPLATE_WIDTH, h, RGBAFormat, FloatType)
  t.minFilter = NearestFilter
  t.magFilter = NearestFilter
  t.needsUpdate = true
  return t
}

const COMMON = /* glsl */ `
uniform sampler2D tTemplates;
uniform int uBase;
uniform int uCount;
uniform int uTmplStride;
vec4 tfetch(int e, int k) {
  int i = e * 4 + k;
  return texelFetch(tTemplates, ivec2(i % ${TEMPLATE_WIDTH}, i / ${TEMPLATE_WIDTH}), 0);
}
vec3 qrot(vec4 q, vec3 v) { vec3 t = 2.0 * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
`

export const IMPOSTOR_VERT = /* glsl */ `
${VERT_HEAD}
${COMMON}
attribute vec3 iPos;
attribute vec4 iQuat;
attribute vec4 iMorph; // t, exclude-local flag, template index, radius gain
uniform float uUnitPerNm;
uniform float uOutlineView; // outline width in view units per unit depth (px → view)
uniform vec4 uDbg;
varying vec3 vQuad;
varying vec3 vCentre;
varying float vRadius;
varying vec3 vColor;
void main() {
  int e = uBase + int(iMorph.z) * uTmplStride + gl_InstanceID % uCount;
  vec4 a = tfetch(e, 0);
  vec4 p = tfetch(e, 1);
  vec4 c = tfetch(e, 2);
  vec4 pc = tfetch(e, 3);
  float t = iMorph.x;
  vec3 pos = mix(p.xyz, a.xyz, t);
  float r = mix(p.w, a.w, t) * iMorph.w;
  vColor = mix(pc.rgb, c.rgb, t);
  if (uDbg.a > 4.5 && uDbg.a < 5.5) r = 0.5;
  if (uDbg.a > 7.5 && uDbg.a < 8.5) { vColor = vec3(iMorph.x, iMorph.w, r); gl_Position = projectionMatrix * modelViewMatrix * vec4(iPos + vec3(position.xy * 0.02, 0.0), 1.0); return; }
  if (uDbg.a > 6.5 && uDbg.a < 7.5) { vColor = abs(a.xyz) * 0.2 + vec3(a.w, p.w, 0.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(iPos + vec3(position.xy * 0.02, 0.0), 1.0); return; }
  if (uDbg.a > 5.5 && uDbg.a < 6.5) { gl_Position = projectionMatrix * modelViewMatrix * vec4(iPos + vec3(position.xy * 0.02, 0.0), 1.0); return; }
  if ((c.w > 0.5 && iMorph.y > 0.5) || r <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float k = length(modelViewMatrix[0].xyz);
  vec4 cv = modelViewMatrix * vec4(iPos + qrot(iQuat, pos) * uUnitPerNm, 1.0);
  float rv = r * uUnitPerNm * k;
  float d = length(cv.xyz);
  vec3 dir = cv.xyz / d;
  vec3 ux = normalize(cross(abs(dir.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), dir));
  vec3 uy = cross(dir, ux);
  // Tangent-cone half size at the centre's distance, plus the outline.
  float h = rv * d / sqrt(max(d * d - rv * rv, 1e-12 * d * d)) + uOutlineView * d;
  // The quad sits in front of the sphere (toward the eye) so it is never clipped by its own depth.
  float front = min(rv, d * 0.5);
  vec3 q = cv.xyz - dir * front;
  float sc = (d - front) / d;
  vec4 mvPosition = vec4(q + (ux * position.x + uy * position.y) * h * sc, 1.0);
  vQuad = mvPosition.xyz;
  vCentre = cv.xyz;
  vRadius = rv;
  gl_Position = projectionMatrix * mvPosition;
  if (uDbg.a > 3.5 && uDbg.a < 4.5) gl_Position = vec4(position.xy * 0.3, 0.0, 1.0);
  ${VERT_TAIL}
}
`

export const IMPOSTOR_FRAG = /* glsl */ `
${FRAG_HEAD}
uniform mat4 projectionMatrix;
uniform float uOutlineView;
uniform float uOutlineDepth;
uniform float uPxPerView; // device px per view unit at unit depth
uniform vec3 uFogColor;
uniform float uFogLength;
uniform float uSat;
varying vec3 vQuad;
varying vec3 vCentre;
varying float vRadius;
varying vec3 vColor;
const vec3 OUTLINE = vec3(0.018, 0.012, 0.010);
void main() {
  vec4 diffuseColor = vec4(1.0); // read by three's clipping chunk under alphaToCoverage
  ${FRAG_START}
  if (uDbg.a > 6.5 && uDbg.a < 8.5) { gl_FragDepth = 0.0; gl_FragColor = vec4(vColor, 1.0); return; }
  if (uDbg.a > 8.5) { gl_FragDepth = 0.0; gl_FragColor = vec4(fract(abs(vQuad) * 4.0), 1.0); return; }
  if (uDbg.a > 2.5) { gl_FragDepth = 0.0; gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0); return; }
  vec3 dir = normalize(vQuad);
  float b = dot(dir, vCentre);
  float c2 = dot(vCentre, vCentre);
  float perp = sqrt(max(c2 - b * b, 0.0));
  float pxPer = uPxPerView / max(b, 1e-30); // px per view unit at this depth
  float edge = (vRadius - perp) * pxPer;
  vec3 hit;
  vec3 col;
  float alpha;
  if (edge >= -0.5) {
    float disc = vRadius * vRadius - perp * perp;
    float tt = b - sqrt(max(disc, 0.0));
    hit = dir * tt;
    vec3 n = normalize(hit - vCentre);
    float lit = 0.74 + 0.16 * max(0.0, dot(n, uSunDir)) + 0.10 * max(0.0, -dot(n, dir));
    col = vColor * lit;
    alpha = clamp(edge + 0.5, 0.0, 1.0);
    if (alpha < 1.0) {
      // Silhouette pixel: blend toward the outline colour rather than toward nothing.
      col = mix(OUTLINE, col, alpha);
      alpha = 1.0;
    }
  } else {
    float ow = uOutlineView * uPxPerView; // outline width in px
    float oe = (vRadius - perp) * pxPer + ow;
    if (oe <= -0.5) discard;
    hit = dir * b + dir * uOutlineDepth;
    col = OUTLINE;
    alpha = clamp(oe + 0.5, 0.0, 1.0);
  }
  if (alpha < 0.01) discard;
  vec4 clip = projectionMatrix * vec4(hit, 1.0);
  gl_FragDepth = 0.5 * clip.z / clip.w + 0.5;
  float fog = exp(-max(0.0, length(hit) - 1.0) / uFogLength);
  col = mix(uFogColor, col, fog);
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(lum), col, uSat);
  gl_FragColor = vec4(col, alpha);
  ${FRAG_END}
}
`

export interface ImpostorUniforms {
  uOutlineView: { value: number }
  uOutlineDepth: { value: number }
  uPxPerView: { value: number }
  uFogColor: { value: Vector3 }
  uFogLength: { value: number }
  uSat: { value: number }
}

export function sharedImpostorUniforms(): ImpostorUniforms {
  return {
    uOutlineView: { value: 0 },
    uOutlineDepth: { value: 0 },
    uPxPerView: { value: 1 },
    uFogColor: { value: new Vector3() },
    uFogLength: { value: 6 },
    uSat: { value: 1 },
  }
}

export function impostorMaterial(tex: DataTexture, base: number, count: number, unitPerNm: number, shared: ImpostorUniforms, tmplStride = 0): ShaderMaterial {
  const m = worldMaterial({
    vertexShader: IMPOSTOR_VERT,
    fragmentShader: IMPOSTOR_FRAG,
    uniforms: {
      tTemplates: { value: tex },
      uBase: { value: base },
      uCount: { value: count },
      uTmplStride: { value: tmplStride },
      uUnitPerNm: { value: unitPerNm },
      ...shared,
    },
  })
  m.alphaToCoverage = true
  return m
}

/** A growable per-molecule instance stream: one quad × (molecules × elements). */
export class InstanceStream {
  readonly geometry = new InstancedBufferGeometry()
  pos: Float32Array
  quat: Float32Array
  morph: Float32Array
  n = 0
  private cap: number
  constructor(
    private readonly perMolecule: number,
    cap = 64,
  ) {
    const g = this.geometry
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    this.cap = 0
    this.pos = new Float32Array(0)
    this.quat = new Float32Array(0)
    this.morph = new Float32Array(0)
    this.grow(cap)
  }
  private grow(cap: number) {
    const pos = new Float32Array(cap * 3)
    const quat = new Float32Array(cap * 4)
    const morph = new Float32Array(cap * 4)
    pos.set(this.pos.subarray(0, this.n * 3))
    quat.set(this.quat.subarray(0, this.n * 4))
    morph.set(this.morph.subarray(0, this.n * 4))
    this.pos = pos
    this.quat = quat
    this.morph = morph
    this.cap = cap
    const g = this.geometry
    g.dispose()
    g.setAttribute('iPos', new InstancedBufferAttribute(pos, 3, false, this.perMolecule))
    g.setAttribute('iQuat', new InstancedBufferAttribute(quat, 4, false, this.perMolecule))
    g.setAttribute('iMorph', new InstancedBufferAttribute(morph, 4, false, this.perMolecule))
  }
  reset() {
    this.n = 0
  }
  push(x: number, y: number, z: number, q: ArrayLike<number>, qo: number, t: number, flag: number, tmpl: number, gain: number) {
    if (this.n >= this.cap) this.grow(this.cap * 2)
    const i = this.n++
    this.pos[i * 3] = x
    this.pos[i * 3 + 1] = y
    this.pos[i * 3 + 2] = z
    this.quat[i * 4] = q[qo]
    this.quat[i * 4 + 1] = q[qo + 1]
    this.quat[i * 4 + 2] = q[qo + 2]
    this.quat[i * 4 + 3] = q[qo + 3]
    this.morph[i * 4] = t
    this.morph[i * 4 + 1] = flag
    this.morph[i * 4 + 2] = tmpl
    this.morph[i * 4 + 3] = gain
  }
  commit() {
    const g = this.geometry
    for (const k of ['iPos', 'iQuat', 'iMorph']) {
      const a = g.getAttribute(k) as InstancedBufferAttribute
      a.needsUpdate = true
      a.clearUpdateRanges()
      a.addUpdateRange(0, this.n * a.itemSize)
    }
    g.instanceCount = this.n * this.perMolecule
  }
}
