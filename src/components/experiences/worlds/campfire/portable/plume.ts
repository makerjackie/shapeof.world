import { cameraGLSL } from './materials'

const sectionGLSL = `
uniform vec4 section; // enabled, horizontal, offset, opacity
uniform float cut;
float intersection(vec3 ray) {
  float ro = section.y > .5 ? eye.y : eye.z;
  float d = section.y > .5 ? ray.y : ray.z;
  return abs(d)<.00001 ? -1. : (section.z - ro)/d;
}
vec2 sectionUV(vec3 p) {
  return vec2(.5+p.x/1.2,section.y>.5 ? .5+p.z/1.2 : 1.-p.y/1.8);
}
`

export const volumeFrag = `#version 300 es
precision highp float;
precision highp sampler3D;
precision highp sampler2D;
uniform sampler3D smokeTex;
uniform sampler3D noiseTex;
uniform sampler2D depthTex;
uniform vec3 advection;
uniform float stepLength;
uniform float blue;
in vec2 uv;
out vec4 color;
` + cameraGLSL + sectionGLSL + `
vec3 curl(vec3 p) { return textureLod(noiseTex, p/48.,0.).rgb-.5; }
float dither(vec2 p) {
  return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));
}
void main(){
  vec3 ray = direction(uv);
  float farPlane = depth(texture(depthTex,uv).r);
  if (cut > .5) {
    float hit = intersection(ray);
    if(hit>0.) {
      // The portion in front of the cutting plane becomes transparent.
      if (farPlane <= hit) { color=vec4(0.); return; }
    }
  }
  float scale = length(ray);
  ray /= scale;
  vec3 reciprocal = sign(ray)/max(abs(ray),vec3(1e-6));
  vec3 a = (vec3(-.604,0.,-.604)-eye)*reciprocal;
  vec3 b = (vec3(.604,1.80,.604)-eye)*reciprocal;
  vec3 lo=min(a,b), hi=max(a,b);
  float t = max(0.,max(lo.x,max(lo.y,lo.z)));
  float end = min(farPlane*scale,min(hi.x,min(hi.y,hi.z)));
  if(cut>.5) {
    float k=intersection(ray);
    if(k>0.) t=max(t,k);
  }
  if(t>=end) { color=vec4(0.); return; }

  float stepSize = max(stepLength, (end-t)/86.);
  t += dither(gl_FragCoord.xy)*stepSize;
  vec3 light = vec3(0.);
  float tr = 1.;
  vec3 toUVW = vec3(1./1.2,1./1.8,1./1.2);
  vec3 base = vec3(.5,0.,.5);
  for (int i=0; i<94; i++){
    if (t>=end || tr<.02) break;
    vec3 p = eye + ray*t;
    vec4 field = textureLod(smokeTex,p*toUVW+base,0.);
    float height = smoothstep(.075,.55,p.y);
    float advance = stepSize;
    if (field.x < .10 && field.w < .002 && field.y < .008) {
      t += max(.040,stepSize*1.65);
      continue;
    }
    vec3 q = p - advection;
    q.xz += .036 * height * vec2(sin(p.y*11.-clock*5.+p.x*6.),cos(p.y*14.-clock*6.+p.z*8.));
    vec3 coarse = curl(q*vec3(9.4,5.5,9.4) + vec3(.31*clock,0.,-.4*clock));
    vec3 fine = curl(q*vec3(26.,15.,26.) + coarse*1.9 + vec3(0.,1.46*clock,0.));
    float strand = curl(q*vec3(59.,29.,59.) + 3.1*fine+2.1*coarse).x;
    vec3 wrinkle = (.114*coarse+.044*fine+strand*.008) * (.42+.85*height);
    vec4 local = textureLod(smokeTex, (p+wrinkle)*toUVW+base,0.);
    float soot = local.y*1.2;
    float heat = local.z;
    float detail = mix(.32,1.,height) * (coarse.y*.56+fine.z*.60+.44*strand);
    float temp = 293.+local.x*1807.*(1.+detail*.42);
    float redHeat = smoothstep(830.,1080.,temp);
    // A temperature-sensitive emissivity and attenuation integrated over
    // a line of sight. Turbulent detail is optical only. Instruments read
    // the undecorated field before the volumetric pass.
    float eta = redHeat * soot * exp(clamp((temp-1210.)*.00685,-5.,3.08));
    float core = smoothstep(900.,1770.,temp);
    vec3 hot = mix(vec3(1.,.060,.004),vec3(1.,.448,.139),core*core);
    float optical = max(.035,1.+detail*3.65);
    float fold = 1.-smoothstep(.05,.27,abs(detail-.04));
    optical *= (.69+.68*fold);
    vec3 glow = hot * (eta * 484. * optical);
    float baseLight = heat * exp(-soot*11.) * smoothstep(612.,1170.,temp) * blue;
    glow += vec3(.12,.27,.93) * (33.*baseLight);
    // Organic smoke and cooled soot scatter the orange light close to
    // the fire and become a cool grey as it thins and rises.
    float ash = (local.w*.35+soot*1.19) * (1.-redHeat) * max(.08,1.+detail*2.5);
    vec3 reflected = vec3(.045,.058,.087) + fire*vec3(.053,.027,.009)/(.16+p.y*p.y);
    float extinction = 2.6*soot + ash*1.9;
    light += tr * advance * (glow + reflected*ash);
    tr *= exp(-advance*extinction);
    t+=advance;
  }
  // Reversible compression for 8-bit (including non-float) render targets.
  color = vec4(sqrt(light/(2.+light)),1.-tr);
}
`

