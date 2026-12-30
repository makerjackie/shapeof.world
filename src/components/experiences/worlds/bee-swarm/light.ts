import { DoubleSide, ShaderMaterial, Vector2, type Texture } from 'three'
import { Surface } from './mesh'

const vertexShader = /* glsl */`
attribute vec3 tint;
attribute vec4 finish;
uniform float uTime, uWalk, uRock, uOpen, uFlight, uExposure;
uniform vec2 uDancer;
varying vec3 N, base, local, point;
varying vec4 surface;
varying float phase, paint;
#if defined(USE_INSTANCING) && !defined(SHUTTER) && !defined(BURST)
  #define BYSTANDERS
#endif
mat2 turn(float r) { float c = cos(r), s = sin(r); return mat2(c,s,-s,c); }
void main() {
  mat4 m = modelMatrix;
  paint = 0.;
  float walk = uWalk, rock = uRock;
  #ifdef USE_INSTANCING_COLOR
    paint = instanceColor.x;
    walk = instanceColor.y;
    rock = instanceColor.z;
  #endif
  #ifdef BYSTANDERS
    m = m * instanceMatrix;
    phase = fract(sin(float(gl_InstanceID + 2) * 23.7) * 101.19);
  #else
    phase = 0.0;
  #endif
  vec3 p = position, n = normal;
  float j = finish.w, time = uTime + phase * 12.0;
  float alert = 0.;
  #ifdef BYSTANDERS
    alert = smoothstep(.71, .99, sin(time * 1.28 + phase * 31.));
    walk = max(walk,alert * .48);
  #endif
  if (j > .5) {
    float set = mod(j, 2.) * 3.14159;
    float stepTime = set + time * (5. + 22. * walk) + .25 * j;
    float weight = smoothstep(1.12, 3.0, abs(p.x)) * (.4 + .6 * smoothstep(-.3, 2., -p.z));
    p.y += weight * (.09 + walk * .80) * sin(stepTime);
    p.z += weight * (.05 + walk * .52) * max(0., cos(stepTime));
    p.x += weight * (rock * .59 + .095 * cos(stepTime) * sign(p.x));
    // Tuck the legs back during flight, with the hind tibiae still trailing.
    p.y -= uFlight * weight * (p.y * .52 + 2.8);
    p.x *= 1. - uFlight * .26 * weight;
  } else if (j < -3.5) {
    float s = j < -4.5 ? 1. : -1.;
    vec3 root = vec3(s * 1.33, 2.48, 1.21);
    p -= root;
    #ifdef SHUTTER
      // Integrate a whole wingbeat in a single instanced draw. The denser
      // samples at both reversals are a consequence of the sinusoidal sweep.
      float phi = 6.2831853*(float(gl_InstanceID) + .5)/float(SHUTTER);
      float stroke = sin(phi);
      float twist = cos(phi);
      phase = phi;
      // Undo the resting slope and unfold around the hinge. The chord rolls
      // at stroke reversal; the stroke plane pitches down into the flight.
      p.z += .48*s*p.x;
      n.x -= .48*s*n.z;
      mat2 openWing = turn(s*1.371);
      p.xy = openWing*p.xy; n.xy = openWing*n.xy;
      mat2 chord = turn(-.91*twist+.077*sin(phi*2.));
      p.yz = chord*p.yz; n.yz = chord*n.yz;
      mat2 azimuth = turn(s*(.7854*stroke-.149+.04*sin(uTime*8.)));
      p.xy = azimuth*p.xy; n.xy = azimuth*n.xy;
      mat2 deviation = turn(s*(.131+.137*sin(phi*2.)+.053*sin(uTime*5.72+phi)));
      p.xz = deviation*p.xz; n.xz = deviation*n.xz;
      mat2 cant = turn(-.513+.034*sin(uTime*3.));
      p.yz = cant*p.yz; n.yz = cant*n.yz;
    #else
    mat2 spread = turn(s * (uOpen + sin(time * 2.0 + s) * .016 + rock * .022));
    mat2 beat = turn(-.05 * sin(time * 1.43 + s) - abs(rock) * .079);
    p.xy = spread * p.xy; n.xy = spread * n.xy;
    p.yz = beat * p.yz; n.yz = beat * n.yz;
    if (uFlight > .0) {
      #ifdef BURST
        // Expose the same five instants as the flight atlas, in one pass.
        const float offsets[5] = float[5](0., -.65, -.31, .34, .69);
        phase = offsets[gl_InstanceID];
      #else
        phase = uExposure;
      #endif
      mat2 lift = turn(s * uFlight * (.49 + .51 * sin(uTime * 1445.13 + phase)));
      p.xz = lift * p.xz;
      n.xz = lift * n.xz;
    }
    #endif
    p += root;
  } else if (j < -1.5) {
    float s = sign(p.x);
    vec2 pivot = vec2(.4 * s,5.95);
    p.xy = pivot + turn(s * (.10 + .34 * alert + .09 * walk) * sin(time * 5.3 + j * 4.) + .08 * sin(time * 8.4 + j)) * (p.xy - pivot);
  } else if (j < -.5) {
    mat2 wag = turn(.078 * rock + .016 * sin(time * 2.6));
    p.xy = wag * p.xy; n.xy = wag * n.xy;
    p.z -= .032 * p.y * sin(time * 3.);
  }
  #ifdef BYSTANDERS
    mat2 shift = turn((.055 + alert*.127)*sin(.87*time) + .009*sin(time*2.11));
    p.xy = shift * p.xy; n.xy = shift * n.xy;
    p.y += (.15 + alert*.52)*sin(time*1.63 + phase);
    p.x += rock * smoothstep(1.,6.,-p.y) * .7;
  #endif
  surface = finish;
  point = (m * vec4(p,1.)).xyz;
  #ifdef BYSTANDERS
    vec2 away = m[3].xy - uDancer;
    point.xy += .63 * (1. - smoothstep(3.,10.,length(away))) * away / (length(away)+.5);
  #endif
  N = normalize(mat3(viewMatrix * m) * n);
  local = position;
  base = tint;
  gl_Position = projectionMatrix * viewMatrix * vec4(point, 1.);
}
`

