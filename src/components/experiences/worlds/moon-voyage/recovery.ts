/** Recovery details attached to Columbia and the two time-scales of
 * splashdown. The spray uses seconds after impact. The bags use the
 * later, accelerated mission clock. */
import * as T from 'three'
import { cloud3 } from './fire'
import { Kit, looks, put, type Look } from './kit'
import { dice, ease, vec } from './math'

const fabric: Look = [.81, .799, .738, .02, .79, .043]
const belt: Look = [.342, .277, .204, .03, .77, .01]

export function uprightingBags(mat: T.Material) {
  const cluster = new T.Group()
  const k = new Kit()
  const radius = .773
  k.add(fabric, new T.SphereGeometry(radius, 36, 22), put(0, .78, 0))
  for (const a of [0, Math.PI / 3, 2 * Math.PI / 3]) {
    k.add(belt, new T.TorusGeometry(radius, .009, 5, 36), put(0, .78, 0, 0, a))
  }
  k.add(belt, new T.TorusGeometry(radius, .008, 5, 36), put(0, .78, 0, Math.PI / 2))
  k.rod(looks.dark, vec(0, 1.553, 0), vec(0, 1.563, 0), .074, 12)
  k.rod(belt, vec(0, -.11, 0), vec(0, .11, 0), .111, 12)
  const bag = k.geometry()
  const bags = [0, 1, 2].map(i => {
    const o = new T.Mesh(bag, mat)
    const a = i * 2 * Math.PI / 3
    o.position.set(Math.sin(a) * .612, 2.229, Math.cos(a) * .612)
    o.rotation.order = 'YXZ'
    o.rotation.y = a
    o.castShadow = o.receiveShadow = true
    cluster.add(o)
    return o
  })
  return {
    cluster,
    set(inflation: number, time: number) {
      cluster.visible = inflation > .002
      if (!cluster.visible) return
      bags.forEach((b, i) => {
        const air = ease(0, .88 + i * .059, inflation)
        b.scale.set(.054 + .98 * air, .057 + .94 * Math.sqrt(air), .062 + .938 * air)
        b.rotation.x = .53 + .052 * Math.sin(time * 1.65 + i * 1.04)
      })
    },
    dispose() { bag.dispose() },
  }
}

/** A broken sheet rolls outwards. Faster droplets thrown over it follow
 * ballistic paths. Use the same launch positions on a second viewing. */
