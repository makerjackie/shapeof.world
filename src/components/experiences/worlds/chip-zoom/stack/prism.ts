import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, FrontSide, InstancedBufferGeometry, InstancedInterleavedBuffer,
  InterleavedBufferAttribute, MeshDepthMaterial, MeshStandardMaterial, RGBADepthPacking, Vector3, Vector4,
  type IUniform, type WebGLProgramParametersWithUniforms,
} from 'three'
import type { Section } from './czs'

/** Uniforms shared by every layer material (one object, so one update per frame). */
export type StackUniforms = {
  uExag: IUniform<number>
  /** Scan: slit position along layout x (µm) and its direction of travel (+1 / -1). */
  uSweep: IUniform<number>
  uDir: IUniform<number>
  /** Distances behind the slit (µm) where the resist is developed, the film etched, the resist stripped. */
  uFronts: IUniform<[number, number, number]>
  /** The scanned field (x0, y0, x1, y1, µm). */
  uField: IUniform<Vector4>
  /** Contacts or vias finished (0–1), conductor film deposited (0–1), resist coated (0–1). */
  uRise: IUniform<number>
  uDeposit: IUniform<number>
  uCoat: IUniform<number>
  uSlit: IUniform<Color>
  uSlitWidth: IUniform<number>
  uSlitPower: IUniform<number>
  /** Front-end layers dissolve between these camera distances (µm). */
  uFade: IUniform<[number, number]>
  uCamera: IUniform<[number, number, number]>
  /** Oxide haze: deeper metal is seen through more dielectric (per µm below uTopZ). */
  uGlassK: IUniform<number>
  uTopZ: IUniform<number>
  uTint: IUniform<Color>
  /** A pool of light: everything away from the focus (x, y, r0, r1) is dimmed by up to uFocusDim. */
  uFocus: IUniform<Vector4>
  uFocusDim: IUniform<number>
  /** A rectangle (x0, y0, x1, y1) picked out on layers with uGlow > 0: the labelled gate. */
  uMark: IUniform<Vector4>
  /** The mask strip over the slit: half width (µm), bottom and top heights (µm, true scale). */
  uMask: IUniform<Vector3>
  /** The glint: a small light (world position) seen only in the flat tops' mirror, and its colour
   * times its strength (0 = off). */
  uGlintPos: IUniform<Vector3>
  uGlintColor: IUniform<Color>
  /** 0–1: the front end in its real colours (grey silicon, grey polysilicon) or in the textbook
   * layout colours (green active area, red-brown poly); the close-up turns textbook on the way down. */
  uTextbook: IUniform<number>
  /** A dim, even light on the metal from everywhere (where the studio behind it is dark). */
  uMetalLift: IUniform<number>
}

export function createStackUniforms(): StackUniforms {
  return {
    uExag: { value: 5 }, uSweep: { value: 1e9 }, uDir: { value: 1 }, uFronts: { value: [13, 27, 41] },
    uField: { value: new Vector4(0, 0, 640, 640) }, uRise: { value: 1 }, uDeposit: { value: 1 }, uCoat: { value: 1 },
    uSlit: { value: new Color('#a9c1ff') }, uSlitWidth: { value: 1.2 }, uSlitPower: { value: 0 },
    uFade: { value: [1e9, 2e9] }, uCamera: { value: [0, 0, 0] },
    uGlassK: { value: 0.16 }, uTopZ: { value: 6.63 }, uTint: { value: new Color(0.035, 0.045, 0.05) },
    uFocus: { value: new Vector4(0, 0, 1e9, 2e9) }, uFocusDim: { value: 0 }, uMark: { value: new Vector4(0, 0, -1, -1) },
    uMask: { value: new Vector3(7, 20, 20.2) },
    uGlintPos: { value: new Vector3() }, uGlintColor: { value: new Color(0, 0, 0) },
    uTextbook: { value: 1 },
    uMetalLift: { value: 0 },
  }
}

