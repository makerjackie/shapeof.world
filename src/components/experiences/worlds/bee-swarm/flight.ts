import * as T from 'three'
import { type Bee, spriteBase, sprites } from './cluster'
import { entrance, type Frame } from './layout'
import { PI, random, smooth, type Point } from './model'

export const EMPTY = 17.8

export function departure(t: number) {
  const release = smooth((t - 0.32) / 4.16)
  const wide = smooth((t - 2.41) / 1.36)
  const arrive = smooth((t - 9.31) / 1.52)
  const memory = smooth((t - 12.82) / 1.4)
  const shake = Math.sin(Math.max(0, t - 12.79) * 5.08) * Math.exp(-Math.max(0, t - 12.79) * 0.711)
  return {
    release,
    sky: wide * (1 - arrive),
    entrance: arrive * (1 - memory),
    workers: 1 - smooth((t - 2.48) / 1.58),
    flying: smooth((t - 2.18) / 1.91) * (1 - smooth((t - 11.97) / 0.85)),
    swing: shake,
    petal: smooth((t - 13.89) / 3.91),
    home: 1 - wide + memory,
  }
}

function air(mobile: boolean, cloud: boolean) {
  const rng = random(cloud ? 561 : 9835),
    bees: Bee[] = []
  const count = cloud ? (mobile ? 4630 : 7240) : mobile ? 14 : 21
  for (let i = 0; i < count; i++) {
    const t = rng(),
      a = 2 * PI * rng(),
      radius = Math.sqrt(rng())
    const core = rng() > 0.29
    const x = core ? (rng() + rng() + rng() - 1.5) * 0.662 + 0.2 : 2.08 * rng() - 1.12
    const r = (core ? radius ** 1.42 : radius) * Math.sqrt(Math.max(0.07, 1 - x * x))
    const stray = rng() < 0.036 ? 1.48 : 1
    const z = r * Math.cos(a)
    const y = r * Math.sin(a) * stray * (0.84 + 0.23 * Math.sin(4.7 * x)) + 0.5 * x + 0.083 * Math.cos(x * 6)
    const size = (0.72 + 0.49 * rng()) * (0.87 + 0.36 * z) * (cloud && rng() < 0.025 ? 1.51 : 1)
    if (cloud) {
      const pass = i > count - 17
      const mid = !pass && i > count * (mobile ? 0.928 : 0.94)
      const layer = pass ? 2 : mid ? 1 : 0
      bees.push({
        x: x * stray,
        y,
        z,
        turn: a,
        size: size * (mid ? 1.13 : 1),
        layer,
        tile: Math.floor(rng() * 4) * 4,
        seed: t,
        shade: 0.62 + 0.41 * rng(),
        rim: rng(),
      })
    } else {
      const wide = (i % 3 ? 1 : -1) * (118 + (i % 3 ? 151 : 91) * rng())
      bees.push({
        x: wide,
        y: -39 - 304 * rng(),
        z,
        turn: a,
        size: size * (0.86 + 0.47 * t),
        tile: (i % 4) * 4 + 3,
        seed: t,
        shade: 0.53 + 0.46 * rng(),
        rim: 0.07,
        layer: 0,
      })
    }
  }
  if (cloud) {
    for (let i = 0; i < (mobile ? 35 : 52); i++) {
      const z = rng()
      bees.push({
        x: rng(),
        y: (rng() - 0.43) * 1.91,
        z,
        turn: rng() * 2 * PI,
        size: 0.59 + 1.31 * z * z,
        layer: 3,
        tile: Math.floor(rng() * 4) * 4,
        seed: rng(),
        shade: 0.98 + 0.27 * rng(),
        rim: rng(),
      })
    }
    bees.sort((a, b) => a.layer - b.layer || a.z - b.z)
  }
  return sprites(bees)
}

