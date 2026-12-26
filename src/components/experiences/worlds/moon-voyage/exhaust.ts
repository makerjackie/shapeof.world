/** Exhaust at LC-39A. A continuous world-space cloud leaves both sides of
 * the trench. Its age, turbulent displacement and lighting depend only on
 * the launch clock, so seeking and a second camera see the same cloud. */
import * as T from 'three'
import { cloud3 } from './fire'
import { ease, vec } from './math'
import { Fill } from './stage'

const density = /* glsl */`
uniform float uAge, uFront, uPower, uDraft;
uniform vec3 uSun;

float octave(vec3 point) {
  return puff(point) * .56 + puff(point.yzx * 2.11 + 11.) * .28
       + puff(point.zxy * 4.51 + 31.) * .16;
}

// The deflector splits the exhaust into two slowing wall jets. Wind bends
// their edges in the same world direction. One outlet is sheltered by the
// tower. Its slower bank lifts, while the windward jet spreads at ground level.
float cloud(vec3 p, out float heat, out float altitude, bool detailed) {
  heat = 0.; altitude = 0.;
  float h = p.y + 14.55;
  if (h < 0.) return 0.;
  float z = abs(p.z), arm = smoothstep(-14.,14.,p.z);
  float lee = 1.-arm;
  float down = max(0., z-12.);
  float spread = 1.-exp(-down*.031);
  float end = down-uFront*mix(.81,1.03,arm);
  float front = smoothstep(-89.,-6.,end);
  float settling = smoothstep(13.,24.,uAge);
  float rising = smoothstep(3.,14.8,uAge) * smoothstep(22.,139.,down);
  float age = min(1.,.43+uAge*.4);
  float growth = smoothstep(.35,5.2,uAge);
  // Width grows both with entrainment and with the age of the front.
  float radius = (9.8 + .095*down + spread*12.7 + uDraft*8.5 + front*7.)*age;
  float tall = (.54+.10*spread+.09*front+.12*lee)*radius*(.45+.55*growth) + rising*(14.+10.*lee);
  float swirl = sin(.033*z + 2.1*arm - uAge*.44);
  float wind = spread*(.061*down + 6.1*swirl + 3.*uDraft) + h*.132 + rising*8.;
  float x = p.x-wind;
  float lift = settling*(4.+.081*down)*(1.-front*.74) + rising*(8.+8.*lee);
  float offset = h-5.3-.33*tall-lift-spread*growth*(lee*4.8 + 4.5*swirl);
  float cap = max(0.,end);
  float edge = length(vec3(x/radius,offset/tall,cap/radius)) + max(0.,14.-z)*.052;
  float deck = length(vec3(p.x*.91,p.y*1.2+2.-lift,p.z*.64))/(16.+uDraft*17.);
  // A thin spray hugs the apron, then rolls over the faster moving front.
  float roll = length(vec3((x+.25*radius)/(1.42*radius),
    (h-3.1-lift*.32)/(.34*radius),cap/(radius*1.5))) + max(0.,16.-z)*.065;
  if (min(min(edge,deck),roll) > 1.55) return 0.;

  // d(travel)/dz increases with distance, so a moving feature slows as
  // it leaves the narrow channel. Separate turbulent phases for each bank.
  float travel = down*(.047+down*.00011) - uAge*mix(1.36,1.65,arm);
  vec3 uv = vec3(x*.049,offset*.054-uAge*.29,travel+arm*13.);
  vec3 large = vec3(puff(uv.yzx*.57),puff(uv*.62+6.),puff(uv.zxy*.54-3.))-.5;
  // Rotate the small scales round each rising billow, leaving the broad
  // advection intact. A single global shear produces parallel striations.
  uv.xy += vec2(-large.y,large.x)*2.1;
  uv.z += large.z*1.33;
  uv = mat3(.8,.0,.6,-.48,.6,.64,-.36,-.8,.48)*uv;
  float whorl = (detailed ? octave(uv) : puff(uv))-.48;
  float tuft = detailed ? puff(uv*8.4+uAge*.39)-.5 : 0.;
  float erosion = whorl*1.22+large.y*.77+large.x*.36+tuft*.24;
  float trench = smoothstep(.16,.79,1.22-edge+erosion);
  float spray = smoothstep(.24,.76,1.22-roll+erosion*.96)*.62;
  float steam = smoothstep(.11,.93,1.12-deck+erosion*.76)*.77;
  steam *= 1.-.72*smoothstep(5.,11.,uAge)*smoothstep(1.,16.,p.y);
  float amount = max(trench,max(steam,spray));
  if(amount<.001) return 0.;
  altitude = clamp(.55+.54*offset/tall + .37*erosion,0.,1.);
  float radiance = exp(-down*.017-abs(x)*.034-h*.061);
  heat = uPower*radiance*(1.04+.46*whorl+.25*large.z);
  float diffuse = 1. - settling*(.39 + .46*(1.-spread));
  return amount*diffuse*(.127+.136*whorl+.031*tuft)*(1.-smoothstep(127.,156.,h));
}
`

