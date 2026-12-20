/**
 * The atoms around HOME, below s = −8: the van der Waals spheres become electron density.
 *
 * Above s = −8 the nucleosome visual draws these atoms itself (hard spheres). From s = −8 the
 * chromatin visual leaves out every atom within 2 nm of HOME and this visual draws them with
 * the same shading, so the handover is pixel-identical. Then each atom's edge morphs from the
 * hard sphere to its physical profile: the opacity of a column through the atom,
 *   α = 1 − exp(−κ · F / F0),
 * where F is the electron column density along the view ray from the eye onward (from the
 * Hartree–Fock density of carbon, carbon-density.ts, scaled to each element's van der Waals
 * radius) and F0 makes α = ½ at the van der Waals radius, so at κ = 1 the soft edge sits where
 * the hard sphere was. Then κ falls (an exposure, not a change of the atom): the atom turns
 * from a soft ball into a faint cloud and the nucleus shows through as one bright point.
 * When the eye is inside an atom's cloud that atom is drawn over the whole screen.
 *
 * Only the followed carbon (the atom nearest HOME) becomes a cloud. Its neighbours stay the
 * crisp Goodsell spheres they were and recede by the depth cue as the camera closes on the one
 * atom: they leave the frame sharp, so no stretch of the approach is a screen of out-of-focus
 * blobs (C1 review round 2), and opaque, depth-tested spheres have no draw-order pops.
 */
import { AdditiveBlending, CustomBlending, DataTexture, FloatType, Group, InstancedBufferAttribute, InstancedBufferGeometry, BufferAttribute, Mesh, NearestFilter, OneFactor, OneMinusSrcAlphaFactor, RedFormat, Vector2, Vector3, type ShaderMaterial } from 'three'
import type { FrameDraw } from '../../engine/frame'
import { BOHR_M } from '../../engine/inward-graph'
import { getNode } from '../../engine/scale-graph'
import { FRAG_END, FRAG_HEAD, FRAG_START, VERT_HEAD, VERT_TAIL, worldMaterial } from '../shaders'
import type { FrameContext, VisualContext, VisualFactory } from '../visual-types'
import { F0, SLAB_TABLE, slabColumn } from './carbon-density'
import { chromatinShared, inwardLook, startInwardPreload } from './chromatin'
import { qrot, type Quat, type V3 } from './field'

void AdditiveBlending

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** s at which the carbon node takes the local atoms over from the nucleosome visual. */
export const LOCAL_HANDOVER_S = -8
/** Hard → physical edge. */
export function edgeMorph(s: number): number {
  return smooth(-8.4, -9.4, s)
}
/**
 * Exposure κ: 1 while the soft edge forms, then down ~2.4 decades per decade to a dim floor. It
 * starts falling as the atom grows to fill the frame (s ≈ −9.2), so what fills it is the radial
 * fall-off of the density (dense core, faint shell), never a flat wall.
 */
export function kappaCurve(s: number): number {
  const t = smooth(-8.8, -10.8, s)
  return 10 ** (-4.8 * t)
}

/** log10 F(b, h) table on SLAB_TABLE's grid, 64×64 (computed once, ~50 ms). */
let slabTex: DataTexture | null = null
const SLAB_N = 64
function slabTexture(): DataTexture {
  if (slabTex) return slabTex
  const { bMin, bMax, hMin, hMax } = SLAB_TABLE
  const data = new Float32Array(SLAB_N * SLAB_N)
  for (let j = 0; j < SLAB_N; j++) {
    const h = 10 ** (hMin + ((hMax - hMin) * j) / (SLAB_N - 1))
    for (let i = 0; i < SLAB_N; i++) {
      const b = 10 ** (bMin + ((bMax - bMin) * i) / (SLAB_N - 1))
      data[j * SLAB_N + i] = Math.log10(Math.max(1e-30, slabColumn(b, h, 90)))
    }
  }
  slabTex = new DataTexture(data, SLAB_N, SLAB_N, RedFormat, FloatType)
  slabTex.minFilter = NearestFilter
  slabTex.magFilter = NearestFilter
  slabTex.needsUpdate = true
  return slabTex
}

