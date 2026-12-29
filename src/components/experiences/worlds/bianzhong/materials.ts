import * as T from 'three'
import type { Casting } from './load'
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
    study: { value: 0 }, side: { value: 0 }, impact: { value: new T.Vector4(0,0,0,10) },
  }
  const material = new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms })
  return { material, uniforms, dispose() { uniforms.stone.value.dispose(); material.dispose() } }
}

export function hall(casting: Casting) {
  const uniforms = { room: { value: casting.room }, aspect: { value: 1 }, study: { value: 0 } }
  const material = new T.ShaderMaterial({
    uniforms, depthWrite: false, depthTest: false,
    vertexShader: `
      varying vec2 screenPos;
      void main() {
        screenPos=uv;
        gl_Position=vec4(position.xy,.9999,1.);
      }`,
    fragmentShader: `
      uniform sampler2D room;
      uniform float aspect, study;
      varying vec2 screenPos;
      void main() {
        vec2 st=screenPos;
        vec2 crop=min(vec2(1.),vec2(aspect/1.6,1.6/aspect));
        vec2 focus=vec2(mix(.80,.5,crop.x),.50);
        vec2 q=(st-.5)*crop*(1.-.166*study)+focus+vec2(-.038,.074)*study;
        vec3 color=texture2D(room,clamp(q,.001,.999)).rgb;
        float edge=dot(st-.5,st-.5);
        float shade=mix(smoothstep(.65,.93,st.y),1.-smoothstep(.14,.56,st.x),step(.91,aspect));
        color*=1.-.69*edge-.42*shade;
        color*=.88-.25*study;
        gl_FragColor=vec4(color,1.);
      }`,
  })
  const mesh = new T.Mesh(new T.PlaneGeometry(2,2), material)
  mesh.frustumCulled = false
  mesh.renderOrder = -10
  return { mesh, uniforms, dispose() { mesh.geometry.dispose(); material.dispose() } }
}

