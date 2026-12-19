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
import { getNode } from '../engine/scale-graph'
import { dorsalHeight, gridLines, handSdf, handSdfGrad, palmHeight, plateau, surfaceFrame, type SurfaceFrame } from './surface'
import { FRAG_END, FRAG_HEAD, FRAG_START, LIT_INSTANCED_VERT, LIT_VERT, worldMaterial } from './shaders'
import type { VisualContext, VisualFactory } from './visual-types'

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
// Skin lines (furrows): metres, <= 0. The same field everywhere, plates included.
float furrows(vec2 pM, float fw) {
  float e1 = voronoiEdge(pM / 0.00065) * 0.00065;
  float e2 = voronoiEdge(pM / 0.00017 + 17.0) * 0.00017;
  return -0.000035 * exp(-pow(e1 / 0.000028, 2.0)) * detailWeight(0.00006, fw)
         - 0.00001 * exp(-pow(e2 / 0.000012, 2.0)) * detailWeight(0.000025, fw);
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
  n = perturbNormalArb(vViewPos, n, vec2(dFdx(h * uInvU), dFdy(h * uInvU)));
  vec3 albedo = SKIN * (1.0 + mottle(pM, fw)) * (1.0 - 0.3 * clamp(-h / 0.000035, 0.0, 1.0)) * cellPattern(pM, fw);
  gl_FragColor = vec4(tissueShade(albedo, n), 1.0);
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

function buildHand(f: SurfaceFrame, unitM: number): BufferGeometry {
  const xs = gridLines(-0.095, 0.095, f.skin[0], 0.001)
  const ys = gridLines(-0.045, 0.045, f.skin[1], 0.001)
  const nx = xs.length
  const ny = ys.length
  const pos: number[] = []
  const idx: number[] = []
  const sdf = new Float64Array(nx * ny)
  const px = new Float64Array(nx * ny)
  const py = new Float64Array(nx * ny)
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i
      const d = handSdf(xs[i], ys[j])
      sdf[k] = d
      if (d > 0) {
        const [gx, gy] = handSdfGrad(xs[i], ys[j])
        px[k] = xs[i] - gx * d
        py[k] = ys[j] - gy * d
      } else {
        px[k] = xs[i]
        py[k] = ys[j]
      }
    }
  }
  const inHole = (x: number, y: number) => Math.abs(x - f.skin[0]) < f.skinHalf && Math.abs(y - f.skin[1]) < f.skinHalf
  for (const side of [0, 1]) {
    const base = pos.length / 3
    for (let k = 0; k < nx * ny; k++) {
      const x = px[k]
      const y = py[k]
      const z = sdf[k] > 0 ? 0 : side === 0 ? dorsalHeight(f, x, y) : palmHeight(f, x, y)
      pos.push(x / unitM, y / unitM, z / unitM)
    }
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const a = j * nx + i
        const b = a + 1
        const c = a + nx
        const d = c + 1
        if (sdf[a] > 0 && sdf[b] > 0 && sdf[c] > 0 && sdf[d] > 0) continue
        if (side === 0 && inHole((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2)) continue
        if (side === 0) idx.push(base + a, base + b, base + d, base + a, base + d, base + c)
        else idx.push(base + a, base + d, base + b, base + a, base + c, base + d)
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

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
  let handGeom: BufferGeometry | null = null
  let skinGeom: BufferGeometry | null = null

  const hand: VisualFactory = (draw: FrameDraw, ctx: VisualContext) => {
    const f = surfaceFrame(ctx.graph)
    const node = getNode(ctx.graph, draw.id)
    handGeom ??= buildHand(f, node.unitM)
    const m = skinMaterial(node.unitM, [f.corneo[0], f.corneo[1]], invU)
    return { object: new Mesh(handGeom, m), tissue: true, dispose: () => m.dispose() }
  }

  const skin: VisualFactory = (draw: FrameDraw, ctx: VisualContext) => {
    const f = surfaceFrame(ctx.graph)
    const node = getNode(ctx.graph, draw.id)
    skinGeom ??= buildSkin(f, node.unitM)
    const m = skinMaterial(node.unitM, [f.corneo[0] - f.skin[0], f.corneo[1] - f.skin[1]], invU)
    return { object: new Mesh(skinGeom, m), tissue: true, dispose: () => m.dispose() }
  }

  return { hand, skin, corneocytes: corneocyteVisual(invU), livingLayer: livingLayerVisual, livingCell: livingCellVisual, nucleus: nucleusVisual }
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
  vec3 albedo = SKIN * (1.0 + mottle(pM, fw)) * mix(vec3(1.0), vTint, w) * (1.0 - 0.32 * rim) * (1.0 - 0.3 * clamp(-h / 0.000035, 0.0, 1.0));
  n = normalize(mix(normalize(vNodeUp), n, w));
  n = perturbNormalArb(vViewPos, n, vec2(dFdx(h * uInvU), dFdy(h * uInvU)));
  gl_FragColor = vec4(tissueShade(albedo, n), 1.0);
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
      for (let L = 0; L < 4; L++) {
        const zTop = 0.004 - L * 0.025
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
            q.setFromAxisAngle(new Vector3(0, 0, 1), r() * Math.PI * 2)
            m4.compose(new Vector3(x, y, zTop - 0.004 + sag), q, new Vector3(rad * asp, rad / asp, 0.008))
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

const CELL_FRAG = /* glsl */ `
${FRAG_HEAD}
varying vec3 vViewPos;
varying vec3 vViewNormal;
varying vec3 vObjPos;
uniform vec3 uAlbedo;
uniform vec3 uCut;
void main() {
  ${FRAG_START}
  vec3 n = normalize(vViewNormal);
  if (!gl_FrontFacing) {
    // Inside a cut cell: the section face. Shaded as the cut plane (facing the eye, lit like the
    // front faces at normal incidence) so it reads as cytoplasm in section, not a hollow cup.
    gl_FragColor = vec4(sunShade(uCut, normalize(-vViewPos), 0.6, 0.2), 1.0);
  } else {
    float ndv = clamp(dot(n, normalize(-vViewPos)), 0.0, 1.0);
    vec3 albedo = uAlbedo * (0.72 + 0.28 * sqrt(ndv));
    gl_FragColor = vec4(sunShade(albedo, n, 0.6, 0.2), 1.0);
  }
  ${FRAG_END}
}
`

const CELL_INSTANCED_FRAG = CELL_FRAG.replace('varying vec3 vObjPos;', 'varying vec3 vObjPos;\nvarying vec3 vTint;\nvarying vec3 vLocal;').replace('uAlbedo * (', 'uAlbedo * vTint * (')

const NUCLEUS_FRAG = /* glsl */ `
${FRAG_HEAD}
varying vec3 vViewPos;
varying vec3 vViewNormal;
varying vec3 vObjPos;
uniform float uGrain;
void main() {
  ${FRAG_START}
  vec3 n = normalize(vViewNormal);
  vec3 p = vObjPos * uGrain;
  float fw = max(length(fwidth(p)), 1e-9);
  float c = (vnoise(p.xy * 2.1 + p.z * 1.3) - 0.5) * detailWeight(0.5, fw) + (vnoise(p.yz * 5.3 + p.x) - 0.5) * 0.6 * detailWeight(0.2, fw);
  float ndv = clamp(dot(n, normalize(-vViewPos)), 0.0, 1.0);
  vec3 albedo = vec3(0.27, 0.13, 0.15) * (1.0 + 0.45 * c) * (0.75 + 0.25 * ndv);
  gl_FragColor = vec4(sunShade(albedo, n, 0.6, 0.22), 1.0);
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
  for (let L = 0; L < 3; L++) {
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
        const s = 0.06 * (0.93 + r() * 0.14)
        m4.compose(new Vector3(x, y, z + (r() - 0.5) * 0.01), q, new Vector3(s, s * (0.92 + r() * 0.16), s * 0.92))
        cells.push(...m4.elements)
        m4.compose(new Vector3(x + (r() - 0.5) * 0.008, y + (r() - 0.5) * 0.008, z), q, new Vector3(0.034, 0.033, 0.031))
        nuclei.push(...m4.elements)
        const t = 0.92 + r() * 0.16
        tints.push(t, t * (0.96 + r() * 0.06), t)
      }
    }
  }
  const count = tints.length / 3
  const cg = cellGeometry(3).clone()
  cg.setAttribute('aTint', new InstancedBufferAttribute(new Float32Array(tints), 3))
  const ng = new SphereGeometry(1, 40, 28)
  ng.setAttribute('aTint', new InstancedBufferAttribute(new Float32Array(tints), 3))
  const cm = worldMaterial({ vertexShader: LIT_INSTANCED_VERT, fragmentShader: CELL_INSTANCED_FRAG, uniforms: { uAlbedo: { value: CELL_ALBEDO }, uCut: { value: CELL_CUT } }, doubleSided: true })
  const nm = worldMaterial({ vertexShader: LIT_INSTANCED_VERT.replace('vObjPos = p.xyz;', 'vObjPos = position * 3.3;'), fragmentShader: NUCLEUS_FRAG.replace('varying vec3 vObjPos;', 'varying vec3 vObjPos;\nvarying vec3 vTint;\nvarying vec3 vLocal;'), uniforms: { uGrain: { value: 1 } } })
  const cmesh = new InstancedMesh(cg, cm, count)
  cmesh.instanceMatrix.array.set(cells)
  const nmesh = new InstancedMesh(ng, nm, count)
  nmesh.instanceMatrix.array.set(nuclei)
  // Deeper tissue under the three modelled layers, so the gaps between cells never show the sky.
  const fg = new CircleGeometry(1.3, 96)
  fg.translate(hx, hy, cell.offset[2] - 2 * 0.105 - 0.05)
  const fm = worldMaterial({ vertexShader: LIT_VERT, fragmentShader: CELL_FRAG, uniforms: { uAlbedo: { value: CELL_CUT.clone().multiplyScalar(0.7) }, uCut: { value: CELL_CUT } } })
  const g = new Group()
  g.add(new Mesh(fg, fm), cmesh, nmesh)
  return { object: g, tissue: true, dispose: () => (cg.dispose(), ng.dispose(), fg.dispose(), cm.dispose(), nm.dispose(), fm.dispose()) }
}

const livingCellVisual: VisualFactory = () => {
  const geom = cellGeometry(5)
  const m = worldMaterial({ vertexShader: LIT_VERT, fragmentShader: CELL_FRAG, uniforms: { uAlbedo: { value: CELL_ALBEDO }, uCut: { value: CELL_CUT } }, doubleSided: true })
  const mesh = new Mesh(geom, m)
  mesh.scale.set(0.6, 0.6, 0.552)
  mesh.updateMatrix()
  const g = new Group()
  g.add(mesh)
  return { object: g, tissue: true, dispose: () => m.dispose() }
}

const nucleusVisual: VisualFactory = (draw: FrameDraw, ctx: VisualContext) => {
  const node = getNode(ctx.graph, draw.id)
  const r = node.radiusM / node.unitM
  const geom = new SphereGeometry(r, 128, 96)
  const m = worldMaterial({ vertexShader: LIT_VERT, fragmentShader: NUCLEUS_FRAG, uniforms: { uGrain: { value: 1 } } })
  return { object: new Mesh(geom, m), tissue: true, dispose: () => (geom.dispose(), m.dispose()) }
}