const CLOUD_VERT = /* glsl */ `
${VERT_HEAD}
attribute vec3 iCentre;
attribute float iRadius;
attribute vec3 iColor;
uniform float uOutlineView;
uniform float uSoft;
uniform float uNearFade;
varying vec3 vCentre;
varying float vRadius;
varying vec3 vColor;
varying float vFade;
varying float vFull;
void main() {
  float k = length(modelViewMatrix[0].xyz);
  vec4 cv = modelViewMatrix * vec4(iCentre, 1.0);
  float rv = iRadius * k;
  float re = mix(rv, rv * 1.6, uSoft); // the density reaches ~1.6 van der Waals radii
  float d = length(cv.xyz);
  vCentre = cv.xyz;
  vRadius = rv;
  vColor = iColor;
  // Neighbours dissolve as the eye comes within ~3 of their radii (eye distance, closed form):
  // the eye ends inside the followed atom's cloud, which the bonded neighbours' van der Waals
  // spheres overlap; drawn hard, they swept past the eye as huge flat walls (C1 review round 2).
  vFade = mix(1.0, smoothstep(1.3 * rv, 2.2 * rv, d), uNearFade);
  vec4 mvPosition;
  vFull = 0.0;
  if (d < re * 1.3) {
    // Eye inside the cloud: cover the screen just beyond the near plane.
    vFull = 1.0;
    gl_Position = vec4(position.xy, -0.9999, 1.0);
    mvPosition = vec4(0.0, 0.0, -1.0, 1.0);
  } else {
    vec3 dir = cv.xyz / d;
    // (ux, uy) counter-clockwise as seen from the eye, so the quad is front-facing.
    vec3 ux = normalize(cross(dir, abs(dir.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
    vec3 uy = cross(ux, dir);
    float h = re * d / sqrt(max(d * d - re * re, 1e-12 * d * d)) + uOutlineView * d;
    float front = min(re, d * 0.5);
    vec3 q = cv.xyz - dir * front;
    float sc = (d - front) / d;
    mvPosition = vec4(q + (ux * position.x + uy * position.y) * h * sc, 1.0);
    gl_Position = projectionMatrix * mvPosition;
  }
  ${VERT_TAIL}
}
`

