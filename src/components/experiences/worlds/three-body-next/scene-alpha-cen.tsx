import { useEffect, useMemo, useRef, type ComponentRef, type MutableRefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Html, OrbitControls, Stars } from '@react-three/drei'
import * as THREE from 'three'

import {
  ALPHA_CEN_PARAMS,
  buildEllipsePoints,
  sampleAlphaCentauri,
  type AlphaCenState,
} from './three-body-extra'

export type AlphaCenHudSample = {
  timeYr: number
  sepAB: number
  distProximaAu: number
  posA: [number, number, number]
  posB: [number, number, number]
}

export type AlphaCenLoopState = {
  playing: boolean
  speed: number
  timeYr: number
  trueScale: boolean
  hudAt: number
}

const AU_TO_SCENE = 0.14 // Schematic view: 23.4 AU -> ~3.3 units
const TRUE_SCALE_FACTOR = 0.00072 // True view: 8,700 AU -> ~6.3 units (exact 372x ratio preserved!)

function makeStarTex(inner: string, mid: string) {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0, '#ffffff')
  g.addColorStop(0.14, inner)
  g.addColorStop(0.4, mid)
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  return new THREE.CanvasTexture(canvas)
}

function makeOrbitLine(
  points: Array<[number, number, number]>,
  color: string,
  opacity: number,
  dashed = false,
) {
  const vectors = points.map(([x, y, z]) => new THREE.Vector3(x, y, z))
  const geo = new THREE.BufferGeometry().setFromPoints(vectors)
  const mat = dashed
    ? new THREE.LineDashedMaterial({
        color,
        transparent: true,
        opacity,
        dashSize: 0.25,
        gapSize: 0.18,
        depthWrite: false,
      })
    : new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
      })
  const line = new THREE.Line(geo, mat)
  if (dashed) line.computeLineDistances()
  return line
}

function makeHzRing(innerR: number, outerR: number, color: string) {
  const geo = new THREE.RingGeometry(innerR, outerR, 64)
  geo.rotateX(-Math.PI / 2)
  return new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  )
}

