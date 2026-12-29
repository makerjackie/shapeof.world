import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react'
import * as T from 'three'
import formUrl from './assets/triceratops-form.webp'
import skinUrl from './assets/triceratops-skin.webp'
import bodyUrl from './assets/triceratops.bin?url'
import { scaleTile } from './hide'
import { arrivals, drift, mood, weather } from './model'
import { SHADOW, SKY } from './sky'

/** Metres for one unit of the model: an adult about 8 m long. */
const SIZE = 1.8
/** Where the neck turns, where the jaw hangs, and the eyes, in the model's own units. The head points along +z. */
const NECK = new T.Vector3(0, .92, .98), EYE = new T.Vector3(.164, 1.105, 1.456), EYE_R = .046
/** From the middle of the body's origin to the middle of the head, metres. */
const HEAD_AHEAD = 1.55 * SIZE
const SHADOW_SIZE = 1536, REACH = 5.4
type Shared = Record<string, { value: unknown }> & { uSun: { value: T.Vector3 }; uLight: { value: T.Matrix4 }; uShade: { value: T.Texture | null }; uCast: { value: number }; uBelly: { value: T.Vector4 } }
/** The middle of the head sits here, metres from the visitor, and the body turns this far from facing them. */
export type Stand = { x: number; d: number; turn: number }

