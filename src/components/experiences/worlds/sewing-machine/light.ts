import * as T from 'three'
import { SPACING, LOOPS } from './unpick'

// A tall sash window in a dark room. Evaluate it in reflection space so
// every curved part, down to the eye of the needle, sees the same light.
const vertex = /* glsl */ `
attribute float finish;
varying vec3 P, N, local;
varying vec2 st;
varying float metal;
varying vec4 lightPos;
uniform mat4 sunView;

void main() {
  vec4 q = vec4(position,1.);
  vec3 norm = normal;
  #ifdef USE_INSTANCING
    q = instanceMatrix*q;
    mat3 basis=mat3(instanceMatrix);
    norm=basis*(norm/vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2])));
  #endif
  vec4 p = modelMatrix * q;
  P = p.xyz;
  N = mat3(modelMatrix) * norm;
  local = position;
  metal = finish;
  st = uv;
  lightPos = sunView * p;
  gl_Position = projectionMatrix * viewMatrix * p;
}
`

const fragment = /* glsl */ `
uniform sampler2D grain, shadow;
uniform vec3 sun;
uniform float focal, closeUp, feed, section, textile, travel, front, seat;
varying vec3 P, N, local;
varying vec2 st;
varying float metal;
varying vec4 lightPos;
const float tau = 6.283185307;
const vec3 amber = vec3(1., .778, .51);
const vec3 sky = vec3(.84, .91, 1.);

float sat(float t){ return clamp(t, 0., 1.); }
float noise2(vec2 p){ return texture2D(grain, p/256.).r; }
float band(float a, float b, float d, float x) {
  return smoothstep(a-d, a+d, x)*(1.-smoothstep(b-d,b+d,x));
}
float hash(vec2 p){ return fract(52.982 * fract(dot(p, vec2(.06711, .005837)))); }
float square(float x){ return x*x; }
float falloff(vec2 p){ return exp(-dot(p,p)); }

float shade(vec3 norm, float angle) {
  vec3 q = lightPos.xyz * .5 + .5;
  if (max(abs(q.x-.5),abs(q.y-.5))>.499 || q.z<0. || q.z>1.) return 1.;
  float soft = mix(.0024+.0016*step(.25,-P.y), .00187, closeUp);
  float bias = mix(.00165,.00185,closeUp) * (1.62 - abs(angle)*1.28);
  // A stitch crown rises less than a millimetre. Keep its contact
  // shadow attached to the crown at the scale of a photographed swatch.
  if(textile>1.5) {
    float penumbra=textile==2.?.00184:.00119;
    soft=min(soft,penumbra);
    bias*=textile==2.?.57:.348;
  }
  float value = 0.;
  float offset = hash(gl_FragCoord.xy)*tau;
  vec2 turn = vec2(cos(offset),sin(offset));
  for(int i=0; i<12; i++) {
    vec2 delta = sqrt((float(i)+0.5)/12.) * soft * turn;
    float z = texture2D(shadow, q.xy + delta).r;
    value += step(q.z - bias, z);
    turn = mat2(-.73737,.67549,-.67549,-.73737) * turn;
  }
  float trim=1.-smoothstep(.438,.499,max(abs(q.x-.5),abs(q.y-.5)));
  return mix(1.,value/12.,trim);
}

// Reflection from the window and its muntins, the warm worktop, a pale
// strip on the opposite wall and two dark shelves above the machine.
vec3 room(vec3 r, float blur) {
  float h = r.y;
  vec3 light = mix(vec3(.16,.082,.039), vec3(.066,.071,.086), smoothstep(-.55,.1,h));
  light *= .53 + .47*smoothstep(.04,.47,abs(h));
  light += sky * .17 * smoothstep(.35,.88,h);
  float k = blur*.6+.012;
  float w = band(-.76,.42,k,r.z) * band(-.18,.97,k,h)*smoothstep(.02,.51,-r.x);
  w *= 1.-.81*band(-.48,-.421,k,r.z);
  w *= 1.-.73*band(-.195,-.16,k,r.z);
  w *= 1.-.83*band(.30,.348,k,h);
  w *= 1.-.45*band(.65,.681,k,h);
  light += mix(amber,vec3(1.,.975,.92),sat(h+.1))*w*mix(2.8,1.1,blur);
  light += vec3(1.,.91,.72) * 3. * band(-.50,.38,k,r.x)*band(.76,.93,k,h)*smoothstep(.03,.2,-r.z);
  light += vec3(.95,.91,.82)*band(.48,.86,k,r.y)*band(.06,.36,k,r.x)*smoothstep(.02,.25,r.z)*.84;
  light += sky*.89*band(.073,.245,k,r.y)*smoothstep(.55,.84,r.z);
  light += amber*.54*band(-.49,-.32,k,r.y)*smoothstep(.06,.8,r.z);
  light += sky*.59*band(-.16,.83,k,r.y)*smoothstep(.77,.97,r.x);
  return light;
}

float windowLight(vec3 p) {
  vec2 q = p.xz + (p.y+59.) * vec2(.84,.55);
  float d = q.x * .88 - q.y*.53;
  float light = band(-106.,358.,31.,d);
  light *= .41+.59*smoothstep(7.,34.,abs(d - 191.));
  light *= .70+.30*smoothstep(8.,40.,abs(q.y-q.x*.28+74.));
  return .042 + .958*light;
}

// Earlywood, latewood, pores. The change of axis at a board end naturally
// exposes the rings. The surface of a spool is cut across the trunk.
vec3 wood(vec3 p, vec3 n, float maple, float top) {
  if (maple > .5) p = (p - vec3(197.,211.,-4.)).yxz * 1.9;
  float s = p.z + p.x * mix(.018,.123,top);
  vec2 sampleAt = vec2(p.x, n.y > .5 ? s : p.y);
  float plank = floor((s+72.) / 142.);
  if (top < .5) plank = 0.;
  p.y += 62. - 35.*plank;
  p.z = s - 142. * plank;
  float bend = 14.*noise2(p.xz*vec2(.006,.023)+7.) + 2.53*noise2(p.xz*vec2(.018,.067));
  bend+=sin(.019*p.x+.055*p.z)*2.51;
  sampleAt.y += bend*.64;
  float radius = length(vec2(p.z*.75 + bend, p.y*1.17 + 35. + 13.*plank));
  float curl = radius*.234 + noise2(sampleAt*vec2(.011,.071))*.29;
  float amount = smoothstep(.18,.97,sin(tau*curl))*(1.-smoothstep(.27,.91,fwidth(curl)));
  float fibres = noise2(sampleAt*vec2(.096,2.4) + vec2(16.,67.));
  float sweep = noise2(sampleAt*vec2(.017,.235)+1.6);
  float rings = .78+.49*sweep+.44*(fibres-.5)-.35*amount;
  rings += .49*(noise2(sampleAt*vec2(.011,.083))-.5);
  rings += .25*(noise2(sampleAt*vec2(.069,.656))-.5);
  rings -= .28*smoothstep(.65,.86,noise2(sampleAt*vec2(.23,3.)));
  rings *= .74+.5*noise2(sampleAt*vec2(.004,.055)+42.);
  rings *= 1. - top*.57*(1.-smoothstep(.11,.82,abs(mod(s+72.,142.))));
  return mix(mix(vec3(.141,.041,.012),vec3(.223,.085,.026),top), vec3(.54,.284,.104),maple)*rings;
}

// Piecewise shoulder with a short toe. All arithmetic above is linear.
vec3 filmic(vec3 x) {
  x = max(x,vec3(0.));
  x = x * (1.55*x+.19) / (x*(1.55*x+.84)+.125);
  return pow(clamp(x,0.,1.), vec3(.47));
}
void main(){
  vec3 n = normalize(N);
  if(!gl_FrontFacing) n *= -1.;
  vec3 eye = normalize(cameraPosition-P);
  float id = floor(metal+.5);
  if(id==18.) id=14.;
  vec2 detail = local.xy + local.z * vec2(.384,.752);
  vec2 fleck = texture2D(grain, detail * .0131).rg - .5;
  float buff = noise2(detail * .29) - .5;
  vec3 tangent = normalize(cross(n, abs(n.z)<.93 ? vec3(0.,0.,1.) : vec3(1.,0.,0.)));
  vec3 bitangent = cross(n,tangent);
  float rough = .13, spec = .85, bump = .017;
  vec3 base = vec3(.056,.054,.05), tint = vec3(.93,.94,.95);
  float ao = 1., hair = 0., micro = 1., glint = 0.;
  if (id == 0.) {
    base = vec3(.0046,.0051,.0056);
    rough = .143 + buff*.058;
    spec = .069;
    bump = .013;
    float wear = smoothstep(.425,.505,buff*.65+fleck.x*.62)*(.10+.75*smoothstep(.58,.98,abs(n.y)));
    float edge = max(band(3.,8.,1.2,P.y),band(-1.15,1.17,1.,P.y)*(1.-abs(n.y)));
    float chips = smoothstep(.27,.446,fleck.x*.5+buff)*edge;
    spec += wear*.16+chips*.41;
    base += vec3(.052,.038,.022)*wear+chips*vec3(.282,.246,.181);
    ao *= .58+.42*smoothstep(0.,23.,P.y);
  } else if(id==1. || id==2. || id==3. || id==4. || id==8. || id==9.){
    if(id==1.) { rough=.107; tint=vec3(.88,.865,.815); spec=.84;
      if(closeUp<.5 && local.y<8. && P.y<12. && ((abs(P.x)<8. && travel>.29)|| textile==3.)) {
        // Ground along each rolled toe. Parametric coordinates carry
        // the grinding marks over the lip and down the side walls.
        float along = st.x * 23.;
        float across = st.y * 14. + .021*sin(along*.74);
        float brush = .68*noise2(vec2(across*29.,along*.71))+.32*noise2(vec2(across*64.,along*1.2));
        float polish = noise2(vec2(across*5.,along*.49));
        float score = smoothstep(.685,.925,noise2(vec2(31.*(across-.052*along),along*.36)));
        float grain = noise2(detail*31.2);
        float carves = .8*(brush-.5)+.33*(grain-.5)-.63*score;
        rough=.224+.097*polish-.13*carves;
        spec=.43+.175*polish+.24*carves;
        base=vec3(.102,.114,.132)*(.59+.41*grain+.37*polish+.84*carves);
        tint=vec3(.87,.905,.952);
        ao*=.47+.53*smoothstep(.006,.57,local.y);
        n=normalize(n+.093*carves*tangent+.071*(brush-.5)*bitangent);
      } }
    if(id==2.) { rough=.2; tint=vec3(1.,.56,.186); spec=.72; base=vec3(.22,.099,.022); }
    if(id==3.) { rough=.27; tint=vec3(.83,.82,.78); spec=.204; base=vec3(.022,.023,.024); }
    if(id==4.) { rough=.28; tint=vec3(1.,.64,.21); spec=.47; base=vec3(.61,.314,.065); }
    if(id==8.) { rough=.356; tint=vec3(.85,.88,.9); spec=.51; base=vec3(.152,.147,.14); }
    if(id==9.) { rough=.33; spec=.056; base=vec3(.013,.010,.009); }
    if((id==8.||id==1.) && travel>.29 && closeUp<.5 && P.y<23. && P.z< -6. && abs(P.x)<9.){
      // The screw and the heel carry a finer grind across the flats.
      vec2 face=vec2(local.y+.45*local.x+.092*local.z,local.z-.14*local.x);
      float stroke=.74*noise2(face*vec2(26.,.65))+.26*noise2(face*vec2(44.,.9));
      float grains=noise2(detail*29.);
      float mark=(stroke-.5)*.39+.31*(grains-.5);
      base=vec3(.077,.086,.102)*(1.+mark);
      bump=.062;
      spec=.36+.31*mark;
      rough=.244-.1*mark;
      n=normalize(n+.091*mark*bitangent+.05*(grains-.5)*tangent);
    }
    if(id==8. && textile==1. && local.z>58.05 && length(local.xy)<4.61) {
      float d=length(local.xy);
      float turn=noise2(vec2(d*46.,.36*local.y));
      float scratch=noise2(vec2(local.x*28.-7.602*local.y,local.y*.83));
      float wear=.52+.31*turn+.17*scratch;
      base=vec3(.167,.179,.193)*wear;
      spec=.36+.137*wear;
      rough=.273-.086*wear;
      vec2 radial=local.xy/max(d,.01);
      n=normalize(n+vec3(radial,.0)*(.067*(turn-.49))+.029*(scratch-.5)*bitangent);
      if(d<3.81) ao*=.19+.81*smoothstep(58.679,58.982,local.z);
    }
    if(id==8. && P.y<1. && closeUp==0.) {
      // The gauge plate has a brushed surface and casts a narrow contact
      // shadow where it meets the cloth.
      base *= .74+.26*noise2(P.xz*vec2(.28,2.3));
      spec *= .52;
      ao *= .53+.35*smoothstep(12.,51.,P.x);
    }
    spec *= .97 + .105*buff + .155*fleck.x;
    bump += .07*rough;
    if(id==4.) {spec *= .78+.22*smoothstep(-.31,.1,buff); base*=.9+.19*fleck.y;}
  } else if(id==5. || id==6. || id==10.){
    float table = id==10.?1.:0.;
    base=wood(P,n,id==6.?1.:0.,table);
    spec=.056+buff*.021;
    rough=.34+fleck.y*.11;
    bump=.071;
    if(table>.5&&textile<2.){
      vec2 edge = abs(P.xz-vec2(117.,-10.))-vec2(202.,90.);
      float d = length(max(edge,vec2(0.)))-26.;
      ao *= .16 + .84*smoothstep(-6.,35.,d);
      ao *= .68+.32*smoothstep(-16.,126.,d);
      ao *= .113+.887*smoothstep(-109.,-72.,P.y);
    }
  } else if(id==7.){
    float a=atan(P.z+4.,P.x-197.) - feed/18.62;
    float course=P.y*.742 + 2.1*sin(2.*a+P.y*.124);
    float thread=sin(tau*course)*(1.-smoothstep(.18,.67,fwidth(course)));
    float bundles=noise2(vec2(a*4.+.26*P.y,P.y*1.43));
    base=vec3(.538,.014,.003)*(.72+.18*thread+.48*bundles+.24*fleck.x);
    rough=.59; bump=.16; spec=.031;
    ao = .47+.53*band(215.,255.,2.65,P.y);
    hair=.24;
  } else if(id==24. || id==25.) {
    // The freshly cut cotton shows individual ends. Indigo yarns run
    // across the section, with fine fibres following the surface twist.
    vec2 tow = id==25. ? st*3.8 : vec2(st.x,local.z-local.y*.54);
    float seed=noise2(detail*9.);
    vec2 noise=texture2D(grain,(detail+st.x*.01)*.274).rg;
    if(id==25.) {
      float rim=1.-.42*smoothstep(.52,1.04,length(st));
      float fibre=noise2(st*12.+seed);
      base=mix(vec3(.287,.241,.176),vec3(.785,.746,.641),.51*noise.r+.32*seed+.17*fibre);
      base*=vec3(.83,.895,1.025)*(.53+.831*fibre);
      ao=(.56*rim+.216)*(.49+.51*sat(dot(n,eye)));
      n=normalize(n+.44*(tangent*(noise.r-.5)+bitangent*(noise.g-.5)));
    } else {
      float lay=tow.y+.59*st.x+.059*seed;
      float ridge=noise2(vec2(st.x*8.,lay*61.));
      float slub=.61+.78*noise2(vec2(tow.x*1.6,.51+local.z*16.));
      base=mix(vec3(.008,.025,.078),vec3(.051,.119,.241),ridge)*slub;
      base*=.77+.48*noise.x+.3*(seed-.5);
      n=normalize(n+.14*(ridge-.5)*tangent+.23*(noise.g-.5)*bitangent);
    }
    rough=.89; bump=.22; spec=.009;
    hair=.18;
  } else if(id==11. || id==17. || id==21. || id==22.){
    vec2 f = st * vec2(2.85,3.15);
    f+=.09*vec2(sin(st.y*.66+st.x*.81),cos(st.x*1.15+st.y*.34));
    // Filter the weave as soon as one pixel covers an individual yarn.
    vec2 texel = 1.-smoothstep(vec2(.24),vec2(.79),fwidth(f));
    float twill = sin(tau*(f.x-f.y*.76))*(1.-smoothstep(.35,.7,fwidth(f.x-f.y*.76)));
    vec2 uv = sin(tau*f)*texel;
    float tooth = uv.x*.17+uv.y*.23+twill*.34;
    float diagonal = f.x-f.y*.717;
    float rib=.5+.5*cos(tau*diagonal/3.);
    float exposed=smoothstep(.6,.98,rib)*texel.x*(textile>1.5?.25:.62);
    vec2 yarn = texture2D(grain, f/256.).rg;
    float mottling = .758 + .322*noise2(f*.083)+.164*noise2(f*.006);
    base = vec3(.0138,.049,.146)*mottling;
    base *= .72 + .59*yarn.y+.37*tooth;
    float slub=noise2(st*vec2(.031,.92)) + noise2(st*vec2(.411,.074));
    base*=.648+.292*slub;
    float stroke=noise2(st*vec2(.82,.17)+12.);
    float chalk=smoothstep(.61,.92,stroke+noise2(st*1.94)*.24);
    base*=.88+.24*stroke+.09*chalk;
    base += vec3(.075,.077,.081)*exposed*(.32+.92*yarn.r);
    base += vec3(.006,.009,.012)*chalk;
    // The three-over-one twill has a coarser diagonal than either
    // individual yarn. Keep that diagonal legible across the shallow DOF.
    float ribs=(st.x-.752*st.y)*.964+.149*noise2(st*vec2(.75,.12));
    float w=1.-smoothstep(.24,.81,fwidth(ribs));
    float sel=cos(tau*ribs);
    float fine=smoothstep(.31,.86,sel)*(.44+.54*yarn.x);
    base*=1.+.186*w*sel;
    float nearFoot=(id==11.&&textile<.5&&closeUp<.5)?smoothstep(.24,.52,travel):0.;
    if(textile>1.5 || nearFoot>0.) {
      vec3 distant=base+vec3(.025,.027,.036)*fine*w;
      // Pale picks show between three indigo floats. The adjacent
      // warp end binds one pick later. Fade the individual fibres into
      // the larger diagonal when they are below the pixel footprint.
      vec2 slant = vec2(noise2(st*vec2(.47,.096)),noise2(st*vec2(.149,.31)));
      vec2 lay = st * vec2(3.82,2.96) + (yarn-.5)*.246+(slant-.5)*.452;
      lay+=.16*vec2(sin(st.x*.242+st.y*.328),cos(st.x*.463-st.y*.168));
      if(nearFoot>0.) {
        lay+=.52*(yarn-.5) + .52*(slant-.5);
        lay.y*=-1.;
      }
      vec2 aa = 1.-smoothstep(vec2(.22),vec2(.65),fwidth(lay));
      vec2 core = .5+.5*cos(tau*lay);
      float phase = (lay.x-lay.y)*.25;
      float scale = 1.-smoothstep(.22,.66,fwidth(phase));
      float rib = .5+.5*cos(tau*phase);
      float mask = smoothstep(.565,.978,cos(tau*(floor(lay.x+.5)-lay.y)*.25));
      float fibre = noise2(lay*vec2(1.31,.163));
      float tuft = noise2(lay*vec2(.24,1.4));
      float cotton = mask * (.43+.57*core.y)*aa.x*aa.y;
      // The resolved and filtered views share an average albedo.
      float fleck = mix(smoothstep(.64,.955,rib)*scale*.42,cotton,aa.x*aa.y);
      if(nearFoot>0.) {
        float fibreEnd=noise2(lay*vec2(1.19,.93));
        float pressed=(.52+.7*core.y)*(.12+.71*fibreEnd);
        fleck*=mix(1.,pressed,nearFoot);
      }
      float body = .93+.35*(core.x-.5)*aa.x+.21*(rib-.5)*scale;
      base=vec3(.0107,.0308,.099)*body*(mottling-.091)*(.47+.53*fibre+.21*chalk+.31*slub);
      base*=.74+.49*yarn.y+.19*(tuft-.5);
      base+=vec3(.068,.071,.078)*fleck*(.19+.78*tuft+.54*yarn.r)*(.41+1.22*slant.x);
      float worn = noise2(st*vec2(.082,.65)+16.);
      base+=vec3(.016,.018,.022)*smoothstep(.69,.99, .59*worn+.41*fibre);
      float pale = smoothstep(.55,.92,noise2(st*vec2(4.22,.156))*.68+.32*yarn.y);
      base+=vec3(.029,.033,.04)*pale*(.14+.86*worn);
      vec2 relief = sin(tau*lay)*aa;
      float resolve=textile>1.5?1.:nearFoot;
      n=normalize(n+.151*resolve*mix(relief.x*tangent,relief.y*bitangent,mask));
      // At a grazing angle the floats inside a single rib must be
      // resolved separately or the reflection reads as long stripes.
      if(nearFoot>0.){
        float fuzz=noise2(lay*vec2(5.9,1.37));
        float loose=noise2(lay*vec2(.49,2.13));
        base*= (1.26+.18*chalk+.88*(fuzz-.5)+.39*(loose-.5))*(1.+.099*scale*(rib-.5));
        base+=.043*aa.x*aa.y*mask*fuzz*loose*loose;
        base=mix(distant,base,nearFoot);
      }
      if(textile==2.) {
        vec2 crease=vec2(local.x-${SPACING}*clamp(floor(local.x/${SPACING}+.5),-${LOOPS}.0,0.),local.z);
        float hole=length(vec2(1.46*crease.x-.31*crease.y,.92*crease.y))+.083*(fibre-.47)+.044*(yarn.r-.54);
        ao*=.15+.85*smoothstep(.059,.209,hole);
        float dimple=exp(-square((hole-.32)*3.59));
        ao*=1.-.34*dimple*sat(.47-1.4*(crease.x+crease.y));
        n=normalize(n-.74*dimple*(tangent*crease.x+bitangent*crease.y));
        base*=.36+.64*smoothstep(.106,.312,hole);
        float lip = exp(-square((hole-.22)*11.));
        base+=vec3(.029,.031,.037)*lip*smoothstep(-.14,.14,crease.x+crease.y);
      }
    }else if(textile<.5&&closeUp<.5) {
      base+=vec3(.025,.027,.036)*fine*w;
    }
    base*=.76+.32*noise2(f*.237)+.135*noise2(f*.0315);
    if (id==11. && closeUp<.5 && textile<.5) {
      // The warp doubles back at the selvedge. Two pale yarns run just
      // inside it. The dark interruptions are punctures at stitch pitch.
      float hem = band(-3.82,.6,.34,st.x);
      float border = .86*band(-1.97,-1.28,.35,st.x)+.71*band(-3.34,-2.99,.32,st.x);
      base*=1.+.57*hem;
      base+=vec3(.106,.131,.16)*border*(.3+1.2*yarn.x);
      float dz = mod(P.z-feed+1.8,3.6)-1.8;
      float d = length(vec2(P.x,dz));
      float pinch=1.-smoothstep(.5,1.65,d);
      base *= 1.-.77*pinch*smoothstep(-1.,1.,P.z);
    }
    if(id==17.) {
      float filaments = noise2(vec2(st.y*51.,st.x*243.));
      base=mix(vec3(.032,.071,.162),vec3(.105,.207,.354),filaments);
      base*=.85+.25*sin(st.y*23.+st.x*139.);
    }
    if(id==21.) base=mix(vec3(.043,.085,.157),vec3(.31,.34,.37),sat(.55+4.*fleck.x));
    rough=.86; spec=.007; bump=.37;
    hair=.11;
    if(textile<.5){
      ao *= 1.-.84*falloff(vec2(P.x*.093,P.z*.065));
      ao *= 1.-.33*falloff(vec2(P.x*.031,P.z*.031));
    }
    n=normalize(n+mix(.081,.028,nearFoot)*(uv.y*tangent+uv.x*bitangent));
  } else if(id==12. || id==13.){
    float phase = tau*st.y - st.x*5.73;
    float ply = 3.*(phase+.075*sin(st.x*8.7)+.041*sin(st.x*23.));
    float yarn = noise2(vec2(st.x*8.,phase*9.));
    float fibres = noise2(vec2(st.x*29.,phase*38.+st.x*19.23+yarn*2.));
    float twist = sin(phase*44.+st.x*17. + yarn*5.);
    float threadView=max(max(min(textile,1.),closeUp),smoothstep(.11,.394,travel));
    micro=1.-threadView*(.23*cos(ply)+.09*twist+.52*(.52-fibres)+.33*(.54-yarn));
    n=normalize(n+threadView*(.09*twist+.17*(fibres-.5))*tangent);
    base=(id==12. ? vec3(.63,.018,.0024) : vec3(.87,.73,.5))*micro;
    if(id==12.) base+=vec3(.25,.008,0.)*(1.-threadView);
    if(id==12. && st.y>1.1) base+=vec3(.42,.078,.013)*(.47+yarn);
    hair=.28; spec=.023; bump=.067; rough=.69;
  } else if(id==19.) {
    vec2 delta=local.yz+vec2(23.85,0.);
    float a=atan(delta.y,delta.x),rad=length(delta);
    float thread=rad-.043*a+.025*sin(a*7.+rad*2.);
    float ply=sin(22.4*thread);
    float fibers=noise2(vec2(thread*32.,a*49.7+thread*11.));
    base=vec3(.929,.812,.578)*(.653+.386*fibers+.123*ply+.076*sin(a*90.+thread*4.3));
    rough=.68; bump=.132; spec=.021; hair=.24;
    n=normalize(n+vec3(.0,delta/max(.01,rad))*.12*ply);
    ao*=.38+.62*band(2.94,9.89,.96,rad);
    // The exposed barrel shows the sides of the turns. Light follows
    // the helical plies around it instead of concentric end rings.
    if(rad>9.25 && abs(local.x)<3.61) {
      float axial=local.x-.0435*a+.012*sin(a*11.+local.x);
      float twist=sin(tau*axial*10.91+a*52.+fibers*1.61);
      float tow=noise2(vec2(axial*25.,a*31.-axial*5.));
      float nap=noise2(vec2(48.*axial,a*97.+twist*1.5));
      base=vec3(.97,.877,.692)*(.54+.32*tow+.369*nap+.119*twist);
      n=normalize(n+vec3(.13*twist,.17*(nap-.5),.18*(tow-.5)));
      ao=.74+.26*smoothstep(.04,.29,3.61-abs(local.x));
    }
  } else if(id==20.) {
    base=vec3(.022,.024,.028)*(.65+.7*noise2(detail*2.31));
    rough=.32; spec=.087; bump=.109;
  } else if(id==23.) {
    base=vec3(.96,.375,.06);
    rough=.34; spec=.19;
  } else if(id>=14.){
    vec2 grind = vec2(local.x+.36*local.z,local.y);
    if(id==14.) grind=grind.yx;
    float streak = noise2(grind*vec2(2.7,45.));
    float scuff = noise2(grind*vec2(8.,29.)+2.);
    float grindmarks = streak-.5+(scuff-.5)*.35;
    rough=.106+scuff*.076;
    spec=.81+grindmarks*.41;
    base=vec3(.102,.112,.124)*(1.+grindmarks*.53);
    tint=id==15.?vec3(.97,.947,.91):vec3(.844,.89,.94);
    n=normalize(n+tangent*(.016*grindmarks)+bitangent*(.026*grindmarks));
    if(id==16.) {spec=.35; rough=.35; base*=.44;}
    if(id==14.) {
      // Reduced sky visibility inside the eye and at the ground recess.
      float rim = metal>17.5 ? 1.-smoothstep(.31,.464,abs(local.x)) : 0.;
      float recess = band(.79,2.69,.42,local.y)*smoothstep(.12,.283,local.x);
      ao *= (1.-.935*rim)*(1.-.63*recess);
    }
    if(id==15.) {
      float t = atan(local.z,local.y);
      if(t<-.01)t+=tau;
      ao *= .44+.56*(1.-smoothstep(.44,1.31,t));
      ao *= .73+.27*smoothstep(-.6,.3,n.y);
    }
    bump=.016;
  }
  n=normalize(n+bump*(fleck.x*tangent+fleck.y*bitangent));
  float nv = sat(dot(n,eye)), nl = dot(n,sun);
  vec3 r = reflect(-eye,n);
  float lit = shade(n,nl);
  float key = mix(windowLight(P),.70+.30*exp(-abs(P.x)*.21),closeUp);
  float opening = exp(-.042*square(P.x+.34*P.y+1.42)-.024*square(P.z));
  float aperture=1.;
  float fres = pow(1.-nv,4.);
  float power = 2./(rough*rough);
  float direct = pow(sat(dot(normalize(eye+sun),n)),power)*min(20.,.083*power);
  float fill = .048+.087*(n.y*.5+.5) + .055*sat(dot(n,vec3(.5,.34,.81)));
  vec3 color=base*(mix(vec3(1.,.78,.61),sky,.44+n.y*.36)*fill + 2.26*amber*key*sat(nl)*lit);
  vec3 refl = room(r,rough);
  if (id==1. && P.x>290. && P.y>68.) {
    // Worn nickel on the rim catches the full length of the window.
    refl += vec3(.48,.458,.411)*exp(-square((r.z+.09)*3.65));
    base+=vec3(.025);
  }
  if (id==12. || id==13.){
    color += base*(.29 + .39*sat(dot(n,eye)))*mix(1.22,.74,closeUp);
    color += vec3(.37,.185,.08)*pow(1.-nv,2.)*micro;
  }
  if (id==7.) {
    color += base*(.164+.162*sat(nv)+.55*sat(dot(n,sun)));
    color += vec3(.145,.026,.005)*exp(-square((n.x-.064)*2.45));
  }
  if (id==4.) color += base*.22;
  if (id==1.) {
    float rim = pow(1.-abs(n.y),3.)*.23;
    refl += sky*rim*exp(-square((r.z-.341)*4.55));
  }
  if(id==10. || id==5.) {
    float glow = id==10.? .019 : .041;
    float beam = smoothstep(-230.,24.,P.x-P.z*.25);
    float bloom = exp(-.000038*square(P.x-P.z*.58+75.));
    spec=glow*(.06+.94*beam)*(.26+.64*key);
    if(id==10.) {
      color += vec3(.052,.026,.009)*bloom*key;
      color *= (.52 + .48*beam);
    }
  }
  if(textile==3.){
    if(id==10.) {ao*=.36+.5*smoothstep(-68.,93.,P.x); spec*=.37;}
    if(id==11.){color*=.71+.31*noise2(st*.11);}
    if(id==12.){color+=base*(.85+.41*sat(nv)); color.gb*=.483;}
  }
  if(textile==4.) {
    float keyLight=smoothstep(-.58,.59,(-P.z-.47*P.x)/front);
    if (id==10.) {
      vec2 dims=abs(P.xz)-vec2(.5,.52)*front;
      float shadow=length(max(dims,vec2(0.)));
      ao*=.38+.62*smoothstep(0.,.089*front,shadow);
      color*=.46+.41*keyLight;
      spec*=.3;
    }
    if (id==11.) color*=.447+.55*keyLight+.157*noise2(st*.17);
    if (id==12.) {
      color+=base*(.18+.33*sat(nv));
      color*=vec3(1.06,.56,.54);
    }
  }
  if(textile==2.){
    if(id==10.){
      float light=.56+.43*smoothstep(-18.,10.,P.x-1.3*P.z);
      light*=.62+.38*smoothstep(-29.,3.,P.x-1.3*P.z);
      float localZ=(P.z<0. ? P.z+front-P.x*.084 : P.z-front+P.x*.069);
      vec2 box=abs(vec2(P.x+16.6,localZ))-vec2(20.9,7.08);
      float d=length(max(box,vec2(0.)));
      ao*=light*(.29+.71*smoothstep(0.,1.36,d))*(.66+.34*smoothstep(0.,4.8,d));
    }
    if(id==12.)color*=vec3(1.044,.52,.28);
    if(id==11.){
       color*=.618+.306*noise2(st*.472);
       color*=.58+.33*texture2D(grain, st*vec2(.89,2.4)/256.).g;
       color+=vec3(.007,.014,.024)*noise2(st*vec2(1.1,.31));
    }
  }
  if (id==12. && closeUp<.5 && P.z>.05 && P.y<20. && textile<.5 && travel<.25) {
    float gap = abs(mod(P.z-feed+1.8,3.6)-1.8);
    color+=vec3(.189,.002,.0004)*smoothstep(3.,31.,P.z);
    color *= .213+1.229*smoothstep(.187,.883,gap); color.gb*=.575;
  }
  if(id==0.) {
    spec *= .55;
    float streak = exp(-square((r.y-.472)*14.))*smoothstep(.08,.67,r.z);
    float edge = exp(-square((r.y-.591)*46.))*smoothstep(.27,.67,r.z);
    refl += mix(amber,sky,.56)*(streak*1.98+edge*.81);
    refl *= .6+.47*smoothstep(-.54,.61,r.y);
    float foot = abs(length((P.xz-vec2(248.,-7.))*vec2(1.,1.014))-70.);
    ao *= 1.-.85*exp(-.32*foot)*exp(-abs(P.y)*.48);
  }
  if (id>=1. && id<=4.) {
    spec *= .69 * (.4+.6*key);
    color *= .84;
  }
  if(closeUp>.01) {
    float cavity = exp(-.028*square(P.z)) * (.18+.82*exp(-.032*square(P.y+4.7)));
    float plate=smoothstep(-15.,-4.,P.y);
    float mild=.27+.73*exp(-.00155*square(P.z)-.0011*square(P.y+18.));
    float rim=pow(1.-nv,2.)*sat(dot(n,normalize(vec3(-.74,.23,-.83))));
    vec3 cold=vec3(.413,.57,.78);
    color+=cold*rim*.168 + base*(.096+.145*sat(dot(n,vec3(.49,-.38,-.69))));
    vec3 strip=vec3(1.,.781,.559)*(.13+1.1*band(.38,.81,.104,r.y))*smoothstep(-.16,.83,r.z)
            + cold*.58*band(-.39,.71,.137,r.y)*smoothstep(.41,.92,-r.z);
    if(id==1. || id==8. || id==3. || id==2. || id==20. || id==9.){
      aperture*=mix(.71,.39,plate)*mild;
      refl=refl*.53+strip*1.16;
      if(id==20.)aperture*=.43;
    }
    if(id==19.)aperture=(.591-.151*sat(n.y))*mild*(.832+.168*sat(n.x));
    if(id==12.){color+=base*.49;color.gb*=.618; color.r+=.58*smoothstep(29.,87.,length(cameraPosition));}
    if(id==16.) aperture*=.17+.276*exp(-.004*dot(P.xz,P.xz));
    if(id==14. || id==15.){
      float silver = exp(-square((r.x+.52)*4.1));
      float bounce = exp(-square((r.z-.48)*3.1))*smoothstep(-.5,.63,r.x);
      vec3 glints = sky*silver + amber*bounce*1.21;
      glints += amber*band(.52,.72,.12,r.y)*1.22;
      glints += sky*band(-.6,-.48,.054,r.z)*.62;
      refl = vec3(.019,.016,.014)+refl*.39+glints;
      spec*=.76;
      if(id==15.) {
        aperture = .58+.42*opening;
        refl *= .91;
        refl += amber*.64*exp(-square((r.y-.134)*12.)) * smoothstep(.36,.89,abs(r.z));
        refl += sky*band(-.78,-.52,.09,r.y)*1.37 + sky*.072;
      }
    }
    if(id==12.) aperture *= 1.142;
    if(id==13.) aperture *= .72;
    // The head recedes with the workshop as the cut passes the plate.
    // Fade the part above the cloth together so it never appears clipped
    // halfway up the shank, even if the user stops in the cutaway.
    if(id==14.||id==18.||id==12.||id==13.) {
      float level=(id==14.||id==18.)?.65:(1.036+3.1*section);
      // The take-up side of the loop rises into shadow. Retain the full
      // strand here so the frame edge, not a clip plane, ends the pull.
      if(id==12. && P.z>.15) {
        float up=smoothstep(.115,.481,section)*smoothstep(.15,.54,P.z);
        level+=up*9.8;
        aperture*=1.-.995*smoothstep(2.56,8.67,P.y)*up;
      }
      float fade=smoothstep(.834,.936,travel);
      float zone=smoothstep(level-.34,level+.236,P.y);
      if(P.y>level+.233 && fade>=.998)discard;
      aperture*=1.-fade*zone;
      if(zone*fade>.963)discard;
    }
    if(id==24. || id==25.) {
      aperture=.21+.35*exp(-.0031*square(P.z));
      color+=base*(id==25.?.22:.32);
    }
    if(id==11. || id==17. || id==22.) {
      aperture=.42+.73*exp(-.0017*square(P.x)-.0012*square(P.z));
      color += base*(.61+.19*sat(nv));
    }
  }
  if((id==11. || id==17. || id==21.) && closeUp<.5){
    color+=base*(.152+.083*sat(dot(n,vec3(0.,.5,.72))));
    if(textile<.5 && P.z>55.){
      float bounce=smoothstep(58.,219.,P.z);
      color+=base*bounce*(id==21.?.445:.155);
    }
  }
  if(textile>.5 && (id==11. || id==22. || id==17. || id==21.)){
    color+=base*.164;
    if(textile==1.) {color+=base*.207; color*=.81+.19*sat(n.y);}
  }
  if(textile==1. && (id==24.||id==25.||id==22.||id==21.)) {
    float mid=.074*sin(local.x*.356)+.024*sin(local.x*2.3);
    float seam=abs(local.y-mid);
    float hole=mod(local.x+2.135,4.27)-2.135;
    float face=smoothstep(-1.58,-.28,local.z);
    if(id==24.||id==25.) color+=base*(.184+.172*sat(nv));
    if(id==21.)color=mix(color,vec3(.54,.455,.348),.73);
    ao*=.116+.884*smoothstep(.043,.214,seam);
    ao*=.982-.69*face*exp(-square((hole-.12)*2.35));
    if(id==22.)ao*=.48+.54*smoothstep(.06,.64,abs(n.y));
    else ao*=.63+.41*face;
  }
  if(textile==1. && (id==12.||id==13.)){
    float x=mod(local.x+2.135,4.27)-2.135;
    float h=local.y-seat-.074*sin((local.x-x)*.356)-.024*sin((local.x-x)*2.3);
    float cover=id==13. ? falloff(vec2((x+.225)*6.2,(h-.12)*4.8))
                       : falloff(vec2((x-.207)*4.5,(h-.142)*4.1));
    ao*=1.-.71*cover;
    color*=vec3(.844,.748,.688);
  }
  color += spec * tint * (refl + amber*direct*lit*key);
  color += refl * fres * (1.-spec) * (1.-rough)*((id==10.||id==5.)?.042:.32);
  color += hair * base * pow(1.-nv,2.);
  color *= ao * aperture;
  if (id==16.) color += vec3(.00247,.0012,.00063);
  // Store background coverage in the spare channel. This follows the
  // colour through the multisample resolve and every mip level.
  float back=smoothstep(.092,.275,1.-focal*gl_FragCoord.w);
  gl_FragColor = vec4(filmic(color) + (hash(gl_FragCoord.xy)-.5)/255.,back);
}
`

