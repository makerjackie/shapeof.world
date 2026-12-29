import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, ShaderMaterial } from 'three'
import { clamp, crossesPeak, locateProbe, mapHeight, megi, probeReach, windAt, windMap, type Probe } from './model'

const segments = 7

/** Draw the surface wind on top of the satellite view. Speeds follow the
 * same radial law as the readout. Short-lived tracers lean into the eye. */
export function WindTrails({ still, few }: { still: boolean; few: boolean }) {
  const { geometry, material } = useMemo(() => {
    const count = few ? 1150 : 2600
    const seeds = new Float32Array(count * 4)
    const fract = (v: number) => v - Math.floor(v)
    for (let i = 0; i < count; i++) {
      const unit = fract((i + 1) * 0.754877666)
      const r = 4 + (i % 5 === 0 ? 27 * unit : 144 * Math.sqrt(unit))
      seeds.set([r, 6.283185 * fract(i * 0.569840296), fract(i * 0.381966), windAt(r) / megi.wind], i * 4)
    }
    const geometry = new InstancedBufferGeometry()
    const strip = [], indices = []
    for (let i = 0; i <= segments; i++) {
      const k = 2 * i
      strip.push(i / segments, -1, 0, i / segments, 1, 0)
      if (i < segments) indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
    }
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(strip), 3))
    geometry.setAttribute('seed', new InstancedBufferAttribute(seeds, 4))
    geometry.instanceCount = count
    geometry.setIndex(indices)
    const material = new ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false,
      uniforms: { uTime: { value: 0 }, uPixel: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute vec4 seed;
        uniform float uTime, uPixel;
        varying vec3 vFlow;
        varying float vAlpha;
        void main(){
          float age = fract(seed.z+uTime*(.42+.17*seed.w));
          float speed = seed.w;
          float s = position.x;
          float travel = ((age-.5)*21.+(s-1.)*8.6)*speed;
          float r = seed.x-.14*travel;
          float angle = seed.y-travel/seed.x;
          r += position.y*(.70+.95*s*(.35+.65*speed))*uPixel;
          vec3 at = vec3(cos(angle)*r,${mapHeight.toFixed(1)},sin(angle)*r);
          gl_Position = projectionMatrix*viewMatrix*vec4(at,1.);
          vFlow = vec3(s,position.y,speed);
          vAlpha = smoothstep(0.,.15,age)*(1.-smoothstep(.71,1.,age))*smoothstep(.04,.25,speed);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vFlow;
        varying float vAlpha;
        void main(){
          vec3 ink = mix(vec3(.97,.98,1.),vec3(1.,.60,.16),smoothstep(.60,.92,vFlow.z));
          float alpha = vAlpha*(1.-smoothstep(.35,1.,abs(vFlow.y)))*vFlow.x;
          gl_FragColor = vec4(ink,alpha*.93);
        }`,
    })
    return { geometry, material }
  }, [few])
  useEffect(() => () => { geometry.dispose(); material.dispose() }, [geometry, material])
  useFrame(({ size }, delta) => {
    if (!still) material.uniforms.uTime.value += Math.min(0.1, delta)
    material.uniforms.uPixel.value = 1 / windMap(size.width, size.height).scale
  })
  return <mesh geometry={geometry} material={material} frustumCulled={false} />
}

/** A pointer anywhere on the map moves the probe. The distance slider
 * provides the same measurement by keyboard or touch near the edges. */
export function WindProbe({ probe, found, unit, onMove }: { probe: Probe; found: boolean; unit: string; onMove: (next: Probe, crossed: boolean) => void }) {
  const surface = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 1, h: 1 })
  useLayoutEffect(() => {
    const node = surface.current!
    const fit = () => setSize({ w: node.clientWidth, h: node.clientHeight })
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  const locate = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const next = locateProbe(event.clientX - box.left, event.clientY - box.top, box.width, box.height)
    onMove(next, event.type === 'pointermove' && crossesPeak(probe, next))
  }
  const { centreX, centreY, scale } = windMap(size.w, size.h)
  const r = probe.radius * scale, ring = megi.windRadius * scale
  const x = centreX + r * Math.cos(probe.angle), y = centreY + r * Math.sin(probe.angle)
  // Leave the newly discovered ring visible, even on the shallowest phone.
  const near = found && r <= ring + 12
  const side = near && Math.abs(x - centreX) > 0.75 * ring ? (x > centreX ? 'right' : 'left') : undefined
  const below = near ? y > centreY + 8 : y < centreY - 7
  const labelY = near && !side ? centreY + (below ? 1 : -1) * Math.max(ring - 8, Math.abs(y - centreY)) : y
  return (
    <div className="typhoon-probe" data-peak={probe.radius === megi.windRadius || undefined} ref={surface} aria-hidden="true"
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return
        event.currentTarget.setPointerCapture(event.pointerId)
        locate(event)
      }}
      onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) locate(event) }}>
      <svg width="100%" height="100%">
        <circle className="extent" cx={centreX} cy={centreY} r={probeReach * scale} />
        {found && probe.radius !== megi.windRadius && <circle className="peak" cx={centreX} cy={centreY} r={ring} />}
        <circle className="range" cx={centreX} cy={centreY} r={r} />
        <line x1={centreX} y1={centreY} x2={x} y2={y} />
        <circle cx={centreX} cy={centreY} r="2.5" />
        <circle className="pin" cx={x} cy={y} r="10" />
        <circle className="dot" cx={x} cy={y} r="4" />
      </svg>
      <span style={{ left: clamp(x, 42, size.w - 42), top: labelY }} data-below={below} data-side={side}>{Math.round(windAt(probe.radius))} {unit}</span>
    </div>
  )
}

/** The profile shows the whole change, including the drop inside the eye. */
export function WindProfile({ radius }: { radius: number }) {
  const line = useMemo(() => Array.from({ length: probeReach * 2 + 1 }, (_, i) =>
    `${i * 1.8},${51 - windAt(i / 2) * 0.6}`).join(' '), [])
  const x = radius * 3.6, y = 51 - windAt(radius) * 0.6
  return (
    <svg className="typhoon-profile" viewBox="0 0 216 54" aria-hidden="true">
      <path d="M0 51H216" />
      <polyline points={line} />
      <path d={`M${x} 51V${y}`} />
      <circle r="3.7" cx={x} cy={y} />
    </svg>
  )
}
