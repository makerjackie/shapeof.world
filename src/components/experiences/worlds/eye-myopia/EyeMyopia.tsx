import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { GuideTour, GUIDE_REPLAY_EVENT } from '~/components/experiences/GuideTour'
import { useExperienceI18n } from '~/i18n/experience'
import { useI18n } from '~/i18n/index'
import { isWorldPaused } from '~/lib/world-playback'
import { MYOPIA_FACTS } from './model/facts'
import {
  NAVARRO_1985,
  formatDiopter,
  maxAccommodationForAge,
  simulateEyeOptics,
  type ColorVisionMode,
  type CorrectionMode,
} from './model/optics'
import {
  CLASSROOM_QUESTIONS,
  DEFAULT_EYE_STATE,
  EYE_PRESETS,
  decodeEyeStateFromParams,
  encodeEyeStateToParams,
  toOpticalInput,
  type EyeViewMode,
  type EyeWorldState,
} from './model/state'
import { BlindSpotTest } from './scene/BlindSpotTest'
import { EyeScene } from './scene/EyeScene'
import { RetinaScene, type RetinaZone } from './scene/RetinaScene'
import { VisionPreview } from './scene/VisionPreview'
import './styles/EyeMyopia.css'

const DISTANCE_OPTIONS: { labelZh: string; labelEn: string; value: number }[] = [
  { labelZh: '远眺 ∞', labelEn: 'Far ∞', value: Infinity },
  { labelZh: '2 m', labelEn: '2 m', value: 2.0 },
  { labelZh: '0.5 m', labelEn: '0.5 m', value: 0.5 },
  { labelZh: '0.33 m', labelEn: '0.33 m', value: 0.33 },
  { labelZh: '0.25 m', labelEn: '0.25 m', value: 0.25 },
]

