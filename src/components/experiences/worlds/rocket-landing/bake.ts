/**
 * GPU helpers that run once: capture the sky into an environment map for the metal and paint,
 * and bake procedural textures (soot, carbon weave, deck plates) into render targets so the
 * per-frame shaders only sample them. Nothing here is downloaded.
 */

import { SkyMaterial, type PrecomputedTextures } from '@takram/three-atmosphere'
import * as T from 'three'

import { NOISE_GLSL } from './glsl'

const FULLSCREEN = new T.BufferGeometry()
FULLSCREEN.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))

/**
 * Render the physical sky (without the sun disc, which the sun light already carries) into a
 * cube map around `position`, and prefilter it for PBR materials.
 */
export function captureSkyEnvironment(
  renderer: T.WebGLRenderer,
  textures: PrecomputedTextures,
  worldToECEF: T.Matrix4,
  sunDirectionECEF: T.Vector3,
  position: T.Vector3,
  groundAlbedo: T.Color,
  size = 128,
) {
  const material = new SkyMaterial({ ...textures, sun: false, moon: false, groundAlbedo })
  material.uniforms.worldToECEFMatrix.value.copy(worldToECEF)
  material.uniforms.sunDirection.value.copy(sunDirectionECEF)
  const scene = new T.Scene()
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), material)
  quad.frustumCulled = false
  scene.add(quad)
  const target = new T.WebGLCubeRenderTarget(size, {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const camera = new T.CubeCamera(0.1, 10, target)
  camera.position.copy(position)
  camera.update(renderer, scene)
  const pmrem = new T.PMREMGenerator(renderer)
  const prefiltered = pmrem.fromCubemap(target.texture)
  pmrem.dispose()
  quad.geometry.dispose()
  material.dispose()
  return { cube: target, environment: prefiltered.texture, dispose: () => (target.dispose(), prefiltered.dispose()) }
}

const BAKE_VERT = /* glsl */ `
in vec3 position;
out vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }
`

export type BakeOptions = {
  width: number
  height: number
  /** Fragment body: defines `void bake(vec2 uv, out vec4 color)`; NOISE_GLSL is included. */
  shader: string
  uniforms?: Record<string, T.IUniform>
  outputs?: number
  anisotropy?: number
  colorSpaceSRGB?: Array<boolean>
  /** Wrap across the height (default clamp; the width always repeats). */
  wrapT?: T.Wrapping
}

/** Bake one or more RGBA8 textures with a fragment shader. Returns the textures (owned by the caller). */
export function bakeTextures(renderer: T.WebGLRenderer, options: BakeOptions): Array<T.Texture> {
  const count = options.outputs ?? 1
  const target = new T.WebGLRenderTarget(options.width, options.height, {
    count,
    type: T.UnsignedByteType,
    format: T.RGBAFormat,
    minFilter: T.LinearMipmapLinearFilter,
    magFilter: T.LinearFilter,
    generateMipmaps: true,
    depthBuffer: false,
    wrapS: T.RepeatWrapping,
    wrapT: options.wrapT ?? T.ClampToEdgeWrapping,
    anisotropy: options.anisotropy ?? 8,
  })
  const outs = Array.from({ length: count }, (_, i) => `layout(location = ${i}) out vec4 out${i};`).join('\n')
  const assign = Array.from({ length: count }, (_, i) => `out${i} = c[${i}];`).join('\n')
  const material = new T.RawShaderMaterial({
    glslVersion: T.GLSL3,
    vertexShader: BAKE_VERT,
    fragmentShader: /* glsl */ `
precision highp float;
in vec2 vUv;
${outs}
${NOISE_GLSL}
${options.shader}
void main() {
  vec4 c[${Math.max(count, 1)}];
  bake(vUv, c);
  ${assign}
}`,
    uniforms: options.uniforms ?? {},
    depthTest: false,
    depthWrite: false,
  })
  const scene = new T.Scene()
  const mesh = new T.Mesh(FULLSCREEN, material)
  mesh.frustumCulled = false
  scene.add(mesh)
  const previous = renderer.getRenderTarget()
  renderer.setRenderTarget(target)
  renderer.render(scene, new T.Camera())
  renderer.setRenderTarget(previous)
  material.dispose()
  const textures = target.textures
  textures.forEach((texture, i) => {
    texture.colorSpace = options.colorSpaceSRGB?.[i] ? T.SRGBColorSpace : T.NoColorSpace
    texture.anisotropy = options.anisotropy ?? 8
  })
  return textures
}

/**
 * A tileable 3D noise volume for the flame and smoke shaders (64³ RGBA8, about 1 MB), made once
 * on the CPU: four independent octaves of smooth value noise (lattice periods 4, 8 and 16 across
 * the tile, and a second period-4 field for warping), so a volume shader gets a whole fBm from one
 * texture fetch. About 50 ms on a laptop; nothing is downloaded.
 */
export function bakeNoise3D(_renderer: T.WebGLRenderer, size = 64): { texture: T.Texture; dispose: () => void } {
  const data = new Uint8Array(size * size * size * 4)
  let seed = 0x9e3779b9
  const random = () => {
    seed = (seed + 0x6d2b79f5) >>> 0
    let t = seed
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const periods = [4, 8, 16, 4]
  const smooth = new Float32Array(size)
  for (let channel = 0; channel < 4; channel++) {
    const p = periods[channel]
    const lattice = new Float32Array(p * p * p)
    for (let i = 0; i < lattice.length; i++) lattice[i] = random()
    const cell = size / p
    // Per-axis lattice index and smoothed fraction for every voxel coordinate.
    const index0 = new Int32Array(size)
    const index1 = new Int32Array(size)
    for (let i = 0; i < size; i++) {
      const x = i / cell
      const i0 = Math.floor(x)
      const f = x - i0
      index0[i] = i0 % p
      index1[i] = (i0 + 1) % p
      smooth[i] = f * f * f * (f * (f * 6 - 15) + 10)
    }
    const s = Array.from(smooth)
    for (let z = 0; z < size; z++) {
      const z0 = index0[z] * p * p
      const z1 = index1[z] * p * p
      const fz = s[z]
      for (let y = 0; y < size; y++) {
        const y0 = index0[y] * p
        const y1 = index1[y] * p
        const fy = s[y]
        const row = ((z * size + y) * size) * 4 + channel
        for (let x = 0; x < size; x++) {
          const x0 = index0[x]
          const x1 = index1[x]
          const fx = s[x]
          const a = lattice[z0 + y0 + x0] + (lattice[z0 + y0 + x1] - lattice[z0 + y0 + x0]) * fx
          const b = lattice[z0 + y1 + x0] + (lattice[z0 + y1 + x1] - lattice[z0 + y1 + x0]) * fx
          const c = lattice[z1 + y0 + x0] + (lattice[z1 + y0 + x1] - lattice[z1 + y0 + x0]) * fx
          const d = lattice[z1 + y1 + x0] + (lattice[z1 + y1 + x1] - lattice[z1 + y1 + x0]) * fx
          const ab = a + (b - a) * fy
          const cd = c + (d - c) * fy
          data[row + x * 4] = Math.round((ab + (cd - ab) * fz) * 255)
        }
      }
    }
  }
  const texture = new T.Data3DTexture(data, size, size, size)
  texture.format = T.RGBAFormat
  texture.type = T.UnsignedByteType
  texture.minFilter = T.LinearFilter
  texture.magFilter = T.LinearFilter
  texture.wrapS = T.RepeatWrapping
  texture.wrapT = T.RepeatWrapping
  texture.wrapR = T.RepeatWrapping
  texture.unpackAlignment = 1
  texture.needsUpdate = true
  return { texture, dispose: () => texture.dispose() }
}

/** Draw text and simple marks on a canvas for decals. */
export function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): T.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (ctx) draw(ctx)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.NoColorSpace
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  return texture
}
