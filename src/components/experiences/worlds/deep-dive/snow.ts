import * as T from 'three'
import { type Uniforms, water } from './water'

/** A seeded, three-dimensional column of suspended particles. The near ones are out of focus. */
export function snow(u: Uniforms) {
  let seed = 913
  const random = () => { seed = Math.imul(seed, 48271) + 1 | 0; return (seed >>> 0) / 4294967296 }
  const count = 7490
  const g = new T.BufferGeometry()
  const xyz = new Float32Array(count * 3), seedData = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    xyz.set([24*random()-16, random()*14-7, 23*random()-7], i * 3)
    seedData.set([random(), random(), random()], i * 3)
  }
  g.setAttribute('position', new T.BufferAttribute(xyz, 3))
  g.setAttribute('seed', new T.BufferAttribute(seedData, 3))
  const mat = new T.ShaderMaterial({
    uniforms: u, transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    vertexShader: '#define PARTICLE_VERTEX\n' + water + /* glsl */`
      attribute vec3 seed;
      varying vec4 fleck;
      varying float focus;
      void main() {
        vec3 point = position;
        point.y = mod(point.y + uTravel*30. - uTime*(.022+.039*seed.z),14.) - 4.6;
        point.x += .102*sin(seed.x*11. + .4*uTime);
        point.z += .095*cos(seed.z*21. + .25*uTime);
        vec4 view = viewMatrix*vec4(point,1.);
        gl_Position = projectionMatrix * view;
        float d = -view.z;
        float size = .004+.024*pow(seed.y,4.);
        float width = size*uFrame.y/max(d, .5);
        focus = 1.-smoothstep(.7,5.,d);
        gl_PointSize = clamp(width*(.8+focus) + .8, 1.,52.);
        vec3 light = uDay*vec3(.9,1.,.95)*(.49+1.01*seed.z) + spotlight(point)*12.;
        float opacity = (.33+.63*seed.x)*smoothstep(.06,1.01,width)*smoothstep(.25,1.32,d)*(1.-.88*focus);
        float below = smoothstep(.0,.08, uLine-(gl_Position.y/gl_Position.w*.5+.5));
        fleck = vec4(min(vec3(1.),sqrt(max(vec3(0.),sensor(light*toCamera(max(d,0.)))))*.92),opacity*below);
      }`,
    fragmentShader: /* glsl */`
      varying vec4 fleck;
      varying float focus;
      void main() {
        vec2 q = gl_PointCoord*2.-1.;
        float r = dot(q,q);
        float a = mix(exp(-r*3.3),.66*(1.-smoothstep(.31,1.,r)),focus);
        gl_FragColor = vec4(fleck.rgb,a*fleck.a);
      }`,
  })
  const cloud = new T.Points(g, mat)
  cloud.frustumCulled = false; cloud.renderOrder = 2
  return cloud
}
