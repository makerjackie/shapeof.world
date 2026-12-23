import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef, type MutableRefObject } from 'react'
import * as T from 'three'
import { holeRadius, ROCK, smooth } from './model'
import { COMMON } from './glsl'
import { fbm, noise, noiseVolume, random } from './noise'
import { calmEarth, Planet, siteTurn, SUN_AT_SITE, type Earth } from './Planet'
import { isUpright, Rig, type Pose } from './Rig'

/** One unit is 10 km; the point of impact is the origin, x east, y up, z south. */
const U = .1, R = 637.1, CENTER = new T.Vector3(0, -R, 0)
/** Back up the path: from the north-east, 60° above the horizon (Collins 2020). */
export const UP_PATH = new T.Vector3(.5 * Math.SQRT1_2, Math.sin(ROCK.angle * Math.PI / 180), -.5 * Math.SQRT1_2)
const rockAt = (t: number, out: T.Vector3) => out.copy(UP_PATH).multiplyScalar(ROCK.speed * Math.max(0, -t) * U)

/** A dark, lumpy, cratered asteroid, radius 1. Its real shape is unknown. */
function rockShape(detail: number) {
  const g = new T.IcosahedronGeometry(1, detail), p = g.attributes.position as T.BufferAttribute, v = new T.Vector3(), r = random(14)
  const pits = Array.from({ length: 46 }, () => { const z = r() * 2 - 1, a = r() * 6.283, s = Math.sqrt(1 - z * z); return { at: new T.Vector3(s * Math.cos(a), z, s * Math.sin(a)), size: .07 + .36 * r() ** 3.2, deep: .7 + .5 * r() } })
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); let h = 1 + .26 * noise(v.x * 1.15 + 3, v.y * 1.15, v.z * 1.15) + .12 * noise(v.x * 2.4, v.y * 2.4 + 8, v.z * 2.4)
    for (const { at, size, deep } of pits) { const d = at.distanceTo(v) / size; if (d < 1.5) h += size * .3 * deep * (d < 1 ? d * d * 1.25 - 1 : .25 * (1 - (d - 1) / .5) ** 2) }
    h += .05 * fbm(v.x * 5, v.y * 5, v.z * 5, 5, true) + .018 * fbm(v.x * 21, v.y * 21, v.z * 21, 3)
    p.setXYZ(i, v.x * h * 1.1, v.y * h * .9, v.z * h)
  }
  g.computeVertexNormals(); return g
}
const ROCK_V = /* glsl */`varying vec3 vN,vP,vW;void main(){vP=position;vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`
const ROCK_F = COMMON + /* glsl */`
varying vec3 vN,vP,vW;uniform vec3 uSun,uPath;uniform mat3 uSpin;uniform float uHeat,uEarth;
void main(){
  vec3 q=vP*1.7;float e=.012;float a=fbmv(q)+vol(vP*7.).b*.16+vol(vP*17.).r*.07;
  vec3 g=vec3(fbmv(q+vec3(e,0,0))+vol((vP+vec3(e/1.7,0,0))*7.).b*.16+vol((vP+vec3(e/1.7,0,0))*17.).r*.07,fbmv(q+vec3(0,e,0))+vol((vP+vec3(0,e/1.7,0))*7.).b*.16+vol((vP+vec3(0,e/1.7,0))*17.).r*.07,fbmv(q+vec3(0,0,e))+vol((vP+vec3(0,0,e/1.7))*7.).b*.16+vol((vP+vec3(0,0,e/1.7))*17.).r*.07)-a;
  vec3 n=normalize(vN-uSpin*g/e*.115);
  vec3 v=normalize(cameraPosition-vW);float d=dot(n,uSun);
  vec3 base=mix(vec3(.030,.026,.024),vec3(.088,.070,.056),smoothstep(.35,.75,a))*(.75+.5*vol(vP*23.).b);
  vec3 c=base*max(0.,d)*smoothstep(-.12,.2,dot(vN,uSun))*4.6;
  c+=base*vec3(.28,.5,.86)*max(0.,.35-n.y)*.42*uEarth*3.;                       // blue light from the Earth below
  c+=vec3(.5,.62,.8)*pow(1.-max(0.,dot(v,vN)),4.)*.05;
  float front=sat(dot(n,-uPath)*.75+.4);float crack=smoothstep(.42,.72,a);
  c+=heatColor(uHeat*(front*1.15+crack*.1))*uHeat*2.6;
  gl_FragColor=vec4(c,1.);
}`
const GLOW_V = /* glsl */`varying vec3 vL,vN,vW;void main(){vL=position;vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`
/** Air crushed white-hot in front of the rock, and the burning wake behind it; +y is back up the path. */
const SHEATH_F = COMMON + /* glsl */`
varying vec3 vL,vN,vW;uniform float uHeat,uTime;
void main(){
  vec3 v=normalize(cameraPosition-vW);float f=pow(1.-abs(dot(v,normalize(vN))),1.7);
  float y=vL.y;float n=vol(vec3(vL.x*.5,y*.16+uTime*.9,vL.z*.5)).r*1.3+vol(vec3(vL.x*1.7,y*.4+uTime*1.7,vL.z*1.7)).b*.5;
  float nose=smoothstep(1.1,-1.15,y);float tail=pow(smoothstep(14.5,-.4,y+n*2.),1.7);
  vec3 c=heatColor(sat(.40+.55*nose+.3*(n-.6)-.035*y))*(f*.8+nose*.55)*tail*(.45+n*.7);
  gl_FragColor=vec4(c*uHeat*1.15,1.);
}`
const WAKE_F = COMMON + /* glsl */`
varying vec3 vL,vN,vW;uniform float uGlow,uTime,uTop,uLow;varying float vD;
void main(){
  float h=vL.y; if(h<uLow||h>uTop)discard;                  // km along the path, .1
  vec3 v=normalize(cameraPosition-vW);float body=pow(abs(dot(v,normalize(vN))),1.6);
  float n=vol(vec3(vL.xz*.4,h*.11-uTime*.02)).r+vol(vec3(vL.xz*.9,h*.33)).b*.5;
  float age=sat((h-uLow)/12.);
  vec3 c=heatColor(sat(1.05-age*.62+.25*(n-.7)))*body*(.35+n*.75)*mix(1.,.16,age)*smoothstep(uTop,uTop*.6,h);
  gl_FragColor=vec4(c*uGlow,1.);
}`
/** Fire, vapour and the curtain of thrown rock, marched through as real volume. Heights in km. */
const PLUME_F = COMMON + /* glsl */`
varying vec3 vL,vN,vW;uniform vec3 uSun,uBox;uniform float uT,uBall,uRise,uRim,uTall,uHeat,uFade,uTime,uThin;
float curtain(vec3 p,out float along){
  float r=length(p.xz);along=p.y/uTall;
  float lean=.50+.30*along;float d=r-(uRim+p.y*lean),w=1.6+uRim*.05+p.y*.10;
  if(p.y<0.||along>1.8||uThin<=0.||abs(d)>w*2.9)return 0.;
  vec2 az=p.xz/max(r,1e-3);
  float streak=vol(vec3(az*1.15,p.y/uTall*.22-uT*.004)).r*1.15+vol(vec3(az*3.4,p.y/uTall*.4-uT*.006)).b*.75+vol(vec3(az*8.,p.y/uTall*.7)).b*.32;
  float top=smoothstep(1.02,.35,along+(streak-1.1)*.62);
  return smoothstep(w,0.,abs(d+(streak-1.1)*w*1.2))*smoothstep(.72,1.45,streak+.35*(1.-along))*top*step(0.,p.y)*1.25*uThin;
}
float ball(vec3 p,out float depth){
  vec3 q=(p-vec3(0.,uRise,0.))/uBall;q.y*=q.y<0.?.8:.92;
  depth=-1.;if(uFade<=0.||dot(q,q)>2.6)return 0.;
  vec3 k=q*.36+vec3(0.,-uT*.012,0.);
  float n=vol(k).b*.62+vol(k*2.3+.3).b*.36+vol(k*5.1+.1).b*.2;
  depth=1.-length(q)+(n-.72)*.95;
  return smoothstep(.02,.24,depth)*uFade;
}
float dens(vec3 p,out float hot){
  float a,b;float c=curtain(p,a),v=ball(p,b);
  float base=smoothstep(uRim*1.75,uRim*1.05,length(p.xz))*smoothstep(9.+uRim*.22,0.,p.y);if(base>0.)base*=(.3+vol(p*.012+vec3(0.,-uT*.01,0.)).b)*.8;
  hot=max(v*sat(b*1.7+.18),c*(1.-a)*.62);
  return max(max(c,v*.8),base*.7*uThin);
}
void main(){
  vec3 ro=cameraPosition*10.,rd=normalize(vW-cameraPosition);
  vec3 lo=vec3(-uBox.x,0.,-uBox.z),hi=vec3(uBox.x,uBox.y,uBox.z),i=1./rd,a=(lo-ro)*i,b=(hi-ro)*i,mn=min(a,b),mx=max(a,b);
  float t0=max(0.,max(mn.x,max(mn.y,mn.z))),t1=min(mx.x,min(mx.y,mx.z));if(t1<=t0)discard;
  float dt=(t1-t0)/float(STEPS),t=t0+dt*hash12(gl_FragCoord.xy);vec3 c=vec3(0.);float see=1.;
  for(int s=0;s<STEPS;s++){
    vec3 p=ro+rd*t;float hot;float d=dens(p,hot);
    if(d>.004){
      float z;float sh=exp(-dens(p+uSun*uRim*.26,z)*2.2);
      float away=length(p-vec3(0.,uRim*.1,0.))/max(8.,uRim*1.5);
      vec3 L=vec3(.30,.225,.175)*(vec3(1.,.76,.52)*sh*2.5+vec3(.10,.13,.19));
      L+=vec3(1.,.42,.14)*uHeat*.95/(.35+away*away);
      L+=heatColor(sat(uHeat*(.30+.95*hot)))*hot*uHeat*3.4;
      float k=1.-exp(-d*dt*2.7/max(6.,uRim*.42));c+=see*k*L;see*=1.-k;if(see<.015)break;
    }
    t+=dt;
  }
  gl_FragColor=vec4(c,1.-see);
}`
const uniforms = <K extends string>(o: Record<K, unknown>) => Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value }])) as Record<K, { value: any }>

