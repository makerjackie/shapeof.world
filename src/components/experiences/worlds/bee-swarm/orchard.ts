import * as T from 'three'
import type { Frame } from './layout'
import { fullscreen } from './hollow'
import { clamp, random, smooth } from './model'
import { flightPath, HOLLOW_Y, HOLLOW_Z, vector } from './route'
import type { Macro } from './macro'

type Plates = Record<'sun' | 'trunk' | 'bloom' | 'woodland' | 'ancient', T.Texture>
const rayVertex = /* glsl */ `
uniform mat4 ray;
varying vec3 viewRay;
void main(){
  gl_Position = vec4(position.xy,.99999,1.);
  viewRay = (ray*vec4(position.xy,1.,1.)).xyz;
}
`
const horizon = /* glsl */ `
varying vec3 viewRay;
uniform sampler2D glade;
void main() {
  vec3 d=normalize(viewRay);
  float x=atan(d.x,-d.z)+.235;
  float y=asin(d.y);
  vec2 st=vec2(.502+x*.386,.448-y*.58);
  float horizon=smoothstep(.422,.69,st.y);
  vec3 c=textureLod(glade,st,1.18).rgb;
  float sun=length(vec2(x,y-.201));
  c+=vec3(.073,.057,.034)*exp(-sun*4.);
  c=mix(c,vec3(.49,.528,.17),horizon);
  gl_FragColor=vec4(c,1.);
}
`
const ground = /* glsl */ `
float hill(vec2 q){
  return .036*sin(q.y*.78+q.x*.41) + .048*cos(q.x*.84-q.y*.41) - .066;
}
float hash(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
  p3+=dot(p3,p3.yxz+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float sunny(vec2 q) {
  // Dappled shade below trees to the left, near the hedge and under the oak.
  float dapples=.28*sin(q.x*1.83+q.y*2.58)+.32*cos(q.y*6.+5.*q.x)+.24*sin(4.25*q.y-q.x*3.);
  float tree=smoothstep(.85,3.66,length((q-vec2(1.9,-33.86))*vec2(.66,1.))+dapples);
  float hedge=smoothstep(.34,2.8,length((q-vec2(.4,-23.))*vec2(.61,1.))+dapples*.34);
  float shadow=smoothstep(-1.,.39,sin(q.y*.646+q.x*.86)+.72+dapples);
  float contact=smoothstep(.12,1.45,abs(q.y+33.97)+.047*q.x*q.x+.25*dapples);
  return mix(.28,1.,tree*hedge*shadow)*mix(.31,1.,contact);
}
`
const turfVertex =
  ground +
  /* glsl */ `
varying vec3 point;
void main(){
  point=vec3(position.x,hill(position.xy)-.023,position.y);
  gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
}
`
const turf =
  ground +
  /* glsl */ `
uniform sampler2D glade;
varying vec3 point;
void main(){
  vec2 q=point.xz;
  vec2 uv=vec2(.5,.655)+(abs(mod(q*vec2(.13,.46),2.)-1.)-.5)*vec2(.78,.193);
  vec3 c=texture2D(glade,uv).rgb;
  c=(c*.75+vec3(.045,.056,.009))*sunny(q);
  float dist=length(point-cameraPosition);
  gl_FragColor=vec4(mix(c,vec3(.786,.809,.573),smoothstep(6.,64.,dist)),1.);
}
`
function blades(mobile: boolean) {
  const num = mobile ? 19700 : 38500,
    rng = random(45384)
  const geo = new T.InstancedBufferGeometry()
  const stem: number[] = [],
    indices: number[] = [],
    sites: number[] = []
  for (let i = 0; i <= 3; i++) {
    stem.push(-1, i / 3, 0, 1, i / 3, 0)
    const k = 2 * i
    if (i) indices.push(k - 2, k, k - 1, k, k + 1, k - 1)
  }
  for (let i = 0; i < num; i++) {
    const z = 0.7 - rng() * 38,
      near = z > -19,
      centre = z < -18 ? -2 : 0
    const x = centre + (rng() - 0.5) * (near && i % 4 ? 5.8 : 22)
    sites.push(x, z, rng(), rng())
  }
  // Shaded tussocks across the foot of the hollow oak project in front
  // of the buttress roots during the low turn around the hedge.
  for (let i = 0; i < (mobile ? 1700 : 2700); i++) {
    const x = (rng() - 0.5) * 9.2
    const z = HOLLOW_Z + 0.41 + rng() ** 2 * 2.16 + 0.11 * Math.sin(6 * x)
    sites.push(x, z, rng(), 0.11 + 0.87 * rng())
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(stem, 3))
  geo.setAttribute('site', new T.InstancedBufferAttribute(new Float32Array(sites), 4))
  geo.setIndex(indices)
  geo.instanceCount = sites.length / 4
  return geo
}
const stemVertex =
  ground +
  /* glsl */ `
attribute vec4 site;
varying vec3 tint;
uniform float time;
void main(){
  vec2 q=site.xy;
  float z=-q.y+cameraPosition.z;
  if(z < -1. || z>21.){
    gl_Position=vec4(2.,2.,2.,1.);return;
  }
  float s=position.y;
  float w=.005+site.z*.015;
  float tip=.16+.22*site.w+.068*sin(q.x*5.28+q.y*2.48);
  tip+=.167*smoothstep(.968,1.,site.w);
  // A shallow strip of shorter meadow under the low pass, including
  // the full steering range. Leave the high stems at either edge.
  if(q.y < -4.9 && q.y > -15.7 && abs(q.x)<2.1){
    float lane=(1.-smoothstep(1.36,2.1,abs(q.x)))*smoothstep(4.9,7.4,-q.y)*(1.-smoothstep(13.3,15.7,-q.y));
    float crest=.322+.124*(1.-smoothstep(9.8,12.2,-q.y));
    float high=max(0.,tip+hill(q)-crest);
    tip-=lane*high*high/(high+.04);
  }
  float sway=sin(q.y*2.5+q.x*.427+time*2.)*.023;
  float yaw=site.z*163.;
  vec2 off=vec2(cos(yaw),sin(yaw));
  vec2 bend=(off*tip*.41+vec2(sway+.014,.015))*s*s;
  q+=bend+vec2(-off.y,off.x)*w*(1.-s*s*.991)*position.x;
  float light=sunny(site.xy);
  vec3 blade=mix(vec3(.185,.223,.044),vec3(.757,.767,.194),.66*site.w+.34*site.z);
  blade=mix(blade,vec3(.853,.756,.417),smoothstep(.948,1.,site.w)*s);
  float rim=pow(max(0.,off.x),8.)*.55+pow(s,7.)*site.w*.22;
  tint=(blade*(.41+.89*s)+vec3(.85,.676,.183)*rim)*light;
  tint=mix(tint,vec3(.598,.651,.332),smoothstep(5.,28.,z));
  gl_Position=projectionMatrix*viewMatrix*vec4(q.x,hill(q)+s*tip,q.y,1.);
}
`
const leaves = /* glsl */ `
uniform sampler2D picture, trunk;
uniform float kind, exposure, flip;
varying vec2 st;
varying vec3 world;
void main(){
  float distanceToEye=length(world-cameraPosition);
  vec4 leaves=texture2D(picture,st);
  if(leaves.a<.385)discard;
  vec3 c=leaves.rgb;
  if(kind==2.){
    // Register the opening in metres on the near face of the trunk.
    vec2 q=(world.xy-vec2(0.,${HOLLOW_Y}))*vec2(1.,-1.);
    float d=length(q*vec2(1.,.75));
    vec2 uv=vec2(.486,.516)+q*vec2(2.47,3.705);
    vec3 oak=texture2D(trunk,uv).rgb;
    // The photograph of the opening spans 40 cm. Blend out to the more
    // gently varying bark on the upper right of the same plate. At a few
    // metres' distance this keeps the deep fissures straight and continuous.
    vec2 lateral=vec2(.815,.476)+mat2(.198,.036,-.021,.298)*q;
    vec2 groove=vec2(.156,.587)+mat2(.233,-.026,.019,.35)*q;
    vec3 side=texture2D(trunk,lateral).rgb;
    vec3 flake=texture2D(trunk,groove).rgb;
    vec3 bark=side*(.795+.61*flake);
    float seam=length(q*vec2(.787,1.12))+.018*(flake.g-.34);
    oak=mix(oak,bark,smoothstep(.066,.144,seam));
    oak*=1.-smoothstep(.0,.56,q.x)*.285;
    c=mix(oak*vec3(.987,.953,.911),c,smoothstep(.302,.783,d+.149*(side.g-.31)));
    c*=mix(.375,1.,smoothstep(.08,1.08,world.y+.096*sin(4.74*world.x)));
  }
  float gentle=1.-smoothstep(2.,30.,distanceToEye);
  float rim=1.-texture2D(picture,st+vec2(-.0018*flip,-.0026)).a;
  float bloom=step(2.5,kind);
  c=c*vec3(1.027,1.002,.93)*exposure+rim*vec3(.32,.235,.096);
  c+=vec3(.069,.046,.027)*bloom;
  c=mix(c,vec3(.998,.928,.709),(1.-gentle)*.479);
  gl_FragColor=vec4(c,1.);
}
`
const plantVertex = /* glsl */ `
uniform float time, kind, flip;
varying vec2 st;
varying vec3 world;
void main(){
  st=vec2(flip>0.?uv.x:1.-uv.x,1.-uv.y);
  world=(modelMatrix*vec4(position,1.)).xyz;
  if(kind==2.){
    float foot=1.-smoothstep(.0,1.51,world.y);
    float trunk=1.-smoothstep(4.13,7.55,world.y);
    world.z+=foot*(.815+.156*cos(world.x*6.61))
       -trunk*.79*(1.-exp(-.428*world.x*world.x));
    world.y-=foot*(.415+.123*sin(world.x*3.57));
  }
  world.x+=sin(time*1.57+world.z)*mix(.027*uv.y*uv.y,.011*st.x,step(2.5,kind))*float(kind!=2.);
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}
`

