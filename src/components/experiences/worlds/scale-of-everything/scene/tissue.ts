/**
 * Back of the hand → skin → dead surface cells → living cells → one nucleus.
 *
 * Hand, skin and the dead-cell patch are three meshes of ONE surface (surface.ts) in three
 * frames; each parent has a hole exactly where its child takes over. Skin lines are shaded
 * with the same procedural relief in the hand and skin shaders (same physical coordinates),
 * weighted by projected size, so they appear as they become resolvable and never pop.
 *
 * Dead cells (corneocytes) are flat irregular plates, 30–40 µm, ~0.8 µm thick, shingled in
 * four layers. Below 1.5–4 px a plate is shaded exactly like the skin plateau around it
 * (same albedo, same normal), so sub-pixel plates average to the skin and do not shimmer;
 * their outlines and tint come in by projected size. Around the plate patch the skin shader
 * draws the same cell pattern (cell outlines and tint from a 35 µm Voronoi field, same
 * detail weight), and the skin lines run on across the plates, so the patch is not a disc
 * stuck on bald skin.
 *
 * Living cells (keratinocytes, ~12 µm) are lumpy polyhedra with a nucleus each. Under the
 * focus sink the tissue above the focal plane is clipped away from the sharp pass; the
 * back faces of a cut cell are shaded as flat cytoplasm, so a cut reads as an optical
 * section (cytoplasm + nucleus), not a hollow shell.
 */
import {
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  SphereGeometry,
  Vector2,
  Vector3,
  Group,
} from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import type { FrameDraw } from '../engine/frame'
import { rng } from '../engine/probes'
import { CORNEOCYTE_THICKNESS_M, SC_LAYERS, SC_LAYER_STEP_M } from '../engine/inward-graph'
import { getNode } from '../engine/scale-graph'
import { dorsalHeight, gridLines, handSdf, handSdfGrad, palmHeight, plateau, surfaceFrame, type SurfaceFrame } from './surface'
import { FRAG_END, FRAG_HEAD, FRAG_START, LIT_INSTANCED_VERT, LIT_VERT, worldMaterial } from './shaders'
import type { VisualContext, VisualFactory } from './visual-types'
import { startInwardPreload } from './inward/chromatin'

/** Linear skin albedo shared by hand, skin and dead cells. */
export const SKIN = [0.4, 0.235, 0.17] as const

