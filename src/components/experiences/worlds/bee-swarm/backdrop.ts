import * as T from 'three'
import { oak, PATCH_MM, SCOUT_MM, type Frame } from './layout'
import type { Point, Pose, Site } from './model'
import type { Patch } from './macro'

const fragmentShader = /* glsl */`
uniform sampler2D bough, meadow, glade, oak, patchMap, beeMap, listeners;
uniform vec2 screen, parallax;
uniform float branch, shade;
uniform vec3 root;
uniform vec3 blend;
uniform vec4 board, compass, tree, spot, scout, run;
uniform float upright;
varying vec2 vUv;
float sat(float v) { return clamp(v,0.,1.); }
float square(float v) { return v*v; }
mat2 turn(float r) { float c = cos(r), s = sin(r); return mat2(c,s,-s,c); }
float grain(vec2 p) { return fract(52.982 * fract(dot(p,vec2(.06711056,.00583715)))); }
vec3 limb(vec2 p) {
  vec2 uv = (p - board.xy) / board.zw;
  // The branch, the bank of apple trees and the far hillside occupy
  // distinct depths. Register the branch with the feet at all times.
  float trunk = 1. - smoothstep(.294,.392,uv.y);
  float orchard = .17 + .32*smoothstep(.50,.91,uv.y);
  float sway = branch * (1.04 - .94*uv.x);
  uv -= (parallax * mix(orchard,1.,trunk) + vec2(0.,sway*trunk)) / board.zw;
  vec3 c = texture2D(bough,uv).rgb;
  if (upright > .5 && uv.y < .145) {
    float shade = smoothstep(-.028,.145,uv.y);
    vec3 canopy = textureLod(bough,vec2(uv.x-.27,.117 - uv.y),5.4).rgb;
    c = mix(canopy * vec3(.53,.51,.42), c * (.55 + .45 * shade), shade);
  }
  vec2 d = (p - root.xy) / root.z;
  // Where the uppermost feet meet the bark the light cannot get in.
  float contact = exp(-square((d.y + 4. + .04 * d.x) * .039) - pow(abs(d.x) / 139., 4.));
  c *= 1. - .62 * contact * shade;
  return c;
}
vec3 wide(vec2 p) {
  vec2 size = max(screen.y,screen.x / 1.5) * vec2(1.5,1.) * mix(1.531,1.04,upright);
  vec2 uv = vec2(mix(.422,.445,upright),.64) + (p - screen * vec2(.5,mix(.706,.646,upright))) / size;
  uv.x += max(0.,.75-screen.x/screen.y) * .048;
  float near = max(smoothstep(.605,.776,uv.y),smoothstep(.594,.72,uv.x));
  uv -= parallax * (.14 + .78 * near) / size;
  vec3 light = texture2D(meadow, uv).rgb;
  return light * vec3(.971,1.,1.05);
}
float line(vec2 p, vec2 a, vec2 b, float w) {
  vec2 d=b-a;
  float v=length(p-a-d*sat(dot(p-a,d)/max(.001,dot(d,d))));
  return 1. - smoothstep(w-.57,w+.61,v);
}
float disk(vec2 d,float r) { return 1. - smoothstep(r-.68,r+.68,length(d)); }
float dash(vec2 p,vec2 a,vec2 b,float w) {
  return line(p,a,b,w) * smoothstep(.27,.62,cos(length(p-a)*1.1));
}
// The same signed angle on the two planes makes the mapping legible.
float angleMark(vec2 v, float r) {
  float a = sign(run.x) * atan(v.x,-v.y);
  float stroke = 1. - smoothstep(.36,1.25,abs(length(v)-r));
  return stroke * step(.0,a) * step(a,abs(run.x)) * smoothstep(0.,.14,abs(run.x));
}
vec3 orchard(vec2 p) {
  vec2 origin = compass.xy;
  vec2 sun = vec2(origin.x,compass.z);
  float height = max(screen.y * mix(1.132,.632,upright),screen.x * mix(.728,1.285,upright));
  // Register the real disc on the plate to the upper end of the bearing.
  vec2 uv = (p - sun) / vec2(height*1.5,height) + vec2(.502,.331);
  uv -= parallax * smoothstep(.41,.8,uv.y) / vec2(height*1.5,height);
  uv.y = .997 - abs(.997 - uv.y);
  // Explicit mip level keeps adjacent fragments on both sides of the coat identical.
  vec3 c = textureLod(glade,uv,.34).rgb;
  float altitude = smoothstep(.38,.46,uv.y);
  c *= mix(vec3(.726,.826,.911),vec3(.957,1.,.918),altitude);
  float s=distance(p,sun)/clamp(height*.0082,5.4,16.);
  c += vec3(.197,.122,.021)*exp(-square(s*.224));
  c += vec3(.112,.057,.026)*exp(-square(s*.465));
  c = mix(c,vec3(1.32,1.207,1.014),1.-smoothstep(.859,1.049,s));
  return c;
}
vec3 target(vec2 p, vec3 c) {
  vec2 origin = compass.xy;
  vec2 sun = vec2(origin.x,compass.z);
  float height = max(screen.y * mix(1.132,.632,upright),screen.x * mix(.728,1.285,upright));
  vec2 shadow = (p-tree.xy) / tree.z;
  c *= 1. - .53 * exp(-square(shadow.y * 14.) - square(shadow.x * 3.));
  vec2 d = p - origin, e = tree.xy - origin;
  vec3 ink = vec3(1.,.956,.81);
  float vertical = dash(p,origin,sun + vec2(0.,height * .015),1.03);
  float path = line(d,vec2(0.),e,1.17);
  vec3 shadowInk = vec3(.102,.061,.017);
  c = mix(c, shadowInk, .52 * max(line(d,vec2(0.),e,2.08),line(p,origin,sun+vec2(0.,height*.018),1.65)*vertical));
  float skyLight = 1.-smoothstep(.68,.93,(p.y-sun.y)/(origin.y-sun.y));
  c = mix(c, mix(ink,shadowInk,.72*skyLight), vertical);
  c = mix(c, vec3(1.,.81,.404),path);
  vec2 st = (p - tree.xy)/tree.z + vec2(.5,.94);
  if (min(st.x,st.y) > 0. && max(st.x,st.y) < 1.) {
    float mip = max(0.,log2(195./tree.z));
    vec4 leaf = textureLod(oak, st,mip);
    float back = smoothstep(.0,.67,(tree.y - sun.y)/max(1.,screen.y - sun.y));
    vec3 colour = leaf.rgb * vec3(.91,.9,.844) * (1. + .334 * back);
    float rim = 1. - textureLod(oak,st - vec2(.012,.016),mip).a;
    colour += vec3(.33,.229,.079) * rim * (.36 + .64 * back);
    c = mix(c,colour,leaf.a);
  }
  // Carry the bearing through the foliage when the target is behind the origin.
  c = mix(c,ink,vertical*(.63-.434*skyLight));
  c = mix(c,vec3(1.,.817,.413),path*.93);
  c = mix(c,shadowInk,disk(d,5.25));
  c = mix(c,ink,disk(d,3.57));
  float arc = angleMark(d,clamp(length(e)*.42,10.,30.));
  c = mix(c,vec3(1.,.78,.34),arc*(.61+.32*tree.w));
  float rad = 5.65 + 1.3 * tree.w;
  float foot = distance(p,tree.xy);
  c = mix(c, vec3(.16,.081,.016), .64 * (1. - smoothstep(rad,rad+3.,foot)));
  c = mix(c, vec3(1.,.965,.86), disk(p - tree.xy, rad+1.1));
  c = mix(c, vec3(.98,.55,.079), disk(p - tree.xy, rad-1.3));
  return c;
}
// The same camera rolls from the dark edge of the hanging cluster to its
// near surface. Map the local shadow back from the moving legs into the coat.
vec3 closeUp(vec2 p) {
  vec2 delta = p - spot.xy;
  vec2 q = vec2(delta.x,-delta.y) / spot.z;
  vec2 uv = q / spot.w + .5;
  vec2 axis = mix(vec2(1.,0.),vec2(0.,1.),upright);
  vec2 radial = delta / compass.w;
  float across = dot(radial,axis), along = dot(radial,axis.yx);
  float edge = mix(across + .609,(p.y - .46 * screen.y) / compass.w,upright)
    - .061 * along * along + .024 * sin(9. * along-1.2) + .018 * cos(16. * along);
  // Beyond .19 the patch fully covers even the widest gap in the coat.
  vec3 slope = vec3(0.);
  if (edge < .19) slope = orchard(p);
  if (edge < -.245) return target(p,slope);

  // The outer row dissolves into real gaps between feet. A dim second row
  // fills gaps further inside. Blur grows away from the plane of focus.
  float soft = clamp(.39 + .087 * length(q) + .28 * (1. - blend.y) + 1.14 * (1. - smoothstep(.0,.25,edge)), .32, 3.53);
  vec2 coords = 1. - abs(mod(uv,2.) - 1.);
  vec4 field = textureLod(patchMap, coords, soft);
  vec4 deep = textureLod(patchMap, .94 - coords * .902 + vec2(.053,-.049),soft + .81);
  vec3 under = deep.rgb * .59 + vec3(.092,.059,.042) * (1. - deep.a);
  float weight = smoothstep(-.166,.115,edge + .077 * (field.a + deep.a - .95));
  vec2 near = turn(-scout.z) * (q - scout.xy);
  vec2 offset = turn(-scout.z) * (q - scout.xy - vec2(1.79,-1.62));
  // Project the shadow every frame, independently of the neighbours' poses.
  float falloff = .48 * exp(-square(near.x/2.25)-square(near.y/6.02))
                + .26 * exp(-square(offset.x/4.17)-square(offset.y/7.46));
  vec3 coat = field.rgb * (1. - falloff) + under * (1. - field.a);
  vec4 group = textureLod(listeners,uv,clamp(.184+.038*length(q),.33,2.3));
  float shadow = textureLod(listeners,uv + vec2(-.017,.019),4.45).a;
  coat *= 1. - .79 * shadow;
  coat = coat*(1.-group.a) + group.rgb * 1.14;
  float core = exp(-square(near.x/2.71)-square(near.y/6.36));
  float wing = exp(-square((near.y+2.)/4.35)-square(near.x/4.02));
  float shade = .72 * core + .24 * wing + .40 * exp(-square(offset.x/3.38)-square(offset.y/7.4));
  float lit = .46 + .26 * exp(-1.8 * dot(radial,radial)) + .25 * exp(-square((edge-.02)*8.));
  vec3 result = coat * vec3(1.,.954,.892) * lit * (1. - min(.95,shade));
  result += vec3(.021,.012,.006);
  vec3 c = edge < .32 ? target(p,mix(slope,result,weight)) : result;
  if (dot(delta,delta) > square(run.y + 12.)) return c;
  vec2 dir = vec2(sin(run.x),-cos(run.x));
  vec2 normal = vec2(-dir.y,dir.x);
  vec2 tip = dir * run.y;
  float uprightLine = dash(delta,vec2(0.),vec2(0.,-run.z),1.04);
  float route = line(delta,-dir * run.w,tip,.98);
  float end = max(line(delta,tip,tip + normal*4.3-dir*8.,1.1),line(delta,tip,tip - normal*4.3-dir*8.,1.1));
  c = mix(c, vec3(1.,.964,.837),.80*uprightLine);
  float strength = max(tree.w,scout.w);
  float signal = max(route * (.51 + .49 * strength),end * (.8 + .2 * strength));
  vec3 amber = vec3(1.,.78,.34);
  c = mix(c, amber, signal);
  float arc = angleMark(delta,run.y * .49);
  c = mix(c, amber, arc * (.59 + strength * .35));
  float progress = dot(vec2(scout.x,-scout.y),dir) * spot.z;
  float track = 1. - smoothstep(progress-4.,progress+4.,dot(delta,dir));
  float trace = line(delta,-dir*run.w,tip,1.87) * track;
  c = mix(c, amber, .56 * trace * scout.w);
  return c;
}
void main() {
  vec2 p = vec2(vUv.x,1.-vUv.y) * screen;
  vec3 c = vec3(0.);
  if (blend.x > .0001) c += blend.x * limb(p);
  if (blend.y > .0001) {
    vec3 surface = closeUp(p);
    // The resolved render target has premultiplied colour at the wing edges.
    vec2 mm = (p - spot.xy) * vec2(1.,-1.) / spot.z;
    vec4 worker = texture2D(beeMap,(mm - scout.xy) / ${SCOUT_MM}. + .5);
    c += blend.y * (worker.rgb + surface * (1. - worker.a));
  }
  if (blend.z > .0001) c += blend.z * wide(p);
  vec2 v = vUv - .5;
  c *= 1.038 - .43 * dot(v,v);
  c += (grain(gl_FragCoord.xy)-.5)*.011;
  gl_FragColor = vec4(c,1.);
}
`