const BEND = /* glsl */`
uniform vec3 uNeck,uSway;uniform mat3 uHead;uniform float uJaw,uBreath;
vec3 bend(vec3 p,vec3 n,vec4 part){
  p+=n*uBreath*exp(-pow((p.z-.1)/.55,2.))*smoothstep(.35,.8,p.y)*(1.-part.x);
  vec3 h=vec3(0.,.80,1.30),q=p-h;float a=uJaw*part.y,c=cos(a),s=sin(a);p=h+vec3(q.x,q.y*c-q.z*s,q.y*s+q.z*c);
  p=mix(p,uHead*(p-uNeck)+uNeck,part.x);return p+uSway*smoothstep(.04,1.,p.y);}
`
const BODY_V = SKY + BEND + /* glsl */`
attribute vec4 part;uniform vec3 uLo,uSpan;varying vec3 vO,vN,vW;varying vec2 vT;varying vec4 vPart;
void main(){vO=uLo+position*uSpan;vN=normal;vT=uv;vPart=part;vec4 w=modelMatrix*vec4(bend(vO,normal,part),1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`
const LIT = SHADOW + /* glsl */`
uniform mat3 uHead,uModel;uniform sampler2D uScales;uniform float uWater;
vec3 turnOut(vec3 n,float k){return normalize(uModel*(n*(1.-k)+uHead*n*k));}
vec3 light(vec3 c,vec3 n,vec3 w,float open,float horn,float rough,float high){
  vec3 v=normalize(cameraPosition-w),key=uSunCol*(1.-uDark);float nl=dot(n,uSun),lit=nl>-.12?shadow(w+n*.022):0.;
  vec3 around=skyBase(normalize(vec3(n.x,max(n.y,0.)+.12,n.z)));
  vec3 L=(uAmb*(.50+.40*n.y)+around*.62+uHor*vec3(.62,.44,.26)*(.10+.34*max(0.,-n.y)))*open;
  L+=key*sat(nl*.90+.10)*lit;
  vec3 o=c*L;
  float wet=smoothstep(.35,-.1,w.y-uWater);rough=mix(rough,.20,wet);o*=mix(1.,.5,wet);
  vec3 h=normalize(v+uSun);float e=2./(rough*rough*rough*rough)-2.,f=.04+.96*pow(1.-max(dot(v,h),0.),5.);
  o+=key*pow(max(dot(n,h),0.),e)*(e+2.)*.125*f*max(nl,0.)*lit*(.45+.75*high);
  vec3 q=reflect(-v,n);float g=.035+.42*pow(1.-max(dot(n,v),0.),4.);
  o+=skyBase(normalize(vec3(q.x,max(q.y,.03),q.z)))*g*mix(.18,1.,smoothstep(-.35,.25,q.y))*open*(1.-rough*.75);
  return o;}
`
const BODY_F = SKY + LIT + /* glsl */`
varying vec3 vO,vN,vW;varying vec2 vT;varying vec4 vPart;uniform sampler2D uSkin,uForm;
vec3 lean=vec3(0.);float high=0.,tone=0.;
void scales(vec3 o,vec3 b,float k,float much){
  vec4 x=texture2D(uScales,o.zy*k),y=texture2D(uScales,o.xz*k+.37),z=texture2D(uScales,o.xy*k+.71);vec2 p=x.xy*2.-1.,q=y.xy*2.-1.,r=z.xy*2.-1.;
  lean+=much*(b.x*vec3(0.,p.y,p.x)+b.y*vec3(q.x,0.,q.y)+b.z*vec3(r.x,r.y,0.));high+=much*(b.x*x.z+b.y*y.z+b.z*z.z);tone+=much*(b.x*x.w+b.y*y.w+b.z*z.w);}
void main(){
  vec3 n=normalize(vN),e1=dFdx(vO),e2=dFdy(vO);vec2 t1=dFdx(vT),t2=dFdy(vT);
  vec3 f=texture2D(uForm,vT).rgb;vec2 m=f.xy*2.-1.;vec3 a=cross(e2,n),b=cross(n,e1),t=a*t1.x+b*t2.x,s=a*t1.y+b*t2.y;float k=inversesqrt(max(max(dot(t,t),dot(s,s)),1e-14));
  vec3 w=pow(abs(n),vec3(5.));w/=w.x+w.y+w.z;float horn=smoothstep(.3,.7,vPart.z);
  // large scales on the frill and body, fine ones round the eye and mouth
  float face=smoothstep(.30,.10,length((vO-vec3(sign(vO.x)*.15,1.02,1.56))*vec3(1.,.8,.7)));
  scales(vO,w,mix(2.1,2.1,face),.62*(1.-.55*face));scales(vO+.13,w,5.3,.38+.30*face);
  float pores=vol(vO*5.5).b;
  vec3 g=normalize(n*sqrt(max(0.,1.-dot(m,m)*.98))+(t*m.x-s*m.y)*k*1.15+lean*(1.-horn)*.85);
  vec3 skin=texture2D(uSkin,vT).rgb,c=skin*2.75*mix(vec3(1.),vec3(1.10,.97,.80),.7);
  c=mix(c,vec3(dot(c,vec3(.35,.5,.15)))*vec3(1.12,1.,.82),.30);
  c*=mix(.42,1.22,smoothstep(.12,.75,high))*(.74+.52*tone)*(.86+.28*pores);
  float along=vol(vec3(vO.x*3.,vO.y*3.,vO.z*.55)).g*.6+vol(vec3(vO.x*9.,vO.y*9.,vO.z*1.1)).r*.5;
  c=mix(c,(skin*.95+.035)*vec3(.98,.92,.80)*(.42+.85*along),horn);
  // dried river mud, up the legs and on the beak
  float mud=smoothstep(.62,.30,vO.y+(vol(vO*2.1).r-.5)*.5)*.8;c=mix(c,vec3(.115,.088,.060)*(.7+.5*pores),mud);
  vec3 N=turnOut(g,vPart.x);if(!gl_FrontFacing)N=-N;
  vec3 o=light(c,N,vW,mix(.32,1.,f.b*f.b),horn,mix(.50,.52,horn),high*(1.-horn)+horn*.35);
  // sun through the thin skin at the edge of the frill
  gl_FragColor=vec4(haze(o,vW,cameraPosition),1.);
}`
const EYE_V = SKY + BEND + /* glsl */`
attribute float side;varying vec3 vQ,vW;varying float vSide;void main(){vQ=normal;vSide=side;vec4 w=modelMatrix*vec4(bend(position,vec3(0.),vec4(1.,0.,0.,0.)),1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`
const EYE_F = SKY + LIT + /* glsl */`
varying vec3 vQ,vW;varying float vSide;uniform vec2 uGaze;uniform float uWide;
void main(){
  vec3 q=normalize(vQ),to=normalize(vec3(vSide,uGaze.y,.62+uGaze.x)),u=normalize(cross(vec3(0.,1.,0.),to)),v=cross(to,u);vec2 k=vec2(dot(q,u),dot(q,v));float front=dot(q,to),r=length(k)+step(front,0.)*2.;
  float a=atan(k.y,k.x),ray=vol(vec3(cos(a)*1.4,sin(a)*1.4,r*.35)).b,fine=vol(vec3(cos(a)*4.,sin(a)*4.,r*.6+.3)).g;
  float iris=smoothstep(.64,.60,r),pupil=smoothstep(.02,-.02,length(k*vec2(1.28,1.))-mix(.30,.22,uWide));
  vec3 c=mix(vec3(.030,.018,.012),mix(vec3(.30,.110,.020),vec3(1.05,.56,.13),smoothstep(.62,.26,r)*.75+(ray+fine-1.)*.7)*(.55+.45*smoothstep(.64,.50,r)),iris);c*=1.-.985*pupil;
  vec3 N=turnOut(q,1.),V=normalize(cameraPosition-vW);float lit=shadow(vW+N*.03),lid=smoothstep(.72,.05,q.y);
  vec3 o=c*(uAmb*.9+skyBase(normalize(vec3(N.x,abs(N.y)+.2,N.z)))*.9+uSunCol*(1.-uDark)*max(0.,dot(N,uSun))*lit*.9)*lid;
  vec3 b=reflect(-V,N);float f=.045+.7*pow(1.-max(dot(N,V),0.),5.);vec3 mirror=mix(uHor*vec3(.10,.08,.05),skyBase(normalize(vec3(b.x,max(b.y,.0)+.02,b.z))),smoothstep(-.03,.05,b.y));
  o+=mirror*f*1.5*mix(.5,1.,lid)+uSunCol*(1.-uDark)*(pow(max(dot(b,uSun),0.),900.)*9.+pow(max(dot(b,uSun),0.),90.)*.25)*max(lit,.55);
  gl_FragColor=vec4(o,1.);
}`
const LID_F = SKY + LIT + /* glsl */`
varying vec3 vQ,vW;varying float vSide;uniform float uLid;
void main(){
  vec3 q=normalize(vQ);float x=(q.z-.34)*.92,el=asin(clamp(q.y,-1.,1.)),arch=1.-pow(abs(x),2.2)*1.25;
  float top=mix(.60,-.34,uLid)*mix(arch,1.,uLid*.7),low=-.40*arch,gap=max(el-top,low-el);if(gap<0.&&q.x*vSide>.05)discard;
  float fold=.5+.5*sin(gap*46.+vol(vQ*.9).r*5.);vec4 s=texture2D(uScales,vQ.zy*.32);
  vec3 c=vec3(.150,.105,.066)*(.45+.55*fold)*(.55+.6*s.z);c=mix(vec3(.030,.018,.014),c,smoothstep(.0,.10,gap));
  vec3 n=normalize(q+vec3(0.,s.y-.5,s.x-.5)*.45+vec3(0.,(fold-.5)*.45,0.));
  gl_FragColor=vec4(light(c,turnOut(n,1.),vW,.75,0.,mix(.22,.5,smoothstep(0.,.12,gap)),s.z),1.);
}`

