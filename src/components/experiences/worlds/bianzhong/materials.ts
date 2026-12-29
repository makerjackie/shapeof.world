import * as T from 'three'
import { glints } from './foundry'
import type { Casting } from './load'
import backdrop from './backdrop.frag.glsl?raw'
import vertexShader from './metal.vert.glsl?raw'
import fragmentShader from './metal.frag.glsl?raw'

/** Four repeatable independent fields, sampled at different scales. Using
 * volume coordinates keeps the corrosion fixed to the flexing metal. */
function noise() {
  const n = 64, bytes = new Uint8Array(n**3*4)
  let seed = 1492
  for (let i=0; i<bytes.length; i++) {
    seed = Math.imul(1664525, seed)+1013904223|0
    bytes[i] = seed>>>24
  }
  const map = new T.Data3DTexture(bytes, n, n, n)
  map.wrapS = map.wrapT = map.wrapR = T.RepeatWrapping
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

export function bronze(casting: Casting) {
  const uniforms = {
    depthMap: { value: casting.depth }, inlayMap: { value: casting.wire },
    stone: { value: noise() }, woodToBell: { value: new T.Matrix4() },
    eye: { value: new T.Vector3() }, deflection: { value: new T.Vector2() },
    abrasive: { value:new T.Vector3() }, polish: { value: 0 }, ground: { value: 0 }, roundness: { value: 0 },
    aligning: { value:0 }, glints: { value:glints }, foundry: { value:0 }, hot: { value: 0 },
    study: { value: 0 }, side: { value: 0 }, impact: { value: new T.Vector4(0,0,0,10) },
  }
  const material = new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms })
  return { material, uniforms, dispose() { uniforms.stone.value.dispose(); material.dispose() } }
}

export function hall(casting: Casting, stone: T.Data3DTexture, forge: T.Vector3) {
  const uniforms = {
    room:{ value:casting.room }, veil:{ value:1 }, aspect:{ value:1 }, study:{ value:0 },
    workshop:{ value:casting.room }, stone:{ value:stone }, forge:{ value:forge },
    foundry:{ value:0 }, heat:{ value:0 }, air:{ value:0 },
  }
  const material = new T.ShaderMaterial({
    uniforms, depthWrite: false, depthTest: false,
    // Composite the defocused room between the wide set and the hero.
    // This avoids screen-door dithering on the way out of the casting.
    blending:T.CustomBlending, blendSrc:T.SrcAlphaFactor, blendDst:T.OneMinusSrcAlphaFactor,
    vertexShader: `
      varying vec2 screenPos;
      void main() {
        screenPos=uv;
        gl_Position=vec4(position.xy,.9999,1.);
      }`,
    fragmentShader: backdrop,
  })
  const mesh = new T.Mesh(new T.PlaneGeometry(2,2), material)
  mesh.frustumCulled = false
  mesh.renderOrder = 1
  return { mesh, uniforms, dispose() { mesh.geometry.dispose(); material.dispose() } }
}

