import { DoubleSide, ShaderMaterial, Vector2, type Texture } from 'three'
import { Surface } from './mesh'

const vertexShader = /* glsl */`
attribute vec3 tint;
attribute vec4 finish;
uniform float uTime, uWalk, uRock, uOpen;
uniform vec2 uDancer;
varying vec3 N, base, local, point;
varying vec4 surface;
varying float phase;
mat2 turn(float r) { float c = cos(r), s = sin(r); return mat2(c,s,-s,c); }
void main() {
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
    m = m * instanceMatrix;
    phase = fract(sin(float(gl_InstanceID + 2) * 23.7) * 101.19);
  #else
    phase = 0.0;
  #endif
  vec3 p = position, n = normal;
  float j = finish.w, time = uTime + phase * 12.0;
  if (j > .5) {
    float set = mod(j, 2.) * 3.14159;
    float stepTime = set + time * (uWalk > .5 ? 27. : 5.) + .25 * j;
    float weight = smoothstep(1.12, 3.0, abs(p.x)) * (.4 + .6 * smoothstep(-.3, 2., -p.z));
    p.y += weight * (.09 + uWalk * .80) * sin(stepTime);
    p.z += weight * (.05 + uWalk * .52) * max(0., cos(stepTime));
    p.x += weight * (uRock * .59 + .095 * cos(stepTime) * sign(p.x));
  } else if (j < -3.5) {
    float s = j < -4.5 ? 1. : -1.;
    vec3 root = vec3(s * 1.33, 2.48, 1.21);
    p -= root;
    mat2 spread = turn(s * (uOpen + sin(time * 2.0 + s) * .016 + uRock * .022));
    mat2 beat = turn(-.05 * sin(time * 1.43 + s) - abs(uRock) * .079);
    p.xy = spread * p.xy; n.xy = spread * n.xy;
    p.yz = beat * p.yz; n.yz = beat * n.yz;
    p += root;
  } else if (j < -1.5) {
    float s = sign(p.x);
    vec2 pivot = vec2(.4 * s,5.95);
    p.xy = pivot + turn(s * .093 * sin(time * 4.6 + j * 4.) + .065 * sin(time * 8.4 + j)) * (p.xy - pivot);
  } else if (j < -.5) {
    mat2 wag = turn(.078 * uRock + .016 * sin(time * 2.6));
    p.xy = wag * p.xy; n.xy = wag * n.xy;
    p.z -= .032 * p.y * sin(time * 3.);
  }
  #ifdef USE_INSTANCING
    mat2 shift = turn(.037*sin(.87*time) + .009*sin(time*2.11));
    p.xy = shift * p.xy; n.xy = shift * n.xy;
    p.y += .13*sin(time*1.63 + phase);
  #endif
  surface = finish;
  point = (m * vec4(p,1.)).xyz;
  #ifdef USE_INSTANCING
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
varying float phase;
uniform float uGain;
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
  #ifdef USE_INSTANCING
    c *= (.75 + .50 * phase) * (.59 + .41 * smoothstep(-12.,-6.,point.z));
    c.b += phase * .021;
  #endif
  gl_FragColor = vec4(c * uGain,1.);
}
`

const membrane = header + /* glsl */`
uniform sampler2D uVeins;
void main() {
  vec2 uv = surface.xy;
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
  #ifdef USE_INSTANCING
    c *= (.83 + phase * .25);
  #endif
  gl_FragColor = vec4(c * uGain, clamp(a,0.,1.));
}
`

export function workerLight(veins: Texture) {
  const uniforms = {
    uTime: { value: 0 }, uWalk: { value: 0 }, uRock: { value: 0 },
    uDancer: { value: new Vector2(1000,1000) }, uGain: { value: 1 }, uOpen: { value: 0 }, uVeins: { value: veins },
  }
  const body = new ShaderMaterial({ vertexShader, fragmentShader: shell, side: DoubleSide, uniforms })
  const wing = new ShaderMaterial({ vertexShader, fragmentShader: membrane, transparent: true, depthWrite: false, side: DoubleSide, uniforms })
  wing.forceSinglePass = true
  return { body, wing, uniforms, dispose() { body.dispose(); wing.dispose() } }
}
