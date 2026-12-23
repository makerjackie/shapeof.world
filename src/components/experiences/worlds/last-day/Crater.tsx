import { Html } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef, useState, type MutableRefObject } from 'react'
import * as T from 'three'
import { COMMON } from './glsl'
import { ground, holeRadius, layers, ROCK, smooth } from './model'
import { noiseVolume, random } from './noise'
import { isUpright, Rig, type Pose } from './Rig'

/** One unit is 10 km, the same up and across. The block is a slice through the middle of the crater. */
const WIDE = 14, DEEP = 4.7, N = 256
const HEIGHT = /* glsl */`
uniform sampler2D uCurve;uniform float uTime,uBusy,uRim;
vec4 row(float r,float k){return texture2D(uCurve,vec2(clamp(r/14.5,0.,1.)*${((N - 1) / N).toFixed(6)}+${(.5 / N).toFixed(6)},k));}
float crag(vec2 p){ // p in 10 km; rough ground where rock has moved
  float r=length(p);float inside=smoothstep(uRim*1.35,uRim*.7,r);
  float n=(vol(vec3(p*.13,.2)).r-.5)*1.5+(vol(vec3(p*.41,.6)).b-.6)*.62+(vol(vec3(p*1.0,.1)).b-.6)*.10;
  return n*(.025+inside*(.13+.24*uBusy));
}
`
const LAND_V = COMMON + HEIGHT + /* glsl */`
varying vec3 vW,vN;varying float vR;
float lift(vec2 p){return row(length(p),.25).r+crag(p);}
void main(){
  vec2 p=position.xz;float e=.05;float h=lift(p);
  vN=normalize(vec3(h-lift(p+vec2(e,0.)),e,h-lift(p+vec2(0.,e))));
  vW=vec3(p.x,h,p.y);vR=length(p);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);
}`
const LIGHT = /* glsl */`
uniform vec3 uSun;uniform float uGlow,uBlanket;
vec3 molten(vec2 p,float amount){float c=vol(vec3(p*.34,uTime*.012)).r*.75+vol(vec3(p*1.1,uTime*.02)).b*.5;return heatColor(sat(amount*(.12+.98*smoothstep(.32,.86,c))))*amount*.95;}
`
const LAND_F = COMMON + /* glsl */`uniform float uTime;` + LIGHT + /* glsl */`
varying vec3 vW,vN;varying float vR;uniform sampler2D uCurve;uniform float uRim;
void main(){
  vec3 v=normalize(cameraPosition-vW),n=normalize(vN+(vol(vW*1.1).rgb-.5)*.42);
  vec4 b=texture2D(uCurve,vec2(clamp(vR/14.5,0.,1.),.75));
  float torn=smoothstep(uBlanket*1.05,uBlanket*.8,vR+(vol(vec3(vW.xz*.3,.3)).r-.5)*2.4);
  float g=vol(vec3(vW.xz*.7,vW.y*1.4)).r*.6+vol(vW*2.7).b*.4;
  vec3 rock=mix(vec3(.070,.056,.048),vec3(.235,.180,.140),g*g*1.4);rock*=.72+.62*vol(vec3(vW.xz*.09,.8)).r;
  rock=mix(rock,vec3(.30,.20,.165)*(.5+g),smoothstep(.2,.9,vW.y)*.6);
  float d=max(0.,dot(n,uSun));
  vec3 c=rock*(d*vec3(3.1,2.6,2.1)+vec3(.10,.13,.19)*(.5+.5*n.y));
  vec3 w=normalize(vec3((vol(vec3(vW.xz*1.7,uTime*.03)).rg-.5)*.24,1.).xzy);
  vec3 sea=mix(vec3(.012,.085,.115),vec3(.03,.22,.23),vol(vec3(vW.xz*.12,.7)).r)*(.6+.9*max(0.,uSun.y))+pow(max(0.,dot(reflect(-uSun,w),v)),90.)*vec3(2.2,1.8,1.3)+vec3(.07,.11,.15)*pow(1.-max(0.,v.y),3.);
  c=mix(sea,c,torn);
  c+=molten(vW.xz+vW.y*.6,b.g*uGlow);
  c+=rock*vec3(1.,.36,.10)*uGlow*1.1*exp(-vR*.38);
  c*=smoothstep(14.05,12.6,vR)*.95+.05;
  gl_FragColor=vec4(c,1.);
}`
const FACE_V = `varying vec3 vW;void main(){vW=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`
const FACE_F = COMMON + HEIGHT + LIGHT + /* glsl */`
varying vec3 vW;
void main(){
  float r=abs(vW.x);vec4 a=row(r,.25),b=row(r,.75);float rough=crag(vec2(vW.x,0.));
  float s=a.r+rough,y=vW.y;if(y>s)discard;
  float melt=a.r-a.g,k=smoothstep(4.,0.,s-y);float m=s-melt,cv=m-b.b,sb=cv-(a.b),mo=b.r;
  float n=vol(vec3(vW.xy*.32,.4)).r,f=vol(vec3(vW.xy*1.5,.8)).b,g=vol(vec3(vW.xy*5.,.2)).b;
  float hurt=smoothstep(uRim*1.5,uRim*.55,length(vec2(vW.x,(y-s)*1.15)))*step(.01,uRim);
  float dd=(sb-y)/max(.2,sb-mo)*3.,wave=(n-.5)*mix(.06,.42,hurt);
  vec3 c;
  // crust: granite above, darker below, with faint bands that bend with it
  vec3 crust=mix(vec3(.27,.17,.135),vec3(.062,.060,.075),sat(dd/3.));
  float band=abs(fract((dd+wave)*2.)-.5)*2.;crust*=.82+.26*smoothstep(.0,.22,band);crust*=.72+.5*f+.18*g;
  c=crust;
  // crushed rock
  float cr=smoothstep(.60,.72,vol(vec3(vW.xy*.9+wave,.3)).b*.62+vol(vec3(vW.xy*2.6,.9)).b*.4);c=mix(c,c*mix(1.5,.55,cr),hurt*.75);
  if(y<mo){float q=sat((mo-y)/1.4);vec3 man=mix(vec3(.125,.150,.075),vec3(.30,.085,.022),q)*(.7+.6*f);c=man+vec3(.42,.075,.01)*q*q*.55;}
  c=mix(c,vec3(.62,.44,.28),exp(-pow((y-mo)/.028,2.))*.5);
  if(y>sb&&y<=cv&&a.b>.02){float q=(cv-y)/max(.02,a.b)+wave*.35;float l=fract(q*5.);c=mix(vec3(.72,.60,.42),vec3(.47,.36,.235),step(.5,l))*(.74+.34*f+.15*g);}
  if(y>cv&&y<=m&&b.b>.02)c=crust*1.35+vec3(.05,.02,.01);
  if(y>m&&melt>.004){float q=sat((s-y)/max(.01,melt));c=heatColor(sat(uGlow*(1.02-.36*q)+(n-.5)*.24))*.72*uGlow+vec3(.05,.02,.015);}
  c+=vec3(1.,.27,.05)*uGlow*.34*exp(-max(0.,m-y)*1.7)*smoothstep(uRim*1.05+.2,uRim*.3,r)*(.45+f);
  c*=1.+.3*exp(-(s-y)*9.);                                         // light catching the cut edge
  c*=smoothstep(14.,11.4,r)*smoothstep(-4.65,-3.2,y+.25*n);
  gl_FragColor=vec4(c,1.);
}`
const DUST_V = COMMON + /* glsl */`
attribute vec4 seed;uniform float uT,uPx;varying float vA,vH,vS;
void main(){
  float tau=seed.x,age=uT-tau;float r0=5.*pow(max(tau,.01)/60.,.4);
  float v=.050*pow(r0/5.,-1.75)*(.72+.56*seed.z);v=min(v,.42);float el=.80+.30*(seed.w-.5);
  float r=r0+v*cos(el)*age,y=v*sin(el)*age-.00049*age*age;
  vec3 p=vec3(cos(seed.y)*r,max(y,-.2),-sin(seed.y)*r);
  p+=(vol(vec3(seed.y*2.3,seed.z*3.,seed.w)+age*.0016).rgb-.5)*min(2.2,age*.035);p.z=min(p.z,-.02);
  float big=step(.80,seed.w);
  vA=step(0.,age)*step(-.05,y)*smoothstep(14.5,10.,r)*mix(.8,.045,big)*smoothstep(150.,70.,age);vH=exp(-age/(7.+9.*seed.z));vS=big;
  vec4 q=viewMatrix*vec4(p,1.);gl_Position=vA>0.?projectionMatrix*q:vec4(9.,9.,9.,1.);
  gl_PointSize=uPx*mix(.018+.04*pow(seed.z,6.),1.15,big)/-q.z;
}`
const DUST_F = COMMON + /* glsl */`
varying float vA,vH,vS;void main(){float d=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,mix(.5,.0,vS),d)*vA;if(a<.004)discard;
vec3 c=mix(vec3(.25,.19,.15),vec3(.40,.31,.24),1.-gl_PointCoord.y)*mix(1.,.8,vS)+heatColor(sat(vH*.92))*vH*mix(2.4,.7,vS);gl_FragColor=vec4(c,a);}`
const BACK_F = COMMON + /* glsl */`varying vec2 v;uniform float uGlow;void main(){float y=v.y*.5+.5;vec3 c=mix(vec3(.030,.026,.028),vec3(.010,.014,.022),smoothstep(.25,.95,y));
float d=length((v-vec2(.12,.05))*vec2(.8,1.3));c+=vec3(.20,.075,.03)*exp(-d*d*2.6)*(.22+.55*uGlow);c+=(hash12(gl_FragCoord.xy)-.5)*.0035;gl_FragColor=vec4(c,1.);}`

