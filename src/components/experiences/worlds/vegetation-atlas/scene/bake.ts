/** Draws each plant once into two pictures, one lit by the sun and one by the sky, so a whole forest costs one quad per tree. */
import * as THREE from 'three'
import { LEAF, WOOD, type Plant } from './trees'

type Paint = { dark: readonly number[]; light: readonly number[]; through: readonly number[]; flower?: readonly number[] }

const place = /* glsl */`
  uniform vec4 uFrame; // half width, height, depth, tilt towards the viewer
  vec4 flatten(vec3 p) { float s = sin(uFrame.w), c = cos(uFrame.w); p = vec3(p.x, p.y * c - p.z * s + s * uFrame.x * .93, p.y * s + p.z * c); return vec4(p.x / uFrame.x, p.y / uFrame.y * 2. - 1., -p.z / uFrame.z, 1.); }
`
const leafVertex = /* glsl */`
  attribute vec3 iAt, iNormal, iAlong; attribute vec2 iSize, iLight, iLook;
  varying vec2 vUv, vLight, vLook; varying vec3 vNormal2;
  ${place}
  void main() {
    vUv = position.xy * 2.; vLight = iLight; vLook = iLook; vNormal2 = iNormal;
    gl_Position = flatten(iAt + iAlong * position.x * iSize.x + cross(iNormal, iAlong) * position.y * iSize.y);
  }`
const leafFragment = /* glsl */`
  varying vec2 vUv, vLight, vLook; varying vec3 vNormal2;
  uniform vec3 uSun, uDark, uLight, uThrough, uFlower; uniform float uSky; uniform vec4 uFrame;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    float seed = vLook.x * 91.7, shape = -1.;
    if (vLook.y < .5) { // a few leaves on one quad
      for (int i = 0; i < 8; i++) {
        float f = float(i), a = f * 1.7 + seed; vec2 c = vec2(hash(vec2(seed, f)) - .5, hash(vec2(f, seed)) - .5) * 1.5, q = vUv - c;
        q = mat2(cos(a), sin(a), -sin(a), cos(a)) * q;
        shape = max(shape, 1. - length(q / vec2(.36, .23)));
      }
    } else if (vLook.y < 1.5) { // needles along a twig
      float edge = (1. - vUv.x * vUv.x * .8) * (.62 + .38 * hash(vec2(floor(vUv.x * 7. + seed), seed)));
      shape = edge - abs(vUv.y);
    } else if (vLook.y < 2.5) { // a tuft of long needles
      float a = atan(vUv.y, vUv.x); shape = (.5 + .5 * hash(vec2(floor(a * 3.2), seed))) - length(vUv);
    } else shape = 1. - length(vUv);
    if (shape < 0.) discard;
    vec3 n = normalize(vNormal2), albedo = mix(uDark, uLight, vLook.x), glow = uThrough * (.7 + .5 * vLook.x);
    if (vLook.y > 2.5 && vLook.y < 3.5) { albedo = mix(uFlower * vec3(1., .82, .35), uFlower, step(.1, vLook.x)); glow = albedo; }
    float face = dot(n, uSun), same = face * dot(n, vec3(0., sin(uFrame.w), cos(uFrame.w)));
    vec3 sun = (same > 0. ? albedo : glow) * (abs(face) * .9 + .1) * vLight.x;
    vec3 sky = albedo * (.3 + .7 * abs(n.y)) * vLight.y;
    gl_FragColor = vec4(uSky > .5 ? sky : sun, 1.);
  }`
const woodVertex = /* glsl */`
  attribute vec3 iNormal, iColour; attribute vec2 iLight; varying vec3 vNormal2, vColour, vAt; varying vec2 vLight;
  ${place}
  void main() { vNormal2 = iNormal; vColour = iColour; vLight = iLight; vAt = position; gl_Position = flatten(position); }`
const woodFragment = /* glsl */`
  varying vec3 vNormal2, vColour, vAt; varying vec2 vLight; uniform vec3 uSun; uniform float uSky;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    vec3 n = normalize(vNormal2), c = vColour;
    // Dark scars across the pale birches, furrows down the others.
    if (c.r > .3) { float turn = atan(n.z, n.x) * 1.3; c *= mix(1., .42, step(.91, hash(floor(vec2(turn * .8 + hash(vec2(floor(vAt.y * 21.), 3.)) * 3., vAt.y * 21.))))) * (.82 + .3 * hash(floor(vec2(turn * 1.7, vAt.y * 6.)))); }
    else c *= .75 + .5 * hash(floor(vec2(atan(n.z, n.x) * 4., vAt.y * 2.)));
    gl_FragColor = vec4(c * (uSky > .5 ? (.45 + .35 * n.y) * vLight.y : max(0., dot(n, uSun)) * vLight.x), 1.);
  }`

