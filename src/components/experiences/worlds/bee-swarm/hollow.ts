import * as T from 'three'
import { type Frame, options, entrance } from './layout'
import { type Point, smooth } from './model'
import { hollow, Walk } from './walk'
import { SMALL, LARGE } from './decision'
import type { Patch } from './macro'

export const fullscreen = /* glsl */ `
varying vec2 uvTop;
void main() {
  uvTop=vec2(uv.x,1.-uv.y);
  gl_Position=vec4(position.xy,0.,1.);
}
`

const common = /* glsl */ `
uniform sampler2D trunk;
uniform vec2 screen, pan;
uniform vec4 place;
uniform float time, portrait, alpha, wideView;
varying vec2 uvTop;
float square(float x) { return x*x; }
float sat(float x) { return clamp(x,0.,1.); }
float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  p3 += dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
const vec2 lip = vec2(.486,.516);
const vec3 gold = vec3(1.,.716,.366);
mat2 spin(float a){float s=sin(a),c=cos(a);return mat2(c,s,-s,c);}
vec3 finish(vec3 c) {
  vec2 d=uvTop-.5;
  return c * (1.054-.52*dot(d,d)) + (hash(gl_FragCoord.xy)-.5)*.012;
}
`
// Follow the sides of the same oak around the opening. The compressed
// horizontal coordinate approaches the edge of the bark without mirroring
// another entrance. A second, closer crop catches the finer raised flakes.
const surround = /* glsl */ `
vec3 outerBark(vec2 point, float k) {
  vec2 surface = (point-pan*.46) / (screen.y*(1.54-.39*k));
  float edge = smoothstep(.294,.837,abs(surface.x));
  surface.y += .056*sin(surface.x*3.31)+.031*surface.x;
  vec2 coord = lip+vec2(.47*tanh(surface.x*1.81),.467*tanh(surface.y*2.22));
  vec2 closer = vec2(.542+.327*abs(surface.x),.521+.582*surface.y);
  closer.y+=.078*sin(surface.x*3.98+.124);
  closer.x+=.021*sin(closer.y*5.7)+.036*surface.y;
  closer.x=.635+.36*(1.-abs(mod((closer.x-.635)/.36,2.)-1.));
  vec3 timber=textureLod(trunk,coord,.53+edge*1.16).rgb;
  vec3 ridges=textureLod(trunk,closer,.35+.73*edge).rgb;
  return mix(timber,ridges*(.76+.49*timber),edge);
}
`
const inside =
  common + surround +
  /* glsl */ `
uniform sampler2D cavity, stamps, worker;
uniform vec4 scout;
uniform float reveal;

float particles(vec2 p, float t) {
  vec2 cell=floor(p);
  float seed=hash(cell);
  vec2 local=fract(p)-.5;
  local += .365*vec2(cos(seed*127.+.65*t),sin(seed*81.+.89*t));
  return square(seed) * exp(-dot(local,local)*mix(69.,868.,seed))*(.42+.37*sin(seed*37.-t));
}
void main(){
  vec2 p=(uvTop*screen-place.xy)/place.zw;
  // A cut through the oak. Separate the lip at the front of the cut from
  // the concave back wall, where the bee leaves her trail.
  vec2 uv=p+.5;
  vec2 v=vec2(p.x*1.86,p.y*2.04);
  v.x *= 1.14 - .23*sin(5.6*uv.y-1.24) + .31*max(0.,-p.y);
  float r=length(v);
  float deep = 1. - smoothstep(.37,.99,r);
  vec2 back=uv + deep * pan / place.zw * .25;
  vec3 bark = textureLod(trunk,vec2(.29,.445)+p*vec2(.24,.63),2.46).rgb;
  vec3 timber = texture2D(cavity,back).rgb;
  vec2 windowPos=vec2(.104,.442);
  vec2 ray = (back-windowPos)*vec2(1.,1.5);
  float down=ray.y-.644*ray.x;
  float width=.011+.084*max(0.,ray.x);
  float shaft=exp(-square(down/width))*smoothstep(-.012,.019,ray.x)*exp(-4.2*max(0.,ray.x));
  float glow=exp(-16.*length(ray));
  float slit=exp(-square(ray.x/.009)-square(ray.y/.036));
  vec2 dust=vec2(back.x,back.y*1.5);
  vec2 mote=dust-pan/place.zw*.83;
  float nearDust=particles(7.3*mote+vec2(-.166,.118)*time,time*.63);
  float fleck=particles(13.*dust+vec2(.19,-.14)*time,time)+particles(dust*26.-vec2(.09,.046)*time,time*1.18);
  float light=.114+.29*exp(-3.*r*r)+.62*glow + .42*shaft;
  vec3 shade = vec3(.009,.007,.006) + timber * vec3(1.,.95,.876)*light;
  // The shaft reflects off the ridges of the timber. Specks of dust are
  // strongest inside it, with just a little scattered light elsewhere.
  shade += gold*(.21*shaft+.086*glow+slit) + (fleck*(.093+.26*glow+shaft*4.1)+nearDust*(.047+1.81*sqrt(shaft)))*gold;
  vec2 s=(back-scout.xy)*vec2(1.,1.5);
  float trail=textureLod(stamps,back,.53).r, spread=textureLod(stamps,back,2.68).r;
  float close = exp(-11.*length(s));
  float touched = .278*trail+.294*spread;
  shade += (gold*.33+timber*.74)*(close*.60+touched)*(1.-.76*reveal);
  float wave = 1.-smoothstep(.0,.72,r-1.88*reveal+.71);
  float rim = smoothstep(.57,1.12,r);
  vec3 bounce = timber*(.68+.27*rim) + gold*.062*(rim + trail);
  shade += wave * bounce;
  shade += timber*gold*.21*exp(-square((r-1.66*reveal+.19)/.195))*sin(3.14159*reveal);
  float end = smoothstep(.35,.5,abs(p.y));
  float seam = smoothstep(.38,.502,max(abs(p.x),abs(p.y)));
  vec3 c=mix(shade,bark*(.064+.19*reveal)*(1.-.67*end),seam);
  c *= 1.-.84*smoothstep(.87,1.69,r);
  if(wideView>.5){
    vec2 wall=uvTop*screen-place.xy;
    vec3 grain=outerBark(wall,reveal);
    // Warm spill strongest on the left lip, falling across the grain.
    // The dark groove separates the exposed cavity from the bark.
    vec2 outside=vec2((wall.x+place.z*.5)/screen.y,uvTop.y-.435);
    float bounceOut=exp(-dot(outside,outside)*4.5);
    float grazed=exp(-square((outside.y-.25*outside.x)/.312));
    // The boundary follows the pear shape of the cavity, with raised
    // splinters catching light right into its surrounding groove.
    vec2 q=abs(p)*vec2(2.04+.29*smoothstep(.0,.44,-p.y),2.02);
    vec2 q2=q*q;
    float radius=sqrt(q2.x+q2.y-.58*q2.x*q2.y/(.001+q2.x+q2.y));
    radius+=.034*(grain.r-timber.r)+.012*sin(24.*p.x+13.*p.y);
    float edge=smoothstep(.849,1.,radius);
    float edgeLight=.263+.123*bounceOut+.12*grazed+.061*reveal;
    vec3 warm=grain*vec3(1.,.85,.683)*(edgeLight+.111*(grain.r-.46));
    c=mix(shade,warm,edge)*(1.-.43*exp(-square((radius-1.)/.075)));
  }
  c += vec3(.01,.008,.006);
  // A soft occlusion lobe under the abdomen plus a second shadow cast
  // away from the entrance, both turning with the worker's feet.
  vec2 screenBee = place.xy + (scout.xy-.5)*place.zw - deep*pan*.25;
  vec2 local=(uvTop*screen-screenBee)/scout.z;
  vec2 body = spin(-scout.w)*(local-vec2(.026,.022));
  vec2 castShadow = spin(-scout.w)*(local-vec2(.12,.058));
  c *= 1.-min(.93,.71*exp(-square(body.x/.19)-square(body.y/.32))+.46*exp(-square(castShadow.x/.25)-square(castShadow.y/.37)));
  vec4 bee=texture2D(worker,vec2(local.x,-local.y)+.5);
  vec3 pigment=bee.rgb*vec3(.85,.739,.645);
  c = c*(1.-bee.a) + pigment*(.96+.18*reveal);
  gl_FragColor=vec4(finish(c),alpha);
}
`