export const SKIN_GLSL = /* glsl */ `
uniform float uUnitM;
uniform vec2 uOriginM;
uniform float uInvU;
const vec3 SKIN = vec3(${SKIN.join(', ')});
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
// Distance to the nearest Voronoi edge (cells of size 1); cellId gets a hash of the cell.
float voronoiCell(vec2 x, out float cellId) {
  vec2 n = floor(x);
  vec2 f = fract(x);
  vec2 mg = vec2(0.0);
  vec2 mr = vec2(0.0);
  float md = 8.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j));
    vec2 r = g + hash22(n + g) - f;
    float d = dot(r, r);
    if (d < md) { md = d; mr = r; mg = g; }
  }
  cellId = hash22(n + mg + 91.7).x;
  md = 8.0;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec2 g = mg + vec2(float(i), float(j));
    vec2 r = g + hash22(n + g) - f;
    if (dot(mr - r, mr - r) > 1e-5) md = min(md, dot(0.5 * (mr + r), normalize(r - mr)));
  }
  return md;
}
float voronoiEdge(vec2 x) { float id; return voronoiCell(x, id); }
// Skin lines on the back of the hand run mostly one way (across the hand) with shorter cross
// lines, so the primary net is stretched 1.8× along the main line and gently warped: elongated
// rhombs, not the even crackle of a dried-mud Voronoi net (C1 review round 2).
vec2 skinWarp(vec2 pM) {
  vec2 q = mat2(0.94, 0.34, -0.34, 0.94) * pM;
  q.x /= 1.8;
  q += 0.00012 * vec2(sin(pM.y / 0.0011), sin(pM.x / 0.0013));
  return q;
}
// Skin lines (furrows): metres, <= 0. The same field everywhere, plates included.
float furrows(vec2 pM, float fw) {
  float e1 = voronoiEdge(skinWarp(pM) / 0.00052) * 0.00052;
  float e2 = voronoiEdge(pM / 0.00017 + 17.0) * 0.00017;
  return -0.000035 * exp(-pow(e1 / 0.000028, 2.0)) * detailWeight(0.00006, fw)
         - 0.00001 * exp(-pow(e2 / 0.000012, 2.0)) * detailWeight(0.000025, fw);
}
// How dark the skin lines make the albedo (0 … 1). A line narrower than a pixel is drawn
// ~1 px wide at its true coverage (width / drawn width), so the network of lines stays visible
// while its spacing is several pixels and its average darkness never changes with the zoom; the
// network merges into the plain skin tone only once its spacing drops under ~1.5 px.
float skinLines(vec2 pM, float fw) {
  float e1 = voronoiEdge(skinWarp(pM) / 0.00052) * 0.00052;
  float e2 = voronoiEdge(pM / 0.00017 + 17.0) * 0.00017;
  float w1 = max(0.000028, 0.6 * fw);
  float w2 = max(0.000012, 0.6 * fw);
  // merged: the network's mean, √π · width · (≈ 2 / spacing) for a Voronoi net
  float l1 = mix(0.153, (0.000028 / w1) * exp(-pow(e1 / w1, 2.0)), detailWeight(0.00065, fw));
  float l2 = 0.2 * mix(0.25, (0.000012 / w2) * exp(-pow(e2 / w2, 2.0)), detailWeight(0.00017, fw));
  return clamp(l1 + l2, 0.0, 1.0);
}
// Dead-cell pattern on the skin (35 µm cells): albedo factor, merges below ~1.5 px.
float cellPattern(vec2 pM, float fw) {
  float w = detailWeight(0.000035, fw);
  if (w <= 0.0) return 1.0;
  float id;
  float e = voronoiCell(pM / 0.000035 + 3.3, id);
  float rim = 1.0 - smoothstep(0.0, 0.12, e);
  float tint = 0.9 + 0.22 * id;
  return mix(1.0, tint * (1.0 - 0.32 * rim), w);
}
float mottle(vec2 pM, float fw) {
  return (vnoise(pM / 0.0021) - 0.5) * 0.12 * detailWeight(0.0021, fw)
       + (vnoise(pM / 0.00031 + 5.0) - 0.5) * 0.07 * detailWeight(0.00031, fw);
}
vec3 perturbNormalArb(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy) {
  vec3 vSigmaX = dFdx(surf_pos);
  vec3 vSigmaY = dFdy(surf_pos);
  vec3 R1 = cross(vSigmaY, surf_norm);
  vec3 R2 = cross(surf_norm, vSigmaX);
  float fDet = dot(vSigmaX, R1);
  vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
  return normalize(abs(fDet) * surf_norm - vGrad);
}
vec3 tissueShade(vec3 albedo, vec3 n) { return sunShade(albedo, n, 0.55, 0.16); }
// Fine (vellus) hairs on the back of the hand, as world objects in the same physical coordinates
// as the skin lines: one per ~2.4 mm jittered cell where present (~14 per cm²), 20–34 µm thick,
// 1.2–2.8 mm long, lying along the skin and leaning one way, tapering to the tip, clear of the
// zoom axis. Each hair is drawn at its true width and fades in only as that width grows from
// ~1.5 to ~4 px (detailWeight): below that it merges into the skin tone. rgb: shaded hair, a:
// coverage; ao: a soft contact shade on the skin beside the hair.
vec4 fineHairs(vec2 pM, float fw, out float ao) {
  const float C = 0.0024;
  vec2 cell = floor(pM / C);
  vec4 outc = vec4(0.0);
  ao = 1.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = cell + vec2(float(i), float(j));
    vec2 h1 = hash22(g + 41.3);
    if (h1.x > 0.82) continue;
    vec2 h2 = hash22(g + 7.1);
    vec2 h3 = hash22(g + 3.7);
    vec2 root = (g + 0.15 + 0.7 * h2) * C;
    float ang = 0.55 + (h1.y - 0.5) * 0.8;
    vec2 d = vec2(cos(ang), sin(ang));
    vec2 nrm = vec2(-d.y, d.x);
    float len = 0.0012 + 0.0016 * h3.x;
    if (length(root + d * len * 0.5) < 0.0006) continue;
    float halfW0 = 0.000010 + 0.000007 * h3.y;
    float bend = (h2.x - 0.5) * 0.18 * len;
    vec2 r = pM - root;
    float t = clamp(dot(r, d) / len, 0.0, 1.0);
    vec2 c = root + d * (t * len) + nrm * (bend * t * t);
    float dist = length(pM - c);
    float halfW = halfW0 * (1.0 - 0.6 * t * t);
    // Width in pixels (fw is ~1.4 px for a length(fwidth)). A hair under ~1 px is drawn 1 px wide
    // at its true coverage, like the skin lines, and fades out between 0.6 and 0.3 px.
    float px = max(fw * 0.7, 1e-12);
    float wPx = 2.0 * halfW / px;
    float vis = smoothstep(0.3, 0.6, wPx);
    if (vis <= 0.0) continue;
    float drawHalf = max(halfW, 0.5 * px);
    float cov = clamp((drawHalf - dist) / px + 0.5, 0.0, 1.0) * vis * (halfW / drawHalf);
    ao = min(ao, 1.0 - 0.22 * vis * exp(-pow(dist / (halfW * 3.0), 2.0)));
    if (cov <= outc.a) continue;
    // Round shading across the shaft and a soft sheen along it (keratin), warm brown.
    float x = clamp(dot(pM - c, nrm) / max(halfW, 1e-9), -1.0, 1.0);
    float shade = 0.62 + 0.38 * sqrt(max(0.0, 1.0 - x * x)) + 0.18 * exp(-pow((x + 0.35) / 0.18, 2.0));
    // Cuticle scales every ~7 µm along the shaft, merged below ~1.5 px.
    float sc = 1.0 - 0.08 * detailWeight(0.000007, fw) * smoothstep(0.6, 1.0, fract(t * len / 0.000007));
    outc = vec4(vec3(0.15, 0.095, 0.065) * shade * sc, cov);
  }
  return outc;
}
// Screen-space slope of the furrow relief for perturbNormalArb, from its gradient in metres
// (finite differences in pM) chained with the smooth dFdx/dFdy of pM. Differentiating the
// relief itself per 2×2 pixel quad aliased into stripes across the furrows (C1 review round 2).
vec2 furrowDHdxy(vec2 pM, float fw, float h0, float invU) {
  float e = max(0.5 * fw, 4e-7);
  vec2 g = vec2(furrows(pM + vec2(e, 0.0), fw) - h0, furrows(pM + vec2(0.0, e), fw) - h0) / e;
  return vec2(dot(g, dFdx(pM)), dot(g, dFdy(pM))) * invU;
}
`

