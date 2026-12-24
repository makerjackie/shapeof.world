/** The simulated sea. Lengths in metres, unlike the rest of the picture. */

/** Three patches side by side: size, longest and shortest wave they carry (as wave numbers). Sizes share no factor, so repeats do not line up. */
export const tiles = [[1730, 0, 0.16], [277, 0.16, 1.1], [41, 1.1, 1e3]] as const

const head = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D;
in vec2 vUv;
const vec3 SIZE = vec3(${tiles.map(tile => tile[0].toFixed(1)).join(',')});
const vec3 LOW = vec3(${tiles.map(tile => tile[1].toFixed(3)).join(',')});
const vec3 HIGH = vec3(${tiles.map(tile => tile[2].toFixed(3)).join(',')});
const float G = 9.81, TAU = 6.2831853, CHOP = 1.25;
uniform float uCells;`

/** The sea as separate waves at this moment. Eight real fields packed in pairs: height, sideways shift, slope and squeeze. */
export const spectrumFragment = head + /* glsl */ `
uniform sampler2D uChance; uniform float uSeaTime, uSeaWind, uFetch, uMixed, uSwell; uniform vec2 uBlow;
layout(location=0) out vec4 outA; layout(location=1) out vec4 outB;
/** JONSWAP (Hasselmann et al. 1973), spread around the wind direction. */
float energy(vec2 k, float kl){
  float w = sqrt(G*kl), peak = 22.*pow(G*G/(uSeaWind*uFetch), 1./3.), a = .076*pow(uSeaWind*uSeaWind/(uFetch*G), .22);
  float s = w<=peak ? .07 : .09, offset = (w-peak)/(s*peak), r = exp(-offset*offset*.5);
  float sea = a*G*G/pow(w,5.)*exp(-1.25*pow(peak/w,4.))*pow(3.3,r);
  float along = dot(k/kl, uBlow), wide = clamp((w/peak-1.)*.22, 0., .55);
  float fan = along>0. ? .6366*along*along : 0.; fan = mix(fan, .15915, max(uMixed, wide));
  return sea*fan*(G/(2.*w))/kl; }
vec2 turn(vec2 a, vec2 b){ return vec2(a.x*b.x-a.y*b.y, a.x*b.y+a.y*b.x); }
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy); int n = int(uCells); int tile = p.x/n; ivec2 c = ivec2(p.x-tile*n, p.y);
  float step = TAU/SIZE[tile]; vec2 k = vec2(c.x<n/2?c.x:c.x-n, c.y<n/2?c.y:c.y-n)*step; float kl = length(k);
  outA = outB = vec4(0.); if(kl<step*.5||kl<LOW[tile]||kl>=HIGH[tile]||c.x==n/2||c.y==n/2) return;
  ivec2 other = ivec2((n-c.x)%n, (n-c.y)%n); int shift = tile*n;
  vec2 one = texelFetch(uChance,ivec2(c.x+shift,c.y),0).rg*sqrt(energy(k,kl))*step*.5, two = texelFetch(uChance,ivec2(other.x+shift,other.y),0).rg*sqrt(energy(-k,kl))*step*.5;
  float a = sqrt(G*kl)*uSeaTime; vec2 go = vec2(cos(a),-sin(a));
  vec2 h = (turn(one,go) + turn(vec2(two.x,-two.y),vec2(go.x,-go.y)))*uSwell; vec2 ih = vec2(-h.y,h.x), m = k/kl;
  // Field pairs a + i b: (height, shift x), (shift z, slope x), (slope z, squeeze xx), (squeeze zz, squeeze xz).
  vec2 dx = ih*m.x, dz = ih*m.y, sx = ih*k.x, sz = ih*k.y, xx = -h*k.x*m.x, zz = -h*k.y*m.y, xz = -h*k.x*m.y;
  outA = vec4(h+vec2(-dx.y,dx.x), dz+vec2(-sx.y,sx.x)); outB = vec4(sz+vec2(-xx.y,xx.x), zz+vec2(-xz.y,xz.x)); }`

/** One step of the inverse Fourier transform, along rows or columns. */
export const fourierFragment = head + /* glsl */ `
uniform sampler2D uA, uB; uniform int uSpan, uAcross;
layout(location=0) out vec4 outA; layout(location=1) out vec4 outB;
vec4 turn(vec2 w, vec4 b){ return vec4(w.x*b.x-w.y*b.y, w.x*b.y+w.y*b.x, w.x*b.z-w.y*b.w, w.x*b.w+w.y*b.z); }
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy); int n = int(uCells); int shift = (p.x/n)*n; int i = uAcross==1 ? p.x-shift : p.y;
  int part = uSpan/2, from = (i/uSpan)*part + i%part;
  ivec2 a = uAcross==1 ? ivec2(shift+from,p.y) : ivec2(p.x,from), b = a + (uAcross==1 ? ivec2(n/2,0) : ivec2(0,n/2));
  float angle = TAU*float(i%uSpan)/float(uSpan); vec2 w = vec2(cos(angle),sin(angle));
  outA = texelFetch(uA,a,0)+turn(w,texelFetch(uA,b,0)); outB = texelFetch(uB,a,0)+turn(w,texelFetch(uB,b,0)); }`

const squeeze = /* glsl */ `
/** Below 0 the crest has folded over: the wave breaks. */
float room(vec4 b){ return (1.+CHOP*b.y)*(1.+CHOP*b.z)-CHOP*CHOP*b.w*b.w; }`

/** Foam is born where crests fold and fades over a few seconds. */
export const foamFragment = head + squeeze + /* glsl */ `
uniform sampler2D uB, uFoam; uniform float uStep; out vec4 outColor;
void main(){ ivec2 p = ivec2(gl_FragCoord.xy); int tile = p.x/int(uCells);
  float born = 1.-smoothstep(.46,.92,room(texelFetch(uB,p,0))), old = texelFetch(uFoam,p,0).r*exp(-uStep*(tile==0?.12:tile==1?.26:.8));
  outColor = vec4(max(born,old)); }`

export const mapFragment = head + squeeze + /* glsl */ `
uniform sampler2D uA, uB, uFoam; uniform int uTile;
layout(location=0) out vec4 outMove; layout(location=1) out vec4 outTilt;
void main(){ ivec2 p = ivec2(gl_FragCoord.xy)+ivec2(uTile*int(uCells),0); vec4 a = texelFetch(uA,p,0), b = texelFetch(uB,p,0);
  outMove = vec4(a.y*CHOP, a.x, a.z*CHOP, 0.);
  outTilt = vec4(a.w/max(.35,1.+CHOP*b.y), b.x/max(.35,1.+CHOP*b.z), room(b)-1., texelFetch(uFoam,p,0).r); }`

const maps = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D;
const vec3 SIZE = vec3(${tiles.map(tile => tile[0].toFixed(1)).join(',')});
const float R = 6371.;`

