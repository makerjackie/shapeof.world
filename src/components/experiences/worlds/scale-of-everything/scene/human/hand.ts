/**
 * The back of the left hand: the inward entry point.
 *
 * Shape: the real (MakeHuman, CC0) hand of the posed student, sampled straight down into a 1 mm
 * table (top-surface height + signed distance to the outline) in the hand frame. The mesh is a
 * grid aligned with the skin patch (like the spike's height-field hand), so the 1 cm hole where
 * the skin node takes over has exactly the skin node's edges. Within 6 mm of that hole the
 * surface IS the shared plateau (surface.ts) and the textures are the identity, so hand and skin
 * meet with no seam; from 6 mm to 30 mm the real hand blends in.
 *
 * Look: the shared skin shader (furrows, mottle, dead-cell pattern from tissue.ts, same physical
 * coordinates as the skin node) on top of a top-down albedo and object-space normal of the hand
 * (tendons, veins, knuckle creases, nails), lit by the one Sun with the same wrap and ambient.
 */
import { BufferAttribute, BufferGeometry, Mesh, Vector2, Vector4 } from 'three'
import type { FrameDraw } from '../../engine/frame'
import { HAND_LAYOUT, PERSON_LAYOUT } from '../../engine/human-layout'
import { getNode } from '../../engine/scale-graph'
import { FRAG_END, FRAG_HEAD, FRAG_START, VERT_HEAD, VERT_TAIL, worldMaterial } from '../shaders'
import { gridLines, plateau, surfaceFrame, type SurfaceFrame } from '../surface'
import { SKIN_GLSL } from '../tissue'
import type { VisualContext, VisualFactory } from '../visual-types'
import { humanAssets } from './assets'

/** Within this distance (m) of the skin patch the hand is exactly the plateau; full hand from BLEND_OUT_M. */
export const PATCH_CLEAR_M = 0.006
export const BLEND_OUT_M = 0.03
/** Height of the grass under the hand, in the hand frame (m). */
const GROUND_Z = -HAND_LAYOUT.h0 + 0.002

export interface HandField {
  h: Int16Array
  d: Int16Array
  nx: number
  ny: number
  x0: number
  y0: number
  step: number
}

export function handFieldFrom(buf: ArrayBuffer): HandField {
  const [nx, ny] = HAND_LAYOUT.table
  const all = new Int16Array(buf)
  return { h: all.subarray(0, nx * ny), d: all.subarray(nx * ny, 2 * nx * ny), nx, ny, x0: HAND_LAYOUT.rect[0], y0: HAND_LAYOUT.rect[2], step: HAND_LAYOUT.step }
}

function bilinear(f: HandField, t: Int16Array, x: number, y: number, outside: number): number {
  const fx = (x - f.x0) / f.step
  const fy = (y - f.y0) / f.step
  if (fx < 0 || fy < 0 || fx > f.nx - 1 || fy > f.ny - 1) return outside
  const i = Math.min(f.nx - 2, Math.floor(fx))
  const j = Math.min(f.ny - 2, Math.floor(fy))
  const u = fx - i
  const v = fy - j
  const k = j * f.nx + i
  const a = t[k] * (1 - u) + t[k + 1] * u
  const b = t[k + f.nx] * (1 - u) + t[k + f.nx + 1] * u
  return (a * (1 - v) + b * v) * 1e-5
}

/** Signed distance (m) to the hand outline, outside > 0. */
export function handOutline(f: HandField, x: number, y: number): number {
  return bilinear(f, f.d, x, y, 0.05)
}

function smooth(e0: number, e1: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

/** 0 within PATCH_CLEAR_M of the skin patch square, 1 from BLEND_OUT_M (round distance). */
export function patchBlend(s: SurfaceFrame, x: number, y: number): number {
  const qx = Math.max(Math.abs(x - s.skin[0]) - s.skinHalf, 0)
  const qy = Math.max(Math.abs(y - s.skin[1]) - s.skinHalf, 0)
  return smooth(PATCH_CLEAR_M, BLEND_OUT_M, Math.hypot(qx, qy))
}

/** Top surface of the hand (m, hand frame): the plateau near the patch, the real hand away from it. */
export function handTop(s: SurfaceFrame, f: HandField, x: number, y: number): number {
  const w = patchBlend(s, x, y)
  const p = plateau(s, x, y)
  if (w === 0) return p
  return p + (bilinear(f, f.h, x, y, GROUND_Z) - p) * w
}

export function buildHandGeometry(s: SurfaceFrame, f: HandField, unitM: number): BufferGeometry {
  const [rx0, rx1, ry0, ry1] = HAND_LAYOUT.rect
  const xs = gridLines(rx0, rx1, s.skin[0], f.step)
  const ys = gridLines(ry0, ry1, s.skin[1], f.step)
  const nx = xs.length
  const ny = ys.length
  const sdf = new Float64Array(nx * ny)
  const pos = new Float32Array(nx * ny * 3)
  const e = 1e-4
  // Skin under the cuff: the person's skin stops at wristM; keep 6 mm of overlap there, drop the rest.
  const keepR = PERSON_LAYOUT.wristM + 0.006
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i
      let x = xs[i]
      let y = ys[j]
      const d = handOutline(f, x, y)
      sdf[k] = d
      let z: number
      if (d > 0) {
        // Outside: slide onto the outline along the distance gradient, down at the grass.
        const gx = (handOutline(f, x + e, y) - handOutline(f, x - e, y)) / (2 * e)
        const gy = (handOutline(f, x, y + e) - handOutline(f, x, y - e)) / (2 * e)
        const gl = Math.hypot(gx, gy) || 1
        x -= (gx / gl) * d
        y -= (gy / gl) * d
        z = GROUND_Z
      } else {
        z = handTop(s, f, x, y)
      }
      pos[k * 3] = x / unitM
      pos[k * 3 + 1] = y / unitM
      pos[k * 3 + 2] = z / unitM
    }
  }
  const inHole = (x: number, y: number) => Math.abs(x - s.skin[0]) < s.skinHalf && Math.abs(y - s.skin[1]) < s.skinHalf
  const idx: number[] = []
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i
      const b = a + 1
      const c = a + nx
      const d = c + 1
      if (sdf[a] > 0 && sdf[b] > 0 && sdf[c] > 0 && sdf[d] > 0) continue
      const cx = (xs[i] + xs[i + 1]) / 2
      const cy = (ys[j] + ys[j + 1]) / 2
      if (inHole(cx, cy)) continue
      if (cx < 0 && Math.hypot(cx, cy) > keepR) continue
      idx.push(a, b, d, a, d, c)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