/** Unit prism with u across, v along the span, w up; no bottom face. */
function unitPrism(mirror: boolean) {
  const faces: [number[], number[]][] = [
    [[0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1], [0, 0, 1]],
    [[0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1], [0, -1, 0]],
    [[1, 1, 0, 0, 1, 0, 0, 1, 1, 1, 1, 1], [0, 1, 0]],
    [[0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1], [-1, 0, 0]],
    [[1, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1], [1, 0, 0]],
  ]
  const position: number[] = [], normal: number[] = [], index: number[] = []
  faces.forEach(([corners, n], f) => {
    for (let i = 0; i < 4; i++) { position.push(corners[i * 3], corners[i * 3 + 1], corners[i * 3 + 2]); normal.push(n[0], n[1], n[2]) }
    const b = f * 4
    // Exchanging x and y mirrors the prism, so the winding has to flip with it.
    if (mirror) index.push(b, b + 2, b + 1, b, b + 3, b + 2)
    else index.push(b, b + 1, b + 2, b, b + 2, b + 3)
  })
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
  g.setIndex(index)
  return g
}
let prisms: { h: BufferGeometry; v: BufferGeometry } | null = null

/** Posts become square trapezoids so that one shader draws everything. */
export function sectionTraps(section: Section): { data: Float32Array; axis: 'h' | 'v' } {
  if (section.kind === 'trap') return { data: section.data, axis: section.axis }
  const data = new Float32Array(section.count * 6)
  for (let i = 0; i < section.count; i++) {
    const x = section.data[i * 2], y = section.data[i * 2 + 1], o = i * 6, s = section.size
    data[o] = y; data[o + 1] = y + s; data[o + 2] = x; data[o + 3] = x + s; data[o + 4] = x; data[o + 5] = x + s
  }
  return { data, axis: 'h' }
}

/** One rectangle as a trapezoid record (axis 'h'). */
export function rectTrap(x0: number, y0: number, x1: number, y1: number) {
  return new Float32Array([y0, y1, x0, x1, x0, x1])
}

export function prismGeometry(data: Float32Array, axis: 'h' | 'v') {
  prisms ??= { h: unitPrism(false), v: unitPrism(true) }
  const base = prisms[axis]
  const geometry = new InstancedBufferGeometry()
  geometry.setAttribute('position', base.getAttribute('position'))
  geometry.setAttribute('normal', base.getAttribute('normal'))
  geometry.setIndex(base.getIndex())
  const buffer = new InstancedInterleavedBuffer(data, 6, 1)
  geometry.setAttribute('aSpan', new InterleavedBufferAttribute(buffer, 2, 0))
  geometry.setAttribute('aEdge', new InterleavedBufferAttribute(buffer, 4, 2))
  geometry.instanceCount = data.length / 6
  return geometry
}

/**
 * 0 complete; 1 the conductor being patterned (exists only where the etch has passed);
 * 2 a contact or via of this level: already finished by an earlier lithography step, it only
 * lights up as the level starts (uRise); 3 the resist over a future line: it exists only behind
 * the slit (the latent image, then the developed resist line) until the strip front;
 * 4 the blanket conductor film (ahead of the etch front); 5 the blanket resist (ahead of the
 * develop front; bleached behind the slit); 6 a chrome line of the mask, in the strip over the slit.
 */
export type GrowMode = 0 | 1 | 2 | 3 | 4 | 5 | 6

