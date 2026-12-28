import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector2, Vector3, type PerspectiveCamera } from 'three'

export type Shower = {
  /** 0..1, how many drops are in the air. */
  amount: number
  still: boolean
  /** How much longer the streaks are drawn, where everything rushes past. */
  long: number
  /** How the drops move past the window, m/s, in world directions. */
  flow: Vector3
  /** Brightness of the light they catch. */
  light: number
}

const box = 24

/** Separate drops in the air around the window. Lengths in metres. Each is drawn as the streak it leaves in 1/85 second. */
export function Rain({ shower, few }: { shower: RefObject<Shower>; few: boolean }) {
  const mesh = useRef<Mesh>(null)
  const parts = useMemo(() => {
    const count = few ? 1300 : 3200
    const geometry = new InstancedBufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3))
    geometry.setIndex([0, 1, 2, 1, 3, 2])
    const seeds = new Float32Array(count * 4)
    for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random()
    geometry.setAttribute('seed', new InstancedBufferAttribute(seeds, 4))
    geometry.instanceCount = count
    const material = new ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      uniforms: { uMoved: { value: new Vector3() }, uFlow: { value: new Vector3() }, uAmount: { value: 0 }, uLight: { value: 1 }, uLong: { value: 1 }, uScreen: { value: new Vector2(1, 1) } },
      vertexShader: /* glsl */ `
        attribute vec4 seed; uniform vec3 uMoved, uFlow; uniform float uAmount, uLong; uniform vec2 uScreen; varying float vAlpha, vAcross, vAlong;
        void main(){
          vec3 at = (fract(seed.xyz+uMoved)-.5)*${box.toFixed(1)}; vec3 tail = at-uFlow*(.0118*uLong*(.62+.76*seed.w));
          vec3 a = mat3(viewMatrix)*at, b = mat3(viewMatrix)*tail; vAlpha = 0.; vAcross = position.x; vAlong = position.y;
          gl_Position = vec4(2.,2.,2.,1.); if(seed.w>uAmount||(a.z>-.7&&b.z>-.7)) return;
          if(a.z>-.7) a = mix(b,a,(-.7-b.z)/(a.z-b.z)); if(b.z>-.7) b = mix(a,b,(-.7-a.z)/(b.z-a.z));
          vec4 p = projectionMatrix*vec4(a,1.), q = projectionMatrix*vec4(b,1.); vec2 way = (p.xy/p.w-q.xy/q.w)*uScreen; float size = length(way); way = size>1e-4 ? way/size : vec2(0.,1.);
          vec4 c = mix(p,q,position.y); float near = length(mix(a,b,position.y)); float wide = max(1.27, .006*uScreen.y/near); c.xy += vec2(-way.y,way.x)*position.x*wide/uScreen*2.*c.w; c.z = 0.;
          // A longer streak spreads the same light over more of the screen.
          vAlpha = (1.-smoothstep(5.,${(box * 0.5).toFixed(1)},near))*smoothstep(.7,2.2,near)*clamp(150./max(size,60.),.22,1.); gl_Position = c; }`,
      fragmentShader: /* glsl */ `
        uniform float uLight; varying float vAlpha, vAcross, vAlong;
        void main(){ float a = vAlpha*(1.-smoothstep(.1,1.,abs(vAcross)))*smoothstep(0.,.25,vAlong)*(1.-smoothstep(.6,1.,vAlong)); gl_FragColor = vec4(vec3(.86,.92,.97)*uLight, a*.57); }`,
    })
    return { geometry, material }
  }, [few])
  useEffect(() => () => { parts.geometry.dispose(); parts.material.dispose() }, [parts])

  useFrame(({ camera, size }, raw) => {
    const now = shower.current, u = parts.material.uniforms
    if (!mesh.current) return
    mesh.current.visible = now.amount > 0.01
    if (!mesh.current.visible) return
    u.uFlow.value.copy(now.flow)
    if (!now.still) u.uMoved.value.addScaledVector(now.flow, Math.min(raw, 0.05) / box)
    for (const axis of ['x', 'y', 'z'] as const) u.uMoved.value[axis] %= 1
    u.uAmount.value = now.amount; u.uLight.value = now.light; u.uLong.value = now.long
    u.uScreen.value.set(size.width, size.height)
    ;(camera as PerspectiveCamera).updateMatrixWorld()
  })

  return <mesh ref={mesh} geometry={parts.geometry} material={parts.material} frustumCulled={false} renderOrder={4} visible={false} />
}
