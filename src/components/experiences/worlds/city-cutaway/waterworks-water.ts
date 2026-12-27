import * as T from 'three'
import { curve, seeded, TAU, type XYZ } from './workshop'

const vertex = `
  varying vec3 vView, vLocal, vBase;
  varying vec2 vCell, vSize;
  varying float vMode;
  attribute vec3 viewInfo;
  #include <fog_pars_vertex>
  void main() {
    vView = cameraPosition - (modelMatrix * vec4(position,1.)).xyz;
    vLocal = position;
    vBase = color;
    vCell = uv;
    vSize = viewInfo.xy;
    vMode = viewInfo.z;
    vec4 mvPosition = modelViewMatrix * vec4(position,1.);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`
const fragment = `
  varying vec3 vView, vLocal, vBase;
  varying vec2 vCell, vSize;
  varying float vMode;
  uniform float elapsed;
  uniform vec2 bridgeNormal;
  #include <fog_pars_fragment>
  float hash(vec2 p) {
    vec3 t = fract(p.xyx * vec3(.1031,.1086,.0987));
    t += dot(t,t.yzx+29.32);
    return fract((t.x+t.y)*t.z);
  }
  float noise(vec2 p) {
    vec2 b = floor(p), f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(hash(b),hash(b+vec2(1.,0.)),f.x), mix(hash(b+vec2(0.,1.)),hash(b+1.),f.x),f.y);
  }
  void main() {
    vec2 p = vLocal.xz, r = vCell * 2. - 1.;
    float speed = elapsed * .46;
    vec2 advection = vec2(-speed, speed*.45);
    float rough = noise(p*vec2(1.35,3.29)+advection);
    float crest = noise(p*vec2(4.8,12.) - advection + rough*.38);
    float grain = noise(p*vec2(10.,31.)+speed*.55 + crest*.65);
    float wind = sin(14.*p.y + speed*2.4 + rough*6. + .78*sin(p.x*11.2));
    vec2 wave = vec2(rough-.5, crest-.5) + (grain-.5) * .19 + .054*wind;
    vec3 n = normalize(vec3(wave.x*.29,1.,wave.y*.36));
    vec3 eye = normalize(vView);
    vec3 ray = reflect(-eye,n);
    float horizon = pow(1.-clamp(dot(n,eye),0.,1.),3.);
    vec2 edge = (1.-abs(r))*vSize*.5;
    bool drum = vMode > .5 && vMode < 1.5;
    float margin = drum ? (1.-length(r))*vSize.x*.5 : min(edge.x,edge.y);
    float ao = .49 + .51*smoothstep(.01,.72,margin + .16*wave.x);
    float sheen = .28 + .44*crest + .73*grain;
    // The deeper reservoir darkens towards its centre. Sediment and filter
    // beds have distinct base tints and calmer, bounded water.
    vec3 rgb = vBase * (.57 + .33*rough + .23*grain + .065*wind);
    vec2 reflected = ray.xz / max(.22,ray.y);
    vec2 q = r*vSize*vec2(.5,-.5);
    if (vMode < .5) {
      // Intersect the reflected ray with the irregular belt of tall crowns.
      vec2 grove = r + reflected * vec2(1.,-1.) * 8.9/vSize;
      float foliage = smoothstep(.678,.929,length(grove)+.089*wave.x-.055*rough);
      float shore = smoothstep(.54,.88,length(r)+.048*rough);
      float dusk = pow(max(0.,dot(ray,normalize(vec3(.62,.12,-.86)))),14.);
      rgb *= .69 + .31*shore;
      rgb += vec3(.016,.057,.116)*sheen + vec3(.39,.159,.048)*dusk;
      rgb = mix(rgb,vec3(.018,.051,.044)*(.72+.67*rough),foliage*.8);
      ao *= 1.-.48*shore;
    }
    if (drum) {
      float distanceToHub = length(q);
      // Both the soft shadow and the broken rail reflection turn with the truss.
      float crossTrack = dot(q*vec2(1.,-1.),bridgeNormal);
      float strip = abs(crossTrack + .12*wave.y);
      float trussImage = abs(crossTrack + .67*dot(reflected,bridgeNormal));
      float rail = abs(abs(crossTrack + 1.52*dot(reflected,bridgeNormal))-.254);
      ao *= .49 + .51*smoothstep(.18,.72,strip);
      ao *= .51 + .49*smoothstep(.74,1.19,distanceToHub);
      rgb *= .72 + .28*smoothstep(.12,.52,trussImage);
      rgb += vec3(.45,.19,.052)*(1.-smoothstep(.0,.095,rail))*grain;
      float ripple = sin(19.*distanceToHub - 4.*elapsed + rough*3.);
      rgb *= .93 + .11*ripple + .06*grain;
      rgb += vec3(.13,.26,.26)*smoothstep(.72,.93,crest)*(1.-smoothstep(.04,.32,margin));
    }
    if (vMode > 2.5 && vMode < 3.5) {
      // Narrow lanes follow the submerged air laterals, with broken islands of froth.
      float lane = abs(fract(vCell.x*6.)-.5);
      float boil = (1.-smoothstep(.06,.47,lane+.21*wave.y))*smoothstep(.02,.58,margin);
      float foam = smoothstep(.21,.91,.46*rough+.38*grain+.28*crest+.13*boil);
      rgb = mix(rgb,vec3(.74,.74,.57),foam * (.069 + boil*.73));
      rgb += vec3(.46,.63,.65) * smoothstep(.77,.95,grain) * boil;
      float centre = abs(r.x)*vSize.x*.5;
      float walk = .821 - r.y*vSize.y*.5;
      ao *= .43 + .57*smoothstep(.045,.3,centre);
      ao *= .51 + .49*smoothstep(.23,.75,abs(walk));
      rgb *= .73 + .27*smoothstep(.28,.53,abs(walk + .81*reflected.y));
    }
    if (vMode > 3.5 && vMode < 4.5) {
      // Darken the margins under the filter troughs.
      float trough = abs(fract(q.x/1.746+.5)-.5)*1.746;
      ao *= .59+.41*smoothstep(.21,.54,trough);
      ao *= .62+.38*smoothstep(.11,.49,abs(q.y));
    }
    if (vMode > 4.5 && vMode < 5.5) {
      float row = floor((q.y+2.979)/1.16+.5);
      float side = (mod(row,2.)-.5)*2.;
      float distanceToWall = abs(q.y+2.979-row*1.16);
      float surface = .5+.5*smoothstep(.01,.34,distanceToWall);
      float path = 1.-smoothstep(.92,1.18,-q.x*side);
      if (row>=0. && row<6.) ao *= mix(1.,surface,path);
    }
    if (vMode > 5.5 && vMode < 6.5) {
      float axis = abs(fract(q.x/2.87+.5)-.5)*2.87;
      float wake = length(vec2(axis,q.y+.05));
      ao *= .56+.44*smoothstep(.16,.57,axis);
      rgb += vec3(.09,.132,.12)*smoothstep(.65,.99,sin(wake*15.-elapsed*4.+rough*2.));
    }
    float lamps = pow(max(0.,1.-abs(sin(3.9*p.x + wave.x*4.4))),8.);
    rgb += vec3(.96,.56,.19) * lamps * smoothstep(.54,.95,crest) * .245;
    rgb += vec3(.31,.57,.8) * horizon * sheen;
    rgb += vec3(.6,.84,1.) * smoothstep(.717,.972,.31*rough+.37*grain+.36*crest) * .433;
    if (vMode > 6.5) {
      vec2 panel = vLocal.xy;
      float streak = noise(panel*vec2(4.,1.5) - vec2(.04,.37)*elapsed);
      float haze = noise(panel*vec2(23.,14.) - vec2(.133,.75)*elapsed);
      float drift = sin(3.*panel.x+1.7*streak+.63*elapsed+panel.y*.61);
      rgb = mix(vec3(.011,.021,.017),vec3(.092,.124,.063),pow(vCell.y,1.38));
      rgb *= .74+.22*haze+.21*streak+.154*drift;
    }
    gl_FragColor = vec4(rgb * ao,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`

