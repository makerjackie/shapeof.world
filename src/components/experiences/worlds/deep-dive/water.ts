import * as T from 'three'
import { EXTINCTION, FLOOD_AXIS, INNER_Z, KD, SCATTERING, SOURCE_X, SOURCE_Y, SOURCE_Z, SUN, TASK_AXIS } from './model'

function noiseTexture() {
  const data = new Uint8Array(256 * 256 * 4)
  let seed = 10909
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    data[i] = seed >>> 24
  }
  const t = new T.DataTexture(data, 256, 256)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

export const uniformSet = () => ({
  uNoise: { value: noiseTexture() }, uTime: { value: 0 }, uAspect: { value: 1 }, uDepth: { value: 0 },
  uDay: { value: new T.Vector3() }, uLamp: { value: 0 }, uLine: { value: 0 },
  uRight: { value: new T.Vector3() }, uUp: { value: new T.Vector3() }, uRay: { value: new T.Vector3() },
  uBalance: { value: 0 }, uTravel: { value: 0 },
  uSun: { value: new T.Vector3(...SUN).normalize() }, uFrame: { value: new T.Vector2() },
})
export type Uniforms = ReturnType<typeof uniformSet>

// Optical coefficients in linear light. Kd includes scattering. Only use a + b on the short,
// directed light paths between source, object and camera, never on the vertical daylight path.
export const water = /* glsl */`
uniform sampler2D uNoise;
uniform float uTime, uAspect, uDepth, uLamp, uLine;
uniform vec2 uFrame;
uniform vec3 uSun, uDay, uRay, uRight, uUp;
uniform float uBalance, uTravel;
const vec3 kd = vec3(${KD.join(',')});
const vec3 extinction = vec3(${EXTINCTION.join(',')});
const float b = ${SCATTERING};
const vec3 lampHead = vec3(${SOURCE_X}, ${SOURCE_Y}, ${SOURCE_Z});
const float taskZ = ${INNER_Z};
const vec3 floodAxis = normalize(vec3(${FLOOD_AXIS.join(',')}));
const vec3 taskAxis = normalize(vec3(${TASK_AXIS.join(',')}));
const float PI = 3.14159265;
float saturate1(float t) { return clamp(t, 0., 1.); }
float sq(float t) { return t * t; }
float hash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
vec4 random4(vec2 p) { return texture2D(uNoise, p / 256.); }
float smoothNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  return random4(i + f*f*(3.-2.*f) + .5).r;
}
const mat2 turn = mat2(.8, .6, -.6, .8);
float fBm(vec2 p) {
  return .51*smoothNoise(p) + .27*smoothNoise(2.07*turn*p)
       + .145*smoothNoise(4.17*p) + .075*smoothNoise(8.7*turn*p);
}
vec3 trans(float d) { return exp(-extinction * max(d, 0.)); }
// A broad blue camera response. A narrow 475 nm band reaches both blue and green photosites.
vec3 sensor(vec3 bands) {
  return vec3(.982*bands.r + .018*bands.b, .81*bands.g + .19*bands.b, .955*bands.b + .045*bands.g);
}
#ifndef PARTICLE_VERTEX
vec3 finish(vec3 c) {
  c = max(c, vec3(0.));
  // A soft shoulder for sun flecks and the metal rims, black stays black.
  c = mix(c, 1. - .46*exp(-max(c-.54, 0.)/.46), step(.54, c));
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(.0031308)), vec3(.41666667)) - .055, step(.0031308, c));
  return c + (hash(gl_FragCoord.xy) - .5) / 215.;
}
#endif
vec3 scatterLight(vec3 day, float amount) {
  return sensor(day * vec3(.015, .418, .822)) * amount;
}
vec3 toCamera(float d) {
  return trans(d) * exp((extinction-extinction.b)*min(d,uBalance));
}
// A pair of beams. The inner floods are trained down onto the tools, the outer ones look ahead.
vec3 incident(vec3 relative, vec3 dir, float strength) {
  float d = length(relative);
  float cone = max(0., dot(relative / max(d,.01), dir));
  float mask = dir.y > -.6 ? smoothstep(.899,.995,cone) : smoothstep(.82,.97,cone);
  return trans(d) * (strength * mask * sq(cone) / (.24 + d*d));
}
vec3 spotlight(vec3 point) {
  point.z = abs(point.z);
  vec3 q = point - lampHead;
  return uLamp * (incident(q, floodAxis, 10.8)
    + incident(q + vec3(0.,0.,lampHead.z-taskZ), taskAxis, 22.5));
}
// Integrate single scattering only on the segment inside the actual light cone, up to
// the first visible surface. Ray and lamp coordinates are in metres in the hull frame.
vec3 plume(vec3 rd, float hit, vec3 head, vec3 L, float power) {
  vec3 o = cameraPosition - head;
  float a = dot(rd,L), h = dot(o,L);
  float c2 = L.y > -.6 ? .807 : .67;
  float A = c2-a*a, B = c2*dot(rd,o)-h*a, C = c2*dot(o,o)-h*h;
  float det = B*B-A*C;
  if (det <= 0. || (a < 0. && h < 0.)) return vec3(0.);
  float root = sqrt(det);
  float nearT = (-B-root)/A, farT = (-B+root)/A;
  if (A < 0.) {
    if (a < 0.) nearT = 0.;
    else farT = hit;
  }
  nearT = max(0., nearT);
  farT = min(hit, farT);
  if (nearT >= farT || (h+.5*(nearT+farT)*a)<0.) return vec3(0.);
  vec3 sum = vec3(0.);
  float dt = (farT-nearT)/5.;
  for(int j=0;j<5;j++) {
    float t = nearT + dt*(float(j)+.5);
    sum += incident(o + t*rd, L, power)*toCamera(t);
  }
  return sum * (b * dt * .083);
}
vec3 shafts(vec3 rd, float hit) {
  if (uLamp < .001) return vec3(0.);
  vec3 scatter = vec3(0.);
  for (int k=0;k<2;k++) {
    float s = k == 0 ? 1. : -1.;
    vec3 head = vec3(lampHead.xy,lampHead.z*s);
    vec3 lampDir = floodAxis*vec3(1.,1.,s);
    scatter += plume(rd,hit,head,lampDir,18.);
    scatter += plume(rd,hit,vec3(head.xy,s*taskZ),taskAxis*vec3(1.,1.,s),16.);
    vec3 aim = head - cameraPosition;
    float along = dot(aim,rd), d = length(aim-along*rd);
    float direct = max(0.,dot(lampDir,-rd));
    scatter += vec3(1.,.967,.867) * toCamera(along) * (direct*direct*step(along-.13,hit)) *
      (.48*exp(-5.9*d) + 3.1*exp(-20.*d) + .048*exp(-1.72*d));
  }
  return sensor(scatter*vec3(1.,.985,.935))*uLamp;
}
`