const lens = /* glsl */ `
varying vec2 uvTop;
uniform sampler2D orchard, depthMap, scout;
uniform mat4 previous;
uniform vec2 screen;
uniform vec4 lensData, bee;
uniform float blur, fly;
float hash(vec2 p){
  return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));
}
void main(){
  vec2 uv=vec2(uvTop.x,1.-uvTop.y);
  float z=texture2D(depthMap,uv).r;
  float range=lensData.y*lensData.x / (lensData.y-z*(lensData.y-lensData.x));
  // Reproject each point into the camera at the start of this exposure.
  // Blades pass the lens quickly, while the horizon barely shifts.
  vec4 old=previous*vec4(uv*2.-1.,z*2.-1.,1.);
  vec2 travel=clamp((old.xy/old.w+1.)*.5-uv,vec2(-.047),vec2(.047))*blur;
  float blurRadius=clamp((1.89+.46*lensData.w)*abs(1.-lensData.z/max(.021,range))-.27,0.,5.5);
  float level=clamp(.68*log2(1.+length(travel*screen)*.34)+.43*blurRadius,0.,3.92);
  vec3 c=textureLod(orchard,uv,level).rgb*.32;
  c+=textureLod(orchard,uv-travel*.42,level).rgb*.135;
  c+=textureLod(orchard,uv-travel*.164,level).rgb*.205;
  c+=textureLod(orchard,uv+travel*.164,level).rgb*.205;
  c+=textureLod(orchard,uv+travel*.42,level).rgb*.135;
  vec2 d=(uvTop*screen-bee.xy)/bee.z;
  float shadow=exp(-15.*dot(d-vec2(.048,.083),d-vec2(.048,.083)))*(1.-fly);
  c*=1.-shadow*.91;
  vec4 s=texture2D(scout,vec2(d.x,-d.y)+.5);
  // At the nearest sprays let the foreground pass across the outer
  // wing tips. The flight corridor keeps her head and thorax in sight.
  float edge=smoothstep(.21,.47,length(d*vec2(1.,.75)));
  float cover=(1.-smoothstep(.16,.46,range))*edge*fly*lensData.w;
  c=mix(c*(1.-s.a)+s.rgb*(.96+fly*.143),c,cover);
  c*=vec3(1.04,1.,.992)*(1.059-.734*dot(uv-.5,uv-.5));
  c+=(hash(gl_FragCoord.xy)-.5)*.014;
  gl_FragColor=vec4(c,1.);
}
`