function readBody(buffer: ArrayBuffer) {
  const head = new DataView(buffer), points = head.getUint32(0, true), corners = head.getUint32(4, true), n = (i: number) => head.getFloat32(8 + i * 4, true)
  const lo = new T.Vector3(n(0), n(1), n(2)), span = new T.Vector3(n(3), n(4), n(5)).sub(lo), g = new T.BufferGeometry(); let from = 32
  const take = <A extends T.TypedArray>(Kind: new (b: ArrayBuffer, o: number, l: number) => A, length: number) => { const a = new Kind(buffer, from, length); from += a.byteLength; return a }
  g.setAttribute('position', new T.BufferAttribute(take(Uint16Array, points * 4), 4, true)); g.setAttribute('normal', new T.BufferAttribute(take(Int8Array, points * 4), 4, true))
  g.setAttribute('uv', new T.BufferAttribute(take(Uint16Array, points * 2), 2, true)); g.setAttribute('part', new T.BufferAttribute(take(Uint8Array, points * 4), 4, true)); g.setIndex(new T.BufferAttribute(take(Uint16Array, corners), 1))
  return { g, lo, span }
}
/** Two spheres, one for each side of the head. */
function pair(radius: number) {
  const ball = new T.SphereGeometry(1, 40, 28), a = ball.getAttribute('position'), at: number[] = [], out: number[] = [], side: number[] = [], index: number[] = []
  for (const s of [1, -1]) { const first = at.length / 3; for (let i = 0; i < a.count; i++) { at.push(EYE.x * s + a.getX(i) * radius, EYE.y + a.getY(i) * radius, EYE.z + a.getZ(i) * radius); out.push(a.getX(i), a.getY(i), a.getZ(i)); side.push(s) } for (const i of ball.index!.array) index.push(first + i) }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(out, 3)); g.setAttribute('side', new T.Float32BufferAttribute(side, 1)); g.setIndex(index); ball.dispose()
  return g
}

