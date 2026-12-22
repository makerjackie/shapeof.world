import {useEffect, useMemo, useRef, useState} from "react"
import * as THREE from "three"
import type {GpuBandwidthSceneProps, LlmDeviceBenchmark, LlmGpuHardwareData} from "../types"
import "./GpuBandwidthScene.css"

const PREFILL_BATCH = 256
const CORE_COLS = 16
const CORE_ROWS = 12
const CORE_COUNT = CORE_COLS * CORE_ROWS
const PACKET_COUNT = 260
const BUS_LANES = 4
const DEFAULT_YAW = -0.32
const DEFAULT_PITCH = 0.44
const DEFAULT_DIST = 16.5

interface SceneAnchorRefs {
  hbm: HTMLDivElement | null
  bus: HTMLDivElement | null
  core: HTMLDivElement | null
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}

function formatShape(shape: [number, number]): string {
  return `[${shape[0].toLocaleString("en-US")},${shape[1].toLocaleString("en-US")}]`
}

function formatMs(ms: number): string {
  if (!Number.isFinite(ms)) return "—"
  if (ms < 1) return `${ms.toFixed(2)}`
  if (ms < 10) return `${ms.toFixed(2)}`
  if (ms < 100) return `${ms.toFixed(1)}`
  return `${Math.round(ms)}`
}

function formatTokS(v: number): string {
  if (!Number.isFinite(v)) return "—"
  if (v >= 1000) return `${(v / 1000).toFixed(2)}k`
  if (v >= 100) return `${Math.round(v)}`
  return v.toFixed(1)
}

function formatPct(fraction: number): string {
  const pct = fraction * 100
  if (pct < 1) return `${pct.toFixed(2)}%`
  if (pct < 10) return `${pct.toFixed(1)}%`
  return `${Math.round(pct)}%`
}

function deriveMetrics(hardware: LlmGpuHardwareData, device: LlmDeviceBenchmark) {
  const weightBytes = hardware.bf16Bytes > 0 ? hardware.bf16Bytes : hardware.bf16MB * 1e6
  const bwBytesPerSec = Math.max(1, device.bandwidthGBs) * 1e9
  const transferMs = (weightBytes / bwBytesPerSec) * 1000
  const theoreticalDecodeTokS = bwBytesPerSec / Math.max(1, weightBytes)

  // First-order Roofline approximation: ~2 * params FLOPs per token, reading bf16 weight bytes once per batch
  const decodeIntensity = (2 * hardware.params) / Math.max(1, weightBytes)
  const prefillIntensity = decodeIntensity * PREFILL_BATCH
  const ridgePoint =
    device.peakTflopsBf16 > 0
      ? (device.peakTflopsBf16 * 1e12) / bwBytesPerSec
      : 100

  const decodeUtil = clamp(decodeIntensity / Math.max(1, ridgePoint), 0.002, 1)
  const prefillUtil = clamp(prefillIntensity / Math.max(1, ridgePoint), 0.04, 1)

  const embedShare =
    hardware.params > 0 ? hardware.embeddingParams / hardware.params : 0.276
  const qParams = hardware.shapes.qProj[0] * hardware.shapes.qProj[1]
  const kParams = hardware.shapes.kProj[0] * hardware.shapes.kProj[1]
  const vParams = hardware.shapes.vProj[0] * hardware.shapes.vProj[1]
  const oParams = hardware.shapes.oProj[0] * hardware.shapes.oProj[1]
  const ffnParams =
    hardware.shapes.ffnGate[0] * hardware.shapes.ffnGate[1] +
    hardware.shapes.ffnUp[0] * hardware.shapes.ffnUp[1] +
    hardware.shapes.ffnDown[0] * hardware.shapes.ffnDown[1]
  const layerTotal = Math.max(1, qParams + kParams + vParams + oParams + ffnParams)
  const attnShareOfLayer = (qParams + kParams + vParams + oParams) / layerTotal

  return {
    weightBytes,
    transferMs,
    theoreticalDecodeTokS,
    decodeIntensity,
    prefillIntensity,
    ridgePoint,
    decodeUtil,
    prefillUtil,
    embedShare,
    attnShareOfLayer,
  }
}

interface PacketSeed {
  lane: number
  phase: number
  speedMul: number
  yJitter: number
}

function createPacketSeeds(count: number): PacketSeed[] {
  const seeds: PacketSeed[] = []
  let s = 1337
  const rand = () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
  for (let i = 0; i < count; i++) {
    seeds.push({
      lane: i % BUS_LANES,
      phase: (i / count + rand() * 0.14) % 1,
      speedMul: 0.85 + rand() * 0.35,
      yJitter: (rand() - 0.5) * 0.14,
    })
  }
  return seeds
}

