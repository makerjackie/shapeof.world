/**
 * The landing-burn exhaust and the fire on the deck, ray-marched inside simple bounding meshes.
 *
 * - Main jet: a kerosene flame at sea level, the brightest thing in the picture. A near-white
 *   core whose brightness rises and falls along the axis in the first five metres (shock
 *   diamonds, about 1.3 m apart), a yellow-orange body about 1.3 m across for the first 10 m
 *   with a crisp edge, then widening to about 3 m by 25 m and breaking up into an orange fringe
 *   and, far down, orange-brown smoke. Clipped at the deck.
 * - Gas-generator exhaust: a thin, dull, smoky orange flame beside the lit nozzle.
 * - Deck fire: when the jet reaches the deck it turns and spreads as a turbulent wall of flame,
 *   reach R = 0.6 x (25 - nozzle height) + 3 m, about 1 + 4 x (1 - r/R) m tall, rolling outward
 *   at 15-30 m/s and up at 3-6 m/s, white-yellow where the jet lands, orange at the rim, with
 *   soot at its top; above it a billowing envelope of smoke and steam lit from below by the fire.
 *   The stage body and the four legs are intersected analytically, so what burns behind a leg
 *   is hidden by it (the volume cannot read the depth buffer).
 * Turbulence comes from a tileable 3D noise volume (bake.ts) advected with the flow in two
 * cross-faded phases. Colours (#FFF1D6 core, #FFB347 to #FF7A1A body, #7A4A2A far smoke) and
 * every shape here are 示意, tuned by eye against landing photographs, not a flow solution.
 */

import * as T from 'three'

import { NOISE_GLSL } from './glsl'

const VOLUME_VERT = /* glsl */ `
varying vec3 vLocal;
varying vec3 vCameraLocal;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() {
  vLocal = position;
  vCameraLocal = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}
`