const VERTEX_HEAD = /* glsl */`
attribute vec2 aSpan;
attribute vec4 aEdge;
uniform float uExag, uZ0, uZ1, uSweep, uDir, uMode, uRise, uDeposit, uRetract;
uniform vec3 uFronts, uMask;
uniform vec4 uField;
varying vec3 vLayout;
varying vec4 vBox;
varying float vRel;
vec2 czBehind(float a) { return uDir > 0.0 ? vec2(-1e9, uSweep - a) : vec2(uSweep + a, 1e9); }
vec2 czAhead(float a) { return uDir > 0.0 ? vec2(uSweep - a, 1e9) : vec2(-1e9, uSweep + a); }
vec3 prismLayout(vec3 p, vec3 n0, out vec3 nLayout) {
  float s = mix(aSpan.x, aSpan.y, p.y);
  float lo = mix(aEdge.x, aEdge.z, p.y), hi = mix(aEdge.y, aEdge.w, p.y);
  float a = mix(lo, hi, p.x);
  float ds = aSpan.y - aSpan.x;
  vec2 nAS = vec2(0.0);
  if (n0.x < -0.5) nAS = normalize(vec2(-ds, aEdge.z - aEdge.x));
  else if (n0.x > 0.5) nAS = normalize(vec2(ds, -(aEdge.w - aEdge.y)));
  else if (abs(n0.y) > 0.5) nAS = vec2(0.0, n0.y);
  // box: x0, x1, y0, y1 of this instance in layout space.
  vec4 box = vec4(min(aEdge.x, aEdge.z), max(aEdge.y, aEdge.w), aSpan.x, aSpan.y);
#ifdef AXIS_V
  vec2 xy = vec2(s, a); vec2 nxy = nAS.yx; box = box.zwxy;
#else
  vec2 xy = vec2(a, s); vec2 nxy = nAS;
#endif
  float z0 = uZ0, z1 = uZ1;
  // keep: x0, y0, x1, y1 of the region where this layer exists right now.
  vec4 keep = vec4(-1e9, -1e9, 1e9, 1e9);
  if (uMode > 0.5 && uMode < 1.5) { keep.xz = czBehind(uFronts.y); }
  else if (uMode > 5.5) {
    // Mask chrome: only the strip over the slit, high above the wafer.
    keep = vec4(max(uSweep - uMask.x, uField.x), uField.y, min(uSweep + uMask.x, uField.z), uField.w);
    z0 = uMask.y; z1 = uMask.z;
  }
  else if (uMode > 2.5) {
    vec2 r = uMode < 3.5 ? czAhead(uFronts.z) : uMode < 4.5 ? czAhead(uFronts.y) : czAhead(uFronts.x);
    // Resist over a future line exists only where the light has already passed.
    if (uMode < 3.5) { vec2 b = czBehind(0.0); r = vec2(max(r.x, b.x), min(r.y, b.y)); }
    keep = vec4(max(r.x, uField.x), uField.y, min(r.y, uField.z), uField.w);
    if (uMode > 3.5 && uMode < 4.5) z1 = mix(z0, z1, max(uDeposit, 0.004));
  }
  z1 = mix(z1, z0, uRetract);
  bool gone = keep.x >= keep.z || keep.y >= keep.w || box.y <= keep.x || box.x >= keep.z || box.w <= keep.y || box.z >= keep.w
    || uRetract > 0.999;
  if (gone) {
    // Every vertex of this instance on one point: nothing is drawn.
    nLayout = vec3(0.0, 0.0, 1.0);
    vBox = box; vRel = 0.0;
    return vec3(box.x, box.z, -50.0);
  }
  xy = clamp(xy, keep.xy, keep.zw);
  vBox = vec4(max(box.x, keep.x), min(box.y, keep.z), max(box.z, keep.y), min(box.w, keep.w));
  vRel = p.z;
  nLayout = vec3(nxy, n0.z);
  return vec3(xy, mix(z0, z1, p.z));
}
`

function patchVertex(shader: WebGLProgramParametersWithUniforms, axis: 'h' | 'v', withNormal: boolean) {
  shader.vertexShader = (axis === 'v' ? '#define AXIS_V\n' : '') + VERTEX_HEAD + shader.vertexShader
  if (withNormal) {
    shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', /* glsl */`
      vec3 czNormal; prismLayout(position, normal, czNormal);
      vec3 objectNormal = vec3(czNormal.x, czNormal.z, -czNormal.y);
    `)
  }
  shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', /* glsl */`
    vec3 czN; vec3 lp = prismLayout(position, normal, czN);
    vLayout = lp;
    vec3 transformed = vec3(lp.x, lp.z * uExag, -lp.y);
  `)
}

const FRAGMENT_HEAD = /* glsl */`
uniform vec4 uCutBox, uField, uFocus, uMark;
uniform vec2 uFade;
uniform float uCutOn, uZ0, uZ1, uSweep, uDir, uMode, uSlitWidth, uSlitPower, uGlassK, uTopZ, uCoat, uFocusDim, uGlow, uEdge, uRetract, uRise, uReveal;
uniform vec3 uSlit, uCamera, uTint, uFronts, uLatent, uGlintPos, uGlintColor, uReal;
uniform float uExag, uTextbook, uHasReal, uMetalLift;
varying vec3 vLayout;
varying vec4 vBox;
varying float vRel;
float czHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float czNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(czHash(i), czHash(i + vec2(1, 0)), u.x), mix(czHash(i + vec2(0, 1)), czHash(i + vec2(1, 1)), u.x), u.y);
}
// Only the materials that need it discard fragments: a discard anywhere turns off the GPU's
// hidden-surface removal for that draw, and the stacked metal relies on it.
bool czDiscard() {
#ifdef CZ_CUT
  bool inBox = vLayout.x > uCutBox.x && vLayout.x < uCutBox.z && vLayout.y > uCutBox.y && vLayout.y < uCutBox.w;
  // 1: the close-up's cutaway (inside the box is cut). 2: the scan (only the field exists until the
  // level is finished; then the rest of the wafer dissolves in, uReveal 0 to 1).
  if (uCutOn > 0.5 && uCutOn < 1.5 && inBox) return true;
  if (uCutOn > 1.5 && !inBox && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= uReveal) return true;
#endif
#ifdef CZ_FADES
  float d = distance(vec2(vLayout.x, -vLayout.y), uCamera.xz);
  float keep = 1.0 - smoothstep(uFade.x, uFade.y, d);
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (keep < n) return true;
#endif
#ifdef CZ_COAT
  {
    // Spin coating, seen on a patch far from the wafer's centre: the resist flowing out from the
    // centre crosses the field as one front, from the side nearer the centre (illustrative).
    float r = (vLayout.x - uField.x) / (uField.z - uField.x);
    if (r > uCoat * 1.08) return true;
  }
#endif
  return false;
}
`
const DISCARD = `#include <clipping_planes_fragment>
#if defined(CZ_CUT) || defined(CZ_FADES) || defined(CZ_COAT)
  if (czDiscard()) discard;
