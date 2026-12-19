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
    wrapT: T.ClampToEdgeWrapping,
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
