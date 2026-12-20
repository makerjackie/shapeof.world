/**
 * Chromatin: the nucleosome field under HOME, drawn per octree chunk of the 'chromatin' node.
 *
 * Every nucleosome picks its level of detail from its own projected size each frame
 * (nucleosome.ts: sprite → parts → residues → atoms, each growing out of the one before), and
 * only the few near the eye carry atoms. Below ~1.5 px the nucleosomes merge into the floor
 * under the field, which then carries their average colour (detail merges into the parent's
 * average look instead of shimmering). Linker DNA is drawn as one sphere per base pair along a
 * Bezier between the two particles (evaluated on the GPU), and near the eye as real base pairs
 * (1BNA templates, twisted 36° per bp).
 *
 * Colours are the Goodsell convention (flat and warm); they fade toward plainer below ~0.2 µm,
 * and a depth cue mixes far things toward the nucleoplasm (aerial perspective in U units).
 */
import { BufferAttribute, DataTexture, Group, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, Mesh, PlaneGeometry, RedFormat, UnsignedByteType, Vector3, type ShaderMaterial } from 'three'
import type { FrameDraw } from '../../engine/frame'
import { getNode } from '../../engine/scale-graph'
import { FRAG_END, FRAG_HEAD, FRAG_START, LIT_VERT, VERT_HEAD, VERT_TAIL, worldMaterial } from '../shaders'
import type { FrameContext, VisualContext, VisualFactory } from '../visual-types'
import { loadNucleosome, nucleosomeNow, type NucleosomeAsset } from './assets'
import { fieldBuilder, linkerControls, linkerFrames, topAt, FIELD, type Field } from './field'
import { IMPOSTOR_FRAG, impostorMaterial, InstanceStream, sharedImpostorUniforms, templateTexture, type ImpostorUniforms } from './impostor'
import { buildTemplates, lodFor, LOD, LOD_SPRITE_PX, NUCLEOPLASM, type Templates } from './nucleosome'

/** Radius used for a nucleosome's projected size (nm). */
const NUC_RADIUS_NM = 5.5
/** Floor under the field (nm, chromatin frame). */
const FLOOR_Z_NM = -118
const MAX_LINKER_BP = 64

interface Shared {
  asset: NucleosomeAsset
  tmpl: Templates
  tex: DataTexture
  field: Field
  done: boolean
  /** Nucleosome indices bucketed by 200 nm xy cells. */
  buckets: Map<number, number[]> | null
  /** Projected coverage of the nucleosomes (0…1) over the field, COVER_N² texels (the merged look). */
  cover: DataTexture | null
  linkerCache: Map<number, { pos: Float32Array; quat: Float32Array }>
}

let shared: Shared | null = null
let starting = false

const BUCKET_NM = 200
const bucketKey = (bx: number, by: number) => (bx + 64) * 256 + (by + 64)

/** Start fetching the molecular assets and growing the field in the background (idempotent). */
export function startInwardPreload(): void {
  if (starting) return
  starting = true
  void loadNucleosome().then((asset) => {
    const tmpl = buildTemplates(asset)
    const b = fieldBuilder(asset.meta)
    shared = { asset, tmpl, tex: templateTexture(tmpl.data, tmpl.count), field: b.field, done: false, buckets: null, cover: null, linkerCache: new Map() }
    const s = shared
    const tick = () => {
      if (!b.step(10)) {
        setTimeout(tick, 0)
        return
      }
      const buckets = new Map<number, number[]>()
      for (let i = 0; i < s.field.count; i++) {
        const k = bucketKey(Math.floor(s.field.centre[i * 3] / BUCKET_NM), Math.floor(s.field.centre[i * 3 + 1] / BUCKET_NM))
        if (!buckets.has(k)) buckets.set(k, [])
        buckets.get(k)!.push(i)
      }
      s.buckets = buckets
      s.cover = coverTexture(s.field)
      s.done = true
      // For measurement scripts (tools/spike-measure.mjs waits on it before deep screenshots).
      ;(globalThis as { __soeInwardReady?: boolean }).__soeInwardReady = true
    }
    tick()
  })
}