const EVEREST = [[-2.4, 0], [-1.75, .2], [-1.3, .33], [-1.0, .47], [-.72, .52], [-.44, .69], [-.24, .73], [-.08, .86], [0, .885], [.09, .83], [.27, .70], [.45, .66], [.66, .52], [.95, .44], [1.3, .28], [1.8, .17], [2.4, 0]] as const

export type CraterLabels = { everest: string; depth: string; rock: string }
export function Crater({ seconds, labels, resetKey }: { seconds: MutableRefObject<number>; labels: CraterLabels; resetKey: number }) {
  const { size, gl } = useThree(), light = isUpright(size) || size.height <= 510
  const [tag, setTag] = useState({ rock: true, depth: false, everest: false }), tagged = useRef(tag), hill = useRef<T.Group>(null), ball = useRef<T.Mesh>(null)
  const kit = useMemo(() => {
    const data = new Float32Array(N * 2 * 4), curve = new T.DataTexture(data, N, 2, T.RGBAFormat, T.FloatType); curve.minFilter = curve.magFilter = T.LinearFilter
    const half = new T.DataTexture(new Uint16Array(N * 2 * 4), N, 2, T.RGBAFormat, T.HalfFloatType); half.minFilter = half.magFilter = T.LinearFilter
    const sun = new T.Vector3(-.62, .52, -.36).normalize()
    const shared = { uNoise: { value: noiseVolume() }, uCurve: { value: half }, uTime: { value: 0 }, uBusy: { value: 0 }, uRim: { value: 0 }, uGlow: { value: 0 }, uBlanket: { value: 0 }, uSun: { value: sun }, uT: { value: 0 }, uPx: { value: 1000 } }
    const rings = light ? 170 : 300, turns = light ? 120 : 210, at: number[] = [], index: number[] = []
    for (let j = 0; j <= turns; j++) for (let i = 0; i <= rings; i++) { const r = WIDE * (i / rings) ** .92, a = Math.PI * j / turns; at.push(Math.cos(a) * r, 0, -Math.sin(a) * r) }
    for (let j = 0; j < turns; j++) for (let i = 0; i < rings; i++) { const k = j * (rings + 1) + i; index.push(k, k + 1, k + rings + 1, k + 1, k + rings + 2, k + rings + 1) }
    const land = new T.BufferGeometry(); land.setAttribute('position', new T.Float32BufferAttribute(at, 3)); land.setIndex(index); land.boundingSphere = new T.Sphere(new T.Vector3(), 20)
    const count = light ? 14000 : 34000, r = random(5), seed = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) seed.set([.4 + 60 * r() ** 1.5, r() * Math.PI, r(), r()], i * 4)
    const dust = new T.BufferGeometry(); dust.setAttribute('position', new T.BufferAttribute(new Float32Array(count * 3), 3)); dust.setAttribute('seed', new T.BufferAttribute(seed, 4)); dust.boundingSphere = new T.Sphere(new T.Vector3(), 40)
    const mat = (vertexShader: string, fragmentShader: string, more: T.ShaderMaterialParameters = {}) => new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: shared, ...more })
    const outline = new T.BufferGeometry().setFromPoints(EVEREST.map(([x, y]) => new T.Vector3(x, y, 0)))
    const shape = new T.Shape(EVEREST.map(([x, y]) => new T.Vector2(x, y)))
    return {
      half, shared, land, dust, outline, fill: new T.ShapeGeometry(shape),
      ground: mat(LAND_V, LAND_F, { side: T.DoubleSide }), face: mat(FACE_V, FACE_F, { side: T.DoubleSide }), grains: mat(DUST_V, DUST_F, { transparent: true, depthWrite: false }),
      back: mat('varying vec2 v;void main(){v=position.xy;gl_Position=vec4(position.xy,1.,1.);}', BACK_F, { depthTest: false, depthWrite: false }), clock: 0,
    }
  }, [light])

  useFrame((_, raw) => {
    const t = seconds.current, u = kit.shared, data = kit.half.image.data as unknown as Uint16Array, h = T.DataUtils.toHalfFloat; kit.clock += Math.min(raw, .05)
    for (let i = 0; i < N; i++) {
      const r = i / (N - 1) * 145, y = ground(r, t), l = layers(r, t), o = i * 4, p = (N + i) * 4
      data[o] = h(y / 10); data[o + 1] = h((y - l.melt) / 10); data[o + 2] = h(l.sediment / 10); data[o + 3] = 0
      data[p] = h(l.moho / 10); data[p + 1] = h(Math.min(1, l.melt / 1.1)); data[p + 2] = h(l.cover / 10); data[p + 3] = 0
    }
    kit.half.needsUpdate = true
    const rim = t <= 0 ? 0 : holeRadius(t) / 10
    u.uTime.value = kit.clock; u.uT.value = t; u.uBusy.value = smooth(0, 20, t) * (1 - .72 * smooth(330, 560, t)); u.uRim.value = rim * (1 + .55 * smooth(70, 300, t)); u.uBlanket.value = rim * (1.12 + 2.1 * smooth(25, 150, t)); u.uGlow.value = t <= 0 ? 0 : 1.05 - .28 * smooth(200, 600, t)
    u.uPx.value = size.height * gl.getPixelRatio() * 1.6
    if (ball.current) { ball.current.visible = t < 1; ball.current.position.set(0, ROCK.diameter / 20 + (1 - Math.min(1, t)) * .25, 0) }
    if (hill.current) { const s = smooth(150, 175, t) * (1 - smooth(275, 300, t)); hill.current.visible = s > .01; hill.current.traverse(o => { const m = (o as T.Mesh).material as T.Material & { opacity: number } | undefined; if (m) m.opacity = s * ((o as T.Line).type === 'Line' ? 1 : .13) }) }
    const next = { rock: t < 1, depth: t > 34 && t < 96, everest: t > 162 && t < 288 }, was = tagged.current
    if (next.rock !== was.rock || next.depth !== was.depth || next.everest !== was.everest) { tagged.current = next; setTag(next) }
  })
  const pose = (out: Pose, upright: boolean) => {
    const t = seconds.current, rise = smooth(120, 205, t) * (1 - smooth(260, 330, t)), end = smooth(330, 560, t)
    out.eye.set(upright ? -1.2 : -3.6, 6.6 - 1.6 * rise + 1.6 * end, upright ? 30 : 19.5 - 1.2 * rise); out.target.set(0, -1.25 + .55 * rise + .35 * end, 0); out.fov = upright ? 46 : 36
    out.x = upright ? 0 : size.height <= 510 ? .16 : .14; out.y = upright ? .06 : -.015
  }
  const small = size.width <= 720
  return (
    <>
      <mesh frustumCulled={false} renderOrder={-10} material={kit.back}><planeGeometry args={[2, 2]} /></mesh>
      <mesh geometry={kit.land} material={kit.ground} frustumCulled={false} />
      <mesh material={kit.face} position={[0, 0, 0]}><planeGeometry args={[WIDE * 2, DEEP + 2.4]} onUpdate={g => { if (!g.userData.moved) { g.translate(0, (2.4 - DEEP) / 2, 0); g.userData.moved = true } }} /></mesh>
      <points geometry={kit.dust} material={kit.grains} frustumCulled={false} renderOrder={5} />
      <mesh ref={ball}><icosahedronGeometry args={[ROCK.diameter / 20, 5]} /><meshStandardMaterial color="#6b5c50" roughness={.95} flatShading /></mesh>
      <ambientLight intensity={.35} /><directionalLight position={[-6, 6, 2]} intensity={3} />
      <group ref={hill} position={[4.4, 0, .06]} visible={false}>
        <mesh geometry={kit.fill} renderOrder={7}><meshBasicMaterial color="#dfeaf5" transparent depthTest={false} /></mesh>
        <primitive object={useMemo(() => { const l = new T.Line(kit.outline, new T.LineBasicMaterial({ color: '#f4f8ff', transparent: true, depthTest: false })); l.renderOrder = 8; return l }, [kit])} />
      </group>
      {tag.everest && <Html position={[small ? 2.5 : 4.4, small ? 1.75 : 1.2, .1]} center zIndexRange={[1, 0]} className="ld-tag">{labels.everest}</Html>}
      {tag.rock && <Html position={[1.05, 1.1, 0]} zIndexRange={[1, 0]} className="ld-tag">{labels.rock}</Html>}
      {tag.depth && <Html position={[0, -3.45, .1]} center zIndexRange={[1, 0]} className="ld-tag">{labels.depth}</Html>}
      <Rig pose={pose} limits={{ yaw: 1.15, up: .75, down: .25, near: .45, far: 1.5 }} resetKey={resetKey} />
    </>
  )
}