export function AlphaCenScene({
  loop,
  trueScale,
  reducedMotion,
  english,
  onHud,
  onInteract,
}: {
  loop: MutableRefObject<AlphaCenLoopState>
  trueScale: boolean
  reducedMotion: boolean
  english: boolean
  onHud: (sample: AlphaCenHudSample) => void
  onInteract: () => void
}) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null)
  const { camera } = useThree()
  const camGoal = useRef(new THREE.Vector3(3.8, 5.8, 12.6))
  const transitioning = useRef(false)

  const assets = useMemo(() => {
    const texA = makeStarTex('rgba(255, 245, 214, 0.95)', 'rgba(255, 216, 130, 0.34)')
    const texB = makeStarTex('rgba(255, 198, 128, 0.92)', 'rgba(255, 132, 64, 0.32)')
    const texC = makeStarTex('rgba(255, 118, 92, 0.9)', 'rgba(214, 52, 42, 0.28)')

    const makeBody = (r: number, color: string, tex: THREE.CanvasTexture, haloScale: number) => {
      const group = new THREE.Group()
      const core = new THREE.Mesh(
        new THREE.SphereGeometry(r, 24, 24),
        new THREE.MeshBasicMaterial({ color, toneMapped: false }),
      )
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: tex,
          transparent: true,
          opacity: 0.94,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        }),
      )
      halo.scale.setScalar(haloScale)
      group.add(core, halo)
      return { group, core, halo }
    }

    const starA = makeBody(0.22, '#fff8e6', texA, 1.45)
    const starB = makeBody(0.18, '#ffd39b', texB, 1.18)
    const starC = makeBody(0.11, '#ff7e63', texC, 0.82)

    const hzA = makeHzRing(
      ALPHA_CEN_PARAMS.hzInnerAuA * AU_TO_SCENE,
      ALPHA_CEN_PARAMS.hzOuterAuA * AU_TO_SCENE,
      '#5ce1e6',
    )
    const hzB = makeHzRing(
      ALPHA_CEN_PARAMS.hzInnerAuB * AU_TO_SCENE,
      ALPHA_CEN_PARAMS.hzOuterAuB * AU_TO_SCENE,
      '#7ae582',
    )
    starA.group.add(hzA)
    starB.group.add(hzB)

    // Schematic orbits (inner binary accurate, Proxima compressed to dashed outer ring)
    const schematicGroup = new THREE.Group()
    const totalInner = ALPHA_CEN_PARAMS.mA + ALPHA_CEN_PARAMS.mB
    const aA = ALPHA_CEN_PARAMS.aInnerAu * (ALPHA_CEN_PARAMS.mB / totalInner) * AU_TO_SCENE
    const aB = ALPHA_CEN_PARAMS.aInnerAu * (ALPHA_CEN_PARAMS.mA / totalInner) * AU_TO_SCENE
    const orbitA = makeOrbitLine(
      buildEllipsePoints(-aA, -ALPHA_CEN_PARAMS.eInner, 0, 128),
      '#ffe6a8',
      0.56,
    )
    const orbitB = makeOrbitLine(
      buildEllipsePoints(aB, ALPHA_CEN_PARAMS.eInner, 0, 128),
      '#ff9c5a',
      0.52,
    )
    const schematicOuter = makeOrbitLine(
      buildEllipsePoints(6.1, 0.14, 0.24, 160),
      '#ff6b52',
      0.34,
      true,
    )
    const abLinkGeo = new THREE.BufferGeometry()
    abLinkGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3))
    const abLink = new THREE.Line(
      abLinkGeo,
      new THREE.LineBasicMaterial({ color: '#fff0c2', transparent: true, opacity: 0.22 }),
    )
    schematicGroup.add(orbitA, orbitB, schematicOuter, abLink)

    // True-scale outer Proxima ellipse (exact 372x separation ratio!)
    const trueGroup = new THREE.Group()
    const trueOuter = makeOrbitLine(
      buildEllipsePoints(
        ALPHA_CEN_PARAMS.aOuterAu * TRUE_SCALE_FACTOR,
        ALPHA_CEN_PARAMS.eOuter,
        0.28,
        200,
      ),
      '#ff6b52',
      0.62,
    )
    const innerMarkerGeo = new THREE.RingGeometry(0.14, 0.18, 48)
    innerMarkerGeo.rotateX(-Math.PI / 2)
    const innerMarker = new THREE.Mesh(
      innerMarkerGeo,
      new THREE.MeshBasicMaterial({
        color: '#ffe6a8',
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      }),
    )
    const abCore = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: texA,
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    )
    abCore.scale.setScalar(0.55)
    trueGroup.add(trueOuter, innerMarker, abCore)

    return {
      starA,
      starB,
      starC,
      hzA,
      hzB,
      schematicGroup,
      trueGroup,
      abLinkGeo,
      texA,
      texB,
      texC,
    }
  }, [])

  useEffect(() => {
    camGoal.current.set(
      trueScale ? 0.5 : 3.8,
      trueScale ? 7.8 : 5.8,
      trueScale ? 18.2 : 12.6,
    )
    transitioning.current = true
  }, [trueScale])

  useEffect(() => {
    return () => {
      assets.texA.dispose()
      assets.texB.dispose()
      assets.texC.dispose()
    }
  }, [assets])

  const lastState = useRef<AlphaCenState>(sampleAlphaCentauri(0))

  useFrame((_, delta) => {
    const state = loop.current
    if (state.playing) {
      state.timeYr += Math.min(delta, 0.05) * 4.5 * state.speed
    }
    const s = sampleAlphaCentauri(state.timeYr)
    lastState.current = s

    if (transitioning.current) {
      camera.position.lerp(camGoal.current, reducedMotion ? 1 : 0.08)
      if (camera.position.distanceTo(camGoal.current) < 0.06) transitioning.current = false
      controlsRef.current?.target.lerp(new THREE.Vector3(trueScale ? -2.2 : 0, 0, 0), reducedMotion ? 1 : 0.08)
      controlsRef.current?.update()
    }

    const showTrue = state.trueScale
    assets.schematicGroup.visible = !showTrue
    assets.trueGroup.visible = showTrue
    assets.starA.group.visible = !showTrue
    assets.starB.group.visible = !showTrue
    assets.hzA.visible = !showTrue
    assets.hzB.visible = !showTrue

    if (!showTrue) {
      assets.starA.group.position.set(s.posA[0] * AU_TO_SCENE, 0, s.posA[2] * AU_TO_SCENE)
      assets.starB.group.position.set(s.posB[0] * AU_TO_SCENE, 0, s.posB[2] * AU_TO_SCENE)
      const abAttr = assets.abLinkGeo.getAttribute('position') as THREE.BufferAttribute
      abAttr.setXYZ(0, s.posA[0] * AU_TO_SCENE, 0, s.posA[2] * AU_TO_SCENE)
      abAttr.setXYZ(1, s.posB[0] * AU_TO_SCENE, 0, s.posB[2] * AU_TO_SCENE)
      abAttr.needsUpdate = true

      // Schematic compressed Proxima ring (explicitly labeled not-to-scale!)
      const ang = -0.62 + state.timeYr * 0.004
      const rx = 6.1 * (Math.cos(ang) - 0.14)
      const rz = 6.1 * Math.sqrt(1 - 0.14 * 0.14) * Math.sin(ang)
      assets.starC.group.position.set(rx, rz * Math.sin(0.24), rz * Math.cos(0.24))
      assets.starC.halo.scale.setScalar(0.9)
    } else {
      assets.starC.group.position.set(
        s.posProximaTrue[0] * TRUE_SCALE_FACTOR,
        s.posProximaTrue[1] * TRUE_SCALE_FACTOR,
        s.posProximaTrue[2] * TRUE_SCALE_FACTOR,
      )
      assets.starC.halo.scale.setScalar(1.05)
    }

    const now = performance.now()
    if (now - state.hudAt > 180) {
      state.hudAt = now
      onHud({
        timeYr: s.timeYr,
        sepAB: s.sepAB,
        distProximaAu: s.distProximaAu,
        posA: s.posA,
        posB: s.posB,
      })
    }
  })

  return (
    <>
      <color attach="background" args={['#03050c']} />
      <Stars radius={90} depth={50} count={reducedMotion ? 1600 : 3400} factor={2.8} saturation={0.18} fade speed={reducedMotion ? 0 : 0.05} />
      <primitive object={assets.schematicGroup} />
      <primitive object={assets.trueGroup} />
      <primitive object={assets.starA.group}>
        {!trueScale && (
          <Html position={[0, 0.56, 0]} center className="tb-ac-html">
            <span className="tb-ac-tag is-a">α Cen A · 1.10 M☉</span>
          </Html>
        )}
      </primitive>
      <primitive object={assets.starB.group}>
        {!trueScale && (
          <Html position={[0, 0.48, 0]} center className="tb-ac-html">
            <span className="tb-ac-tag is-b">α Cen B · 0.91 M☉</span>
          </Html>
        )}
      </primitive>
      <primitive object={assets.starC.group}>
        <Html position={[0, 0.42, 0]} center className="tb-ac-html">
          <span className="tb-ac-tag is-c">
            {english ? 'Proxima · 0.12 M☉' : '比邻星 · 0.12 M☉'}
          </span>
        </Html>
      </primitive>
      {trueScale && (
        <Html position={[0, 0.65, 0]} center className="tb-ac-html">
          <span className="tb-ac-tag is-a">
            {english ? 'α Cen A+B (23.4 AU)' : 'α Cen A+B (23.4 AU)'}
          </span>
        </Html>
      )}
      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.055}
        minDistance={2.4}
        maxDistance={34}
        autoRotate={!reducedMotion}
        autoRotateSpeed={0.18}
        onStart={() => {
          transitioning.current = false
          onInteract()
        }}
      />
    </>
  )
}