/** Coverage map: texels over ±COVER_HALF_NM. */
const COVER_N = 768
const COVER_HALF_NM = FIELD.radiusNm + 150
/**
 * How much of each texel the nucleosomes cover seen from above (their discs, radius 5.5 nm,
 * splatted with a Gaussian of their own size), so the floor that stands in for sub-pixel
 * nucleosomes carries the field's real structure (clutches and the space between them) rather
 * than a uniform grain: detail below ~1.5 px merges into the parent's average look.
 */
function coverTexture(f: Field): DataTexture {
  const N = COVER_N
  const texel = (2 * COVER_HALF_NM) / N
  const acc = new Float32Array(N * N)
  for (let i = 0; i < f.count; i++) {
    const x = (f.centre[i * 3] + COVER_HALF_NM) / texel
    const y = (f.centre[i * 3 + 1] + COVER_HALF_NM) / texel
    const ix = Math.floor(x)
    const iy = Math.floor(y)
    if (ix < 1 || iy < 1 || ix >= N - 1 || iy >= N - 1) continue
    acc[iy * N + ix] += 1
  }
  // Separable Gaussian blur, sigma = one nucleosome radius.
  const sig = NUC_RADIUS_NM / texel
  const R = Math.ceil(sig * 3)
  const w: number[] = []
  let ws = 0
  for (let k = -R; k <= R; k++) ws += w[k + R] = Math.exp((-0.5 * k * k) / (sig * sig))
  const tmp = new Float32Array(N * N)
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      let v = 0
      for (let k = -R; k <= R; k++) v += acc[y * N + Math.min(N - 1, Math.max(0, x + k))] * w[k + R]
      tmp[y * N + x] = v / ws
    }
  const out = new Uint8Array(N * N)
  const disc = Math.PI * NUC_RADIUS_NM * NUC_RADIUS_NM
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      let v = 0
      for (let k = -R; k <= R; k++) v += tmp[Math.min(N - 1, Math.max(0, y + k)) * N + x] * w[k + R]
      // Count per texel → covered fraction (1 − e^(−n·disc/area): overlapping discs saturate).
      out[y * N + x] = Math.round(255 * (1 - Math.exp((-(v / ws) * disc) / (texel * texel))))
    }
  const t = new DataTexture(out, N, N, RedFormat, UnsignedByteType)
  t.minFilter = LinearFilter
  t.magFilter = LinearFilter
  t.needsUpdate = true
  return t
}

export function inwardReady(): boolean {
  return !!shared?.done && !!nucleosomeNow()
}

export function chromatinShared(): Shared | null {
  return shared
}

const LINKER_VERT = /* glsl */ `
${VERT_HEAD}
uniform sampler2D tTemplates;
uniform int uBase;
attribute vec3 iP0;
attribute vec3 iP1;
attribute vec3 iP2;
attribute vec3 iP3;
attribute vec4 iInfo; // bp count, radius gain, template, 0
uniform float uUnitPerNm;
uniform float uOutlineView;
varying vec3 vQuad;
varying vec3 vCentre;
varying float vRadius;
varying vec3 vColor;
vec4 tfetch(int e, int k) {
  int i = e * 4 + k;
  return texelFetch(tTemplates, ivec2(i % 2048, i / 2048), 0);
}
void main() {
  int e = gl_InstanceID % ${MAX_LINKER_BP};
  float n = iInfo.x;
  if (float(e) >= n || iInfo.y <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float t = (float(e) + 1.0) / (n + 1.0);
  float u = 1.0 - t;
  vec3 pos = u * u * u * iP0 + 3.0 * u * u * t * iP1 + 3.0 * u * t * t * iP2 + t * t * t * iP3;
  int el = uBase + int(mod(iInfo.z + float(e), 2.0));
  vec4 a = tfetch(el, 0);
  vColor = tfetch(el, 2).rgb;
  float k = length(modelViewMatrix[0].xyz);
  vec4 cv = modelViewMatrix * vec4(pos, 1.0);
  float rv = a.w * iInfo.y * uUnitPerNm * k;
  float d = length(cv.xyz);
  vec3 dir = cv.xyz / d;
  // (ux, uy) counter-clockwise as seen from the eye, so the quad is front-facing.
  vec3 ux = normalize(cross(dir, abs(dir.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 uy = cross(ux, dir);
  float h = rv * d / sqrt(max(d * d - rv * rv, 1e-12 * d * d)) + uOutlineView * d;
  float front = min(rv, d * 0.5);
  vec3 q = cv.xyz - dir * front;
  float sc = (d - front) / d;
  vec4 mvPosition = vec4(q + (ux * position.x + uy * position.y) * h * sc, 1.0);
  vQuad = mvPosition.xyz;
  vCentre = cv.xyz;
  vRadius = rv;
  gl_Position = projectionMatrix * mvPosition;
  ${VERT_TAIL}
}
`