const SKIN_FRAG = /* glsl */ `
${FRAG_HEAD}
${SKIN_GLSL}
varying vec3 vViewPos;
varying vec3 vViewNormal;
varying vec3 vObjPos;
void main() {
  ${FRAG_START}
  vec2 pM = vObjPos.xy * uUnitM - uOriginM;
  float fw = max(length(fwidth(pM)), 1e-12);
  float h = furrows(pM, fw);
  vec3 n = normalize(vViewNormal);
  if (!gl_FrontFacing) n = -n;
  n = perturbNormalArb(vViewPos, n, furrowDHdxy(pM, fw, h, uInvU));
  vec3 albedo = SKIN * (1.0 + mottle(pM, fw)) * (1.0 - 0.3 * skinLines(pM, fw)) * cellPattern(pM, fw);
  float hairAo;
  vec4 hair = fineHairs(pM, fw, hairAo);
  gl_FragColor = vec4(mix(tissueShade(albedo * hairAo, n), hair.rgb * (0.35 + 0.65 * max(dot(n, uSunDir), 0.0)), hair.a), 1.0);
  ${FRAG_END}
}
`

function skinMaterial(unitM: number, originM: [number, number], invU: { value: number }) {
  return worldMaterial({
    vertexShader: LIT_VERT,
    fragmentShader: SKIN_FRAG,
    uniforms: { uUnitM: { value: unitM }, uOriginM: { value: new Vector2(...originM) }, uInvU: invU },
  })
}

// ---- Hand: closed height-field shell (back + palm), hole where the skin patch takes over ----

// ---- Skin patch (1 cm): the same plateau, hole where the dead-cell patch takes over ----

function buildSkin(f: SurfaceFrame, unitM: number): BufferGeometry {
  const h = f.skinHalf
  const xs = gridLines(f.skin[0] - h, f.skin[0] + h, f.corneo[0], 0.0001)
  const ys = gridLines(f.skin[1] - h, f.skin[1] + h, f.corneo[1], 0.0001)
  const nx = xs.length
  const ny = ys.length
  const pos = new Float32Array(nx * ny * 3)
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const k = (j * nx + i) * 3
      pos[k] = (xs[i] - f.skin[0]) / unitM
      pos[k + 1] = (ys[j] - f.skin[1]) / unitM
      pos[k + 2] = (plateau(f, xs[i], ys[j]) - f.skin[2]) / unitM
    }
  }
  const holeR = 0.00047
  const inHole = (x: number, y: number) => Math.hypot(x - f.corneo[0], y - f.corneo[1]) < holeR
  const idx: number[] = []
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      if (inHole(xs[i], ys[j]) && inHole(xs[i + 1], ys[j]) && inHole(xs[i], ys[j + 1]) && inHole(xs[i + 1], ys[j + 1])) continue
      const a = j * nx + i
      const b = a + 1
      const c = a + nx
      const d = c + 1
      idx.push(a, b, d, a, d, c)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

