import { exposure } from './spray-shader'

/** Orthographic aerial survey. Coordinates are measured in complex-plane
 * units at the opening scale. The field, relief and lens are separate so
 * a moving bead never has to iterate the Mandelbrot set again. */
export const vertex = `#version 300 es
out vec2 uv;
void main() {
  uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(uv * 2. - 1., 0., 1.);
}`

const header = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
in vec2 uv;
layout(location=0) out vec4 colour;
uniform vec2 span, anchor, turn;
uniform vec2 phase;
uniform float octave, blend;
uniform sampler2D grain;

vec2 mul(vec2 a, vec2 b) { return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x); }
float sq(vec2 z) { return dot(z,z); }
float sat(float t) { return clamp(t,0.,1.); }
vec2 position(vec2 q) { return mul((q-anchor)*span,turn); }
vec2 rockUV(vec2 q) { return phase + octave * position(q); }
float fade() { return smoothstep(0.,1.,blend); }

// A tile of independent, deterministic random numbers. Bicubic easing
// before the bilinear lookup makes a smooth slope across each cell.
float noise(vec2 q) {
  vec2 p = floor(q), f = q-p;
  return texture(grain,(p + f*f*(3.-2.*f) + .5)/256.).r;
}
float grit(vec2 q) { return texture(grain,q/256.).g; }
float fbm(vec2 p) {
  vec2 q = vec2(p.x-p.y,p.y+p.x);
  return .49*noise(p) + .27*noise(q*1.5) + .155*noise(4.*p) + .085*noise(6.*q);
}
`

export const field = header + `
layout(location=1) out vec4 mark;
float firstEscape=0.;
// The worker supplies Z. The fragment carries d and dz/dt, where
// c=C+t*scale. Even at the last stop t stays of order one.
uniform sampler2D track;
uniform int last, steps, skip, trackRow;
uniform float scale, cliff, depth, landing;
uniform vec2 centre, origin;
uniform vec4 A, B, D, corner, east, north, unit;
uniform bool refine, fast;
// Upload V times the pixel scale. Multiplying tiny deltas on the
// GPU first can flush the low part to zero at the deepest stops.
uniform vec4 U, scaledV;
float returnRadius = 0.;

vec4 stored(int n) { return texelFetch(track,ivec2(n & 255,(n >> 8)+trackRow),0); }
vec2 Z(int n) { return stored(n).xy; }

vec2 escaped(vec2 z, vec2 c, vec2 der, int i) {
  // Move outside the transition region before taking a logarithm.
  // Additional steps affect the relief, never the escape decision.
  firstEscape=float(i+1);
  int n = i+1;
  for(int j=0;j<4;++j) {
    if(sq(z)>4096.) break;
    der = 2.*mul(z,der) + vec2(scale,0.);
    z = mul(z,z)+c;
    ++n;
  }
  float r=length(z);
  float smoothN=float(n)+1.-log2(log(r));
  return vec2(r*log(r)/max(1.e-15,length(der)), smoothN);
}

vec2 survey(vec2 p) {
  vec2 t = origin + p;
  vec2 c = centre + p*scale;
  float x = c.x-.25, q = x*x + c.y*c.y;
  if (q*(q+x) < .25*c.y*c.y-1.e-6 || sq(c+vec2(1,0)) < .062499) return vec2(-1.,0.);
  vec2 dz = mul(t,A.xy+mul(t,B.xy+mul(t,D.xy)));
  vec2 der = A.xy + mul(t,2.*B.xy + 3.*mul(t,D.xy));
  vec2 base = Z(skip), z = base + dz;
  float sensitivity = 0.;
  int m = skip;
  for (int i=skip; i<steps; ++i) {
    // At the small island the reference repeats every 75 hops.
    // Near zero a whole cycle is linear in z² and dc. Outside its
    // small validity radius use every individual iterate as usual.
    if (fast && m==0 && sq(z)<1.e-24 && i+last<=steps) {
      vec2 uz=mul(U.xy,z);
      der=2.*mul(uz,der)+scaledV.xy;
      z=mul(uz,z)+mul(scaledV.xy,t)+Z(last);
      dz=z;
      sensitivity=max(sensitivity,sq(mul(U.xy,der))*1.e-7);
      i+=last-1;
      continue;
    }
    der = 2.*mul(z,der) + vec2(scale,0.);
    sensitivity=max(sensitivity,sq(der));
    if (last == 0) {
      z = mul(z,z) + c;
    } else {
      dz = mul(2.*base + dz,dz) + t*scale;
      base = Z(++m);
      z = base + dz;
      if (landing>.5 && i+1==last) returnRadius=length(z*1.e16);
      // Rebase at the critical point before a small difference is lost.
      if (sq(z)<sq(dz) || m==last) { m=0; base=vec2(0.); dz=z; }
    }
    if (sq(z)>4.) return escaped(z,c,der,i);
  }
  // A stable interior orbit needs no second pass. A negative x marks it.
  return vec2(sensitivity<400.?-1.:0.,0.);
}