const FLOOR_FRAG = /* glsl */ `
${FRAG_HEAD}
varying vec3 vViewPos;
varying vec3 vViewNormal;
varying vec3 vObjPos;
uniform vec3 uMerged;
uniform vec3 uPlasm;
uniform float uRpx; // nucleosome radius in px at unit view distance
uniform vec3 uFogColor;
uniform float uFogLength;
uniform float uSat;
uniform vec2 uChunkXY; // chunk centre (node units)
uniform float uDiscR;
uniform sampler2D tCover;
uniform float uCoverScale; // node units → cover uv
uniform float uCoverOn;
void main() {
  ${FRAG_START}
  vec2 xy = vObjPos.xy + uChunkXY;
  if (length(xy) > uDiscR) discard;
  float d = length(vViewPos);
  float px = uRpx / d;
  // Sub-pixel nucleosomes: the floor carries their average look, with the field's own coverage
  // (clutches and the channels between them); resolved (radius ≥ ~3 px): the nucleoplasm between them.
  float w = smoothstep(${LOD_SPRITE_PX[0].toFixed(2)}, ${LOD_SPRITE_PX[1].toFixed(2)}, px);
  float cover = uCoverOn > 0.5 ? texture2D(tCover, xy * uCoverScale + 0.5).r : 0.62;
  vec3 merged = mix(uPlasm, uMerged, cover);
  vec3 col = mix(merged, uPlasm, w);
  float fog = exp(-max(0.0, d - 1.0) / uFogLength);
  // Plainer colour first, then the depth cue: in full fog the floor is exactly the background, so
  // nothing changes when the chromatin leaves at s = −10.4 (desaturating the fog colour too made
  // a grey screen that turned brown there: a pop, C1 review round 2).
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(lum), col, uSat);
  gl_FragColor = vec4(mix(uFogColor, col, fog), 1.0);
  ${FRAG_END}
}
`

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** renderer.ts's clear colour 0x07090b in linear RGB. */
// The warm ground below the chromatin (renderer.ts bgAt, BG_WARM), linear.
const BG_LINEAR = [0x2e, 0x21, 0x1b].map((c) => ((c / 255 + 0.055) / 1.055) ** 2.4)

/** Look parameters shared by every molecular visual (functions of s). */
export function inwardLook(s: number) {
  // Below ~0.2 µm there is no real colour: the warmth fades slowly toward plainer colour from
  // s −6.7 down (never to grey, never a switch), keeping the world's warm cast.
  const sat = 1 - 0.6 * smooth(-6.7, -10.5, s)
  // The depth cue's colour goes from the nucleoplasm to the empty background (renderer.ts BG,
  // linear), so when the chromatin leaves (s = −10.4) nothing is left that differs from it.
  const t = smooth(-8.5, -10.2, s)
  return {
    sat,
    fogColor: new Vector3(...NUCLEOPLASM.map((c, i) => c + (BG_LINEAR[i] - c) * t)),
    /**
     * Depth cue length in U (eye-to-HOME distances). It shortens while the camera closes on
     * one atom, so the atom at the centre stays the subject and the molecule behind it recedes.
     */
    fogLength: 6 - 4.8 * smooth(-8.6, -9.6, s),
  }
}

interface LevelDraw {
  stream: InstanceStream
  mesh: Mesh
  mat: ShaderMaterial
  uOutlineDepth: { value: number }
}