export function Impact({ seconds, opening, resetKey }: { seconds: MutableRefObject<number>; opening: boolean; resetKey: number }) {
  const { size } = useThree(), light = isUpright(size) || size.height <= 510
  const earth = useRef<Earth>(calmEarth()), rock = useRef<T.Mesh>(null), sheath = useRef<T.Mesh>(null), wake = useRef<T.Mesh>(null), plume = useRef<T.Mesh>(null), glare = useRef<T.Mesh>(null)
  const shape = useMemo(() => rockShape(light ? 48 : 84), [light])
  const kit = useMemo(() => {
    const noise3 = noiseVolume(), sun = SUN_AT_SITE, add = { blending: T.AdditiveBlending, transparent: true, depthWrite: false }
    const cone = new T.CylinderGeometry(1, 1, 16, 72, 90, true)
    const p = cone.attributes.position as T.BufferAttribute
    for (let i = 0; i < p.count; i++) { const y = p.getY(i) + 6.85, k = y < .4 ? Math.sqrt(Math.max(0, 1 - ((.4 - y) / 1.55) ** 2)) : 1 - .034 * (y - .4); const r = Math.max(0, k) * 1.3; const a = Math.atan2(p.getZ(i), p.getX(i)); p.setXYZ(i, Math.cos(a) * r, y, Math.sin(a) * r) }
    cone.computeVertexNormals()
    return {
      cone, long: new T.CylinderGeometry(1.5, .62, 26, 40, 60, true).translate(0, 13, 0),
      rock: new T.ShaderMaterial({ vertexShader: ROCK_V, fragmentShader: ROCK_F, uniforms: uniforms({ uNoise: noise3, uSun: sun, uPath: UP_PATH, uSpin: new T.Matrix3(), uHeat: 0, uEarth: 1 }) }),
      sheath: new T.ShaderMaterial({ vertexShader: GLOW_V, fragmentShader: SHEATH_F, side: T.DoubleSide, ...add, uniforms: uniforms({ uNoise: noise3, uHeat: 0, uTime: 0 }) }),
      wake: new T.ShaderMaterial({ vertexShader: GLOW_V, fragmentShader: WAKE_F, side: T.DoubleSide, ...add, uniforms: uniforms({ uNoise: noise3, uGlow: 0, uTime: 0, uTop: 14, uLow: 0 }) }),
      plume: new T.ShaderMaterial({ vertexShader: GLOW_V, fragmentShader: PLUME_F, side: T.BackSide, transparent: true, depthWrite: false, depthTest: false, premultipliedAlpha: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, defines: { STEPS: light ? 44 : 74 }, uniforms: uniforms({ uNoise: noise3, uSun: sun, uBox: new T.Vector3(1, 1, 1), uT: 0, uBall: 1, uRise: 0, uRim: 1, uTall: 1, uHeat: 0, uFade: 0, uTime: 0, uThin: 1 }) }),
      glare: new T.ShaderMaterial({ vertexShader: 'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;uniform float uGlow;void main(){float r=length(v);float g=pow(max(0.,1.-r),3.)*1.2+.05/(r*r*14.+.02)*max(0.,1.-r);float s=exp(-abs(v.y)*70.)*pow(max(0.,1.-abs(v.x)),3.);gl_FragColor=vec4(vec3(1.,.74,.45)*g*uGlow+vec3(1.,.8,.6)*s*uGlow*.5,1.);}', depthTest: false, ...add, uniforms: uniforms({ uGlow: 0 }) }),
      at: new T.Vector3(), way: new T.Vector3(), side: new T.Vector3(), q: new T.Quaternion(), axis: new T.Vector3(.3, .9, .2).normalize(), m: new T.Matrix4(), clock: 0,
    }
  }, [light])

  useFrame(({ camera }, raw) => {
    const t = seconds.current, e = earth.current; kit.clock += Math.min(raw, .05)
    const after = Math.max(0, t), alt = -t * ROCK.speed * UP_PATH.y, burn = t < 0 ? smooth(135, 45, alt) : 0
    e.time = kit.clock
    e.fire = t < 0 ? burn * .55 : 26 * Math.exp(-after / 3.2) + 5 * Math.exp(-after / 42)
    e.shock = t <= 0 ? 0 : after < 60 ? 46 * after ** .62 : 580 + (after - 60) * .6
    e.hole = t <= 0 ? 0 : holeRadius(after); e.blanket = t <= 0 ? 0 : e.hole * (1.25 + 3 * smooth(6, 240, after)); e.hot = t <= 0 ? 0 : .95 - .25 * smooth(20, 300, after)
    rockAt(t, kit.at)
    if (rock.current && sheath.current) {
      rock.current.visible = t < .35; rock.current.position.copy(kit.at); if (t > 0) rock.current.position.addScaledVector(UP_PATH, -t * 2)
      kit.q.setFromAxisAngle(kit.axis, .9 + kit.clock * .045); rock.current.quaternion.copy(kit.q); rock.current.scale.setScalar(ROCK.diameter / 2 * U)
      kit.rock.uniforms.uHeat.value = burn; kit.rock.uniforms.uSpin.value.setFromMatrix4(kit.m.makeRotationFromQuaternion(kit.q))
      sheath.current.visible = t < .2 && burn > .01; sheath.current.position.copy(kit.at); sheath.current.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), UP_PATH); sheath.current.scale.setScalar(ROCK.diameter / 2 * U)
      kit.sheath.uniforms.uHeat.value = burn; kit.sheath.uniforms.uTime.value = kit.clock
    }
    if (wake.current) {
      wake.current.visible = t > -8 && t < 16; wake.current.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), UP_PATH)
      const u = kit.wake.uniforms; u.uLow.value = Math.max(0, -t * ROCK.speed * U + .3); u.uTop.value = 11.5; u.uTime.value = kit.clock; u.uGlow.value = 1.25 * smooth(-7, -4.5, t) * Math.exp(-after / 3.5)
    }
    if (plume.current) {
      plume.current.visible = t > 0
      const rim = Math.max(3, e.hole * 1.04), tall = Math.min(430, 9 + 7.5 * after ** .98), ball = 14 + 21 * after ** .55, rise = ball * .16 + 2.4 * after, fade = 1 - smooth(9, 40, after)
      const wide = Math.max(rim + tall * 1.02, fade > 0 ? ball * 1.45 : 0), high = Math.max(tall * 1.3, fade > 0 ? rise + ball * 1.35 : 0), u = kit.plume.uniforms
      u.uBox.value.set(wide, high, wide); plume.current.scale.set(wide * 2 * U, high * U, wide * 2 * U); plume.current.position.set(0, high * U / 2, 0)
      u.uThin.value = 1 - smooth(50, 215, after); u.uT.value = after; u.uTime.value = kit.clock; u.uRim.value = rim; u.uTall.value = tall; u.uBall.value = ball; u.uRise.value = rise; u.uFade.value = fade * smooth(0, .15, after); u.uHeat.value = 1.25 * Math.exp(-after / 34) + .10
    }
    if (glare.current) {
      const g = t < 0 ? burn * .5 : 7 * Math.exp(-after / .8) + .8 * Math.exp(-after / 9)
      glare.current.visible = g > .01; glare.current.quaternion.copy(camera.quaternion); glare.current.position.copy(kit.at).setY(kit.at.y + (t > 0 ? .4 : 0)); glare.current.scale.setScalar(t < 0 ? 9 : 26 + after * 2); kit.glare.uniforms.uGlow.value = g
    }
  })

  /** The film camera: beside the rock, then low over the sea to the south-east, then pulling back. */
  const pose = (out: Pose, upright: boolean) => {
    const t = seconds.current, at = rockAt(t, kit.way)
    const ride = upright ? kit.side.set(-1.5, 3.4, 5.6) : kit.side.set(-1.9, 2.9, 4.4)
    const s = smooth(-13, -6.6, t), back = smooth(1.5, 34, t), far = .55 * smooth(34, 80, t)
    const look = kit.axis.clone().copy(at).add(new T.Vector3(.2, -.62, -.5).multiplyScalar(1 - s))
    const low = new T.Vector3(16.5, 9.2, 24.5).multiplyScalar(upright ? 1.5 : 1), wide = new T.Vector3(52, 30, 74).multiplyScalar(upright ? 1.5 : 1), high = new T.Vector3(30, 58, 56).multiplyScalar(upright ? 1.3 : 1)
    out.eye.copy(at).add(ride).lerp(low, s); if (back) out.eye.lerp(wide, back); if (far) out.eye.lerp(high, far)
    const down = new T.Vector3(0, 2.6 + 5.4 * back - 6 * far, 0)
    out.target.copy(look).lerp(new T.Vector3().copy(at).multiplyScalar(.52).add(new T.Vector3(0, 1.2, 0)).lerp(down, smooth(-4, .5, t)), s)
    out.fov = T.MathUtils.lerp(upright ? 44 : 38, 40, s); const beside = opening ? 1 : .55
    out.x = upright ? 0 : .17 * beside; out.y = upright ? .06 : 0
  }
  return (
    <>
      <Planet earth={earth} radius={R} center={CENTER} turn={siteTurn} close />
      <mesh ref={rock} geometry={shape} material={kit.rock} />
      <mesh ref={sheath} geometry={kit.cone} material={kit.sheath} renderOrder={3} />
      <mesh ref={wake} geometry={kit.long} material={kit.wake} renderOrder={2} />
      <mesh ref={plume} material={kit.plume} renderOrder={4} frustumCulled={false}><boxGeometry args={[1, 1, 1]} /></mesh>
      <mesh ref={glare} material={kit.glare} renderOrder={6}><planeGeometry args={[1, 1]} /></mesh>
      <Rig pose={pose} limits={{ up: .7, down: .35, near: .55, far: 1.8 }} resetKey={resetKey} />
    </>
  )
}
