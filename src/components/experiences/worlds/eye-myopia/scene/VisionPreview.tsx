import { useEffect, useRef, useState } from 'react'
import { useExperienceI18n } from '~/i18n/experience'
import {
  COLOR_VISION_MATRICES,
  formatDiopter,
  type ColorVisionMode,
  type CorrectionMode,
  type ParaxialSummary,
} from '../model/optics'
import type { VisionSceneId } from '../model/state'

interface VisionPreviewProps {
  scene: VisionSceneId
  splitVision: boolean
  colorVision: ColorVisionMode
  correction: CorrectionMode
  axisDeg: number
  uncorrected: ParaxialSummary
  active: ParaxialSummary
  onSceneChange: (scene: VisionSceneId) => void
  onSplitChange: (split: boolean) => void
  onCopyLink: () => void
  copied: boolean
}

const W = 768
const H = 432

function drawStreetScene(ctx: CanvasRenderingContext2D) {
  // Deep twilight sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.62)
  sky.addColorStop(0, '#070b14')
  sky.addColorStop(0.58, '#101827')
  sky.addColorStop(1, '#1a2433')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, W, H)

  // Subtle stars
  ctx.fillStyle = 'rgba(244, 240, 232, 0.72)'
  for (let i = 0; i < 42; i++) {
    const sx = ((i * 197 + 41) % W)
    const sy = ((i * 73 + 17) % 135)
    const sr = i % 7 === 0 ? 1.5 : 0.9
    ctx.beginPath()
    ctx.arc(sx, sy, sr, 0, Math.PI * 2)
    ctx.fill()
  }

  // Distant city skyline silhouettes with crisp pinpoint windows
  const buildings = [
    [0, 140, 92, 145], [88, 108, 76, 177], [160, 152, 85, 133],
    [245, 96, 68, 189], [462, 114, 72, 171], [532, 88, 84, 197],
    [614, 132, 76, 153], [688, 102, 80, 183],
  ]
  for (const [bx, by, bw, bh] of buildings) {
    ctx.fillStyle = '#0c1119'
    ctx.fillRect(bx, by, bw, bh)
    for (let wy = by + 12; wy < by + bh - 24; wy += 16) {
      for (let wx = bx + 10; wx < bx + bw - 12; wx += 14) {
        const hash = Math.sin(wx * 12.9898 + wy * 78.233) * 43758.5453
        const lit = hash - Math.floor(hash)
        if (lit > 0.56) {
          ctx.fillStyle = lit > 0.85 ? '#ffd98e' : lit > 0.72 ? '#ffae66' : '#a8d1f0'
          ctx.fillRect(wx, wy, 6, 8)
        }
      }
    }
  }

  // Wet dark asphalt road converging toward center vanishing point
  const road = ctx.createLinearGradient(0, 260, 0, H)
  road.addColorStop(0, '#131820')
  road.addColorStop(1, '#080b0f')
  ctx.fillStyle = road
  ctx.beginPath()
  ctx.moveTo(0, H)
  ctx.lineTo(W * 0.34, 258)
  ctx.lineTo(W * 0.66, 258)
  ctx.lineTo(W, H)
  ctx.closePath()
  ctx.fill()

  // Sidewalks
  ctx.fillStyle = '#181e27'
  ctx.beginPath()
  ctx.moveTo(0, H)
  ctx.lineTo(0, 265)
  ctx.lineTo(W * 0.34, 258)
  ctx.lineTo(W * 0.14, H)
  ctx.closePath()
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(W, H)
  ctx.lineTo(W, 265)
  ctx.lineTo(W * 0.66, 258)
  ctx.lineTo(W * 0.86, H)
  ctx.closePath()
  ctx.fill()

  // Crosswalk stripes
  ctx.fillStyle = 'rgba(244, 240, 232, 0.72)'
  for (let i = -3; i <= 3; i++) {
    const xBase = W * 0.5 + i * 32
    ctx.beginPath()
    ctx.moveTo(xBase - 7, 304)
    ctx.lineTo(xBase + 7, 304)
    ctx.lineTo(xBase + 13 + i * 4, 336)
    ctx.lineTo(xBase - 13 + i * 4, 336)
    ctx.closePath()
    ctx.fill()
  }

  // Streetlamps with intense warm point globes (create gorgeous optical bokeh under defocus!)
  const lamps = [
    [138, 178, 10], [228, 208, 7], [285, 228, 4.5],
    [630, 178, 10], [540, 208, 7], [483, 228, 4.5],
  ]
  for (const [lx, ly, r] of lamps) {
    ctx.strokeStyle = '#303b4a'
    ctx.lineWidth = r > 6 ? 3 : 2
    ctx.beginPath()
    ctx.moveTo(lx, 286)
    ctx.lineTo(lx, ly)
    ctx.stroke()

    const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, r * 3.6)
    glow.addColorStop(0, 'rgba(255, 242, 198, 0.98)')
    glow.addColorStop(0.25, 'rgba(255, 209, 102, 0.55)')
    glow.addColorStop(1, 'rgba(255, 165, 66, 0)')
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(lx, ly, r * 3.6, 0, Math.PI * 2)
    ctx.fill()

    ctx.fillStyle = '#fff9e6'
    ctx.beginPath()
    ctx.arc(lx, ly, r * 0.72, 0, Math.PI * 2)
    ctx.fill()

    // Wet road reflection streak
    const refl = ctx.createLinearGradient(0, 285, 0, 385)
    refl.addColorStop(0, 'rgba(255, 209, 102, 0.25)')
    refl.addColorStop(1, 'rgba(255, 209, 102, 0)')
    ctx.fillStyle = refl
    ctx.fillRect(lx - r * 0.6, 288, r * 1.2, 85)
  }

  // Overhead highway directional sign (tests fine text readability!)
  ctx.fillStyle = '#1b4332'
  ctx.strokeStyle = '#e5e7eb'
  ctx.lineWidth = 2.5
  ctx.fillRect(286, 128, 196, 62)
  ctx.strokeRect(286, 128, 196, 62)
  ctx.fillStyle = '#f4f0e8'
  ctx.font = 'bold 21px "Noto Sans SC", Inter, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('形状大道  240m', 384, 158)
  ctx.font = '600 13px Inter, monospace'
  ctx.fillStyle = '#ffd166'
  ctx.fillText('OPTICS AVE  ← EXIT 3', 384, 179)

  // Traffic signal gantry (R / Y / G crisp circular emitters)
  ctx.fillStyle = '#0e131a'
  ctx.fillRect(508, 134, 24, 62)
  ctx.fillStyle = '#ff4d4d'
  ctx.beginPath(); ctx.arc(520, 147, 6.2, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = '#2d333b'
  ctx.beginPath(); ctx.arc(520, 165, 6.2, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = '#38d39f'
  ctx.beginPath(); ctx.arc(520, 183, 6.2, 0, Math.PI * 2); ctx.fill()

  // Car ahead (taillights + readable license plate!)
  ctx.fillStyle = '#0c1016'
  ctx.fillRect(326, 278, 116, 46)
  ctx.fillRect(344, 256, 80, 26)
  // Red taillights
  ctx.fillStyle = '#ff3b3b'
  ctx.fillRect(331, 286, 20, 8)
  ctx.fillRect(417, 286, 20, 8)
  // Plate
  ctx.fillStyle = '#e6e8ec'
  ctx.fillRect(365, 297, 38, 14)
  ctx.fillStyle = '#0b1220'
  ctx.font = 'bold 9.5px monospace'
  ctx.fillText('SW 804', 384, 307.5)
}

function drawClassroomScene(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#0d1317'
  ctx.fillRect(0, 0, W, H)

  // Subtle wall vignette
  const wall = ctx.createRadialGradient(W * 0.5, H * 0.45, 60, W * 0.5, H * 0.5, W * 0.65)
  wall.addColorStop(0, '#1e272d')
  wall.addColorStop(1, '#0b1014')
  ctx.fillStyle = wall
  ctx.fillRect(0, 0, W, H)

  // Slate Chalkboard with wooden frame
  ctx.fillStyle = '#4f3a29'
  ctx.fillRect(58, 38, W - 116, H - 116)
  ctx.fillStyle = '#183029'
  ctx.fillRect(72, 52, W - 144, H - 144)

  // Chalk dust texture streaks
  ctx.fillStyle = 'rgba(244, 240, 232, 0.035)'
  ctx.fillRect(88, 66, 260, 120)
  ctx.fillRect(380, 150, 250, 110)

  // Left: Classic Lens Equation & Physics Notes
  ctx.textAlign = 'left'
  ctx.fillStyle = '#f4f0e8'
  ctx.font = 'bold 26px "Noto Serif SC", Georgia, serif'
  ctx.fillText('透镜成像公式', 108, 110)
  ctx.font = '600 28px Georgia, serif'
  ctx.fillStyle = '#ffd166'
  ctx.fillText('1 / f  =  1 / dₒ  +  1 / dᵢ', 108, 162)

  ctx.fillStyle = 'rgba(244, 240, 232, 0.9)'
  ctx.font = '18px "Noto Sans SC", Inter, sans-serif'
  ctx.fillText('眼轴基准 L₀ ≈ 24.0 mm', 108, 212)
  ctx.fillText('ΔL = +1 mm  →  ≈ -2.6 D', 108, 248)
  ctx.fillStyle = '#9be0ff'
  ctx.font = '15px Inter, monospace'
  ctx.fillText('Navarro (1985) Schematic Eye', 108, 286)

  // Right: High-contrast Tumbling-E Acuity Chart
  ctx.fillStyle = '#f4f0e8'
  ctx.fillRect(468, 72, 200, 258)
  ctx.fillStyle = '#07090b'
  ctx.textAlign = 'center'
  ctx.font = 'bold 12px monospace'
  ctx.fillText('ACUITY CHART  5m', 568, 92)

  const rows: [number, string, string][] = [
    [42, '0.1', 'E'],
    [30, '0.2', 'E  ∃'],
    [22, '0.4', 'E  Ш  ∃'],
    [16, '0.6', '∃  E  Ш  E'],
    [12, '0.8', 'Ш  ∃  E  ∃  E'],
    [9.5, '1.0', 'E  Ш  ∃  E  Ш  ∃'],
    [7.5, '1.2', '∃  E  Ш  ∃  E  Ш  E'],
  ]
  let ry = 132
  for (const [size, label, glyphs] of rows) {
    ctx.textAlign = 'left'
    ctx.fillStyle = '#5a6370'
    ctx.font = 'bold 10px monospace'
    ctx.fillText(label, 478, ry - 2)
    ctx.textAlign = 'center'
    ctx.fillStyle = '#07090b'
    ctx.font = `900 ${size}px monospace`
    ctx.fillText(glyphs, 580, ry)
    ry += size * 0.8 + 16
  }

  // Wooden chalk tray & foreground desk edge
  ctx.fillStyle = '#5d4531'
  ctx.fillRect(46, H - 78, W - 92, 16)
  ctx.fillStyle = '#1b1d22'
  ctx.fillRect(0, H - 40, W, 40)
}

function drawStarfieldScene(ctx: CanvasRenderingContext2D) {
  const bg = ctx.createRadialGradient(W * 0.5, H * 0.5, 40, W * 0.5, H * 0.5, W * 0.7)
  bg.addColorStop(0, '#0a1019')
  bg.addColorStop(1, '#030508')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  // Pinpoint stars (astigmatism dramatically stretches stars into cross/elliptical streaks!)
  for (let i = 0; i < 120; i++) {
    const sx = ((i * 211 + 37) % (W - 20)) + 10
    const sy = ((i * 103 + 29) % (H - 20)) + 10
    const r = i % 15 === 0 ? 3.1 : i % 5 === 0 ? 1.8 : 0.95
    const tint = i % 6 === 0 ? '#ffd98a' : i % 4 === 0 ? '#a8d8ff' : '#f4f0e8'
    ctx.fillStyle = tint
    ctx.beginPath()
    ctx.arc(sx, sy, r, 0, Math.PI * 2)
    ctx.fill()
  }

  // Crisp double star separation test
  ctx.fillStyle = '#ffffff'
  ctx.beginPath(); ctx.arc(215, 195, 5.2, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = '#ffd166'
  ctx.beginPath(); ctx.arc(233, 195, 4.2, 0, Math.PI * 2); ctx.fill()
  ctx.textAlign = 'center'
  ctx.fillStyle = 'rgba(244,240,232,0.7)'
  ctx.font = '12px monospace'
  ctx.fillText('DOUBLE STAR  18"', 224, 224)

  // Crescent moon
  ctx.save()
  ctx.fillStyle = '#f4f0e8'
  ctx.beginPath(); ctx.arc(580, 140, 44, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = '#060a10'
  ctx.beginPath(); ctx.arc(596, 130, 39, 0, Math.PI * 2); ctx.fill()
  ctx.restore()

  // Center calibrated Landolt C / acuity cross target
  ctx.strokeStyle = '#ffd166'
  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.arc(384, 240, 34, 0.25, Math.PI * 2 - 0.25)
  ctx.stroke()

  // High-contrast concentric radial lines (astigmatism clock dial test!)
  ctx.save()
  ctx.translate(384, 240)
  for (let deg = 0; deg < 180; deg += 15) {
    const rad = (deg * Math.PI) / 180
    ctx.strokeStyle = deg % 45 === 0 ? 'rgba(244,240,232,0.65)' : 'rgba(244,240,232,0.32)'
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.moveTo(Math.cos(rad) * 58, Math.sin(rad) * 58)
    ctx.lineTo(Math.cos(rad) * 98, Math.sin(rad) * 98)
    ctx.moveTo(-Math.cos(rad) * 58, -Math.sin(rad) * 58)
    ctx.lineTo(-Math.cos(rad) * 98, -Math.sin(rad) * 98)
    ctx.stroke()
  }
  ctx.restore()
  ctx.fillStyle = 'rgba(244,240,232,0.72)'
  ctx.font = '12px monospace'
  ctx.fillText('ASTIGMATISM DIAL', 384, 362)
}

/**
 * Render elliptical optical aperture bokeh blur in linear-ish brightness space so streetlights
 * and stars bloom into realistic glowing discs/streaks (especially for astigmatism!).
 */
function renderBlurredCopy(
  src: HTMLCanvasElement,
  dst: HTMLCanvasElement,
  blurXpx: number,
  blurYpx: number,
  axisDeg: number,
  colorVision: ColorVisionMode,
) {
  const ctx = dst.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, W, H)

  const maxB = Math.max(blurXpx, blurYpx)
  if (maxB < 0.8) {
    ctx.drawImage(src, 0, 0)
  } else {
    // Accumulate 24 Poisson-like elliptical aperture taps (gives genuine optical disc bokeh!)
    const taps = 24
    const rad = (axisDeg * Math.PI) / 180
    const ca = Math.cos(rad)
    const sa = Math.sin(rad)
    ctx.save()
    ctx.fillStyle = '#07090b'
    ctx.fillRect(0, 0, W, H)

    // Base soft pass for smooth interiors
    ctx.filter = `blur(${Math.min(18, maxB * 0.42).toFixed(1)}px)`
    ctx.globalAlpha = 0.55
    ctx.drawImage(src, 0, 0)

    // Elliptical aperture disc samples (golden angle spiral)
    ctx.filter = `blur(${Math.min(4, maxB * 0.12).toFixed(1)}px)`
    ctx.globalAlpha = 1 / taps * 1.12
    const golden = 2.399963229728653
    for (let i = 0; i < taps; i++) {
      const rNorm = Math.sqrt((i + 0.5) / taps)
      const th = i * golden
      const lx = Math.cos(th) * rNorm * blurXpx
      const ly = Math.sin(th) * rNorm * blurYpx
      const ox = lx * ca - ly * sa
      const oy = lx * sa + ly * ca
      ctx.drawImage(src, ox, oy)
    }
    ctx.restore()
  }

  // Apply color vision matrix if non-normal
  if (colorVision !== 'normal') {
    const m = COLOR_VISION_MATRICES[colorVision]
    const img = ctx.getImageData(0, 0, W, H)
    const d = img.data
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2]
      d[i] = Math.min(255, Math.max(0, r * m[0] + g * m[1] + b * m[2]))
      d[i + 1] = Math.min(255, Math.max(0, r * m[3] + g * m[4] + b * m[5]))
      d[i + 2] = Math.min(255, Math.max(0, r * m[6] + g * m[7] + b * m[8]))
    }
    ctx.putImageData(img, 0, 0)
  }
}

