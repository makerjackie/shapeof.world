import * as T from 'three'
import { ACROSS, CLEFT_X, EXTINCTION, FLOOD_AXIS, INNER_Z, KD, SCATTERING, SOURCE_X, SOURCE_Y, SOURCE_Z, SUN, TASK_AXIS } from './model'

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
  uShelf: { value: 0 }, uFlurry: { value: 0 }, uFloor: { value: 0 }, uRocks: { value: 0 }, uRim: { value: 0 },
  uAim: { value: new T.Vector3() }, uAltitude: { value: 0 }, uImpact: { value: -1 },
  uMacro: { value: 0 }, uCompare: { value: 0 },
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
uniform float uShelf, uFlurry, uFloor, uRocks, uRim, uAltitude, uImpact, uMacro, uCompare;
uniform vec3 uAim;
const vec3 kd = vec3(${KD.join(',')});
const vec3 extinction = vec3(${EXTINCTION.join(',')});
const float b = ${SCATTERING};
const vec2 acrossCleft = vec2(${ACROSS.join(',')});
const vec2 cleftOrigin = vec2(${CLEFT_X},0.);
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
  float mask = dir.y > -.6 ? smoothstep(.899,.995,cone)*sq(cone)
    : smoothstep(.756,.975,cone)*sq(cone)*.89 + .163*smoothstep(.25,.68,cone);
  return trans(d) * (strength * mask / (.24 + d*d));
}
vec3 floodDirection(float side) {
  vec3 head = lampHead*vec3(1.,1.,side);
  vec3 normal = floodAxis*vec3(1.,1.,side);
  vec3 across = normalize(uAim-head);
  if(uRocks>.0) {
    float pass=uDepth*.00323;
    vec2 along=vec2(acrossCleft.y,-acrossCleft.x);
    vec2 foot=cleftOrigin+along*(-7.13-1.42*side+.86*sin(pass+.6*side))
      +acrossCleft*side*(5.76+.52*sin(1.61*pass));
    float target=.075+1.414*sin(.763*pass+1.14*side);
    across=normalize(vec3(foot.x,target,foot.y)-head);
  }
  return normalize(mix(normal,across, max(uShelf,uRocks)));
}
vec3 searchLight(vec3 p) {
  vec3 l = vec3(0.);
  for(int k=0;k<2;k++){
    float s = k == 0 ? 1. : -1.;
    vec3 q = p-lampHead*vec3(1.,1.,s);
    float d = length(q);
    float c = max(.0,dot(normalize(q),floodDirection(s)));
    float cone = smoothstep(.881,.991,c)*(.24+.76*pow(c,14.));
    l += cone*trans(d)*(91.+128.*uShelf+155.*uRocks)/(1.+d*d);
  }
  return l*uLamp;
}
vec3 spotlight(vec3 point) {
  vec3 farLight = vec3(0.);
  if (uShelf+uRocks>.001) farLight = searchLight(point)*.22;
  point.z = abs(point.z);
  vec3 q = point - lampHead;
  return farLight + uLamp * (incident(q, floodAxis, 20.6*(1.-max(uShelf,uRocks)))
    + incident(q + vec3(0.,0.,lampHead.z-taskZ), taskAxis, 23.9));
}
// The ray must reach the lamps even when a portrait framing puts the
// camera farther away than the usual integration distance.
float openWater() { return max(48.,uBalance+18.); }
// Integrate single scattering only on the segment inside the actual light cone, up to
// the first visible surface. Ray and lamp coordinates are in metres in the hull frame.
vec3 plume(vec3 rd, float hit, vec3 head, vec3 L, float power) {
  vec3 o = cameraPosition - head;
  float a = dot(rd,L), h = dot(o,L);
  float c2 = L.y > -.6 ? .807 : .473;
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
    vec3 q=o+t*rd;
    vec3 stepLight=incident(q,L,power)*toCamera(t);
    if(uRocks>.0) {
      float alignment=max(.0,dot(normalize(q),L));
      float core=pow(alignment,71.);
      // From below the outer edge of the tool flood is in silhouette.
      // Let the scattered fringe die before the cone intersection.
      float falloff=smoothstep(.689,.869,alignment);
      stepLight*=mix(1.,(.57+2.19*core)*falloff,uRocks);
    }
    sum+=stepLight;
  }
  // The apparent brightness of a beam depends on the scattering angle.
  float phase = .092 + .128*sq(saturate1(.5-.5*a));
  return sum * (b * dt * phase);
}
vec3 shafts(vec3 rd, float hit) {
  if (uLamp < .001) return vec3(0.);
  vec3 scatter = vec3(0.);
  for (int k=0;k<2;k++) {
    float s = k == 0 ? 1. : -1.;
    vec3 head = vec3(lampHead.xy,lampHead.z*s);
    vec3 lampDir = floodDirection(s);
    scatter += plume(rd,hit,head,lampDir,28.6+21.*uFlurry+39.*uRocks);
    scatter += plume(rd,hit,vec3(head.xy,s*taskZ),taskAxis*vec3(1.,1.,s),29.);
    vec3 aim = head - cameraPosition;
    float along = dot(aim,rd), d = length(aim-along*rd);
    float direct = max(0.,dot(lampDir,-rd));
    scatter += vec3(1.,.967,.867) * toCamera(along) * (direct*direct*step(along-.13,hit)) *
      (.48*exp(-5.9*d) + 3.1*exp(-20.*d) + .048*exp(-1.72*d));
  }
  float distant=max(uRocks,uFlurry);
  if(distant>.0) scatter*=mix(1.,exp(.038*max(.0,uBalance-25.)),distant);
  return sensor(scatter*vec3(1.,.985,.935))*uLamp*(1.-.66*uShelf)*(1.-.72*uMacro);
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
export const seaSurface = water + /* glsl */`
varying vec2 vUv;

// Three intersecting wave trains seen by the port at the waterline.
float swell(float x) {
  float t = uTime;
  vec2 crest = vec2(x*6.2 + .23*t,-.33*t+.4*x);
  float high = sin(8.42*x+.78*t+.65) - .56*cos(12.63*x-.54*t+.36);
  float bend = fBm(crest);
  float crossSea = cos(x*23.6-1.37*t+3.6*bend) + .61*sin(47.6*x+1.75*t+3.72*high);
  return .016*high + .0052*crossSea + .023*(bend-.5)
    + .009*(smoothNoise(vec2(x*47.+.86*t,2.+t*.44))-.5)
    + .0036*(smoothNoise(vec2(x*139.-1.18*t,1.-t*.27))-.5);
}
// A gap in the moving cloud deck. The brightest facets on the water use
// the same bearing. Keep the opening clear of the title on a narrow screen.
float solarBearing() {
  return mix(.135,-.041,smoothstep(.55,1.13,uAspect));
}
vec3 atmosphere(vec2 uv, float h) {
  float altitude=max(h,0.);
  vec2 p=vec2((uv.x-.5)*uAspect-solarBearing(),altitude);
  vec2 wind=vec2(.007*uTime,24.17);
  vec2 pos=p*vec2(4.97,13.25)+wind;
  float vapour=fBm(pos*.82+1.19*fBm(pos*1.15));
  float cloud=.78*vapour+.22*fBm(pos*4.68+vapour);
  vec2 offset=p-vec2(.0,mix(.032,.052,smoothstep(.64,1.22,uAspect)));
  float r=length(offset);
  float hole=exp(-dot(offset*vec2(8.6,17.),offset*vec2(8.6,17.)));
  float shade=smoothstep(.348,.729,cloud-.124*hole);
  float silhouette=smoothstep(.404,.562,cloud-.136*hole);
  vec3 sky=mix(vec3(.895,.823,.671),vec3(.038,.32,.648),smoothstep(-.033,.132,altitude));
  vec3 clouds=mix(vec3(.986,.901,.769),vec3(.17,.297,.415),shade);
  float edge=1.-smoothstep(.018,.129,abs(cloud-.49));
  clouds+=vec3(.815,.524,.286)*edge*exp(-r*4.3);
  sky=mix(sky,clouds,silhouette*smoothstep(.0,.048,altitude));
  float sun=1.-smoothstep(.0065,.015,r);
  float glow=(.56*exp(-r*7.2)+1.86*exp(-r*22.3)+sun*6.9)*(1.-.78*shade);
  return sky+vec3(1.,.704,.335)*glow;
}
// Sample the capillary waves at their projected footprint along the horizon.
// Ordinary isotropic mip filtering here smears the sun glitter into horizontal bars.
vec3 waveSlope(vec2 p, float lod) {
  return textureLod(uNoise, p/256.,lod).rgb-.5;
}
vec3 waves(vec2 uv, float horizon) {
  float x = (uv.x-.5)*uAspect, t = uTime;
  float drop = max(.0,horizon-uv.y);
  // The projected pixel footprint grows quadratically with distance.
  // Filter the three directions separately, so distant ripples merge into the horizon.
  float s = .078/(drop+.0063);
  float lod = log2(max(1., s*s*.119*900./uFrame.y));
  vec2 plane = vec2(2.23*x,1.)*s;
  vec2 swellUV = vec2(dot(plane,vec2(.85,-.53)),dot(plane,vec2(.53,.85)));
  vec2 crossUV = vec2(dot(plane,vec2(-.58,-.82)),dot(plane,vec2(.82,-.58)));
  vec2 swell = waveSlope(swellUV*vec2(3.6,1.9)+vec2(.45*t,-.17*t),lod*.78).rg;
  vec2 rolls = .36*swell + .23*waveSlope(crossUV*5.3-vec2(.26,.63)*t,lod).gb;
  vec2 p = vec2(12.3,7.1)*swellUV + rolls*2.1 + vec2(t*.73,-t*.44);
  vec3 waves = waveSlope(p+.37*sin(p.yx*.64+rolls),lod);
  vec3 chop = waveSlope(crossUV*vec2(33.1,17.3)+t*.767+waves.rg*1.4,lod+.3);
  vec3 fine = waveSlope(turn*plane*94.7+2.1*chop.rg-t*1.72,lod+1.);
  vec2 slope = rolls + turn*waves.rg*.43 + chop.rg*.344 + fine.gb*.241;
  float height = .58*rolls.y+.29*waves.b+.21*chop.b+.103*fine.r;
  float crossSun=x-solarBearing();
  float flash=exp(-abs(crossSun)*6.82);
  vec2 reflection=slope-vec2(-.39*crossSun,.143);
  float sun=pow(max(0.,1.-length(reflection)),12.);
  float crest=smoothstep(.083,.284,height+.48*slope.y+.13*fine.x);
  float glitter=exp(-sq(reflection.x*14.)-sq((slope.y-.218)*16.));
  float faces=smoothstep(-.093,.071,slope.y+.009);
  vec3 c=mix(vec3(.008,.071,.103),vec3(.212,.427,.579),faces);
  c*=.87+1.12*height;
  c+=vec3(.88,.92,.91)*(.076+.52*flash)*smoothstep(.121,.276,slope.y);
  c+=vec3(1.,.868,.656)*(6.64*sun+.196*flash)*(.39+.96*flash);
  c+=vec3(1.,.781,.426)*(9.*glitter+2.7*crest)*(.044+.948*flash);
  vec3 distanceHaze=vec3(.146,.337,.449)+vec3(.71,.535,.286)*flash;
  c=mix(distanceHaze,c,smoothstep(.0,.029,drop));
  return c;
}

`
export const oceanFragment = seaSurface + /* glsl */`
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
    // Do not stretch the waterline down the frame. Its underside has a separate
    // projected wave field that crosses the near crest at an angle.
    float depthUV = max(.02, .094+uLine-uv.y);
    vec2 p = vec2(x*4.98,1.87)/(.079+depthUV);
    p += turn*vec2(.91*sin(x*8.4+uTime*.87),.78*sin(4.8*x-uTime*.53));
    vec2 flow = vec2(.29,-.18)*a;
    vec2 surge = waveSlope(turn*p*.476+flow,.09).rb;
    vec2 fine = waveSlope(p*vec2(3.8,2.7)+flow+2.1*surge,.32).rg;
    float fold = fBm(turn*p + flow + vec2(.62,.92)*fine + 1.43*surge);
    float ripple = fBm(vec2(p.y+p.x*.47,p.x-p.y*.62)*vec2(1.34,2.33)-flow);
    float curl = .48*fold+.29*ripple+.123*(waveSlope(p*8.+fine,.73).r+.5)+.107*random4(p*1.6).g;
    float lightGap = smoothstep(.452,.747,curl);
    float visible = exp(-down*(21.7+12.*surge.x)) * (1.-smoothstep(1.,5.,uDepth));
    vec3 ripples = sensor(uDay * mix(vec3(.014,.094,.126),vec3(.88,1.21,1.089),lightGap));
    c = mix(c, (.64+.87*hot)*ripples, visible);
    c += sensor(uDay*vec3(.34,.85,.75))*exp(-79.*down)*(.13+.89*fine.x);
    c += sensor(uDay*vec3(.63,.79,.72))*pow(max(0.,1.-abs(curl-.619)*16.),2.)*visible;
  }
  return c;
}
void main() {
  vec2 uv = vUv;
  vec3 c = vec3(0.);
  if (uDepth <= 980.) {
    float x = (uv.x-.5)*uAspect;
    float horizon = uLine+.071;
    // Below five metres the split line is outside the viewport and
    // below() no longer depends on it. Avoid sampling the wave field.
    float h = uDepth < 5. ? uv.y-uLine-swell(x) : -1.;
    if (h > .0) {
      float skyline = .00086*(smoothNoise(vec2(89.*x,uTime*.43))-.5);
      c = uv.y > horizon + skyline ? atmosphere(uv, uv.y-horizon) : waves(uv,horizon);
      float wet = exp(-h*190.);
      c = mix(c, vec3(.012,.074,.076), wet * .88);
      c += exp(-sq((h-.003)*494.)) * (.09 + .7*random4(vec2(x*97.,.1*uTime)).r);
    } else {
      c = below(uv, h)*(1.-.46*uLamp);
    }
  }
  c += shafts(normalize(uRay+(uv.x-.5)*uRight+(uv.y-.5)*uUp),openWater());
  c *= 1.-.295*dot(uv-.5,uv-.5);
  gl_FragColor = vec4(finish(c),1.);
}`
