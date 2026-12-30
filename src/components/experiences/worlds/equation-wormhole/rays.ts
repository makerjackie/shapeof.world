import { LINES, POSTS } from './flags'
import { COUNT, MOUTH, RANGE } from './model'
import { DRIPS, FALL } from './weather'

export const common = /* glsl */ `
precision highp float;
precision highp int;
uniform vec4 film;       // size, principal point (in pixels, bottom up)
uniform vec4 camera;     // focus, r, signed proper distance, seconds
uniform vec3 bearing;    // sin, cos, turn relative to the opening
uniform vec4 flatDoor;   // centre, radius, visibility of the comparison
uniform highp sampler2D rayMap;
uniform sampler2D grain;
const float PI = 3.14159265359;
const float H = 1.33;
const float HALF = ${MOUTH.a};
const float RANGE = ${RANGE}.0;
const float N = ${COUNT}.0;
const vec2 chair = vec2(-2.87,-2.28);
const vec4 drops[3] = vec4[3](${DRIPS.map(drip => 'vec4(' + drip.join(',') + ')').join(',')});
const float fall = ${FALL};
const vec2 trunk = vec2(2.91,-2.58);

float azimuth(float b) {
  bool inner = b < 1.;
  float f = sqrt(abs(b - 1.) / (inner ? 1. : RANGE));
  float u = clamp(f * (N - .875) - .125, 0., N - 1.);
  ivec2 p = ivec2(int(u), inner ? 0 : 1);
  float a = texelFetch(rayMap,p,0).r;
  float z = texelFetch(rayMap,ivec2(min(p.x+1,int(N)-1),p.y),0).r;
  return mix(a,z,fract(u));
}

vec3 axis(bool pass) {
  return vec3(bearing.x,0., pass ? -bearing.y : bearing.y);
}
vec3 rightAxis(bool pass) {
  return vec3(bearing.y,0., pass ? bearing.x : -bearing.x);
}
float doorEdge(vec2 at) {
  float ca=cos(bearing.z),sa=sin(bearing.z);
  vec2 t=(at-flatDoor.xy)/flatDoor.z;
  if (abs(ca)<.002 || dot(t,t)>1.36) return -10.;
  float u=t.x/(ca+.28*t.x*sa);
  return (1.-length(vec2(u,t.y*(1.-.28*u*sa))))*flatDoor.z*abs(ca);
}
float sat(float x){ return clamp(x,0.,1.); }
float sq(float x){ return x*x; }
float hash(vec2 p){
  vec3 h = fract(p.xyx * vec3(.1031,.1030,.0973));
  h += dot(h, h.yzx + 33.33);
  return fract((h.x+h.y)*h.z);
}
vec4 noiseAt(vec2 p){ return texture(grain,p/256.); }
float wet(vec2 q) {
  vec2 id=q*vec2(2.17,4.53);
  id.x+=.5*mod(floor(id.y),2.);
  return smoothstep(.393,.51,noiseAt(q*1.47).x*.66+noiseAt(q*4.7).y*.21 +
    noiseAt(q*87.).b*.035 + hash(floor(id))*.085);
}
`

export const fullscreen = /* glsl */ `#version 300 es
void main() {
  gl_Position = vec4(gl_VertexID == 1 ? 3. : -1.,gl_VertexID == 2 ? 3. : -1.,0.,1.);
}
`