const integrate = /* glsl */`
varying vec2 vUv;
uniform mat4 uRays;
uniform vec3 uObserver;
uniform sampler2D uDepth;
uniform float uFade;

// Fine particles are much easier to see at grazing angles than head-on.
// March just the narrow volume round the tank, clipping against the actual
// depth of the shell, tower, handrails and larger pieces of falling ice.
uniform vec2 uTank;
vec4 powder(vec3 ray, vec3 inv, float far, float noise) {
  float seconds = uAge-6.17;
  float release = smoothstep(-.36,.87,seconds)*(1.-smoothstep(3.9,7.78,seconds));
  if(release < .002) return vec4(0.);
  vec3 eye = uObserver-vec3(uTank,0.);
  vec3 a = (vec3(-9.,4.,-9.)-eye)*inv;
  vec3 b = (vec3( 9.,65.,9.)-eye)*inv;
  vec3 entry = min(a,b), leave = max(a,b);
  float lo = max(0.,max(max(entry.x,entry.y),entry.z));
  float hi = min(far,min(min(leave.x,leave.y),leave.z));
  if(hi<=lo) return vec4(0.);
  const int STEPS = 20;
  float stride = (hi-lo)/float(STEPS), trans = 1.;
  vec3 lit = vec3(0.);
  for(int i=0;i<STEPS;++i) {
    vec3 p = eye+ray*(lo+stride*(float(i)+.27+.46*noise));
    float R = length(p.xz);
    if(R>8.68 || R<4.84) continue;
    float upper = step(43.,p.y);
    float low = 39.2 + upper*24. - p.y;
    float drop = max(0.,low-7.);
    float lag = sqrt(drop/5.8);
    float front = smoothstep(-.23,.68,seconds-lag);
    if(front<=.001) continue;
    vec3 q = p*vec3(1.14,.31,1.14)+vec3(.52,3.71,-.18)*seconds;
    float clump = puff(q.yzx*.31+4.);
    q += vec3(puff(q*.43),clump,puff(q.zxy*.39-13.)) * 1.83;
    float streak = octave(q);
    float r = R-5.04-lag*.41;
    float w = .31+.059*max(low,0.)+clump*.81;
    float cloud = (1.-smoothstep(.15,1.,abs(r)/w))*smoothstep(.34,.73,.6*streak+.4*clump);
    cloud *= smoothstep(-1.3,1.8,low)*(1.-smoothstep(12.,33.,low))*(1.-.73*upper);
    float alpha = 1.-exp(-cloud*front*release*stride*.58);
    float sunlight = smoothstep(-.23,.42,dot(p.xz/R,uSun.xz));
    vec3 c = mix(vec3(.44,.59,.78),vec3(1.61,1.58,1.49),sunlight);
    c += vec3(.56,.21,.046)*exp(-p.y*.12);
    lit += c*alpha*trans;
    trans *= 1.-alpha;
  }
  return vec4(lit,1.-trans);
}

void main(){
  // In homogeneous coordinates the deck and the sky unproject with the
  // same inverse matrix, including a user's off-centre lens and magnification.
  float depth = texture2D(uDepth,vUv).x;
  vec4 end = uRays * vec4(vUv*2.-1.,depth*2.-1.,1.);
  vec3 ray = end.xyz/end.w-uObserver;
  float far = length(ray);
  ray /= max(.001,far);
  vec3 inv = 1./(ray+vec3(1e-7));
  vec3 lo = (vec3(-117.,-14.55,-uFront-84.)-uObserver)*inv;
  vec3 hi = (vec3(156.,145.,uFront+97.)-uObserver)*inv;
  vec3 front = min(lo,hi), back = max(lo,hi);
  float enter = max(0.,max(max(front.x,front.y),front.z));
  float leave = min(far,min(min(back.x,back.y),back.z));
  gl_FragColor = vec4(0.);
  if(leave <= enter) return;
  // At the bell camera the trench is faded to less than 2%, behind
  // the five full-detail jets. Keep full samples for opaque billows and
  // the separate frost field, but spend less on that barely visible veil.
  int samples = int(.5+float(SAMPLES)*mix(.22,1.,smoothstep(.005,.15,uFade)));
  float stride = (leave-enter)/float(samples);
  float noise = textureLod(uGrain,gl_FragCoord.xy/256.,0.).b;
  float t = enter;
  vec3 light = vec3(0.);
  float clear = 1.;
  for(int i=0;i<samples;i++,t+=stride){
    float jitter = .26+.48*fract(noise + float(i)*.618034);
    vec3 p = uObserver+ray*(t+stride*jitter);
    float fire, altitude;
    float extinction = cloud(p,fire,altitude,true);
    if(extinction<.0004) continue;
    float clearStep = exp(-extinction*stride);
    float ignoredA, ignoredB;
    // Two unequal intervals towards the Sun: dense folds cast shorter,
    // cooler shadows while the dirty lower layer absorbs blue light.
    float nearSun = cloud(p+uSun*5.8,ignoredA,ignoredB,false);
    float farSun = cloud(p+uSun*18.4,ignoredA,ignoredB,false);
    float direct = exp(-nearSun*12.8-farSun*23.4)*(.12+.88*altitude);
    float sky = (.077+.33*altitude)*(1.-.56*smoothstep(.026,.142,extinction));
    float dirt = (1.-smoothstep(1.,42.,p.y)) * (.36+.5*smoothstep(31.,123.,abs(p.z)));
    vec3 tint = mix(vec3(1.,.972,.92),vec3(.89,.63,.41),dirt);
    vec3 scatter = tint*(vec3(.328,.401,.535)*sky+vec3(1.72,1.54,1.38)*direct);
    // Reflected fire is warm further from the channel and white at its lips.
    vec3 amber = mix(vec3(1.,.196,.019),vec3(1.,.61,.127),smoothstep(.13,.56,fire));
    scatter += amber*fire*(3.6+9.*fire);
    light += clear*(1.-clearStep)*scatter;
    clear *= clearStep;
    if(clear<.018) break;
  }
  vec4 veil = powder(ray,inv,far,noise);
  gl_FragColor = vec4(light,1.-clear)*uFade + veil*(1.-(1.-clear)*uFade);
}`