// Calibrated in display space. The warm sun shines across the surface, with
// a broad reflection of the sky and a much dimmer one from the grass below.
const header = /* glsl */`
varying vec3 N, base, local, point;
varying vec4 surface;
varying float phase, paint;
uniform float uGain, uFlight, uExposure;
const vec3 sun = vec3(-.820,.550,.158);
const vec3 warm = vec3(1.0,.785,.451);
const vec3 view = vec3(0.,0.,1.);
float sat(float x) { return clamp(x,0.,1.); }
float powP(float x, float e) { return pow(max(0.,x), e); }
float hash(vec2 p) {
  vec3 v = fract(vec3(p.xyx) * vec3(.1031,.1030,.0973));
  v += dot(v,v.yzx+33.33);
  return fract((v.x + v.y) * v.z);
}
`

const shell = header + /* glsl */`
void main() {
  vec3 n = normalize(N);
  float kind = surface.z;
  bool hair = abs(kind - ${Surface.Hair}.) < .1 || kind > ${Surface.Wing}.5;
  bool eye = abs(kind - ${Surface.Eye}.) < .1;
  bool leg = abs(kind - ${Surface.Leg}.) < .1;
  bool thorax = abs(kind - ${Surface.Thorax}.) < .1;
  bool abdomen = surface.w < -0.5 && surface.w > -1.5;
  vec2 uv = surface.xy;
  float grain = hash(floor((local.xy + local.z * .16) * 78.));
  if (eye) {
    // Ommatidia. The staggered rows perturb the sky reflection, especially
    // along the outer edge, instead of drawing a regular black lattice.
    vec2 f = uv * vec2(112.,78.);
    f.x += mod(floor(f.y),2.) * .5;
    vec2 facet = fract(f) - .5;
    float seen = 1. - smoothstep(.25, 1.65, fwidth(f.y));
    n = normalize(n + vec3(facet * .089,0.) * seen);
    grain = mix(grain, hash(floor(f)), seen);
  }
  float direct = dot(n,sun);
  float sky = .5 + .5 * dot(n,vec3(.06,.89,.45));
  float edge = powP(1. - abs(n.z),2.);
  float daylight = .36 + .46 * sky + .61 * max(0.,direct);
  float shade = smoothstep(-1.66,1.42,local.z);
  float coat = .21 + .79 * shade;
  vec3 c = base;
  if (hair) {
    float root = surface.x;
    c *= (.54 + .72 * root) * (.6 + .54 * sky + .6 * max(0.,direct));
    c += warm * (.21 + .66 * root) * powP(sat(direct + .21), 4.) * (kind > 7.5 ? .88 : .42);
    c += warm * powP(max(0.,direct) * edge, .7) * (.78 * root + .05);
    coat = mix(coat,1., sat(direct + .28) * .88);
  } else {
    float rough = grain * .17 + .89;
    c *= daylight * rough;
    vec3 reflected = reflect(-view,n);
    float gloss = dot(n,normalize(sun + view));
    float soft = powP(dot(n,normalize(vec3(-.6,.9,1.6))), 16.);
    float glossiness = eye ? 144. : (thorax ? 16. : 57.);
    float spec = powP(gloss,glossiness);
    vec3 skySpec = vec3(.13,.145,.16) * (soft + .42 * powP(sat(reflected.y),3.));
    if (eye || kind > 4.5) {
      float band = smoothstep(-.22,.25,reflected.y + .22 * reflected.x + (grain - .5) * .13);
      c = base * (.24 + .3 * grain) + band * vec3(.067,.103,.128) * (.38 + .42 * sky);
      c += vec3(.45,.53,.58) * powP(dot(reflected,normalize(vec3(-.4,.72,.85))),18.) * (.6 + grain * .44);
      c += vec3(.59,.65,.66) * powP(dot(reflected,normalize(vec3(.68,.38,.7))),80.) * .29;
      c += warm * spec * 1.58 + vec3(.15,.093,.041) * max(direct,0.);
    } else {
      c += warm * spec * (leg ? .86 : .40) + skySpec * (leg ? .7 : 1.);
      c += warm * (.28 + edge * .9) * powP(sat(direct), 5.);
      if (abdomen) {
        float ridge = sin(uv.y * 173. + 1.7 * sin(uv.x * 51.) + grain * 2.);
        c += .024 * ridge * (1. - smoothstep(.1, .7, fwidth(uv.y) * 40.));
        c += warm * smoothstep(.93,.98,uv.y) * (.085 + .16 * sat(direct));
        // Thin amber plates transmit more backlight near their sides.
        c.rg += vec2(.25,.086) * base.r * edge * sat(.9 + direct);
      }
    }
  }
  if (leg) {
    coat = mix(coat,1.,.48);
    c += vec3(.086,.069,.048) * sky + warm * .15 * edge * max(0.,direct);
  }
  c *= mix(vec3(.84,.86,.92),vec3(1.1,1.05,.95),max(0.,direct));
  c *= coat;
  c += vec3(.016,.012,.009);
  #if defined(USE_INSTANCING) && !defined(BURST)
    c *= (.75 + .50 * phase) * (.59 + .41 * smoothstep(-12.,-6.,point.z));
    c.b += phase * .021;
  #endif
  if (paint>.5) {
    if (point.z< -6.65) discard;
    c*=.29+.71*smoothstep(-5.,.1,point.z);
  }
    if (paint > .5 && local.z > 1.15 && (thorax || hair)) {
      vec2 dotAt = (local.xy - vec2((phase-.5)*.67,2.35 + .36*phase))*vec2(1.21+.19*phase,1.18);
      dotAt.x += .077*sin(dotAt.y*7.41+phase*6.);
      dotAt.y += .055*sin(dotAt.x*11.3+phase);
      float dried = 1. - smoothstep(.958,1.08,length(dotAt) + .23 * (grain - .45));
      vec3 pigment = paint < 1.5 ? vec3(1.,.238,.125) : vec3(.186,.792,.986);
      c = mix(c,pigment * smoothstep(-6.7,-2.1,point.z)*(.925 + .18 * sky + .23 * grain) + warm * direct * .105,dried);
    }
  gl_FragColor = vec4(c * uGain,1.);
}
`