const vertex =
  spriteBase +
  /* glsl */ `
uniform vec4 field;
uniform float scale;
uniform vec2 hole, pan, title;
varying float blur, streak, distanceLayer;
varying vec2 cell, q;

void main(){
  float t = look.y * 123.33 + time * (1.2 + look.y);
  float angle=seat.w;
  vec2 p;
  #ifdef CLOUD
    // Far: swarm envelope. Middle: individual bodies orbit the core.
    // Near: separate tracks sweep through the edges of the field of view.
    float depth=slot.y, a=t+seat.w;
    vec2 wave=vec2(.096*cos(a)+.024*sin(a*2.4),.113*sin(a)+.038*cos(t*3.));
    wave.y+=.084*sin(seat.x*4.6+time*.64)+.048*cos(seat.x*7.-time);
    vec2 here=seat.xy+wave*(1.+depth*.56);
    float h=max(1.53,scale*look.x), fade=1.;
    distanceLayer=depth;
    blur=0.;
    streak=0.;
    angle=atan(sin(a)*field.z-.22*field.z,cos(a)*field.w);
    if(depth>.5 && depth<1.5) {
      h=max(4.1,scale*(1.51+2.47*look.w)*look.x);
      here=here*1.13+vec2(.08*cos(t*1.46),.18*sin(t*.79));
      blur=.035;
    }
    if(depth>1.5 && depth<2.5) {
      float pass=fract(time*(.72+.49*look.y)+look.w*179.16);
      here=vec2(pass*2.47-1.19,.265+.56*seat.y+pass*.811+.06*sin(pass*4.61+t));
      fade=smoothstep(0.,.131,min(pass,1.-pass));
      angle=atan(-2.47*field.z,.811*field.w);
      h=scale*(1.84+2.54*look.w);
      streak=1.;
      blur=.113;
    }
    p=field.xy+here*field.zw;
    if(depth>2.5){
      float pass=fract((time-3.19)*(.15+.065*look.y)+seat.x);
      float u=clamp(pass*(2.76+seat.z),0.,1.);
      float dy=.49*seat.y+.10*sin(u*3.14+seat.w)+.24*(u-.5);
      // Ease the uppermost foreground passes below the site header.
      float headroom=.5-63./viewSize.y;
      if(dy>headroom-.185)dy=headroom-.185*exp(-(dy-headroom+.185)/.185);
      p=vec2((u-.5)*1.38,dy)*viewSize;
      fade=smoothstep(.02,.13,min(u,1.-u));
      float dir=(.238+.314*cos(u*3.14+seat.w))*min(1.,(headroom-dy)/.185);
      angle=atan(-1.38*viewSize.x,dir*viewSize.y);
      h=min(viewSize.x*.095,viewSize.y*.073)*look.x;
      blur=.069+.06*seat.z;
      fade*=1.-smoothstep(9.32,10.82,time);
    }
    // A stream of individuals reaches the entrance at different times.
    float home=smoothstep(9.28+1.73*look.y,11.37+1.27*look.y,time);
    if(depth<.5) {
      // When the camera reaches the bark the distant cloud is behind us.
      // Resolve the tail of the procession into separate, curving approaches.
      fade*=1.-smoothstep(8.63+1.04*look.y,10.32+.47*look.y,time);
    } else if (depth<2.5) {
      float start=8.66+look.y*2.67;
      float path=clamp((time-start)/(1.45+.28*look.w),0.,1.);
      float change=smoothstep(8.73,10.3,time);
      float gate=smoothstep(.0,.23,path)*(1.-smoothstep(.87,1.,path));
      fade*=mix(1.,gate,change);
      float side=look.w<.32?1.:-1.;
      vec2 begin=vec2(side*(.57+.126*seat.x),.44*seat.y-.27)*viewSize;
      p=mix(p,begin,change);
      home=mix(home,path,change);
      p+=change*viewSize*vec2(.074*sin(a),.11*cos(a*1.82));
      h=mix(h,scale*(5.21+4.21*look.w),change);
      streak*=1.-change;
    }
    p+=pan*(.19+.241*depth);
    vec2 heading=hole-p;
    float desired=atan(-heading.x,heading.y);
    angle+=atan(sin(desired-angle),cos(desired-angle))*home;
    p=mix(p,hole+vec2(sin(a),cos(a))*scale*10.92,home);
    h=mix(h,scale*4.42,home);
    fade*=1.-smoothstep(.84,1.,home);
    vec2 screen=p/viewSize+.5;
    float ext=h/viewSize.y;
    float clear=smoothstep(title.y-.139,title.y,screen.y+.62*ext)
      *(1.-smoothstep(title.x,title.x+.107,screen.x-h/viewSize.x));
    vec3 dark=mix(vec3(.218,.169,.119),vec3(1.,.954,.817),smoothstep(1.95,14.,h));
    tint=vec4(dark*look.z,opacity*fade*(1.-clear));
    lift=clamp(log2(68./h),0.,3.4);
    float tile=slot.x+floor(fract(time*9.34+look.y*19.)*4.);
    cell=vec2(mod(tile,4.),floor(tile*.25));
    q=position.xy;
    q.y-=streak*(1.-position.y)*1.65;
    p+=rotate2(angle)*q*h;
    place(p,tile);
  #else
    vec2 path=vec2(37.*sin(t*.69)+19.*sin(t*1.4),43.*cos(t*.76)+11.*sin(t*1.63));
    vec2 dir=vec2(25.5*cos(t*.69)+26.6*cos(t*1.4),-32.7*sin(t*.76)+18.*cos(t*1.63));
    angle=atan(-dir.x,dir.y);
    p=field.xy+(seat.xy+path+rotate2(angle)*position.xy*vec2(.76+.21*sin(97.*t),1.)*(10.*look.x))*scale;
    tint=vec4(look.z*vec3(1.,.94,.83),opacity);
    lift=look.w;
    place(p,slot.x);
  #endif
}
`
const fragment = /* glsl */ `
uniform sampler2D workers;
varying vec2 coords, cell, q;
varying vec4 tint;
varying float lift,blur,streak,distanceLayer;
vec4 sampleBee(vec2 uv) {
  vec2 loc=(cell+.5+clamp(uv,vec2(-.98),vec2(.98))*vec2(.489,-.489))*.25;
  return textureLod(workers,loc,lift);
}
void main(){
  #ifdef CLOUD
    vec4 tex=sampleBee(q);
    if(blur>0.) {
      vec2 d=vec2(0.,blur);
      tex=.655*tex+.205*sampleBee(q+d)+.14*sampleBee(q-d);
    }
    float a=.47*tex.a+.53*smoothstep(.076,.481,tex.a);
    if(distanceLayer<.5)a=mix(a,smoothstep(.056,.354,tex.a),.53);
    vec3 c=vec3(.089,.049,.027)+tex.rgb*tint.rgb;
    if(distanceLayer>2.5){
      c+=vec3(.33,.234,.115)*smoothstep(.215,.62,abs(q.x));
      a=mix(tex.a,a,.64);
    }
    if(streak>.5 && q.y<-.39){
      float ghost=exp(-13.*q.x*q.x)*smoothstep(-4.25,-.39,q.y);
      c=mix(vec3(.447,.265,.103),c,smoothstep(.0,.33,a));
      a=max(a,ghost*.46);
    }
    gl_FragColor=vec4(c,a*tint.a);
  #else
    vec4 tex=texture2D(workers,coords);
    gl_FragColor=vec4(tex.rgb*tint.rgb+vec3(lift,lift*.74,lift*.33),smoothstep(.09,.85,tex.a)*tint.a);
  #endif
}
`

