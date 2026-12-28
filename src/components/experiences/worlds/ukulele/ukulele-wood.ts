/**
 * Wood, drawn once by the graphics card at start-up, so the world ships no image files. The two halves of a
 * ukulele's top are cut from one board and opened like a book, which is why the figure mirrors at the middle.
 */
import * as THREE from 'three'

export type WoodSpec = {
  /** Millimetres covered: across the grain, along the grain. */
  size: readonly [number, number]
  /** Lower left corner in millimetres, with 0 across at the centre line. */
  from: readonly [number, number]
  px: readonly [number, number]
  dark: number
  mid: number
  light: number
  mirror?: boolean
  /** Strength of the bands that shimmer across the grain. */
  curl?: number
  /** Bigger is a finer grain. */
  grain?: number
  seed?: number
  /** Strength of the short dark pores, 1 for the bare wood close up. */
  pores?: number
}

const NOISE = `
  float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= .5; } return v; }
`
const WOOD = `
  uniform vec2 size, from; uniform vec3 dark, mid, light; uniform float mirror, curl, grain, seed, pores; varying vec2 vUv;
  ${NOISE}
  // x: colour 0..1, y: fine dark lines, z: pores, w: shimmer
  vec4 wood(vec2 p){
    if (mirror > .5) p.x = abs(p.x);
    p += seed * vec2(37., 211.);
    float bend = 26. * (fbm(p * vec2(.011, .0042)) - .5) + 7. * (noise(p * vec2(.03, .011)) - .5);
    float ring = (p.x + bend) * grain;
    float broad = fbm(vec2(ring * .105, p.y * .0021));
    float streak = fbm(vec2(ring * .55, p.y * .006 + 9.));
    float line = noise(vec2(ring * 2.3, p.y * .012)) * .6 + noise(vec2(ring * 5.1, p.y * .03 + 4.)) * .4;
    float pore = smoothstep(.70, .92, noise(vec2(p.x * 7. + bend * 2., p.y * .33))) * smoothstep(.35, .7, streak) * pores;
    float wave = p.y * .36 + 5. * fbm(p * vec2(.035, .012)) + p.x * .05;
    float shim = sin(wave + 1.4 * sin(wave * .37)) * smoothstep(.36, .66, fbm(p * vec2(.022, .013) + 5.));
    return vec4(clamp((broad - .28) * 1.75 + (streak - .5) * .55, 0., 1.), smoothstep(.45, .92, line), pore, shim);
  }
`
const COLOUR = `${WOOD}
  void main(){
    vec4 w = wood(from + vUv * size);
    vec3 c = w.x < .5 ? mix(dark, mid, w.x * 2.) : mix(mid, light, w.x * 2. - 1.);
    c *= 1. - .34 * w.y;
    c *= 1. - .42 * w.z;
    c *= 1. + curl * w.w;
    gl_FragColor = vec4(c, 1.);
  }`
const HEIGHT = `${WOOD}
  void main(){
    vec4 w = wood(from + vUv * size);
    float h = .72 - .16 * w.y - .5 * w.z + .22 * curl * w.w;
    gl_FragColor = vec4(vec3(h), 1.);
  }`

export type Wood = { map: THREE.Texture; bump: THREE.Texture; dispose: () => void }

export function makeWood(renderer: THREE.WebGLRenderer, spec: WoodSpec): Wood {
  const [w, h] = spec.px
  const uniforms = {
    size: { value: new THREE.Vector2(...spec.size) },
    from: { value: new THREE.Vector2(...spec.from) },
    dark: { value: new THREE.Color(spec.dark) },
    mid: { value: new THREE.Color(spec.mid) },
    light: { value: new THREE.Color(spec.light) },
    mirror: { value: spec.mirror ? 1 : 0 },
    curl: { value: spec.curl ?? 0 },
    grain: { value: spec.grain ?? 1 },
    seed: { value: spec.seed ?? 1 },
    pores: { value: spec.pores ?? 1 },
  }
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  quad.frustumCulled = false
  const scene = new THREE.Scene()
  scene.add(quad)
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const before = renderer.getRenderTarget()
  const draw = (fragmentShader: string, colorSpace: THREE.ColorSpace) => {
    const target = new THREE.WebGLRenderTarget(w, h, {
      depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
      wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.MirroredRepeatWrapping, anisotropy: 8, colorSpace,
    })
    const material = new THREE.ShaderMaterial({
      uniforms, fragmentShader, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    })
    quad.material = material
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    material.dispose()
    return target
  }
  const colour = draw(COLOUR, THREE.SRGBColorSpace)
  const height = draw(HEIGHT, THREE.NoColorSpace)
  renderer.setRenderTarget(before)
  quad.geometry.dispose()
  return { map: colour.texture, bump: height.texture, dispose: () => { colour.dispose(); height.dispose() } }
}