/** Graceful 2D isometric fallback when WebGL is unavailable or context is lost */
function startCanvas2DFallback(
  canvas: HTMLCanvasElement,
  viewport: HTMLDivElement,
  getMode: () => "decode" | "prefill",
  getMetrics: () => ReturnType<typeof deriveMetrics>,
  getLayers: () => number,
  getViewState: () => {yaw: number; pitch: number; zoom: number},
  anchors: SceneAnchorRefs,
  reducedMotion: boolean,
): () => void {
  const ctx = canvas.getContext("2d")
  if (!ctx) return () => {}

  let width = 800
  let height = 400
  const resize = () => {
    const rect = viewport.getBoundingClientRect()
    width = Math.max(240, rect.width)
    height = Math.max(220, rect.height)
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }
  resize()

  const ro = new ResizeObserver(resize)
  ro.observe(viewport)

  const packets = createPacketSeeds(72)
  let rafId = 0
  let last = performance.now()
  let t = 0

  const proj = (x: number, y: number, z: number, yawOffset: number, pitchOffset: number, scale: number) => {
    const cy = Math.cos(yawOffset)
    const sy = Math.sin(yawOffset)
    const rx = x * cy - z * sy
    const rz = x * sy + z * cy
    const isoAngle = clamp(0.46 + pitchOffset * 0.35, 0.25, 0.72)
    const sx = width * 0.5 + (rx - rz * 0.48) * scale
    const sy2 = height * 0.58 + (rz * isoAngle + rx * 0.16 - y) * scale
    return {x: sx, y: sy2}
  }

  const drawBox = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    topCol: string,
    leftCol: string,
    rightCol: string,
    strokeCol: string | null,
    yaw: number,
    pitch: number,
    scale: number,
  ) => {
    const x0 = x - w / 2
    const x1 = x + w / 2
    const y0 = y
    const y1 = y + h
    const z0 = z - d / 2
    const z1 = z + d / 2

    const p001 = proj(x0, y0, z1, yaw, pitch, scale)
    const p101 = proj(x1, y0, z1, yaw, pitch, scale)
    const p100 = proj(x1, y0, z0, yaw, pitch, scale)
    const p011 = proj(x0, y1, z1, yaw, pitch, scale)
    const p111 = proj(x1, y1, z1, yaw, pitch, scale)
    const p110 = proj(x1, y1, z0, yaw, pitch, scale)
    const p010 = proj(x0, y1, z0, yaw, pitch, scale)

    // Left (front +z)
    ctx.beginPath()
    ctx.moveTo(p001.x, p001.y)
    ctx.lineTo(p101.x, p101.y)
    ctx.lineTo(p111.x, p111.y)
    ctx.lineTo(p011.x, p011.y)
    ctx.closePath()
    ctx.fillStyle = leftCol
    ctx.fill()
    if (strokeCol) {
      ctx.strokeStyle = strokeCol
      ctx.lineWidth = 0.7
      ctx.stroke()
    }

    // Right (+x)
    ctx.beginPath()
    ctx.moveTo(p101.x, p101.y)
    ctx.lineTo(p100.x, p100.y)
    ctx.lineTo(p110.x, p110.y)
    ctx.lineTo(p111.x, p111.y)
    ctx.closePath()
    ctx.fillStyle = rightCol
    ctx.fill()
    if (strokeCol) ctx.stroke()

    // Top (+y)
    ctx.beginPath()
    ctx.moveTo(p011.x, p011.y)
    ctx.lineTo(p111.x, p111.y)
    ctx.lineTo(p110.x, p110.y)
    ctx.lineTo(p010.x, p010.y)
    ctx.closePath()
    ctx.fillStyle = topCol
    ctx.fill()
    if (strokeCol) ctx.stroke()
  }

  const placeAnchor = (el: HTMLDivElement | null, x: number, y: number, z: number, yaw: number, pitch: number, scale: number) => {
    if (!el) return
    const p = proj(x, y, z, yaw, pitch, scale)
    el.style.left = `${clamp(p.x, 48, width - 48)}px`
    el.style.top = `${clamp(p.y, 44, height - 24)}px`
    el.style.opacity = "1"
  }

  const render = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (!reducedMotion) t += dt

    const mode = getMode()
    const m = getMetrics()
    const layers = getLayers()
    const vs = getViewState()
    const yaw = vs.yaw - DEFAULT_YAW
    const pitch = vs.pitch - DEFAULT_PITCH
    const scale = Math.min(width / 15.5, height / 7.8) * vs.zoom

    ctx.clearRect(0, 0, width, height)

    // Subtle floor grid
    ctx.save()
    ctx.strokeStyle = "rgba(137, 180, 207, 0.09)"
    ctx.lineWidth = 1
    for (let gx = -7; gx <= 7; gx += 1.4) {
      const a = proj(gx, -0.02, -3.6, yaw, pitch, scale)
      const b = proj(gx, -0.02, 3.6, yaw, pitch, scale)
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.stroke()
    }
    for (let gz = -3.6; gz <= 3.6; gz += 1.2) {
      const a = proj(-7, -0.02, gz, yaw, pitch, scale)
      const b = proj(7, -0.02, gz, yaw, pitch, scale)
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.stroke()
    }
    ctx.restore()

    // HBM wall (left)
    const wallX = -4.6
    const wallH = 4.2
    const embedH = wallH * m.embedShare
    drawBox(wallX, -0.22, 0, 3.1, 0.22, 4.1, "#1e2f40", "#13202d", "#0e1924", "rgba(137,180,207,0.22)", yaw, pitch, scale)
    drawBox(
      wallX,
      0,
      0,
      2.65,
      embedH,
      3.5,
      "rgba(235,168,118,0.85)",
      "rgba(186,118,74,0.82)",
      "rgba(138,84,52,0.82)",
      "rgba(255,212,175,0.45)",
      yaw,
      pitch,
      scale,
    )

    const scanIdx = (t * (mode === "decode" ? 9 : 4.2)) % layers
    const layerStep = (wallH - embedH - 0.14) / layers
    const layerH = Math.max(0.055, layerStep * 0.78)
    for (let i = 0; i < layers; i++) {
      const y = embedH + 0.08 + i * layerStep
      const dist = Math.abs(i - scanIdx)
      const active = Math.max(0, 1 - Math.min(dist, layers - dist) / 2.2)
      const topC = active > 0.3
        ? mode === "decode" ? "#f2b886" : "#7ad9ab"
        : "#3f6982"
      const frontC = active > 0.3
        ? mode === "decode" ? "#c77d4b" : "#409c72"
        : "#27475d"
      const sideC = active > 0.3
        ? mode === "decode" ? "#915532" : "#2d7052"
        : "#1c3445"
      drawBox(wallX, y, 0, 2.55, layerH, 3.4, topC, frontC, sideC, null, yaw, pitch, scale)
    }

    // Data bus tracks & streaming packets
    const busColor = mode === "decode" ? "rgba(229,152,102,0.22)" : "rgba(82,183,136,0.22)"
    for (let l = 0; l < BUS_LANES; l++) {
      const lz = (l - (BUS_LANES - 1) / 2) * 0.88
      const a = proj(-3.1, 0.52, lz, yaw, pitch, scale)
      const b = proj(1.85, 0.52, lz, yaw, pitch, scale)
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.strokeStyle = busColor
      ctx.lineWidth = mode === "decode" ? 9 : 6
      ctx.lineCap = "round"
      ctx.stroke()

      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.strokeStyle = mode === "decode" ? "rgba(245,180,126,0.55)" : "rgba(116,220,170,0.5)"
      ctx.lineWidth = 1.2
      ctx.stroke()
    }

    for (let i = 0; i < packets.length; i++) {
      const pk = packets[i]
      const speed = mode === "decode" ? 0.34 : 0.78
      const u = (pk.phase + t * speed * pk.speedMul) % 1
      const px = -3.05 + u * 4.9
      const lz = (pk.lane - (BUS_LANES - 1) / 2) * 0.88
      const py = 0.56 + pk.yJitter + Math.sin(u * Math.PI * 2 + pk.lane) * 0.05
      const p = proj(px, py, lz, yaw, pitch, scale)
      const r = mode === "decode" ? 4.2 : 3.2
      ctx.fillStyle = mode === "decode"
        ? i % 3 === 0 ? "#e06c6c" : "#f2a66f"
        : i % 3 === 0 ? "#89f0c1" : "#52b788"
      ctx.beginPath()
      if (typeof ctx.roundRect === "function") { ctx.roundRect(p.x - r * 1.4, p.y - r * 0.7, r * 2.8, r * 1.4, 2) } else { ctx.rect(p.x - r * 1.4, p.y - r * 0.7, r * 2.8, r * 1.4) }
      ctx.fill()
    }

    // GPU core substrate & 16x12 array (right)
    const coreCenterX = 4.35
    drawBox(coreCenterX, -0.22, 0, 5.1, 0.22, 4.1, "#1b2b39", "#12202c", "#0c1721", "rgba(137,180,207,0.28)", yaw, pitch, scale)

    const colSpan = 4.45
    const rowSpan = 3.45
    for (let r = 0; r < CORE_ROWS; r++) {
      for (let c = 0; c < CORE_COLS; c++) {
        const cx = coreCenterX - colSpan / 2 + (c / (CORE_COLS - 1)) * colSpan
        const cz = -rowSpan / 2 + (r / (CORE_ROWS - 1)) * rowSpan
        const hash = ((c * 37 + r * 91) % 100) / 100
        let lit = 0
        if (mode === "decode") {
          const wave = Math.sin(t * 5.2 + hash * Math.PI * 4)
          lit = hash < 0.08 && wave > 0.1 ? 0.85 : hash < 0.16 && wave > 0.65 ? 0.45 : 0.06
        } else {
          const wave = 0.5 + 0.5 * Math.sin(t * 6.5 - c * 0.42 + r * 0.24)
          lit = 0.42 + 0.58 * wave
        }
        const h = 0.08 + lit * (mode === "prefill" ? 0.62 : 0.34)
        const topC = mode === "prefill"
          ? lit > 0.72 ? "#94f2c3" : "#42a87b"
          : lit > 0.5 ? "#f5be8a" : "#223445"
        const frontC = mode === "prefill"
          ? lit > 0.72 ? "#42a87b" : "#2a6f54"
          : lit > 0.5 ? "#c9814d" : "#182633"
        const sideC = mode === "prefill" ? "#1d4f3d" : "#121d28"
        drawBox(cx, 0, cz, 0.2, h, 0.2, topC, frontC, sideC, null, yaw, pitch, scale)
      }
    }

    placeAnchor(anchors.hbm, wallX, wallH + 0.48, 0, yaw, pitch, scale)
    placeAnchor(anchors.bus, -0.6, 1.32, 0, yaw, pitch, scale)
    placeAnchor(anchors.core, coreCenterX, 1.38, 0, yaw, pitch, scale)

    rafId = requestAnimationFrame(render)
  }

  rafId = requestAnimationFrame(render)
  return () => {
    cancelAnimationFrame(rafId)
    ro.disconnect()
  }
}