const CLOUD_FRAG = /* glsl */ `
${FRAG_HEAD}
uniform mat4 projectionMatrix;
uniform vec2 uRes;
uniform float uOutlineView;
uniform float uOutlineDepth;
uniform float uPxPerView;
uniform vec3 uFogColor;
uniform float uFogLength;
uniform float uSat;
uniform float uSoft;
uniform float uNearFade;
uniform float uKappa;
uniform float uF0;
uniform float uBohrPerView;
uniform sampler2D tSlab;
uniform vec4 uSlab; // bMin, bMax, hMin, hMax (log10 bohr)
varying vec3 vCentre;
varying float vRadius;
varying vec3 vColor;
varying float vFade;
varying float vFull;
const vec3 OUTLINE = vec3(0.018, 0.012, 0.010);
const float CARBON_VDW_BOHR = ${(1.7e-10 / BOHR_M).toFixed(6)};
float slabAt(float lb, float lh) {
  float x = clamp((lb - uSlab.x) / (uSlab.y - uSlab.x), 0.0, 1.0) * ${SLAB_N - 1}.0;
  float y = clamp((lh - uSlab.z) / (uSlab.w - uSlab.z), 0.0, 1.0) * ${SLAB_N - 1}.0;
  ivec2 i0 = ivec2(floor(vec2(x, y)));
  ivec2 i1 = min(i0 + 1, ivec2(${SLAB_N - 1}));
  vec2 f = vec2(x, y) - vec2(i0);
  float a = texelFetch(tSlab, ivec2(i0.x, i0.y), 0).r;
  float b = texelFetch(tSlab, ivec2(i1.x, i0.y), 0).r;
  float c = texelFetch(tSlab, ivec2(i0.x, i1.y), 0).r;
  float d = texelFetch(tSlab, ivec2(i1.x, i1.y), 0).r;
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
// Column (e/bohr²) of a carbon-shaped density from the eye onward; b and z in carbon-bohr.
float columnFromEye(float b, float z) {
  float lb = log2(max(b, 1e-4)) * 0.30103;
  float full = pow(10.0, slabAt(lb, uSlab.w));
  float part = pow(10.0, slabAt(lb, log2(max(abs(z), 1e-6)) * 0.30103));
  return 0.5 * (full + sign(z) * part);
}
void main() {
  ${FRAG_START}
  vec2 ndc = gl_FragCoord.xy / uRes * 2.0 - 1.0;
  vec3 dir = normalize(vec3(ndc.x / projectionMatrix[0][0], ndc.y / projectionMatrix[1][1], -1.0));
  float b = dot(dir, vCentre);
  // The screen-covering quad (eye inside the cloud) escapes the depth slices' clipping, and an
  // item straddling a slice boundary is listed in each slice: keep it only in the slice holding
  // the atom's centre, or it is added twice (the brightness steps at s −9.45, −10.40, −11.29 when
  // a second slice appeared or went, C1 review round 2).
  if (vFull > 0.5) {
    float sNear = projectionMatrix[3][2] / (projectionMatrix[2][2] - 1.0);
    float sFar = projectionMatrix[3][2] / (projectionMatrix[2][2] + 1.0);
    // (A centre nearer than every slice belongs to the nearest one, whose near is the floor.)
    bool nearest = sNear < 0.06;
    // Decided by the centre's own depth (one answer per atom): testing the ray's b per pixel drew a
    // straight-edged wedge where b crossed a slice boundary inside one frame (C1 review round 3).
    float bc = -vCentre.z;
    if ((bc < sNear && !nearest) || bc >= sFar) discard;
  }
  float c2 = dot(vCentre, vCentre);
  float perp = sqrt(max(c2 - b * b, 0.0));
  float pxPer = uPxPerView / max(abs(b), 1e-30);
  // Hard sphere (identical to the nucleosome impostor).
  vec4 hard = vec4(0.0);
  // Depth of the cloud's front along this ray (the same whether drawn as a quad or, with the
  // eye inside, over the whole screen), so what it covers does not change at that switch.
  float reF = mix(vRadius, vRadius * 1.6, uSoft);
  vec4 clipF = projectionMatrix * vec4(dir * max(b - reF, projectionMatrix[3][2] / (projectionMatrix[2][2] - 1.0) * 1.001), 1.0);
  float depth = clamp(0.5 * clipF.z / clipF.w + 0.5, 0.0, 1.0);
  float edge = (vRadius - perp) * pxPer;
  float tt = b - sqrt(max(vRadius * vRadius - perp * perp, 0.0));
  // tt ≤ 0: the eye is inside the hard sphere (it is fully soft by then); keep the cloud depth.
  if (edge >= -0.5 && b > 0.0 && tt > 0.0) {
    vec3 hit = dir * tt;
    vec3 n = normalize(hit - vCentre);
    float lit = 0.93 + 0.07 * max(0.0, dot(n, uSunDir));
    float a = clamp(edge + 0.5, 0.0, 1.0);
    // Antialiased edge to transparent: an atom's own rim is never outlined (outlines are only the
    // rings behind, at molecule silhouettes: Goodsell, not bubble-wrap).
    hard = vec4(vColor * lit, a);
    vec4 clip = projectionMatrix * vec4(hit, 1.0);
    depth = 0.5 * clip.z / clip.w + 0.5;
  } else if (b > 0.0) {
    float oe = (vRadius - perp) * pxPer + uOutlineView * uPxPerView;
    if (oe > -0.5) {
      hard = vec4(OUTLINE, clamp(oe + 0.5, 0.0, 1.0));
      vec4 clip = projectionMatrix * vec4(dir * (b + uOutlineDepth), 1.0);
      depth = 0.5 * clip.z / clip.w + 0.5;
    }
  }
  hard.rgb *= hard.a;
  // Physical profile: column from the eye, in units of the element-scaled carbon density.
  vec4 soft = vec4(0.0);
  if (uSoft > 0.0) {
    float scale = CARBON_VDW_BOHR / (vRadius * uBohrPerView);
    float bb = perp * uBohrPerView * scale;
    float zz = b * uBohrPerView * scale;
    float F = columnFromEye(bb, zz) / scale;
    // 1 − (1 + c·x)^−0.6 (α = ½ at the van der Waals column when κ = 1, as 1 − e^−x·ln2 was): it
    // saturates slowly, so the dense core keeps its gradient instead of a flat bright disc.
    float a = 1.0 - pow(1.0 + 3.1375 * uKappa * F / uF0, -0.6);
    // Dither (the column comes from a 64² table; 8-bit output bands without it).
    a = clamp(a + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0, 0.0, 1.0);
    // The cloud keeps a warm cast (the electron density is drawn in the world's warm light).
    vec3 cloud = mix(vColor, vec3(0.80, 0.62, 0.46), 0.5 * uSoft);
    soft = vec4(cloud * a, a);
  }
  vec4 o = mix(hard, soft, uSoft) * vFade;
  if (o.a < 0.002) discard;
  vec3 col = o.rgb / o.a;
  float fog = exp(-max(0.0, max(b, 0.0) - 1.0) / uFogLength);
  // Hard atoms take the depth cue's colour; clouds fade into the ground instead (a far cloud seen
  // through the near one must not turn into a dark speck).
  float lum0 = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(lum0), col, uSat);
  col = mix(uFogColor, col, mix(fog, 1.0, uSoft));
  // Neighbours also lose opacity with the depth cue: once the eye has all but stopped (deep in
  // the one atom) they sit at a fixed angle, and fog-coloured but opaque they stayed on screen
  // as pale shards in front of the cloud (C1 review round 2).
  o *= mix(mix(1.0, fog, uSoft), smoothstep(0.02, 0.3, fog), uNearFade);
  if (o.a < 0.002) discard;
  gl_FragDepth = depth;
  gl_FragColor = vec4(col, 1.0);
  ${FRAG_END}
  gl_FragColor = vec4(gl_FragColor.rgb * o.a, o.a);
}
`