export function VisionPreview({
  scene,
  splitVision,
  colorVision,
  correction,
  axisDeg,
  uncorrected,
  active,
  onSceneChange,
  onSplitChange,
  onCopyLink,
  copied,
}: VisionPreviewProps) {
  const tx = useExperienceI18n()
  const baseRef = useRef<HTMLCanvasElement | null>(null)
  const uncorrRef = useRef<HTMLCanvasElement | null>(null)
  const corrRef = useRef<HTMLCanvasElement | null>(null)
  const outRef = useRef<HTMLCanvasElement | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [divider, setDivider] = useState(0.52)
  const draggingRef = useRef(false)

  // Convert retinal blur mm into viewport px scale (vividly readable, proportional to optics.ts!)
  const pxFromBlurMm = (mm: number) => Math.min(28, Math.max(0, mm * 28.0))

  useEffect(() => {
    if (!baseRef.current) {
      const c = document.createElement('canvas')
      c.width = W; c.height = H
      baseRef.current = c
    }
    if (!uncorrRef.current) {
      const c = document.createElement('canvas')
      c.width = W; c.height = H
      uncorrRef.current = c
    }
    if (!corrRef.current) {
      const c = document.createElement('canvas')
      c.width = W; c.height = H
      corrRef.current = c
    }

    const baseCtx = baseRef.current.getContext('2d')
    if (baseCtx) {
      if (scene === 'street') drawStreetScene(baseCtx)
      else if (scene === 'classroom') drawClassroomScene(baseCtx)
      else drawStarfieldScene(baseCtx)
    }

    renderBlurredCopy(
      baseRef.current,
      uncorrRef.current,
      pxFromBlurMm(uncorrected.blurEllipseMm.x),
      pxFromBlurMm(uncorrected.blurEllipseMm.y),
      axisDeg,
      colorVision,
    )
    renderBlurredCopy(
      baseRef.current,
      corrRef.current,
      pxFromBlurMm(active.blurEllipseMm.x),
      pxFromBlurMm(active.blurEllipseMm.y),
      axisDeg,
      colorVision,
    )
  }, [scene, colorVision, axisDeg, uncorrected.blurEllipseMm.x, uncorrected.blurEllipseMm.y, active.blurEllipseMm.x, active.blurEllipseMm.y])

  // Composite split screen or single view onto visible canvas
  useEffect(() => {
    const out = outRef.current
    if (!out || !uncorrRef.current || !corrRef.current) return
    const ctx = out.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, W, H)

    if (splitVision) {
      const splitX = Math.round(W * divider)
      ctx.save()
      ctx.beginPath()
      ctx.rect(0, 0, splitX, H)
      ctx.clip()
      ctx.drawImage(uncorrRef.current, 0, 0)
      ctx.restore()

      ctx.save()
      ctx.beginPath()
      ctx.rect(splitX, 0, W - splitX, H)
      ctx.clip()
      ctx.drawImage(corrRef.current, 0, 0)
      ctx.restore()
    } else {
      ctx.drawImage(correction === 'none' ? uncorrRef.current : corrRef.current, 0, 0)
    }
  })

  const updateDivider = (clientX: number) => {
    const el = containerRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const next = Math.max(0.06, Math.min(0.94, (clientX - rect.left) / rect.width))
    setDivider(next)
  }

  return (
    <div className="eym-vision-wrap">
      <div className="eym-vision-toolbar">
        <div className="eym-seg-group" role="group" aria-label={tx('模拟场景')}>
          {([
            ['street', '夜景街道'],
            ['classroom', '教室黑板'],
            ['starfield', '星空靶标'],
          ] as [VisionSceneId, string][]).map(([id, label]) => (
            <button key={id} className={scene === id ? 'is-active' : ''} onClick={() => onSceneChange(id)}>
              {tx(label)}
            </button>
          ))}
        </div>
        <div className="eym-vision-actions">
          <button className={`eym-chip-btn ${splitVision ? 'is-active' : ''}`} onClick={() => onSplitChange(!splitVision)}>
            {tx(splitVision ? '分屏对比：开' : '分屏对比：关')}
          </button>
          <button className="eym-chip-btn eym-gold-btn" onClick={onCopyLink}>
            {tx(copied ? '已复制分享链接' : '复制当前度数链接')}
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        className="eym-vision-stage"
        onPointerDown={(e) => {
          if (!splitVision) return
          draggingRef.current = true
          updateDivider(e.clientX)
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current || !splitVision) return
          updateDivider(e.clientX)
        }}
        onPointerUp={() => { draggingRef.current = false }}
        onPointerLeave={() => { draggingRef.current = false }}
      >
        <canvas ref={outRef} width={W} height={H} className="eym-vision-canvas" />

        {splitVision && (
          <div className="eym-split-line" style={{ left: `${divider * 100}%` }}>
            <span className="eym-split-handle" aria-hidden="true">↔</span>
          </div>
        )}

        <div className="eym-vision-badge eym-badge-left">
          <span className="eym-badge-kicker">{tx('裸眼模拟')}</span>
          <strong>{uncorrected.acuity.snellen}</strong>
          <small>{formatDiopter(uncorrected.residualDefocusD)} · {uncorrected.blurArcmin.toFixed(0)}&prime;</small>
        </div>

        <div className="eym-vision-badge eym-badge-right">
          <span className="eym-badge-kicker">
            {tx(correction === 'none' ? (splitVision ? '框架镜片矫正' : '当前未矫正') : correction === 'glasses' ? '框架镜片矫正' : correction === 'orthok' ? 'OK 镜塑形后' : '激光切削后')}
          </span>
          <strong>{active.acuity.snellen}</strong>
          <small>{formatDiopter(active.residualDefocusD)} · {active.blurArcmin.toFixed(0)}&prime;</small>
        </div>
      </div>
      <p className="eym-vision-note">
        {tx('采用椭圆光圈点扩散核（PSF）模拟真实散光拉伸与夜景弥散圆光斑，仅为视觉体验示意，不替代专业验光。')}
      </p>
    </div>
  )
}