const membrane = header + /* glsl */`
uniform sampler2D uVeins;
uniform float uTime;
void main() {
  vec2 uv = surface.xy;
  if (paint>.5 && point.z< -5.4)discard;
  bool hind = surface.z < ${Surface.Wing}.;
  vec3 text = texture2D(uVeins, vec2(uv.x,(uv.y + (hind ? 1. : 0.)) * .5)).rgb;
  vec3 n = normalize(N) * sign(N.z);
  float edge = min(uv.y,1. - uv.y);
  float f = max(.004, fwidth(uv.y));
  float line = max(text.r, 1. - smoothstep(.004, .011 + f, edge));
  float fresnel = 1. - abs(n.z);
  float direct = max(0.,dot(n,sun));
  float glint = powP(dot(normalize(sun + view),n),28.);
  float sky = powP(dot(normalize(vec3(.38,.57,1.)),n),12.);
  vec3 iridescent = .044 * sin(vec3(5.,5.75,7.) * (3.7 * n.z + .60 * uv.x + .35 * uv.y));
  vec3 film = vec3(.63,.57,.45) + iridescent + vec3(.23,.27,.32) * sky + vec3(.24,.20,.13) * direct;
  vec3 vein = mix(vec3(.129,.066,.026),vec3(.51,.32,.11),uv.x + direct * .31);
  vec3 c = mix(film,vein,line) + text.g * vec3(.43,.33,.19) + warm * glint * .58;
  c += (text.b - .5) * .16;
  float a = .217 + .18 * fresnel + sky * .19 + glint * .375 + .08 * (1. - uv.x);
  a = mix(a, .96, line) * (hind ? .73 : 1.);
  #ifdef SHUTTER
    // Each membrane contributes only its fraction of the exposure. Keep
    // the costa visible against the sky without clipping to white.
    float reversal = abs(sin(phase));
    float flash = .97 + .34*cos(phase-uTime*1445.13);
    c = mix(c*.705, vec3(.911,.805,.575), .152*reversal);
    a = (a*2.12+.226)*flash/float(SHUTTER);
    gl_FragColor = vec4(clamp(c,vec3(.08),vec3(1.,.91,.78)),a);
  #else
  #if defined(USE_INSTANCING) && !defined(BURST)
    c *= (.83 + phase * .25);
  #endif
  c += uFlight * (.32 + .16 * sky) * warm * (1. - .77 * line);
  a *= 1. - uFlight * (abs(phase) > .01 ? .77 : .16);
  gl_FragColor = vec4(c * uGain, clamp(a,0.,1.));
  #endif
}
`

export function workerLight(veins: Texture) {
  const uniforms = {
    uTime: { value: 0 }, uFlight: { value: 0 }, uExposure: { value: 0 }, uWalk: { value: 0 }, uRock: { value: 0 },
    uDancer: { value: new Vector2(1000,1000) }, uGain: { value: 1 }, uOpen: { value: 0 }, uVeins: { value: veins },
  }
  const body = new ShaderMaterial({ vertexShader, fragmentShader: shell, side: DoubleSide, uniforms })
  const wing = new ShaderMaterial({ vertexShader, fragmentShader: membrane, transparent: true, depthWrite: false, side: DoubleSide, uniforms })
  wing.forceSinglePass = true
  return { body, wing, uniforms, dispose() { body.dispose(); wing.dispose() } }
}
