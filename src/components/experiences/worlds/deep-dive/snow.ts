import * as T from 'three'
import { sequence } from './organic'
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

/** Larger aggregates live in a repeatable block of water around the lens.
 * Wrap at the hidden faces of the block. Within it their world positions stay
 * fixed as the lens passes them. The closest ones drop out of focus. */
export function flocs(u:Uniforms) {
  const count=4850
  const g=new T.BufferGeometry()
  const data=new Float32Array(count*3)
  const rand=sequence(1681)
  for(let i=0;i<data.length;i++) data[i]=rand()
  g.setAttribute('position',new T.BufferAttribute(data,3))
  const material=new T.ShaderMaterial({
    uniforms:u, transparent:true, depthWrite:false,
    vertexShader:'#define PARTICLE_VERTEX\n'+water+/* glsl */`
      varying vec4 vFloc;
      varying vec3 axis;
      // Look for the part of the illuminated water behind this floc that
      // silhouettes the translucent clumps. The two work lights overlap.
      float backlight(vec3 ray,float s) {
        vec3 v=lampHead*vec3(1.,1.,s)-cameraPosition;
        vec3 l=floodDirection(s);
        float a=dot(ray,l), d=dot(ray,v);
        float along=clamp((a*d-dot(v,l))/max(.001,1.-a*a),1.,19.);
        vec3 offset=v+along*l-ray*(d+a*along);
        return exp(-.058*along-dot(offset,offset)/sq(.61+.396*along));
      }
      void main() {
        vec3 span=vec3(26.,22.,26.);
        vec3 center=cameraPosition+normalize(uRay)*7.6;
        float sortKey=fract(47.3*position.x+134.2*position.z);
        float a=6.283*fract(dot(position,vec3(207.93,113.74,289.42)))+uTime*(sortKey-.52)*1.34;
        vec3 drift=vec3(.14*sin(a),uTravel*104.-uTime*(.041+.064*sortKey),.093*cos(a));
        vec3 r=fract(position+(drift-center)/span+.5)-.5;
        vec3 p=center+span*r;
        vec4 eye=viewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        float d=-eye.z;
        float fringe=max(max(abs(r.x),abs(r.y)),abs(r.z));
        float fade=(1.-smoothstep(.36,.49,fringe))*smoothstep(.67,2.07,d);
        vec3 rd=normalize(p-cameraPosition);
        float haze=backlight(rd,1.)+backlight(rd,-1.);
        float size=.011+.202*pow(sortKey,4.27);
        float width=size*uFrame.y/max(1.,d);
        float blur=1.-smoothstep(1.1,5.8,d);
        gl_PointSize=clamp(width*(1.24+blur),2.,max(24.,uFrame.y*.061));
        float lit=.056+1.04*haze+.56*min(1.,spotlight(p).b);
        float alpha=fade*lit*sqrt(uFlurry)*(.54+.576*position.x)*(1.-.71*blur);
        vFloc=vec4(alpha,blur,position.z*81.,sortKey);
        axis=vec3(cos(a),sin(a),smoothstep(4.,19.,gl_PointSize));
      }`,
    fragmentShader:water+/* glsl */`
      varying vec4 vFloc;
      varying vec3 axis;
      void main(){
        vec2 q=gl_PointCoord*2.-1.;
        float r=dot(q,q);
        if(r>1.||vFloc.x<.002) discard;
        vec2 v=vec2(dot(q,axis.xy),dot(q,vec2(-axis.y,axis.x)));
        float blur=vFloc.y;
        float detail=axis.z*(1.-blur);
        vec2 coord=vec2(vFloc.z,3.14*vFloc.z);
        float fibre=fBm(v*vec2(6.,11.1)+coord);
        v.y+=detail*(.14*sin(v.x*6.+coord.y)+.28*(fibre-.5));
        float rag=exp(-4.7*sq(v.x)-(12.+11.*cos(coord.x))*sq(v.y));
        vec2 branch=v-vec2(.29*cos(coord.x),.288*sin(coord.y));
        float core=.86*rag+.92*exp(-23.*dot(branch,branch));
        float flakes=core*(.133+1.35*smoothstep(.278,.726,fibre));
        flakes+=.805*smoothstep(.46,.717,fibre)*exp(-3.2*r);
        float opacity=mix(exp(-3.8*r),flakes*(1.+.52*detail),detail)*(1.-smoothstep(.69,1.,r));
        vec3 colour=mix(vec3(.677,.814,.841),vec3(1.,.952,.819),vFloc.w);
        gl_FragColor=vec4(colour,1.-exp(-1.06*opacity*vFloc.x));
      }`,
  })
  const particles=new T.Points(g,material)
  particles.frustumCulled=false
  particles.renderOrder=3
  return particles
}
