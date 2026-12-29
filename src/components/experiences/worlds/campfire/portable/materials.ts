// A single camera convention for metric depth, particles, surfaces and sections.
export const cameraGLSL = `
uniform vec3 eye;
uniform mat3 basis;
uniform vec2 screen;
uniform float clock;
uniform float aspect;
uniform float halfFov;
uniform float fire;
uniform float afterglow;
uniform float gust;
uniform float wet;
uniform float night;
const float nearZ = .018;
const float farZ = 14.;
const float za = (farZ + nearZ)/(farZ - nearZ);
const float zb = 2.*farZ*nearZ/(farZ-nearZ);
vec4 project(vec3 p) {
  vec3 v = (p - eye) * basis;
  return vec4(v.x / (halfFov*aspect), v.y / halfFov, za*v.z - zb, v.z);
}
float depth(float z) { return zb / (za - 2.*z + 1.); }
vec3 direction(vec2 uv) {
  return basis * vec3((2.*uv - 1.) * halfFov * vec2(aspect,1.), 1.);
}
`

export const screenVert = `#version 300 es
precision highp float;
out vec2 uv;
void main(){
  uv=vec2((gl_VertexID<<1)&2, gl_VertexID&2);
  gl_Position=vec4(uv*2.-1.,0.,1.);
}
`

export const surfaceVert = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 coords;
layout(location=3) in vec3 info;
out vec3 pos;
out vec3 norm;
out vec3 object;
out vec3 feature;
uniform vec4 logPose;
uniform vec3 logHub;
uniform vec3 logAxis;
uniform float lidY;
` + cameraGLSL + `
vec3 turn(vec3 v, vec3 axis, float a) {
  return v*cos(a) + cross(axis,v)*sin(a) + axis*dot(axis,v)*(1.-cos(a));
}
void main() {
  pos = position;
  norm = normal;
  object = coords;
  feature = info;
  float kind = floor(info.x);
  if (kind == 6. || kind == 7.) {
    pos = logHub + turn(position-logHub,logAxis,logPose.w) + logPose.xyz;
    norm = turn(normal,logAxis,logPose.w);
  } else if (kind == 8.) pos.y += lidY;
  gl_Position = project(pos);
}
`

export const surfaceFrag = `#version 300 es
precision highp float;
precision highp sampler3D;
uniform sampler3D noiseTex;
uniform vec4 section;
uniform float cut;
uniform float charred;
uniform float lidY;
in vec3 pos;
in vec3 norm;
in vec3 object;
in vec3 feature;
out vec4 color;
` + cameraGLSL + `
vec3 noiseAt(vec3 v) { return texture(noiseTex, v/48.).rgb; }
float grain(vec3 v) {
  return dot(vec3(.55,.30,.15), vec3(noiseAt(v).x,noiseAt(v*2.07).y,noiseAt(v*4.21).z));
}
// Distance to the nearest fracture in a warped cellular material.
float seam(vec2 uv) {
  vec2 cell = floor(uv), f = fract(uv);
  vec2 best = vec2(6.);
  for(int i=-1; i<=1; i++) for(int j=-1; j<=1; j++) {
    vec2 offset = vec2(i,j);
    vec2 v = fract(vec2(.1031,.1379)*dot(cell+offset,vec2(41.97,97.24)));
    vec2 d = offset + .17 + .66*v - f;
    float r = dot(d,d);
    best = vec2(min(best.x,r), min(best.y,max(best.x,r)));
  }
  return sqrt(best.y)-sqrt(best.x);
}

