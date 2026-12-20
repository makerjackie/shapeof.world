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
  // The quad holds the density out to where its column is negligible (~2.4 van der Waals radii;
  // at 1.6 a faint disc edge showed, C1 review round 3).
  float re = mix(rv, rv * 2.4, step(0.0001, uSoft));
  float d = length(cv.xyz);
  vCentre = cv.xyz;
  vRadius = rv;
  vColor = iColor;
  vFade = 1.0;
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
    // One chunk draws every local atom (one order), inside its own depth slice: keep each quad
    // between that slice's planes (gl_FragDepth carries the true depth), or atoms beyond the slice
    // were cut out as hard discs (C1 review round 3).
    float w = max(gl_Position.w, 1e-30);
    gl_Position.z = clamp(gl_Position.z, -w * 0.99999, w * 0.99999);
    // An atom behind the eye whose cloud does not hold the eye cannot reach the view: drop it (its
    // quad's corners behind the eye projected as dark specks, C1 review round 3).
    if (cv.z > -re) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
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
uniform float uP;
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
  float zNear = projectionMatrix[3][2] / (projectionMatrix[2][2] - 1.0) * 1.001;
  vec4 o = vec4(0.0);
  float depth = 1.0;
  if (uSoft <= 0.0) {
    // Hard sphere (identical to the nucleosome impostor: the handover at s = -8 is pixel-identical).
    float edge = (vRadius - perp) * pxPer;
    float tt = b - sqrt(max(vRadius * vRadius - perp * perp, 0.0));
    if (edge >= -0.5 && b > 0.0 && tt > 0.0) {
      vec3 hit = dir * tt;
      vec3 n = normalize(hit - vCentre);
      float lit = 0.93 + 0.07 * max(0.0, dot(n, uSunDir));
      // Antialiased edge to transparent: an atom's own rim is never outlined (outlines are only the
      // rings behind, at molecule silhouettes: Goodsell, not bubble-wrap).
      o = vec4(vColor * lit, clamp(edge + 0.5, 0.0, 1.0));
      vec4 clip = projectionMatrix * vec4(hit, 1.0);
      depth = 0.5 * clip.z / clip.w + 0.5;
    } else if (b > 0.0) {
      float oe = (vRadius - perp) * pxPer + uOutlineView * uPxPerView;
      if (oe > -0.5) {
        o = vec4(OUTLINE, clamp(oe + 0.5, 0.0, 1.0));
        vec4 clip = projectionMatrix * vec4(dir * (b + uOutlineDepth), 1.0);
        depth = 0.5 * clip.z / clip.w + 0.5;
      }
    }
  } else {
    // Every atom is its electron density: the column along the view ray from the eye onward (the
    // Hartree-Fock density of carbon, scaled to each element's van der Waals radius), shown as
    //   alpha = 1 - exp(-ln2 (kappa F / F0)^p),
    // alpha = 1/2 at the van der Waals column when kappa = 1 (at p = 1 overlapping atoms add up as
    // their summed density, over-compositing being exact for an exponential). The steepness p is the only
    // thing that morphs: from p = 8 (an edge under a pixel, as the hard sphere) to p = 1 (the
    // density's own fall-off), so a hard-looking ball turns soft in place: no second picture is
    // faded in and no atom loses opacity on its own (C1 review round 3).
    float scale = CARBON_VDW_BOHR / (vRadius * uBohrPerView);
    float bb = perp * uBohrPerView * scale;
    float zz = b * uBohrPerView * scale;
    float F = max(columnFromEye(bb, zz) / scale, 1e-30);
    float x = uKappa * F / uF0;
    float a = 1.0 - exp(-0.6931472 * pow(x, uP));
    // Dither (the column comes from a 64^2 table; 8-bit output bands without it).
    a = clamp(a + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0, 0.0, 1.0);
    // The cloud takes the world's one warm tone as it softens (the element colours are a
    // convention that means nothing inside one atom).
    vec3 cloud = mix(vColor, vec3(0.80, 0.62, 0.46), uSoft);
    o = vec4(cloud, a);
    // Depth: the sphere's hit point while still nearly hard (true intersections), easing to the
    // centre's depth (atoms are drawn back to front by centre, so nearer ones always pass).
    float tt = b - sqrt(max(vRadius * vRadius - perp * perp, 0.0));
    float dHit = (perp < vRadius && tt > zNear) ? tt : max(b, zNear);
    float dC = max(-vCentre.z, zNear);
    vec4 clip = projectionMatrix * vec4(0.0, 0.0, -mix(dHit * dir.z * -1.0, dC, smoothstep(0.0, 0.6, uSoft)), 1.0);
    depth = clamp(0.5 * clip.z / clip.w + 0.5, 0.0, 1.0);
    // Goodsell outlines (rings behind, hidden by the same molecule) fade out as the edge softens.
    float ow = (1.0 - smoothstep(0.0, 0.35, uSoft));
    if (ow > 0.0 && b > 0.0 && perp > vRadius) {
      float oe = (vRadius - perp) * pxPer + uOutlineView * uPxPerView;
      float oa = clamp(oe + 0.5, 0.0, 1.0) * ow * (1.0 - a);
      if (oa > 0.002) {
        o = vec4(mix(o.rgb, OUTLINE, oa / max(oa + a, 1e-6)), max(a, oa));
        vec4 oc = projectionMatrix * vec4(0.0, 0.0, -(dC + uOutlineDepth), 1.0);
        depth = clamp(0.5 * oc.z / oc.w + 0.5, 0.0, 1.0);
      }
    }
  }
  if (o.a < 0.002) discard;
  vec3 col = o.rgb;
  // Depth cue on colour only (value; aerial perspective by the centre's distance): never opacity.
  float fog = exp(-max(0.0, length(vCentre) - 1.0) / uFogLength);
  float lum0 = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(lum0), col, uSat);
  col = mix(uFogColor, col, fog);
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
    uP: { value: 8 },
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
  // Depth-tested and written: atoms are drawn back to front by centre, each writing a depth that
  // eases from its sphere (true intersections while hard) to its centre (soft clouds).
  mat.depthTest = true
  mat.depthWrite = true
  const mesh = new Mesh(geom, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  const group = new Group()
  group.add(mesh)
  let atoms: LocalAtom[] | null = null
  let centre: Float32Array | null = null
  let radius: Float32Array | null = null
  let color: Float32Array | null = null

  const cell = draw.chunk ?? { centre: [0, 0, 0] as V3, half: [22, 22, 22] as V3 }
  const setup = () => {
    const all = localAtoms(toUnits)
    if (!all) return false
    const c = cell.centre
    // The followed carbon: the local atom nearest HOME (the origin of this frame).
    let best = 0
    let bestD = Infinity
    all.forEach((a, i) => {
      const d = Math.hypot(a.p[0], a.p[1], a.p[2])
      if (d < bestD) (bestD = d), (best = i)
    })
    const inCell = (a: LocalAtom) => [0, 1, 2].every((k) => a.p[k] >= c[k] - cell.half[k] && a.p[k] < c[k] + cell.half[k])
    // One chunk (the leaf holding the followed carbon) draws every local atom, relative to its own
    // centre: one back-to-front order for all of them (per-chunk orders crossed, C1 review round 3).
    const owner = inCell(all[best])
    atoms = owner ? all.map((a) => ({ ...a, p: [a.p[0] - c[0], a.p[1] - c[1], a.p[2] - c[2]] as V3 })) : []
    const n = Math.max(1, atoms.length)
    centre = new Float32Array(n * 3)
    radius = new Float32Array(n)
    color = new Float32Array(n * 3)
    geom.setAttribute('iCentre', new InstancedBufferAttribute(centre, 3))
    geom.setAttribute('iRadius', new InstancedBufferAttribute(radius, 1))
    geom.setAttribute('iColor', new InstancedBufferAttribute(color, 3))
    return true
  }

  const update = (d: FrameDraw, fc: FrameContext) => {
    const s = fc.view.s
    if (s > LOCAL_HANDOVER_S || (!atoms && !setup()) || !atoms!.length) {
      geom.instanceCount = 0
      return
    }
    const look = inwardLook(s)
    const dpr = ctx.pxScale.value
    const focal = fc.vp.height / (2 * Math.tan(fc.vp.fovY / 2))
    const g = edgeMorph(s)
    u.uRes.value.set(fc.vp.width, fc.vp.height)
    u.uPxPerView.value = focal
    u.uOutlineView.value = (1.6 * dpr) / focal
    u.uOutlineDepth.value = 0.6e-9 / fc.view.U
    u.uFogColor.value.copy(look.fogColor)
    u.uFogLength.value = look.fogLength
    u.uSat.value = look.sat
    u.uSoft.value = g
    u.uP.value = profileSteepness(s)
    u.uKappa.value = kappa(s, Math.tan(fc.vp.fovY / 2) * fc.view.U)
    const M = d.matrix
    // bohr per view unit: view units are U metres.
    u.uBohrPerView.value = fc.view.U / BOHR_M
    // Back to front by centre.
    const list = atoms!
    const order = list.map((a, i) => ({ i, vz: M[2] * a.p[0] + M[6] * a.p[1] + M[10] * a.p[2] + M[14] })).sort((x, y) => x.vz - y.vz)
    order.forEach(({ i }, j) => {
      const a = list[i]
      centre!.set(a.p, j * 3)
      radius![j] = a.r
      color!.set(a.c, j * 3)
    })
    for (const n of ['iCentre', 'iRadius', 'iColor']) (geom.getAttribute(n) as InstancedBufferAttribute).needsUpdate = true
    geom.instanceCount = list.length
  }

  return { object: group, update, dispose: () => (geom.dispose(), mat.dispose()) }
}

