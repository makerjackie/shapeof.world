/** The entry plasma is a volume attached to the heat shield. The shell
 * is rounded at stagnation, then stripped into a wake. Colours follow
 * the crew debrief. This is a visual approximation, not flow telemetry. */
import * as T from 'three'
import { descentAt, DROGUE, ENTRY, MAINS, REEF, SM_DROP, SPLASH, UPRIGHT } from './arrival'
import { cloud3 } from './fire'
import { shipMaterial } from './kit'
import { clamp, ease, mix } from './math'

export const UNCOVER = DROGUE - 1.6

export function entryState(get: number) {
  const d = descentAt(get)
  const { height, speed } = d
  // Relative convective heating scales roughly with sqrt(density) * v^3.
  const heating = Math.exp((54 - height) / 14.6) * (speed / 8.85) ** 3
  const heat = ease(ENTRY + 12, ENTRY + 29, get) * clamp(heating * 1.27)
  const scorch = ease(ENTRY + 29, ENTRY + 310, get) ** .64
  const elapsed = get - SPLASH
  const lift = ease(ENTRY + 7, ENTRY + 53, get) * ease(ENTRY + 420, ENTRY + 320, get)
  const reef = ease(MAINS + REEF, MAINS + REEF + 3.8, get)
  const right = ease(SPLASH + 248, UPRIGHT, get)
  const deployed = ease(SPLASH + 192, UPRIGHT - 71, get)
  return { ...d, heat, scorch, elapsed, lift, reef, right, deployed,
    covered: get < UNCOVER, drogues: get >= DROGUE && get < MAINS,
    mains: get >= MAINS && get < SPLASH,
    shieldFirst: get >= SM_DROP + 52 && get < SPLASH,
    gas: mix(1, .22, ease(ENTRY + 236, ENTRY + 408, get)),
  }
}

/** Warm and streak the exposed shield and burn the thin tape on the sides.
 * Keep the hatch and windows distinct after the mirror finish is gone. */
export function recoverySkin(grain: T.Texture) {
  const material = shipMaterial(grain)
  const on = material.onBeforeCompile
  const heat = { value: 0 }, burnt = { value: 0 }
  material.customProgramCacheKey = () => 'columbia-entry'
  material.onBeforeCompile = (s, renderer) => {
    on.call(material, s, renderer)
    s.uniforms.uFlux = heat
    s.uniforms.uSpent = burnt
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uFlux, uSpent;')
      .replace('float roughnessFactor = vSkin.y;', /* glsl */`
        vec2 around = vOwn.xz/max(.02,length(vOwn.xz));
        vec2 strip = around*.031 + vOwn.y*vec2(.0044,.0077);
        vec3 warn = textureLod(uScuff,strip,0.).rgb;
        vec3 short_ = textureLod(uScuff,vOwn.xy*.061 + vOwn.z*.051,0.).rgb;
        vec3 long_ = textureLod(uScuff,around*.151 + vOwn.y*vec2(.0024,.0057),0.).rgb;
        float dark = smoothstep(.06,.81,.39*warn.x+.34*short_.x+.16*long_.r+.22 - .107*vOwn.y);
        dark = mix(.49+.22*short_.r + .21*(textureLod(uScuff,vOwn.xz * .071,0.).y-.5),dark,smoothstep(.02,.52,vOwn.y));
        float shield = 1.-smoothstep(.1,.41,vOwn.y);
        float protect = smoothstep(.06,.34,diffuseColor.r);
        vec3 ash = vec3(.022,.016,.014) + vec3(.146,.091,.051)*(1.-dark)*(.5+.81*short_.y);
        float charred = uSpent * max(shield, protect * mix(.76,1.,dark));
        diffuseColor.rgb = mix(diffuseColor.rgb,ash*(1.-shield*.63),charred);
        float roughnessFactor = mix(vSkin.y,.65+.24*warn.b,charred);`)
      .replace('float metalnessFactor = vSkin.x;', 'float metalnessFactor = mix(vSkin.x,.12,charred);')
      .replace('#include <opaque_fragment>', /* glsl */`
        float leading = 1.-smoothstep(-.12,.68,vOwn.y);
        float glow = uFlux * (leading * (.91+short_.r*.33) + exp(-max(0.,vOwn.y)*1.6)*.33);
        outgoingLight += vec3(1.,.283,.042)*glow;
        #include <opaque_fragment>`)
  }
  return { material, heat, burnt }
}

