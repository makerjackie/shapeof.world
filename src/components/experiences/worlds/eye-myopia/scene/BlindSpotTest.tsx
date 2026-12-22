import { useCallback, useEffect, useRef, useState } from 'react'
import { useExperienceI18n } from '~/i18n/experience'
import { blindSpotTargetDeg, isPointInBlindSpot, type EyeLaterality } from '../model/optics'

interface BlindSpotTestProps {
  eye: EyeLaterality
  onEyeChange: (eye: EyeLaterality) => void
}

export function BlindSpotTest({ eye, onEyeChange }: BlindSpotTestProps) {
  const tx = useExperienceI18n()
  const [dotDeg, setDotDeg] = useState(() => (eye === 'OD' ? 4 : -4))
  const [distanceCm, setDistanceCm] = useState(40)
  const [sweeping, setSweeping] = useState(false)
  const [marks, setMarks] = useState<{ deg: number; hit: boolean }[]>([])
  const [revealZone, setRevealZone] = useState(false)
  const stageRef = useRef<HTMLDivElement | null>(null)

  const target = blindSpotTargetDeg(eye)

  useEffect(() => {
    setDotDeg(eye === 'OD' ? 4 : -4)
    setMarks([])
    setRevealZone(false)
    setSweeping(false)
  }, [eye])

  useEffect(() => {
    if (!sweeping) return
    const timer = window.setInterval(() => {
      setDotDeg((prev) => {
        const dir = eye === 'OD' ? 1 : -1
        const next = prev + dir * 0.25
        if (Math.abs(next) > 24) return dir * 2
        return next
      })
    }, 38)
    return () => window.clearInterval(timer)
  }, [sweeping, eye])

  const recordMark = useCallback(() => {
    const hit = isPointInBlindSpot(eye, dotDeg, target.yDeg)
    setMarks((prev) => [...prev.slice(-4), { deg: dotDeg, hit }])
    setRevealZone(true)
    setSweeping(false)
  }, [eye, dotDeg, target.yDeg])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.code === 'ArrowRight') {
        e.preventDefault()
        setDotDeg((d) => Math.min(25, d + 0.5))
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault()
        setDotDeg((d) => Math.max(-25, d - 0.5))
      } else if (e.code === 'Space') {
        e.preventDefault()
        recordMark()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [recordMark])

  // Convert visual angle (deg) to % position inside test strip calibrated to 40 cm baseline
  const maxSpanDeg = 24
  const scaleFactor = distanceCm / 40
  const crossPct = eye === 'OD' ? 14 : 86
  const degToPct = (deg: number) => crossPct + (deg / maxSpanDeg) * 72 * scaleFactor
  const dotPct = Math.max(4, Math.min(96, degToPct(dotDeg)))

  const zoneLeftPct = degToPct(target.xDeg - target.halfWidthDeg)
  const zoneWidthPct = (target.halfWidthDeg * 2 / maxSpanDeg) * 72 * scaleFactor

  return (
    <div className="eym-blind-wrap">
      <div className="eym-blind-header">
        <div className="eym-seg-group" role="group" aria-label={tx('选择测试眼')}>
          <button className={eye === 'OD' ? 'is-active' : ''} onClick={() => onEyeChange('OD')}>
            {tx('测右眼（遮左眼）')}
          </button>
          <button className={eye === 'OS' ? 'is-active' : ''} onClick={() => onEyeChange('OS')}>
            {tx('测左眼（遮右眼）')}
          </button>
        </div>
        <div className="eym-blind-dist">
          <span>{tx('屏幕距离（近似参考）')}</span>
          <input
            type="range"
            min={30}
            max={65}
            step={1}
            aria-label={tx('屏幕距离（近似参考）')}
            value={distanceCm}
            onChange={(e) => setDistanceCm(Number(e.target.value))}
          />
          <strong>{distanceCm} cm</strong>
        </div>
      </div>

      <p className="eym-blind-instruct">
        {eye === 'OD'
          ? tx('捂住左眼，右眼死死盯住左侧十字，缓慢向右拖动圆点（或点自动扫描），约 15° 处圆点会凭空消失。')
          : tx('捂住右眼，左眼死死盯住右侧十字，缓慢向左拖动圆点（或点自动扫描），约 15° 处圆点会凭空消失。')}
      </p>

      <div ref={stageRef} className="eym-blind-stage">
        {/* Theoretical physiological blind-spot zone (revealed after user marks or toggles) */}
        {revealZone && (
          <div
            className="eym-blind-zone"
            style={{
              left: `${zoneLeftPct}%`,
              width: `${Math.max(4, zoneWidthPct)}%`,
            }}
          >
            <span>{tx('生理盲点 ~15°')}</span>
          </div>
        )}

        {/* Degree ruler ticks */}
        <div className="eym-blind-axis">
          {[0, 5, 10, 15, 20].map((d) => {
            const signed = eye === 'OD' ? d : -d
            return (
              <span key={d} className="eym-blind-tick" style={{ left: `${degToPct(signed)}%`, display: degToPct(signed) > 96 || degToPct(signed) < 4 ? 'none' : undefined }}>
                {d}°
              </span>
            )
          })}
        </div>

        {/* Fixation Cross */}
        <div className="eym-fixation-cross" style={{ left: `${crossPct}%` }} aria-label={tx('注视十字')}>
          +
        </div>

        {/* Recorded Marks */}
        {marks.map((m, idx) => (
          <div
            key={idx}
            className={`eym-blind-mark ${m.hit ? 'is-hit' : ''}`}
            style={{ left: `${degToPct(m.deg)}%` }}
            title={`${Math.abs(m.deg).toFixed(1)}°`}
          />
        ))}

        {/* Moving Gold Target Dot */}
        <div
          className="eym-blind-dot"
          style={{
            left: `${dotPct}%`,
            transform: `translate(-50%, calc(-50% + ${6 * scaleFactor}px))`,
          }}
        />
      </div>

      <div className="eym-blind-controls">
        <input
          type="range"
          min={eye === 'OD' ? 0 : -24}
          max={eye === 'OD' ? 24 : 0}
          step={0.1}
          value={dotDeg}
          onChange={(e) => {
            setSweeping(false)
            setDotDeg(Number(e.target.value))
          }}
          aria-label={tx('移动圆点视角')}
        />
        <div className="eym-blind-readout">
          <span className="eym-mono">{Math.abs(dotDeg).toFixed(1)}° {tx('颞侧')}</span>
          <button className="eym-chip-btn" onClick={() => setSweeping((s) => !s)}>
            {tx(sweeping ? '停止扫描' : '自动扫描')}
          </button>
          <button className="eym-chip-btn eym-gold-btn" onClick={recordMark}>
            {tx('它消失了！标记')}
          </button>
          <button className="eym-chip-btn" onClick={() => setRevealZone((v) => !v)}>
            {tx(revealZone ? '隐藏理论区' : '显示理论区')}
          </button>
        </div>
      </div>

      {marks.length > 0 && (
        <div className="eym-blind-result">
          {marks[marks.length - 1].hit
            ? tx('命中！你刚把光斑移到了视神经乳头（视盘）上——那里没有任何视杆或视锥细胞，大脑自动用周围黑底“脑补”填平了空洞。')
            : tx('记录位置已标记：典型生理盲点位于注视点颞侧约 13°–17°、略偏下方 1.5°。微调视距后可再试一次。')}
        </div>
      )}
    </div>
  )
}
