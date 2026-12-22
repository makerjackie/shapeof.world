import { useEffect, useRef } from 'react'
import { useExperienceI18n } from '~/i18n/experience'
import ptbxlData from '../data/ptbxl-samples.json'
import type { CardiacFrame, RhythmMode } from '../model'

interface PtbxlRecord {
  key: string
  ecg_id: number
  label_zh: string
  label_en: string
  sampling_rate_hz: number
  mean_hr_bpm: number
  values_mV: number[]
}

const PTBXL_SAMPLES = (ptbxlData.samples as unknown) as PtbxlRecord[]

export function findMatchingPtbxlSample(rhythm: RhythmMode): PtbxlRecord | null {
  if (rhythm === 'sinus') return PTBXL_SAMPLES.find((s) => s.key === 'normal_sr') ?? null
  if (rhythm === 'afib') return PTBXL_SAMPLES.find((s) => s.key === 'afib') ?? null
  if (rhythm === 'avblock') return PTBXL_SAMPLES.find((s) => s.key === 'third_av_block') ?? null
  if (rhythm === 'vtach') return PTBXL_SAMPLES.find((s) => s.key === 'svtac') ?? null
  return null
}

interface EcgStripProps {
  frameRef: React.MutableRefObject<CardiacFrame>
  rhythm: RhythmMode
  sourceMode: 'live' | 'ptbxl'
  onToggleSource: () => void
  playing: boolean
}