/** One triceratops, close enough to see it blink. `shared` holds the light of the place; `shown` says whether it is still there. */
export function Triceratops({ shared, minutes, at, ground, still, shown }: { shared: Shared; minutes: MutableRefObject<number>; at: Stand; ground: number; still: boolean; shown: () => boolean }) {
  const raw = useLoader(T.FileLoader, bodyUrl, l => { l.setResponseType('arraybuffer') }) as ArrayBuffer, [skin, form] = useLoader(T.TextureLoader, [skinUrl, formUrl]), { gl } = useThree(), group = useRef<T.Group>(null)
  const kit = useMemo(() => {
    for (const map of [skin, form]) { map.flipY = false; map.anisotropy = 8; map.colorSpace = map === skin ? T.SRGBColorSpace : T.NoColorSpace; map.needsUpdate = true }
    const { g, lo, span } = readBody(raw), eyes = pair(EYE_R), lids = pair(EYE_R * 1.085), depth = new T.DepthTexture(SHADOW_SIZE, SHADOW_SIZE), target = new T.WebGLRenderTarget(SHADOW_SIZE, SHADOW_SIZE, { depthTexture: depth, generateMipmaps: false })
    const own = { uLo: { value: lo }, uSpan: { value: span }, uNeck: { value: NECK }, uSway: { value: new T.Vector3() }, uHead: { value: new T.Matrix3() }, uModel: { value: new T.Matrix3() }, uScales: { value: scaleTile() }, uSkin: { value: skin }, uForm: { value: form }, uJaw: { value: 0 }, uBreath: { value: 0 }, uWater: { value: -9 }, uGaze: { value: new T.Vector2() }, uWide: { value: 0 }, uLid: { value: .2 } }
    const mat = (vertexShader: string, fragmentShader: string) => new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...shared, ...own }, side: T.DoubleSide })
    const caster = new T.Mesh(g, mat(BODY_V, 'void main(){gl_FragColor=vec4(1.);}')), stage = new T.Scene(), lamp = new T.OrthographicCamera(-REACH, REACH, REACH, -REACH, 1, 34)
    caster.frustumCulled = false; caster.matrixAutoUpdate = false; caster.matrixWorldAutoUpdate = false; stage.add(caster)
    return { g, eyes, lids, own, depth, target, caster, stage, lamp, body: mat(BODY_V, BODY_F), eye: mat(EYE_V, EYE_F), lid: mat(EYE_V, LID_F), clock: 0, now: mood(minutes.current), fresh: true, spin: new T.Euler(0, 0, 0, 'YXZ'), turn: new T.Matrix4() }
  }, [raw, skin, form, shared, minutes])
  useEffect(() => () => { shared.uCast.value = 0; shared.uShade.value = null; for (const x of [kit.g, kit.eyes, kit.lids, kit.body, kit.eye, kit.lid, kit.target, kit.own.uScales.value, kit.caster.material as T.Material]) x.dispose() }, [kit, shared])
  const surge = useMemo(() => arrivals('tanis').find(a => a.id === 'surge')!.at, [])
  useFrame((_, step) => {
    const body = group.current; if (!body) return
    const { own, now, spin } = kit, m = minutes.current, gone = drift(m - surge), here = shown() && gone < 1
    body.visible = here; shared.uCast.value = here ? 1 : 0; if (!here) { kit.fresh = true; return }
    const delta = Math.min(step, .05), want = mood(m), w = weather('tanis', Math.max(0, m)), t = still ? 0 : kit.clock += delta, turn = at.turn * Math.PI / 180, back = turn + Math.PI
    for (const k of Object.keys(now) as (keyof typeof now)[]) now[k] = kit.fresh || still ? want[k] : T.MathUtils.damp(now[k], want[k], k === 'lid' ? 11 : 4.2, delta)
    kit.fresh = false
    // Feet stay where they are while it can stand; once the water carries it, it goes with the water.
    const float = Math.max(0, w.water - ground - 1.35), swim = T.MathUtils.clamp(float, 0, 1), shake = still ? 0 : w.shake, idle = .35 + .65 * now.calm
    spin.set(-(now.lift + idle * .020 * Math.sin(t * .47) + shake * .03 * Math.sin(t * 19)), now.turn + idle * .035 * Math.sin(t * .29 + 1) + shake * .02 * Math.sin(t * 15), now.roll + idle * .012 * Math.sin(t * .37) + shake * .03 * Math.sin(t * 13 + 2) + swim * .02 * Math.sin(t * 1.1))
    own.uHead.value.setFromMatrix4(kit.turn.makeRotationFromEuler(spin))
    own.uJaw.value = now.jaw + now.calm * .022 * Math.max(0, Math.sin(t * 2.7)) * Math.min(1, Math.max(0, Math.sin(t * .33) * 3)) // chews for a while, then stops for a while
    own.uBreath.value = still ? 0 : .010 * Math.sin(t * (1.1 + 1.5 * (1 - now.calm)))
    own.uSway.value.set(shake * .030 * Math.sin(t * 17), shake * .010 * Math.sin(t * 23 + 1), -now.lean + shake * .024 * Math.sin(t * 13 + 2))
    const blink = still ? 0 : Math.max(0, 1 - Math.abs((t + 1.3) % (3.9 + 2 * now.calm) - .13) / .13)
    own.uLid.value = Math.max(now.lid, blink); own.uWide.value = 1 - Math.min(1, now.lid * 3); own.uGaze.value.set(now.gaze + idle * .05 * Math.sin(Math.floor(t * .7) * 2.3), .03 * Math.sin(Math.floor(t * .5) * 1.7) + now.lift * .4); own.uWater.value = w.water > .05 ? w.water : -9
    const hx = at.x + gone * 17, hz = -at.d - gone * 32
    body.position.set(hx + Math.sin(back) * HEAD_AHEAD, ground + float + swim * .10 * Math.sin(t * 1.3), hz + Math.cos(back) * HEAD_AHEAD)
    body.rotation.set(swim * -.10 + swim * .03 * Math.sin(t * 1.3 + .8), turn + gone * .9, swim * .05 * Math.sin(t * .9)); body.updateMatrixWorld(true); own.uModel.value.setFromMatrix4(body.matrixWorld)
    // one shadow map from the sun: horns on the face, the frill on the neck, all of it on the ground
    const { lamp, caster } = kit, sun = shared.uSun.value, cx = hx + Math.sin(back) * 2, cz = hz + Math.cos(back) * 2
    lamp.position.set(cx, ground + 1.3, cz).addScaledVector(sun, 9); lamp.lookAt(cx, ground + 1.3, cz); lamp.updateMatrixWorld(true)
    shared.uLight.value.multiplyMatrices(lamp.projectionMatrix, lamp.matrixWorldInverse); shared.uShade.value = kit.depth; shared.uBelly.value.set(hx + Math.sin(back) * 1.2, hz + Math.cos(back) * 1.2, Math.sin(back) * 3.4, Math.cos(back) * 3.4)
    caster.matrixWorld.copy(body.children[0].matrixWorld); const before = gl.getRenderTarget(); gl.setRenderTarget(kit.target); gl.clear(); gl.render(kit.stage, lamp); gl.setRenderTarget(before)
  }, -2.5)
  return <group ref={group}>{([['g', 'body'], ['eyes', 'eye'], ['lids', 'lid']] as const).map(([shape, look]) => <mesh key={look} geometry={kit[shape]} material={kit[look]} scale={SIZE} frustumCulled={false} />)}</group>
}
