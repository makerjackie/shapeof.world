precision highp sampler3D;
uniform sampler3D stone;
uniform sampler2D depthMap;
uniform sampler2D inlayMap;
uniform vec3 eye;
uniform vec4 impact;
uniform float study;
uniform float side;
varying vec3 origin;
varying vec3 moved;
varying vec3 smoothN;
varying vec3 materialPos;
varying vec4 finishData;
varying vec2 atlas;

const vec3 west = vec3(-.769,.477,.424);
const vec3 lamp = vec3(.878,.025,-.477);
const vec3 sun = vec3(1.,.851,.645);
const vec3 fire = vec3(1.,.38,.102);
const vec3 sky = vec3(.71,.81,1.);
const vec3 up = vec3(0.,1.,0.);

float sat(float x) { return clamp(x,0.,1.); }
float lobe(vec3 pole, vec3 dir, float power) {
  return exp2(power*(min(1.,dot(pole,dir))-1.));
}
vec3 finishColor(vec3 light) {
  light = max(vec3(0.),light-.001);
  return pow(light*(1.+.11*light)/(light+.96),vec3(.47));
}
float heightAt(vec2 q) { return texture2D(depthMap,q).r; }

// One broad opening in the wooden wall, narrow mullions, a high skylight
// reflection and the low glow of the bronze lamps. Evaluated in bell space.
vec3 windows(vec3 r, float rough, float shade) {
  float d = rough*rough;
  vec3 x = normalize(cross(west,up));
  vec3 y = cross(x,west);
  vec2 q = vec2(dot(r,x),dot(r,y));
  vec2 box = 1.-smoothstep(vec2(.184,.46)-.68*d,vec2(.23,.52)+.68*d,abs(q));
  float bars = (.72+.28*smoothstep(.05,.2,abs(sin(q.x*24.))+rough-.38));
  float light = box.x*box.y*bars*smoothstep(.48,.8,dot(r,west));
  vec3 hot = sun*(light*1.89 + .48*lobe(r,west,4.8/d))*shade;
  vec3 cool = sky*(.61*lobe(r,normalize(vec3(-.35,.83,.45)),6./d)
               + .12*lobe(r,vec3(-.32,.10,.94),3.4/d));
  vec3 glow = fire*(1.61*lobe(r,lamp,14.8/d)+.35*lobe(r,vec3(.72,-.47,.51),10.3/d));
  return hot+cool+glow;
}