/** Depth-aware upsampling preserves narrow launch tower members and the
 * silhouettes of the five bells in front of the low-resolution vapour. */
const merge = /* glsl */`
uniform sampler2D uBase, uDepth, uCloud;
uniform vec2 uGrid;
varying vec2 vUv;
void main(){
  vec2 pixel = uGrid*vUv-.5;
  vec2 centre = floor(pixel+.5);
  vec2 at = (centre+.5)/uGrid, s = pixel-centre;
  float depth = texture2D(uDepth,vUv).x;
  float weight = .00001;
  vec4 air = vec4(0.);
  for(int i=0;i<9;i++){
    vec2 cell = vec2(mod(float(i),3.),float(i/3))-1.;
    vec2 q = at+cell/uGrid;
    vec2 kernel = max(vec2(0.),1.84-abs(s-cell));
    kernel *= kernel;
    float dz = abs(texture2D(uDepth,q).x-depth);
    float w = kernel.x*kernel.y/(1.+dz*8100.);
    air += w*texture2D(uCloud,q);
    weight += w;
  }
  air /= weight;
  gl_FragColor = vec4(texture2D(uBase,vUv).rgb*(1.-air.a)+air.rgb,1.);
}`

const buffer = () => new T.WebGLRenderTarget(2, 2, {
  type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter,
})