const VOLUME_FRAG = /* glsl */ `
uniform float uTime;
uniform float uIntensity;
uniform float uThrottle;
uniform float uLength;
uniform float uRadius;
uniform float uExitRadius;
uniform float uEntry;
uniform float uMode; // 0 main jet, 1 gas generator, 2 deck fire
uniform float uSteps;
uniform vec4 uDeck; // plane in local coords: dot(n, p) + d = 0, n points up (away from the deck)
uniform float uImpinge;
uniform float uNear; // 0..1: how hard the whole jet hits the deck (a short jet does not cool before it lands)
uniform float uSoot;
uniform float uSqueeze;
uniform float uHeight;
uniform float uReach;
uniform float uRise;
uniform float uSmoke;
uniform float uGain;
uniform vec3 uSunColor;
uniform vec3 uSunDir;  // toward the sun, local
uniform vec3 uAmbient;
uniform vec3 uBodyA;   // stage axis: nozzle-exit centre (local)
uniform vec3 uBodyB;   // stage axis: top (local)
uniform vec3 uLegA[4]; // leg hinge points (local)
uniform vec3 uLegB[4]; // leg feet (local)
uniform float uOccluders;
uniform vec2 uMesh; // radius and height of the deck-fire mesh (the march cylinder may be smaller)
uniform sampler3D uNoise;
varying vec3 vLocal;
varying vec3 vCameraLocal;
#include <common>
#include <logdepthbuf_pars_fragment>
${NOISE_GLSL}

// Kerosene flame colours in linear light, cool fringe (0) to hot core (1). Pushed a little toward
// yellow: the AgX curve turns bright saturated orange salmon-pink on screen.
vec3 flameRamp(float t) {
  vec3 ember = vec3(0.55, 0.09, 0.012);
  vec3 orange = vec3(1.0, 0.34, 0.045);
  vec3 yellow = vec3(1.0, 0.6, 0.11);
  vec3 core = vec3(1.0, 0.92, 0.72);
  vec3 c = mix(ember, orange, smoothstep(0.0, 0.32, t));
  c = mix(c, yellow, smoothstep(0.32, 0.7, t));
  return mix(c, core, smoothstep(0.7, 1.0, t));
}

// Cylinder along -Y from y = 0 to y = -len (modes 0, 1); or 0 < y < len (mode 2).
vec2 bounds(vec3 ro, vec3 rd, float radius, float len, float mode) {
  float a = dot(rd.xz, rd.xz);
  float b = dot(ro.xz, rd.xz);
  float c = dot(ro.xz, ro.xz) - radius * radius;
  float h = b * b - a * c;
  if (h < 0.0 || a < 1e-8) return vec2(1.0, -1.0);
  h = sqrt(h);
  vec2 t = vec2(-b - h, -b + h) / a;
  float y0 = mode > 1.5 ? 0.0 : -len;
  float y1 = mode > 1.5 ? len : 0.0;
  vec2 ty = vec2((y0 - ro.y) / rd.y, (y1 - ro.y) / rd.y);
  if (abs(rd.y) < 1e-6) ty = vec2(-1e9, 1e9);
  vec2 tys = vec2(min(ty.x, ty.y), max(ty.x, ty.y));
  return vec2(max(t.x, tys.x), min(t.y, tys.y));
}

// First hit of a ray with a capsule (Inigo Quilez), or -1.
float capsuleHit(vec3 ro, vec3 rd, vec3 pa, vec3 pb, float ra) {
  vec3 ba = pb - pa;
  vec3 oa = ro - pa;
  float baba = dot(ba, ba);
  float bard = dot(ba, rd);
  float baoa = dot(ba, oa);
  float rdoa = dot(rd, oa);
  float oaoa = dot(oa, oa);
  float a = baba - bard * bard;
  float b = baba * rdoa - baoa * bard;
  float c = baba * oaoa - baoa * baoa - ra * ra * baba;
  float h = b * b - a * c;
  if (h >= 0.0 && abs(a) > 1e-9) {
    float t = (-b - sqrt(h)) / a;
    float y = baoa + t * bard;
    if (y > 0.0 && y < baba) return t;
    vec3 oc = (y <= 0.0) ? oa : ro - pb;
    b = dot(rd, oc);
    c = dot(oc, oc) - ra * ra;
    h = b * b - c;
    if (h > 0.0) return -b - sqrt(h);
  }
  return -1.0;
}

// First hit of a ray with a flat-capped cylinder (Inigo Quilez), or -1.
float cylinderHit(vec3 ro, vec3 rd, vec3 pa, vec3 pb, float ra) {
  vec3 ca = pb - pa;
  vec3 oc = ro - pa;
  float caca = dot(ca, ca);
  float card = dot(ca, rd);
  float caoc = dot(ca, oc);
  float a = caca - card * card;
  float b = caca * dot(oc, rd) - caoc * card;
  float c = caca * dot(oc, oc) - caoc * caoc - ra * ra * caca;
  float h = b * b - a * c;
  if (h < 0.0 || abs(a) < 1e-9) return -1.0;
  h = sqrt(h);
  float t = (-b - h) / a;
  float y = caoc + t * card;
  if (y > 0.0 && y < caca) return t;
  t = (((y < 0.0) ? 0.0 : caca) - caoc) / card;
  if (abs(b + a * t) < h) return t;
  return -1.0;
}

// Two-phase flow noise: the 3D noise carried along a velocity field, cross-faded so the pattern
// never stretches. Returns the four octaves.
vec4 flowNoise(vec3 p, vec3 vel, float cycle, float scale) {
  float s = uTime / cycle;
  float ph0 = fract(s);
  float ph1 = fract(s + 0.5);
  float w0 = 1.0 - abs(2.0 * ph0 - 1.0);
  vec3 off0 = vec3(rlHash11(floor(s)), rlHash11(floor(s) + 7.1), rlHash11(floor(s) + 3.3)) * 5.0;
  vec3 off1 = vec3(rlHash11(floor(s + 0.5) + 1.7), rlHash11(floor(s + 0.5) + 9.4), rlHash11(floor(s + 0.5) + 5.2)) * 5.0;
  vec4 n0 = texture(uNoise, (p - vel * ph0 * cycle) / scale + off0);
  vec4 n1 = texture(uNoise, (p - vel * ph1 * cycle) / scale + off1);
  return n0 * w0 + n1 * (1.0 - w0);
}

void sampleJet(vec3 p, out vec3 emit, out float absorb) {
  float z = -p.y;
  float len = uLength;
  // Eddies carried downstream fast and stretched along the flow; growing past about 10 m.
  vec3 q = vec3(p.x, p.y * 0.3 + uTime * 13.0, p.z) / 5.5;
  vec4 n = texture(uNoise, q);
  vec4 m = texture(uNoise, q * 2.3 + 0.37);
  float grow = smoothstep(5.0, 18.0, z);
  vec3 warp = vec3(n.a - 0.5, 0.0, m.a - 0.5) * (0.05 + 0.075 * max(z, 0.0)) * (0.08 + 0.92 * grow);
  vec3 pw = p + warp;
  float r = length(pw.xz);
  float edge = n.r * 0.5 + n.g * 0.3 + m.b * 0.2;
  // The far, cooling part of the jet is thin and dim (an end-on view used to stack it into a
  // fluffy ball round the engines).
  float farFade = mix(1.0, 0.12, smoothstep(8.0 + 12.0 * uNear, 20.0 + 12.0 * uNear, z));
  // About 1.4 m across at the exit, 2.6 m by 6 m down, then widening to about 4 m at 25 m (the
  // photographs of landing burns: a column most of a stage diameter wide).
  float R = uExitRadius * 1.5 + 0.1 * min(max(z, 0.0), 6.0) + 0.04 * max(z - 6.0, 0.0);
  float diamond = cos(6.2831853*z/1.83);
  R *= (1.0 + 0.25 * uSqueeze)*(1.0-0.12*diamond*exp(-max(z,0.)/10.));
  float soft = mix(0.1, 0.55, grow);
  float shell = (1.0 - smoothstep(1.0 - soft - 0.2 * grow * edge, 1.0 + 0.06 * edge, r / R)) * farFade;
  // Close to the deck the column is short and stays hot down to where it lands (the photographs
  // from the deck: bright yellow-white from the engines to the sheet of fire).
  float cool = exp(-max(z, 0.0) / (0.29 * len * (1.0 + 1.2 * uNear)));
  // Near-white core only in the first few metres below the nozzle (the photographs: white-yellow
  // for 3-5 m, then the yellow-orange body); shock diamonds in it.
  float coreR = R * mix(0.53, 0.25, smoothstep(0.0, 6.0, z));
  float core = exp(-(r * r) / (coreR * coreR)) * exp(-max(z, 0.0) / mix(6.4, 10.0, uSqueeze));
  core *= 1.0 + 0.87 * diamond * exp(-max(z, 0.0) / 15.);
  float rim = smoothstep(0.5, 1.0, r / R);
  float t = clamp(0.34 * shell + 0.36 * shell * cool - 0.3 * rim * shell + 1.0 * core, 0.0, 1.0);
  // The body is dimmer than the core (wider than before, at the old brightness it burned out to
  // white on screen): yellow-orange round a white core that ends a few metres down.
  float density = shell * (0.3 + 0.7 * cool) * (0.75 + 0.5 * edge) * (0.55 + 0.3 * uNear) + core * 2.0;
  density *= smoothstep(-0.05, 0.25, z) * smoothstep(len, len * 0.45, z + 4.0 * (edge - 0.5));
  // Near the deck the jet slows, piles up and brightens before turning.
  float deckDist = dot(uDeck.xyz, p) + uDeck.w;
  density += uImpinge * 2.2 * exp(-max(deckDist, 0.0) / 1.6) * (1.0 - smoothstep(0.3, 1.8, r / R));
  // A thin glowing sheath round the column (hot gas mixing into the air).
  float sheath = exp(-pow(max(r / R - 0.85, 0.0) / 0.45, 2.0)) * (1.0 - shell) * smoothstep(0.2, 2.0, z) * (0.35 + 0.65 * cool) * farFade;
  emit = flameRamp(t) * density * (0.3 + 0.9 * t * t) * 1.6 + flameRamp(0.3) * sheath * 0.14;
  // Far down the cooled exhaust is orange-brown smoke (#7A4A2A).
  float smoke = shell * (1.0 - cool) * smoothstep(0.45, 0.75, edge);
  absorb = uSoot * smoke * 0.05;
  emit += vec3(0.12, 0.05, 0.02) * smoke * 0.08;
}

void sampleGG(vec3 p, out vec3 emit, out float absorb) {
  float z = max(-p.y, 0.0);
  float r = length(p.xz);
  vec4 n = texture(uNoise, vec3(p.x, p.y + uTime * 18.0, p.z) / 3.2);
  float turb = n.r * 0.5 + n.g * 0.3 + n.b * 0.2;
  float width = 0.08 + 0.1 * z;
  float rr = r / (width * (0.6 + 0.9 * turb));
  float body = exp(-rr * rr * 1.6) / (1.0 + (z * z) / (0.09 * uLength * uLength));
  body *= smoothstep(0.0, 0.25, z);
  // Fuel-rich turbine exhaust: a short, dull, smoky flame; it fades well inside its cylinder.
  float inside = 1.0 - smoothstep(uRadius * 0.45, uRadius * 0.9, r);
  emit = flameRamp(0.1 + 0.3 * body) * body * 0.12 * exp(-z / 3.0) * inside;
  absorb = uSoot * exp(-rr * rr * 1.2) * (0.5 + turb) * smoothstep(0.3, 2.0, z) * 0.2 * inside;
}

// Deck fire and the smoke and steam it lights. Writes in-scattered light directly.
void sampleFire(vec3 p, float dt, inout vec3 color, inout float transmittance) {
  float r = length(p.xz);
  float y = max(p.y, 0.0);
  float R = max(uReach, 2.5);
  // Outside both the flame and the low steam: nothing to fetch.
  if (r > 2.7 * R || y > 8.0) return;
  vec2 dir = p.xz / max(r, 0.8);
  // Wall jet: fast out along the deck, slower and rising further out. Tongues are drawn out
  // upward (the noise is stretched vertically) and the finest octave only ruffles them, so a
  // march of about a metre a step does not turn it into glitter.
  float out1 = 27.0 * exp(-r / (1.3 * R)) + 3.0;
  vec4 n = flowNoise(p * vec3(1.0, 0.62, 1.0), vec3(dir.x * out1, 3.2, dir.y * out1), 0.3, 12.0);
  float turb = n.r * 0.6 + n.g * 0.3 + n.b * 0.1;
  float fierce = uImpinge;
  // Flame: a thin sheet on the deck, about 0.5 m at the rim to 1.5 m where the jet lands, torn
  // into radial streaks (the photographs: a layer of fire three or four diameters across, the
  // legs and engines plain above it).
  float rr = max(1.0 - r / R, 0.0);
  float hf = (0.45 + 1.1 * rr * rr) * (0.5 + 0.5 * fierce);
  float ang = atan(p.z, p.x);
  float streak = rlNoise2(vec2(ang * 11.0, r * 0.22 - uTime * 2.2)) * 0.6 + rlNoise2(vec2(ang * 27.0 + 3.0, r * 0.5 - uTime * 3.1)) * 0.4;
  // Tongues: the top rises and falls with a second, faster field.
  float tongue = n.a;
  float top = hf * (0.15 + 1.25 * turb + 0.9 * smoothstep(0.45, 0.75, tongue));
  float body = smoothstep(top, top * 0.3, y);
  float rim = R * (0.6 + 0.8 * turb);
  float radial = smoothstep(rim, rim * 0.5, r);
  float splash = exp(-(r * r) / 2.2) * exp(-y / 1.1) * fierce;
  float flame = body * radial * smoothstep(0.3, 0.55, turb + 0.22 * rr) * (0.45 + 0.9 * streak) + splash;
  // White-yellow only within 2-3 m of where the jet lands, orange beyond.
  float temp = clamp(1.05 - 1.2 * r / R - 0.4 * y / max(hf, 0.5) + 0.9 * (turb - 0.5) + 0.8 * splash, 0.0, 1.0);
  // Emission and absorption together (an optically thick flame saturates at its own brightness
  // instead of adding up along a long, low ray); the cool top of the flame is sooty and dark.
  float sigmaF = flame * 1.1 * uIntensity;
  vec3 hot = flameRamp(temp) * (0.12 + 3.4 * temp * temp) * uGain;
  hot *= 1.0 - 0.85 * smoothstep(0.38, 0.12, temp);

  // Smoke and steam above and around it, billowing out and up; lit from below by the fire.
  vec4 s = flowNoise(p * vec3(1.0, 0.8, 1.0), vec3(dir.x * 0.45 * out1, 3.5 + 2.5 * uRise, dir.y * 0.45 * out1), 0.9, 22.0);
  float billow = s.r * 0.5 + s.g * 0.3 + s.b * 0.2;
  // Low and wide: a lit layer 2-6 m deep spreading 20 m and more, translucent.
  float sTop = (2.6 + 4.2 * uRise) * (1.15 - 0.4 * smoothstep(0.0, 2.5 * R, r));
  float envelope = smoothstep(sTop, sTop * 0.2, y) * smoothstep(2.6 * R, 0.7 * R, r) * smoothstep(0.0, 1.0, y + 0.5);
  float smoke = envelope * smoothstep(0.44, 0.66, billow + 0.1 * fierce) * uSmoke;
  float steamy = smoothstep(0.42, 0.68, s.a);
  float sigmaS = smoke * mix(0.08, 0.055, steamy);
  // Light on the smoke: the fire below (falls off with distance and is shaded inside dense
  // billows, so they have lit undersides and dark cores), the low sun on their tops, and the sky.
  vec3 toFire = vec3(-p.x, 1.4 - p.y, -p.z);
  float fireDist2 = dot(toFire, toFire);
  float core = smoothstep(0.55, 0.8, billow);
  float under = mix(1.0, 0.3, core) * (0.45 + 0.55 * smoothstep(sTop * 0.7, 0.0, y));
  vec3 fireLight = vec3(1.0, 0.48, 0.15) * 0.3 * uGain * uIntensity * under / (1.0 + fireDist2 / (0.22 * R * R + 5.0));
  vec3 albedo = mix(vec3(0.055, 0.042, 0.034), vec3(0.7, 0.68, 0.64), steamy);
  // Sunlight scattered forward (Henyey-Greenstein, g 0.65): steam between the eye and the low sun
  // glows; seen from the sun's side it is grey.
  float g = 0.65;
  float cosT = dot(normalize(p - vCameraLocal), uSunDir);
  float hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * cosT, 1.5);
  vec3 sunLit = uSunColor * (0.1 + 0.42 * hg) * mix(1.0, 0.5, core);
  vec3 lit = albedo * (fireLight + sunLit + uAmbient * mix(1.0, 0.7, core));
  float sigma = sigmaF + sigmaS;
  if (sigma < 1e-5) return;
  float a = 1.0 - exp(-sigma * dt);
  color += transmittance * a * (sigmaF * hot + sigmaS * lit) / sigma;
  transmittance *= 1.0 - a;
}

void main() {
  #include <logdepthbuf_fragment>
  vec3 ro = vCameraLocal;
  vec3 rd = normalize(vLocal - vCameraLocal);
  vec2 span = bounds(ro, rd, uRadius, uLength, uMode);
  // Camera outside the mesh: front faces only. Inside it: the back faces carry the whole march.
  bool inside = uMode > 1.5 ? (length(ro.xz) < uMesh.x && ro.y > 0.0 && ro.y < uMesh.y) : span.x < 0.0;

  if (gl_FrontFacing == inside) discard;
  span.x = max(span.x, 0.0);
  // Stop at the deck plane.
  float denom = dot(uDeck.xyz, rd);
  float tDeck = -(dot(uDeck.xyz, ro) + uDeck.w) / denom;
  if (denom < 0.0 && tDeck > 0.0) span.y = min(span.y, tDeck);
  if (denom > 0.0 && tDeck > 0.0) span.x = max(span.x, tDeck);
  // Stop at the stage and its legs.
  if (uOccluders > 0.5) {
    float hit = cylinderHit(ro, rd, uBodyA, uBodyB, 1.86);
    if (hit > 0.0) span.y = min(span.y, hit);
    for (int i = 0; i < 4; i++) {
      float h = capsuleHit(ro, rd, uLegA[i], uLegB[i], 0.36);
      if (h > 0.0) span.y = min(span.y, h);
    }
  }

  if (span.y <= span.x) discard;
  if (uEntry>.005 && uMode<.5){
     // Rarefied air. Each jet exits at the actual bell diameter, then
     // expands rapidly. Integrate through the local cone, losing radiance
     // as its section increases. A thin, soft veil survives the hot core.
     float t = clamp(-dot(ro.xz,rd.xz)/max(.001,dot(rd.xz,rd.xz)),span.x,span.y);
     float z = max(0.,-ro.y-rd.y*t);
     float radius = min(4.74,.183+.169*z);
     // Skip the empty corners of the enclosing cylinder. Beyond this
     // contour the summed veil contributes less than a display level.
     float halfChord = min(6.,radius*1.63/max(.32,length(rd.xz)));
     float envelope = 3.45*(.205+.165*(z+halfChord*abs(rd.y)));
     vec2 nearest = ro.xz + rd.xz*t;
     if (dot(nearest,nearest) > envelope*envelope) discard;
     float start=max(span.x,t-halfChord);
     float stepLen=(min(span.y,t+halfChord)-start)/15.;
     float energy=.0,veil=.0;
     for(int i=0;i<15;i++){
       vec3 p = ro+rd*(start+(float(i)+.5)*stepLen);
       float along=-p.y;
       vec4 eddy=texture(uNoise,p*vec3(.36,.094,.36)+vec3(0.,uTime*1.52,.0));
       float r=length(p.xz+.29*radius*(eddy.ba-.5));
       float width=.205+max(.0,along)*(.124+.041*eddy.g);
       float fraction=r/width;
       float ripples=1.+.18*cos(along*2.35)*exp(-along*.24);
       float density=smoothstep(-.05,.19,along)*exp(-.131*along)*(.53+.91*eddy.r)*stepLen;
       energy+=density*exp(-fraction*fraction*3.4)*ripples*1.31/(.075+width*width);
       veil+=density*exp(-fraction*fraction*.72)*.49/(.09+width);
     }
     float flux = uIntensity*(energy+veil);
     vec3 tint = mix(vec3(1.,.47,.21),vec3(1.,.962,.844),smoothstep(.12,1.42,flux));
     float opacity=1.-exp(-1.37*flux);
     gl_FragColor=vec4(tint*(1.-exp(-2.16*flux)),opacity)*uEntry;
     return;
  }
  // Steps follow the length of the march: about one per metre, within the budget.
  float steps = uMode > 1.5 ? clamp(floor((span.y - span.x) * 1.4), 10.0, uSteps) : uSteps;
  float dt = (span.y - span.x) / steps;
  // Partial jitter against banding; a full step reads as grain without temporal filtering (and
  // more so on the reduced march budget).
  float jitterAmount = (uMode > 1.5 ? 0.3 : 0.5) * (uSteps < 20.0 ? 0.6 : 1.0);
  float jitter = 0.5 - 0.5 * jitterAmount + jitterAmount * rlHash12(gl_FragCoord.xy + fract(uTime * 7.13) * 91.0);
  vec3 color = vec3(0.0);
  float transmittance = 1.0;
  for (int i = 0; i < 48; i++) {
    if (float(i) >= steps) break;
    vec3 p = ro + rd * (span.x + (float(i) + jitter) * dt);
    if (uMode > 1.5) {
      sampleFire(p, dt, color, transmittance);
    } else {
      vec3 emit;
      float absorb;
      if (uMode < 0.5) sampleJet(p, emit, absorb);
      else sampleGG(p, emit, absorb);
      float a = 1.0 - exp(-absorb * dt);
      color += transmittance * emit * dt;
      transmittance *= 1.0 - a;
    }
    if (transmittance < 0.02) break;
  }
  if (uMode < 1.5) color *= uIntensity * uThrottle;
  // Composite a hot, optically dense core and a translucent radiating
  // sheath. Preserve the orange shoulder over a bright sky or dark sea.
  if (uMode < 0.5) {
    float flux = 1.83*color.r;
    float cover = .97*(1.0-exp(-flux*1.6));
    float thermal = smoothstep(.09,3.7,flux);
    vec3 hot = mix(vec3(1.,.315,.043),vec3(1.,.973,.82),thermal);
    vec3 radiance = hot * (1.-exp(-flux*2.9));
    gl_FragColor = vec4(radiance,1.0-transmittance*(1.0-cover));
  } else {
    gl_FragColor = vec4(color,1.0-transmittance);
  }
}
`

