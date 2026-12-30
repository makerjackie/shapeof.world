import { LINES, POSTS } from './flags'
import { COUNT, RANGE } from './model'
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
uniform vec4 metric;     // ρ (metres), a/ρ, M/ρ, remaining support
uniform vec3 rotateView; // cos and sin of the look back, observer side
#define HALF metric.y
#define UNIT metric.x
#define OPEN metric.w
#define REVERSE (rotateView.z > .5)
vec3 eyeRay(vec2 p) {
  return vec3(rotateView.x*p.x+rotateView.y*camera.x,p.y,rotateView.x*camera.x-rotateView.y*p.x);
}
bool snowRay(vec3 ray,float b) {
  bool through = b<OPEN || camera.z>=-HALF;
  return REVERSE ? (ray.z>=0. || !through) : through;
}
const float RANGE = ${RANGE}.0;
const float N = ${COUNT}.0;
const vec2 chair = vec2(-2.87,-2.28);
const vec4 drops[3] = vec4[3](${DRIPS.map(drip => 'vec4(' + drip.join(',') + ')').join(',')});
const float fall = ${FALL};
const vec2 trunk = vec2(2.91,-2.58);

float azimuthRow(float b, int row) {
  bool inner = b < 1.;
  float f = sqrt(abs(b - 1.) / (inner ? 1. : RANGE));
  float u = clamp(f * (N - .875) - .125, 0., N - 1.);
  ivec2 p = ivec2(int(u), row + (inner ? 0 : 1));
  float a = texelFetch(rayMap,p,0).r;
  float z = texelFetch(rayMap,ivec2(min(p.x+1,int(N)-1),p.y),0).r;
  return mix(a,z,fract(u));
}

float azimuth(float b) { return azimuthRow(b,0); }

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
vec2 shadowUV(vec2 p){return (p-vec2(3.35,-2.44))/24.+.5;}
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
  float grainy=noiseAt(q*87.).b;
  float blotch=noiseAt(q*4.7).y;
  float pool=1.-smoothstep(1.,1.26,length(q*vec2(.927,.676))+.21*blotch+.088*grainy);
  float gaps=smoothstep(.393,.51,noiseAt(q*1.47).x*.66+blotch*.21+
    grainy*.035+hash(floor(id))*.085);
  return max(pool,gaps);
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
uniform sampler2D shadeMap;
uniform vec4 shadowBands[${LINES.length}];
uniform sampler2D saved;
uniform bool reuse;
uniform vec2 grazing;
uniform vec4 hollows[16]; // xz, radius (negative for a shadow), weight
uniform vec4 melt[8];     // xz, wet patch radius and contact shadow
uniform ivec2 marks;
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
// Warm paper windows and their spill on the wood are baked into the
// panorama. Lift those midtones without brightening the dusk sky.
vec3 lamplight(vec3 rgb){
  float warm=smoothstep(.021,.157,rgb.r-rgb.b);
  return rgb+warm*.206*rgb*(1.-smoothstep(.58,1.,rgb));
}
vec3 wall(vec3 p){
  return lamplight(panorama(courtMap,normalize(p),.32,.91));
}

// Intersect the four walls from the actual outgoing asymptote. The wet
// paving below the eaves has its own depth, normals and view dependence.
float boxDistance(vec3 o,vec3 d) {
  vec2 s = (vec2(5.04,4.7) - sign(d.xz)*o.xz) / max(abs(d.xz),vec2(.00001));
  return min(s.x,s.y);
}