// On the last still pass revisit the ill-conditioned coast samples. Each
// pair is a complex number carried as a high part (xy) and a residual (zw).
// Some drivers contract away the rounding errors unless the rounded
// intermediates are made observable as bit patterns.
uniform uint keepBits;
vec2 rounded(vec2 a) { return uintBitsToFloat(floatBitsToUint(a)&keepBits); }
vec4 add(vec4 a, vec4 b) {
  vec2 s=rounded(a.xy+b.xy);
  vec2 v=rounded(s-a.xy);
  vec2 e=rounded(a.xy-rounded(s-v))+rounded(b.xy-v)+(a.zw+b.zw);
  vec2 h=rounded(s+e);
  return vec4(h,e-rounded(h-s));
}
vec2 head(vec2 a) { return uintBitsToFloat(floatBitsToUint(a)&0xfffff000u); }
vec4 product(vec4 a, vec4 b) {
  vec2 h=rounded(a.xy*b.xy);
  vec2 ax=head(a.xy), ay=rounded(a.xy-ax), bx=head(b.xy), by=rounded(b.xy-bx);
  vec2 r=rounded(rounded(rounded(ax*bx-h)+ax*by)+ay*bx)+ay*by;
  return vec4(h,r+(a.xy*b.zw+a.zw*b.xy));
}
vec4 times(vec4 a, vec4 b) {
  return add(product(a.xxzz,b),product(a.yyww,vec4(-b.y,b.x,-b.w,b.z)));
}
vec2 checkCoast() {
  vec4 t=add(add(corner,product(east,vec4(gl_FragCoord.xx,0.,0.))),product(north,vec4(gl_FragCoord.yy,0.,0.)));
  vec4 delta=product(t,unit.xxzz);
  vec4 dz=times(t,add(A,times(t,add(B,times(t,D)))));
  vec2 der=A.xy+mul(t.xy,2.*B.xy+3.*mul(t.xy,D.xy));
  vec4 base=stored(skip), z=add(base,dz);
  int m=skip;
  for(int i=skip; i<steps; ++i) {
    // Stricter threshold for the compensated still pass.
    if (fast && m==0 && sq(z.xy)<1.e-30 && i+last<=steps && scale<1.e-30) {
      vec4 uz=times(U,z);
      der=2.*mul(uz.xy,der)+scaledV.xy;
      z=add(add(times(uz,z),times(scaledV,t)),stored(last));
      dz=z;
      i+=last-1;
      continue;
    }
    der=2.*mul(z.xy,der)+vec2(scale,0.);
    dz=add(times(add(2.*base,dz),dz),delta);
    if (last>0) base=stored(++m);
    z=add(base,dz);
    if(sq(z.xy)>4.) return escaped(z.xy,last==0?delta.xy:centre+delta.xy,der,i);
    if(last>0 && (sq(z.xy)<sq(dz.xy) || m==last)) { m=0; base=vec4(0.); dz=z; }
  }
  return vec2(0.);
}

vec2 fracture(vec2 q) {
  float warp = fbm(q*.5);
  vec2 fold=vec2(q.x*.25+q.y*.5,q.y-q.x);
  float veins=fbm(fold*1.25+1.35*warp);
  float seam=abs(veins-.47);
  float nick=noise(fold*11.);
  float crack=smoothstep(.006,.032,seam);
  return vec2(warp,.093*(warp-.5)+.044*seam+.012*crack+.0025*nick);
}