export function GpuBandwidthScene({
  hardware,
  locale,
  mode,
  deviceId,
  onModeChange,
  onDeviceChange,
  compact = false,
}: GpuBandwidthSceneProps) {
  const isEn = locale === "en"
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const hbmLabelRef = useRef<HTMLDivElement | null>(null)
  const busLabelRef = useRef<HTMLDivElement | null>(null)
  const coreLabelRef = useRef<HTMLDivElement | null>(null)

  const [engine, setEngine] = useState<"webgl" | "canvas2d">("webgl")

  const activeDevice = useMemo<LlmDeviceBenchmark>(() => {
    return (
      hardware.devices.find((d) => d.id === deviceId) ??
      hardware.devices[0] ?? {
        id: "fallback",
        labelZh: "参考设备",
        labelEn: "Reference",
        kind: "calculated",
        bandwidthGBs: 100,
        peakTflopsBf16: 10,
        noteZh: "按公开参数计算",
        noteEn: "Calculated from public specs",
      }
    )
  }, [hardware.devices, deviceId])

  const metrics = useMemo(
    () => deriveMetrics(hardware, activeDevice),
    [hardware, activeDevice],
  )

  const modeRef = useRef(mode)
  modeRef.current = mode
  const metricsRef = useRef(metrics)
  metricsRef.current = metrics
  const layersRef = useRef(hardware.layers)
  layersRef.current = hardware.layers

  // Shared camera orbit state for pointer drag / wheel / reset
  const orbitRef = useRef({
    yaw: DEFAULT_YAW,
    pitch: DEFAULT_PITCH,
    zoom: 1,
    targetYaw: DEFAULT_YAW,
    targetPitch: DEFAULT_PITCH,
    targetZoom: 1,
    dragging: false,
    lastX: 0,
    lastY: 0,
    interactedAt: -10,
  })

  const resetCamera = () => {
    orbitRef.current.targetYaw = DEFAULT_YAW
    orbitRef.current.targetPitch = DEFAULT_PITCH
    orbitRef.current.targetZoom = 1
  }

  // Pointer & wheel interactions
  useEffect(() => {
    const vp = viewportRef.current
    if (!vp) return

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === "mouse") return
      orbitRef.current.dragging = true
      orbitRef.current.lastX = e.clientX
      orbitRef.current.lastY = e.clientY
      orbitRef.current.interactedAt = performance.now()
      try {
        vp.setPointerCapture(e.pointerId)
      } catch {
        // Ignore capture errors in synthetic test environments
      }
    }

    const onMove = (e: PointerEvent) => {
      if (!orbitRef.current.dragging) return
      const dx = e.clientX - orbitRef.current.lastX
      const dy = e.clientY - orbitRef.current.lastY
      orbitRef.current.lastX = e.clientX
      orbitRef.current.lastY = e.clientY
      orbitRef.current.targetYaw = clamp(orbitRef.current.targetYaw + dx * 0.0065, -1.15, 0.72)
      orbitRef.current.targetPitch = clamp(orbitRef.current.targetPitch + dy * 0.0055, 0.16, 1.05)
      orbitRef.current.interactedAt = performance.now()
    }

    const onUp = (e: PointerEvent) => {
      orbitRef.current.dragging = false
      try {
        if (vp.hasPointerCapture(e.pointerId)) vp.releasePointerCapture(e.pointerId)
      } catch {
        // Ignore
      }
    }

    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const factor = e.deltaY > 0 ? 0.93 : 1.07
      orbitRef.current.targetZoom = clamp(orbitRef.current.targetZoom * factor, 0.72, 1.48)
      orbitRef.current.interactedAt = performance.now()
    }

    vp.addEventListener("pointerdown", onDown)
    vp.addEventListener("pointermove", onMove)
    vp.addEventListener("pointerup", onUp)
    vp.addEventListener("pointercancel", onUp)
    vp.addEventListener("wheel", onWheel, {passive: false})

    return () => {
      vp.removeEventListener("pointerdown", onDown)
      vp.removeEventListener("pointermove", onMove)
      vp.removeEventListener("pointerup", onUp)
      vp.removeEventListener("pointercancel", onUp)
      vp.removeEventListener("wheel", onWheel)
    }
  }, [])

  // Three.js WebGL renderer with automatic Canvas2D fallback
  useEffect(() => {
    const vp = viewportRef.current
    const canvas = canvasRef.current
    if (!vp || !canvas) return

    const reducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches

    const anchors: SceneAnchorRefs = {
      hbm: hbmLabelRef.current,
      bus: busLabelRef.current,
      core: coreLabelRef.current,
    }

    if (engine === "canvas2d") {
      return startCanvas2DFallback(
        canvas,
        vp,
        () => modeRef.current,
        () => metricsRef.current,
        () => layersRef.current,
        () => orbitRef.current,
        anchors,
        reducedMotion,
      )
    }

    let renderer: THREE.WebGLRenderer | null = null
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      })
    } catch {
      setEngine("canvas2d")
      return
    }

    const onContextLost = (e: Event) => {
      e.preventDefault()
      setEngine("canvas2d")
    }
    canvas.addEventListener("webglcontextlost", onContextLost, false)

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.12

    const scene = new THREE.Scene()
    scene.fog = new THREE.FogExp2(0x080e16, 0.026)

    const camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.2, 80)

    // Collections to dispose cleanly on unmount
    const disposablesGeo: THREE.BufferGeometry[] = []
    const disposablesMat: THREE.Material[] = []
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      disposablesGeo.push(g)
      return g
    }
    const trackMat = <T extends THREE.Material>(m: T): T => {
      disposablesMat.push(m)
      return m
    }

    // Lighting — restrained museum lighting rig
    const hemi = new THREE.HemisphereLight(0x9bc4e2, 0x0b121b, 0.92)
    scene.add(hemi)

    const key = new THREE.DirectionalLight(0xeef6fc, 1.45)
    key.position.set(-7, 13, 10)
    scene.add(key)

    const rim = new THREE.DirectionalLight(0x5da9e0, 0.85)
    rim.position.set(10, 6, -9)
    scene.add(rim)

    const hbmGlow = new THREE.PointLight(0xe59866, 2.2, 11, 2)
    hbmGlow.position.set(-4.8, 2.1, 2.2)
    scene.add(hbmGlow)

    const coreGlow = new THREE.PointLight(0x52b788, 1.4, 12, 2)
    coreGlow.position.set(4.5, 2.0, 1.8)
    scene.add(coreGlow)

    // Floor plinth + instrument grid
    const grid = new THREE.GridHelper(28, 28, 0x264154, 0x132230)
    grid.position.y = -0.34
    const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material]
    gridMats.forEach((m) => {
      m.transparent = true
      m.opacity = 0.55
      trackMat(m)
    })
    trackGeo(grid.geometry)
    scene.add(grid)

    const deckGeo = trackGeo(new THREE.BoxGeometry(15.6, 0.14, 6.2))
    const deckMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0c1520,
        metalness: 0.55,
        roughness: 0.42,
      }),
    )
    const deck = new THREE.Mesh(deckGeo, deckMat)
    deck.position.set(0, -0.26, 0)
    scene.add(deck)

    // Subtle center focus ring on deck
    const ringGeo = trackGeo(new THREE.RingGeometry(1.1, 1.16, 48))
    const ringMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x89b4cf,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
      }),
    )
    const ring = new THREE.Mesh(ringGeo, ringMat)
    ring.rotation.x = -Math.PI / 2
    ring.position.set(-0.55, -0.18, 0)
    scene.add(ring)

    // --- LEFT: HBM / Memory matrix wall ---
    const hbmGroup = new THREE.Group()
    hbmGroup.position.set(-4.85, -0.18, 0)
    scene.add(hbmGroup)

    const hbmBaseGeo = trackGeo(new THREE.BoxGeometry(3.15, 0.24, 4.35))
    const hbmBaseMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x162433,
        metalness: 0.65,
        roughness: 0.35,
      }),
    )
    const hbmBase = new THREE.Mesh(hbmBaseGeo, hbmBaseMat)
    hbmBase.position.y = 0.12
    hbmGroup.add(hbmBase)

    const wallTotalH = 4.4
    const curMetrics = metricsRef.current
    const embedH = clamp(wallTotalH * curMetrics.embedShare, 0.75, 1.65)
    const layers = Math.max(1, layersRef.current)

    // Shared Embedding / lm_head block ([151936, 896], 27.6%)
    const embedGeo = trackGeo(new THREE.BoxGeometry(2.65, embedH, 3.6))
    const embedMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x8c5533,
        emissive: 0xe59866,
        emissiveIntensity: 0.26,
        metalness: 0.35,
        roughness: 0.38,
      }),
    )
    const embedMesh = new THREE.Mesh(embedGeo, embedMat)
    embedMesh.position.y = 0.24 + embedH / 2
    hbmGroup.add(embedMesh)

    const embedEdgeGeo = trackGeo(new THREE.EdgesGeometry(embedGeo))
    const embedEdgeMat = trackMat(
      new THREE.LineBasicMaterial({
        color: 0xf7cca0,
        transparent: true,
        opacity: 0.68,
      }),
    )
    const embedEdges = new THREE.LineSegments(embedEdgeGeo, embedEdgeMat)
    embedEdges.position.copy(embedMesh.position)
    hbmGroup.add(embedEdges)

    // 24 Transformer layers split proportionally into Attention (q/k/v/o) + FFN (gate/up/down)
    const stackBottom = 0.24 + embedH + 0.12
    const stackH = wallTotalH - embedH - 0.18
    const layerStep = stackH / layers
    const layerThick = Math.max(0.055, layerStep * 0.74)
    const layerDepth = 3.52
    const attnDepth = clamp(layerDepth * curMetrics.attnShareOfLayer * 1.45, 0.65, 1.25)
    const ffnDepth = layerDepth - attnDepth - 0.08

    const attnGeo = trackGeo(new THREE.BoxGeometry(2.55, layerThick, attnDepth))
    const ffnGeo = trackGeo(new THREE.BoxGeometry(2.55, layerThick, ffnDepth))

    const attnMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x5c96b8,
        emissive: 0x4b8eb5,
        emissiveIntensity: 0.18,
        metalness: 0.38,
        roughness: 0.34,
      }),
    )
    const ffnMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x2f536b,
        emissive: 0x3b6f8f,
        emissiveIntensity: 0.12,
        metalness: 0.32,
        roughness: 0.42,
      }),
    )

    const attnInst = new THREE.InstancedMesh(attnGeo, attnMat, layers)
    const ffnInst = new THREE.InstancedMesh(ffnGeo, ffnMat, layers)
    attnInst.instanceMatrix.setUsage(THREE.StaticDrawUsage)
    ffnInst.instanceMatrix.setUsage(THREE.StaticDrawUsage)

    const dummy = new THREE.Object3D()
    for (let i = 0; i < layers; i++) {
      const y = stackBottom + i * layerStep + layerThick / 2
      dummy.position.set(0, y, -layerDepth / 2 + attnDepth / 2)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      attnInst.setMatrixAt(i, dummy.matrix)

      dummy.position.set(0, y, layerDepth / 2 - ffnDepth / 2)
      dummy.updateMatrix()
      ffnInst.setMatrixAt(i, dummy.matrix)
    }
    attnInst.instanceMatrix.needsUpdate = true
    ffnInst.instanceMatrix.needsUpdate = true
    hbmGroup.add(attnInst)
    hbmGroup.add(ffnInst)

    // Scanning readout frame gliding across 24 layers
    const scanGeo = trackGeo(new THREE.BoxGeometry(2.84, Math.max(0.11, layerStep * 1.1), 3.84))
    const scanMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xf2b37c,
        transparent: true,
        opacity: 0.24,
        wireframe: false,
      }),
    )
    const scanBar = new THREE.Mesh(scanGeo, scanMat)
    scanBar.position.y = stackBottom
    hbmGroup.add(scanBar)

    const scanEdgeGeo = trackGeo(new THREE.EdgesGeometry(scanGeo))
    const scanEdgeMat = trackMat(
      new THREE.LineBasicMaterial({
        color: 0xffd1a3,
        transparent: true,
        opacity: 0.85,
      }),
    )
    const scanEdge = new THREE.LineSegments(scanEdgeGeo, scanEdgeMat)
    scanBar.add(scanEdge)

    // Vertical structural corner rails for HBM cabinet
    const railGeo = trackGeo(new THREE.BoxGeometry(0.06, wallTotalH + 0.34, 0.06))
    const railMat = trackMat(
      new THREE.MeshStandardMaterial({color: 0x3b5970, metalness: 0.8, roughness: 0.28}),
    )
    const railPositions: Array<[number, number]> = [
      [-1.42, -1.96],
      [1.42, -1.96],
      [-1.42, 1.96],
      [1.42, 1.96],
    ]
    for (const [rx, rz] of railPositions) {
      const rail = new THREE.Mesh(railGeo, railMat)
      rail.position.set(rx, 0.24 + wallTotalH / 2, rz)
      hbmGroup.add(rail)
    }

    // --- MIDDLE: High-speed memory bus ---
    const busGroup = new THREE.Group()
    scene.add(busGroup)

    const busStartX = -3.35
    const busEndX = 1.9
    const busLen = busEndX - busStartX
    const busCenterX = (busStartX + busEndX) / 2
    const busY = 0.62

    const conduitGeo = trackGeo(new THREE.BoxGeometry(busLen, 0.14, 0.56))
    const conduitMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x162b3b,
        emissive: 0xe59866,
        emissiveIntensity: 0.18,
        transparent: true,
        opacity: 0.48,
        metalness: 0.3,
        roughness: 0.22,
      }),
    )
    const railStripGeo = trackGeo(new THREE.BoxGeometry(busLen, 0.03, 0.04))
    const railStripMat = trackMat(
      new THREE.MeshBasicMaterial({color: 0x89b4cf, transparent: true, opacity: 0.38}),
    )
    for (let l = 0; l < BUS_LANES; l++) {
      const lz = (l - (BUS_LANES - 1) / 2) * 0.92
      const conduit = new THREE.Mesh(conduitGeo, conduitMat)
      conduit.position.set(busCenterX, busY, lz)
      busGroup.add(conduit)

      const s1 = new THREE.Mesh(railStripGeo, railStripMat)
      s1.position.set(busCenterX, busY + 0.08, lz - 0.28)
      busGroup.add(s1)
      const s2 = new THREE.Mesh(railStripGeo, railStripMat)
      s2.position.set(busCenterX, busY + 0.08, lz + 0.28)
      busGroup.add(s2)
    }

    // Streaming weight packets (InstancedMesh)
    const packetSeeds = createPacketSeeds(PACKET_COUNT)
    const packetGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.09, 0.16))
    const packetMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.92,
      }),
    )
    const packetInst = new THREE.InstancedMesh(packetGeo, packetMat, PACKET_COUNT)
    packetInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    const packetColors = new Float32Array(PACKET_COUNT * 3)
    packetInst.instanceColor = new THREE.InstancedBufferAttribute(packetColors, 3)
    busGroup.add(packetInst)

    // Congestion gate ring shown near core entry in decode mode
    const gateGeo = trackGeo(new THREE.TorusGeometry(1.75, 0.035, 10, 48))
    const gateMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xd96b6b,
        transparent: true,
        opacity: 0.35,
      }),
    )
    const gateRing = new THREE.Mesh(gateGeo, gateMat)
    gateRing.rotation.y = Math.PI / 2
    gateRing.position.set(1.62, busY + 0.02, 0)
    gateRing.scale.set(1.06, 0.32, 1)
    busGroup.add(gateRing)

    // --- RIGHT: GPU Compute Core Array (16 x 12 InstancedMesh) ---
    const coreGroup = new THREE.Group()
    coreGroup.position.set(4.55, -0.18, 0)
    scene.add(coreGroup)

    const pkgGeo = trackGeo(new THREE.BoxGeometry(5.35, 0.28, 4.35))
    const pkgMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x13212e,
        metalness: 0.62,
        roughness: 0.34,
      }),
    )
    const pkg = new THREE.Mesh(pkgGeo, pkgMat)
    pkg.position.y = 0.14
    coreGroup.add(pkg)

    const pkgEdgeGeo = trackGeo(new THREE.EdgesGeometry(pkgGeo))
    const pkgEdgeMat = trackMat(
      new THREE.LineBasicMaterial({
        color: 0x89b4cf,
        transparent: true,
        opacity: 0.45,
      }),
    )
    const pkgEdge = new THREE.LineSegments(pkgEdgeGeo, pkgEdgeMat)
    pkgEdge.position.copy(pkg.position)
    coreGroup.add(pkgEdge)

    const cellGeo = trackGeo(new THREE.BoxGeometry(0.22, 1, 0.22))
    cellGeo.translate(0, 0.5, 0)
    const cellMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        metalness: 0.35,
        roughness: 0.28,
      }),
    )
    const coreInst = new THREE.InstancedMesh(cellGeo, cellMat, CORE_COUNT)
    coreInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    const coreColors = new Float32Array(CORE_COUNT * 3)
    coreInst.instanceColor = new THREE.InstancedBufferAttribute(coreColors, 3)
    coreGroup.add(coreInst)

    // Precomputed per-core layout metadata
    const coreMeta = Array.from({length: CORE_COUNT}, (_, idx) => {
      const r = Math.floor(idx / CORE_COLS)
      const c = idx % CORE_COLS
      const x = -2.28 + (c / (CORE_COLS - 1)) * 4.56
      const z = -1.72 + (r / (CORE_ROWS - 1)) * 3.44
      const hash = ((c * 37 + r * 91 + 13) % 100) / 100
      return {r, c, x, z, hash}
    })

    // Resize handling
    const handleResize = () => {
      if (!renderer) return
      const rect = vp.getBoundingClientRect()
      const w = Math.max(240, rect.width)
      const h = Math.max(220, rect.height)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h, false)
    }
    handleResize()
    const ro = new ResizeObserver(handleResize)
    ro.observe(vp)

    // Reusable color & math objects (zero allocations per frame)
    const tmpColor = new THREE.Color()
    const preMixColor = new THREE.Color()
    const decCoreColor = new THREE.Color()
    const preCoreColor = new THREE.Color()
    const colDecodeHot = new THREE.Color(0xf6be86)
    const colDecodeWarm = new THREE.Color(0xd96b6b)
    const colDecodeIdle = new THREE.Color(0x162432)
    const colPrefillPeak = new THREE.Color(0x88f2be)
    const colPrefillMid = new THREE.Color(0x46a980)
    const colPrefillBase = new THREE.Color(0x1d4f62)
    const colBusDecA = new THREE.Color(0xf2a568)
    const colBusDecB = new THREE.Color(0xd96b6b)
    const colBusPreA = new THREE.Color(0x52b788)
    const colBusPreB = new THREE.Color(0x8bf0c3)
    const colScanDec = new THREE.Color(0xf2b37c)
    const colScanPre = new THREE.Color(0x6bd4a2)
    const projVec = new THREE.Vector3()
    const anchorHbm = new THREE.Vector3(-4.85, wallTotalH + 0.65, 0)
    const anchorBus = new THREE.Vector3(busCenterX, 1.48, 0)
    const anchorCore = new THREE.Vector3(4.55, 1.56, 0)

    const updateAnchor = (el: HTMLDivElement | null, pos: THREE.Vector3, w: number, h: number) => {
      if (!el) return
      projVec.copy(pos).project(camera)
      if (projVec.z < -1 || projVec.z > 1) {
        el.style.opacity = "0"
        return
      }
      const x = (projVec.x * 0.5 + 0.5) * w
      const y = (-projVec.y * 0.5 + 0.5) * h
      el.style.left = `${clamp(x, 54, w - 54)}px`
      el.style.top = `${clamp(y, 48, h - 24)}px`
      el.style.opacity = "1"
    }

    let rafId = 0
    let last = performance.now()
    let simTime = 0
    let modeBlend = modeRef.current === "prefill" ? 1 : 0

    const animate = (now: number) => {
      if (!renderer) return
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      if (!reducedMotion) simTime += dt

      const isPrefill = modeRef.current === "prefill"
      const targetBlend = isPrefill ? 1 : 0
      modeBlend += (targetBlend - modeBlend) * Math.min(1, dt * 6)

      // Smooth orbit damping + subtle museum drift when idle
      const orb = orbitRef.current
      const idleSec = (now - orb.interactedAt) / 1000
      const drift =
        !reducedMotion && !orb.dragging && idleSec > 3
          ? Math.sin(simTime * 0.28) * 0.055
          : 0
      orb.yaw += (orb.targetYaw - orb.yaw) * Math.min(1, dt * 7)
      orb.pitch += (orb.targetPitch - orb.pitch) * Math.min(1, dt * 7)
      orb.zoom += (orb.targetZoom - orb.zoom) * Math.min(1, dt * 7)

      const aspect = Math.max(0.5, camera.aspect)
      const narrowPull = aspect < 1.15 ? (1.15 - aspect) * 7.8 : 0
      const dist = (DEFAULT_DIST + narrowPull) / orb.zoom
      const effYaw = orb.yaw + drift
      const cp = Math.cos(orb.pitch)
      camera.position.set(
        Math.sin(effYaw) * cp * dist - 0.15,
        Math.sin(orb.pitch) * dist + 0.85,
        Math.cos(effYaw) * cp * dist,
      )
      camera.lookAt(-0.1, 1.05, 0)

      // Scanline across 24 Transformer layers
      const scanSpeed = THREE.MathUtils.lerp(0.46, 0.22, modeBlend)
      const scanU = (simTime * scanSpeed) % 1
      const scanLayerY = stackBottom + scanU * Math.max(0.1, stackH - layerStep * 0.4)
      scanBar.position.y = scanLayerY
      scanMat.color.copy(colScanDec).lerp(colScanPre, modeBlend)
      scanEdgeMat.color.copy(colScanDec).lerp(colScanPre, modeBlend)
      scanMat.opacity = THREE.MathUtils.lerp(0.3, 0.18, modeBlend)

      // Lighting accents shift smoothly between decode bottleneck & prefill compute
      hbmGlow.intensity = THREE.MathUtils.lerp(2.7, 1.5, modeBlend)
      coreGlow.intensity = THREE.MathUtils.lerp(0.75, 2.8, modeBlend)
      coreGlow.color.copy(colDecodeHot).lerp(colPrefillPeak, modeBlend)
      conduitMat.emissive.copy(colBusDecA).lerp(colBusPreA, modeBlend)
      conduitMat.emissiveIntensity = THREE.MathUtils.lerp(0.38, 0.22, modeBlend)
      gateMat.opacity = Math.max(0, (1 - modeBlend) * (0.28 + 0.18 * Math.sin(simTime * 5.2)))
      gateRing.scale.set(
        1.06 + (1 - modeBlend) * 0.04 * Math.sin(simTime * 5.2),
        0.32,
        1,
      )

      // Update streaming data bus packets
      const m = metricsRef.current
      const speedScale = clamp(Math.log10(Math.max(10, m.theoreticalDecodeTokS)) * 0.42, 0.45, 1.35)
      const packetSpeed = THREE.MathUtils.lerp(0.34, 0.86, modeBlend) * speedScale
      const activePacketRatio = THREE.MathUtils.lerp(1.0, 0.72, modeBlend)
      const visibleCutoff = Math.round(PACKET_COUNT * activePacketRatio)

      for (let i = 0; i < PACKET_COUNT; i++) {
        const pk = packetSeeds[i]
        if (i >= visibleCutoff) {
          dummy.position.set(0, -100, 0)
          dummy.scale.set(0.001, 0.001, 0.001)
          dummy.updateMatrix()
          packetInst.setMatrixAt(i, dummy.matrix)
          continue
        }
        const rawU = (pk.phase + simTime * packetSpeed * pk.speedMul) % 1
        // Decode mode shows slight queuing bunching near the compute entry
        const u = THREE.MathUtils.lerp(Math.pow(rawU, 0.84), rawU, modeBlend)
        const px = busStartX + u * busLen
        const lz = (pk.lane - (BUS_LANES - 1) / 2) * 0.92
        const py = busY + 0.05 + pk.yJitter + Math.sin(u * Math.PI * 2 + simTime * 2.5 + pk.lane) * 0.04
        const sx = THREE.MathUtils.lerp(1.22, 0.88, modeBlend)
        const sy = THREE.MathUtils.lerp(1.18, 0.82, modeBlend)
        dummy.position.set(px, py, lz)
        dummy.rotation.set(0, 0, 0)
        dummy.scale.set(sx, sy, 1)
        dummy.updateMatrix()
        packetInst.setMatrixAt(i, dummy.matrix)

        const pulse = 0.5 + 0.5 * Math.sin(u * Math.PI * 3 + pk.lane)
        tmpColor.copy(colBusDecA).lerp(colBusDecB, pulse * 0.65)
        preMixColor.copy(colBusPreA).lerp(colBusPreB, pulse * 0.75)
        tmpColor.lerp(preMixColor, modeBlend)
        packetInst.setColorAt(i, tmpColor)
      }
      packetInst.instanceMatrix.needsUpdate = true
      if (packetInst.instanceColor) packetInst.instanceColor.needsUpdate = true

      // Update 16x12 GPU compute core array
      const activeDecodeShare = clamp(Math.max(0.045, m.decodeUtil * 2.6), 0.045, 0.16)
      for (let i = 0; i < CORE_COUNT; i++) {
        const meta = coreMeta[i]
        // Decode: sparse blinking waiting on HBM
        const decPulse = Math.sin(simTime * 6.0 + meta.hash * 24)
        const decVal =
          meta.hash < activeDecodeShare
            ? decPulse > -0.1 ? 0.78 + 0.22 * Math.max(0, decPulse) : 0.18
            : meta.hash < activeDecodeShare + 0.07 && decPulse > 0.78
              ? 0.36
              : 0.04
        // Prefill: dense matrix-multiply wave filling the array
        const wave = 0.5 + 0.5 * Math.sin(simTime * 5.8 - meta.c * 0.42 + meta.r * 0.24)
        const cross = 0.5 + 0.5 * Math.cos(simTime * 3.1 + meta.r * 0.55)
        const preVal = clamp(0.36 + 0.48 * wave + 0.18 * cross, 0.25, 1.0)

        const activity = THREE.MathUtils.lerp(decVal, preVal, modeBlend)
        const h = THREE.MathUtils.lerp(
          0.08 + decVal * 0.42,
          0.16 + preVal * 0.92,
          modeBlend,
        )

        dummy.position.set(meta.x, 0.28, meta.z)
        dummy.rotation.set(0, 0, 0)
        dummy.scale.set(1, h, 1)
        dummy.updateMatrix()
        coreInst.setMatrixAt(i, dummy.matrix)

        // Blend color from decode idle/sparse-amber to prefill dense-emerald
        if (decVal > 0.5) {
          decCoreColor.copy(colDecodeWarm).lerp(colDecodeHot, (decVal - 0.5) * 2)
        } else {
          decCoreColor.copy(colDecodeIdle).lerp(colDecodeWarm, decVal * 1.1)
        }
        if (preVal > 0.62) {
          preCoreColor.copy(colPrefillMid).lerp(colPrefillPeak, (preVal - 0.62) / 0.38)
        } else {
          preCoreColor.copy(colPrefillBase).lerp(colPrefillMid, (preVal - 0.25) / 0.37)
        }
        tmpColor.copy(decCoreColor).lerp(preCoreColor, modeBlend)
        if (activity > 0.85 && modeBlend > 0.5) {
          tmpColor.offsetHSL(0, 0, 0.06)
        }
        coreInst.setColorAt(i, tmpColor)
      }
      coreInst.instanceMatrix.needsUpdate = true
      if (coreInst.instanceColor) coreInst.instanceColor.needsUpdate = true

      // Update projected HTML labels
      const rect = vp.getBoundingClientRect()
      updateAnchor(anchors.hbm, anchorHbm, rect.width, rect.height)
      updateAnchor(anchors.bus, anchorBus, rect.width, rect.height)
      updateAnchor(anchors.core, anchorCore, rect.width, rect.height)

      renderer.render(scene, camera)
      rafId = requestAnimationFrame(animate)
    }

    rafId = requestAnimationFrame(animate)

    return () => {
      cancelAnimationFrame(rafId)
      ro.disconnect()
      canvas.removeEventListener("webglcontextlost", onContextLost)
      for (const g of disposablesGeo) g.dispose()
      for (const m of disposablesMat) m.dispose()
      attnInst.dispose()
      ffnInst.dispose()
      packetInst.dispose()
      coreInst.dispose()
      renderer?.dispose()
    }
  }, [engine])

  const embedPct = (metrics.embedShare * 100).toFixed(1)
  const intensityBarMax = Math.max(metrics.prefillIntensity, metrics.ridgePoint, 300)
  const decodeBarPct = clamp((metrics.decodeIntensity / intensityBarMax) * 100, 3, 100)
  const prefillBarPct = clamp((metrics.prefillIntensity / intensityBarMax) * 100, 12, 100)
  const paramsYi = (hardware.params / 1e8).toFixed(2)
  const paramsM = (hardware.params / 1e6).toFixed(1)

  return (
    <section
      className={`li2-gpu-root${compact ? " is-compact" : ""}`}
      aria-label={isEn ? "GPU memory bandwidth visualization" : "显存带宽瓶颈 3D 可视化"}
    >
      {/* Top Controls */}
      <div className="li2-gpu-topbar">
        <div className="li2-gpu-mode-group" role="tablist" aria-label={isEn ? "Execution mode" : "计算模式"}>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "decode"}
            data-mode="decode"
            className={`li2-gpu-mode-btn${mode === "decode" ? " is-active" : ""}`}
            onClick={() => onModeChange("decode")}
          >
            <span className="li2-gpu-dot" />
            <span>{isEn ? "Decode" : "逐字生成"}</span>
            <span className="li2-gpu-mode-tag">batch=1</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "prefill"}
            data-mode="prefill"
            className={`li2-gpu-mode-btn${mode === "prefill" ? " is-active" : ""}`}
            onClick={() => onModeChange("prefill")}
          >
            <span className="li2-gpu-dot" />
            <span>{isEn ? "Prefill" : "读入整句"}</span>
            <span className="li2-gpu-mode-tag">N={PREFILL_BATCH}</span>
          </button>
        </div>

        <div className="li2-gpu-devices-wrap">
          <div className="li2-gpu-devices" role="group" aria-label={isEn ? "Hardware presets" : "硬件预设"}>
            {hardware.devices.map((dev) => {
              const active = dev.id === activeDevice.id
              return (
                <button
                  key={dev.id}
                  type="button"
                  className={`li2-gpu-dev-btn${active ? " is-active" : ""}`}
                  onClick={() => onDeviceChange(dev.id)}
                  title={isEn ? dev.noteEn : dev.noteZh}
                >
                  <span
                    className={`li2-gpu-kind-dot ${dev.kind === "measured" ? "is-measured" : "is-calculated"}`}
                  />
                  <span>{isEn ? dev.labelEn : dev.labelZh}</span>
                </button>
              )
            })}
          </div>
          <span
            className={`li2-gpu-badge ${activeDevice.kind === "measured" ? "is-measured" : "is-calculated"}`}
          >
            {activeDevice.kind === "measured"
              ? isEn ? "Measured" : "实测"
              : isEn ? "Calculated from public specs" : "按公开参数计算"}
          </span>
        </div>
      </div>

      {/* 3D / Canvas2D Viewport */}
      <div
        ref={viewportRef}
        className="li2-gpu-viewport"
        onDoubleClick={resetCamera}
      >
        <canvas key={engine} ref={canvasRef} className="li2-gpu-canvas" />

        <div className="li2-gpu-labels" aria-hidden="true">
          <div ref={hbmLabelRef} className="li2-gpu-anchor" data-tone="hbm">
            <strong>
              {isEn ? "HBM Weights" : "显存权重墙"} · {hardware.bf16MB.toFixed(0)} MB
            </strong>
            <span>
              {isEn
                ? `${hardware.layers} layers + ${embedPct}% shared embed`
                : `${hardware.layers} 层 + ${embedPct}% 共享词表`}
            </span>
          </div>

          <div
            ref={busLabelRef}
            className="li2-gpu-anchor"
            data-tone={mode === "decode" ? "bus-decode" : "bus-prefill"}
          >
            <strong>
              {mode === "decode"
                ? isEn ? "Bus Saturated (1 token / read)" : "总线拉满拥堵（1 词 / 遍）"
                : isEn ? `Bus Reused (${PREFILL_BATCH} tokens / read)` : `一次搬运复用（${PREFILL_BATCH} 词 / 遍）`}
            </strong>
            <span>
              {activeDevice.bandwidthGBs} GB/s · {formatMs(metrics.transferMs)} ms
            </span>
          </div>

          <div ref={coreLabelRef} className="li2-gpu-anchor" data-tone="core">
            <strong>
              {isEn ? "Compute Core Array" : "计算核心阵列"}
            </strong>
            <span>
              {mode === "decode"
                ? isEn ? `Mostly waiting (~${formatPct(metrics.decodeUtil)} util)` : `多数闲置等待（理论利用率 ${formatPct(metrics.decodeUtil)}）`
                : isEn ? `High parallel load (~${formatPct(metrics.prefillUtil)} util)` : `高密度点亮（理论利用率 ${formatPct(metrics.prefillUtil)}）`}
            </span>
          </div>
        </div>

        <div className="li2-gpu-corner-tl">
          <div className="li2-gpu-status-pill" data-mode={mode}>
            <span className="li2-gpu-dot" />
            <span>
              {mode === "decode"
                ? isEn
                  ? `Memory-bound · Reads ${hardware.bf16MB.toFixed(0)} MB per token`
                  : `显存带宽瓶颈 · 每吐 1 字重搬 ${hardware.bf16MB.toFixed(0)} MB`
                : isEn
                  ? `Compute-heavy · Reuses ${hardware.bf16MB.toFixed(0)} MB across ${PREFILL_BATCH} tokens`
                  : `算力密集 · 搬 1 遍权重供 ${PREFILL_BATCH} 词元复用`}
            </span>
          </div>
          <p className="li2-gpu-headline">
            {mode === "decode"
              ? isEn
                ? `${hardware.modelName} (${paramsM}M params, bf16 ${hardware.bf16MB.toFixed(0)} MB): generating one token moves every weight across the bus, leaving most compute units idle.`
                : `${hardware.modelName}（${paramsYi} 亿参数，bf16 ${hardware.bf16MB.toFixed(0)} MB）：逐字生成时，每算 1 个词元都要把整面权重搬一遍，核心阵列大多处于等待状态。`
              : isEn
                ? `In prefill (batch N=${PREFILL_BATCH}), the same ${hardware.bf16MB.toFixed(0)} MB read feeds hundreds of parallel matrix multiplies, lighting up the compute array.`
                : `读入整句（N=${PREFILL_BATCH}）时，同一份 ${hardware.bf16MB.toFixed(0)} MB 权重只读 1 遍就能供 ${PREFILL_BATCH} 个词元复用，矩阵乘核心阵列密集点亮。`}
          </p>
        </div>

        <div className="li2-gpu-corner-tr">
          <span className="li2-gpu-engine-tag">
            {engine === "webgl" ? "WebGL 3D" : "2D Isometric"}
          </span>
          <button type="button" className="li2-gpu-icon-btn" onClick={resetCamera}>
            {isEn ? "Reset" : "重置视角"}
          </button>
        </div>

        <div className="li2-gpu-legend" aria-hidden="true">
          <span className="li2-gpu-legend-item">
            <i className="li2-gpu-swatch" style={{background: "#e59866"}} />
            {isEn ? `Embed/lm_head (${embedPct}%)` : `共享词表 (${embedPct}%)`}
          </span>
          <span className="li2-gpu-legend-item">
            <i className="li2-gpu-swatch" style={{background: "#5c96b8"}} />
            {isEn ? "Attention q/k/v/o" : "注意力 q/k/v/o"}
          </span>
          <span className="li2-gpu-legend-item">
            <i className="li2-gpu-swatch" style={{background: "#2f536b"}} />
            {isEn ? "FFN ×3" : "前馈 FFN ×3"}
          </span>
        </div>

        <div className="li2-gpu-drag-hint">
          {isEn ? "Drag to orbit · Scroll to zoom" : "拖拽旋转 · 滚轮缩放"}
        </div>
      </div>

      {/* Compact Bottom Telemetry Dashboard */}
      <div className="li2-gpu-hud">
        {/* Card 1: Transfer time & throughput */}
        <div className="li2-gpu-card">
          <div className="li2-gpu-card-head">
            <span className="li2-gpu-card-title">
              {isEn ? "Theoretical Weight Read Time" : "单遍权重理论搬运耗时"}
            </span>
          </div>
          <div className="li2-gpu-metric-row">
            <div className={`li2-gpu-metric-big ${mode === "decode" ? "is-decode" : "is-prefill"}`}>
              {formatMs(metrics.transferMs)}
              <span className="li2-gpu-metric-unit">ms</span>
            </div>
            <span className="li2-gpu-sub">
              <strong>{formatTokS(metrics.theoreticalDecodeTokS)}</strong> tok/s{" "}
              {isEn ? "BW ceiling" : "带宽上限"}
            </span>
          </div>
          <p className="li2-gpu-sub">
            {hardware.bf16MB.toFixed(1)} MB ÷ {activeDevice.bandwidthGBs} GB/s
            {activeDevice.decodeTokS != null ? (
              <>
                {" · "}
                {isEn ? "Measured decode" : "实测逐字"}:{" "}
                <strong>{activeDevice.decodeTokS.toFixed(1)} tok/s</strong>
              </>
            ) : (
              <>
                {" · "}
                {isEn ? activeDevice.noteEn : activeDevice.noteZh}
              </>
            )}
          </p>
          <div className="li2-gpu-measured-strip">
            <span>
              {isEn ? "Local CPU fp32" : "本机 CPU fp32"}: {hardware.localMeasured.cpuFp32DecodeTokS.toFixed(1)} tok/s
            </span>
            <span>
              bf16: {hardware.localMeasured.cpuBf16DecodeTokS.toFixed(1)} tok/s
            </span>
            <span>
              MPS: {hardware.localMeasured.mpsFp32DecodeTokS.toFixed(1)} tok/s
            </span>
          </div>
        </div>

        {/* Card 2: Arithmetic intensity comparison */}
        <div className="li2-gpu-card">
          <div className="li2-gpu-card-head">
            <span className="li2-gpu-card-title">
              {isEn ? "Arithmetic Intensity (FLOPs / Byte)" : "计算强度对比（FLOPs / 字节）"}
            </span>
            <span className="li2-gpu-sub">
              {isEn ? "Ridge" : "拐点"} ≈ <strong>{Math.round(metrics.ridgePoint)}</strong>
            </span>
          </div>
          <div className="li2-gpu-bar-group">
            <div className="li2-gpu-bar-row">
              <div className="li2-gpu-bar-label">
                <span>{isEn ? "Decode (batch=1)" : "逐字生成 (batch=1)"}</span>
                <strong>
                  {metrics.decodeIntensity.toFixed(1)} F/B · {formatPct(metrics.decodeUtil)}
                </strong>
              </div>
              <div className="li2-gpu-bar-track">
                <div className="li2-gpu-bar-fill is-decode" style={{width: `${decodeBarPct}%`}} />
              </div>
            </div>
            <div className="li2-gpu-bar-row">
              <div className="li2-gpu-bar-label">
                <span>{isEn ? `Prefill (N=${PREFILL_BATCH})` : `读入整句 (N=${PREFILL_BATCH})`}</span>
                <strong>
                  {Math.round(metrics.prefillIntensity)} F/B · {formatPct(metrics.prefillUtil)}
                </strong>
              </div>
              <div className="li2-gpu-bar-track">
                <div className="li2-gpu-bar-fill is-prefill" style={{width: `${prefillBarPct}%`}} />
              </div>
            </div>
          </div>
          <p className="li2-gpu-sub">
            {isEn
              ? `Below the ridge (${Math.round(metrics.ridgePoint)} F/B), memory bandwidth caps speed; above it, compute FLOPs cap speed.`
              : `低于算力拐点（${Math.round(metrics.ridgePoint)} F/B）时速度卡在显存带宽；高于拐点后才受限于算力峰值。`}
          </p>
        </div>

        {/* Card 3: Real weight shapes */}
        <div className="li2-gpu-card">
          <div className="li2-gpu-card-head">
            <span className="li2-gpu-card-title">
              {isEn ? `${hardware.modelName} Real Tensor Shapes` : `${hardware.modelName} 真实权重形状`}
            </span>
            <span className="li2-gpu-sub">
              {hardware.numAttentionHeads}Q / {hardware.numKeyValueHeads}KV
            </span>
          </div>
          <div className="li2-gpu-shapes">
            <div className="li2-gpu-shape-item">
              <span className="li2-gpu-shape-name">
                {isEn ? `embed (tied, ${embedPct}%)` : `embed 共享 (${embedPct}%)`}
              </span>
              <span className="li2-gpu-shape-dim is-embed">{formatShape(hardware.shapes.embed)}</span>
            </div>
            <div className="li2-gpu-shape-item">
              <span className="li2-gpu-shape-name">q / o proj (×{hardware.layers})</span>
              <span className="li2-gpu-shape-dim is-attn">{formatShape(hardware.shapes.qProj)}</span>
            </div>
            <div className="li2-gpu-shape-item">
              <span className="li2-gpu-shape-name">
                k / v proj ({hardware.numKeyValueHeads} KV)
              </span>
              <span className="li2-gpu-shape-dim is-attn">{formatShape(hardware.shapes.kProj)}</span>
            </div>
            <div className="li2-gpu-shape-item">
              <span className="li2-gpu-shape-name">
                {isEn ? `FFN gate/up/down ×3` : `FFN ×3 (${hardware.layers}层)`}
              </span>
              <span className="li2-gpu-shape-dim is-ffn">{formatShape(hardware.shapes.ffnGate)}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