/** One opaque water mesh and one point stream for all of the western works. */
export class WetWorks {
  private coords: number[] = []
  private tints: number[] = []
  private tex: number[] = []
  private info: number[] = []
  private index: number[] = []
  private points: number[] = []
  private light: number[] = []
  private flow: number[] = []
  private readonly rgb = new T.Color()
  private readonly elapsed = { value: 0 }
  private readonly bridgeNormal = new T.Vector2(0,1)

  rotateBridge(yaw: number) {
    this.bridgeNormal.set(Math.sin(yaw),Math.cos(yaw))
  }

  private vertex(x: number, y: number, z: number, w: number, d: number, u: number, v: number, tint: number, mode: number) {
    const color = this.rgb.setHex(tint)
    this.coords.push(x,y,z)
    this.tints.push(color.r,color.g,color.b)
    this.tex.push(u,v)
    this.info.push(w,d,mode)
  }
  rect(x: number, y: number, z: number, w: number, d: number, tint: number, mode = 2) {
    const i = this.coords.length / 3
    this.vertex(x-w/2,y,z+d/2,w,d,0,0,tint,mode)
    this.vertex(x+w/2,y,z+d/2,w,d,1,0,tint,mode)
    this.vertex(x+w/2,y,z-d/2,w,d,1,1,tint,mode)
    this.vertex(x-w/2,y,z-d/2,w,d,0,1,tint,mode)
    this.index.push(i,i+1,i+2,i,i+2,i+3)
  }
  clarifier(x: number, y: number, z: number, r: number, tint: number) {
    const start = this.coords.length / 3
    this.vertex(x,y,z,2*r,2*r,.5,.5,tint,1)
    for (let i = 0; i < 56; i++) {
      const sn = Math.sin(i * TAU / 56), cs = Math.cos(i * TAU / 56)
      this.vertex(x+r*sn,y,z+r*cs,2*r,2*r,.5+.5*sn,.5+.5*cs,tint,1)
      this.index.push(start,start+i+1,start+(i+1)%56+1)
    }
  }
  aerate(cx: number, top: number, cz: number, width: number, depth: number, mobile: boolean) {
    const rnd = seeded(6825)
    for (let i = 0; i < (mobile ? 610 : 1410); i++) {
      const lane = i % 6
      const x = cx + width * ((lane + .5) / 6 - .5) + (rnd() - .5) * .52
      const z = cz + (depth - .57) * (rnd() - .5)
      const wash = .47 + rnd() * .66
      this.points.push(x,top,z)
      this.light.push(.8*wash,.91*wash,.98*wash)
      this.flow.push(rnd(),-.51-rnd()*.43,.024 + rnd()*.064)
    }
  }
  // Section through one pair of air laterals. The opaque back of the cut
  // leaves a real, shallow water volume for the spargers and rising bubbles.
  bubbleCurtain(x:number, top:number, z:number, w:number, mobile:boolean) {
    const i=this.coords.length/3, height=2.12, tint=0x4b674a
    this.vertex(x-w/2,top-height,z-.42,w,height,0,0,tint,7)
    this.vertex(x+w/2,top-height,z-.42,w,height,1,0,tint,7)
    this.vertex(x+w/2,top,z-.42,w,height,1,1,tint,7)
    this.vertex(x-w/2,top,z-.42,w,height,0,1,tint,7)
    this.index.push(i,i+1,i+2,i,i+2,i+3)
    const random=seeded(77341)
    for(let k=0;k<(mobile ? 312 : 678);k++) {
      const cx=x+((k%6)-2.5)*1.217
      this.points.push(cx+(random()-.5)*.32,-2.041,z+.049+(random()-.5)*.32)
      const v=.36+random()*.7
      this.light.push(.77*v,.91*v,.96*v)
      this.flow.push(random(),-1.287-.261*random(),.018+random()*.047)
    }
  }
  // These short cyan traces show the path through a section. Their timing
  // is diagrammatic, just like the pulse on the mains below the road.
  guide(coords:XYZ[], repeat:number, offset=0) {
    const path=curve(coords,.226), length=path.getLength()
    const n=Math.ceil(length*11)
    for(let i=0;i<=n;i++) {
      const p=path.getPoint(i/n)
      this.points.push(p.x,p.y,p.z)
      this.light.push(.382,1.121,1.46)
      this.flow.push(offset+i/n*length/repeat,.321,.073)
    }
  }
  trace(coords: XYZ[], tint: number, radius: number, offset: number) {
    const path = curve(coords,radius*2)
    const n = Math.max(9,Math.ceil(path.getLength() * 6))
    const laps = path.getLength()/3.42
    const color = this.rgb.setHex(tint).multiplyScalar(1.7)
    const eye = new T.Vector3(.241,.66,.773)
    const tangent = new T.Vector3(), normal = new T.Vector3()
    for (let i = 0; i <= n; i++) {
      const t = i/n
      const p = path.getPoint(t)
      // Follow the near wall through elbows, including the vertical drops.
      path.getTangent(t,tangent)
      normal.copy(eye).addScaledVector(tangent,-eye.dot(tangent)).normalize()
      p.addScaledVector(normal,radius*1.035)
      this.points.push(p.x,p.y,p.z)
      this.light.push(color.r,color.g,color.b)
      this.flow.push(t*laps + offset, .68, radius*.43)
    }
  }
  finish(parent: T.Group) {
    const liquid = new T.BufferGeometry()
    liquid.setAttribute('position', new T.Float32BufferAttribute(this.coords,3))
    liquid.setAttribute('color', new T.Float32BufferAttribute(this.tints,3))
    liquid.setAttribute('uv', new T.Float32BufferAttribute(this.tex,2))
    liquid.setAttribute('viewInfo', new T.Float32BufferAttribute(this.info,3))
    liquid.setIndex(this.index)
    const body = new T.Mesh(liquid,new T.ShaderMaterial({
      vertexColors: true, side: T.DoubleSide, fog: true,
      uniforms: {
        ...T.UniformsUtils.clone(T.UniformsLib.fog),
        elapsed:this.elapsed,
        bridgeNormal:{ value:this.bridgeNormal },
      },
      vertexShader: vertex, fragmentShader: fragment,
    }))
    body.name = 'Moving reservoir, settling basins and channels'
    parent.add(body)
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(this.points,3))
    geometry.setAttribute('color',new T.Float32BufferAttribute(this.light,3))
    geometry.setAttribute('pulse',new T.Float32BufferAttribute(this.flow,3))
    const bubbles = new T.Points(geometry,new T.ShaderMaterial({
      vertexColors:true, transparent:true, depthWrite:false,
      uniforms: {elapsed:this.elapsed},
      vertexShader: `
        attribute vec3 pulse;
        varying vec3 vTint;
        varying float strength;
        uniform float elapsed;
        void main() {
          vec3 p = position;
          vTint = color;
          if (pulse.y < -1.) {
            float turn = fract(pulse.x -(pulse.y+1.)*elapsed);
            float sway = turn*9.1+pulse.x*17.8;
            p.y += turn*1.599;
            p.xz += vec2(sin(sway),cos(sway*1.281))*(.039+.135*turn);
            strength = (.54+.24*turn) * smoothstep(0.,.08,turn);
          } else if (pulse.y < 0.) {
            float turn = fract(pulse.x - pulse.y*elapsed);
            p.y += .014 + sin(turn*3.14159) * pulse.z * 2.06;
            p.xz += vec2(cos(turn*6.283),sin(turn*6.2831))*pulse.z;
            strength = sin(turn*3.14159)*.91;
          } else {
            float tail = fract(pulse.x - pulse.y*elapsed);
            strength = smoothstep(.832,.99,tail);
          }
          vec4 view = modelViewMatrix * vec4(p,1.);
          gl_Position = projectionMatrix*view;
          gl_PointSize = clamp(1130.*projectionMatrix[1][1]*.5*pulse.z/max(.1,-view.z),1.1,10.);
        }`,
      fragmentShader: `
        varying vec3 vTint;
        varying float strength;
        void main() {
          float radius = length(gl_PointCoord-.5);
          float alpha = 1. - smoothstep(.24,.5,radius);
          gl_FragColor = vec4(vTint,alpha*strength);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }))
    bubbles.name = 'Aeration and direction of travel'
    parent.add(bubbles)
    // The dynamic uniforms outlive the temporary arrays used by the builder.
    this.coords.length = this.tints.length = this.tex.length = this.info.length = this.index.length = 0
    this.points.length = this.light.length = this.flow.length = 0
    const uniform = this.elapsed
    return (t:number) => { uniform.value = t }
  }
}