void main() {
  vec2 point = position(uv);
  vec2 data = survey(point);
  if (refine && data.x>=0. && data.x<.00018) data=checkCoast();
  float land = float(data.y == 0.);
  mark=vec4((1.-land)*log2(1.+firstEscape)/10.2,0.,0.,1.);
  float dist = max(0.,data.x);
  // A level crown, then very steep jointed faces, reefs and shallows.
  // Distance normalises the gradient of escape time as the camera dives.
  float cuts = .5+.5*cos(data.y*1.85);
  // Around the small copy an increasing number of radial filaments fit
  // in one pixel. Narrow the notional shoreline as their spacing falls.
  float spokes=landing*smoothstep(17.,24.,depth);
  float halo=landing*smoothstep(25.,31.4,depth);
  // A contour of the actual critical orbit, in the water only.
  // Crests join equal distances |z_75|, equally spaced on a log scale.
  float wave=16.*log(max(1.e-12,returnRadius));
  float rings=(.5+.5*cos(wave))*(1.-smoothstep(.6,2.7,fwidth(wave)));
  if (landing>.5) {
    dist*=mix(.68,1.18,spokes)*exp2(2.56*halo+3.92*cliff);
    cuts=mix(cuts,rings,smoothstep(24.,27.6,depth));
  }
  float shoreDist = dist * mix(1.,2.78,cliff);
  float surf = 1.-smoothstep(.00012,.022,shoreDist);
  float h = 0.;
  if (dist<.024) {
    vec2 q = rockUV(uv)*16.;
    vec2 rock=mix(fracture(q),fracture(2.*q),fade());
    float warp=rock.x, relief=rock.y;
    float exposure = 1.-exp(-.066*data.y);
    float shelf = surf*(1.-pow(sat(shoreDist*46.),.65));
    float wall = shelf*(.21+.23*exposure+.082*cuts+.16*warp) + surf*relief;
    // Narrow shelves at the opening scale. The polished crown has only
    // long-wavelength undulations. Its mask is still exactly the orbit test.
    float fold=mix(noise(q*.104),noise(q*.208),fade());
    float top=mix(.895+relief,.949+.027*(fold-.5)+.004*(warp-.5),cliff);
    h=mix(max(0.,wall*(1.-.41*cliff)),top,land);
  }
  colour=vec4(h,sat(log2(1.+dist*8192.)/16.),cuts,land);
}`

export const relief = header + `
uniform sampler2D terrain;
uniform vec2 texel;
uniform float drop, depth, overhead, time;
uniform int samples;
uniform float phone;
const vec2 sun = vec2(.54,.842);
uniform float height, padding, cliff, landing, crop;
uniform bool vacant;
vec4 light;
vec3 hour(vec3 dawn,vec3 noon,vec3 dusk,vec3 night) {
  return dawn*light.x+noon*light.y+dusk*light.z+night*light.w;
}

vec2 fieldAt(vec2 p) { return (p*crop+anchor*(1.-crop))/padding; }
float H(vec2 p) { return textureLod(terrain,fieldAt(p),.35).r; }

// Walk the viewing ray from just above the tallest rock down to sea
// level, then bracket its first intersection. The crown stays registered
// to the plane of the finger. In the bead view the ray is vertical.
vec2 surface(vec2 p) {
  vec2 ray = vec2(0., drop/span.y);
  float dt=1./float(samples), t=0.;
  if (overhead>.999) return p;
  for (int i=0; i<samples; ++i) {
    if (H(p + t*ray) >= 1.-t) break;
    t+=dt;
  }
  for(int i=0;i<5;++i) {
    dt*=.5;
    float mid=t-dt;
    if(H(p+mid*ray) >= 1.-mid) t=mid;
  }
  return p+t*ray;
}