export const planeVertex = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = position.xy*.5+.5;
  gl_Position = vec4(position.xy, 1., 1.);
}`

// The split-level lens sees open sky, the face of the swell and its rippling underside.
// Once the port is submerged the waterline travels off the glass in the same shot.
export const oceanFragment = water + /* glsl */`
varying vec2 vUv;

float swell(float x) {
  float t = uTime;
  float high = sin(9.1*x+.6*t+.57) - .48*cos(13.35*x-.57*t) + .24*cos(23.3*x+1.84*t);
  return .0183*high + .0041*sin(x*29.+high*2.3-.97*t)
    + .009*(fBm(vec2(x*15.2+.32*t,1.+t*.16))-.5)
    + .0027*(smoothNoise(vec2(x*72.2+.73*t,2.+t*.43))-.5);
}
vec3 atmosphere(vec2 uv, float h) {
  float altitude = max(h,0.);
  vec2 p = vec2((uv.x-.57)*uAspect,altitude);
  vec2 pos = p*vec2(3.36,12.7) + vec2(uTime*.006,34.1);
  float cloud = fBm(pos+.8*fBm(pos*1.8)) + .183*(fBm(pos*7.)-.5);
  float bright = exp(-abs(p.x+.106)*3.9);
  vec3 sky = mix(vec3(.92, .815, .669), vec3(.059,.334,.607), smoothstep(-.043,.152,altitude));
  sky = mix(sky, mix(vec3(.989,.94,.846),vec3(.633,.698,.785),smoothstep(.48,.8,cloud))*(1.1+.42*bright),
    smoothstep(.437,.602,cloud) * smoothstep(-.001,.09,altitude));
  return sky + vec3(1.,.84,.58)*bright*(.135+.77*exp(-14.*altitude));
}
// Sample the capillary waves at their projected footprint along the horizon.
// Ordinary isotropic mip filtering here smears the sun glitter into horizontal bars.
vec3 waveSlope(vec2 p, float lod) {
  return textureLod(uNoise, p/256.,lod).rgb-.5;
}
vec3 waves(vec2 uv, float horizon) {
  float x = (uv.x-.5)*uAspect, t = uTime;
  float drop = max(.0,horizon-uv.y);
  float s = .082/(drop+.0063);
  float lod = log2(max(1.,s*.58));
  vec2 p = vec2(25.*x,11.2)*s + vec2(t*.73,-t*.44);
  vec2 roll = waveSlope(vec2(8.*x,3.72)*s+vec2(.2*t,-.41*t),lod*.58).xy;
  vec3 waves = waveSlope(p+.79*roll+sin(p.yx*.57+roll)*.42,lod);
  vec3 chop = waveSlope(turn*p*vec2(3.21,2.38)+t*.655+waves.rg,lod+.38);
  vec3 fine = waveSlope(p*9.37+1.9*chop.rg-t*1.24,lod+1.);
  vec2 slope = .316*roll + waves.rg*.475 + chop.rg*.399 + fine.gb*.236;
  float swell = .45*roll.y+.27*waves.b+.19*chop.b+.09*fine.r;
  float flash = exp(-abs(x+.039)*7.2);
  float sun = pow(max(0.,1.-length(slope-vec2(-.39*(x+.039),.143))),11.);
  float faces = smoothstep(-.093,.071,slope.y + .009);
  vec3 c = mix(vec3(.008,.078,.106),vec3(.219,.415,.552),faces);
  c *= .9+.79*swell;
  c += vec3(.88,.92,.91)*(.088+.67*flash)*smoothstep(.121,.276,slope.y);
  c += vec3(1.,.893,.726) * (7.6*sun + .182*flash) * (.49+.83*flash);
  vec3 distanceHaze = vec3(.173,.344,.437) + vec3(.38,.29,.18) * flash;
  c = mix(distanceHaze,c,.15+.85*smoothstep(.0,.019,drop));
  return c;
}

