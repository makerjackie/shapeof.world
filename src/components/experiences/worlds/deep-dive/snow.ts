import * as T from 'three'
import { type Uniforms, water } from './water'

/** A seeded, three-dimensional column of suspended particles. The near ones are out of focus. */
export function snow(u: Uniforms) {
  let seed = 913
  const random = () => { seed = Math.imul(seed, 48271) + 1 | 0; return (seed >>> 0) / 4294967296 }
  const count = 10560
  const g = new T.BufferGeometry()
  const xyz = new Float32Array(count * 3), seedData = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    // More samples in the small volume swept by the forward and work lights.
    xyz.set(i < 7490 ? [24*random()-16, random()*14-7, 23*random()-7]
      : [6*random()-9.2, random()*14-7, 4.7*random()-2.15], i * 3)
    seedData.set([random(), random(), random()], i * 3)
  }
  g.setAttribute('position', new T.BufferAttribute(xyz, 3))
  g.setAttribute('seed', new T.BufferAttribute(seedData, 3))
  const mat = new T.ShaderMaterial({
    uniforms: u, transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    vertexShader: '#define PARTICLE_VERTEX\n' + water + /* glsl */`
      attribute vec3 seed;
      varying vec4 fleck;
      varying float focus, floc;
      varying vec2 fleckAxis;
      void main() {
        vec3 point = position;
        point.y = mod(point.y + uTravel*128. - uTime*(.026+.046*seed.z),14.) - 4.6;
        point.x += .102*sin(seed.x*11. + .4*uTime);
        float deep = smoothstep(1540.,3600.,uDepth);
        point.x -= deep*4.3*seed.z;
        point.z += .095*cos(seed.z*21. + .25*uTime);
        vec4 view = viewMatrix*vec4(point,1.);
        gl_Position = projectionMatrix * view;
        float d = -view.z;
        vec3 beam = spotlight(point);
        float inLight = smoothstep(.002,.68,beam.b);
        float size = (.005+.027*pow(seed.y,3.9))*(1.+.63*inLight+.64*deep-.35*uRocks);
        // Larger, loose aggregates register separately as the camera
        // passes through the edge of the beam. Most are still tiny grains.
        floc = uFlurry*smoothstep(.73,.98,seed.y);
        size *= 1.+.455*uFlurry+1.012*floc;
        float spin = 6.28*seed.x+uTime*(seed.y-.5)*1.5;
        fleckAxis = vec2(sin(spin),cos(spin));
        float width = size*uFrame.y/max(d, .5);
        focus = 1.-smoothstep(.7,5.,d);
        gl_PointSize = clamp(width*(.8+focus) + .8, 1.,52.);
        vec3 light = uDay*vec3(.9,1.,.95)*(.49+1.01*seed.z)*(1.-uLamp*.62) + beam*(4.5+1.94*uFlurry);
        float opacity = (.28+.53*seed.x+.25*inLight)*smoothstep(.06,1.42,width)*smoothstep(.25,1.32,d)*(1.-.88*focus);
        opacity *= 1.-.21*uFlurry*seed.z;
        opacity *= 1.-.41*floc*(1.-smoothstep(0.,.71,inLight));
        float below = smoothstep(.0,.08, uLine-(gl_Position.y/gl_Position.w*.5+.5));
        vec3 colour = sensor(light*toCamera(max(d,0.)));
        colour = mix(colour,colour.ggg*vec3(1.15,1.03,.88),uFlurry*(.316+.419*seed.x));
        fleck = vec4(min(vec3(1.),sqrt(max(vec3(0.),colour))*.92),opacity*below*(1.-.96*uMacro)*(1.-uCompare)*(1.-.5*uRocks));
      }`,
    fragmentShader: /* glsl */`
      varying vec4 fleck;
      varying float focus, floc;
      varying vec2 fleckAxis;
      void main() {
        vec2 q = gl_PointCoord*2.-1.;
        float r = dot(q,q)+pow(abs(dot(fleckAxis,q)),2.)*1.74*(1.-focus);
        if (floc>.013) {
          vec2 v = vec2(dot(q,fleckAxis),dot(q,vec2(-fleckAxis.y,fleckAxis.x)));
          float curl = .39*cos(12.*v.x+4.*v.y)+.54*sin(7.*v.y-3.*v.x)+.23*cos(29.*(v.x+v.y));
          r = max(.0,r+floc*(.175*curl+.13*sin(v.x*8.3+.46*v.y))*(1.-focus));
        }
        float a = mix(exp(-r*3.3),.66*(1.-smoothstep(.31,1.,r)),focus);
        gl_FragColor = vec4(fleck.rgb,a*fleck.a);
      }`,
  })
  const cloud = new T.Points(g, mat)
  cloud.frustumCulled = false; cloud.renderOrder = 2
  return cloud
}