export class Backdrop {
  private u = {
    bough: { value: null as T.Texture | null }, meadow: { value: null as T.Texture | null },
    glade: { value: null as T.Texture | null }, listeners: { value: null as T.Texture | null },
    parallax: { value: new T.Vector2() }, branch: { value: 0 }, shade: { value: 1 }, beeMap: { value: null as T.Texture | null },
    oak: { value: null as T.Texture | null }, patchMap: { value: null as T.Texture | null },
    root: { value: new T.Vector3() }, screen: { value: new T.Vector2() }, blend: { value: new T.Vector3() }, board: { value: new T.Vector4() },
    compass: { value: new T.Vector4() }, tree: { value: new T.Vector4() }, spot: { value: new T.Vector4() },
    scout: { value: new T.Vector4() }, run: { value: new T.Vector4() }, upright: { value: 0 },
  }
  private material = new T.ShaderMaterial({ uniforms: this.u, depthWrite: false, depthTest: false, fragmentShader,
    vertexShader: 'varying vec2 vUv;void main(){vUv = uv;gl_Position=vec4(position.xy,0.,1.);}' })
  readonly mesh = new T.Mesh(new T.PlaneGeometry(2,2),this.material)
  constructor() { this.mesh.frustumCulled = false }
  image(key: 'bough' | 'meadow' | 'glade' | 'oak', texture: T.Texture) { this.u[key].value = texture }
  set(frame: Frame, blend: T.Vector3, site: Site, pose: Pose, scale: number, reach: number, detail: Patch | null, active: boolean,
    pan: Point, branch: number, shade: number) {
    const u = this.u
    const { width, height, cx, cy, sunY, room, portrait, left, top, imageW, imageH } = frame
    u.root.value.set(frame.anchorX,frame.anchorY,frame.mm)
    u.screen.value.set(width,height); u.upright.value = portrait ? 1 : 0
    u.blend.value.copy(blend)
    u.board.value.set(left,top,imageW,imageH)
    u.compass.value.set(cx,cy,sunY,room)
    const tree = oak(frame, site)
    u.tree.value.set(tree.x, tree.y, tree.side, active ? 1 : 0)
    u.scout.value.set(pose.x,pose.y,-pose.angle,pose.waggle)
    u.parallax.value.set(pan.x,pan.y); u.branch.value = branch; u.shade.value = shade
    u.patchMap.value = detail?.field ?? null
    u.listeners.value = detail?.listeners ?? null
    u.beeMap.value = detail?.scout ?? null
    if (blend.y > 0) {
      u.spot.value.set(frame.focusX,frame.focusY,scale,PATCH_MM)
      u.run.value.set(site.bearing, reach, reach, reach * .76)
    } else u.spot.value.set(frame.anchorX,frame.anchorY,frame.mm,0)
  }
  dispose() { this.mesh.geometry.dispose(); this.material.dispose() }
}
