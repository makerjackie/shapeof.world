import * as T from 'three'

// Some WebGL 2 implementations accept the shadow sampler but return black
// even for a fully lit surface. One pixel tests both sides of a known depth.
// The extra pass never touches the visible canvas or runs during playback.
function canCompareDepth(renderer: T.WebGLRenderer) {
  const depth = new T.DepthTexture(4, 4, T.UnsignedIntType)
  depth.compareFunction = T.LessEqualCompare
  depth.magFilter = depth.minFilter = T.LinearFilter
  const sky = new T.WebGLRenderTarget(4, 4, { depthTexture: depth })
  const pixel = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    uniforms: { sunDepth: { value: depth } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `
      uniform highp sampler2DShadow sunDepth;
      void main() {
        float nearLit = texture(sunDepth, vec3(.5, .5, .25));
        float farLit = texture(sunDepth, vec3(.5, .5, .75));
        gl_FragColor = vec4(nearLit, farLit, 0., 1.);
      }
    `,
  }))
  quad.frustumCulled = false
  const rgba = new Uint8Array(4)
  try {
    renderer.setRenderTarget(sky)
    const gl = renderer.getContext()
    if (!('clearBufferfv' in gl)) return false
    gl.clearBufferfv(gl.DEPTH, 0, [.5])
    renderer.setRenderTarget(pixel)
    renderer.render(quad, new T.Camera())
    renderer.readRenderTargetPixels(pixel, 0, 0, 1, 1, rgba)
    return rgba[0] > 240 && rgba[1] < 15
  } catch {
    // Pixel readback can be unavailable even when rendering is permitted.
    return false
  } finally {
    renderer.setRenderTarget(null)
    sky.dispose()
    pixel.dispose()
    quad.geometry.dispose()
    quad.material.dispose()
  }
}

// For a plain depth texture, integrate the comparisons over a two-texel
// square. The contributions of its outer edges vary continuously with the
// aircraft and the sun. Keep the change local to the airport's receivers.
const compareInShader = `
  #include <shadowmap_pars_fragment>
  #if defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_BASIC)
  float airportShadow(sampler2D depths, vec2 size, float strength, float bias, float radius, vec4 coord) {
    vec3 p = coord.xyz / coord.w;
    if (p.x < 0. || p.x > 1. || p.y < 0. || p.y > 1. || p.z > 1.) return 1.;
    vec2 t = p.xy * size;
    vec2 f = fract(t);
    vec3 wx = vec3(1. - f.x, 1., f.x);
    vec3 wy = vec3(1. - f.y, 1., f.y);
    float light = 0.;
    for (int i = 0; i < 3; ++i) {
      for (int j = 0; j < 3; ++j) {
        vec2 st = (floor(t) + vec2(float(i), float(j)) - .5) / size;
        light += wx[i] * wy[j] * step(p.z + bias, texture2D(depths, st).r);
      }
    }
    return mix(1., light * .25, strength);
  }
  #define getShadow airportShadow
  #endif
`

export function airportShadows(renderer: T.WebGLRenderer, scene: T.Scene) {
  const hardware = canCompareDepth(renderer)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = hardware ? T.PCFShadowMap : T.BasicShadowMap
  if (hardware) return
  const patch = (material: T.Material) => {
    const before = material.onBeforeCompile
    material.onBeforeCompile = (shader, renderer) => {
      before.call(material, shader, renderer)
      shader.fragmentShader = shader.fragmentShader.replace('#include <shadowmap_pars_fragment>', compareInShader)
    }
  }
  scene.traverse(node => {
    if (!(node instanceof T.Mesh) || !node.receiveShadow) return
    if (Array.isArray(node.material)) node.material.forEach(patch)
    else patch(node.material)
  })
}