export function EcgStrip({ frameRef, rhythm, sourceMode, onToggleSource, playing }: EcgStripProps) {
  const tx = useExperienceI18n()
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const bufferRef = useRef<number[]>(new Array(240).fill(0))
  const s1Ref = useRef<number[]>(new Array(240).fill(0))
  const s2Ref = useRef<number[]>(new Array(240).fill(0))
  const ptbCursorRef = useRef(0)

  const ptbSample = findMatchingPtbxlSample(rhythm)

  useEffect(() => {
    ptbCursorRef.current = 0
    if (sourceMode === 'ptbxl' && ptbSample) {
      const buf = bufferRef.current
      for (let i = 0; i < buf.length; i++) {
        buf[i] = ptbSample.values_mV[i % ptbSample.values_mV.length] ?? 0
      }
      s1Ref.current.fill(0)
      s2Ref.current.fill(0)
    }
  }, [sourceMode, ptbSample])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let raf = 0
    let lastTs = performance.now()
    let ptbAccum = 0

    const draw = (ts: number) => {
      raf = requestAnimationFrame(draw)
      const dt = Math.min(0.08, Math.max(0, (ts - lastTs) / 1000))
      lastTs = ts

      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = canvas.clientWidth || 320
      const h = canvas.clientHeight || 64
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr)
        canvas.height = Math.round(h * dpr)
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      const buf = bufferRef.current
      const s1b = s1Ref.current
      const s2b = s2Ref.current
      const frame = frameRef.current

      if (playing) {
        if (sourceMode === 'ptbxl' && ptbSample) {
          ptbAccum += dt * ptbSample.sampling_rate_hz * 0.55
          while (ptbAccum >= 1) {
            ptbAccum -= 1
            const idx = ptbCursorRef.current % ptbSample.values_mV.length
            ptbCursorRef.current += 1
            buf.shift()
            buf.push(ptbSample.values_mV[idx] ?? 0)
            s1b.shift()
            s1b.push(0)
            s2b.shift()
            s2b.push(0)
          }
        } else {
          buf.shift()
          buf.push(frame.ecgMv)
          s1b.shift()
          s1b.push(frame.s1Flash > 0.72 ? 1 : 0)
          s2b.shift()
          s2b.push(frame.s2Flash > 0.72 ? 1 : 0)
        }
      }

      // Background
      ctx.fillStyle = 'rgba(7, 9, 11, 0.88)'
      ctx.fillRect(0, 0, w, h)

      // Faint medical grid
      ctx.strokeStyle = 'rgba(244, 240, 232, 0.055)'
      ctx.lineWidth = 1
      ctx.beginPath()
      for (let gx = 0; gx < w; gx += 20) {
        ctx.moveTo(gx, 0)
        ctx.lineTo(gx, h)
      }
      for (let gy = 0; gy < h; gy += 16) {
        ctx.moveTo(0, gy)
        ctx.lineTo(w, gy)
      }
      ctx.stroke()

      // Baseline
      const baseY = h * 0.62
      ctx.strokeStyle = 'rgba(244, 240, 232, 0.14)'
      ctx.beginPath()
      ctx.moveTo(0, baseY)
      ctx.lineTo(w, baseY)
      ctx.stroke()

      // S1/S2 faint vertical ticks (live mode only)
      if (sourceMode === 'live') {
        for (let i = 1; i < buf.length; i++) {
          const x = (i / (buf.length - 1)) * w
          if (s1b[i] && !s1b[i - 1]) {
            ctx.strokeStyle = 'rgba(255, 209, 102, 0.28)'
            ctx.beginPath()
            ctx.moveTo(x, 4)
            ctx.lineTo(x, h - 4)
            ctx.stroke()
            ctx.fillStyle = 'rgba(255, 209, 102, 0.7)'
            ctx.font = '9px Inter, system-ui, sans-serif'
            ctx.fillText('S1', x + 2, 11)
          } else if (s2b[i] && !s2b[i - 1]) {
            ctx.strokeStyle = 'rgba(140, 196, 212, 0.28)'
            ctx.beginPath()
            ctx.moveTo(x, 4)
            ctx.lineTo(x, h - 4)
            ctx.stroke()
            ctx.fillStyle = 'rgba(140, 196, 212, 0.75)'
            ctx.font = '9px Inter, system-ui, sans-serif'
            ctx.fillText('S2', x + 2, 11)
          }
        }
      }

      // ECG trace
      const scaleY = sourceMode === 'ptbxl' ? h * 0.34 : h * 0.38
      ctx.strokeStyle = sourceMode === 'ptbxl' ? '#8cc4d4' : '#ffd166'
      ctx.lineWidth = 1.65
      ctx.lineJoin = 'round'
      ctx.beginPath()
      for (let i = 0; i < buf.length; i++) {
        const x = (i / (buf.length - 1)) * w
        const y = baseY - (buf[i] ?? 0) * scaleY
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()

      // Bright head dot
      const lastVal = buf[buf.length - 1] ?? 0
      ctx.fillStyle = sourceMode === 'ptbxl' ? '#c8ecf4' : '#fff3c4'
      ctx.beginPath()
      ctx.arc(w - 2, baseY - lastVal * scaleY, 2.4, 0, Math.PI * 2)
      ctx.fill()
    }

    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [frameRef, playing, sourceMode, ptbSample])

  const badgeText =
    sourceMode === 'ptbxl' && ptbSample
      ? `PTB-XL #${ptbSample.ecg_id} · ${ptbSample.mean_hr_bpm} bpm`
      : tx('模拟 II 导联 · 同步心动周期')

  return (
    <div className="heart-ecg-wrap">
      <div className="heart-ecg-head">
        <span className="heart-ecg-title">
          {sourceMode === 'ptbxl' ? tx('真实临床波形') : tx('ECG · II 导联')}
          <small>{badgeText}</small>
        </span>
        <button
          type="button"
          className="heart-chip-btn"
          onClick={onToggleSource}
          aria-pressed={sourceMode === 'ptbxl'}
          title={tx('切换同步模拟波形与 PTB-XL 真实记录')}
        >
          {sourceMode === 'ptbxl' ? tx('切回同步') : tx('真实 PTB-XL')}
        </button>
      </div>
      <canvas ref={canvasRef} className="heart-ecg-canvas" aria-label={tx('实时心电图波形')} />
      {sourceMode === 'ptbxl' && ptbSample && (rhythm === 'avblock' || rhythm === 'vtach') && (
        <div className="heart-ecg-note">
          {rhythm === 'avblock'
            ? tx('注：真实参考为三度阻滞记录 #959，仅作波形对照；动画演示为二度 2:1。')
            : tx('注：真实参考为室上速记录 #1919（170.5 bpm，窄 QRS），仅作快速节律对照，动画为宽 QRS 室速。')}
        </div>
      )}
    </div>
  )
}