// Wind packs the snow into fine asymmetric drifts. Resolve grain in
// world space while close and fade it to a fine powder at distance.
vec3 drift(vec3 o,vec3 d,bool foreground) {
  vec3 col=peaks(d);
  if(d.y>=-.087)return col;
  vec2 p=o.xz+d.xz*((-H-o.y)/d.y);
  vec2 wind=mat2(.89,.456,-.456,.89)*p;
  vec4 field=noiseAt(wind*.488);
  vec2 veer=wind+.284*field.rg+.057*noiseAt(wind*2.8).gr;
  vec4 dune=noiseAt(veer*vec2(.76,2.27));
  vec4 fine=noiseAt(veer*vec2(3.7,16.9)+dune.rg);
  vec4 n=noiseAt(p*33.7);
  float slope=p.x+.47*p.y;
  float shade=.254*smoothstep(1.1,2.64,slope+dune.z*.214);
  shade+=.438*smoothstep(.715,1.127,dot(p,vec2(-.24,.062))+.19*dune.b+n.w*.044);
  float ridge=dune.a*.64+fine.r*.203+.157*field.b;
  float lip=smoothstep(.274,.547,ridge)-smoothstep(.565,.703,ridge);
  shade+=.118*lip+.057*(fine.b-.42)+.105*dune.z;
  float speck=noiseAt(p*vec2(223.,237.)).r;
  float grit=hash(floor(gl_FragCoord.xy));
  float sand=.028*(fine.g-.5)+.055*(n.z-.5)+.068*(speck-.5)+.031*(grit-.5);
  sand+=.106*smoothstep(.81,.98,speck)*grit;
  // Close to a caustic a single flake can be magnified into a streak.
  // Filter its texture by the footprint and retain the fine surface grain.
  float stretch=1.-smoothstep(.00038,.0022,min(length(dFdx(p)),length(dFdy(p))));
  sand=mix(sand,.043*(grit-.5)+.024*(n.r-.5),stretch);
  vec3 white=mix(vec3(.986,.989,.995),vec3(.528,.649,.839),shade)+sand;
  vec3 result=mix(col,white,smoothstep(.108,.327,-d.y));
  if(!foreground||dot(p,p)>400.)return result;
  // A strip of snow under the mouth catches the lit courtyard.
  if(REVERSE) {
    float d=length(p)/UNIT;
    float rim=.755*exp(-1.56*d*d)+.519*exp(-sq((d-.746)*3.87));
    result*=1.-vec3(.266,.183,.094)*exp(-.616*d*d);
    result+=vec3(.307,.066,-.114)*rim*(.89+.23*n.r);
  }

  for(int k=0;k<marks.x;k++){
    vec4 mark=hollows[k];
    vec2 delta=(p-mark.xy)/abs(mark.z);
    if(dot(delta,delta)>5.)continue;
    changing=true;
    float v=length(delta)+.12*(n.y-.5);
    if(mark.z<0.) {
      float ao=exp(-1.03*v*v)+.39*exp(-2.*dot(delta-vec2(.94,.09),delta-vec2(.94,.09)));
      result*=1.-vec3(.774,.674,.555)*mark.w*ao;
    }else{
      float slope=sat(.48-delta.x*.48);
      float depth=1.-smoothstep(.72,1.,v);
      result*=1.-depth*(.119+.479*slope)*mark.w*vec3(1.,.815,.569);
      result+=.158*mark.w*exp(-sq((v-1.)*5.21))*slope;
    }
  }
  const vec3 foot[${POSTS.length}]=vec3[${POSTS.length}](${POSTS.map(([x,z,h]) => 'vec3(' + [x,z,h].join(',') + ')').join(',')});
  float shadow=0.;
  for(int i=0;i<${POSTS.length};i++){
    vec2 v=p-foot[i].xy;
    float trail=length((v-vec2(.46,.02))*vec2(.66,1.11));
    shadow+=.78*exp(-2.8*dot(v,v))+.41*(1.-smoothstep(.38,.923,trail+n.r*.166));
  }
  vec2 uv=shadowUV(p);
  if(all(lessThan(abs(uv-.5),vec2(.488)))){
    // Keep stationary snow in the backdrop, including the shadow of the
    // cairns. Only the five bands swept by fluttering cloth need retracing.
    // Through the mouth neighbouring samples can land on different
    // folds. Keep these quads live just as at the wall footing.
    if (!REVERSE && camera.z < -HALF) changing=true;
    else for (int k=0;k<${LINES.length};k++) {
      vec4 box=shadowBands[k];
      if (all(greaterThanEqual(p,box.xy)) && all(lessThanEqual(p,box.zw))) changing=true;
    }
    // Red is sun coverage, green is caster height weighted by coverage.
    // The higher the cloth above the drift, the wider its penumbra.
    vec2 sampleRG=textureLod(shadeMap,uv,2.17).rg;
    float height=sampleRG.y/max(.0001,sampleRG.x);
    float fuzz=.26+height*1.91;
    vec2 w=(n.xy-.5)*(.00055+.00068*height);
    float occlusion=textureLod(shadeMap,uv+w,fuzz).r;
    shadow+=mix(.776,.618,height)*mix(occlusion,sampleRG.r,.137+height*.223);
  }
  return mix(result,result*vec3(.405,.499,.673),sat(shadow));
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
  float damp=0., contact=0.;
  for(int k=0;k<marks.y;k++){
    vec4 mark=melt[k];
    vec2 u=q-mark.xy;
    if(dot(u,u)>.386) continue;
    changing=true;
    vec2 edge=u+vec2(.02,.015)*(noiseAt(q*26.).xz-.5);
    float blob=length(edge*vec2(.91,1.11))+.024*(grit.b-.5)+.058*(noiseAt(q*9.).w-.5);
    // Meltwater travels further in the mortar channels.
    blob-=.071*(1.-smoothstep(.0,.026,lip))+.086*sq(1.-joint);
    damp=max(damp,smoothstep(.0,.06,mark.z)*(1.-smoothstep(mark.z-.018,mark.z+.009,blob)));
    contact+=exp(-dot(u,u)*58.)*mark.w;
  }
  water=max(water,damp);
  float light=sat(1.-length(p)*.126);
  vec3 stone=mix(vec3(.116,.121,.128),vec3(.229,.244,.239),seed)
    * (.77+.21*grit.r+.18*broad.b+.18*speck.r-.16*pore);
  stone*=mix(.315,1.,joint)*mix(1.,.59,water);
  vec2 slope=(noiseAt(q*14.).rg-.5)*.125 + (grit.xy-.5)*.086 + (speck.yz-.5)*.12;
  slope+=sign(local)*smoothstep(vec2(-.008), vec2(-.001),-dist)*.13+(vec2(hash(id+.84),seed)-.5)*.062;
  slope*=mix(1.,.055,water);
  if(length(q)<1.82){
    changing=true;
    // Shallow ripples left in the depression between the bricks.
    vec2 drifted=q+vec2(.053,-.072)*camera.w;
    vec2 wrinkle=noiseAt(drifted*vec2(4.1,22.)).xy-.5;
    float edge=1.-smoothstep(1.59,1.82,length(q));
    vec2 ring=ripple(q,vec2(-.08,.833),camera.w*.428+.53);
    ring+=.37*ripple(q,vec2(.447,.71),camera.w*.354+.18);
    slope+=water*edge*(wrinkle*vec2(.027,.044)+.042*ring);
    slope+=edge*vec2(.018,.041)*(.5-noiseAt(q*vec2(3.,52.)).rg);
  }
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
  vec3 reflected=lamplight(panorama(courtMap,normalize(beyond),.32,2.85));
  // Reflected light reaches the camera where the mirror ray hits the
  // apparent snow sky. Elsewhere, retain the glint of the lit windows.
  float impact=length(cross(p,bounce));
  float rough=mix(.171,.021,water)+.066*(1.-joint);
  float disc=smoothstep(0.,.073,OPEN)*(1.-smoothstep(OPEN-rough,OPEN+rough,impact/UNIT))*step(dot(p,bounce),0.);
  float fresnel=pow(1.-sat(dot(n,-d)),4.);
  float polish=mix(.21,.93,water)*(.65+.45*joint);
  if(disc>.001){
    // The reflected ray starts on the brick, not at the camera.
    // Subtract the difference in the two exterior tails of the ray.
    vec3 foot=normalize(p);
    vec3 tangent=normalize(bounce-dot(bounce,foot)*foot);
    float b=min(.99998,impact/(UNIT*max(OPEN,.001)));
    float phi=azimuth(b)+asin(b/camera.y)-asin(min(.999,b/length(p)));
    vec3 mountain=(foot*cos(phi)+tangent*sin(phi))*vec3(1.,1.,-1.);
    vec2 uv=vec2(.5+atan(mountain.x,-mountain.z)/(2.*PI),
       acos(clamp(mountain.y,-1.,1.))/(PI*.5+.38));
    vec3 ice=textureLod(passMap,uv,2.5+3.2*(1.-water)+2.*smoothstep(.88,1.,b)).rgb;
    ice=mix(ice,vec3(.767,.842,.939)+.074*broad.g,smoothstep(.11,.53,-mountain.y));
    ice=mix(vec3(.38,.49,.605),ice,.62+.29*water);
    reflected=mix(reflected,ice,disc*(.81+.146*water));
  }
  float gleam=dot(reflected,vec3(.35,.53,.12));
  float reflectivity=sat(polish*(.24+fresnel+.61*gleam+.49*disc));
  if(REVERSE) reflectivity*=1.-.837*disc;
  else reflectivity*=1.-.215*disc*(1.-joint+.32*grit.x);
  vec3 field = 1.016*OPEN*OPEN*vec3(.745,.859,1.)*pow(H/length(p),2.37);
  vec3 col=stone*(.46+light) + field*mix(.76, .53,water);
  col+=vec3(.2375,.091,.03)*exp(-sq((q.x+3.51)*.71)-sq((q.y+4.6)*.66));
  col=mix(col,reflected,reflectivity);
  float spill=exp(-.97*dot(q,q))*mix(.64,.89,joint);
  vec3 scatter=vec3(.735,.882,1.)*(.611+.415*broad.g+.149*grit.y);
  col+=1.2*OPEN*scatter*(spill*mix(.501,.326,water)+.093*disc)*(1.-.65*disc);
  col*=1.-.19*exp(-1.2*dot(q/(vec2(.938,.61)),q/vec2(.938,.61)));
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
  col=mix(col,col*vec3(.515,.573,.641)+.191*reflected,damp);
  col+=.229*vec3(.72,.89,1.)*damp*(1.-damp)*3.;
  return col*ao*mix(.635,1.,OPEN)*(1.-sat(.836*contact));
}