export function tissueVisuals(invU: { value: number }) {
  let skinGeom: BufferGeometry | null = null

  const skin: VisualFactory = (draw: FrameDraw, ctx: VisualContext) => {
    const f = surfaceFrame(ctx.graph)
    const node = getNode(ctx.graph, draw.id)
    skinGeom ??= buildSkin(f, node.unitM)
    const m = skinMaterial(node.unitM, [f.corneo[0] - f.skin[0], f.corneo[1] - f.skin[1]], invU)
    return { object: new Mesh(skinGeom, m), tissue: true, dispose: () => m.dispose() }
  }

  return { skin, corneocytes: corneocyteVisual(invU), livingLayer: livingLayerVisual, livingCell: livingCellVisual, nucleus: nucleusVisual }
}

// ---- Dead cells ----

const PLATE_FRAG = /* glsl */ `
${FRAG_HEAD}
${SKIN_GLSL}
varying vec3 vViewPos;
varying vec3 vViewNormal;
varying vec3 vObjPos;
varying vec3 vTint;
varying vec3 vLocal;
varying vec3 vNodeUp;
void main() {
  ${FRAG_START}
  vec2 pM = vObjPos.xy * uUnitM;
  float fw = max(length(fwidth(pM)), 1e-12);
  float w = detailWeight(0.000035, fw);
  float rr = length(vLocal.xy);
  float rim = smoothstep(0.78, 1.0, rr) * w;
  vec3 n = normalize(vViewNormal);
  if (!gl_FrontFacing) n = -n;
  // Sub-pixel: exactly the skin plateau (normal up, skin albedo). Resolved: plate tint, edges, slight relief.
  // The skin lines run on across the plates (same field, same shading as the skin around).
  float h = furrows(pM, fw);
  vec3 albedo = SKIN * (1.0 + mottle(pM, fw)) * mix(vec3(1.0), vTint, w) * (1.0 - 0.32 * rim) * (1.0 - 0.3 * skinLines(pM, fw));
  n = normalize(mix(normalize(vNodeUp), n, w));
  // The skin lines cross the plates as albedo only: bumping the normals of thin shingled plates
  // hatched the furrows into a striped band at s ≈ −3.1 (C1 review round 2; off, the band is gone).
  float hairAo;
  vec4 hair = fineHairs(pM, fw, hairAo);
  gl_FragColor = vec4(mix(tissueShade(albedo * hairAo, n), hair.rgb * (0.35 + 0.65 * max(dot(n, uSunDir), 0.0)), hair.a), 1.0);
  ${FRAG_END}
}
`

function plateGeometry(): BufferGeometry {
  const g = new CylinderGeometry(1, 1, 1, 6, 1)
  g.rotateX(Math.PI / 2)
  const p = g.getAttribute('position')
  const jag = [1.0, 0.86, 1.08, 0.93, 1.12, 0.9]
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const r = Math.hypot(x, y)
    if (r < 1e-6) continue
    const a = Math.atan2(y, x)
    const s = Math.round(((a + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 3)) % 6
    p.setXY(i, x * jag[s], y * jag[s])
  }
  g.deleteAttribute('uv')
  g.computeVertexNormals()
  return g
}