#endif`

export type LayerLook = {
  color: string
  metalness: number
  roughness: number
  envMapIntensity?: number
  /** Fine front-end layers dissolve with camera distance. */
  fades?: boolean
  /** Strength of the thin catch-light along top edges. */
  edge?: number
  /** Photoresist: thin-film colours from its slightly uneven spin-coated thickness. */
  film?: boolean
  /** The layer's real colour, where the main colour is a textbook convention (see uTextbook). */
  real?: string
}

/** Exposed photoresist bleaches: the latent image is lighter than the unexposed resist. */
const LATENT = new Color('#f3dfae')

export function prismMaterials(uniforms: StackUniforms, axis: 'h' | 'v', z0: number, z1: number, look: LayerLook, options: { coat?: boolean } = {}) {
  const own = {
    uZ0: { value: z0 }, uZ1: { value: z1 }, uMode: { value: 0 }, uRetract: { value: 0 },
    uCutBox: { value: new Vector4() }, uCutOn: { value: 0 }, uReveal: { value: 0 }, uGlow: { value: 0 }, uEdge: { value: look.edge ?? 0.22 },
    uLatent: { value: LATENT },
    uReal: { value: new Color(look.real ?? look.color) }, uHasReal: { value: look.real ? 1 : 0 },
  }
  const define = (s: string, cut: boolean) => (axis === 'v' ? '#define AXIS_V\n' : '') + (look.fades ? '#define CZ_FADES\n' : '') + (look.film ? '#define CZ_FILM\n' : '')
    + (cut ? '#define CZ_CUT\n' : '') + (options.coat ? '#define CZ_COAT\n' : '') + s
  const key = `${axis}-${look.fades ? 1 : 0}-${look.film ? 1 : 0}-${options.coat ? 1 : 0}`
  const make = (side: typeof FrontSide | typeof DoubleSide) => {
    const cut = side === DoubleSide
    const material = new MeshStandardMaterial({
      color: new Color(look.color), metalness: look.metalness, roughness: look.roughness,
      envMapIntensity: look.envMapIntensity ?? 1, side,
    })
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms, own)
      patchVertex(shader, axis, true)
      shader.fragmentShader = define(FRAGMENT_HEAD, cut) + shader.fragmentShader
        .replace('#include <clipping_planes_fragment>', DISCARD)
        .replace('#include <color_fragment>', /* glsl */`
          #include <color_fragment>
          // Textbook colours fade in only close to the transistors (the real ones are greys).
          if (uHasReal > 0.5) diffuseColor.rgb = mix(uReal, diffuseColor.rgb, uTextbook);
#ifdef CZ_FADES
          {
            // Close up, the front end has a grain (polycrystalline silicon, a deposited film): a faint
            // mottle a few tens of nanometres across, gone once it would be smaller than a pixel.
            float px = max(fwidth(vLayout.x), fwidth(vLayout.y));
            float grain = (czNoise(vLayout.xy / 0.045) * 0.6 + czNoise(vLayout.xy / 0.11) * 0.4 - 0.5) * (1.0 - smoothstep(0.012, 0.035, px));
            diffuseColor.rgb *= 1.0 + grain * 0.16;
          }
#endif
        `)
        .replace('#include <roughnessmap_fragment>', /* glsl */`
          #include <roughnessmap_fragment>
          {
            // Broad, slow variation only (tens of µm): a real film is not a hammered sheet.
            float slow = czNoise(vLayout.xy / 47.0) * 0.7 + czNoise(vLayout.xy / 21.0) * 0.3;
            roughnessFactor = clamp(roughnessFactor + (slow - 0.5) * 0.07, 0.04, 1.0);
          }
        `)
        .replace('#include <emissivemap_fragment>', /* glsl */`
          #include <emissivemap_fragment>
          {
            float behind = (uSweep - vLayout.x) * uDir;
            bool latentCap = uMode > 2.5 && uMode < 3.5 && behind < uFronts.x;
            if (uMode > 4.5 && uMode < 5.5) {
              // Positive resist where the light has passed is exposed: a latent image, only a
              // little lighter (illustrative; the real one is barely visible). The lines that will
              // stay (mode 3, under the mask's chrome) keep the unexposed colour.
              float exposed = step(0.0, behind);
              vec3 bleached = mix(vec3(dot(diffuseColor.rgb, vec3(0.333))), diffuseColor.rgb, 0.85) * 1.2;
              diffuseColor.rgb = mix(diffuseColor.rgb, bleached, exposed);
              // Where the light is falling right now.
              totalEmissiveRadiance += vec3(1.0, 0.62, 0.32) * exp(-abs(behind) / 1.2) * 0.9 * uSlitPower;
#ifdef CZ_COAT
              {
                // The front of the flowing resist: a thin rim catches the light, with a narrow band of
                // interference colour just behind it, where the film is still thinning out (illustrative).
                float r = (vLayout.x - uField.x) / (uField.z - uField.x);
                float behindFront = uCoat * 1.08 - r;
                float live = step(uCoat, 0.995);
                totalEmissiveRadiance += vec3(1.0, 0.72, 0.42) * exp(-abs(behindFront) * 160.0) * live * 0.35;
                if (behindFront > 0.0 && live > 0.5) {
                  vec3 rainbow = 0.5 + 0.5 * cos(6.2831 * (behindFront * 22.0 * vec3(1.0, 1.18, 1.42) + vec3(0.0, 0.33, 0.67)));
                  totalEmissiveRadiance += rainbow * exp(-behindFront * 40.0) * 0.08;
                }
              }
#endif
            }
            if (uMode > 5.5) {
              // Mask chrome: dark, lit from the light above along its edges.
              diffuseColor.rgb = vec3(0.10, 0.11, 0.13);
            }
            if (uMode > 1.5 && uMode < 2.5) {
              // A contact or via of this level brightens for a moment as the level starts (it was made
              // before): a soft steel-grey pulse, never a white field of posts.
              totalEmissiveRadiance += diffuseColor.rgb * vec3(0.32, 0.36, 0.42) * (1.0 - uRise);
            }
            if (uMode > 3.5 && uMode < 4.5) {
              // The etch front: the plasma glows faintly where the film is being removed.
              float front = uSweep - uDir * uFronts.y;
              float g = exp(-abs(vLayout.x - front) / 0.45);
              totalEmissiveRadiance += vec3(0.62, 0.45, 1.0) * g * 0.55 * step(0.01, uSlitPower);
            }
            // Contact shadow stand-in at the foot of each wall (also applied to the reflections below).
            // A thin catch-light along the top edges, about one pixel wide at any zoom.
            vec2 px = max(fwidth(vLayout.xy), vec2(1e-4));
            vec2 e2 = min(vLayout.xy - vBox.xz, vBox.yw - vLayout.xy) / px;
            float edge = 1.0 - smoothstep(0.0, 1.6, min(e2.x, e2.y));
            // The labelled gate: a warm edge and a lift, only inside the marked rectangle.
            float marked = uGlow * step(uMark.x, vLayout.x) * step(vLayout.x, uMark.z) * step(uMark.y, vLayout.y) * step(vLayout.y, uMark.w);
            // No outlines on the latent image: it is one smooth film until it is developed.
            if (vRel > 0.999 && gl_FrontFacing && !latentCap) totalEmissiveRadiance += (diffuseColor.rgb * uEdge + vec3(1.0, 0.82, 0.55) * marked * 0.9) * edge;
            totalEmissiveRadiance += vec3(0.55, 0.42, 0.26) * marked * 0.34;
            // Back faces seen through a cutaway read as the cut section of the solid.
            if (!gl_FrontFacing) diffuseColor.rgb *= 0.55;
            // The slit lights what it passes over (only inside the scanned field).
            float sx = (vLayout.x - uSweep) / max(uSlitWidth, 1e-3);
            float inField = smoothstep(uField.y - 2.0, uField.y + 6.0, vLayout.y) * (1.0 - smoothstep(uField.w - 6.0, uField.w + 2.0, vLayout.y));
            float slit = (exp(-sx * sx) * 2.2 + exp(-sx * sx * 0.05) * 0.18) * uSlitPower * inField;
            totalEmissiveRadiance += uSlit * slit * (0.35 + 0.65 * diffuseColor.rgb);
            // Metal facing a dark part of the studio still reads as metal, not soot.
            totalEmissiveRadiance += diffuseColor.rgb * uMetalLift * step(0.9, metalnessFactor);
            // The glint: a small light where the flat tops mirror it to the eye (GGX, this surface's own
            // roughness), on the tops only, so it slides along the wires as the light moves.
            if (uGlintColor.r > 0.0 && vRel > 0.999 && gl_FrontFacing) {
              vec3 wp = vec3(vLayout.x, vLayout.z * uExag, -vLayout.y);
              vec3 gv = normalize(cameraPosition - wp), gl = normalize(uGlintPos - wp), gh = normalize(gl + gv);
              float a2 = max(roughnessFactor * roughnessFactor, 0.03); a2 *= a2;
              float dd = gh.y * gh.y * (a2 - 1.0) + 1.0;
              float nl = max(gl.y, 0.0), nv = max(gv.y, 0.05);
              float vis = 0.5 / (nl * sqrt(nv * nv * (1.0 - a2) + a2) + nv * sqrt(nl * nl * (1.0 - a2) + a2) + 1e-4);
              totalEmissiveRadiance += uGlintColor * diffuseColor.rgb * (a2 / (3.14159 * dd * dd)) * vis * nl;
            }
          }
        `)
        .replace('#include <opaque_fragment>', /* glsl */`
          {
            // Occlusion stand-in: a wall darkens toward its foot, where the light from the studio is cut off.
            outgoingLight *= mix(0.45, 1.0, smoothstep(0.0, 0.85, vRel));
            // Seen through the dielectric above it, deeper metal turns dimmer and cooler (illustrative).
            float haze = 1.0 - exp(-max(0.0, uTopZ - vLayout.z) * uGlassK);
            outgoingLight = mix(outgoingLight, uTint, haze);
            // Close-up: the cell in focus stays bright, the rest steps back.
            float away = smoothstep(uFocus.z, uFocus.w, distance(vLayout.xy, uFocus.xy));
            outgoingLight *= 1.0 - away * uFocusDim;
          }
          #include <opaque_fragment>
        `)
    }
    material.customProgramCacheKey = () => `cz-prism3-${key}-${cut ? 1 : 0}`
    return material
  }
  const material = make(FrontSide)
  // The cutaway shows the inside of cut solids; a second material avoids recompiling on the switch.
  const cutMaterial = make(DoubleSide)
  const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking })
  depth.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, own)
    patchVertex(shader, axis, false)
    // Shadows must respect the cutaway too: the depth pass always carries the cut.
    shader.fragmentShader = define(FRAGMENT_HEAD, true) + shader.fragmentShader
      .replace('#include <clipping_planes_fragment>', DISCARD)
  }
  depth.customProgramCacheKey = () => `cz-prism3-depth-${key}`
  const setMode = (mode: GrowMode) => { own.uMode.value = mode }
  return { material, cutMaterial, depth, own, setMode }
}