function makeGrain() {
	const b = new Uint8Array(256 * 256 * 4)
	let x = 89591
	for (let i = 0; i < b.length; i++) {
		x ^= x << 13
		x ^= x >>> 17
		x ^= x << 5
		b[i] = x & 255
	}
	const texture = new T.DataTexture(b, 256, 256, T.RGBAFormat)
	texture.wrapS = texture.wrapT = T.RepeatWrapping
	texture.magFilter = T.LinearFilter
	texture.minFilter = T.LinearMipMapLinearFilter
	texture.generateMipmaps = true
	texture.needsUpdate = true
	return texture
}

export class WindowLight {
	readonly eye = new T.OrthographicCamera(-350, 350, 350, -350, 1, 1250)
	private depth = new T.MeshBasicMaterial({ side: T.DoubleSide, colorWrite: false })
	private map = new T.WebGLRenderTarget(1536, 1536, {
		depthTexture: new T.DepthTexture(1536, 1536),
		minFilter: T.NearestFilter,
		magFilter: T.NearestFilter,
	})
	readonly uniforms = {
		sun: { value: new T.Vector3(-0.84, 1, -0.55).normalize() },
		sunView: { value: new T.Matrix4() },
		grain: { value: makeGrain() },
		shadow: { value: this.map.depthTexture },
		closeUp: { value: 0 },
		section: { value: 0 },
		textile: { value: 0 },
		seat: { value: 0 },
		front: { value: 10 },

		focal: { value: 1 },
		feed: { value: 0 },
		travel: { value: 0 },
		aspect: { value: 1 },
	}
	readonly material = new T.ShaderMaterial({
		vertexShader: vertex,
		fragmentShader: fragment,
		uniforms: this.uniforms,
		side: T.DoubleSide,
		toneMapped: false,
	})