function attribute(geometry: THREE.BufferGeometry, name: string, buffer: THREE.InterleavedBuffer, size: number, at: number) {
  geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, size, at))
}
function leafGeometry(plant: Plant) {
  const geometry = new THREE.InstancedBufferGeometry(), data = new THREE.InstancedInterleavedBuffer(new Float32Array(plant.leaves), LEAF)
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); geometry.setIndex([0, 1, 2, 0, 2, 3])
  attribute(geometry, 'iAt', data, 3, 0); attribute(geometry, 'iNormal', data, 3, 3); attribute(geometry, 'iAlong', data, 3, 6)
  attribute(geometry, 'iSize', data, 2, 9); attribute(geometry, 'iLight', data, 2, 11); attribute(geometry, 'iLook', data, 2, 13)
  geometry.instanceCount = plant.leaves.length / LEAF
  return geometry
}
function woodGeometry(plant: Plant) {
  const geometry = new THREE.BufferGeometry(), data = new THREE.InterleavedBuffer(new Float32Array(plant.wood), WOOD)
  attribute(geometry, 'position', data, 3, 0); attribute(geometry, 'iNormal', data, 3, 3); attribute(geometry, 'iColour', data, 3, 6); attribute(geometry, 'iLight', data, 2, 9)
  return geometry
}

export class Album {
  readonly sun: THREE.WebGLRenderTarget
  readonly sky: THREE.WebGLRenderTarget
  private readonly tile: THREE.WebGLRenderTarget
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.Camera()
  private readonly leaf: THREE.ShaderMaterial
  private readonly bark: THREE.ShaderMaterial
  private readonly copy: THREE.ShaderMaterial
  private readonly quad: THREE.Mesh

  constructor(private readonly renderer: THREE.WebGLRenderer, readonly columns: number, readonly rows: number, readonly w: number, readonly h: number, sun: readonly number[]) {
    const target = () => new THREE.WebGLRenderTarget(columns * w, rows * h, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 })
    this.sun = target(); this.sky = target()
    this.tile = new THREE.WebGLRenderTarget(w * 2, h * 2, { samples: 4 })
    const shared = { uFrame: { value: new THREE.Vector4() }, uSun: { value: new THREE.Vector3(...sun as [number, number, number]) }, uSky: { value: 0 } }
    this.leaf = new THREE.ShaderMaterial({ vertexShader: leafVertex, fragmentShader: leafFragment, side: THREE.DoubleSide, uniforms: { ...shared, uDark: { value: new THREE.Color() }, uLight: { value: new THREE.Color() }, uThrough: { value: new THREE.Color() }, uFlower: { value: new THREE.Color(1, 1, 1) } } })
    this.bark = new THREE.ShaderMaterial({ vertexShader: woodVertex, fragmentShader: woodFragment, side: THREE.DoubleSide, uniforms: shared })
    // Colour is spread under the clear part of each picture, so the edges of leaves never turn dark.
    this.copy = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, uniforms: { uTile: { value: this.tile.texture }, uFill: { value: new THREE.Color() }, uGain: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: 'varying vec2 vUv; uniform sampler2D uTile; uniform vec3 uFill; void main() { vec4 c = texture2D(uTile, vUv); gl_FragColor = vec4(sqrt(c.a > .02 ? c.rgb / c.a : uFill), c.a); }',
    })
    this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), this.copy)
    this.quad.frustumCulled = false
  }

  add(plant: Plant, column: number, row: number, paint: Paint, tilt = 0) {
    const { renderer, scene, camera, leaf, bark, tile, w, h } = this, before = renderer.getRenderTarget(), auto = renderer.autoClear
    leaf.uniforms.uFrame.value.set(plant.half ?? plant.frame / 3, plant.frame * (tilt ? 1.12 : 1), Math.max(plant.frame, 4), tilt)
    leaf.uniforms.uDark.value.setRGB(...paint.dark as [number, number, number]); leaf.uniforms.uLight.value.setRGB(...paint.light as [number, number, number]); leaf.uniforms.uThrough.value.setRGB(...paint.through as [number, number, number])
    if (paint.flower) leaf.uniforms.uFlower.value.setRGB(...paint.flower as [number, number, number])
    const leaves = new THREE.Mesh(leafGeometry(plant), leaf), wood = new THREE.Mesh(woodGeometry(plant), bark)
    leaves.frustumCulled = wood.frustumCulled = false
    renderer.autoClear = false
    for (const [target, sky] of [[this.sun, 0], [this.sky, 1]] as const) {
      leaf.uniforms.uSky.value = bark.uniforms.uSky.value = sky
      scene.clear(); scene.add(wood, leaves)
      renderer.setRenderTarget(tile); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, camera)
      const fill = this.copy.uniforms.uFill.value as THREE.Color
      fill.setRGB(...paint.light as [number, number, number]).multiplyScalar(sky ? .25 : .35)
      scene.clear(); scene.add(this.quad)
      target.viewport.set(column * w, row * h, w, h); target.scissor.copy(target.viewport); target.scissorTest = true
      renderer.setRenderTarget(target); renderer.render(scene, camera)
    }
    scene.clear(); leaves.geometry.dispose(); wood.geometry.dispose()
    renderer.setRenderTarget(before); renderer.autoClear = auto
  }

  /** Frees what was only needed for drawing. */
  finish() { this.tile.dispose(); this.leaf.dispose(); this.bark.dispose(); this.copy.dispose(); this.quad.geometry.dispose() }
  dispose() { this.sun.dispose(); this.sky.dispose() }
}