export class Air {
  private uniforms = {
    workers: { value: null as T.Texture | null },
    time: { value: 0 },
    opacity: { value: 1 },
    field: { value: new T.Vector4() },
    scale: { value: 1 },
    viewSize: { value: new T.Vector2() },
    hole: { value: new T.Vector2() },
    pan: { value: new T.Vector2() },
    title: { value: new T.Vector2() },
  }
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  constructor(
    workers: T.Texture,
    mobile: boolean,
    private far: boolean,
  ) {
    this.uniforms.workers.value = workers
    const material = new T.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      defines: far ? { CLOUD: 1 } : {},
    })
    this.mesh = new T.Mesh(air(mobile, far), material)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = far ? 8 : 2
  }
  set(f: Frame, time: number, alpha: number, pan: Point, atlas?: T.Texture) {
    const u = this.uniforms,
      { width, height, portrait, anchorX, anchorY, mm } = f
    this.mesh.visible = alpha > 0.001
    if (!this.mesh.visible) return
    u.viewSize.value.set(width, height)
    u.time.value = time
    u.opacity.value = alpha
    if (this.far) {
      const w = Math.min(width * (portrait ? 0.447 : 0.343), height * 0.592)
      const aspect = portrait ? 0.918 : 0.422
      const oak = entrance(f, pan)
      u.hole.value.set(oak.x - width / 2, height / 2 - oak.y)
      u.title.value.set(
        portrait ? 1 : f.low ? 0.405 : 0.316,
        portrait ? (height < 710 ? 0.742 : 0.785) : f.low ? 0.626 : 0.758,
      )
      u.pan.value.set(pan.x, -pan.y)
      const sweep = (smooth((time - 3.75) / 6.5) - 0.5) * 0.162
      u.field.value.set(
        width * ((portrait ? 0.012 : 0.07) + sweep),
        height * ((portrait ? -0.064 : -0.006) + 0.27 * sweep),
        w,
        w * aspect,
      )
      u.scale.value = portrait ? 2.52 : Math.max(2.36, height * 0.00406)
      if (atlas) u.workers.value = atlas
    } else {
      u.field.value.set(anchorX - width / 2, height / 2 - anchorY, 0, 0)
      u.scale.value = mm
    }
  }
  dispose() {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}