function corneocyteVisual(invU: { value: number }): VisualFactory {
  let cached: { geom: BufferGeometry; matrices: Float32Array; tints: Float32Array; count: number } | null = null
  return (draw: FrameDraw, ctx: VisualContext) => {
    const node = getNode(ctx.graph, draw.id)
    const f = surfaceFrame(ctx.graph)
    if (!cached) {
      const r = rng(1312)
      const mats: number[] = []
      const tints: number[] = []
      const a = 0.3 // lattice, node units (30 µm)
      const m4 = new Matrix4()
      const q = new Quaternion()
      // SC_LAYERS layers, SC_LAYER_STEP apart, each plate CORNEOCYTE_THICKNESS thick (inward-graph.ts).
      // Neighbouring plates of one layer overlap like shingles: each sits a little higher than
      // the one before it in a fixed order, so overlaps never share a depth (no z-fighting moiré).
      const step = SC_LAYER_STEP_M / node.unitM
      const thick = CORNEOCYTE_THICKNESS_M / node.unitM
      for (let L = 0; L < SC_LAYERS; L++) {
        const zTop = 0.003 - L * step
        const sx = L * 0.37 * a
        const sy = L * 0.21 * a
        for (let j = -20; j <= 20; j++) {
          for (let i = -20; i <= 20; i++) {
            const x = sx + a * (i + 0.5 * j) + (r() - 0.5) * 0.08
            const y = sy + a * (Math.sqrt(3) / 2) * j + (r() - 0.5) * 0.08
            if (Math.hypot(x, y) > 4.8) continue
            const rad = 0.175 * (0.9 + r() * 0.22)
            const asp = 0.85 + r() * 0.3
            const sag = (plateau(f, f.corneo[0] + x * node.unitM, f.corneo[1] + y * node.unitM) - f.corneo[2]) / node.unitM
            const shingle = ((((i * 3 + j * 5) % 7) + 7) % 7) * (0.35 * thick / 7)
            q.setFromAxisAngle(new Vector3(0, 0, 1), r() * Math.PI * 2)
            m4.compose(new Vector3(x, y, zTop - thick / 2 + sag + shingle), q, new Vector3(rad * asp, rad / asp, thick))
            mats.push(...m4.elements)
            const t = 0.9 + r() * 0.22
            tints.push(t * 1.04, t, t * 0.94 + r() * 0.06)
          }
        }
      }
      cached = { geom: plateGeometry(), matrices: new Float32Array(mats), tints: new Float32Array(tints), count: tints.length / 3 }
    }
    const m = worldMaterial({
      vertexShader: LIT_INSTANCED_VERT,
      fragmentShader: PLATE_FRAG,
      uniforms: { uUnitM: { value: node.unitM }, uOriginM: { value: new Vector2(0, 0) }, uInvU: invU },
    })
    const geom = cached.geom.clone()
    geom.setAttribute('aTint', new InstancedBufferAttribute(cached.tints, 3))
    const mesh = new InstancedMesh(geom, m, cached.count)
    mesh.instanceMatrix.array.set(cached.matrices)
    mesh.instanceMatrix.needsUpdate = true
    return { object: mesh, tissue: true, dispose: () => (geom.dispose(), m.dispose(), mesh.dispose()) }
  }
}

// ---- Living cells ----

/** Section of a cut cell: where the view ray meets the cut plane (three's first clipping plane), in the cell's own units. */
const SECTION_GLSL = /* glsl */ `
varying vec3 vSec;
varying vec3 vEyeL;
vec3 sectionPoint(vec3 viewPos, out vec3 nCut) {
  vec3 dir = normalize(viewPos);
  nCut = -dir;
#if NUM_CLIPPING_PLANES > 0
  vec4 pl = clippingPlanes[0];
  float dn = dot(dir, pl.xyz);
  float tQ = length(viewPos);
  float tP = abs(dn) > 1e-6 ? clamp(-pl.w / dn, 0.0, tQ) : tQ;
  nCut = -sign(dn) * pl.xyz;
  return vEyeL + (vSec - vEyeL) * (tP / tQ);
#else
  return vSec;
#endif
}
`