/** Steepness p of the atoms' edge profile: 8 (an edge under a pixel) → 1 (the density itself, summed). */
export function profileSteepness(s: number): number {
  return 8 ** (1 - edgeMorph(s))
}

/**
 * The exposure κ, set by where the cloud's half-opacity contour sits: at the van der Waals radius
 * (3.2 bohr) at s = −8.4, shrinking smoothly (log-linear) to 0.25 bohr at s = −10.5. As the
 * molecule grows on screen its atoms separate into their own density peaks, the followed carbon
 * fills the frame with its radial fall-off (dense core, faint shell), and the bonded neighbours
 * leave the frame by geometry. Below s = −10.5 the exposure keeps falling (~1.6 decades per
 * decade), so the inside of the atom reads as what it mostly is: nearly empty around one bright
 * point (C1 review round 3: an exposure floor kept three decades of murky haze).
 */
export function kappa(s: number, _halfHeightM?: number): number {
  void _halfHeightM
  const lr = Math.log10(3.2) + (Math.log10(0.25) - Math.log10(3.2)) * smooth(-8.4, -10.5, s)
  const F = slabColumn(10 ** lr, 30, 120)
  const base = F > 0 ? Math.min(1, F0 / F) : 1
  const x = Math.max(0, -10.5 - s)
  return base * 10 ** (-1.6 * ((x * x) / (x + 0.3)))
}