const vote =
  common +
  /* glsl */ `
uniform vec4 openings;
uniform sampler2D field, leaders;
uniform float unit, swap;
vec3 aperture(vec2 coord, float wide, float right) {
  vec2 q = spin(right*.689-.302)*coord*vec2(1.-2.*right,1.);
  // The small opening is 1/6 the area of the large one. Retain the
  // surrounding bark as the lip moves instead of rescaling the tree.
  float size = mix(${Math.sqrt(SMALL / LARGE)},1.,wide);
  float d = length(q*vec2(1.,.776));
  float shift = .278*(1.-size);
  float distanceFromCentre = mix(d/size,d+shift*(1.-smoothstep(.275,.893,d)),smoothstep(.26*size,.34*size,d));
  vec2 wood = q * distanceFromCentre/max(.0001,d)*vec2(.248,.354);
  vec2 sampleAt = lip+wood;
  sampleAt = 1.-abs(mod(sampleAt,2.)-1.);
  vec3 grain = texture2D(trunk,sampleAt).rgb;
  grain *= mix(vec3(1.,.973,.905),vec3(.952,1.,1.026),right) * (.57+.53*exp(-d*d));
  vec2 chip = coord + vec2(.317 - .60*right,.378);
  chip = spin(.324+right*.76)*chip;
  float fleck = hash(floor(chip*239.));
  chip.x+=sin(chip.y*93.+right)*.0041;
  chip.y+=cos(chip.x*82.)*.0035;
  float stroke = length(chip*vec2(.95,1.09)) + fleck*.012;
  vec3 dab = mix(vec3(1.,.228,.133),vec3(.186,.824,1.),right);
  grain=mix(grain,dab*(.86+fleck*.19+.41*grain.r),1.-smoothstep(.058,.072,stroke));
  return grain;
}
void main(){
  vec2 p=screen*uvTop;
  vec2 wall=p-.23*pan;
  vec2 a=(wall-openings.xy)/unit, b=(wall-openings.zw)/unit;
  float pick = smoothstep(-.079,.087,length(a)-length(b));
  vec3 oak=mix(aperture(a,1.-swap,0.),aperture(b,swap,1.),pick);
  vec2 rel=(p-place.xy-pan)/place.z;
  vec2 uv=rel*vec2(1.,-1.)+.5;
  float edge=mix(uvTop.x-.461,uvTop.y-.46,portrait);
  edge+=.009*sin(44.*rel.x+66.*rel.y)+.018*cos(16.*rel.x+18.*rel.y);
  float defocus=clamp(.18+dot(rel,rel)*6.,.12,3.);
  vec4 base=textureLod(field,1.-abs(mod((uv+pan*vec2(.42,-.42)/place.z)*1.15,2.)-1.),defocus+.91);
  vec4 base2=textureLod(field,1.-abs(mod(.181-uv-pan*vec2(.68,-.68)/place.z,2.)-1.),defocus+1.26);
  vec4 top=textureLod(leaders,uv,defocus*.51);
  vec4 shade=textureLod(leaders,uv-vec2(.023,-.016),4.12);
  vec3 content=(vec3(.128,.075,.038)*(1.-base2.a)+base2.rgb*.58)*(1.-base.a)+base.rgb*.826;
  content*=1.-.82*shade.a;
  content=content*(1.-top.a)+top.rgb;
  content*=1.105-.85*dot(rel,rel);
  vec3 c=mix(oak,content,smoothstep(-.062,.077,edge+.041*(base.a-.5)+.046*top.a));
  gl_FragColor=vec4(finish(c),alpha);
}`