// Soft sunlight from across the bay. Occluders close to the receiver
// leave a hard edge, then the penumbra opens out across the water.
float shadow(vec2 at,float z,float slope) {
  float shade=0., range=height/slope;
  int n=samples/2+3;
  for (int i=1;i<=n;++i) {
    float m=float(i)/float(n);
    float d=range*m*(.24+.76*m);
    vec2 uv2=at+sun*d/span;
    float spread=max(1.,.74*d/(texel.x*span.x)*(.085+1./float(n)));
    float above=(textureLod(terrain,fieldAt(uv2),log2(spread)).r-z)*height-d*slope;
    shade=max(shade,smoothstep(-.001-d*.085,.002+d*.055,above));
  }
  return shade;
}

float occlusion(vec2 at, float h) {
  vec2 v=vec2(.009,0.);
  float sum=0.;
  for(int i=0;i<6;++i){
    float dz=(H(at+v/span)-h)*height;
    sum+=sat(dz/(length(v)+.002));
    v=mul(v,vec2(.47,1.28));
  }
  return 1.-.11*sum;
}

vec3 normalAt(vec2 at) {
  vec2 x=vec2(texel.x,0.), y=vec2(0.,texel.y);
  vec2 slope=vec2(H(at+x)-H(at-x),H(at+y)-H(at-y)) / (2.*texel*span);
  return normalize(vec3(-slope*height,1.));
}

float sea(vec2 p) {
  // Two crossing sets of wavelets. Long crests are broken by shorter
  // capillary waves. The finest highlights face the low sun only.
  vec2 q=vec2(p.x*.78+.21*p.y,p.y*1.95-p.x*.12);
  float wind=fbm(p*4.);
  vec2 s=q*13. + vec2(wind*.8, wind*1.7-time*.13);
  float swell=noise(s);
  vec2 t=q*68.+3.1*swell+vec2(.31*time,-.52*time);
  float wave=noise(t);
  vec2 r=vec2(.84*q.x+.36*q.y,q.y-.23*q.x)*150.;
  float chop=grit(r+2.2*wave);
  float cap=grit(q*332.+3.*chop);
  return .12*(swell-.5)+.29*(wave-.5)+.38*(chop-.5)+.42*(cap-.5);
}

