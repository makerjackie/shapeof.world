import * as T from 'three'
import { randomSequence, type MeshSource } from './load'
import { finish, type Uniforms } from './finish'
import { lamps, rubble, TURN } from './cut'
import { part } from './drive'
import { fracture, type Seam } from './fracture'

function diaphragm(geometry: T.BufferGeometry, time: T.IUniform, shared: Uniforms) {
  return new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      uniforms: { time, grain: shared.grain },
      side: T.DoubleSide,
      vertexShader: `
      uniform float time;
      attribute vec4 center,phase;
      attribute float incline;
      varying vec3 uvw,rock;
      varying float altitude;
      varying float noise,age,open;
      mat2 rotation(float r){return mat2(cos(r),sin(r),-sin(r),cos(r));}
      void main(){
        age=max(0.,time-phase.x);
        noise=phase.z;
        open=smoothstep(.022+phase.x*.265,phase.x,time);
        float shrink=1.-open*.009-.187*smoothstep(.014,.46,age);
        float fall=min(age,phase.w);
        float bounce=clamp(age-phase.w,0.,center.w);
        // Move forwards during free fall, skid to a halt on the second
        // touch. Turn over the front face and settle flat onto the cradle.
        float travel=fall+.44*bounce*(1.-.5*bounce/center.w);
        float spin=fall/phase.w;
        float tilt=(phase.y<.29?-1.5708:phase.y>.76?-7.854:4.71239)*spin;
        tilt+=.93*bounce*(1.-bounce/center.w);
        vec3 p=position-center.xyz;
        p.yz*=shrink;
        p.yz=rotation(spin*(noise-.49)*11.74)*p.yz;
        p.xy=rotation(tilt)*p.xy;
        p.xz=rotation(travel*(phase.y-.43)*3.67)*p.xz;
        p.yz=rotation(incline*smoothstep(.51,1.,spin))*p.yz;
        rock=p;
        p+=center.xyz;
        p.x+=travel*(.494+1.84*phase.y)+open*.113*noise;
        p.y+=fall*(.3+phase.y-4.905*fall)+4.905*bounce*(center.w-bounce);
        p.z+=(noise-.5)*travel*1.46;
        altitude=p.y;
        uvw=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
      fragmentShader: `
      uniform sampler2D grain;
      uniform float time;
      varying vec3 uvw,rock;
      varying float altitude;
      varying float noise,age,open;
      void main(){
        vec3 flatNormal=normalize(cross(dFdx(rock),dFdy(rock)));
        vec3 n=normalize(mix(vec3(1.,0.,0.),flatNormal,smoothstep(.37,1.,open)));
        // Select the projection in the original stone frame, before spin.
        vec3 f=abs(cross(dFdx(uvw),dFdy(uvw)));
        vec2 grainUV=uvw.yz;
        if(f.x<max(f.y,f.z))grainUV=f.y>f.z?uvw.xz:uvw.yx;
        vec4 a=texture2D(grain,grainUV*.39);
        vec4 b=texture2D(grain,grainUV*.084);
        vec4 grit=texture2D(grain,grainUV*.783+a.ba*.017);
        float h=texture2D(grain,vec2(grainUV.y*.093,grainUV.x*.19+b.g*.026)).g;
        float facing=.45+.581*max(0.,dot(normalize(n+a.bga*.33-.17),vec3(.641,.72,.37)));
        float weather=clamp(.216+.516*b.g+.55*h+.344*a.r+.129*b.r,.28,1.39);
        float light=1.14-.436*smoothstep(1.71,3.38,length(uvw.zy+vec2(.27,-.45)));
        vec3 base=mix(vec3(.359,.294,.237),vec3(.592,.471,.349),smoothstep(.42,.86,h*.34+b.g));
        vec3 c=base*weather*light*facing;
        float pores=smoothstep(.68,.872,grit.g+.236*a.r);
        c*=.914+.311*(grit.r-.5)+.577*(a.g-.5)-.327*pores;
        c*=1.+open*(noise-.58)*.36;
        c+=vec3(1.,.623,.294)*.187*open*(1.-n.x);
        // Radial hairline fractures race out from the first contact. Light
        // catches the innermost lips just before the individual slabs fall.
        vec2 p=uvw.yz-vec2(.28,-.4);
        float r=length(p);
        float crease=atan(p.x,p.y)+.076*(b.g-.5)+.147*(a.g-.5)+.047*(grit.g-.5);
        float trace=abs(sin(crease*4.5+.66*sin(crease*2.+.44)+.21));
        float branch=abs(sin(crease*9.5+.32*sin(r*3.)+h*2.64));
        float lengthen=smoothstep(.061,.668,time-.19*r);
        float crack=min(trace,.048+branch);
        float wake=lengthen*(1.-smoothstep(.06,.42,age));
        float opening=(1.-smoothstep(.016,.066+open*.023,crack*r))*wake;
        c*=1.-.95*opening;
        float lightBehind=opening*(1.-smoothstep(.006,.034,trace*r))*smoothstep(.453,1.084,time-r*.093);
        c+=vec3(1.39,.91,.446)*(lightBehind+.361*opening*open);
        c+=vec3(1.,.663,.281)*wake*.147*exp(-.764*r*r);
        c*=.39+.61*smoothstep(-3.71,-2.231,altitude);
        c*=1.-.381*open*(1.-smoothstep(-.18,.08,rock.y))*(1.-smoothstep(-2.75,-1.85,altitude));
        gl_FragColor=vec4(c,1.);
      }`,
    }),
  )
}

// The grit and suspended fines start on the same fractures as the big
// pieces. Only a single clock uniform changes, even when dragging backwards.
function debris(seams: Seam[], time: T.IUniform, grain: T.IUniform, dust: boolean) {
  const rnd = randomSequence(dust ? 751 : 2117)
  const count = dust ? 291 : 3184
  const source = dust ? new T.PlaneGeometry(1, 1) : new T.OctahedronGeometry(1)
  const geo = new T.InstancedBufferGeometry()
  geo.index = source.index
  for (const attr of ['position', 'normal']) geo.setAttribute(attr, source.attributes[attr])
  geo.instanceCount = count
  const origins = new Float32Array(count * 3)
  const seeds = new Uint8Array(count * 4)
  for (let i = 0; i < count; i++) {
    const p = seams[Math.floor(rnd() * seams.length)]
    const ground = dust && i < 79
    const y = ground ? -3.474 + rnd() * 0.297 : p.y
    const birth = p.start + (ground ? Math.sqrt((p.y + 3.6) / 4.905) : rnd() * 0.341 - 0.196)
    origins.set([y, p.z, birth], 3 * i)
    for (let k = 0; k < 4; k++) seeds[i * 4 + k] = rnd() * 256
  }
  geo.setAttribute('origin', new T.InstancedBufferAttribute(origins, 3))
  geo.setAttribute('seed', new T.InstancedBufferAttribute(seeds, 4, true))
  const mat = new T.ShaderMaterial({
    transparent: dust,
    depthWrite: !dust,
    defines: dust ? { POWDER: 1 } : {},
    uniforms: { time, grain },
    vertexShader: `
      uniform float time;
      attribute vec3 origin;
      attribute vec4 seed;
      varying vec4 color;
      varying vec2 plane,offset;
      mat2 go(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
      void main() {
        float t=time-origin.z;
        if(t<0.||t>1.923){gl_Position=vec4(2.,2.,0.,1.);return;}
        vec3 center=vec3(.849,origin.xy);
        float light=1.-smoothstep(1.,3.91,length(origin.xy));
        #ifdef POWDER
          float k=t*(1.-.242*t);
          center+=vec3(.443+seed.w*1.225,.97*seed.z-.305,1.314*seed.x-.65)*k;
          center.y+=origin.x< -3.39?.3*t:-.324*t*t;
          float spread=(.184+seed.y*seed.y*1.459)*(.571+1.46*k);
          vec4 p=modelViewMatrix*vec4(center,1.);
          p.xy+=position.xy*spread;
          gl_Position=projectionMatrix*p;
          plane=position.xy;
          offset=seed.xz+vec2(.025,-.086)*t;
          float alpha=smoothstep(0.,.123,t)*(1.-smoothstep(.106,1.54+seed.y*.369,t));
          vec3 tint=mix(vec3(.48,.376,.274),vec3(1.,.788,.536),.15+.43*light+.46*seed.w);
          color=vec4(tint,alpha*(.143+.204*seed.z));
        #else
          float r=.0057+.062*pow(seed.z,4.);
          float v=seed.x*2.36-.28;
          float hit=(v+sqrt(v*v+19.62*(center.y+3.94)))/9.81;
          float hop=min(.244,hit*.23);
          float fall=min(t,hit);
          float bounce=clamp(t-hit,0.,hop);
          float travel=fall+bounce*.181;
          center.x+=travel*(.47+3.18*seed.w);
          center.y+=fall*(v-4.905*fall)+4.905*bounce*(hop-bounce);
          center.z+=(seed.y-.5)*travel*2.08;
          vec3 local=position*vec3(1.697,.789,.345+seed.w*.5);
          vec3 n=normal;
          mat2 a=go(6.283*seed.x+travel*(7.+10.*seed.y));
          mat2 b=go(5.913*seed.w-9.*travel);
          local.xy=a*local.xy;
          local.yz=b*local.yz;
          n.xy=a*n.xy;
          n.yz=b*n.yz;
          float reflectance=.153+.65*max(0.,dot(n,vec3(.318,.912,.259)))+.29*light;
          vec3 base=mix(vec3(.35,.259,.18),vec3(1.,.825,.604),seed.w);
          color=vec4(base*reflectance,1.);
          float scale=smoothstep(.0,.043,t)*(1.-smoothstep(1.653,1.923,t));
          gl_Position=projectionMatrix*modelViewMatrix*vec4(center+local*r*scale,1.);
        #endif
      }`,
    fragmentShader: `
      uniform sampler2D grain;
      varying vec2 plane,offset;
      varying vec4 color;
      void main(){
        gl_FragColor=color;
        #ifdef POWDER
          float large=texture2D(grain,offset+plane*.217).g;
          float fine=texture2D(grain,offset.yx+plane*.69).g;
          float rho=length(plane)+(fine-.5)*.133;
          gl_FragColor.a*=smoothstep(.135,.806,.816*large+.421*fine)*(1.-smoothstep(.08,.461,rho));
        #endif
      }`,
  })
  const particles = new T.Mesh(geo, mat)
  particles.frustumCulled = false
  return particles
}

// Soft contact beneath the pieces caught on the sloping steel supports.
function contact(landings: number[], timing: number[], time: T.IUniform) {
  const g = new T.InstancedBufferGeometry()
  const plane = new T.PlaneGeometry(1, 1)
  g.index = plane.index
  g.setAttribute('position', plane.attributes.position)
  g.setAttribute('landing', new T.InstancedBufferAttribute(new Float32Array(landings), 4))
  g.setAttribute('timing', new T.InstancedBufferAttribute(new Float32Array(timing), 3))
  g.instanceCount = landings.length / 4
  const m = new T.ShaderMaterial({
    uniforms: { time },
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader: `
     attribute vec4 landing;
     attribute vec3 timing;
     uniform float time;
     varying vec2 plane;
     varying float opacity,edge;
     void main(){
       plane=position.xy;
       float hop=clamp(time-timing.x,0.,timing.y);
       opacity=.86*smoothstep(-.127,.0,time-timing.x)*(1.-7.2*hop*(timing.y-hop));
       vec3 p=landing.xyz+vec3(plane.x,-sin(landing.w)*plane.y,cos(landing.w)*plane.y)*timing.z*1.47;
       edge=abs(p.z)-1.23;
       gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
     }`,
    fragmentShader: `
     varying vec2 plane;
     varying float opacity,edge;
     void main(){
       float mask=1.-smoothstep(.21,.249,abs(edge));
       gl_FragColor=vec4(.038,.018,.012,mask*opacity*(1.-smoothstep(.122,.49,length(plane))));
     }`,
  })
  m.forceSinglePass = true
  const mesh = new T.Mesh(g, m)
  mesh.frustumCulled = false
  mesh.renderOrder = -1
  return mesh
}

export class Shaft {
  group = new T.Group()
  private wall: T.Mesh
  private clock = { value: 0 }
  private splinters: T.Mesh
  private base: T.InstancedMesh
  private dust = new T.Group()
  constructor(mesh: MeshSource, u: Uniforms) {
    const m = finish(u, 'PIT')
    const { geometry, seams, landings, timing } = fracture()
    this.group.add(contact(landings, timing, this.clock))
    this.wall = diaphragm(geometry, this.clock, u)
    this.base = rubble(m)
    this.group.rotation.y = TURN
    this.splinters = debris(seams, this.clock, u.grain, false)
    this.dust.add(debris(seams, this.clock, u.grain, true))
    const ray = new T.ShaderMaterial({
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      uniforms: { clock: this.clock, grain: u.grain },
      vertexShader: `varying vec2 coord;
        void main(){
          coord=uv;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `
        uniform float clock;
        uniform sampler2D grain;
        varying vec2 coord;
        void main(){
          vec2 p=coord-.5;
          float swirl=texture2D(grain,p*.31+vec2(clock*.026,.32-clock*.117)).g;
          float falloff=exp(-dot(p,p)*17.);
          float shaft=exp(-pow(abs((p.y-.23*p.x+.046)*10.),2.))*exp(-p.x*p.x*17.);
          falloff+=.318*shaft;
          float alpha=smoothstep(.56,1.662,clock)*(1.-smoothstep(2.43,4.74,clock));
          gl_FragColor=vec4(1.,.661,.337,falloff*alpha*(swirl*.469+.239));
        }`,
    })
    const plane = new T.PlaneGeometry(1, 1)
    for (const [x, y, z, w, h] of [
      [0.341, 0.69, 0.95, 4.6, 5.22],
      [0.321, 1.712, -0.431, 3.61, 4.46],
      [1.796, -2.49, -0.67, 9.68, 3.1],
    ]) {
      const sprite = new T.Mesh(plane, ray)
      sprite.rotation.y = 1.31
      sprite.position.set(x, y, z)
      sprite.scale.set(w, h, 1)
      this.dust.add(sprite)
    }
    this.group.add(mesh('pit', m), this.base, lamps(true), this.wall, this.splinters, this.dust)
  }
  update(t: number) {
    this.clock.value = t
    this.base.position.y = -1.956 * (1 - part(t, 1.31, 3.58))
    this.wall.visible = t < 5.56
    this.splinters.visible = t > 0.62 && t < 5.39
    this.dust.visible = t > 0.55 && t < 5.56
  }
}