export function EyeMyopia({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const { locale } = useI18n()
  const isEn = locale === 'en'

  const [state, setState] = useState<EyeWorldState>(() => {
    if (typeof window === 'undefined') return DEFAULT_EYE_STATE
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const decoded = decodeEyeStateFromParams(window.location.search, DEFAULT_EYE_STATE)
    return { ...decoded, playing: !prefersReduced }
  })
  const [resetToken, setResetToken] = useState(0)
  const [panelOpen, setPanelOpen] = useState(false)
  const [drawerTab, setDrawerTab] = useState<'controls' | 'facts' | 'class'>('controls')
  const [retinaZone, setRetinaZone] = useState<RetinaZone>('fovea')
  const [copied, setCopied] = useState(false)
  const cleanMode = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('clean') === '1'

  const interact = useCallback(() => {
    controls.registerInteraction()
  }, [controls.registerInteraction])

  const patch = useCallback(
    (partial: Partial<EyeWorldState>) => {
      setState((prev) => ({ ...prev, ...partial }))
      interact()
    },
    [interact],
  )

  // Keep URL query string synchronized for instant shareable prescription links
  useEffect(() => {
    if (typeof window === 'undefined') return
    const qs = encodeEyeStateToParams(state).toString()
    const nextUrl = `${window.location.pathname}?${qs}${window.location.hash}`
    window.history.replaceState(null, '', nextUrl)
  }, [state])

  // Respect system prefers-reduced-motion changes
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => {
      if (mq.matches) setState((s) => ({ ...s, playing: false }))
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  // Animate LASIK / Ortho-K corneal reshaping smoothly when selected
  useEffect(() => {
    if (!state.playing) return
    if (state.correction === 'lasik' && state.lasikProgress < 1) {
      let raf = 0
      let last = 0
      const step = (now: number) => {
        if (!isWorldPaused() && last) {
          const dt = Math.min(0.06, (now - last) / 1000)
          setState((prev) => ({ ...prev, lasikProgress: Math.min(1, prev.lasikProgress + dt * 0.42) }))
        }
        last = now
        raf = requestAnimationFrame(step)
      }
      raf = requestAnimationFrame(step)
      return () => cancelAnimationFrame(raf)
    }
    if (state.correction === 'orthok' && state.orthokProgress < 1) {
      let raf = 0
      let last = 0
      const step = (now: number) => {
        if (!isWorldPaused() && last) {
          const dt = Math.min(0.06, (now - last) / 1000)
          setState((prev) => ({ ...prev, orthokProgress: Math.min(1, prev.orthokProgress + dt * 0.38) }))
        }
        last = now
        raf = requestAnimationFrame(step)
      }
      raf = requestAnimationFrame(step)
      return () => cancelAnimationFrame(raf)
    }
  }, [state.correction, state.lasikProgress, state.orthokProgress, state.playing])

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return
      }
      if (e.key === '1') patch({ mode: 'optics' })
      else if (e.key === '2') patch({ mode: 'vision' })
      else if (e.key === '3') patch({ mode: 'retina' })
      else if (e.key === '4') patch({ mode: 'blindspot' })
      else if (e.key.toLowerCase() === 'r') {
        setResetToken((n) => n + 1)
        interact()
      } else if (e.key.toLowerCase() === 'g') {
        patch({ correction: state.correction === 'glasses' ? 'none' : 'glasses' })
      } else if (e.key.toLowerCase() === 'p') {
        patch({ playing: !state.playing })
      } else if (e.key === 'ArrowRight' && state.mode === 'optics') {
        patch({ axialLengthMm: Math.min(28.5, state.axialLengthMm + 0.1) })
      } else if (e.key === 'ArrowLeft' && state.mode === 'optics') {
        patch({ axialLengthMm: Math.max(20.5, state.axialLengthMm - 0.1) })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [patch, interact, state.correction, state.playing, state.mode, state.axialLengthMm])

  const opticalInput = useMemo(() => toOpticalInput(state), [state])
  const result = useMemo(() => simulateEyeOptics(opticalInput), [opticalInput])
  const s = result.summary
  const maxAcc = maxAccommodationForAge(state.ageYears)

  const selectCorrection = (corr: CorrectionMode) => {
    if (corr === 'lasik') {
      patch({ correction: 'lasik', lasikProgress: state.playing ? 0.04 : 1.0 })
    } else if (corr === 'orthok') {
      patch({ correction: 'orthok', orthokProgress: state.playing ? 0.04 : 1.0 })
    } else {
      patch({ correction: corr })
    }
  }

  const copyShareLink = useCallback(() => {
    if (typeof window === 'undefined') return
    const url = window.location.href
    navigator.clipboard?.writeText(url).catch(() => {})
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1800)
    interact()
  }, [interact])

  const focusStatus =
    Math.abs(s.focusOffsetMm) < 0.16
      ? tx('焦点落在视网膜上')
      : s.focusOffsetMm < 0
        ? tx('焦点落在视网膜前（近视离焦）')
        : tx('焦点落在视网膜后（远视/调节不足）')

  const guideSteps = useMemo(
    () => [
      {
        title: tx('光路进入眼球'),
        body: tx('平行光线先经角膜（贡献约三分之二屈光力），再通过可变形的晶状体折射汇聚到眼底。'),
        action: () => patch({ mode: 'optics', axialLengthMm: NAVARRO_1985.emmetropicAxialLength, correction: 'none', cylinderD: 0, objectDistanceM: Infinity, accommodationD: 0, autoFocus: false }),
      },
      {
        title: tx('眼轴拉长引发近视'),
        body: tx('眼轴从 24.0 mm 拉长至 25.4 mm，焦点肉眼可见滑到视网膜前方，画面形成弥散圆光斑。'),
        action: () => patch({ mode: 'optics', axialLengthMm: 25.4, correction: 'none', cylinderD: 0 }),
      },
      {
        title: tx('凹透镜矫正'),
        body: tx('角膜前 12 mm 处的凹透镜先发散光线，把焦点重新推回视网膜上，但眼轴长度本身不变。'),
        action: () => patch({ mode: 'optics', axialLengthMm: 25.4, correction: 'glasses' }),
      },
      {
        title: tx('激光切削角膜弧面'),
        body: tx('激光手术改变角膜前表面曲率（永久降低屈光力），请留意右侧角膜半径 R1 读数变化。'),
        action: () => patch({ mode: 'optics', axialLengthMm: 25.4, correction: 'lasik', lasikProgress: 0.08 }),
      },
      {
        title: tx('我不戴眼镜看到的世界'),
        body: tx('拖动中间分屏线，直接对比裸眼与矫正后的夜景光斑和文字锐度，也可复制链接分享给朋友。'),
        action: () => patch({ mode: 'vision', axialLengthMm: 25.4, correction: 'glasses', splitVision: true, visionScene: 'street' }),
      },
      {
        title: tx('钻进视网膜看感光细胞'),
        body: tx('中央凹密集排布视锥细胞负责锐利彩视，外围分布视杆细胞；视盘出口处没有任何感光细胞。'),
        action: () => {
          patch({ mode: 'retina' })
          setRetinaZone('fovea')
        },
      },
      {
        title: tx('当场测出你的生理盲点'),
        body: tx('遮住一只眼死盯十字，把圆点移到颞侧约 15° 处，它会突然消失在视盘位置。'),
        action: () => patch({ mode: 'blindspot' }),
      },
    ],
    [tx, patch],
  )

  return (
    <div
      className="eym-world"
      data-mode={state.mode}
      data-correction={state.correction}
      data-axial={state.axialLengthMm.toFixed(2)}
      data-focus-offset={s.focusOffsetMm.toFixed(3)}
    >
      {/* Main Viewport Layer */}
      <div className="eym-stage">
        {state.mode === 'optics' && (
          <EyeScene
            result={result}
            axialLengthMm={state.axialLengthMm}
            pupilMm={state.pupilMm}
            axisDeg={state.axisDeg}
            cylinderD={state.cylinderD}
            correction={state.correction}
            orthokProgress={state.orthokProgress}
            lasikProgress={state.lasikProgress}
            showChromatic={state.showChromatic}
            showCutaway={state.showCutaway}
            playing={state.playing}
            resetToken={resetToken}
            cleanMode={cleanMode}
            onInteraction={interact}
            onDiveRetina={() => patch({ mode: 'retina' })}
          />
        )}
        {state.mode === 'vision' && (
          <VisionPreview
            scene={state.visionScene}
            splitVision={state.splitVision}
            colorVision={state.colorVision}
            correction={state.correction}
            axisDeg={state.axisDeg}
            uncorrected={result.uncorrectedSummary}
            active={state.correction === 'none' && state.splitVision ? result.correctedSummary : result.summary}
            onSceneChange={(visionScene) => patch({ visionScene })}
            onSplitChange={(splitVision) => patch({ splitVision })}
            onCopyLink={copyShareLink}
            copied={copied}
          />
        )}
        {state.mode === 'retina' && (
          <RetinaScene
            zone={retinaZone}
            colorVision={state.colorVision}
            playing={state.playing}
            onInteraction={interact}
          />
        )}
        {state.mode === 'blindspot' && (
          <BlindSpotTest eye={state.blindSpotEye} onEyeChange={(blindSpotEye) => patch({ blindSpotEye })} />
        )}
      </div>

      {!cleanMode && (
        <>
      {/* Minimal Top Brand & Disclaimer Title (no duplicate header!) */}
      <div className="eym-title-block">
        <p className="eym-kicker">NAVARRO (1985) OPTICAL LAB · {tx('非医疗建议')}</p>
        <h1 className="eym-title">{tx('眼睛与近视')}</h1>
        <p className="eym-subtitle">{tx('实时光线追迹模型眼与视网膜剖面示意')}</p>
      </div>

      {/* Mode Switcher Tabs */}
      <nav className="eym-mode-tabs" aria-label={tx('视图模式')}>
        {([
          ['optics', '光学实验室', '01'],
          ['vision', '不戴眼镜的世界', '02'],
          ['retina', '钻进视网膜', '03'],
          ['blindspot', '盲点实测', '04'],
        ] as [EyeViewMode, string, string][]).map(([id, label, num]) => (
          <button
            key={id}
            aria-pressed={state.mode === id}
            className={state.mode === id ? 'is-active' : ''}
            onClick={() => patch({ mode: id })}
          >
            <small>{num}</small>
            <span>{tx(label)}</span>
          </button>
        ))}
      </nav>

      {/* Bottom Retina Zone Switcher */}
      {state.mode === 'retina' && (
        <div className="eym-retina-bar">
          {([
            ['fovea', '黄斑中心凹（高密视锥）'],
            ['parafovea', '旁中心区（混合）'],
            ['periphery', '周边部（视杆为主）'],
            ['disc', '视盘 / 生理盲点'],
          ] as [RetinaZone, string][]).map(([z, label]) => (
            <button
              key={z}
              className={retinaZone === z ? 'is-active' : ''}
              onClick={() => {
                setRetinaZone(z)
                interact()
              }}
            >
              {tx(label)}
            </button>
          ))}
          <span className="eym-retina-note">{tx('假彩示意：蓝 S / 绿 M / 橙红 L 视锥 · 银灰视杆')}</span>
        </div>
      )}

      {/* Telemetry Instrument Strip (Optics & Vision modes) */}
      {(state.mode === 'optics' || state.mode === 'vision') && (
        <div className="eym-telemetry" aria-live="polite">
          <div className="eym-metric">
            <span>{tx('眼轴长度')}</span>
            <strong>{state.axialLengthMm.toFixed(2)} mm</strong>
          </div>
          <div className="eym-metric">
            <span>{tx('等效验光')}</span>
            <strong className={s.ocularRefractionD < -0.25 ? 'is-warn' : ''}>
              {formatDiopter(s.spectacleRxSphereD)}
              {Math.abs(s.spectacleRxCylD) >= 0.25 ? ` / ${formatDiopter(s.spectacleRxCylD)}` : ''}
            </strong>
          </div>
          <div className="eym-metric">
            <span>{tx('焦点偏移')}</span>
            <strong className={Math.abs(s.focusOffsetMm) < 0.16 ? 'is-gold' : 'is-warn'}>
              {s.focusOffsetMm >= 0 ? '+' : ''}
              {s.focusOffsetMm.toFixed(2)} mm
            </strong>
          </div>
          <div className="eym-metric">
            <span>{tx('弥散圆')}</span>
            <strong>{Math.round(s.blurCircleMm * 1000)} μm</strong>
          </div>
          <div className="eym-metric eym-metric-wide">
            <span>{focusStatus}</span>
            <strong className="is-gold">{s.acuity.snellen}</strong>
          </div>
        </div>
      )}

      {/* Mobile Drawer Toggle */}
      <button
        className="eym-drawer-toggle"
        aria-expanded={panelOpen}
        onClick={() => setPanelOpen((o) => !o)}
      >
        {tx(panelOpen ? '收起仪器' : '调节与矫正')}
      </button>

      {/* Right Precision Control Rail */}
      <aside className={`eym-rail ${panelOpen ? 'is-open' : ''}`} aria-label={tx('光学参数控制')}>
        <div className="eym-rail-tabs">
          <button className={drawerTab === 'controls' ? 'is-active' : ''} onClick={() => setDrawerTab('controls')}>
            {tx('参数')}
          </button>
          <button className={drawerTab === 'facts' ? 'is-active' : ''} onClick={() => setDrawerTab('facts')}>
            {tx('数据')}
          </button>
          <button className={drawerTab === 'class' ? 'is-active' : ''} onClick={() => setDrawerTab('class')}>
            {tx('课堂')}
          </button>
        </div>

        {drawerTab === 'controls' && (
          <div className="eym-rail-body">
            {/* Quick Presets */}
            <section className="eym-sec">
              <div className="eym-sec-head">{tx('常见屈光预设')}</div>
              <div className="eym-preset-grid">
                {EYE_PRESETS.map((p) => (
                  <button key={p.id} className="eym-preset-btn" onClick={() => patch(p.patch)}>
                    <span>{isEn ? p.labelEn : p.labelZh}</span>
                    <small>{isEn ? p.tagEn : p.tagZh}</small>
                  </button>
                ))}
              </div>
            </section>

            {/* Core Optics Sliders */}
            <section className="eym-sec">
              <div className="eym-sec-head">{tx('核心光学联动')}</div>

              <label className="eym-slider">
                <div>
                  <span>{tx('眼轴长度')}</span>
                  <output>{state.axialLengthMm.toFixed(2)} mm</output>
                </div>
                <input
                  type="range"
                  min={21.0}
                  max={28.0}
                  step={0.05}
                  aria-label={tx('眼轴长度')}
                  value={state.axialLengthMm}
                  onChange={(e) => patch({ axialLengthMm: Number(e.target.value) })}
                />
              </label>

              <div className="eym-row-btns">
                {DISTANCE_OPTIONS.map((opt) => (
                  <button
                    key={String(opt.value)}
                    className={state.objectDistanceM === opt.value ? 'is-active' : ''}
                    onClick={() => patch({ objectDistanceM: opt.value })}
                  >
                    {isEn ? opt.labelEn : opt.labelZh}
                  </button>
                ))}
              </div>

              <details className="eym-adv">
                <summary>{tx('进阶：调节 · 老花 · 散光 · 瞳孔')}</summary>
                <div className="eym-adv-body">
              <label className="eym-slider">
                <div>
                  <span>{tx('晶状体调节力')}</span>
                  <output>
                    {s.effectiveAccommodationD.toFixed(1)} / {maxAcc.toFixed(1)} D
                  </output>
                </div>
                <input
                  type="range"
                  min={0}
                  max={10}
                  step={0.1}
                  aria-label={tx('晶状体调节力')}
                  value={state.accommodationD}
                  onChange={(e) => patch({ accommodationD: Number(e.target.value), autoFocus: false })}
                />
              </label>

              <label className="eym-slider">
                <div>
                  <span>{tx('年龄（老花上限）')}</span>
                  <output>{state.ageYears} {tx('岁')}</output>
                </div>
                <input
                  type="range"
                  min={10}
                  max={75}
                  step={1}
                  aria-label={tx('年龄（老花上限）')}
                  value={state.ageYears}
                  onChange={(e) => patch({ ageYears: Number(e.target.value) })}
                />
              </label>

              <label className="eym-slider">
                <div>
                  <span>{tx('瞳孔直径')}</span>
                  <output>{state.pupilMm.toFixed(1)} mm</output>
                </div>
                <input
                  type="range"
                  min={2.5}
                  max={7.5}
                  step={0.1}
                  aria-label={tx('瞳孔直径')}
                  value={state.pupilMm}
                  onChange={(e) => patch({ pupilMm: Number(e.target.value) })}
                />
              </label>

              <label className="eym-slider">
                <div>
                  <span>{tx('散光柱镜')}</span>
                  <output>{state.cylinderD.toFixed(2)} D</output>
                </div>
                <input
                  type="range"
                  min={0}
                  max={4.0}
                  step={0.25}
                  aria-label={tx('散光柱镜')}
                  value={Math.abs(state.cylinderD)}
                  onChange={(e) => patch({ cylinderD: -Number(e.target.value) })}
                />
              </label>

              {Math.abs(state.cylinderD) > 0.05 && (
                <label className="eym-slider">
                  <div>
                    <span>{tx('散光轴位')}</span>
                    <output>{Math.round(state.axisDeg)}°</output>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={180}
                    step={5}
                    aria-label={tx('散光轴位')}
                    value={state.axisDeg}
                    onChange={(e) => patch({ axisDeg: Number(e.target.value) })}
                  />
                </label>
              )}
                </div>
              </details>
            </section>

            {/* Three Corrections Comparison */}
            <section className="eym-sec">
              <div className="eym-sec-head">{tx('三大矫正对比')}</div>
              <div className="eym-corr-grid">
                {([
                  ['none', '裸眼'],
                  ['glasses', '框架镜片'],
                  ['orthok', 'OK 镜塑形'],
                  ['lasik', '激光切削'],
                ] as [CorrectionMode, string][]).map(([id, label]) => (
                  <button
                    key={id}
                    className={state.correction === id ? 'is-active' : ''}
                    onClick={() => selectCorrection(id)}
                  >
                    {tx(label)}
                  </button>
                ))}
              </div>
              <div className="eym-readout-mini">
                <span>R₁ = {s.corneaAntEffectiveR.toFixed(2)} mm</span>
                <span>{tx('角膜屈光变化')} {s.corneaDeltaPowerD >= 0 ? '+' : ''}{s.corneaDeltaPowerD.toFixed(2)} D</span>
              </div>
              {state.correction === 'lasik' && (
                <div className="eym-readout-mini">
                  <span>{tx('估算切削深度')}</span>
                  <strong>≈ {Math.round(s.lasikAblationUm)} μm</strong>
                </div>
              )}
            </section>

            {/* Display & Color Vision */}
            <section className="eym-sec">
              <div className="eym-sec-head">{tx('色觉与显示')}</div>
              <div className="eym-row-btns">
                {([
                  ['normal', '正常'],
                  ['protanopia', '红盲'],
                  ['deuteranopia', '绿盲'],
                  ['tritanopia', '蓝黄盲'],
                ] as [ColorVisionMode, string][]).map(([id, label]) => (
                  <button
                    key={id}
                    className={state.colorVision === id ? 'is-active' : ''}
                    onClick={() => patch({ colorVision: id })}
                  >
                    {tx(label)}
                  </button>
                ))}
              </div>
              <div className="eym-toggle-row">
                <button
                  className={`eym-chip-btn ${state.showChromatic ? 'is-active' : ''}`}
                  onClick={() => patch({ showChromatic: !state.showChromatic })}
                >
                  {tx('色散光束')}
                </button>
                <button
                  className={`eym-chip-btn ${state.showCutaway ? 'is-active' : ''}`}
                  onClick={() => patch({ showCutaway: !state.showCutaway })}
                >
                  {tx(state.showCutaway ? '剖面打开' : '完整眼球')}
                </button>
              </div>
              <div className="eym-toggle-row">
                <button className="eym-chip-btn" onClick={() => { setResetToken((n) => n + 1); interact() }}>
                  {tx('重置视角')}
                </button>
                <button className="eym-chip-btn eym-gold-btn" onClick={copyShareLink}>
                  {tx(copied ? '已复制链接' : '分享当前状态')}
                </button>
              </div>
              <button
                className="eym-chip-btn eym-full-btn"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent(GUIDE_REPLAY_EVENT, { detail: { worldId: 'eye-myopia' } }))
                  interact()
                }}
              >
                {tx('播放导览（7 步）')}
              </button>
            </section>
          </div>
        )}

        {drawerTab === 'facts' && (
          <div className="eym-rail-body">
            {MYOPIA_FACTS.map((f) => (
              <div key={f.id} className="eym-fact-card">
                <div className="eym-fact-stat">{isEn && f.statEn ? f.statEn : f.stat}</div>
                <div className="eym-fact-title">{isEn ? f.labelEn : f.labelZh}</div>
                <p>{isEn ? f.detailEn : f.detailZh}</p>
                <a href={f.sourceUrl} target="_blank" rel="noreferrer">
                  {f.sourceLabel} ↗
                </a>
              </div>
            ))}
            <div className="eym-disclaimer-box">
              {tx('免责声明：非医疗建议，不替人判断该不该做手术。结构与视网膜细胞为解剖示意与真实光学模型结合。')}
            </div>
          </div>
        )}

        {drawerTab === 'class' && (
          <div className="eym-rail-body">
            <div className="eym-sec-head">{tx('三个课堂讨论题')}</div>
            {CLASSROOM_QUESTIONS.map((q, idx) => (
              <div key={q.id} className="eym-question-card">
                <span className="eym-q-num">0{idx + 1}</span>
                <p>{isEn ? q.en : q.zh}</p>
                <small>{isEn ? q.hintEn : q.hintZh}</small>
              </div>
            ))}
            <div className="eym-disclaimer-box">
              {tx('键盘操作：1–4 切换视图 · ←/→ 调眼轴 · G 开关眼镜 · R 复位镜头 · P 暂停光脉冲')}
            </div>
          </div>
        )}
      </aside>

      {/* Bottom Disclaimer Micro-Line */}
      <div className="eym-foot-notice">
        {tx('非医疗建议，不替人判断该不该做手术 · 解剖结构与视网膜细胞为示意与真实光学模型结合')}
      </div>

        </>
      )}

      {/* Optional 7-Step GuideTour */}
      {!cleanMode && <GuideTour
        worldId="eye-myopia"
        steps={guideSteps}
        placement="stage"
        kicker={tx('光学导览')}
        exitLabel={tx('结束导览')}
        stagePlan={[
          { position: 'bottom-left', mobilePosition: 'top-left', tone: 'light', treatment: 'caption', width: 'narrow' },
        ]}
      />}
    </div>
  )
}