void main() {
  vec2 at=vacant?uv:surface(uv);
  vec4 field=vacant?vec4(0.,1.,.0,0.):textureLod(terrain,fieldAt(at),.35);
  float h=field.x;
  float dist=(exp2(field.y*16.)-1.)/(8192.*crop);
  float start=smoothstep(5.5,8.1,depth), evening=smoothstep(10.7,14.6,depth);
  float midnight=smoothstep(18.5,22.8,depth);
  float morning=smoothstep(30.18,31.98,depth);
  light=vec4(1.-start+morning,start-evening,evening-midnight,midnight-morning);
  float noon=light.y, night=light.w;
  // Keep a low copper sun on the last shoulders of the rose-coloured
  // coast as the water falls into violet shadow.
  float afterglow=4.*light.z*night;
  float elev=dot(light,vec4(.36-.092*cliff,1.16,.305,.56));
  vec3 L=normalize(vec3(sun,elev));
  vec3 eye=normalize(vec3(0.,-drop/height,1.));
  vec3 halfRay=normalize(L+eye);
  vec3 N=normalAt(at);
  float lit=max(0.,dot(N,L));
  float ao=vacant?1.:occlusion(at,h);
  float sunlit=vacant?1.:1.-shadow(at,h,elev);

  vec2 q=rockUV(at);
  float horizon=pow(uv.y,1.9);
  float streakX=mix(.79,.72,phone);
  float along=streakX-.12*(1.-uv.y);
  float dx=(uv.x-along)*mix(1.,.7,phone);
  float beam=exp(-dx*dx*21.);
  float glint=beam*mix(.21,1.15,horizon);
  float k=fade();
  vec3 ray=hour(vec3(1.,.665,.316),vec3(.93,1.,.98),vec3(1.,.48,.405),vec3(.31,1.,.814));
  vec3 sky=hour(vec3(.43,.52,.575),vec3(.53,.841,.86),vec3(.743,.289,.537),vec3(.235,.255,.512));
  vec3 stone=hour(vec3(.031,.043,.066),vec3(.104,.123,.122),vec3(.143,.045,.04),vec3(.016,.071,.059));
  float faces=smoothstep(.004,.065,h);
  vec3 col=vec3(0.);
  float glass = 0.;

  if(faces<1.) {
    vec2 water=(at-anchor)*span+vec2(8.);
    float cloud=mix(fbm(q*2.+vec2(1.,0.)),fbm(q*4.+vec2(1.,0.)),k);
    float moss=mix(noise(q*8.),noise(q*16.),k);
    float w=sea(water+.022*vec2(cloud,moss));
    float shoal=exp(-dist*4.2);
    float wash=exp(-dist*17.);
    vec3 ocean=hour(vec3(.046,.123,.155),vec3(.015,.327,.317),vec3(.144,.057,.217),vec3(.044,.036,.118));
    vec3 reef=hour(vec3(.19,.62,.593),vec3(.21,.823,.664),vec3(.911,.376,.509),vec3(.076,.53,.483));
    vec3 sunset=hour(vec3(.99,.543,.244),sky,vec3(1.,.38,.411),vec3(.313,.209,.645));
    ocean=mix(ocean,vec3(.103,.052,.204),afterglow);
    reef=mix(reef,vec3(.575,.243,.655),afterglow);
    sunset=mix(sunset,vec3(.84,.25,.52),afterglow);
    float amber=glint*.93+horizon*.18;
    float waterLight=.59+.74*cloud+.39*w+.19*(moss-.5);
    vec3 seaBase=mix(ocean,reef,shoal*(.79+.25*moss));
    seaBase = mix(seaBase,sky,.075+.28*horizon+.11*w);
    seaBase = mix(seaBase,sunset,amber*(1.-.37*shoal)*(.77+.58*w)*(1.-.5*night));
    col=seaBase*waterLight*(.43+.57*sunlit);
    col+=ray*pow(max(.0,glint+.39*w),2.)*.59*sunlit*(1.-.6*noon-.69*night);
    // A band of mirror facets. There is no light source beneath the water.
    float fire=smoothstep(.16,.42,w+.24*glint-.54*abs(dx));
    col+=ray*(.065+.95*fire)*(.042+2.62*glint*glint)*sunlit*(1.-.63*noon-.77*night);
    col+=sky*.38*smoothstep(.24,.43,w)*(.1+.7*shoal);
    float spray=mix(noise(q*140.+3.*moss),noise(q*280.+3.*moss),k);
    float rim=1.-smoothstep(.012,.068,dist+w*.013+.024*(spray-.5));
    float line=smoothstep(.58,.96,spray+.19*field.z+.35*w);
    float foam=sat(rim*(.14+1.1*line)+wash*wash*.39);
    // Whitewater breaks along the foot of the cliff. A narrower second
    // crest lies in the reflected light, with gaps between wavelets.
    float crest=exp(-55.*abs(dist-.017-.007*w-.011*(spray-.5)));
    foam=mix(foam,sat(.6*foam+crest*(.10+.44*spray)*(.5+line)),cliff);
    vec3 white=mix(mix(vec3(1.,.88,.67),vec3(1.,.985,.89),cliff),vec3(.89,1.,.97),noon);
    col=mix(col,white*mix(.69+.31*sunlit,.60+.40*sunlit,cliff),foam*(1.-.62*night));
    col+=night*vec3(.03,.91,.64)*(.1+.61*spray)*rim;
    float tide=landing*smoothstep(24.,27.6,depth)*(1.-smoothstep(30.2,31.92,depth));
    col+=tide*vec3(.13,.82,.615)*(.56*pow(field.z,12.)+.17*field.z)*(.71+.48*cloud+.52*w);
    col*=.76+.24*ao;
  }

  if(faces>0.) {
    float crown=smoothstep(.55,.905,field.w);
    float fleck=mix(grit(q*383.),grit(q*766.),k);
    float glaze=mix(noise(q*33.),noise(q*66.),k);
    float clefts=mix(fbm(q*75.),fbm(q*150.),k);
    float rock=.46+glaze*.34+clefts*.27+.35*fleck;
    float layer=.5+.5*sin(h*113.+8.*clefts+3.*glaze);
    float rough=.83+.28*layer+.18*field.z;
    vec3 base=hour(vec3(.19,.147,.11),vec3(.323,.332,.327),vec3(.343,.112,.063),vec3(.047,.135,.113));
    base=mix(base,vec3(.31,.115,.056),afterglow);
    ray=mix(ray,vec3(1.,.59,.32),afterglow);
    vec3 face=mix(base,stone,crown);
    float diffuse=lit*sunlit;
    float sheen=pow(max(.0,dot(N,halfRay)),mix(27.,104.,glaze));
    float rim=pow(1.-max(.0,dot(N,eye)),3.);
    vec3 mineral=rock*face*(.55+sky*(.08+.32*N.z))*ao;
    mineral+=ray*(.029+.40*(1.-crown))*rock*rough*diffuse;
    mineral+=ray*sheen*(.22+.44*glaze)*sunlit*(1.-.19*crown);
    mineral+=rim*sky*.21*ao;
    float fracture=pow(sat(dot(N,normalize(vec3(-.26,.28,.92)))),44.);
    mineral+=sky*(.015+.131*fracture)*(.29+.82*clefts)*crown;
    mineral+=vec3(.27,.38,.52)*smoothstep(.35,.68,glaze)*(.007+.026*clefts)*crown*ao;
    float edge=(1.-crown)*smoothstep(.34,.83,h);
    mineral+=edge*ray*(.087+.82*diffuse)*(.66+.68*fleck);
    mineral+=mix(sky,ray,.41)*(1.-crown)*.058*field.z;
    mineral*=.86+.14*ao;
    mineral+=night*vec3(.11,.93,.57)*(1.-crown)*(.012+.25*field.z)*(.3+.7*fleck);
    if (cliff>0.) {
      // Layers follow the vertical face. Direct light catches only
      // the upper lip. Short joints run down to the band of whitewater.
      vec2 wallUV=vec2(q.x*196.+q.y*121.,q.y*27.);
      float joint=noise(wallUV+2.*glaze);
      float level=overhead>.999?h:clamp(1.-(at.y-uv.y)*span.y/max(drop,1.e-5),0.,1.);
      float band=.5+.5*cos(level*42.+1.5*glaze+joint);
      float seam=smoothstep(.65,.96,band);
      vec3 basalt=mix(vec3(.047,.041,.039),vec3(.275,.212,.146),
        (.42+.25*layer+.19*joint-.26*seam)*(.7+.5*fleck));
      basalt*= (.66+.33*glaze+.27*joint)*(.51+.48*ao);
      basalt+=ray*(.04+.69*diffuse)*(.25+.92*joint)*rock*(.5+.55*band);
      basalt+=sky*.062*(1.-sunlit);
      basalt*=.68+band*.43;
      basalt+=vec3(.089,.076,.066)*smoothstep(.8,1.,band)*(.4+glaze);
      float high=smoothstep(.81,.95,level);
      float mask=textureLod(terrain,fieldAt(at),0.).a;
      float top=smoothstep(.68,.97,mask)*smoothstep(.78,.92,level);
      vec3 obsidian=vec3(.005,.009,.016)+sky*(.006+.037*clefts+.014*fleck);
      obsidian+=sky*.051*pow(glaze,5.)*(.73+.54*clefts);
      // Take the rim from a single slice of the crown. Sampling it down
      // the wall would streak the sun's reflection over the whole face.
      vec2 lip=uv+vec2(0.,.051*drop/span.y);
      mask=textureLod(terrain,fieldAt(lip),0.).a;
      vec2 across=texel*sun*1.76;
      float edgeLight=textureLod(terrain,fieldAt((lip+across)),0.).a;
      float edgeDark=textureLod(terrain,fieldAt((lip-across)),0.).a;
      float line=mask*max(0.,1.-textureLod(terrain,fieldAt(lip),1.74).a);
      line+=.61*max(0.,mask-min(edgeLight,edgeDark))*smoothstep(.35,.76,mask);
      vec3 rimLight=ray*(line*(.225+1.03*edgeDark)+.15*(1.-top)*high)*(.74+.42*fleck);
      mineral=mix(mineral,mix(basalt,obsidian,top)+rimLight,cliff);
      glass=cliff*top*faces;
    }
    col=mix(col,mineral,faces);
  }

  // Morning sea haze and a few wisps caught along the lee of the cliffs.
  vec2 air=vec2(uv.x*2.,uv.y*6.);
  float wisps=fbm(air*3.+fbm(air*1.7)*3.);
  float fog=.16*horizon*(.34+beam) + .052*smoothstep(.46,.76,wisps)*(1.-h);
  vec3 mist=hour(vec3(1.,.741,.543),vec3(.87,.95,1.),vec3(1.,.618,.521),vec3(.34,.23,.52));
  col=mix(col,mist,fog*(1.-.43*noon));
  col+=ray*(.055*glint*glint+.022*beam*horizon)*(1.-night)*(1.-.71*field.w);
  col*=1.-.255*sq(uv-vec2(.59,.55));
  colour=vec4(col,glass);
}`

export const lens = header + `
uniform sampler2D view, other;
uniform float join, spread, outline;
uniform vec2 size, stepSize;
uniform vec4 ball; // screen x, y, radius, height above ground
uniform vec2 trail[32];
uniform vec4 bounds;
uniform int count;
uniform float pulse, clock;