vec3 yard(vec3 o,vec3 d){
  float t = boxDistance(o,d);
  vec3 endpoint=o+t*d;
  float edge=endpoint.y+H;
  vec3 masonry=wall(endpoint)*mix(.72,1.,OPEN);
  // A long throat can compress the paving into a one-pixel arc. Keep
  // both sides of the wall footing in the same derivative quad.
  float pixel=fwidth(edge);
  if(abs(edge)<3.*pixel) changing=true;
  if(edge>2.*pixel) return masonry;

  // A grazing asymptote may start below the floor. Don't project
  // the paving backwards through the courtyard or past the wall.
  float hit=clamp((H+o.y)/max(-d.y,.0001),0.,t);
  vec3 p=o+d*hit;
  p.y=-H;
  vec3 color=paving(p,vec3(d.x,-abs(d.y),d.z));
  float w=.5*clamp(pixel-.134,0.,.81);
  float foot=smoothstep(-w,.134+w,-edge);
  return mix(masonry,color,foot)*(1.-.16*foot*(1.-foot));
}

vec3 ray(vec2 screen,float width) {
  vec3 eye=eyeRay(screen);
  vec2 point=eye.xy;
  float pixels=length(point);
  float b=camera.y*pixels/length(eye);
  bool pass=snowRay(eye,b);
  bool outward=REVERSE && eye.z>=0.;
  int row=outward?2:0;
  float phi=azimuthRow(b,row);
  if(REVERSE) {
    float side=eye.z/length(eye);
    float tangent=grazing.x-grazing.y*asin(clamp(side,-1.,1.));
    phi=mix(tangent,phi,smoothstep(.121,.252,abs(side)));
  }
  // Removing the support is an illustration, not a time-dependent
  // solution. Draw down the aperture, then leave a rectilinear view.
  if(OPEN<1.) {
    float angle=asin(min(b/camera.y,1.));
    float u=pass?b/OPEN:1.+(b-OPEN)*(camera.y-1.)/(camera.y-OPEN);
    phi=azimuth(u)+asin(min(u/camera.y,1.))-angle;
    if(!pass)phi=mix(PI-angle,phi,smoothstep(.0,.75,OPEN));
  }
  vec3 base = axis(pass);
  vec3 across = (rightAxis(pass)*point.x + vec3(0.,point.y,0.))/max(.0001,pixels);
  float c=cos(phi), s=sin(phi);
  vec3 dir=base*c+across*s;
  if(atRim) {
    float l2=dot(eye,eye);
    vec2 gradient=point*vec2(rotateView.x,1.)/max(.0001,pixels)-pixels*screen/l2;
    float inc=width*camera.y*length(gradient)*inversesqrt(l2);
    float nearB=b+(b<OPEN?-inc:inc);
    radialPixel=(across*c-base*s)*abs(azimuth(nearB)-phi);
    tangentPixel=(rightAxis(pass)*(-point.y)+vec3(0.,point.x,0.))*s/max(1.,pixels*pixels);
  }
  // A non-radial ray does not leave from the origin. Its asymptote passes
  // the centre at distance b, towards the earlier point on the great circle.
  vec3 offset=UNIT*b*(base*s-across*c);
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
  vec3 snow=drift(vec3(0.),d,false);
  snow*=1.-.027*smoothstep(.77,1.,snow.g);
  return mix(base,snow,smoothstep(-.75,.75,edge)*min(1.,flatDoor.w*6.));
}