void main() {
  float kind=finishData.x;
  vec3 v = normalize(eye-moved);
  // Carry the interpolated rest normal round as the lip changes curvature.
  vec3 before = normalize(cross(dFdx(origin),dFdy(origin)));
  vec3 after = normalize(cross(dFdx(moved),dFdy(moved)));
  vec3 n = normalize(normalize(smoothN)+after-before);
  vec3 p = materialPos;
  float skin = float(kind<.5);
  float inner = float(abs(kind-1.)<.25);
  float wear = finishData.y;
  float room = smoothstep(.02,1.,finishData.z);
  float key = finishData.w;

  // The wavelengths of blooms of oxide, casting pits and fine scratches
  // are independent. The same 3D field crosses the seams at both ridges.
  vec4 bloom = texture(stone, p*.127, -1.);
  vec4 mottling = texture(stone, p*.49+bloom.bra*.025, -1.);
  vec4 pits = texture(stone, p*2.64+mottling.arg*.018, -.8);
  vec4 grit = texture(stone, p*10.8+pits.rgb*.01, -.95);
  float scratch=texture(stone,p*vec3(8.,.6,7.)+.026*mottling.bra,-.6).g;
  float grain = dot(vec4(.30,.26,.25,.19),vec4(bloom.x,mottling.y,pits.x,grit.y));
  float oxide = .33*bloom.a+.26*mottling.r+.23*pits.z+.18*grit.a;
  float low = (1.-smoothstep(.16,.72,p.y));
  float verdigris = smoothstep(.586,.697, oxide+.038*low+.043*(1.-room));
  float red = smoothstep(.619,.708, .25*bloom.r+.25*mottling.z+.34*pits.y+.16*grit.b+.019*low);

  vec2 q = atlas;
  bool carved = kind<.5;
  if(kind>2.5 && kind<3.5) {
    // A vertical register up the shaft.
    q = vec2(fract(q.y*2.4),.010+.055*fract(q.x*6.0));
    carved=true;
  }
  if(kind>4.5 && kind<5.5 && q.y<.263) {
    q = vec2(q.x*.536,.011+.205*q.y);
    carved=true;
  }
  if(kind>5.5 && kind<6.5 && p.z<.119 && p.y>1.12 && p.y<1.165) {
    q = vec2(atlas.x,.013+.052*(1.165-p.y)/.045);
    carved=true;
  }
  float height=.18, wire=0., crease=0.;
  if(carved){
    height=heightAt(q);
    // Half the texel footprint in each axis, never less than one texel.
    vec2 w = clamp(.48*fwidth(q),vec2(1./1792.),vec2(.0029));
    float a=heightAt(q+vec2(w.x,0.)), b=heightAt(q-vec2(w.x,0.));
    float c=heightAt(q+vec2(0.,w.y)), d=heightAt(q-vec2(0.,w.y));
    vec2 grad = vec2(a-b,c-d) * clamp(.001/w,vec2(.44),vec2(1.28));
    vec3 tangent = normalize(cross(up,n)+vec3(0.,0.,.00001));
    vec3 down = cross(tangent,n);
    if(kind>2.5 && kind<3.5) grad=grad.yx*vec2(-1.,-1.);
    n=normalize(n-2.18*(grad.x*tangent+grad.y*down));
    crease=clamp(height-(a+b+c+d)*.25,-.22,.24);
    float burnish = smoothstep(.38,.79,height+crease);
    wear = max(wear,.52*burnish);
    if(kind<.5 && p.z>0.) wire=sat(texture2D(inlayMap,atlas).r*1.62);
  }
  // Scalloped chase-work on the curved bronze loop.
  if (kind>5.5 && kind<6.5 && p.z>.12 && (p.y<1.087 || p.z<.183)) {
    vec2 tile=vec2(atlas.x*11.,atlas.y*19.);
    tile.x+=.5*mod(floor(tile.y),2.);
    vec2 cell=fract(tile)-.5;
    float scale=length(vec2(cell.x,cell.y*.69+.23));
    float etched=1.-smoothstep(.016,.11,abs(scale-.485));
    wear=max(wear,etched*.71);
    n=normalize(n+.32*etched*vec3(cell.xy,.3));
  }
  float metal=sat(.43+.73*wear+.94*(grain-.5)+.64*crease-.52*verdigris-.33*red);
  float rough=clamp(.542-.27*wear-.19*metal+.15*verdigris+.29*(pits.y-.5)+.12*(scratch-.5),.15,.79);
  float rust=sat(verdigris+.42*red);
  n=normalize(n+(.149+.145*rust)*((grit.xyz-.5)+.61*(pits.rgb-.5))+.056*(mottling.gba-.5));
  float nv=sat(dot(n,v));
  vec3 reflected=reflect(-v,n);
  float fresnel=pow(1.-nv,4.);
  float direct=sat(dot(n,west));
  float rim=sat(dot(n,lamp));
  vec3 env=windows(reflected,rough,key);
  float occ=room*clamp(1.+2.6*crease,.32,1.);
  vec3 light=sun*key*direct*1.67 + sky*(.128+.063*n.y)
             + fire*(.61*rim+.049);
  if(kind>7.5) {
    // The end grain runs across the lacquered wooden striker.
    float head=float(kind<8.5);
    vec2 section=mix(p.xz-vec2(.003,.078),p.xy-vec2(.008,-.012),head);
    float rings=sin(2574.*length(section)+3.2*pits.y+mottling.r*3.);
    vec3 wood=mix(vec3(.069,.013,.004),vec3(.33,.116,.028),
                  .5+.16*rings+.37*(pits.g-.5));
    float binding=head*smoothstep(.019,.020,p.z)*(1.-smoothstep(.034,.036,p.z));
    wood=mix(wood,vec3(.023,.004,.001),binding);
    wood=mix(wood,vec3(.17,.015,.004),.67*(1.-head));
    gl_FragColor=vec4(finishColor(wood*light+.128*env+.045*sun*wear),1.);
    return;
  }

  vec3 base=mix(vec3(.033,.031,.027),vec3(.113,.083,.045),metal);
  base=mix(base,vec3(.133,.032,.012),red*.68);
  base=mix(base,vec3(.031,.108,.085),verdigris*.85);
  base*=max(.14,1.+(grain-.5)*2.95+(grit.z-.5)*.58+(scratch-.5)*.32);
  vec3 color=base*light*(.21+.79*occ)*(.72+.58*height);
  vec3 bronze=mix(vec3(.135,.115,.092),vec3(.478,.385,.239),metal);
  vec3 polished=mix(bronze,vec3(.84,.72,.57),fresnel);
  color+=polished*env*occ*(1.-.74*rust)*(.75+wear);
  color+=mix(vec3(.01,.007,.004),sky*.059,metal)*fresnel*occ;
  // Light falls off into the hollow body. The rounded, abraded lip
  // catches light from below even when the back of the chamber is dark.
  float mouth=inner*(1.-smoothstep(.15,.81,wear));
  color*=1.-mouth*(.54+.42*smoothstep(.05,.72,origin.y));
  color+=inner*wear*wear*vec3(1.,.61,.254)*(.07+.24*sat(-n.y))*(.33+.94*grit.x);
  color+=sun*(.065+.62*rim+.35*direct)*pow(wear,3.)*(.44+grit.y);
  color+=vec3(.034,.031,.028)*inner*pow(sat(dot(n,normalize(vec3(-.83,-.43,.65)))),5.)*(1.-smoothstep(.22,.65,p.y));
  // The recessed gold wire is warmer and flatter than the cast highlights.
  vec3 gold=vec3(1.,.63,.152)*(.31+.62*key*direct+.82*grit.y+.71*env.r);
  color=mix(color,gold,wire*smoothstep(.22,.465,.58*grit.a+.42*pits.g));
  float distanceToHit=length(origin-impact.xyz);
  float elapsed=impact.w;
  float warmth=exp(-elapsed*4.5)*exp(-25.*distanceToHit);
  color*=1.-.55*exp(-27.*elapsed-60.*distanceToHit);
  color+=vec3(1.,.48,.085)*warmth*1.08;
  color+=sun*exp(-elapsed*4.5)*exp(-152.*abs(distanceToHit-.27*elapsed))*.43;

  if(study>.001 && (skin+inner)>.5 && p.y<.62) {
    // A broad strip of reflected lamp light runs along the exposed lip
    // as it opens. Points on the sand lines keep the same illumination.
    float swing=dot(moved.xz-origin.xz,normalize(origin.xz+vec2(.00001)));
    color*=clamp(1.+swing*8.2,.47,1.48);
    color+=abs(swing)*inner*vec3(.73,.37,.12)*(1.-smoothstep(.16,.6,p.y))*(.18+.9*wear);
    // Gold dust gathers at the four meridians of zero displacement.
    // Branch-free at both texture seams. The arch has no horizontal node.
    float angle=(atlas.x-.5)*6.2831853;
    vec2 field=vec2(cos(angle),sin(angle));
    vec2 x=abs(field);
    float dust=.42*grit.r+.36*pits.a+.22*mottling.r;
    float width=.014+.037*smoothstep(.27,.75,dust);
    width+=.007*inner;
    width+=.012*(1.-smoothstep(.1,.42,nv));
    vec2 density=1.-smoothstep(vec2(width*.19),vec2(width*1.64),x);
    float grains=mix(density.x,density.y,side)*smoothstep(.378,.55,dust);
    float falloff=(1.-smoothstep(.35,.61,p.y))*study;
    color+=vec3(1.,.51,.112)*falloff*(grains*(1.27+dust)+.094*mix(exp(-13.*x.x),exp(-13.*x.y),side));
  }
  gl_FragColor=vec4(finishColor(color),1.);
}