void main(){
  vec3 p = pos;
  float kind = floor(feature.x), salt = fract(feature.x);
  if(cut > .5 && (kind == 1. || kind == 2. || kind == 4.)) {
    if(section.y > .5 ? p.y > section.z : (p.z-section.z)*(eye.z-section.z)>0.) discard;
  }
  // The seats are ordinary logs that no cutting plane reaches.
  bool seat = kind > 10.5;
  if(seat) kind -= 10.;
  float r = length(p.xz);
  vec3 view = normalize(eye-p);
  vec3 normal = normalize(norm);
  vec3 plane = normalize(cross(dFdx(pos),dFdy(pos)));
  if(dot(plane,normal)<0.) plane = -plane;
  vec3 n = normalize(mix(normal,plane,kind==3. ? .66 : kind==1. ? .37 : kind>5.5 ? .12 : .43));
  float dust = grain(p*53.);
  vec3 grit = noiseAt(p*312.);
  vec3 tex = noiseAt(p*76.)-.5;
  float charcoal = 0., glow = 0., roughness = .36, shine = .02, gloss = 13., reach = 1., thin = 0.;
  vec3 albedo;
  float ao = feature.y, shadow = feature.z;
  if(kind == 0.){
    vec3 coarse = noiseAt(p*8.);
    float soil = grain(p*30. + coarse*.9);
    float cracks = smoothstep(.12,.38,soil);
    float sand = smoothstep(.71,.94,grit.y);
    albedo = mix(vec3(.115,.068,.048),vec3(.25,.194,.146),coarse.y)
      * (.35+grit.r*.9+dust*.31+sand*1.25) * cracks;
    albedo = mix(albedo,vec3(.073,.048,.041),.7*(1.-smoothstep(.18,.53,r)));
    roughness = .66;
    ao = mix(.06,1.,ao);
    shadow = mix(.026,1.,shadow);
    // Needles and twigs pressed into the soil.
    vec2 lie = mat2(.80,.60,-.60,.80)*p.xz;
    float needles = smoothstep(.60,.82,noiseAt(vec3(lie.x*150.,lie.y*17.,3.)).x)
      + smoothstep(.63,.84,noiseAt(vec3(p.x*16.,p.z*140.,9.)).y);
    albedo = mix(albedo,vec3(.30,.165,.075)*(.6+.7*grit.z),.62*min(1.,needles)*smoothstep(.72,1.05,r));
    // Out under the trees neither the fire nor the sky finds the floor.
    float away = smoothstep(2.6,8.2,r+.9*(coarse.x-.5));
    albedo *= mix(1.,.62+.7*noiseAt(p*3.1).x,smoothstep(.9,2.2,r))*(1.-.94*away);
    reach = mix(1.,2.5,smoothstep(.45,1.7,r));
    float soaked = wet*(1.-smoothstep(.48,.82,r + .12*tex.r));
    albedo *= 1.-.66*soaked;
    shine += .34*soaked;
    gloss = mix(13.,46.,soaked);
    roughness = mix(.66,.24,soaked);
  } else if(kind == 6. || kind == 7.) {
    // Fresh birch. It blackens from the coals upward as it is heated.
    float up = length(p-vec3(-.02,.10,-.04))*2.1;
    float front = smoothstep(-.10,.30,charred*1.5-up+.42*tex.x);
    ao = mix(.5,1.,smoothstep(.0,.08,p.y));
    if (kind == 6.) {
      vec2 q = vec2(object.x*feature.z*6.2832,object.y);
      vec2 slot = vec2(q.x*17.,q.y*118.+.35*grit.x), id = floor(slot), within = abs(fract(slot)-.5);
      vec2 luck = fract(sin(vec2(dot(id,vec2(12.99,78.23)),dot(id,vec2(39.35,11.14))))*43758.55);
      float dash = step(luck.x,.36)*(1.-smoothstep(.20,.34,within.y+.16*luck.y))*(1.-smoothstep(.40,.5,within.x/(.35+.65*luck.y)));
      float scar = smoothstep(.72,.80,noiseAt(vec3(q.x*20.,q.y*32.,7.)).z);
      albedo = mix(vec3(.60,.545,.46),vec3(.70,.60,.47),grain(p*22.))*(.72+.38*dust);
      albedo = mix(albedo,vec3(.050,.038,.030),max(.88*dash,.8*scar));
      vec2 k = q*vec2(66.,28.);
      k += .45*(noiseAt(vec3(k*.9,salt)).xy-.5);
      float split = 1.-smoothstep(.028,.16,seam(k*1.2));
      albedo = mix(albedo,vec3(.030,.025,.023)*(.6+1.1*dust)*(1.-.8*split),front);
      glow = front*smoothstep(.36,.9,charred)*(1.-smoothstep(.10,.44,r))*(1.7*split*split+.2*grit.z);
    } else {
      float d = length(object.xy);
      float ring = sin(d*900.+tex.x*.9);
      albedo = vec3(.66,.47,.27)*(.80+ring*.10+grit.x*.22)*mix(.42,1.,1.-smoothstep(.040,.050,d));
      albedo = mix(albedo,vec3(.035,.028,.024),front);
    }
    roughness = .30;
    shine = .03;
  } else if(kind == 8.) {
    // Blackened steel, oiled and worn along the rim.
    float worn = smoothstep(.55,.85,grain(p*34.)+.30*object.y-.12);
    albedo = mix(vec3(.034,.032,.031),vec3(.105,.070,.050),worn*.7);
    roughness = .035;
    shine = .30*(1.-.55*worn);
    gloss = 34.;
    // Red light from the starved coals escapes under the rim.
    glow = (object.z > .5 ? .30 : .55)*exp(-max(0.,p.y-lidY)*34.)*exp(-lidY*5.);
  } else if(kind == 9.) {
    float circumference = feature.z*7.;
    vec2 q = vec2(object.x*circumference,p.y);
    q.x += .02*sin(p.y*3.+salt*30.);
    float plates = grain(vec3(q.x*42.,q.y*7.,salt*40.));
    float fissure = smoothstep(.40,.60,plates);
    albedo = mix(vec3(.030,.020,.015),vec3(.235,.155,.100),fissure)*(.6+.8*dust);
    albedo = mix(albedo,vec3(.075,.10,.045),.35*smoothstep(.5,.8,grain(p*6.))*exp(-p.y*1.1));
    n = normalize(n+.55*vec3(tex.x,.2*tex.y,tex.z)+.5*(plates-.5)*vec3(normal.z,0.,-normal.x));
    ao = mix(.35,1.,smoothstep(0.,.5,p.y));
    roughness = .16;
    shine = .01;
    shadow = 1.;
    reach = 7.4;
  } else if(kind == 10.) {
    shadow = 1.;
    ao = 1.;
    thin = .55;
    roughness = .12;
    if (object.z > 3.995) {
      albedo = mix(vec3(.10,.115,.035),vec3(.34,.27,.105),salt)*mix(.30,1.,object.y);
      reach = 1.8;
    } else {
      albedo = object.z < 1. ? vec3(.36,.145,.045) : object.z < 2. ? vec3(.42,.225,.075)
        : object.z < 3. ? vec3(.225,.115,.062) : vec3(.30,.075,.038);
      albedo *= (.62+.55*salt)*(.7+.6*dust)*(1.-.35*exp(-abs(object.x-.5)*30.));
    }
  } else if(kind < 3.){
    float t = object.y;
    float hot = (1.-smoothstep(.095,.405,r-.058*tex.r)) * object.z;
    shadow = 1.;
    ao = seat ? mix(.16,1.,smoothstep(.0,.10,p.y)) : mix(.44,1.,smoothstep(.0,.058,p.y));
    if (seat) { hot = 0.; reach = 1.35; }
    if(kind == 1.) {
      float circumference = feature.z * 6.2831853;
      vec2 coord = vec2(object.x*circumference,t);
      float knot = sin(t*32.+salt*21.)*.016;
      vec2 q = coord*vec2(70.,26.) + vec2(17.32,12.4)*salt;
      vec3 fibre = noiseAt(vec3(q*vec2(1.2,.31),salt));
      q += .43*(fibre.xy-.5) + .19*(noiseAt(vec3(q*2.2,salt)).yz-.5) + knot;
      float ridges = grain(vec3(q*vec2(2.5,.81),salt));
      // Living bark splits into long plates, charred wood into squares.
      float crack = seam(q*(seat ? vec2(1.75,.34) : vec2(1.25,1.1)));
      float split = 1.-smoothstep(.028,.14,crack);
      float bark = clamp(3.1*ridges-1.3,0.,1.);
      float cut = 1.-smoothstep(.65,.92,feature.y);
      albedo = mix(vec3(.067,.024,.012),vec3(.315,.16,.073),bark);
      albedo = mix(albedo,vec3(.49,.292,.131)*(.57+.78*ridges),cut);
      charcoal = smoothstep(.20,.86,hot + .54*tex.y + .21*(1.-bark));
      float ash = smoothstep(.53,.84,dust*.75+grit.z*.25);
      albedo = mix(albedo,vec3(.029,.024,.022)*(.42+ridges)+vec3(.19,.147,.115)*ash,charcoal);
      albedo *= 1.-.87*split;
      glow = max(0.,hot-.04)*smoothstep(.24,.76,dust+tex.z*.37)
        * (1.95*split*split+.35*(1.-smoothstep(.31,.55,ridges))+.22*grit.z);
      roughness = .55;
      shine = .042*charcoal;
    } else {
      vec2 q = object.xy;
      float d = length(q + vec2(.005,-.003));
      float phase = atan(q.y,q.x);
      float ring = sin(d*1250. + tex.x*.85 + sin(phase*4.)*.62 + 1.9*fwidth(d));
      float crack = smoothstep(.974,1.,cos(phase*6.+salt*47.+tex.z*.21))*smoothstep(.012,.032,d)
        * smoothstep(.23,.68,noiseAt(q.xyy*14.+salt*31.).z);
      albedo = vec3(.44,.28,.154)*(.71+ring*.18+grit.x*.32+tex.y*.2)*(1.-crack*.9);
      albedo *= mix(.30,1.,1.-smoothstep(.036,.063,d));
      albedo *= 1.-.88*hot;
      glow = hot*crack;
    }
  } else {
    vec3 mineral = vec3(.145,.168,.184);
    if(object.z>.5) mineral = vec3(.27,.168,.111);
    if(object.z>1.5) mineral = vec3(.068,.065,.069);
    if(object.z>2.5) mineral = vec3(.32,.277,.236);
    float m = grain(p*21.+salt*5.);
    float mica = smoothstep(.78,.91,grit.x);
    float vein = 1.-smoothstep(.005,.049,abs(m + .058*tex.r - .46));
    albedo = mineral * (.48+1.1*grit.x*grit.z+.43*dust+.45*vein+.87*mica);
    roughness = .43;
    shine = .038+.074*mica;
    if (kind==4.) {
      float clinker = smoothstep(.15,.85,salt+.37*tex.z);
      albedo = vec3(.042,.032,.026)*(.42+1.1*dust+1.3*grit.y);
      albedo += vec3(.12,.095,.065)*smoothstep(.69,.92,dust+.16*tex.x);
      float bright = smoothstep(.16,.72,grit.y*.45+.65*tex.r+.24);
      glow = (1.-smoothstep(.15,.40,r))*(.10+clinker*1.15)*(.20+1.05*bright);
      // Grey ash lies on the tops and hides the glow there.
      float ashen = smoothstep(.35,.95,normal.y)*smoothstep(.42,.70,dust+.4*tex.y);
      albedo = mix(albedo,vec3(.34,.30,.265)*(.5+.7*grit.x),.72*ashen);
      glow *= 1.-.80*ashen;
    }
    ao *= mix(.08,1.,smoothstep(-.006,kind==3.?.052:.008,p.y));
  }
  n = normalize(n + roughness*(grit-.5+tex*.69));
  vec3 toLight = vec3(.032*sin(clock*7.), .27+.04*sin(clock*5.13), .026*cos(clock*6.3))-p;
  float att = reach/(.051 + dot(toLight,toLight));
  vec3 l = normalize(toLight);
  float facing = dot(n,l);
  float diffuse = mix(max(facing,0.),abs(facing)*.8+.2,thin);
  float spec = pow(max(dot(n,normalize(l+view)),0.),gloss)*shine;
  // Red light spreads from the coals even after the flames are gone.
  float back = max(0.,dot(n,vec3(-.43,.67,.58)));
  vec3 warm = vec3(1.,.342,.092) * (fire*.72+.085*afterglow) * (.092+.908*shadow) * att;
  vec3 cold = vec3(.029,.039,.056)*(.56+back+.4*max(n.y,0.))*night;
  vec3 reflected = albedo*(cold + warm*(diffuse+.054)) + spec*warm + vec3(.002,.0035,.005)*back;
  if (kind == 8.) {
    // The dome mirrors the open sky above and the dark trees around it.
    vec3 mirrored = reflect(-view,n);
    float open = smoothstep(.10,.98,mirrored.y+.03*tex.x);
    float moon = pow(max(dot(mirrored,normalize(vec3(-.55,.78,.30))),0.),90.);
    reflected += (vec3(.0145,.0175,.0225)*open*open + vec3(.050,.056,.064)*moon)*night
      + vec3(.010,.013,.018)*pow(1.-max(dot(n,view),0.),4.)*night;
  }
  // Coals breathe: slow waves of brighter and darker red, quicker in a wind.
  float breath = .74+.20*sin(salt*123.+clock*1.7+p.x*24.)+.10*sin(5.3*clock+p.z*41.+salt*40.);
  float heat = glow*afterglow*breath*(1.+1.25*gust);
  vec3 ember = vec3(1.,.105,.008)*heat + vec3(.30,.150,.022)*min(heat*heat,1.5);
  vec3 rgb = ao * reflected*.75 + ember*.80;
  // Square-root encoding keeps dark, warm shadows on RGBA8-only devices.
  color = vec4(sqrt(rgb/(1.+rgb)),1.);
}
`