void main() {
  vec2 at=gl_FragCoord.xy;
  if(reuse) {
    // Alpha records the static parts. Recompute complete 2x2 quads
    // around movement so derivatives never straddle a masked neighbour.
    // One bilinear sample at the centre averages the four binary flags.
    // A single moving neighbour lowers alpha to .75 or below.
    vec2 centre=floor(at*.5)*2.+1.;
    float keep=textureLod(saved,centre/film.xy,0.).a;
    if(keep>.875) {
      color=texelFetch(saved,ivec2(at),0);
      return;
    }
  }
  vec2 p=at-film.zw;
  float radius=camera.x*OPEN*inversesqrt(max(.000001,camera.y*camera.y-OPEN*OPEN));
  // Keep each derivative quad together, including at the outer boundary
  // of the supersampled annulus. Split an edge pixel at the critical ray.
  vec2 quad=floor(at*.5)*2.+1.;
  vec2 radial=p/max(.0001,length(p));
  float gap=abs(length(quad-film.zw)-radius);
  float distanceToRim=radius-length(p);
  if(REVERSE && rotateView.x>-.99999) {
    // During the turn the outline is a conic on the film. Split coverage
    // along the normal of that curve instead of using a centred circle.
    float cosRay=sqrt(max(.0,1.-1./sq(camera.y)));
    vec3 q=eyeRay(quad-film.zw);
    vec2 grad=cosRay*(quad-film.zw)/length(q)-vec2(rotateView.y,0.);
    float scale=max(.000001,length(grad));
    gap=abs(q.z+cosRay*length(q))/scale;
    distanceToRim=-(eyeRay(p).z+cosRay*length(vec3(p,camera.x)))/scale;
    radial=grad/scale;
  }
  atRim=camera.z < -HALF && gap<6. && OPEN>.003;
  // The 16 sub-rays on the rim carry explicit footprints. Keep the
  // adjacent quads live where hardware derivatives can choose different
  // mip levels for the screen and a cached render target.
  if(camera.z < -HALF && gap>=6. && gap<19.) changing=true;
  if(flatDoor.w>0. && abs(doorEdge(at))<3.) changing=true;
  vec3 rgb;
  if(atRim) {
    float f=sat(.5+distanceToRim);
    float n=clamp(floor(f*16.+.5),f>0.?1.:0.,f<1.?15.:16.);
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