vec3 below(vec2 uv, float h) {
  float x = (uv.x-.5)*uAspect;
  float a = uTime, down = max(-h, 0.);
  float face = min(down,1.) + .058*(1. - uv.y);
  face = mix(face,.132 + .94*(1.-uv.y),smoothstep(.0,5.,uDepth));
  float focus = x+.042-.176*face;
  float ray = focus / (.32+face);
  float turbulence = smoothNoise(vec2(3.*ray+.17*a,1.16+face));
  float streaks = .62*fBm(vec2(10.8*ray-.116*a,1.5+.175*face))
    + .38*fBm(vec2(39.*ray+.163*a, 2.-.1*face));
  float light = max(.011,1.36*streaks + .36*turbulence - .453);
  float hot = exp(-abs(focus)*2.12);
  float strength = (.194+1.45*hot*light)*exp(-3.29*face-.017*uDepth);
  float s = .032 + .069*uv.y + .056*smoothNoise(vec2(x*4.+a*.007,3.*uv.y));
  vec3 c = scatterLight(uDay, (s+strength) * (.53+.70*uv.y));
  c += sensor(uDay*vec3(.609,.732,.424)) * hot * light * exp(-4.26*face-.057*uDepth);
  // Rolling caustic folds in the first metre under the surface. Use continuous,
  // axially stretched turbulence to separate the crest from its reflection.
  if (down < .39 && uDepth < 5.) {
    vec2 p = vec2(x*7.1,2.55)/(.171+down);
    vec2 flow = vec2(.14,-.08)*a;
    vec2 fine = waveSlope(p*vec2(3.8,2.7)+flow,.32).rg;
    float fold = fBm(p + flow + vec2(.39,.58)*fine);
    float curl = .76*fold + .135*(waveSlope(p*8.+fine,.73).r+.5) + .105*random4(p*1.6).g;
    float lightGap = smoothstep(.452,.747,curl);
    float visible = exp(-22.6*down) * (1.-smoothstep(1.,5.,uDepth));
    vec3 ripples = sensor(uDay * mix(vec3(.014,.094,.126),vec3(.88,1.21,1.089),lightGap));
    c = mix(c, (.64+.87*hot)*ripples, visible);
    c += sensor(uDay*vec3(.34,.85,.75))*exp(-79.*down)*(.13+.89*fine.x);
    c += sensor(uDay*vec3(.63,.79,.72))*pow(max(0.,1.-abs(curl-.619)*16.),2.)*visible;
  }
  return c;
}
void main() {
  vec2 uv = vUv;
  float x = (uv.x-.5)*uAspect;
  float horizon = uLine+.071;
  float h = uv.y-uLine-swell(x);
  vec3 c;
  if (h > .0) {
    float skyline = (random4(vec2(221.*x,uTime*.71)).g-.5)*.0014;
    c = uv.y > horizon + skyline ? atmosphere(uv, uv.y-horizon) : waves(uv,horizon);
    float wet = exp(-h*190.);
    c = mix(c, vec3(.012,.074,.076), wet * .88);
    c += exp(-sq((h-.003)*494.)) * (.09 + .7*random4(vec2(x*97.,.1*uTime)).r);
  } else {
    c = below(uv, h);
  }
  c += shafts(normalize(uRay+(uv.x-.5)*uRight+(uv.y-.5)*uUp),48.);
  c *= 1.-.295*dot(uv-.5,uv-.5);
  gl_FragColor = vec4(finish(c),1.);
}`