/** Bends the tiles, each its own way, so their repeats never line up in rows. Places in metres. */
const bend = /* glsl */ `
vec2 bendA(vec2 p){ return p+vec2(185.*sin(p.y/694.+1.2*sin(p.x/1900.))+19.*cos(p.x/192.), 165.*sin(p.x/615.+1.3+1.2*sin(p.y/1750.))+32.*sin(p.y/185.)); }
vec2 bendB(vec2 p){ return p+vec2(24.*sin(p.y/131.+sin(p.x/410.))+95.*sin(p.y/560.+1.4*sin(p.x/1270.)), 24.*sin(p.x/157.+.7+sin(p.y/370.))+95.*sin(p.x/610.+2.+1.4*sin(p.y/1430.))); }
vec2 bendC(vec2 p){ return p+vec2(3.4*sin(p.y/21.+sin(p.x/67.))+15.*sin(p.y/88.+1.4*sin(p.x/203.)), 3.4*sin(p.x/25.+2.1+sin(p.y/59.))+15.*sin(p.x/97.+.4+1.4*sin(p.y/229.))); }`

export const surfaceVertex = maps + bend + /* glsl */ `
in vec3 position; out vec2 vPlace; out float vHeight, vFar;
uniform sampler2D uMoveA, uMoveB, uMoveC; uniform mat4 uLook; uniform vec3 uEyeAt; uniform float uHeading, uHalf, uNearest, uGrid, uCells;
void main(){
  float reach = log(15000./uNearest), far = uNearest*exp(position.x*reach), a = uHeading+position.y*uHalf;
  vec2 way = vec2(sin(a),cos(a)); vPlace = uEyeAt.xz*1000.+way*far;
  // Waves smaller than the mesh can show are left to the shading.
  float gap = far*reach*uGrid; vec3 lod = max(log2(gap*uCells/SIZE), 0.);
  vec3 move = textureLod(uMoveA,bendA(vPlace)/SIZE.x,lod.x).xyz + textureLod(uMoveB,bendB(vPlace)/SIZE.y,lod.y).xyz + textureLod(uMoveC,bendC(vPlace)/SIZE.z,lod.z).xyz;
  vHeight = move.y; vFar = far; vec2 there = uEyeAt.xz+(way*far+move.xz)*.001;
  vec2 side = (way*far+move.xz)*.001;
  gl_Position = uLook*vec4(side.x, move.y*.001-dot(there,there)/(2.*R)-uEyeAt.y, side.y, 1.); }`

export const surfaceFragment = maps + bend + /* glsl */ `
in vec2 vPlace; in float vHeight, vFar; uniform sampler2D uTiltA, uTiltB, uTiltC; out vec4 outColor;
void main(){
  vec4 a = texture(uTiltA,bendA(vPlace)/SIZE.x), b = texture(uTiltB,bendB(vPlace)/SIZE.y), c = texture(uTiltC,bendC(vPlace)/SIZE.z);
  // Different patches cross offshore. A small rotation and a different
  // wavelength break up rows of repeated highlights on the far surface.
  mat2 yaw = mat2(.942,.336,-.336,.942);
  vec4 ripples = texture(uTiltB,yaw*bendA(vPlace)/(SIZE.y*1.74));
  ripples.xy = transpose(yaw)*ripples.xy;
  float offshore = smoothstep(350.,2400.,vFar);
  b = mix(b,ripples,.48*offshore);
  float room = 1.+a.z+b.z*.9+c.z*.35; float foam = clamp(max(max(a.w, b.w*.85), 1.-smoothstep(.28,.76,room)),0.,1.);
  outColor = vec4(a.xy*mix(1.,.42,smoothstep(1600.,8000.,vFar))+b.xy*mix(1.,.32,offshore)+c.xy*(1.-offshore*.86), foam, vHeight+100.); }`