const CELL_FRAG = /* glsl */ `
${FRAG_HEAD}
${SECTION_GLSL}
varying vec3 vViewPos;
varying vec3 vViewNormal;
varying vec3 vObjPos;
uniform vec3 uAlbedo;
uniform vec3 uCut;
uniform vec3 uNucAlbedo;
uniform vec3 uNucC;
uniform float uNucR;
void main() {
  ${FRAG_START}
  vec3 n = normalize(vViewNormal);
  if (!gl_FrontFacing) {
    // A cut cell, seen through the cut: shade the section itself (cytoplasm with its granules,
    // the membrane as a darker rim, the nucleus as a disc), not the inside of a hollow shell.
    vec3 nCut;
    vec3 P = sectionPoint(vViewPos, nCut);
    float fw = max(length(fwidth(P)), 1e-9);
    float rr = length(P);
    vec3 alb = uCut * (0.92 + 0.16 * (vnoise(P.xy * 13.0 + P.z * 7.0) - 0.5) * 2.0 * detailWeight(0.08, fw));
    alb *= 1.0 - 0.4 * smoothstep(0.86, 1.0, rr);
    if (uNucR > 0.0) {
      float dN = length(P - uNucC);
      float inN = 1.0 - smoothstep(uNucR - 0.015, uNucR, dN);
      vec3 nalb = uNucAlbedo * (0.9 + 0.2 * (vnoise(P.xy * 38.0 + P.z * 21.0) - 0.5) * 2.0 * detailWeight(0.03, fw));
      alb = mix(alb, nalb, inN);
      alb *= 1.0 - 0.35 * (smoothstep(uNucR - 0.05, uNucR - 0.01, dN) - smoothstep(uNucR, uNucR + 0.02, dN));
    }
    gl_FragColor = vec4(sunShade(alb, nCut, 0.6, 0.2), 1.0);
  } else {
    float ndv = clamp(dot(n, normalize(-vViewPos)), 0.0, 1.0);
    vec3 albedo = uAlbedo * (0.72 + 0.28 * sqrt(ndv));
    gl_FragColor = vec4(sunShade(albedo, n, 0.6, 0.2), 1.0);
  }
  ${FRAG_END}
}
`

const CELL_INSTANCED_FRAG = CELL_FRAG.replace('varying vec3 vObjPos;', 'varying vec3 vObjPos;\nvarying vec3 vTint;\nvarying vec3 vLocal;').replace('uAlbedo * (', 'uAlbedo * vTint * (')

const CELL_VERT = LIT_VERT.replace('varying vec3 vObjPos;', 'varying vec3 vObjPos;\nvarying vec3 vSec;\nvarying vec3 vEyeL;').replace(
  'vObjPos = position;',
  'vObjPos = position;\n  vSec = position;\n  vEyeL = (inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz;',
)
const CELL_INSTANCED_VERT = LIT_INSTANCED_VERT.replace('varying vec3 vNodeUp;', 'varying vec3 vNodeUp;\nvarying vec3 vSec;\nvarying vec3 vEyeL;').replace(
  'vLocal = position;',
  'vLocal = position;\n  vSec = position;\n  vEyeL = (inverse(modelViewMatrix * instanceMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz;',
)

/**
 * The nucleus: a double membrane studded with nuclear pores (~120 nm rings, ~10 per µm²,
 * jittered on a 0.316 µm lattice: positions schematic), drawn only where they are resolved.
 * Inside (seen through the cut of the last focus sink) is the nucleoplasm.
 */
const NUCLEUS_FRAG = /* glsl */ `
${FRAG_HEAD}
varying vec3 vViewPos;
varying vec3 vViewNormal;
varying vec3 vObjPos;
uniform float uGrain;
uniform float uPores;
vec3 hash33(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}
// Distance (µm) to the nearest pore centre, and the angle around it. The pores live on the
// surface: each cell of a jittered 0.40 µm lattice near the surface puts one pore where its
// point projects onto the sphere through p (radius |p|), ~10 per µm² (Maul & Deaven 1977; a 3D
// lattice cut by the surface left only 1 in 6 of them, C1 review). Positions are schematic.
const float PORE_L = 0.40;
vec2 poreNear(vec3 p) {
  float R = length(p);
  vec3 q = p / PORE_L;
  vec3 i = floor(q);
  float md = 1e9;
  vec3 best = vec3(0.0);
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 g = i + vec3(float(x), float(y), float(z));
    // Jitter within the middle 40 % of each cell: neighbours stay ≥ ~0.24 µm apart (no overlaps).
    vec3 c = (g + 0.3 + 0.4 * hash33(g)) * PORE_L;
    c = normalize(c) * R;
    float d = length(p - c);
    if (d < md) { md = d; best = c; }
  }
  // Angle around the pore in its tangent plane (for the eightfold ring).
  vec3 nrm = best / max(R, 1e-9);
  vec3 t1 = normalize(cross(nrm, abs(nrm.z) < 0.9 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0)));
  vec3 t2 = cross(nrm, t1);
  vec3 o = p - best;
  return vec2(md, atan(dot(o, t2), dot(o, t1)));
}
const vec3 PLASM = vec3(0.023, 0.011, 0.011);
void main() {
  ${FRAG_START}
  vec3 n = normalize(vViewNormal);
  vec3 p = vObjPos * uGrain;
  float fw = max(length(fwidth(p)), 1e-9);
  if (!gl_FrontFacing) {
    // Nucleoplasm (the inside, seen past the cut).
    float g = (vnoise(p.xy * 6.0 + p.z * 3.0) - 0.5) * detailWeight(0.15, fw);
    gl_FragColor = vec4(PLASM * (1.0 + 0.5 * g) * 1.3, 1.0);
  } else {
    float c = (vnoise(p.xy * 2.1 + p.z * 1.3) - 0.5) * detailWeight(0.5, fw) + (vnoise(p.yz * 5.3 + p.x) - 0.5) * 0.6 * detailWeight(0.2, fw);
    // An opaque, warm envelope (C1 review: it read as a glass dish): no view-angle sheen.
    vec3 albedo = vec3(0.34, 0.18, 0.15) * (1.0 + 0.35 * c);
    if (uPores > 0.0) {
      // Pore complexes: a raised ring (~120 nm across) around a darker channel.
      float w = detailWeight(0.12, fw) * uPores;
      vec2 pa = poreNear(vObjPos);
      float d = pa.x;
      // Eight spokes around the ring (the pore complex's eightfold symmetry).
      float spokes = 0.75 + 0.25 * cos(8.0 * pa.y);
      float ring = smoothstep(0.035, 0.05, d) * (1.0 - smoothstep(0.05, 0.068, d));
      float hole = 1.0 - smoothstep(0.018, 0.03, d);
      // Low contrast: a pore is a slightly raised ring over a shallow dimple, not an eye.
      albedo *= 1.0 + w * (0.22 * ring * spokes - 0.25 * hole);
    }
    gl_FragColor = vec4(sunShade(albedo, n, 0.6, 0.22), 1.0);
  }
  ${FRAG_END}
}
`

