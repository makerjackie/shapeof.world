import { bind, layer, program, screenVertex, texture, type GL } from './gl'
import { lensGLSL, type Lens, type Pose } from './optics'
import { INK_GRAINS, setLens } from './flow'
import { focusPoint, radius, scan, WIDTH } from './loupe'
import type { Section } from './section'

export type Cut = { height: number; zoom: number; sheet?: Section | null; moved: boolean }

const slab = `
${lensGLSL}
uniform float level;
// This slab moves in the actual z direction. Its long edge follows the
// projection of the horizontal onto the section, even as the flow tilts.
const vec2 extent = vec2(31.8,11.32);
vec3 normal() {return normalize(axes[2]);}
vec2 localPoint(vec3 p) {
  vec3 n = normal(), right = normalize(vec3(n.z,0.,-n.x));
  vec3 delta = (p - room(vec3(0.,0.,level))) / length(axes[0]);
  return vec2(dot(delta,right),dot(delta,cross(n,right)));
}
`

// momentum.xy is only used as an intersection record while slicing. The
// third component distinguishes a hit at (0,0) from no passage this frame.
const stamp = `
${slab}
layout(location=1) in vec4 hit;
out float weight;
void main() {
  gl_PointSize = 4.8;
  vec2 xy = localPoint(room(vec3(hit.xy,level)));
  bool ink = hit.z>.5;
  gl_Position = vec4(ink ? xy/extent : vec2(3.),0.,1.);
  weight = .43 + .75*fract(float(gl_VertexID)*.73529);
}`
const dots = `
in float weight;
out vec4 result;
void main() {
  vec2 p = gl_PointCoord*2.-1.;
  float d = dot(p,p);
  result = weight*vec4(exp(-5.*d),.21*exp(-2.9*d),0.,0.);
}`