const plasma = (samples: number) => /* glsl */`
precision highp float;
uniform float uTime, uFlux, uSlip, uGas;
uniform mat4 modelViewMatrix, projectionMatrix;
varying vec3 vBack, vEye;
${cloud3}
float sq(float t){return t*t;}
void main(){
  vec3 ray = normalize(vBack-vEye);
  vec3 inv = 1./(ray+vec3(1e-8));
  vec3 a = (vec3(-6.,-.96,-6.)-vEye)*inv;
  vec3 b = (vec3(6.,18.,6.)-vEye)*inv;
  vec3 lo = min(a,b);
  float start = max(0.,max(lo.x,max(lo.y,lo.z)));
  float end = length(vBack-vEye);
  if(start>=end)discard;
  const int STEPS = ${samples};
  float width = (end-start)/float(STEPS);
  float jitter = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  vec3 radiance = vec3(0.);
  float first = -1., blockage = 1.;
  for(int i=0;i<STEPS;i++){
    float t = start + width*(float(i)+.5+(jitter-.5)*.52);
    vec3 p = vEye+ray*t;
    float y = p.y, body = length(p.xz);
    // The opaque shield and the cabin block the luminous far side.
    float shell = min(1.948,2.12-.53*y);
    if(y>-.28+.101*body*body && y<3.11 && body<shell-.028){
      blockage = .28 + .17*exp(-max(y,0.)*.56);
      break;
    }
    float w = max(y,0.);
    p.x -= w*uSlip;
    float r = length(p.xz);
    if(y<-.9 || r>4.2+.42*w)continue;
    float growth = smoothstep(-.16,4.6,y);
    float time = uTime * (8.+6.*uGas);
    vec3 uv = vec3(p.xz*.92,(y-time)*.44);
    float n = puff(uv);
    float vort = puff(uv*2.7+vec3(.4,1.,-.48)*n+uTime*.62);
    float f = n*.58 + vort*.29 + puff(uv*7.3+n)*.13 - .5;
    float bend = smoothstep(.08,3.,y);
    float curve = -.53+.143*r*r;
    float edge = 2.04 + w*.093 + growth*.09 + f*(.038+2.2*growth);
    float depth = max(curve-y,r-edge);
    float grain = .74+.33*n+.26*vort;
    float front = exp(-sq((depth+.018)/(.115+.029*w)));
    float tail = exp(-sq((r-edge+.04)/(.137+growth*.32)));
    float into = smoothstep(-.19,.17,y-curve);
    float glow = front*exp(-w*.86) + tail*into*.71*exp(-w*.13);
    float trail = smoothstep(-.14,.6,y)*exp(-w*.18)*exp(-sq((r-edge+.24)/.78));
    vec3 flow = vec3(p.xz*8.2,(y-time)*.84);
    float filaments = puff(flow + f*vec3(4.35,-3.3,1.28));
    filaments = smoothstep(.2,.81, .67*filaments+.33*puff(flow*2.8+vort));
    glow *= grain * (.61+.89*filaments) * (1.+bend*(f*2.61+filaments-.51));
    glow += trail*(.12+.88*filaments*filaments);
    glow *= 1.-smoothstep(8.,17.8,y);
    if(glow<.002)continue;
    if(first<0.)first=t;
    float blue = smoothstep(-.065,.175,depth+.13*f) * (1.-smoothstep(1.,10.,y));
    vec3 hot = mix(vec3(1.,.115,.015),vec3(1.,.63,.23),.071+.77*grain*front*exp(-w*.87));
    vec3 tint = mix(hot,mix(vec3(.12,.13,1.),vec3(.28,.85,1.),vort),blue);
    tint = mix(tint,vec3(1.,.065,.009),.41*growth);
    radiance += tint * max(0.,glow) * width;
  }
  if(first<0.)discard;
  vec4 clip = projectionMatrix*modelViewMatrix*vec4(vEye+ray*first,1.);
  gl_FragDepth = .5+.5*clip.z/clip.w;
  gl_FragColor = vec4(radiance * (uFlux*.76*blockage),1.);
}`

export function ionSheath(grain: T.Texture, mobile: boolean) {
  const geometry = new T.BoxGeometry(12, 18.96, 12)
  geometry.translate(0, 8.52, 0)
  const material = new T.ShaderMaterial({
    transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.BackSide,
    uniforms: {
      uTime: { value: 0 }, uFlux: { value: 0 }, uGrain: { value: grain }, uGas: { value: 1 }, uSlip: { value: 0 },
    },
    vertexShader: /* glsl */`
varying vec3 vEye, vBack;
void main(){
  vEye = inverse(modelViewMatrix)[3].xyz;
  vBack = position;
  gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
}`,
    fragmentShader: plasma(mobile ? 24 : 40),
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.renderOrder = 4
  return mesh
}