	shadows(gl: T.WebGLRenderer, stage: T.Scene, near: number, inside: number) {
		const cam = this.eye,
			aim = new T.Vector3(115 * (1 - near), 60 - near * 66, 0)
		if (inside) aim.set(0, -19, 0)
		const study = this.uniforms.textile.value
		if (study === 1) aim.set(33, 111, 57)
		if (study === 2) aim.set(-6, 1, 0)
		if (study === 3) aim.set(0, 22, 0)
		if (study === 4) aim.set(0, 1, 0)
		const span = inside
			? 36
			: study === 1
				? 87
				: study === 2
					? 53
					: study === 3
						? 152
						: study === 4
							? this.uniforms.front.value * 0.86
							: 340 * Math.pow(0.081, near)
		this.uniforms.sun.value
			.set(inside ? 0.79 : -0.84, inside ? 0.316 : 1, inside ? 0.625 : study === 1 ? 0.72 : -0.55)
			.normalize()
		cam.left = cam.bottom = -span
		cam.right = cam.top = span
		cam.far = span * 4 + 1
		cam.position
			.copy(this.uniforms.sun.value)
			.multiplyScalar(span * 2)
			.add(aim)
		cam.lookAt(aim)
		cam.updateProjectionMatrix()
		cam.updateMatrixWorld()
		this.uniforms.sunView.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
		this.uniforms.closeUp.value = inside
		gl.setRenderTarget(this.map)
		stage.overrideMaterial = this.depth
		gl.render(stage, cam)
		stage.overrideMaterial = null
		gl.setRenderTarget(null)
	}
	dispose() {
		this.uniforms.grain.value.dispose()
		this.depth.dispose()
		this.material.dispose()
		this.map.dispose()
	}
}