const glass = `
${slab}
in vec2 uv;
out vec4 result;
uniform sampler2D scene, marks;
uniform highp sampler2D strands;
uniform vec4 lens;
uniform vec2 target;
uniform float dpr, focus, stage;
float noise(vec2 p) { return fract(52.982*fract(dot(p,vec2(.06711,.00584)))); }
float edge(vec2 p) {
  vec2 d = abs(p) - extent + vec2(.57);
  return length(max(d,0.)) + min(max(d.x,d.y),0.) - .57;
}
float band(float dist,float w) {return 1.-smoothstep(.0,w,abs(dist));}
vec3 plate(vec2 css, vec3 original) {
  vec3 eye = vec3(0.,-6.2,camera.w);
  vec3 ray = normalize(vec3(css.x-camera.x,camera.z,camera.y-css.y));
  vec3 top = room(vec3(0.,0.,level)), n=normal();
  float unitSize=length(axes[0]), thick=.827*unitSize;
  float view = max(.035,dot(-ray,n));
  vec3 first = eye+ray*(dot(eye-top,n)/view);
  vec2 q = localPoint(first);
  vec2 q2 = localPoint(first+ray*(thick/view)+n*thick);
  float a = edge(q), b = edge(q2);
  float px = clamp(length(first-eye)/(unitSize*camera.z),.045,.37);
  if(min(a,b) > px*1.6) return original;
  vec3 bend = refract(ray,n,.662);
  vec3 inside = first + bend*thick/max(.18,dot(-bend,n));
  vec2 shift = (screen(inside)-css)/size*vec2(1.,-1.);
  float bevel = band(a,.195+px);
  vec2 dir = normalize(q/extent+.0001);
  vec2 through = uv + shift + dir*.009*bevel;
  vec3 transmitted = texture(scene,through).rgb;
  vec3 reflection = texture(scene,vec2(uv.x*.93+.027,.84-uv.y*.34)).rgb;
  float facing = pow(1.-view,4.);
  float glint = band(q.x-11.-.82*q.y,6.6)+.25*band(q.x-20.-.82*q.y,1.3);
  vec3 front = transmitted*vec3(.60,.747,.744);
  front = mix(front,reflection, .116+.46*facing);
  front += vec3(.035,.042,.039)*(.58+glint+facing);
  front += vec3(1.,.93,.70)*(.11+.09*facing)*glint;
  front += vec3(.6,.755,.76)*(.29*bevel+.16*band(a+.32,.18));
  vec2 at = .5+.5*q/extent;
  vec2 light = texture(marks,at).rg;
  float haze = .0;
  for(int i=0;i<8;i++) {
    float s=float(i)*.785398;
    haze += texture(marks,at+vec2(cos(s),sin(s))*vec2(.003,.009)).g;
  }
  front += vec3(1.,.50,.15)*haze*.114;
  front += vec3(1.5,1.18,.69)*light.r+vec3(1.,.7,.43)*light.g;
  // A pair of scribed rules run along the near bevel.
  float tick = min(abs(fract(q.x)-.5),abs(fract(q.x)+.5));
  float tickLength = abs(fract((q.x-.5)/5.+.5)-.5) < .05 ? .98 : .51;
  front += vec3(.51,.47,.4)*band(tick,.055+px*.45)*step(q.y+extent.y,.49+tickLength)*step(.49,q.y+extent.y);
  float side = (.71+.26*sin(q.x*.54))*(.67+.33*noise(floor(q*102.)));
  vec3 bottom = texture(scene,uv-5.*shift).rgb*.57 + vec3(.15,.294,.252)*side;
  bottom += vec3(.684,.832,.78)*(.84*band(b,px*1.42)+.26*band(b+.23,px));
  vec3 pane = mix(bottom,front,1.-smoothstep(-px,px,a));
  pane += vec3(1.,.94,.77)*(.38+.61*glint)*band(a,px*1.32);
  return mix(original,pane,1.-smoothstep(0.,1.2*px,min(a,b)));
}

// A turned, grooved loupe with a very dark velvet backing. The texture
// contains measured y coordinates in glass space, one channel per sheet.
vec3 magnify(vec2 p, vec3 base) {
  float r = length(p), angle = atan(p.y,p.x);
  float dx = 1./(lens.z*dpr), dust = noise(floor(gl_FragCoord.xy));
  if(r > 1.004) return base*(.58+.42*smoothstep(1.,1.16,r));
  float key = .5+.5*cos(angle-.84);
  float sky = pow(abs(cos(angle+.4)),6.);
  float streak = band(sin(angle-1.06),.28);
  vec3 brass = mix(vec3(.113,.058,.025),vec3(.91,.667,.317),key*.65+.38*sky);
  float grooves = .5+.5*sin(r*1747.+.46*dust);
  float cut = band(r-.966,.017)+.38*band(r-.917,.016);
  brass *= (.59+.31*grooves+.12*dust)*(1.-.87*cut);
  brass *= 1.-.40*band(r-.987,.004)*step(0.,sin(146.*angle));
  brass += vec3(1.,.844,.53)*(band(r-.941,.011)*(.34+streak)+band(r-.983,.004)*(.27+.56*sky));
  brass *= 1.-.63*smoothstep(.989,1.,r);
  vec2 st=p/.906;
  float u = clamp(st.x*.5+.5,0.,1.)*float(${WIDTH})-.5;
  int i=clamp(int(floor(u)),0,${WIDTH - 2});
  vec4 line=mix(texelFetch(strands,ivec2(i,0),0),texelFetch(strands,ivec2(i+1,0),0),fract(u));
  vec4 delta=abs(line-st.y)*lens.z;
  float d=min(min(delta.x,delta.y),min(delta.z,delta.w));
  float pin = noise(vec2(floor((st.x+.011*focus)*lens.z*.63),floor(st.y*lens.z*.6)));
  float speck = pow(dust,6.)*pow(pin,3.);
  float k=1.-smoothstep(.61,.94,r);
  vec3 inside = vec3(.089,.065,.048)+.072*base+vec3(.016,.023,.032)*key;
  inside += vec3(.104,.08,.042)*pow(max(0.,dot(p,vec2(.554,.833))),2.);
  inside += vec3(1.,.59,.185)*(.074*exp(-d*.038)+.53*exp(-d*.28)*(.22+dust));
  inside += vec3(1.,.91,.718)*exp(-d*1.08)*(.56+.66*pin+.19*dust);
  inside += vec3(1.5,.89,.48)*speck*(1.48*exp(-d*.081)+.11);
  inside += vec3(.91,.83,.68)*(.013*dust + .12*band(p.x-.62*p.y-.69,.29));
  // Mark the lower of the measured traces before the next enlargement.
  if(abs(stage-1.)<.19){
    float low = texelFetch(strands,ivec2(${WIDTH / 2},0),0).x;
    vec2 q = (st-vec2(0.,low))*.906*lens.z;
    float aim = clamp(size.x*.02,14.,28.);
    float ring = band(length(q)-aim,1.2);
    float tick = band(length(q)-aim-3.,1.)*step(.92,abs(cos(2.*atan(q.y,q.x))));
    inside += vec3(.96,.714,.39)*(.72*ring+tick)*band(stage-1.,.19);
  }
  inside *= .45+.55*k;
  inside += vec3(.94,.81,.55)*(.16+.27*sky)*band(r-.887,.0046);
  inside += vec3(1.,.86,.61)*.32*band(r-.864,.025)*step(.974,cos(angle*96.));
  return mix(mix(inside,brass,smoothstep(.904-dx,.904+dx,r)),base,smoothstep(1.-dx,1.+dx,r));
}
void main() {
  vec2 css = vec2(uv.x,1.-uv.y)*size;
  vec3 base=texture(scene,uv).rgb;
  vec3 colour=plate(css,base);
  if(target.x>0. && lens.w<1.){
    vec2 q=css-target;
    float r=clamp(size.x*.02,14.,28.);
    float outline=band(length(q)-r,1.4);
    float fine = band(length(q)-r-3.,1.)*step(.92,abs(cos(2.*atan(q.y,q.x))));
    colour+=vec3(.96,.714,.39)*(.74*outline+fine)*(1.-lens.w);
  }
  if(lens.w>.001){
    vec2 p=(css-lens.xy)*vec2(1.,-1.)/lens.z;
    colour = mix(colour,magnify(p,colour*.56),lens.w);
  }
  result=vec4(mix(base,colour,focus),1.);
}`