interface LocalAtom {
  p: V3
  r: number
  c: V3
}

let localCache: LocalAtom[] | null = null
/** The HOME nucleosome's atoms within LOCAL_RADIUS_NM of HOME, in the 'atoms' node (HOME at the origin). */
function localAtoms(toUnits: number): LocalAtom[] | null {
  if (localCache) return localCache
  const s = chromatinShared()
  if (!s?.done) return null
  const t = s.tmpl
  const q: Quat = [s.field.quat[0], s.field.quat[1], s.field.quat[2], s.field.quat[3]]
  const c0: V3 = [s.field.centre[0], s.field.centre[1], s.field.centre[2]]
  const out: LocalAtom[] = []
  for (let i = 0; i < t.n.atoms; i++) {
    const o = (t.base.atoms + i) * 16
    if (t.data[o + 11] < 0.5) continue
    const p = qrot(q, [t.data[o], t.data[o + 1], t.data[o + 2]])
    // Chromatin frame (nm, HOME at the origin) → this node's units.
    out.push({ p: [(p[0] + c0[0]) * toUnits, (p[1] + c0[1]) * toUnits, (p[2] + c0[2]) * toUnits], r: t.data[o + 3] * toUnits, c: [t.data[o + 8], t.data[o + 9], t.data[o + 10]] })
  }
  return (localCache = out)
}