// Thin curved blade of an apple petal. The two lobes twist as it falls.
const petalVertex = /* glsl */ `
uniform float t, size;
uniform vec2 screen, origin;
varying vec2 local;
varying float light;
mat2 roll(float a){float s=sin(a),c=cos(a);return mat2(c,s,-s,c);}
void main(){
  local=uv;
  float v=uv.y, u=uv.x*2.-1.;
  float wobble=sin(14.*t);
  vec3 p=vec3(u*pow(max(0.,sin(v*3.141592)),.53)*(.24+.23*v),
    v-.5-.069*exp(-u*u*8.)*v,.28*u*u*pow(max(0.,sin(v*3.141592)),.5)+.21*v*v-.2*v);
  float tilt=.56+sin(18.2*t)*1.66;
  p.xz=roll(tilt)*p.xz;
  p.xy=roll(wobble+6.6*t)*p.xy;
  light=.89+.095*cos(tilt+u*.4);
  vec2 drift=vec2(-.138*t+.057*sin(14.*t),t*.96+.024*cos(19.*t));
  vec2 q=origin + drift*screen + p.xy*size*(1.+t*.94);
  gl_Position=vec4(q/screen*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
}
`
const petalFragment = /* glsl */ `
varying vec2 local;
varying float light;
void main(){
  float u=local.x*2.-1., v=local.y;
  float vein=pow(abs(sin((u*(1.+v*.28))*14.)),32.);
  vec3 c=mix(vec3(1.,.646,.517),vec3(1.,.98,.892),smoothstep(.0,.61,v));
  c+=vec3(.09,.062,.041)*vein;
  c.g-=.077*abs(u);
  gl_FragColor=vec4(c*light,.987);
}
`
export class Petal {
  private u = {
    origin: { value: new T.Vector2() },
    screen: { value: new T.Vector2() },
    t: { value: 0 },
    size: { value: 0 },
  }
  readonly mesh = new T.Mesh(
    new T.PlaneGeometry(1, 1, 24, 38),
    new T.ShaderMaterial({
      uniforms: this.u,
      transparent: true,
      side: T.DoubleSide,
      vertexShader: petalVertex,
      fragmentShader: petalFragment,
      depthWrite: false,
      depthTest: false,
    }),
  )
  constructor() {
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 9
    this.mesh.material.forceSinglePass = true
  }
  set(f: Frame, t: number) {
    this.mesh.visible = t > 0 && t < 1
    if (!this.mesh.visible) return
    this.u.t.value = t
    this.u.screen.value.set(f.width, f.height)
    this.u.origin.value.set(f.anchorX + f.width * (f.portrait ? 0.263 : 0.127), f.anchorY - 113 * f.mm)
    this.u.size.value = 26 * f.mm
  }
  dispose() {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