const wait =
  common + surround +
  /* glsl */ `
void main(){
  vec2 d=(uvTop*screen-place.xy) / vec2(place.z,place.z/1.5);
  vec2 uv=d+lip;
  float pull=smoothstep(.101,.345,length(d));
  uv+=pan / place.z * (pull*.47);
  float level=clamp(2.*log2(1.+dot(d,d)*14.),0.,4.);
  // Continue the out-of-focus grain beyond the plate on tall displays.
  // Keep the sampled central opening unique even on ultrawide screens.
  vec2 folded=1.-abs(mod(uv,2.)-1.);
  vec2 outer=.127+.121*sin(vec2(2.82,4.43)*uv+.089*sin(uv.yx*35.));
  vec3 wood=textureLod(trunk,folded,level).rgb;
  wood=mix(wood,textureLod(trunk,outer,3.85).rgb,smoothstep(.38,.668,length(d)));
  wood*=vec3(1.078,1.035,.965)*(1.1-.68*pull);
  if(wideView>.5){
    vec2 point=uvTop*screen-place.xy;
    vec3 grain=outerBark(point,.72);
    float warm=.53+.206*exp(-square((uvTop.y-.416-.23*d.x)/.33));
    float falloff=smoothstep(.212,.375,length(d));
    vec3 ridges=grain*vec3(1.065,.975,.856)*(warm+.18*(grain.r-.42));
    wood=mix(wood,ridges,falloff);
  }
  gl_FragColor=vec4(finish(wood),alpha);
}`