const HAND_VERT = /* glsl */ `
${VERT_HEAD}
varying vec3 vViewPos;
varying vec3 vViewNormal;
varying vec3 vObjPos;
varying vec3 vR0;
varying vec3 vR1;
varying vec3 vR2;
void main() {
  vObjPos = position;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vViewPos = mvPosition.xyz;
  mat3 R = mat3(modelViewMatrix);
  vR0 = normalize(R[0]); vR1 = normalize(R[1]); vR2 = normalize(R[2]);
  vViewNormal = normalize(R * normal);
  gl_Position = projectionMatrix * mvPosition;
  ${VERT_TAIL}
}
`

const HAND_FRAG = /* glsl */ `
${FRAG_HEAD}
${SKIN_GLSL}
varying vec3 vViewPos;
varying vec3 vViewNormal;
varying vec3 vObjPos;
varying vec3 vR0;
varying vec3 vR1;
varying vec3 vR2;
uniform sampler2D tAlbedo;
uniform sampler2D tNormal;
uniform vec4 uRect;      // x0, x1, y0, y1 (m, hand frame)
uniform vec2 uSkinXY;    // skin patch centre (m)
uniform float uSkinHalf;
void main() {
  ${FRAG_START}
  vec2 hM = vObjPos.xy * uUnitM;
  vec2 pM = hM - uOriginM;
  float fw = max(length(fwidth(pM)), 1e-12);
  vec2 q = max(abs(hM - uSkinXY) - uSkinHalf, 0.0);
  float blend = smoothstep(${PATCH_CLEAR_M.toFixed(4)}, ${BLEND_OUT_M.toFixed(4)}, length(q));
  vec2 uv = vec2((hM.x - uRect.x) / (uRect.y - uRect.x), (uRect.w - hM.y) / (uRect.w - uRect.z));
  vec3 texA = texture2D(tAlbedo, uv).rgb;
  vec3 texN = texture2D(tNormal, uv).xyz * 2.0 - 1.0;
  vec3 nGeo = normalize(vViewNormal);
  if (!gl_FrontFacing) nGeo = -nGeo;
  vec3 nTex = normalize(vR0 * texN.x + vR1 * texN.y + vR2 * texN.z);
  vec3 n = normalize(mix(nGeo, nTex, blend));
  float h = furrows(pM, fw);
  n = perturbNormalArb(vViewPos, n, vec2(dFdx(h * uInvU), dFdy(h * uInvU)));
  vec3 base = mix(SKIN, texA, blend);
  vec3 albedo = base * (1.0 + mottle(pM, fw)) * (1.0 - 0.3 * clamp(-h / 0.000035, 0.0, 1.0)) * cellPattern(pM, fw);
  gl_FragColor = vec4(tissueShade(albedo, n), 1.0);
  ${FRAG_END}
}
`

/** The hand node's visual (falls back to nothing until the assets are in: the world waits for them). */
export function humanHandVisual(invU: { value: number }): VisualFactory {
  let geom: BufferGeometry | null = null
  return (draw: FrameDraw, ctx: VisualContext) => {
    const assets = humanAssets()
    const bin = assets?.binary['hand_field.bin']
    if (!assets || !bin || !assets.texture['hand_albedo.webp'] || !assets.texture['hand_normal.webp']) return null
    const s = surfaceFrame(ctx.graph)
    const node = getNode(ctx.graph, draw.id)
    geom ??= buildHandGeometry(s, handFieldFrom(bin), node.unitM)
    const [x0, x1, y0, y1] = HAND_LAYOUT.rect
    const m = worldMaterial({
      vertexShader: HAND_VERT,
      fragmentShader: HAND_FRAG,
      uniforms: {
        uUnitM: { value: node.unitM },
        uOriginM: { value: new Vector2(s.corneo[0], s.corneo[1]) },
        uInvU: invU,
        tAlbedo: { value: assets.texture['hand_albedo.webp'] },
        tNormal: { value: assets.texture['hand_normal.webp'] },
        uRect: { value: new Vector4(x0, x1, y0, y1) },
        uSkinXY: { value: new Vector2(s.skin[0], s.skin[1]) },
        uSkinHalf: { value: s.skinHalf },
      },
    })
    return { object: new Mesh(geom, m), tissue: true, dispose: () => m.dispose() }
  }
}
