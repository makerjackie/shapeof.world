/**
 * The student lying on the grass (MakeHuman/MPFB 2, CC0; posed and baked by tools/human/*.py).
 *
 * One mesh in the person frame (x east, y north, z up, metres, origin on the grass under HOME),
 * with three atlas textures: colour (+ alpha for the hair cards), object-space normal (the
 * clothes' folds), and light (R: visibility of the one Sun, baked from the same direction the
 * renderer lights with; G: ambient occlusion; B: material class). Lighting itself is computed
 * here from uSunDir (N·L), so the baked maps carry only occlusion, never a lit colour.
 *
 * Fabric weave and skin mottle below the texel size come in by projected size (detailWeight),
 * so the close views of the cuff keep a texture and nothing shimmers when it merges.
 */
import { Mesh } from 'three'
import { FRAG_END, FRAG_HEAD, FRAG_START, VERT_HEAD, VERT_TAIL, worldMaterial } from '../shaders'
import type { VisualFactory } from '../visual-types'
import { humanAssets } from './assets'

/** Ambient share and wraps, matching the hand (tissueShade: wrap 0.55, ambient 0.16). */
export const AMBIENT = 0.16

const PERSON_VERT = /* glsl */ `
${VERT_HEAD}
varying vec3 vViewPos;
varying vec3 vObjPos;
varying vec2 vUv;
varying vec3 vViewNormal;
varying vec3 vR0;
varying vec3 vR1;
varying vec3 vR2;
void main() {
  vObjPos = position;
  vUv = uv;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vViewPos = mvPosition.xyz;
  mat3 R = mat3(modelViewMatrix);
  vR0 = normalize(R[0]); vR1 = normalize(R[1]); vR2 = normalize(R[2]);
  vViewNormal = normalize(R * normal);
  gl_Position = projectionMatrix * mvPosition;
  ${VERT_TAIL}
}
`

const PERSON_FRAG = /* glsl */ `
${FRAG_HEAD}
varying vec3 vViewPos;
varying vec3 vObjPos;
varying vec2 vUv;
varying vec3 vViewNormal;
varying vec3 vR0;
varying vec3 vR1;
varying vec3 vR2;
uniform sampler2D tAlbedo;
uniform sampler2D tNormal;
uniform sampler2D tLight;
void main() {
  ${FRAG_START}
  vec4 a = texture2D(tAlbedo, vUv);
  if (a.a < 0.5) discard;
  vec4 L = texture2D(tLight, vUv);
  float kind = floor(L.b * 8.0 + 0.5);
  vec3 tn = texture2D(tNormal, vUv).xyz * 2.0 - 1.0;
  vec3 n = normalize(vR0 * tn.x + vR1 * tn.y + vR2 * tn.z);
  vec3 ng = normalize(vViewNormal);
  if (!gl_FrontFacing) ng = -ng;
  // Keep the map's normal on the visible side of the surface (atlas seams, thin hair cards).
  if (dot(n, ng) < 0.0) n = ng;
  float fw = max(length(fwidth(vObjPos)), 1e-9);
  vec3 albedo = a.rgb;
  bool skin = kind > 0.5 && kind < 1.5;
  bool cloth = kind > 1.5 && kind < 2.5;
  if (cloth) {
    // knit of the tracksuit (≈1 mm) and a looser variation (≈1 cm), merging below ~1.5 px
    float w = (vnoise(vObjPos.xy * 1800.0 + vObjPos.z * 1300.0) - 0.5) * 0.10 * detailWeight(0.0006, fw);
    float f = (vnoise(vObjPos.yz * 90.0 + vObjPos.x * 60.0) - 0.5) * 0.06 * detailWeight(0.011, fw);
    albedo *= 1.0 + w + f;
  } else if (skin) {
    albedo *= 1.0 + (vnoise(vObjPos.xy / 0.0021 + vObjPos.z * 300.0) - 0.5) * 0.10 * detailWeight(0.0021, fw);
  }
  float wrap = skin ? 0.55 : (kind > 3.5 && kind < 4.5 ? 0.35 : 0.2);
  float d = dot(n, uSunDir);
  float diff = max(0.0, (d + wrap) / (1.0 + wrap));
  float vis = clamp(L.r * 1.02, 0.0, 1.0);
  float ao = mix(1.0, L.g, 0.85);
  vec3 col = albedo * (${AMBIENT.toFixed(2)} * ao + (1.0 - ${AMBIENT.toFixed(2)}) * diff * vis);
  gl_FragColor = vec4(col, 1.0);
  ${FRAG_END}
}
`

export function humanPersonVisual(): VisualFactory {
  return () => {
    const assets = humanAssets()
    const geom = assets?.geometry['person.glb']
    const tA = assets?.texture['person_albedo.webp']
    const tN = assets?.texture['person_normal.webp']
    const tL = assets?.texture['person_light.webp']
    if (!geom || !tA || !tN || !tL) return null
    const m = worldMaterial({
      vertexShader: PERSON_VERT,
      fragmentShader: PERSON_FRAG,
      uniforms: { tAlbedo: { value: tA }, tNormal: { value: tN }, tLight: { value: tL } },
    })
    return { object: new Mesh(geom, m), dispose: () => m.dispose() }
  }
}
