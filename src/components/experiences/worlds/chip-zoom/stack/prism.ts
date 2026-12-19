import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, FrontSide, InstancedBufferGeometry, InstancedInterleavedBuffer,
  InterleavedBufferAttribute, MeshDepthMaterial, MeshStandardMaterial, RGBADepthPacking, Vector4,
  type IUniform, type WebGLProgramParametersWithUniforms,
} from 'three'
import type { Section } from './czs'

/** Uniforms shared by every layer material (one object, so one update per frame). */
export type StackUniforms = {
  uExag: IUniform<number>
  /** Scan: slit centre along layout x (µm); conductor lag behind it; via rise length. */
  uSweep: IUniform<number>
  uLag: IUniform<number>
  uRise: IUniform<number>
  uSlit: IUniform<Color>
  uSlitWidth: IUniform<number>
  uSlitPower: IUniform<number>
  /** Front-end layers dissolve between these camera distances (µm). */
  uFade: IUniform<[number, number]>
  uCamera: IUniform<[number, number, number]>
  /** How strongly the oxide above dims deeper layers (per µm); zero in the close-up. */
  uGlassK: IUniform<number>
}

export function createStackUniforms(): StackUniforms {
  return {
    uExag: { value: 6 }, uSweep: { value: 1e9 }, uLag: { value: 2.5 }, uRise: { value: 2 },
    uSlit: { value: new Color('#a9c1ff') }, uSlitWidth: { value: 1.2 }, uSlitPower: { value: 0 },
    uFade: { value: [1e9, 2e9] }, uCamera: { value: [0, 0, 0] }, uGlassK: { value: 0.075 },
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

/** 0 static, 1 conductor drawn behind the slit, 2 contact or via rising just ahead of it. */
export type GrowMode = 0 | 1 | 2

const VERTEX_HEAD = /* glsl */`
attribute vec2 aSpan;
attribute vec4 aEdge;
uniform float uExag, uZ0, uZ1, uSweep, uLag, uRise, uMode;
varying vec3 vLayout;
varying vec4 vBox;
varying float vHot;
varying float vRel;
vec3 prismLayout(vec3 p, vec3 n0, out vec3 nLayout) {
  float s = mix(aSpan.x, aSpan.y, p.y);
  float lo = mix(aEdge.x, aEdge.z, p.y), hi = mix(aEdge.y, aEdge.w, p.y);
  float a = mix(lo, hi, p.x);
  float ds = aSpan.y - aSpan.x;
  vec2 nAS = vec2(0.0);
  if (n0.x < -0.5) nAS = normalize(vec2(-ds, aEdge.z - aEdge.x));
  else if (n0.x > 0.5) nAS = normalize(vec2(ds, -(aEdge.w - aEdge.y)));
  else if (abs(n0.y) > 0.5) nAS = vec2(0.0, n0.y);
  vec4 box = vec4(min(aEdge.x, aEdge.z), max(aEdge.y, aEdge.w), aSpan.x, aSpan.y);
#ifdef AXIS_V
  vec2 xy = vec2(s, a); vec2 nxy = nAS.yx; box = box.zwxy;
#else
  vec2 xy = vec2(a, s); vec2 nxy = nAS;
#endif
  float z1 = uZ1;
  vHot = 0.0;
  if (uMode > 1.5) {
    // A via rises from the layer below as the slit passes over its centre.
    float cx = 0.5 * (box.x + box.y);
    float grown = clamp((uSweep - cx) / max(uRise, 1e-4), 0.0, 1.0);
    z1 = mix(uZ0, uZ1, grown * grown * (3.0 - 2.0 * grown));
    if (grown <= 0.0) xy = vec2(cx, 0.5 * (box.z + box.w));
    vHot = 1.0 - grown;
  } else if (uMode > 0.5) {
    // The conductor exists only where the slit has already passed, a little behind it.
    xy.x = min(xy.x, uSweep - uLag);
    box.y = min(box.y, uSweep - uLag);
  }
  vBox = box;
  vRel = p.z;
  nLayout = vec3(nxy, n0.z);
  return vec3(xy, mix(uZ0, z1, p.z));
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
uniform vec4 uCutBox;
uniform vec2 uFade;
uniform float uCutOn, uZ0, uZ1, uSweep, uLag, uMode, uSlitWidth, uSlitPower, uDepthShade, uGlassK;
uniform vec3 uSlit, uCamera;
varying vec3 vLayout;
varying vec4 vBox;
varying float vHot;
varying float vRel;
float czHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float czNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(czHash(i), czHash(i + vec2(1, 0)), u.x), mix(czHash(i + vec2(0, 1)), czHash(i + vec2(1, 1)), u.x), u.y);
}
bool czDiscard() {
  if (uCutOn > 0.5 && vLayout.x > uCutBox.x && vLayout.x < uCutBox.z && vLayout.y > uCutBox.y && vLayout.y < uCutBox.w) return true;
#ifdef CZ_FADES
  float d = distance(vec2(vLayout.x, -vLayout.y), uCamera.xz);
  float keep = 1.0 - smoothstep(uFade.x, uFade.y, d);
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (keep < n) return true;
#endif
  return false;
}
`

export type LayerLook = {
  color: string
  metalness: number
  roughness: number
  envMapIntensity?: number
  /** Fine front-end layers dissolve with camera distance. */
  fades?: boolean
}

export function prismMaterials(uniforms: StackUniforms, axis: 'h' | 'v', z0: number, z1: number, look: LayerLook) {
  const own = {
    uZ0: { value: z0 }, uZ1: { value: z1 }, uMode: { value: 0 },
    uCutBox: { value: new Vector4() }, uCutOn: { value: 0 },
    // Lower layers sit under more of the stack and catch less light.
    uDepthShade: { value: 0.72 + 0.28 * Math.min(1, z1 / 6.6) },
  }
  const define = (s: string) => (axis === 'v' ? '#define AXIS_V\n' : '') + (look.fades ? '#define CZ_FADES\n' : '') + s
  const material = new MeshStandardMaterial({
    color: new Color(look.color), metalness: look.metalness, roughness: look.roughness,
    envMapIntensity: look.envMapIntensity ?? 1, side: FrontSide,
  })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, own)
    patchVertex(shader, axis, true)
    shader.fragmentShader = define(FRAGMENT_HEAD) + shader.fragmentShader
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  if (czDiscard()) discard;')
      .replace('#include <roughnessmap_fragment>', /* glsl */`
        #include <roughnessmap_fragment>
        {
          // Sputtered aluminium is not a mirror: a faint grain breaks up broad faces.
          vec2 q = vLayout.xy;
          float grain = czNoise(q * 3.1) * 0.6 + czNoise(q * 11.0) * 0.4;
          roughnessFactor = clamp(roughnessFactor + (grain - 0.5) * 0.16, 0.05, 1.0);
          diffuseColor.rgb *= 0.93 + 0.12 * grain;
        }
      `)
      .replace('#include <emissivemap_fragment>', /* glsl */`
        #include <emissivemap_fragment>
        {
          // Ambient occlusion stand-ins: darker toward each wall's foot and deeper in the stack.
          diffuseColor.rgb *= uDepthShade * mix(0.62, 1.0, smoothstep(0.0, 0.9, vRel));
          // Seen through the oxide above it, deeper metal turns dimmer and cooler (illustrative).
          float glass = max(0.0, 6.9 - vLayout.z);
          diffuseColor.rgb = mix(vec3(0.05, 0.09, 0.13), diffuseColor.rgb, exp(-glass * uGlassK));
          // A thin catch-light along the top edges, about one pixel wide at any zoom.
          vec2 px = max(fwidth(vLayout.xy), vec2(1e-4));
          vec2 e2 = min(vLayout.xy - vBox.xz, vBox.yw - vLayout.xy) / px;
          float edge = 1.0 - smoothstep(0.0, 1.6, min(e2.x, e2.y));
          if (vRel > 0.999 && gl_FrontFacing) totalEmissiveRadiance += diffuseColor.rgb * edge * 0.22;
          // Back faces seen through a cutaway read as the cut section of the solid.
          if (!gl_FrontFacing) diffuseColor.rgb *= 0.55;
          float sx = (vLayout.x - uSweep) / max(uSlitWidth, 1e-3);
          float slit = (exp(-sx * sx) * 2.4 + exp(-sx * sx * 0.04) * 0.25) * uSlitPower;
          totalEmissiveRadiance += uSlit * slit * (0.35 + 0.65 * diffuseColor.rgb);
          if (uMode > 0.5) {
            float behind = max(uSweep - vLayout.x, 0.0);
            float hot = uMode > 1.5 ? vHot : exp(-behind / max(uLag * 3.0, 1e-3));
            totalEmissiveRadiance += vec3(1.0, 0.6, 0.3) * hot * 1.3 * uSlitPower;
          }
        }
      `)
  }
  material.customProgramCacheKey = () => `cz-prism-${axis}-${look.fades ? 1 : 0}`
  const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking })
  depth.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, own)
    patchVertex(shader, axis, false)
    shader.fragmentShader = define(FRAGMENT_HEAD) + shader.fragmentShader
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  if (czDiscard()) discard;')
  }
  depth.customProgramCacheKey = () => `cz-prism-depth-${axis}-${look.fades ? 1 : 0}`
  const setMode = (mode: GrowMode) => { own.uMode.value = mode }
  /** Remove this layer inside a box (layout µm), or pass null to restore it. */
  const setCut = (box: [number, number, number, number] | null) => {
    own.uCutOn.value = box ? 1 : 0
    if (box) own.uCutBox.value.set(box[0], box[1], box[2], box[3])
    const side = box ? DoubleSide : FrontSide
    if (material.side !== side) { material.side = side; material.needsUpdate = true }
  }
  return { material, depth, own, setMode, setCut }
}