let cellGeoms: Map<number, BufferGeometry> | null = null
/** A lumpy polyhedral cell of radius 1 (the same lumps at every detail level). */
function cellGeometry(detail: number): BufferGeometry {
  cellGeoms ??= new Map()
  let g = cellGeoms.get(detail)
  if (g) return g
  const ico = mergeVertices(new IcosahedronGeometry(1, detail).deleteAttribute('normal').deleteAttribute('uv'))
  const p = ico.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const v = new Vector3(p.getX(i), p.getY(i), p.getZ(i)).normalize()
    const lump = 1 + 0.07 * Math.sin(3.1 * v.x + 1.3) * Math.sin(2.7 * v.y + 0.4) + 0.05 * Math.sin(4.3 * v.z + 2.1) * Math.cos(3.3 * v.x)
    p.setXYZ(i, v.x * lump, v.y * lump, v.z * lump)
  }
  ico.computeVertexNormals()
  cellGeoms.set(detail, (g = ico))
  return g
}

const CELL_ALBEDO = new Vector3(0.48, 0.27, 0.22)
const CELL_CUT = new Vector3(0.36, 0.2, 0.165)
const NUC_ALBEDO = new Vector3(0.2, 0.095, 0.11)

/** Keratinocytes around the followed one: two staggered layers under the dead layer, ~700 cells. */
const livingLayerVisual: VisualFactory = (draw: FrameDraw, ctx: VisualContext) => {
  const cell = getNode(ctx.graph, 'living-cell')
  const r = rng(555)
  const a = 0.123
  const hx = cell.offset[0]
  const hy = cell.offset[1]
  const cells: number[] = []
  const nuclei: number[] = []
  const tints: number[] = []
  const m4 = new Matrix4()
  const q = new Quaternion()
  const NUC_LOCAL = 0.56
  for (let L = 0; L < 2; L++) {
    const z = cell.offset[2] - L * 0.105
    const sx = L * 0.5 * a
    const sy = L * 0.29 * a
    for (let j = -14; j <= 14; j++) {
      for (let i = -14; i <= 14; i++) {
        if (L === 0 && i === 0 && j === 0) continue // the HOME cell is its own node
        const x = hx + sx + a * (i + 0.5 * j) + (r() - 0.5) * 0.024
        const y = hy + sy + a * (Math.sqrt(3) / 2) * j + (r() - 0.5) * 0.024
        if (Math.hypot(x - hx, y - hy) > 1.2) continue
        q.setFromAxisAngle(new Vector3(0, 0, 1), r() * Math.PI * 2)
        // Wider than the lattice (7.4 vs 6.15 µm half-spacing): neighbours press into each other and
        // meet along flat faces, packed polyhedra rather than balloons with gaps (C1 review).
        const s = 0.074 * (0.95 + r() * 0.1)
        // Heights vary little (±0.15 µm), so no neighbour reaches the sink's cut above the cell tops.
        m4.compose(new Vector3(x, y, z + (r() - 0.5) * 0.003), q, new Vector3(s, s * (0.92 + r() * 0.16), 0.06 * 0.92))
        cells.push(...m4.elements)
        m4.compose(new Vector3(x, y, z), q, new Vector3(s * NUC_LOCAL, s * NUC_LOCAL * 0.97, s * NUC_LOCAL * 0.92 * 0.95))
        nuclei.push(...m4.elements)
        const t = 0.92 + r() * 0.16
        tints.push(t, t * (0.96 + r() * 0.06), t)
      }
    }
  }
  const count = tints.length / 3
  const cg = cellGeometry(3).clone()
  cg.setAttribute('aTint', new InstancedBufferAttribute(new Float32Array(tints), 3))
  const ng = new IcosahedronGeometry(1, 3)
  ng.setAttribute('aTint', new InstancedBufferAttribute(new Float32Array(tints), 3))
  const cm = worldMaterial({
    vertexShader: CELL_INSTANCED_VERT,
    fragmentShader: CELL_INSTANCED_FRAG,
    uniforms: { uAlbedo: { value: CELL_ALBEDO }, uCut: { value: CELL_CUT }, uNucAlbedo: { value: NUC_ALBEDO }, uNucC: { value: new Vector3() }, uNucR: { value: NUC_LOCAL } },
    doubleSided: true,
  })
  const nm = worldMaterial({
    vertexShader: LIT_INSTANCED_VERT.replace('vObjPos = p.xyz;', 'vObjPos = position * 3.3;'),
    fragmentShader: NUCLEUS_FRAG.replace('varying vec3 vObjPos;', 'varying vec3 vObjPos;\nvarying vec3 vTint;\nvarying vec3 vLocal;'),
    uniforms: { uGrain: { value: 1 }, uPores: { value: 0 } },
  })
  const cmesh = new InstancedMesh(cg, cm, count)
  cmesh.instanceMatrix.array.set(cells)
  const nmesh = new InstancedMesh(ng, nm, count)
  nmesh.instanceMatrix.array.set(nuclei)
  // Deeper tissue under the modelled layers, so the gaps between cells never show the sky.
  const fg = new CircleGeometry(1.3, 96)
  fg.translate(hx, hy, cell.offset[2] - 0.105 - 0.065)
  const fm = worldMaterial({ vertexShader: CELL_VERT, fragmentShader: CELL_FRAG, uniforms: { uAlbedo: { value: CELL_CUT.clone().multiplyScalar(0.7) }, uCut: { value: CELL_CUT }, uNucAlbedo: { value: NUC_ALBEDO }, uNucC: { value: new Vector3() }, uNucR: { value: 0 } } })
  const g = new Group()
  g.add(new Mesh(fg, fm), cmesh, nmesh)
  return { object: g, tissue: true, dispose: () => (cg.dispose(), ng.dispose(), fg.dispose(), cm.dispose(), nm.dispose(), fm.dispose()) }
}

