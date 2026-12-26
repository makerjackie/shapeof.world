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
` + cameraGLSL + `
void main() {
  pos = position;
  norm = normal;
  object = coords;
  feature = info;
  gl_Position = project(position);
}
`

export const surfaceFrag = `#version 300 es
precision highp float;
precision highp sampler3D;
uniform sampler3D noiseTex;
uniform vec4 section;
uniform float cut;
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
  float r = length(p.xz);
  vec3 view = normalize(eye-p);
  vec3 normal = normalize(norm);
  vec3 plane = normalize(cross(dFdx(pos),dFdy(pos)));
  if(dot(plane,normal)<0.) plane = -plane;
  vec3 n = normalize(mix(normal,plane,kind==3. ? .66 : kind==1. ? .37 : .43));
  float dust = grain(p*53.);
  vec3 grit = noiseAt(p*312.);
  vec3 tex = noiseAt(p*76.)-.5;
  float charcoal = 0., glow = 0., roughness = .36, shine = .02;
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
  } else if(kind < 3.){
    float t = object.y;
    float hot = (1.-smoothstep(.095,.405,r-.058*tex.r)) * object.z;
    shadow = 1.;
    ao = mix(.44,1.,smoothstep(.0,.058,p.y));
    if(kind == 1.) {
      float circumference = feature.z * 6.2831853;
      vec2 coord = vec2(object.x*circumference,t);
      float knot = sin(t*32.+salt*21.)*.016;
      vec2 q = coord*vec2(70.,26.) + vec2(17.32,12.4)*salt;
      vec3 fibre = noiseAt(vec3(q*vec2(1.2,.31),salt));
      q += .43*(fibre.xy-.5) + .19*(noiseAt(vec3(q*2.2,salt)).yz-.5) + knot;
      float ridges = grain(vec3(q*vec2(2.5,.81),salt));
      float crack = seam(q*vec2(1.25,1.1));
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
      glow = (1.-smoothstep(.16,.38,r))*(.1+clinker*1.72)
        * (.15+1.45*smoothstep(.11,.68,grit.y*.45+.65*tex.r+.22));
    }
    ao *= mix(.08,1.,smoothstep(-.006,kind==3.?.052:.008,p.y));
  }
  n = normalize(n + roughness*(grit-.5+tex*.69));
  vec3 toLight = vec3(.032*sin(clock*7.), .27+.04*sin(clock*5.13), .026*cos(clock*6.3))-p;
  float att = 1./(.051 + dot(toLight,toLight));
  vec3 l = normalize(toLight);
  float diffuse = max(dot(n,l),0.);
  float spec = pow(max(dot(n,normalize(l+view)),0.),13.)*shine;
  float back = max(0.,dot(n,vec3(-.43,.67,.58)));
  vec3 warm = vec3(1.,.342,.092) * (fire*.72+.078*afterglow) * (.092+.908*shadow) * att;
  vec3 cold = vec3(.026,.045,.085)*(.56+back+.4*max(n.y,0.));
  vec3 reflected = albedo*(cold + warm*(diffuse+.054)) + spec*warm + vec3(.002,.0035,.005)*back;
  vec3 ember = vec3(1.,.092,.006) * glow * afterglow;
  ember *= .76+.18*sin(salt*123.+clock*2.01+p.x*24.)+.08*sin(8.*clock+p.z*41.);
  ember += vec3(.36,.132,.011)*glow*glow*fire;
  vec3 rgb = ao * reflected*.75 + ember*.66;
  // Square-root encoding keeps dark, warm shadows on RGBA8-only devices.
  color = vec4(sqrt(rgb/(1.+rgb)),1.);
}
`