export type PlumeQuality = 'high' | 'low'

function volumeMaterial(mode: number, steps: number, noise: T.Texture) {
  return new T.ShaderMaterial({
    vertexShader: VOLUME_VERT,
    fragmentShader: VOLUME_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1 },
      uThrottle: { value: 0 },
      uLength: { value: 30 },
      uRadius: { value: 4 },
      uExitRadius: { value: 0.465 },
      uMode: { value: mode },
      uEntry: { value: 0 },
      uSteps: { value: steps },
      uDeck: { value: new T.Vector4(0, 1, 0, 1e5) },
      uImpinge: { value: 0 },
      uNear: { value: 0 },
      uSoot: { value: 1 },
      uSqueeze: { value: 0 },
      uHeight: { value: 30 },
      uReach: { value: 10 },
      uRise: { value: 0 },
      uSmoke: { value: 0 },
      uGain: { value: 1 },
      uSunColor: { value: new T.Vector3(1, 0.8, 0.6) },
      uSunDir: { value: new T.Vector3(0, 0.1, -1) },
      uAmbient: { value: new T.Vector3(0.1, 0.12, 0.16) },
      uBodyA: { value: new T.Vector3(0, 1e5, 0) },
      uBodyB: { value: new T.Vector3(0, 1e5 + 1, 0) },
      uLegA: { value: [0, 1, 2, 3].map(() => new T.Vector3(0, 1e5, 0)) },
      uLegB: { value: [0, 1, 2, 3].map(() => new T.Vector3(0, 1e5 + 1, 0)) },
      uOccluders: { value: 0 },
      uMesh: { value: new T.Vector2(FIRE_VOLUME.radius, FIRE_VOLUME.height) },

      uNoise: { value: noise },
    },
    transparent: true,
    forceSinglePass: true,
    depthWrite: false,
    depthTest: true,
    // Both faces: from outside the front faces march, from inside (a free camera in the smoke)
    // the back faces do; the shader discards the other.
    side: T.DoubleSide,
    blending: T.CustomBlending,
    blendEquation: T.AddEquation,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
    blendSrcAlpha: T.OneFactor,
    blendDstAlpha: T.OneMinusSrcAlphaFactor,
  })
}