export class Passage {
  private landscape = new T.Scene()
  private overlay = new T.Scene()
  private ortho = new T.Camera()
  private lens = new T.PerspectiveCamera(56, 1, 0.009, 127)
  private shutter = this.lens.clone()
  private ray = new T.Matrix4()
  private flat = new T.PlaneGeometry(2, 2)
  private plane = new T.PlaneGeometry()
  private oak = new T.PlaneGeometry(1, 1, 58, 52)
  private tuft: T.InstancedBufferGeometry
  private soil = new T.PlaneGeometry(124, 124, 68, 68)
  private materials: T.ShaderMaterial[] = []
  private branches: T.TubeGeometry[] = []
  private target: T.WebGLRenderTarget
  private time = { value: 0 }
  private u = {
    screen: { value: new T.Vector2() },
    lensData: { value: new T.Vector4() },
    bee: { value: new T.Vector4() },
    orchard: { value: null as T.Texture | null },
    depthMap: { value: null as T.Texture | null },
    scout: { value: null as T.Texture | null },
    previous: { value: new T.Matrix4() },
    blur: { value: 1 },
    fly: { value: 1 },
  }
  constructor(
    private plates: Plates,
    private mobile: boolean,
  ) {
    this.target = new T.WebGLRenderTarget(8, 8, {
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
      depthTexture: new T.DepthTexture(8, 8),
      samples: mobile ? 0 : 2,
    })
    this.u.orchard.value = this.target.texture
    this.u.depthMap.value = this.target.depthTexture
    this.tuft = blades(mobile)
    const sky = new T.Mesh(
      this.flat,
      this.paint(rayVertex, horizon, { ray: { value: this.ray }, glade: { value: plates.sun } }),
    )
    sky.frustumCulled = false
    sky.renderOrder = -4
    sky.material.depthWrite = false
    const meadow = new T.Mesh(this.soil, this.paint(turfVertex, turf, { glade: { value: plates.sun } }))
    meadow.material.side = T.DoubleSide
    meadow.frustumCulled = false
    const grasses = new T.Mesh(
      this.tuft,
      this.paint(stemVertex, 'varying vec3 tint;void main(){gl_FragColor=vec4(tint,1.);}', { time: this.time }),
    )
    grasses.frustumCulled = false
    grasses.material.side = T.DoubleSide
    this.landscape.add(sky, meadow, grasses)
    const photograph = new T.Mesh(this.flat, this.paint(fullscreen, lens, this.u))
    photograph.frustumCulled = false
    photograph.material.depthTest = false
    this.overlay.add(photograph)
    this.plant()
  }
  private paint(vertexShader: string, fragmentShader: string, uniforms: Record<string, T.IUniform>) {
    const m = new T.ShaderMaterial({ uniforms, vertexShader, fragmentShader })
    this.materials.push(m)
    return m
  }
  private plant() {
    const rng = random(653)
    const add = (
      id: 'ancient' | 'woodland' | 'bloom',
      x: number,
      y: number,
      z: number,
      w: number,
      flip: number,
      tilt: number,
      yaw: number,
      exposure = 1,
      destination = false,
    ) => {
      const kind = destination ? 2 : id === 'bloom' ? 3 : 1
      const paint = this.paint(plantVertex, leaves, {
        time: this.time,
        kind: { value: kind },
        flip: { value: flip },
        exposure: { value: exposure },
        picture: { value: this.plates[id] },
        trunk: { value: this.plates.trunk },
      })
      paint.side = T.DoubleSide
      const tree = new T.Mesh(destination ? this.oak : this.plane, paint)
      tree.position.set(x, y, z)
      tree.scale.set(w, w / 1.5, 1)
      tree.rotation.set(0, yaw, tilt, 'YXZ')
      this.landscape.add(tree)
      return tree
    }
    for (let side = -1; side <= 1; side += 2)
      for (let j = 0; j < 7; j++) {
        const size = 5 + rng() * 4.1
        const x = side * (4.56 + size * 0.43 + rng() * 2.2)
        add(
          j % 3 === 1 ? 'ancient' : 'woodland',
          x,
          size * 0.311,
          -0.23 - 5.8 * j,
          size,
          j % 2 === 0 ? 1 : -1,
          0.02 * (rng() - 0.5),
          -side * (0.42 + 0.46 * rng()),
          0.79 + 0.27 * rng(),
        )
      }
    // Beyond the gap in the hedge is the oldest tree in this row.
    add('woodland', 0.97, 1.72, -23.9, 6.16, -1, 0.036, -0.21, 0.96)
    add('woodland', 3.67, 1.61, -25.9, 5.46, 1, -0.05, -0.23, 0.87)
    add('woodland', -7.83, 1.56, -26, 5.96, 1, 0.017, 0.042, 1.13)
    add('woodland', -4.54, 1.85, -38.53, 5.84, -1, 0.03, 0.22, 0.94)
    add('woodland', 4.79, 1.4, -38.32, 4.76, 1, 0.02, 0.32, 1.15)
    add('ancient', -4.24, 1.96, -17.61, 6.12, -1, 0.074, 0.067, 0.883)
    add('ancient', 4.62, 1.81, -16.31, 5.74, 1, -0.09, -0.075, 0.906)
    add('woodland', -5.38, 2.44, -17.88, 7.52, 1, -0.021, 0.42, 0.88)
    add('woodland', 5.25, 2.06, -18.77, 6.41, -1, 0.028, -0.31, 1.12)
    add('ancient', 0.39, HOLLOW_Y + 1.759, HOLLOW_Z, 15.37, 1, 0, 0, 1, true)
    // Position blossom sprays relative to the centreline. Opposing twigs
    // cross above or below her flight level, leaving a steerable gap.
    for (const [at, side, width, dy, reach, tilt] of [
      [0.62, -1, 1.94, 0.28, 0.17, -0.24],
      [0.97, 1, 1.29, 0.354, 0.27, 0.26],
      [3.96, 1, 1.13, 0.306, 0.275, -0.05],
      [4.37, -1, 1.62, 0.21, 0.151, -0.28],
      [4.68, 1, 1.39, -0.206, 0.157, 0.273],
      [4.98, 1, 2.12, 0.86, 0.34, -0.24],
      [5.28, -1, 1.73, 0.42, 0.187, -0.329],
      [5.51, 1, 1.98, 0.108, 0.375, 0.131],
      [6.97, -1, 2.12, 0.12, 0.855, -0.163],
    ]) {
      const pos = flightPath(at)
      const twig = add(
        'bloom',
        pos.x + side * (width * 0.48 + reach),
        pos.y + dy,
        pos.z,
        width,
        -side,
        tilt,
        side * 0.344,
        1.094,
      )
      const base = twig.localToWorld(new T.Vector3(0.455 * side, -0.081, 0.004))
      const end = base.clone().add(new T.Vector3((1.291 + rng() * 0.44) * side, 0.185 + 0.56 * rng(), -0.238))
      const sway = 0.61 * rng()
      const joint = base.clone().add(new T.Vector3(0.665 * side, -0.16 + sway, -0.195))
      const heel = end.clone().add(new T.Vector3(side * (1.74 + rng()), -0.57, -0.451))
      const link = new T.CatmullRomCurve3([
        base,
        base.clone().add(new T.Vector3(0.28 * side, -0.048 + sway * 0.44, -0.069)),
        joint,
        base.clone().add(new T.Vector3(1.23 * side, 0.08 + 0.62 * sway, -0.311)),
        end,
        end.clone().add(new T.Vector3(side * 0.288, 0.149 - 0.224 * sway, 0.013)),
        end.clone().add(new T.Vector3(side * 1.89, -0.35 + rng() * 0.84, -0.145)),
        heel,
      ])
      // A woody spur leads back into its own canopy on either bank.
      const w = 3.94 + rng() * 1.4
      add(
        'woodland',
        end.x + 0.87 * side,
        w * 0.294,
        end.z + 0.151,
        w,
        -side,
        0.067 * (rng() - 0.5),
        -0.205 * side,
        0.68 + 0.31 * rng(),
      )
      for (let i = 0; i < 3; i++) {
        const angle = -0.74 + i * 0.77 + (rng() - 0.5) * 0.71
        add(
          'bloom',
          end.x - side * (0.23 + i * 0.24),
          end.y + 0.1 + angle * 0.72,
          end.z + 0.09 + 0.08 * rng(),
          0.973 + rng() * 0.837,
          -side,
          side * angle,
          -side * (0.12 + rng() * 0.24),
          0.77 + rng() * 0.36,
        )
      }
      const limb = new T.TubeGeometry(link, 26, width * 0.018, 8)
      const points = limb.getAttribute('position')
      for (let i = 0; i < points.count; i++) {
        const s = Math.floor(i / 9) / 26
        const ctr = link.getPointAt(s)
        const v = new T.Vector3()
          .fromBufferAttribute(points, i)
          .sub(ctr)
          .multiplyScalar(0.893 + 0.916 * s + s * s * 1.28 + rng() * 0.24)
        points.setXYZ(i, ctr.x + v.x, ctr.y + v.y, ctr.z + v.z)
      }
      this.branches.push(limb)
      const rough = this.paint(
        'varying vec3 n; varying vec2 g; void main(){ n=normal; g=uv; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
        'uniform sampler2D wood; varying vec3 n; varying vec2 g; void main(){vec3 c=texture2D(wood,vec2(.166+g.y*.12,g.x)).rgb; gl_FragColor=vec4(c*(.48+1.02*max(0.,dot(n,vec3(-.43,.904,-.2)))),1.);}',
        { wood: { value: this.plates.trunk } },
      )
      this.landscape.add(new T.Mesh(limb, rough))
    }
  }
  prepare(gl: T.WebGLRenderer) {
    gl.setRenderTarget(this.target)
    gl.compile(this.landscape, this.lens)
    gl.setRenderTarget(null)
    gl.compile(this.overlay, this.ortho)
  }
  resize(f: Frame) {
    const { width, height, portrait } = f
    const ratio = Math.min(this.mobile ? 1.56 : 1.12, Math.sqrt(1510000 / (width * height)))
    this.target.setSize(Math.round(width * ratio), Math.round(height * ratio))
    this.u.screen.value.set(width, height)
    for (const cam of [this.lens, this.shutter]) {
      cam.aspect = width / height
      cam.fov = portrait ? 73 : 55
      cam.updateProjectionMatrix()
    }
  }
  private camera(cam: T.PerspectiveCamera, t: number, steer: number, pan: number) {
    const v = vector(t, steer)
    const turn = vector(t + 0.24, steer).yaw - v.yaw
    const bank = clamp(1.28 * turn + 0.11 * steer * v.wing, -0.31, 0.31)
    cam.position.set(v.p.x, v.p.y, v.p.z)
    cam.rotation.set(v.pitch, -v.yaw - pan * 0.019 * v.wing, -bank * 0.533, 'YXZ')
    cam.updateMatrixWorld()
    return { ...v, bank }
  }
  render(gl: T.WebGLRenderer, f: Frame, macro: Macro, t: number, steer: number, pan: number, still: boolean) {
    const cam = this.lens,
      prev = this.shutter,
      u = this.u
    const { p, bank, wing, speed } = this.camera(cam, t, steer, pan)
    this.camera(prev, Math.max(0, t - 1 / 87), steer, pan)
    this.time.value = t
    u.previous.value
      .copy(prev.projectionMatrix)
      .multiply(prev.matrixWorldInverse)
      .multiply(cam.matrixWorld)
      .multiply(cam.projectionMatrixInverse)
    this.ray.copy(cam.matrixWorld).setPosition(0, 0, 0).multiply(cam.projectionMatrixInverse)
    u.lensData.value.set(cam.near, cam.far, Math.min(1.61, Math.max(0.06, p.z - HOLLOW_Z)), Number(!f.portrait && !f.low))
    u.fly.value = wing
    u.blur.value = still ? 0 : 1
    const landing = smooth((t - 10.56) / 1.24)
    const x =
      f.width *
      (0.506 +
        (steer * 0.107 + 0.031 * Math.sin(t * 2.46) + bank * 0.165) * wing -
        landing * 0.227 * (f.portrait ? 1.38 : 0.86))
    // Track closer on a wide monitor. The square target includes the full
    // wingspan. The foreshortened body is about two fifths of its height.
    const close = !f.portrait && !f.low ? 1 - smooth((t - 9.24) / 1.63) : 0
    const y = f.height * (0.614 + (f.portrait ? 0.022 : 0) + Math.sin(t * 3.67) * 0.019 * wing - 0.039 * landing - .052 * close)
    const wide = Math.min(f.height * (0.428 - 0.077 * speed), f.width * (f.portrait ? 0.682 : 0.364))
    const size = wide + close * (Math.min(f.height * (.692 - .075 * speed), f.width * .544) - wide)
    u.bee.value.set(x, y, size * (1 - landing * 0.42), 0)
    u.scout.value = macro.scout(gl, t, bank * 1.63 + landing * 0.344, 0.2, 0, 0, wing, bank)
    gl.setRenderTarget(this.target)
    gl.clear()
    gl.render(this.landscape, cam)
    gl.setRenderTarget(null)
    gl.clear()
    gl.render(this.overlay, this.ortho)
  }
  dispose() {
    this.target.dispose()
    for (const geo of [this.flat, this.plane, this.oak, this.tuft, this.soil]) geo.dispose()
    for (const limb of this.branches) limb.dispose()
    for (const material of this.materials) material.dispose()
  }
}
