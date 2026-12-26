/** The launcher carried 29 deck nozzles. These open at liftoff, separately
 * from the earlier deluge down in the flame trench. The positions round
 * the deck and the individual spray patterns are illustrative. */
import * as T from 'three'
import { dice, vec } from './math'
import { release } from './ascent'

export const deckPorts = [
  ...[-1, 1].flatMap(sign => Array.from({ length: 8 }, (_, i) => ({
    port: vec(sign * 7.9, 0, (i - 3.5) * 1.62), dir: vec(sign, 0, 0),
  }))),
  ...[-1, 1].flatMap(sign => {
    const count = sign < 0 ? 6 : 7
    return Array.from({ length: count }, (_, i) => ({
      port: vec((i + .5 - count / 2) * 1.86, 0, sign * 7.9), dir: vec(0, 0, sign),
    }))
  }),
]

/** Small, time-addressed strands of water, projected along their velocity.
 * Near each port they coincide, then fan into spray and hit the deck. */
export function deluge(deck: number, light: boolean) {
  const g = new T.InstancedBufferGeometry(), roll = dice(74)
  g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1,-1,0, -1,1,0, 1,1,0, 1,-1,0]), 3))
  g.setIndex([0,1,2,0,2,3])
  const source: number[] = [], vector: number[] = []
  const trench = [-1, 1].flatMap(sign => Array.from({ length: 13 }, (_, i) => ({
    port: vec(sign * 7.22, -7.8, (i - 6) * 5.13), dir: vec(-sign, 0, 0),
  })))
  for (const { port, dir } of [...deckPorts, ...trench]) {
    const count = port.y < 0 ? (light ? 34 : 73) : (light ? 74 : 171)
    for (let i = 0; i < count; i++) {
      const speed = 6.84 + roll() * 5.38, cross = (roll() - .5) * 3.17
      source.push(port.x + dir.x * .31, deck + .56 + port.y, port.z + dir.z * .31, roll())
      vector.push(dir.x * speed - cross * dir.z, 1.13 + 1.57 * roll(), dir.z * speed + cross * dir.x, roll())
    }
  }
  g.instanceCount = source.length / 4
  g.setAttribute('aFrom', new T.InstancedBufferAttribute(Float32Array.from(source), 4))
  g.setAttribute('aInitial', new T.InstancedBufferAttribute(Float32Array.from(vector), 4))
  const mat = new T.ShaderMaterial({
    transparent: true, side: T.DoubleSide, depthWrite: false,
    uniforms: { uT: { value: 0 }, uDeck: { value: deck } },
    vertexShader: /* glsl */`
      uniform float uT, uDeck;
      attribute vec4 aFrom, aInitial;
      varying vec2 vUv;
      varying float vAlpha, vWarm;
      void main(){
        float early = step(aFrom.y,uDeck);
        float clock = uT+early*10.;
        float t = fract(aFrom.w+clock*1.36)/1.36;
        vec3 center = aFrom.xyz+aInitial.xyz*t-vec3(0.,4.905*t*t,0.);
        vec3 velocity = aInitial.xyz-vec3(0.,9.81*t,0.);
        vec3 side = normalize(cross(velocity,cameraPosition-center));
        vec3 p = center+velocity*position.x*(.022-.017*t)+side*position.y*(.012+.055*t);
        vAlpha = (.146-.092*t)*smoothstep(0.,.08,clock-t)*smoothstep(.0,.11,center.y-uDeck+early*9.);
        vUv=position.xy;
        vWarm=(.71+.44*aInitial.w)*smoothstep(-6.,-3.,uT)*(1.-smoothstep(2.,6.,uT));
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      varying float vAlpha, vWarm;
      void main(){
        float a=vAlpha*(1.-smoothstep(.06,1.,dot(vUv,vUv)));
        gl_FragColor=vec4(vec3(.38,.47,.52)+vec3(.95,.43,.13)*vWarm,a);
      }`,
  })
  const mesh = new T.Mesh(g, mat)
  mesh.frustumCulled = false
  // Draw the far-side spray before the transparent exhaust volume.
  mesh.renderOrder = -1
  return {
    mesh,
    at(t: number) {
      mesh.visible = t >= -10 && t < release + 30
      mat.uniforms.uT.value = t - release
    },
    dispose() { mat.dispose() },
  }
}