/** Reach of the deck fire for a nozzle height, m (the jet spreads further the closer it is). 示意 */
export function deckFireReach(nozzleHeight: number): number {
  // About 8 m at touchdown: the sheet of fire is three or four stage diameters across.
  return 0.25 * Math.max(0, 25 - Math.max(0, nozzleHeight)) + 2
}

/** Bounding sizes of the deck-fire volume, m. */
export const FIRE_VOLUME = { radius: 30, height: 17 }

/** Volumes for one lit engine. Attach `jet` and `gg` to the booster frame, `wall` to the ship frame. */
export function buildPlume(quality: PlumeQuality, noise: T.Texture) {
  const high = quality === 'high'
  const jetLength = 54
  const jetRadius = 5.2
  const jetMaterial = volumeMaterial(0, high ? 22 : 14, noise)
  const jet = new T.Mesh(new T.CylinderGeometry(jetRadius, jetRadius, jetLength, 32, 1, false).translate(0, -jetLength / 2, 0), jetMaterial)
  // Drawn after the smoke: the flame shows through it, as it does on camera.
  jet.renderOrder = 7
  jet.frustumCulled = false
  jetMaterial.uniforms.uLength.value = jetLength
  jetMaterial.uniforms.uRadius.value = jetRadius
  const ggLength = 14
  const ggMaterial = volumeMaterial(1, high ? 16 : 10, noise)
  const gg = new T.Mesh(new T.CylinderGeometry(1.7, 1.7, ggLength, 20, 1, false).translate(0, -ggLength / 2, 0), ggMaterial)
  gg.renderOrder = 6
  gg.frustumCulled = false
  ggMaterial.uniforms.uLength.value = ggLength
  ggMaterial.uniforms.uRadius.value = 1.7
  const wallMaterial = volumeMaterial(2, high ? 24 : 14, noise)
  const wall = new T.Mesh(
    new T.CylinderGeometry(FIRE_VOLUME.radius, FIRE_VOLUME.radius, FIRE_VOLUME.height, 48, 1, false).translate(0, FIRE_VOLUME.height / 2, 0),
    wallMaterial,
  )
  wall.renderOrder = 6
  wall.frustumCulled = false
  wallMaterial.uniforms.uLength.value = FIRE_VOLUME.height
  wallMaterial.uniforms.uRadius.value = FIRE_VOLUME.radius
  const materials = [jetMaterial, ggMaterial, wallMaterial]
  return {
    jet,
    gg,
    wall,
    materials,
    jetLength,
    /** March budget: the touchdown tier lowers it on slow devices. */
    setSteps(jetSteps: number, fireSteps: number) {
      jetMaterial.uniforms.uSteps.value = jetSteps
      wallMaterial.uniforms.uSteps.value = fireSteps
    },
    /**
     * Fit the fire's bounding cylinder to its reach and how high the smoke has risen, so the march
     * covers no more screen and no more empty air than it needs.
     */
    fitFire(reach: number, rise: number) {
      const radius = Math.min(FIRE_VOLUME.radius, 2.7 * Math.max(reach, 2.5) + 1)
      const height = Math.min(FIRE_VOLUME.height, 8.5)
      // The mesh keeps its full size; rays that miss the fitted cylinder leave at once.
      wallMaterial.uniforms.uRadius.value = radius
      wallMaterial.uniforms.uLength.value = height
    },
    setTime(time: number) {
      for (const m of materials) m.uniforms.uTime.value = time
    },
    dispose() {
      for (const m of [jet, gg, wall]) {
        m.geometry.dispose()
        ;(m.material as T.Material).dispose()
      }
    },
  }
}

export type Plume = ReturnType<typeof buildPlume>