uniform bool shower;
` + exposure + `
float segment(vec2 p,vec2 a,vec2 b) {
  vec2 d=b-a;
  return length(p-a-d*sat(dot(p-a,d)/max(dot(d,d),.00001)));
}

vec3 resolve(vec2 q) {
  // Four bilinear footprints cover the supersampled relief at rest.
  vec2 d=stepSize;
  if (d.x==0.) return texture(view,q).rgb;
  return .25*(texture(view,q+d).rgb+texture(view,q-d).rgb+
    texture(view,q+vec2(d.x,-d.y)).rgb+texture(view,q+vec2(-d.x,d.y)).rgb);
}

void main() {
  vec3 col=resolve(uv);
  float polished=texture(view,uv).a;
  if(join>0.) {
    vec4 from=texture(other,uv);
    float w=join;
    if(spread!=0.) {
      // Resolve the next shore at the focus first. The edges follow,
      // so two busy silhouettes never cover the entire sky at once.
      vec2 focus=(uv-anchor)*sqrt(size/max(size.x,size.y));
      float drift=noise(uv*4.5+vec2(1.,2.))-.5;
      float phase=.5+spread*clamp(.966*length(focus)+.145*drift-.276,-.29,.29);
      w=smoothstep(phase-.20,phase+.20,join);
    }
    col=mix(col,from.rgb,w);
    polished=mix(polished,from.a,w);
  }
  if (polished>.001) {
    // Sky reflected in a nearly flat plane of obsidian. Keep it separate from
    // the cached landscape so a drifting cloud costs only a lens pass.
    vec2 p=(uv-vec2(.6,.54))*vec2(size.x/size.y,1.);
    p*=mix(1.,1.89,1.-smoothstep(.52,.96,size.x/size.y));
    vec2 q=vec2(p.x-.42*p.y,.33*p.x+p.y);
    float fold=fbm(q*3.6+vec2(1.5,3.));
    vec2 sky=vec2(q.x*3.,q.y*8.7)+vec2(.041*clock,2.);
    float facet=fbm(q*21.+fold*.38);
    float billow=fbm(sky+1.42*fold+.68*fbm(sky*2.)+.46*facet);
    float bright=smoothstep(.34,.74,billow);
    float horizon=smoothstep(-.16,.51,p.y+.15*fold);
    float slot=p.y-.30*p.x-.26*(fold-.48)+.019*(facet-.5);
    float catchLight=exp(-214.*slot*slot)*(.18+1.31*bright);
    vec3 reflection=vec3(.18,.237,.285)*(.12+.91*bright)*(.28+.74*horizon);
    reflection+=vec3(.31,.37,.43)*catchLight*(.55+.34*fold);
    reflection+=vec3(.47,.254,.103)*horizon*horizon*(1.-.57*bright);
    reflection*=.33+.18*facet;
    reflection+=vec3(.14,.165,.19)*pow(bright,2.)*exp(-4300.*slot*slot);
    reflection+=vec3(.055,.064,.083)*exp(-96.*(slot+.173)*(slot+.173))*(.4+bright);
    col+=polished*reflection;
  }
  vec3 gold=vec3(1.,.726,.291);
  vec2 p=vec2(uv.x,1.-uv.y)*size;
  if (count>0 && all(greaterThanEqual(p,bounds.xy)) && all(lessThanEqual(p,bounds.zw))) {
    float d=1.e5, r=1.e5;
    for(int j=0;j<count-1;j++){
      d=min(d,segment(p,trail[j],trail[j+1]));
      r=min(r,length(p-trail[j]));
    }
    d=min(d,segment(p,trail[count-1],ball.xy));
    r=min(r,length(p-trail[count-1]));
    col*=1.-.46*(1.-smoothstep(1.,3.,d));
    col+=.22*gold*exp(-.35*d);
    col=mix(col,vec3(1.,.835,.48),1.-smoothstep(.4,1.65,d));
    col=mix(col,vec3(1.,.94,.76),1.-smoothstep(2.1,3.5,r));
    float start=length(p-trail[0]);
    col=mix(col,gold,1.-smoothstep(.4,1.65,abs(start-6.5)));
    vec2 v=(p-ball.xy)/ball.z;
    float l=length(v);
    float ripple=abs(length(p-trail[count-1])-(.55+pulse*1.68)*ball.z);
    col+=gold*(1.-smoothstep(.2,1.4,ripple))*(1.-pulse)*.7;
    // The lens gathers sunlight into the far end of its shadow.
    vec2 foot = v-vec2(-.7,.92)*(1.+1.5*ball.w);
    col*=1.-.75*exp(-1.19*sq(foot*vec2(.79,.93)));
    col*=1.-.62*(1.-ball.w)*exp(-2.7*sq(v-vec2(-.2,.53)));
    col+=gold*.87*exp(-12.*sq(foot-vec2(-.2,.24)))*(1.-.71*ball.w);
    if(l<1.07) {
      vec3 n=vec3(v,sqrt(max(0.,1.-l*l)));
      vec2 offset=v*vec2(1,-1)*ball.z/size;
      vec3 through=texture(view,uv-offset*(1.4+1.62*n.z)).rgb;
      float fresnel=pow(1.-n.z,2.3);
      float shine=max(0.,dot(n,normalize(vec3(.43,-.51,.68))));
      float caustic=max(0.,dot(n,normalize(vec3(-.45,.69,.58))));
      float rim=exp(-208.*(l-.87)*(l-.87));
      float sky=smoothstep(.03,.15,-v.y+.22*v.x+.22*l*l);
      vec3 bead=through*vec3(1.,.95,.77)*1.12 + vec3(.066,.044,.015);
      bead+=mix(vec3(.11,.061,.023),vec3(.39,.53,.57),sky)*(.43+.42*v.x+.13*l);
      bead+=gold*rim*(.52+.48*v.y)+fresnel*vec3(1.,.97,.89);
      bead+=vec3(1.,.97,.87)*(pow(shine,18.)*.48+pow(shine,142.)*3.5);
      bead+=gold*pow(caustic,10.)*1.39;
      bead+=vec3(.8,.93,1.)*.95*exp(-435.*(l-.83)*(l-.83))*sat(-v.x-v.y);
      col=mix(col,bead,1.-smoothstep(.94,1.055,l));
    }
  }
  if(shower) col=reveal(col,p/size);
  if(outline>0.) {
    // The alpha channel of the original scene identifies the glass,
    // registered at the same scale without undoing the copy's rotation.
    vec2 dx=vec2(1.25/size.x,0.),dy=vec2(0.,1.25/size.y);
    float a=texture(other,uv).a;
    vec2 h=vec2(texture(other,uv+dx).a,texture(other,uv-dx).a);
    vec2 v=vec2(texture(other,uv+dy).a,texture(other,uv-dy).a);
    float edge=max(max(h.x,h.y),max(v.x,v.y))-min(min(h.x,h.y),min(v.x,v.y));
    col=mix(col,vec3(1.,.71,.298),outline*a*.135);
    col=mix(col,vec3(1.,.868,.48),outline*sat(edge));
  }
  // Suppress 8-bit banding in quiet water.
  col+=(texelFetch(grain,ivec2(gl_FragCoord.xy)&255,0).b-.5)*.011;
  colour=vec4(col,1.);
}`