export const carbonVisual: VisualFactory = (draw: FrameDraw, ctx: VisualContext) => {
  startInwardPreload()
  const node = getNode(ctx.graph, draw.id)
  const toUnits = 1e-9 / node.unitM
  const quadGeom = () => {
    const g = new InstancedBufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    return g
  }
  const geom = quadGeom()
  const hardGeom = quadGeom()
  const u = {
    uRes: { value: new Vector2(1, 1) },
    uOutlineView: { value: 0 },
    uOutlineDepth: { value: 0 },
    uPxPerView: { value: 1 },
    uFogColor: { value: new Vector3() },
    uFogLength: { value: 6 },
    uSat: { value: 1 },
    uSoft: { value: 0 },
    uNearFade: { value: 0 },
    uKappa: { value: 1 },
    uF0: { value: F0 },
    uBohrPerView: { value: 1 },
    tSlab: { value: slabTexture() },
    uSlab: { value: [SLAB_TABLE.bMin, SLAB_TABLE.bMax, SLAB_TABLE.hMin, SLAB_TABLE.hMax] },
  }
  const mat: ShaderMaterial = worldMaterial({ vertexShader: CLOUD_VERT, fragmentShader: CLOUD_FRAG, uniforms: u, transparent: true })
  mat.blending = CustomBlending
  mat.blendSrc = OneFactor
  mat.blendDst = OneMinusSrcAlphaFactor
  mat.blendSrcAlpha = OneFactor
  mat.blendDstAlpha = OneMinusSrcAlphaFactor
  const mesh = new Mesh(geom, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  // The neighbours: the same shader with uSoft = 0 always (hard spheres, depth-tested).
  const hu = { ...u, uSoft: { value: 0 }, uNearFade: { value: 1 }, uKappa: { value: 1 }, uOutlineView: { value: 0 } }
  const hardMat: ShaderMaterial = worldMaterial({ vertexShader: CLOUD_VERT, fragmentShader: CLOUD_FRAG, uniforms: hu, transparent: true })
  hardMat.blending = CustomBlending
  hardMat.blendSrc = OneFactor
  hardMat.blendDst = OneMinusSrcAlphaFactor
  hardMat.blendSrcAlpha = OneFactor
  hardMat.blendDstAlpha = OneMinusSrcAlphaFactor
  // Depth-written only while opaque; a neighbour dissolving near the eye must not hide the cloud.
  hardMat.depthWrite = true
  const hardMesh = new Mesh(hardGeom, hardMat)
  hardMesh.frustumCulled = false
  hardMesh.renderOrder = 1
  const group = new Group()
  group.add(hardMesh, mesh)
  let atoms: LocalAtom[] | null = null
  let soft: LocalAtom[] = []
  let hard: LocalAtom[] = []
  let centre: Float32Array | null = null
  let radius: Float32Array | null = null
  let color: Float32Array | null = null
  let hCentre: Float32Array | null = null
  let hRadius: Float32Array | null = null
  let hColor: Float32Array | null = null

  const cell = draw.chunk ?? { centre: [0, 0, 0] as V3, half: [22, 22, 22] as V3 }
  const setup = () => {
    const all = localAtoms(toUnits)
    if (!all) return false
    // This chunk's atoms (centre inside its cell), relative to the chunk centre.
    const c = cell.centre
    // The followed carbon: the local atom nearest HOME (the origin of this frame).
    let best = 0
    let bestD = Infinity
    all.forEach((a, i) => {
      const d = Math.hypot(a.p[0], a.p[1], a.p[2])
      if (d < bestD) (bestD = d), (best = i)
    })
    const inCell = (a: LocalAtom) => [0, 1, 2].every((k) => a.p[k] >= c[k] - cell.half[k] && a.p[k] < c[k] + cell.half[k])
    const rel = (a: LocalAtom): LocalAtom => ({ ...a, p: [a.p[0] - c[0], a.p[1] - c[1], a.p[2] - c[2]] as V3 })
    soft = all.filter((a, i) => i === best && inCell(a)).map(rel)
    hard = all.filter((a, i) => i !== best && inCell(a)).map(rel)
    atoms = soft
    centre = new Float32Array(Math.max(1, soft.length) * 3)
    radius = new Float32Array(Math.max(1, soft.length))
    color = new Float32Array(Math.max(1, soft.length) * 3)
    geom.setAttribute('iCentre', new InstancedBufferAttribute(centre, 3))
    geom.setAttribute('iRadius', new InstancedBufferAttribute(radius, 1))
    geom.setAttribute('iColor', new InstancedBufferAttribute(color, 3))
    const nh = Math.max(1, hard.length)
    hCentre = new Float32Array(nh * 3)
    hRadius = new Float32Array(nh)
    hColor = new Float32Array(nh * 3)
    hard.forEach((a, j) => {
      hCentre!.set(a.p, j * 3)
      hRadius![j] = a.r
      hColor!.set(a.c, j * 3)
    })
    hardGeom.setAttribute('iCentre', new InstancedBufferAttribute(hCentre, 3))
    hardGeom.setAttribute('iRadius', new InstancedBufferAttribute(hRadius, 1))
    hardGeom.setAttribute('iColor', new InstancedBufferAttribute(hColor, 3))
    hardGeom.instanceCount = hard.length
    return true
  }

  const update = (d: FrameDraw, fc: FrameContext) => {
    const s = fc.view.s
    if (s > LOCAL_HANDOVER_S || (!atoms && !setup())) {
      geom.instanceCount = 0
      hardGeom.instanceCount = 0
      return
    }
    hardGeom.instanceCount = hard.length
    const look = inwardLook(s)
    const dpr = ctx.pxScale.value
    const focal = fc.vp.height / (2 * Math.tan(fc.vp.fovY / 2))
    const g = edgeMorph(s)
    u.uRes.value.set(fc.vp.width, fc.vp.height)
    u.uPxPerView.value = focal
    u.uOutlineView.value = ((1.6 * dpr) / focal) * (1 - g)
    hu.uOutlineView.value = (1.6 * dpr) / focal
    u.uOutlineDepth.value = 0.6e-9 / fc.view.U
    u.uFogColor.value.copy(look.fogColor)
    u.uFogLength.value = look.fogLength
    u.uSat.value = look.sat
    u.uSoft.value = g
    u.uKappa.value = kappa(s, Math.tan(fc.vp.fovY / 2) * fc.view.U)
    const M = d.matrix
    const k = Math.hypot(M[0], M[1], M[2])
    // bohr per view unit: view units are U metres.
    u.uBohrPerView.value = fc.view.U / BOHR_M
    void k
    mat.depthWrite = g < 0.01
    // The followed atom's cloud is drawn over its neighbours once soft: the camera comes down on
    // its exposed side, so nothing stands in front of it, and the neighbours fading out near the
    // eye still write depth (they hid the cloud, C1 review round 2).
    mat.depthTest = g < 0.01
    // Back to front.
    const order = atoms!
      .map((a, i) => {
        const vz = M[2] * a.p[0] + M[6] * a.p[1] + M[10] * a.p[2] + M[14]
        return { i, vz }
      })
      .sort((x, y) => x.vz - y.vz)
    order.forEach(({ i }, j) => {
      const a = atoms![i]
      centre!.set(a.p, j * 3)
      radius![j] = a.r
      color!.set(a.c, j * 3)
    })
    for (const n of ['iCentre', 'iRadius', 'iColor']) (geom.getAttribute(n) as InstancedBufferAttribute).needsUpdate = true
    geom.instanceCount = atoms!.length
  }

  return { object: group, update, dispose: () => (geom.dispose(), mat.dispose(), hardGeom.dispose(), hardMat.dispose()) }
}

/**
 * The exposure actually used: the curve above, but never so low that the frame's edge (0.6 of the
 * half-height from HOME) shows less than α ≈ 0.35 while the eye closes on the atom: what fills the
 * frame is the density's own fall-off, brightest where it is highest (C1 review: the interior was
 * black). Deeper than the 1s shell (s < −10.6 → −11.8) the floor eases off, and the atom reads as
 * what it mostly is at that magnification: a faint, nearly even cloud around one bright point.
 */
export function kappa(s: number, halfHeightM = 0.364 * 10 ** s): number {
  const bEdge = (0.6 * halfHeightM) / BOHR_M
  const F = slabColumn(Math.max(bEdge, 1e-4), 30, 120)
  const auto = F > 0 ? (0.43 * F0) / F : 1
  const floor = Math.min(1, auto) * (1 - 0.8 * smooth(-10.6, -11.8, s))
  return Math.max(kappaCurve(s), floor)
}