class LinkerStream {
  readonly geometry = new InstancedBufferGeometry()
  private cap = 0
  n = 0
  data = new Float32Array(0)
  constructor() {
    this.geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
    this.geometry.setIndex([0, 1, 2, 0, 2, 3])
    this.grow(256)
  }
  private grow(cap: number) {
    const d = new Float32Array(cap * 16)
    d.set(this.data.subarray(0, this.n * 16))
    this.data = d
    this.cap = cap
    const g = this.geometry
    g.dispose()
    const names = ['iP0', 'iP1', 'iP2', 'iP3']
    names.forEach((nm, i) => {
      const a = new InstancedBufferAttribute(new Float32Array(cap * 3), 3, false, MAX_LINKER_BP)
      g.setAttribute(nm, a)
      void i
    })
    g.setAttribute('iInfo', new InstancedBufferAttribute(new Float32Array(cap * 4), 4, false, MAX_LINKER_BP))
  }
  reset() {
    this.n = 0
  }
  push(P: number[][], bp: number, gain: number, tmpl: number) {
    if (this.n >= this.cap) {
      // Keep what was pushed: copy attribute arrays across.
      const old = ['iP0', 'iP1', 'iP2', 'iP3', 'iInfo'].map((k) => (this.geometry.getAttribute(k) as InstancedBufferAttribute).array.slice())
      this.grow(this.cap * 2)
      ;['iP0', 'iP1', 'iP2', 'iP3', 'iInfo'].forEach((k, i) => (this.geometry.getAttribute(k) as InstancedBufferAttribute).array.set(old[i] as Float32Array))
    }
    const i = this.n++
    const g = this.geometry
    for (let k = 0; k < 4; k++) (g.getAttribute(`iP${k}`) as InstancedBufferAttribute).array.set(P[k], i * 3)
    ;(g.getAttribute('iInfo') as InstancedBufferAttribute).array.set([bp, gain, tmpl, 0], i * 4)
  }
  commit() {
    const g = this.geometry
    for (const k of ['iP0', 'iP1', 'iP2', 'iP3', 'iInfo']) {
      const a = g.getAttribute(k) as InstancedBufferAttribute
      a.needsUpdate = true
      a.clearUpdateRanges()
      a.addUpdateRange(0, this.n * a.itemSize)
    }
    g.instanceCount = this.n * MAX_LINKER_BP
  }
}