const livingCellVisual: VisualFactory = () => {
  const geom = cellGeometry(5)
  const m = worldMaterial({
    vertexShader: CELL_VERT,
    fragmentShader: CELL_FRAG,
    uniforms: { uAlbedo: { value: CELL_ALBEDO }, uCut: { value: CELL_CUT }, uNucAlbedo: { value: NUC_ALBEDO }, uNucC: { value: new Vector3() }, uNucR: { value: 0 } },
    doubleSided: true,
  })
  const mesh = new Mesh(geom, m)
  mesh.scale.set(0.74, 0.74, 0.552)
  mesh.updateMatrix()
  const g = new Group()
  g.add(mesh)
  return { object: g, tissue: true, dispose: () => m.dispose() }
}

const nucleusVisual: VisualFactory = (draw: FrameDraw, ctx: VisualContext) => {
  // The molecular assets are needed about three decades from here: start loading now.
  startInwardPreload()
  const node = getNode(ctx.graph, draw.id)
  const r = node.radiusM / node.unitM
  const geom = new SphereGeometry(r, 192, 128)
  const m = worldMaterial({ vertexShader: LIT_VERT, fragmentShader: NUCLEUS_FRAG, uniforms: { uGrain: { value: 1 }, uPores: { value: 1 } }, doubleSided: true })
  return { object: new Mesh(geom, m), tissue: true, dispose: () => (geom.dispose(), m.dispose()) }
}