export const finishFrag = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D surfaceTex;
uniform sampler2D volumeTex;
uniform sampler2D depthTex;
uniform sampler2D mapTex;
uniform sampler2D grove;
in vec2 uv;
out vec4 color;
` + cameraGLSL + sectionGLSL + `
vec3 radiance(vec3 p) { return p*p/max(vec3(.002),1.-p*p); }
vec3 tonemap(vec3 x) {
  // Soft highlight shoulder, preserve colour in the penumbra.
  x=max(x,vec3(0.));
  return clamp(x*(2.10*x+.11)/(x*(2.00*x+.43)+.18),0.,1.);
}
void main() {
  vec3 ray = direction(uv);
  vec3 dir = normalize(ray);
  float az = atan(dir.x,dir.z)/6.28318531+.5;
  float el = atan(dir.y,length(dir.xz));
  vec3 forest = texture(grove,vec2(az,.81-el*1.13)).rgb;
  vec3 env = forest*forest;
  float d = depth(texture(depthTex,uv).r);
  vec3 base = radiance(texture(surfaceTex,uv).rgb);
  vec3 sky = mix(base,env,smoothstep(2.5,5.25,d));
  vec4 haze = texture(volumeTex,uv);
  vec3 light = radiance(haze.rgb)*2.;
  // The additional lower-frequency lobes scatter light around the hot
  // core. Sample only the volume so distant scenery stays in focus.
  float level = clamp(log2(min(screen.x,screen.y)/476.),0.,1.75);
  vec3 mid = textureLod(volumeTex,uv,2.2+level).rgb;
  vec3 wide = textureLod(volumeTex,uv,4.3+level).rgb;
  vec3 flare = textureLod(volumeTex,uv,5.68+level).rgb;
  vec3 glint = vec3(1.,.40,.16)*(mid*.148 + wide*.102 + flare*.053);
  vec3 rgb = (1.-haze.a)*sky + light + glint;
  vec2 xy=(uv-.5)*vec2(min(aspect,1.5),1.);
  float vignette = 1.-.52*smoothstep(.06,.82,dot(xy,xy));
  rgb = pow(tonemap(rgb*vignette),vec3(.47));
  if (section.x > .5) {
    float t = intersection(ray);
    vec2 q = sectionUV(eye+ray*t);
    if (t>0. && min(q.x,q.y)>=0. && max(q.x,q.y)<=1.) {
      vec4 ink = texture(mapTex,q);
      rgb=mix(rgb,ink.rgb,ink.a*section.w);
    }
  }
  color=vec4(rgb,1.);
}
`

export const particleVert = `#version 300 es
precision highp float;
layout(location=0) in vec3 pos;
layout(location=1) in vec3 speed;
layout(location=2) in vec2 sizes;
out vec2 trail;
out vec3 ember;
out float z;
out float radius;
` + cameraGLSL + sectionGLSL + `
void main(){
  vec4 start = project(pos);
  vec4 end = project(pos - speed*.010);
  z = start.w;
  vec2 len = (start.xy/start.w-end.xy/end.w)*screen*.5;
  float drop = length(len);
  float width = clamp(sizes.y*.0005*screen.y/(halfFov*max(.1,z)),.6,3.);
  float side = min(60.,drop+10.*width);
  trail = len / side;
  radius = width/side;
  float b = smoothstep(710.,1690.,sizes.x);
  ember = vec3(1., .08+.54*b, .015+.16*b*b) * (.24+1.15*b);
  gl_PointSize = side;
  gl_Position = start;
  gl_Position.xy -= len/screen*start.w;
  if (section.x>.5 && section.y<.5 && cut>.5 && (eye.z-section.z)*(pos.z-section.z)>0.) gl_Position.z = 2.*start.w;
  if (section.x>.5 && section.y>.5 && cut>.5 && pos.y>section.z) gl_Position.z = 2.*start.w;
}
`

export const particleFrag = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D depthTex;
in vec2 trail;
in vec3 ember;
in float z;
in float radius;
out vec4 color;
` + cameraGLSL + `
void main(){
  float sceneZ=depth(texture(depthTex,gl_FragCoord.xy/screen).r);
  if(sceneZ<z-.006) discard;
  vec2 p = vec2(gl_PointCoord.x,1.-gl_PointCoord.y)-.5;
  float t = clamp(dot(p,trail)/max(.0001,dot(trail,trail)),-.5,.5);
  float d = length(p-t*trail)/radius;
  float lum = (.94*exp(-d*d*1.5)+.18*exp(-d*d*.13))*(t*.65+.72);
  color = vec4(lum*ember,1.);
}
`
