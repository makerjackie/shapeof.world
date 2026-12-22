import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { buildHeartRig } from '../geometry'
import { loadHraHeart, type HraHeartMount } from '../hra-loader'
import {
  advanceCardiacClock,
  evaluateCardiacFrame,
  type CardiacClock,
  type CardiacFrame,
  type CardiacPartId,
  type HeartState,
} from '../model'

interface HeartSceneProps {
  state: HeartState
  playing: boolean
  anatomyMode: 'hra' | 'procedural'
  resetNonce: number
  frameRef: React.MutableRefObject<CardiacFrame>
  onFrame: (frame: CardiacFrame, rbcLoopT: number) => void
  onValveSound: (sound: 'S1' | 'S2') => void
  onSelectPart: (part: CardiacPartId | null) => void
  onInteract: () => void
  onHraReady: (ready: boolean) => void
}

const CUTAWAY_CAM = new THREE.Vector3(0.55, 0.34, 7.15)
const CUTAWAY_TARGET = new THREE.Vector3(0.0, 0.16, 0.0)
const CIRC_CAM = new THREE.Vector3(0.2, 0.15, 10.6)
const CIRC_TARGET = new THREE.Vector3(0.0, 0.0, 0.0)

export function HeartScene({
  state,
  playing,
  anatomyMode,
  resetNonce,
  frameRef,
  onFrame,
  onValveSound,
  onSelectPart,
  onInteract,
  onHraReady,
}: HeartSceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const stateRef = useRef(state)
  stateRef.current = state
  const playingRef = useRef(playing)
  playingRef.current = playing
  const anatomyModeRef = useRef(anatomyMode)
  anatomyModeRef.current = anatomyMode
  const cbRef = useRef({ onFrame, onValveSound, onSelectPart, onInteract, onHraReady })
  cbRef.current = { onFrame, onValveSound, onSelectPart, onInteract, onHraReady }
  const camTransitionRef = useRef<{ active: boolean; pos: THREE.Vector3; target: THREE.Vector3 }>({
    active: false,
    pos: CUTAWAY_CAM.clone(),
    target: CUTAWAY_TARGET.clone(),
  })

  useEffect(() => {
    if (state.view === 'cutaway') {
      const w = containerRef.current?.clientWidth || window.innerWidth
      const h = containerRef.current?.clientHeight || window.innerHeight
      const asp = w / Math.max(1, h)
      const ps = asp < 0.85 ? Math.min(1.8, 0.96 / Math.max(0.45, asp)) : 1
      camTransitionRef.current = {
        active: true,
        pos: new THREE.Vector3(CUTAWAY_CAM.x * ps, CUTAWAY_CAM.y, CUTAWAY_CAM.z * ps),
        target: CUTAWAY_TARGET.clone(),
      }
    } else if (state.view === 'circulation') {
      camTransitionRef.current = {
        active: true,
        pos: CIRC_CAM.clone(),
        target: CIRC_TARGET.clone(),
      }
    }
  }, [state.view, resetNonce])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const width = container.clientWidth || 800
    const height = container.clientHeight || 600

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(width, height)
    renderer.setClearColor(0x07090b, 1)
    renderer.localClippingEnabled = true
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.24
    renderer.outputColorSpace = THREE.SRGBColorSpace
    container.innerHTML = ''
    container.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    scene.fog = new THREE.FogExp2(0x07090b, 0.032)

    // Subtle dark-crimson radial vignette backdrop dome (eliminates flat dead black!)
    const bgCanvas = document.createElement('canvas')
    bgCanvas.width = 512
    bgCanvas.height = 512
    const bctx = bgCanvas.getContext('2d')!
    const bgGrad = bctx.createRadialGradient(256, 256, 20, 256, 256, 256)
    bgGrad.addColorStop(0, '#1e1014')
    bgGrad.addColorStop(0.55, '#0c0b0e')
    bgGrad.addColorStop(1, '#07090b')
    bctx.fillStyle = bgGrad
    bctx.fillRect(0, 0, 512, 512)
    const bgTex = new THREE.CanvasTexture(bgCanvas)
    bgTex.colorSpace = THREE.SRGBColorSpace
    const bgDome = new THREE.Mesh(
      new THREE.SphereGeometry(28, 24, 16),
      new THREE.MeshBasicMaterial({ map: bgTex, side: THREE.BackSide, depthWrite: false }),
    )
    scene.add(bgDome)

    const aspect = width / height
    const portraitScale = aspect < 0.85 ? Math.min(1.8, 0.96 / Math.max(0.45, aspect)) : 1
    const camera = new THREE.PerspectiveCamera(35, aspect, 0.04, 60)
    camera.position.set(CUTAWAY_CAM.x * portraitScale, CUTAWAY_CAM.y, CUTAWAY_CAM.z * portraitScale)

    const orbit = new OrbitControls(camera, renderer.domElement)
    orbit.enableDamping = true
    orbit.dampingFactor = 0.065
    orbit.minDistance = 2.0
    orbit.maxDistance = 15.0
    orbit.target.copy(CUTAWAY_TARGET)
    orbit.update()

    const stopCamTransition = () => {
      camTransitionRef.current.active = false
      cbRef.current.onInteract()
    }
    orbit.addEventListener('start', stopCamTransition)

    // Cinematic museum-specimen lighting: sculpted key, cool cyan-steel rim, deep oxblood bounce
    const hemi = new THREE.HemisphereLight(0xd8e4f0, 0x46121b, 1.15)
    scene.add(hemi)

    const key = new THREE.DirectionalLight(0xfff0d8, 2.55)
    key.position.set(4.5, 5.2, 5.8)
    scene.add(key)

    const fillFront = new THREE.DirectionalLight(0xf6dcd6, 0.95)
    fillFront.position.set(-1.8, 1.0, 6.2)
    scene.add(fillFront)

    const rimLeft = new THREE.DirectionalLight(0x9ac6e2, 2.0)
    rimLeft.position.set(-5.2, 3.0, -3.2)
    scene.add(rimLeft)

    const rimBack = new THREE.DirectionalLight(0xffcf9e, 1.1)
    rimBack.position.set(2.4, -2.0, -5.4)
    scene.add(rimBack)

    const bounce = new THREE.PointLight(0x9a2632, 1.9, 10)
    bounce.position.set(0.1, -2.0, 2.6)
    scene.add(bounce)

    const heart = buildHeartRig()
    scene.add(heart.root)

    // Rich deep oxblood-crimson biological tissue materials for HuBMAP HRA (zero plastic pink!)
    const makeHraTissue = (color: number, sheenColor: number) =>
      new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.44,
        metalness: 0.02,
        clearcoat: 0.24,
        clearcoatRoughness: 0.36,
        sheen: 0.28,
        sheenColor: new THREE.Color(sheenColor),
        sheenRoughness: 0.68,
        emissive: new THREE.Color(0x1e060b),
        emissiveIntensity: 0.28,
        side: THREE.DoubleSide,
        clippingPlanes: [heart.clipPlane],
      })
    const hraLvMat = makeHraTissue(0x881f29, 0xc86464)
    const hraRvMat = makeHraTissue(0x6e2436, 0xb06478)
    const hraSepMat = makeHraTissue(0x7c1c28, 0xbe5a5c)
    const hraRaMat = makeHraTissue(0x642235, 0xa66276)
    const hraLaMat = makeHraTissue(0x82202e, 0xc46068)
    const hraValveMat = new THREE.MeshPhysicalMaterial({
      color: 0xdccfb8,
      roughness: 0.46,
      metalness: 0.0,
      clearcoat: 0.2,
      sheen: 0.22,
      sheenColor: new THREE.Color(0xfff4e0),
      side: THREE.DoubleSide,
      clippingPlanes: [heart.clipPlane],
    })

    let hraMount: HraHeartMount | null = null
    const hraTask = loadHraHeart(
      {
        lvMat: hraLvMat,
        rvMat: hraRvMat,
        septumMat: hraSepMat,
        raMat: hraRaMat,
        laMat: hraLaMat,
        valveMat: hraValveMat,
      },
      (mount) => {
        hraMount = mount
        heart.hraSlot.add(mount.group)
        cbRef.current.onHraReady(true)
      },
      () => {
        cbRef.current.onHraReady(false)
      },
    )

    // Subtle atmospheric dark-field micro-motes
    const dustCount = 180
    const dustPos = new Float32Array(dustCount * 3)
    for (let i = 0; i < dustCount; i++) {
      const r = 3.2 + Math.random() * 6.5
      const theta = Math.random() * Math.PI * 2
      const phi = Math.acos(2 * Math.random() - 1)
      dustPos[i * 3] = r * Math.sin(phi) * Math.cos(theta)
      dustPos[i * 3 + 1] = r * Math.cos(phi) * 0.85
      dustPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta)
    }
    const dustGeo = new THREE.BufferGeometry()
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3))
    const dustMat = new THREE.PointsMaterial({
      color: 0xd8c8b8,
      size: 0.032,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    })
    const dust = new THREE.Points(dustGeo, dustMat)
    scene.add(dust)

    // Direct 3D anatomical part picking
    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()
    let downX = 0
    let downY = 0
    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX
      downY = e.clientY
    }
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return
      const rect = renderer.domElement.getBoundingClientRect()
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)
      const targets =
        hraMount && anatomyModeRef.current === 'hra'
          ? [...hraMount.pickables, ...heart.pickables]
          : heart.pickables
      const hits = raycaster.intersectObjects(targets, true)
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object
        while (obj) {
          if (obj.userData.partId) {
            cbRef.current.onSelectPart(obj.userData.partId as CardiacPartId)
            cbRef.current.onInteract()
            return
          }
          obj = obj.parent
        }
      }
    }
    renderer.domElement.addEventListener('pointerdown', onPointerDown)
    renderer.domElement.addEventListener('pointerup', onPointerUp)

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth
      const h = container.clientHeight || window.innerHeight
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    }
    window.addEventListener('resize', onResize)
    const ro = new ResizeObserver(onResize)
    ro.observe(container)

    let raf = 0
    let lastTs = performance.now()
    let elapsedSec = 0
    let rbcLoopT = 0
    let lastEmitTs = 0
    let clock: CardiacClock = { phase: 0.22, beatIndex: 0 }
    const ridePos = new THREE.Vector3()
    const rideAhead = new THREE.Vector3()
    const ischemicTint = new THREE.Color(0x280d22)

    const tick = (ts: number) => {
      raf = requestAnimationFrame(tick)
      const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000))
      lastTs = ts

      const st = stateRef.current
      if (playingRef.current) {
        elapsedSec += dt
        const step = advanceCardiacClock(clock, dt, st.heartRate, st.rhythm, st.slowMo)
        clock = step.clock
        if (step.crossedS1) cbRef.current.onValveSound('S1')
        if (step.crossedS2) cbRef.current.onValveSound('S2')
        rbcLoopT = (rbcLoopT + dt * 0.075 * (st.heartRate / 72)) % 1
      }

      const frame = evaluateCardiacFrame(clock.phase, clock.beatIndex, st.heartRate, st.rhythm, st.occlusion)
      frameRef.current = frame

      // Live ischemia + selection feedback on real HRA chambers
      const isch = frame.ischemia
      hraLvMat.color.setHex(0x881f29).lerp(ischemicTint, Math.max(isch.anteriorLv * 0.85, isch.lateralLv * 0.72))
      hraRvMat.color.setHex(0x6e2436).lerp(ischemicTint, isch.inferiorRv * 0.82)
      hraSepMat.color.setHex(0x7c1c28).lerp(ischemicTint, isch.septum * 0.78)

      const sel = st.selectedPart
      const tintSel = (m: THREE.MeshPhysicalMaterial, id: CardiacPartId) => {
        m.emissive.setHex(sel === id ? 0xffb838 : 0x1e060b)
        m.emissiveIntensity = sel === id ? 0.65 : 0.28
      }
      tintSel(hraLvMat, 'lv')
      tintSel(hraRvMat, 'rv')
      tintSel(hraSepMat, 'septum')
      tintSel(hraRaMat, 'ra')
      tintSel(hraLaMat, 'la')

      heart.update(frame, elapsedSec, st.cut, st.view, hraMount ? anatomyModeRef.current : 'procedural', {
        showConduction: st.showConduction,
        showFlow: st.showFlow,
        showCoronary: st.showCoronary,
        selectedPart: st.selectedPart,
      })

      dust.rotation.y = elapsedSec * 0.012

      if (st.view === 'rbc-ride') {
        orbit.enabled = false
        heart.rbcRideCurve.getPointAt(rbcLoopT, ridePos)
        heart.rbcRideCurve.getPointAt((rbcLoopT + 0.05) % 1, rideAhead)
        // Float slightly anterior-outward from the centerline so camera glides cleanly without clipping vessel walls
        ridePos.z += 0.95
        ridePos.y += 0.12
        camera.position.lerp(ridePos, Math.min(1, dt * 5 + 0.08))
        camera.lookAt(rideAhead)
      } else {
        orbit.enabled = true
        if (camTransitionRef.current.active) {
          camera.position.lerp(camTransitionRef.current.pos, Math.min(1, dt * 4.5))
          orbit.target.lerp(camTransitionRef.current.target, Math.min(1, dt * 4.5))
          if (camera.position.distanceTo(camTransitionRef.current.pos) < 0.04) {
            camTransitionRef.current.active = false
          }
        }
        orbit.update()
      }

      renderer.render(scene, camera)

      if (ts - lastEmitTs >= 65) {
        lastEmitTs = ts
        cbRef.current.onFrame(frame, rbcLoopT)
      }
    }

    raf = requestAnimationFrame(tick)

    return () => {
      hraTask.cancel()
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', onResize)
      ro.disconnect()
      orbit.removeEventListener('start', stopCamTransition)
      orbit.dispose()
      renderer.domElement.removeEventListener('pointerdown', onPointerDown)
      renderer.domElement.removeEventListener('pointerup', onPointerUp)
      bgTex.dispose()
      bgDome.geometry.dispose()
      ;(bgDome.material as THREE.Material).dispose()
      dustGeo.dispose()
      dustMat.dispose()
      hraLvMat.dispose()
      hraRvMat.dispose()
      hraSepMat.dispose()
      hraRaMat.dispose()
      hraLaMat.dispose()
      hraValveMat.dispose()
      hraMount?.dispose()
      heart.dispose()
      renderer.dispose()
    }
  }, [frameRef])

  return <div ref={containerRef} className="heart-canvas-host" />
}