export function glazing(gl: GL) {
  const mark = program(gl, stamp, dots)
  const pane = program(gl, screenVertex, glass)
  const exposure = layer(gl), plate = layer(gl)
  const curves = texture(gl), data = new Float32Array(WIDTH * 4)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, WIDTH, 1, 0, gl.RGBA, gl.FLOAT, null)
  let at = -1, last: Section | null | undefined, scale = -1
  return {
    ready() { return mark.ready() && pane.ready() },
    record(l: Lens, pose: Pose, z: number, count: number, draw: (n: number) => void) {
      plate.clear(1344, 480, at !== z)
      at = z
      const u = mark.use()
      setLens(gl, u, l, pose)
      gl.uniform1f(u.level, z)
      draw(Math.min(count, INK_GRAINS))
    },
    capture(w: number, h: number) { exposure.clear(w, h) },
    print(l: Lens, pose: Pose, cut: Cut, dpr: number, opacity: number) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, gl.canvas.width, gl.canvas.height)
      const u = pane.use()
      setLens(gl, u, l, pose)
      gl.uniform1f(u.level, cut.height)
      gl.uniform1f(u.dpr, dpr)
      gl.uniform1f(u.focus, opacity)
      gl.uniform1f(u.stage, cut.zoom)
      bind(gl, u.scene, exposure.tex, 0)
      bind(gl, u.marks, plate.tex, 1)
      bind(gl, u.strands, curves, 2)
      const zoom = cut.zoom, section = cut.sheet
      const t = section ? Math.min(1, zoom * 3.6) : 0
      const [x, y] = section ? focusPoint(l, pose, section) : [-1, 0]
      gl.uniform2f(u.target, x, y)
      const rise = t * t * (3 - 2 * t)
      const cx = x + (l.camera[0] - x) * rise, cy = y + (l.height * (l.tall ? l.height < 740 ? .583 : .557 : .46) - y) * rise
      gl.uniform4f(u.lens, cx, cy, radius(l) * (.12 + rise * .88), t)
      if (section && t > 0 && (last !== section || scale !== zoom)) {
        last = section; scale = zoom
        scan(section, zoom, data)
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WIDTH, 1, gl.RGBA, gl.FLOAT, data)
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    erase() { at = -1 },
    dispose() {
      mark.dispose(); pane.dispose(); exposure.dispose(); plate.dispose(); gl.deleteTexture(curves)
    },
  }
}