export const worlds = /* glsl */ `#version 300 es
${common}
uniform sampler2D courtMap;
uniform sampler2D passMap;
uniform sampler2D saved;
uniform bool reuse;
bool changing = false;
out vec4 color;
vec3 radialPixel, tangentPixel;
bool atRim = false;

// Longitude repeats across the back of the panorama. Unwrap the texture
// derivatives too, or mip selection paints a soft vertical seam there.
vec2 angularDerivative(vec3 d,vec3 gradient,float height) {
  float r2=max(.000001,dot(d.xz,d.xz));
  return vec2((d.x*gradient.z-d.z*gradient.x)/(r2*2.*PI),-gradient.y*inversesqrt(r2)/height);
}

vec3 panorama(sampler2D tex,vec3 d,float bottom,float rough) {
  vec2 uv = vec2(.5 + atan(d.x,-d.z)/(2.*PI), acos(clamp(d.y,-1.,1.))/(PI*.5 + bottom));
  if(atRim) {
    // A neighbour in the pixel quad may be on the opposite sky. Project
    // the angular footprint of this sub-ray instead of differencing those UVs.
    float h=PI*.5+bottom;
    return textureGrad(tex,uv,angularDerivative(d,radialPixel,h),angularDerivative(d,tangentPixel,h)).rgb;
  }
  vec2 dx=dFdx(uv), dy=dFdy(uv);
  dx.x-=round(dx.x);
  dy.x-=round(dy.x);
  return textureGrad(tex,uv,dx*rough,dy*rough).rgb;
}
vec3 peaks(vec3 d){ return panorama(passMap,d,.38,.89); }
vec3 wall(vec3 p){
  return panorama(courtMap,normalize(p),.32,.91);
}

// Intersect the four walls from the actual outgoing asymptote. The wet
// paving below the eaves has its own depth, normals and view dependence.
float boxDistance(vec3 o,vec3 d) {
  vec2 s = (vec2(5.04,4.7) - sign(d.xz)*o.xz) / max(abs(d.xz),vec2(.00001));
  return min(s.x,s.y);
}

float det2(vec2 p,vec2 q){return p.x*q.y-p.y*q.x;}
vec3 drift(vec3 o,vec3 d,bool foreground) {
  vec3 col = peaks(d);
  if (d.y >= -.048) return col;
  vec2 p = o.xz + d.xz * ((-H - o.y) / d.y);
  vec2 across = mat2(.914,.406,-.406,.914) * p;
  vec4 n = noiseAt(across * vec2(1.3,4.9));
  vec4 m = noiseAt(across * vec2(7.5,28.));
  vec4 s = noiseAt(p * 197.);
  float furrow = sin(across.y*5.+n.y*2. + m.x*.43);
  float sand = (n.x-.5)*.041 + (m.z-.5)*.047 + (s.r-.5)*.082 + furrow*.015;
  float slope = p.x+.47*p.y;
  float shade = .29*smoothstep(1.2,2.65,slope+n.w*.17);
  vec4 dune=noiseAt(across*vec2(.68,1.68));
  float crest = smoothstep(.423,.659,dune.x*.56+n.g*.34+m.b*.1);
  shade+=.19*crest+.087*smoothstep(.12,.8,.4+.6*furrow);
  shade+=.49*smoothstep(.92,1.073,dot(p,vec2(-.24,.062))+.124*dune.b+n.w*.044);
  sand+=.078*(dune.a-.5)+.057*(m.x-.5)+.035*(s.g-.5);
  vec3 white = mix(vec3(.978,.983,.984),vec3(.592,.707,.864),shade)+sand;
  vec3 result=mix(col,white,smoothstep(.098,.331,-d.y));
  if(!foreground||dot(p,p)>400.) return result;
  // Project each rope's sag and the stones along the same sun vector as
  // the cloth. A low frequency occlusion patch anchors the loose scree.
  const vec2 sunRay=vec2(9.,-.7)/5.3;
  const vec3 foot[5]=vec3[5](${POSTS.map(([x,z,h]) => 'vec3(' + [x,z,h].join(',') + ')').join(',')});
  const vec2 lean[5]=vec2[5](${POSTS.map(([, , ,x,z]) => 'vec2(' + [x,z].join(',') + ')').join(',')});
  const vec4 lines[4]=vec4[4](${LINES.map(line => 'vec4(' + line.slice(0,4).join(',') + ')').join(',')});
  float shadow=0.;
  vec3 top[5];
  for(int i=0;i<5;i++){
    vec2 v=p-foot[i].xy;
    top[i]=vec3(foot[i].xy+.942*lean[i],foot[i].z*.942);
    float base=dot(v,v);
    float trail=length((v-vec2(.46,.02))*vec2(.66,1.11));
    vec2 shadowRay=lean[i]+sunRay*foot[i].z;
    float frac=sat(dot(v,shadowRay)/dot(shadowRay,shadowRay));
    float pole=length(v-frac*shadowRay);
    shadow+=.57*(1.-smoothstep(.031,.065+.055*frac,pole));
    shadow+=.83*exp(-1.86*base)+.63*(1.-smoothstep(.39,.918,trail+n.r*.157));
  }
  for(int i=0;i<4;i++) {
    vec4 line=lines[i];
    vec3 a=top[int(line.x)], span=top[int(line.y)]-a;
    float den=det2(span.xy,sunRay);
    if(abs(den)<.01) continue;
    float u=det2(p-a.xy,sunRay)/den;
    float hit=det2(span.xy,p-a.xy)/den;
    float h=a.z+u*span.z-4.*line.z*u*(1.-u);
    if(u<.0||u>1.||hit<0.) continue;
    float strip=fract(u*line.w);
    float edge=h-hit-.04*n.g;
    if(abs(edge-.114)<.31) changing=true;
    float wave=.074*sin(2.74*camera.w+u*9.37);
    float penumbra=.037+.057*n.b;
    float flag=smoothstep(.038,.163,strip)*(1.-smoothstep(.791,.941,strip));
    shadow+=.31*flag*(1.-smoothstep(.087,.094+penumbra,abs(edge-.114)+wave));
    shadow+=.24*(1.-smoothstep(.0,.048,abs(edge)));
  }
  return mix(result,result*vec3(.411,.51,.67),sat(shadow));
}

// A drop opens a capillary wave. Perturb the reflection, not the colour.
vec2 ripple(vec2 p,vec2 centre,float phase) {
  vec2 v = p-centre;
  float d = length(v), t = fract(phase);
  float l = d - .34*sqrt(t);
  float a = sin(l*205.) * (1.-t) * exp(-sq(l*29.));
  return v/max(.005,d)*a;
}

vec3 paving(vec3 p,vec3 d){
  vec2 q=p.xz;
  vec4 broad=noiseAt(q*1.47), grit=noiseAt(q*87.), speck=noiseAt(q*317.);
  vec2 chip=(grit.rg-.5)*.004 + (speck.rg-.5)*.002;
  vec2 pos=(q+chip)*vec2(2.17,4.53);
  pos.x+=.5*mod(floor(pos.y),2.);
  vec2 id=floor(pos);
  float seed=hash(id);
  vec2 local=fract(pos)-.5;
  vec2 dist=(.5-abs(local))*vec2(.461,.221);
  float lip=min(dist.x,dist.y);
  float spread=min(.009,.33*length(fwidth(q)));
  float joint=smoothstep(.001-spread,.0065+spread,lip);
  float pore=smoothstep(.59,.79,speck.r);
  float water=wet(q);
  float light=sat(1.-length(p)*.126);
  vec3 stone=mix(vec3(.116,.121,.128),vec3(.229,.244,.239),seed)
    * (.77+.21*grit.r+.18*broad.b+.18*speck.r-.16*pore);
  stone*=mix(.315,1.,joint)*mix(1.,.59,water);
  vec2 slope=(noiseAt(q*14.).rg-.5)*.125 + (grit.xy-.5)*.086 + (speck.yz-.5)*.12;
  slope+=sign(local)*smoothstep(vec2(-.008), vec2(-.001),-dist)*.13+(vec2(hash(id+.84),seed)-.5)*.062;
  slope*=mix(1.,.034,water);
  for(int i=0;i<3;i++){
    vec4 drip=drops[i];
    if(distance(q,drip.xy)<.54) {
      changing=true;
      slope+=.061*ripple(q,drip.xy,camera.w*drip.z+drip.w);
    }
  }
  vec3 n=normalize(vec3(slope.x,1.,slope.y));
  vec3 bounce=reflect(d,n);
  vec3 beyond=p+bounce*boxDistance(p,bounce);
  vec3 reflected=panorama(courtMap,normalize(beyond),.32,2.85);
  // Reflected light reaches the camera where the mirror ray hits the
  // apparent snow sky. Elsewhere, retain the glint of the lit windows.
  float impact=length(cross(p,bounce));
  float disc=(1.-smoothstep(.81,1.19,impact))*step(dot(p,bounce),0.);
  float fresnel=pow(1.-sat(dot(n,-d)),4.);
  float polish=mix(.21,.93,water)*(.65+.45*joint);
  vec3 ice=mix(vec3(.50,.64,.80),vec3(.95,.984,1.),sat(impact*1.34));
  reflected=mix(reflected,ice,disc);
  float gleam=dot(reflected,vec3(.35,.53,.12));
  float reflectivity=sat(polish*(.27+fresnel+.61*gleam));
  vec3 field = .819*vec3(.74,.864,1.)*pow(H/length(p),2.65);
  vec3 col=stone*(.46+light) + field*mix(.76, .53,water);
  col+=vec3(.19,.073,.024)*exp(-sq((q.x+3.51)*.71)-sq((q.y+4.6)*.66));
  col=mix(col,reflected,reflectivity);
  float ao=1.-.64*exp(-3.6*dot(q-chair,q-chair))-.72*exp(-2.5*dot(q-trunk,q-trunk));
  for(int i=0;i<4;i++) {
    vec2 v=vec2((i<2?1.:-1.)*.308,(i%2==0?1.:-1.)*.26);
    vec2 foot=chair+mat2(.485,-.874,.874,.485)*v;
    vec2 a=q-foot;
    ao*=1.-.84*exp(-dot(a,a)*341.);
    float t=sat(dot(a,normalize(chair))/.52);
    vec2 off=a-normalize(chair)*(.52*t);
    ao*=1.-.44*(1.-t)*exp(-dot(off,off)*188.);
  }
  return col*ao;
}

vec3 yard(vec3 o,vec3 d){
  float t = boxDistance(o,d);
  vec3 endpoint=o+t*d;
  float edge=endpoint.y+H;
  vec3 masonry=wall(endpoint);
  if(edge>=0. || d.y>=0.) return masonry;
  vec3 p=o+d*((-H-o.y)/d.y);
  vec3 color=paving(p,d);
  // Fade puddles at the old mortar bed right under the eaves.
  if(edge>-.134) {
    float foot=smoothstep(0.,.134,-edge);
    color=mix(masonry,color,foot)*(.94+.06*foot);
  }
  return color;
}

vec3 ray(vec2 point,float width) {
  float pixels = length(point);
  float b = camera.y * pixels / length(vec2(camera.x,pixels));
  bool pass = b < 1. || camera.z >= -HALF;
  float phi = azimuth(b);
  vec3 base = axis(pass);
  vec3 across = (rightAxis(pass)*point.x + vec3(0.,point.y,0.))/max(.0001,pixels);
  float c=cos(phi), s=sin(phi);
  vec3 dir=base*c+across*s;
  if(atRim) {
    float f=camera.x;
    float inc=width*camera.y*f*f/pow(f*f+pixels*pixels,1.5);
    float nearB=b+(pass?-inc:inc);
    radialPixel=(across*c-base*s)*abs(azimuth(nearB)-phi);
    tangentPixel=(rightAxis(pass)*(-point.y)+vec3(0.,point.x,0.))*s/max(1.,pixels*pixels);
  }
  // A non-radial ray does not leave from the origin. Its asymptote passes
  // the centre at distance b, towards the earlier point on the great circle.
  vec3 offset=b*(base*s-across*c);
  return pass ? drift(offset,dir,true) : yard(offset,dir);
}

vec3 compareDisc(vec3 base,vec2 at) {
  float ca=cos(bearing.z),sa=sin(bearing.z);
  vec2 t=(at-flatDoor.xy)/flatDoor.z;
  if (abs(ca)<.002 || dot(t,t)>1.36) return base;
  float u=t.x/(ca+.28*t.x*sa);
  vec2 p=vec2(u,t.y*(1.-.28*u*sa));
  float edge=(1.-length(p))*flatDoor.z*abs(ca);
  if(edge < -1.) return base;
  vec3 d=normalize(vec3(ca*p.x*1.22-sa,p.y*1.22,-ca-sa*p.x*1.22));
  return mix(base,drift(vec3(0.),d,false),smoothstep(-.75,.75,edge)*min(1.,flatDoor.w*6.));
}

void main() {
  vec2 at=gl_FragCoord.xy;
  if(reuse) {
    // Alpha records the static parts. Recompute complete 2x2 quads
    // around movement so derivatives never straddle a masked neighbour.
    ivec2 o=ivec2(at)/2*2;
    vec2 high=vec2(textureSize(saved,0)-1);
    ivec2 u=ivec2(min(high,vec2(o)+1.));
    float keep=texelFetch(saved,o,0).a*texelFetch(saved,u,0).a
      *texelFetch(saved,ivec2(o.x,u.y),0).a*texelFetch(saved,ivec2(u.x,o.y),0).a;
    if(keep>.5) {
      color=texelFetch(saved,ivec2(at),0);
      return;
    }
  }
  vec2 p=at-film.zw;
  float radius=camera.x*inversesqrt(max(.000001,camera.y*camera.y-1.));
  // Keep each derivative quad together, including at the outer boundary
  // of the supersampled annulus. Split an edge pixel at the critical ray.
  vec2 quad=floor(at*.5)*2.+1.;
  float gap=abs(length(quad-film.zw)-radius);
  atRim=camera.z < -HALF && gap<6.;
  // The multi-sample screen and a single-sample render target can
  // disagree on texture derivatives where the mapping turns sharply.
  if(camera.z < -HALF && gap<19.) changing=true;
  if(flatDoor.w>0. && abs(doorEdge(at))<3.) changing=true;
  vec3 rgb;
  if(atRim) {
    float f=sat(.5+radius-length(p));
    float n=clamp(floor(f*16.+.5),f>0.?1.:0.,f<1.?15.:16.);
    vec2 radial=normalize(p);
    rgb=vec3(0.);
    for(int i=0;i<16;i++) {
      float k=float(i)+.5;
      bool crosses=k<n;
      float w=crosses ? f/max(1.,n) : (1.-f)/max(1.,16.-n);
      float t=(crosses?k*w:f+(k-n)*w)-.5;
      rgb+=w*ray(p+radial*t,w);
    }
    atRim=false;
  } else rgb=ray(p,1.);
  if(flatDoor.w>0.) rgb=compareDisc(rgb,at);
  color=vec4(rgb,changing?0.:1.);
}
`