export class Exhaust {
  private mist = buffer()
  private composite = buffer()
  private march: Fill
  private join: Fill
  private grid = new T.Vector2()

  constructor(grain: T.Texture, sun: T.Vector3, private light: boolean) {
    const source = '#define SAMPLES ' + (light ? 41 : 65) + '\n' + cloud3 + density + integrate
    this.march = new Fill(source, {
      uGrain: { value: grain }, uAge: { value: 0 }, uDraft: { value: 0 }, uPower: { value: 0 },
      uTank: { value: new T.Vector2() }, uFront: { value: 0 }, uSun: { value: sun }, uFade: { value: 0 },
      uDepth: { value: null }, uRays: { value: new T.Matrix4() }, uObserver: { value: vec() },
    })
    this.join = new Fill(merge, {
      uBase: { value: null }, uDepth: { value: null }, uCloud: { value: this.mist.texture }, uGrid: { value: this.grid },
    })
  }

  draw(gl: T.WebGLRenderer, scene: T.WebGLRenderTarget, camera: T.PerspectiveCamera, time: number, height: number, thrust: number, tank: number) {
    const age = Math.max(0, time + 6.17)
    const { width, height: rows } = scene
    // A compile alone does not allocate the half-float surfaces or finish a
    // Metal render pipeline. Submit one transparent pass on the pad, before
    // the first ignition, and use the unmodified scene until the plume arrives.
    if (!scene.depthTexture || (!age && this.composite.width === width && this.composite.height === rows)) return scene
    const ratio = Math.min(.72, Math.sqrt((this.light ? 142000 : 306000) / (width * rows)))
    this.grid.set(Math.max(2, Math.ceil(width * ratio)), Math.max(2, Math.ceil(rows * ratio)))
    this.mist.setSize(this.grid.x, this.grid.y)
    this.composite.setSize(width, rows)
    const u = this.march.material.uniforms
    u.uObserver.value.copy(camera.position)
    u.uRays.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse)
    u.uDepth.value = scene.depthTexture
    u.uAge.value = age
    u.uTank.value.set(tank, height)
    u.uFront.value = 225 * (1 - Math.exp(-age * .37))
    u.uDraft.value = ease(1.8, 14, age)
    u.uPower.value = thrust * ease(185, 64, height) * (1 + .045 * Math.cos(time * 35))
    // A deck camera can be almost inside the mist. Keep that camera clear
    // without thinning the same cloud when looking down from the tower.
    const eye = camera.position
    const clearance = Math.max(ease(20, 103, Math.hypot(eye.x, eye.z)), ease(5, 47, eye.y))
    u.uFade.value = ease(0, 1.5, age) * (.018 + .982 * clearance)
    gl.setRenderTarget(this.mist)
    this.march.draw(gl)
    this.join.material.uniforms.uDepth.value = scene.depthTexture
    this.join.material.uniforms.uBase.value = scene.texture
    gl.setRenderTarget(this.composite)
    this.join.draw(gl)
    return age ? this.composite : scene
  }

  dispose() {
    this.mist.dispose()
    this.composite.dispose()
    this.march.dispose()
    this.join.dispose()
  }
}