export const chromatinVisual: VisualFactory = (draw: FrameDraw, ctx: VisualContext) => {
  startInwardPreload()
  const node = getNode(ctx.graph, draw.id)
  const unitPerNm = 1e-9 / node.unitM
  const chunk = draw.chunk ?? { centre: [0, 0, 0] as [number, number, number], half: [24, 24, 2] as [number, number, number], level: 0, ix: 0, iy: 0, iz: 0 }
  const cc = chunk.centre
  const group = new Group()
  const uniforms: ImpostorUniforms = sharedImpostorUniforms()

  // Floor: the chunk's xy cell at FLOOR_Z.
  const fg = new PlaneGeometry(chunk.half[0] * 2, chunk.half[1] * 2)
  fg.translate(0, 0, FLOOR_Z_NM * unitPerNm - cc[2])
  const floorU = {
    uMerged: { value: new Vector3() },
    uPlasm: { value: new Vector3(...NUCLEOPLASM) },
    uRpx: { value: 1 },
    uFogColor: uniforms.uFogColor,
    uFogLength: uniforms.uFogLength,
    uSat: uniforms.uSat,
    uChunkXY: { value: [cc[0], cc[1]] },
    uDiscR: { value: (FIELD.radiusNm + 150) * unitPerNm },
    tCover: { value: null as DataTexture | null },
    uCoverScale: { value: 1 / (2 * COVER_HALF_NM * unitPerNm) },
    uCoverOn: { value: 0 },
  }
  const fm = worldMaterial({ vertexShader: LIT_VERT, fragmentShader: FLOOR_FRAG, uniforms: floorU })
  const floor = new Mesh(fg, fm)
  group.add(floor)

  let levels: LevelDraw[] | null = null
  let linkSpheres: { stream: LinkerStream; mesh: Mesh; mat: ShaderMaterial } | null = null
  let members: Int32Array | null = null
  let local: Float32Array | null = null
  let lastKey = ''

  const setup = (s: Shared) => {
    const t = s.tmpl
    const mk = (base: number, count: number, stride = 0): LevelDraw => {
      const stream = new InstanceStream(count, 64)
      const uOutlineDepth = { value: 0 }
      const mat = impostorMaterial(s.tex, base, count, unitPerNm, { ...uniforms, uOutlineDepth } as ImpostorUniforms, stride)
      const mesh = new Mesh(stream.geometry, mat)
      mesh.frustumCulled = false
      group.add(mesh)
      return { stream, mesh, mat, uOutlineDepth }
    }
    levels = [mk(t.base.sprite, 1), mk(t.base.parts, t.n.parts), mk(t.base.residues, t.n.residues), mk(t.base.atoms, t.n.atoms), mk(t.base.linkAtoms, t.n.linkAtoms, t.n.linkAtoms)]
    const ls = new LinkerStream()
    const lmat = worldMaterial({
      vertexShader: LINKER_VERT,
      fragmentShader: IMPOSTOR_FRAG,
      uniforms: { tTemplates: { value: s.tex }, uBase: { value: t.base.linkSphere }, uUnitPerNm: { value: unitPerNm }, ...uniforms, uOutlineDepth: { value: 0 } },
    })
    lmat.alphaToCoverage = true
    const lmesh = new Mesh(ls.geometry, lmat)
    lmesh.frustumCulled = false
    group.add(lmesh)
    linkSpheres = { stream: ls, mesh: lmesh, mat: lmat }
    // Members: nucleosomes whose centre lies in this chunk's cell.
    const lo = [0, 1, 2].map((k) => (cc[k] - chunk.half[k]) / unitPerNm)
    const hi = [0, 1, 2].map((k) => (cc[k] + chunk.half[k]) / unitPerNm)
    const list: number[] = []
    for (let bx = Math.floor(lo[0] / BUCKET_NM); bx <= Math.floor(hi[0] / BUCKET_NM); bx++)
      for (let by = Math.floor(lo[1] / BUCKET_NM); by <= Math.floor(hi[1] / BUCKET_NM); by++)
        for (const i of s.buckets!.get(bucketKey(bx, by)) ?? []) {
          const x = s.field.centre[i * 3]
          const y = s.field.centre[i * 3 + 1]
          const z = s.field.centre[i * 3 + 2]
          if (x >= lo[0] && x < hi[0] && y >= lo[1] && y < hi[1] && z >= lo[2] && z < hi[2]) list.push(i)
        }
    members = Int32Array.from(list)
    local = new Float32Array(list.length * 3)
    list.forEach((i, j) => {
      for (let k = 0; k < 3; k++) local![j * 3 + k] = s.field.centre[i * 3 + k] * unitPerNm - cc[k]
    })
    // Floor's merged colour where the particles cover it completely (their average colour); the
    // coverage map mixes it with the nucleoplasm.
    floorU.uMerged.value.set(...([0, 1, 2].map((k) => t.average[k] * 0.9) as [number, number, number]))
    floorU.tCover.value = s.cover
    floorU.uCoverOn.value = s.cover ? 1 : 0
  }

  const update = (d: FrameDraw, fc: FrameContext) => {
    const s = shared
    const U = fc.view.U
    const look = inwardLook(fc.view.s)
    uniforms.uSat.value = look.sat
    uniforms.uFogColor.value.copy(look.fogColor)
    uniforms.uFogLength.value = look.fogLength
    const dpr = ctx.pxScale.value
    const tanY = Math.tan(fc.vp.fovY / 2)
    const focal = fc.vp.height / (2 * tanY)
    uniforms.uPxPerView.value = focal
    uniforms.uOutlineView.value = (1.6 * dpr) / focal
    const M = d.matrix
    const k = Math.hypot(M[0], M[1], M[2])
    floorU.uRpx.value = (NUC_RADIUS_NM * unitPerNm * k * focal) / dpr
    if (!s || !s.done) return
    if (!levels) setup(s)
    const key = M.join(',') + fc.vp.width + 'x' + fc.vp.height
    if (key === lastKey) return
    lastKey = key
    const L = levels!
    L[0].uOutlineDepth.value = 4e-9 / U
    L[1].uOutlineDepth.value = 1.5e-9 / U
    L[2].uOutlineDepth.value = 0.6e-9 / U
    // Outlines at molecule silhouettes, not between the atoms of one chain (Goodsell).
    L[3].uOutlineDepth.value = 0.6e-9 / U
    L[4].uOutlineDepth.value = 0.6e-9 / U
    ;(linkSpheres!.mat.uniforms.uOutlineDepth as { value: number }).value = 0.6e-9 / U
    for (const l of L) l.stream.reset()
    linkSpheres!.stream.reset()
    const tanX = tanY * (fc.vp.width / fc.vp.height)
    const Rv = NUC_RADIUS_NM * unitPerNm * k
    const exclude = U < 1e-8 ? 1 : 0
    const f = s.field
    const meta = s.asset.meta
    const P: number[][] = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]
    for (let j = 0; j < members!.length; j++) {
      const i = members![j]
      const x = local![j * 3]
      const y = local![j * 3 + 1]
      const z = local![j * 3 + 2]
      const vx = M[0] * x + M[4] * y + M[8] * z + M[12]
      const vy = M[1] * x + M[5] * y + M[9] * z + M[13]
      const vz = M[2] * x + M[6] * y + M[10] * z + M[14]
      const depth = -vz
      const margin = Rv * 3 + 25 * unitPerNm * k
      if (depth < -margin) continue
      const dz = Math.max(depth, 1e-30)
      if (Math.abs(vx) > dz * tanX + margin * 1.5 || Math.abs(vy) > dz * tanY + margin * 1.5) continue
      const dist = Math.hypot(vx, vy, vz)
      const px = (Rv * focal) / Math.max(dist, Rv) / dpr
      const { level, t } = lodFor(px)
      // Sprites appear only once a nucleosome is ~6 px across: smaller, the floor's coverage map
      // carries them (dense 3–4 px beads strobed while zooming, C1 review round 2).
      const gain = level === 0 ? smooth(LOD_SPRITE_PX[0], LOD_SPRITE_PX[1], px) : 1
      if (gain <= 0) continue
      L[level].stream.push(x, y, z, f.quat, i * 4, t, i === 0 ? exclude : 0, 0, gain)
      // Linker leaving this particle.
      const li = f.exitLinker[i]
      if (li < 0 || px < LOD.parts[0]) continue
      const lk = f.linkers[li]
      if (px >= LOD.atoms[0]) {
        let fr = s.linkerCache.get(li)
        if (!fr) {
          fr = linkerFrames(meta, f, lk)
          s.linkerCache.set(li, fr)
          if (s.linkerCache.size > 4000) s.linkerCache.delete(s.linkerCache.keys().next().value!)
        }
        const ta = Math.min(1, Math.max(0, (px - LOD.atoms[0]) / (LOD.atoms[1] - LOD.atoms[0])))
        for (let b = 0; b < lk.bp; b++) {
          L[4].stream.push(fr.pos[b * 3] * unitPerNm - cc[0], fr.pos[b * 3 + 1] * unitPerNm - cc[1], fr.pos[b * 3 + 2] * unitPerNm - cc[2], fr.quat, b * 4, ta, 0, (li + b) % 2, 1)
        }
      } else {
        const c = linkerControls(meta, f, lk)
        for (let q = 0; q < 4; q++) for (let a = 0; a < 3; a++) P[q][a] = c.P[q][a] * unitPerNm - cc[a]
        linkSpheres!.stream.push(P, Math.min(lk.bp, MAX_LINKER_BP), smooth(LOD.parts[0], LOD.parts[1], px), li % 2)
      }
    }
    for (const l of L) l.stream.commit()
    linkSpheres!.stream.commit()
  }

  void topAt
  return {
    object: group,
    tissue: true,
    update,
    dispose: () => {
      fg.dispose()
      fm.dispose()
      for (const l of levels ?? []) {
        l.stream.geometry.dispose()
        l.mat.dispose()
      }
      linkSpheres?.stream.geometry.dispose()
      linkSpheres?.mat.dispose()
    },
  }
}