export class Splash {
  readonly root = new T.Group()
  private time = { value: 0 }
  private sea = { value: 0 }
  private fragments: T.Mesh
  private sheet: T.Mesh
  constructor(grain: T.Texture, mobile: boolean) {
    const rand = dice(19690724)
    const n = mobile ? 950 : 2016
    const starts = new Float32Array(n * 4), speeds = new Float32Array(n * 4)
    const debris = new T.InstancedBufferGeometry()
    const plane = new T.PlaneGeometry(1, 1)
    debris.index = plane.index
    debris.setAttribute('position', plane.attributes.position)
    debris.setAttribute('uv', plane.attributes.uv)
    debris.instanceCount = n
    for (let i = 0; i < n; i++) {
      const a = rand() * 2 * Math.PI, x = Math.sin(a), z = Math.cos(a)
      const mist = rand() < .19
      const r = 1.32 + .62 * rand(), v = 2.6 + rand() * 7.1
      const spray = rand() * (.74 + .19 * Math.cos(4 * a) + .12 * Math.sin(11 * a))
      const start = rand() ** 2 * .297 + .075 * (1 - x)
      starts.set([r * x, .07, r * z, start], i * 4)
      const size = mist ? .136 + rand() * .29 : .014 + .071 * rand() ** 2
      speeds.set([x * v + .97, 2.47 + 9.6 * spray, z * v, size], i * 4)
    }
    debris.setAttribute('aStart', new T.InstancedBufferAttribute(starts, 4))
    debris.setAttribute('aSpeed', new T.InstancedBufferAttribute(speeds, 4))
    this.fragments = new T.Mesh(debris, new T.ShaderMaterial({
      uniforms: { uTime: this.time, uSea: this.sea },
      depthWrite: false, transparent: true,
      vertexShader: /* glsl */`
uniform float uTime, uSea;
attribute vec4 aStart,aSpeed;
varying vec2 vUv;
varying float vMist,vShow,vHue;
void main(){
  float age = uTime-aStart.w, t=max(0.,age);
  vMist = step(.118,aSpeed.w);
  float drag = mix(.74,2.52,vMist);
  float distance = (1.-exp(-drag*t))/drag;
  vec3 p = aStart.xyz + aSpeed.xyz*distance;
  p.y -= (9.81/drag)*(t-distance);
  vShow = step(0.,age)*smoothstep(-.13,.23,p.y)*(1.-smoothstep(.59,1.76,t));
  p.y += uSea;
  vec4 at = modelViewMatrix*vec4(p,1.);
  vec3 velocity = aSpeed.xyz*exp(-t*drag);
  velocity.y -= 9.81*distance;
  vec2 roll = (modelViewMatrix*vec4(velocity,0.)).xy;
  vec2 move = normalize(roll+vec2(.001));
  vec2 right = vec2(move.y,-move.x);
  float w = aSpeed.w*(1.+vMist*t*2.9);
  at.xy += right*position.x*w + move*position.y*(w + (1.-vMist)*length(roll)*.017);
  vHue = clamp(.78+p.y*.08, .67, 1.16);
  vUv = uv;
  gl_Position = projectionMatrix*at;
}`,
      fragmentShader: /* glsl */`
varying vec2 vUv;
varying float vMist,vShow,vHue;
void main(){
  float r = length(vUv*2.-1.);
  float opacity = mix(1.-smoothstep(.54,.97,r),exp(-r*r*5.)*.29,vMist)*vShow;
  if(opacity<.005) discard;
  gl_FragColor = vec4(vec3(.882,.952,1.08)*vHue,opacity);
}`,
    }))
    this.fragments.frustumCulled = false
    this.fragments.renderOrder = 6

    const g = new T.PlaneGeometry(1, 1, 168, 12)
    this.sheet = new T.Mesh(g, new T.ShaderMaterial({
      uniforms: { uTime: this.time, uSea: this.sea, uGrain: { value: grain } },
      transparent: true, depthWrite: false, side: T.DoubleSide,
      vertexShader: /* glsl */`
uniform float uTime,uSea;
varying vec3 vRel;
varying float vTop;
void main(){
  float a = uv.x*6.2831853, s = uv.y;
  float u = sin(a), v = cos(a);
  float lag = .068*(1.-u)+.037*cos(a*3.+1.7);
  float t = max(0.,uTime-lag);
  float h = (6.09+1.29*sin(5.*a)+.94*cos(a*8.)+.78*sin(a*23.-1.7))*t-5.87*t*t;
  float r = 1.47 + (1.-exp(-1.47*t))*(3.1+s*.91+.48*cos(a*4.));
  vTop = s;
  vRel = vec3(u*r+.78*t, max(0.,h)*s-.08, v*r);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(vRel+vec3(0.,uSea,0.),1.);
}`,
      fragmentShader: /* glsl */`
uniform float uTime;
varying vec3 vRel;
varying float vTop;
${cloud3}
void main(){
  vec3 p = vRel*vec3(1.86,.74,1.86)-vec3(0.,uTime*3.06,0.);
  float noise = puff(p)*.56+puff(p*3.2)*.31+puff(p*9.4)*.13;
  float alpha = smoothstep(.28,.61,noise-.31*vTop*vTop);
  alpha *= (1.-smoothstep(.48,1.17,uTime))*smoothstep(.0,.15,uTime);
  if(alpha<.005)discard;
  vec3 c = mix(vec3(.12,.29,.43),vec3(.91,1.,1.08),clamp(vTop*.52+noise*.87,0.,1.));
  gl_FragColor=vec4(c,alpha*.87);
}`,
    }))
    this.sheet.frustumCulled = false
    this.sheet.renderOrder = 5
    this.root.add(this.sheet, this.fragments)
  }
  set(elapsed: number, sea: number) {
    this.root.visible = elapsed > 0 && elapsed < 2.1
    this.time.value = elapsed
    this.sea.value = sea
  }
  dispose() {
    for (const o of [this.sheet, this.fragments]) {
      o.geometry.dispose()
      ;(o.material as T.Material).dispose()
    }
  }
}