/** The same wood is seen on the approach, in section, compared in pairs
 * and finally swarming with investigators outside the opening. */
export class Hollow {
  private u = {
    screen: { value: new T.Vector2() },
    pan: { value: new T.Vector2() },
    portrait: { value: 0 },
    wideView: { value: 0 },
    time: { value: 0 },
    place: { value: new T.Vector4() },
    alpha: { value: 1 },
    cavity: { value: null as T.Texture | null },
    trunk: { value: null as T.Texture | null },
    stamps: { value: null as T.Texture | null },
    worker: { value: null as T.Texture | null },
    scout: { value: new T.Vector4() },
    reveal: { value: 0 },
    field: { value: null as T.Texture | null },
    leaders: { value: null as T.Texture | null },
    openings: { value: new T.Vector4() },
    swap: { value: 0 },
    unit: { value: 1 },
  }
  private program(fragmentShader: string) {
    return new T.ShaderMaterial({
      uniforms: this.u,
      vertexShader: fullscreen,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
      transparent: true,
    })
  }
  private inside = this.program(inside)
  private vote = this.program(vote)
  private outside = this.program(wait)
  private stamp?: T.DataTexture
  readonly mesh = new T.Mesh(new T.PlaneGeometry(2, 2), this.inside)
  constructor() {
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 5
  }
  prepare(gl: T.WebGLRenderer, camera: T.Camera, shot: 'measure' | 'vote' | 'quorum') {
    const previous = this.mesh.material
    this.mesh.material = shot === 'measure' ? this.inside : shot === 'vote' ? this.vote : this.outside
    gl.compile(this.mesh, camera)
    this.mesh.material = previous
  }
  set(frame: Frame, time: number, pan: Point, trunk: T.Texture, alpha = 1) {
    const u = this.u
    this.mesh.visible = true
    u.trunk.value = trunk
    u.time.value = time
    u.alpha.value = alpha
    u.portrait.value = Number(frame.portrait)
    u.wideView.value = Number(!frame.portrait && !frame.low)
    u.screen.value.set(frame.width, frame.height)
    u.pan.value.set(pan.x, pan.y)
  }
  measure(f: Frame, walk: Walk, angle: number, reveal: number, pan: Point, cavity: T.Texture, worker: T.Texture) {
    this.mesh.material = this.inside
    const u = this.u,
      area = hollow(f, reveal, pan)
    if (this.stamp?.image.data !== walk.map) {
      this.stamp?.dispose()
      this.stamp = new T.DataTexture(walk.map, walk.w, walk.h, T.RedFormat)
      this.stamp.minFilter = T.LinearMipmapLinearFilter
      this.stamp.magFilter = T.LinearFilter
      this.stamp.generateMipmaps = true
      this.stamp.needsUpdate = true
      u.stamps.value = this.stamp
    }
    if (u.scout.value.x !== walk.point.x || u.scout.value.y !== walk.point.y) this.stamp.needsUpdate = true
    u.cavity.value = cavity
    u.worker.value = worker
    const side = Math.min(area.height * 0.182, f.width * 0.268) * (1 - 0.31 * smooth(reveal))
    u.scout.value.set(walk.point.x, walk.point.y, side, angle)
    u.reveal.value = smooth(reveal)
    u.place.value.set(area.x, area.y, area.width, area.height)
  }
  compare(f: Frame, side: number, patch: Patch) {
    this.mesh.material = this.vote
    const u = this.u,
      { first, second, unit, x, y, side: width } = options(f)
    u.openings.value.set(first.x, first.y, second.x, second.y)
    u.unit.value = unit
    u.swap.value = 1 - side
    u.field.value = patch.field
    u.leaders.value = patch.listeners
    u.place.value.set(x, y, width, 0)
  }
  quorum(f: Frame, pan: Point) {
    this.mesh.material = this.outside
    const { x, y, breadth } = entrance(f, pan)
    this.u.place.value.set(x, y, breadth, 0)
  }
  dispose() {
    this.mesh.geometry.dispose()
    this.stamp?.dispose()
    this.inside.dispose()
    this.outside.dispose()
    this.vote.dispose()
  }
}
