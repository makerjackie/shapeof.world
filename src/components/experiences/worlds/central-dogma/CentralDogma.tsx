import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowCounterClockwise,
  BookOpen,
  Dna,
  Eye,
  EyeSlash,
  LinkSimple,
  Pause,
  Play,
  SlidersHorizontal,
  Sparkle,
  X,
} from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { GuideTour, GUIDE_REPLAY_EVENT } from '~/components/experiences/GuideTour'
import { useExperienceI18n } from '~/i18n/experience'
import { isWorldPaused } from '~/lib/world-playback'
import {
  HBB_MUTATION_INDEX,
  HBB_WILD_TYPE_DNA,
  SEQUENCE_PRESETS,
  compareToReference,
  cycleDnaBase,
  detectPresetId,
  dnaAtMutatedIndex,
  sanitizeDnaSequence,
  translateCodingDna,
  type DnaBase,
} from './codonEngine'
import {
  CLASSROOM_QUESTIONS,
  GUIDE_STEPS,
  SPEED_MULTIPLIERS,
  STAGES,
  readUrlState,
  writeUrlState,
  type SpeedMode,
  type StageId,
} from './kinetics'
import { CentralDogmaScene } from './CentralDogmaScene'
import './styles/CentralDogma.css'

export function CentralDogma({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()

  const initial = useMemo(() => {
    if (typeof window === 'undefined') {
      return { stage: 'kinesin' as StageId, dna: HBB_WILD_TYPE_DNA, speed: 'teaching' as SpeedMode, jitter: false }
    }
    return readUrlState(window.location.search)
  }, [])

  const [stage, setStage] = useState<StageId>(initial.stage)
  const [dna, setDna] = useState<string>(initial.dna)
  const [speed, setSpeed] = useState<SpeedMode>(initial.speed)
  const [jitter, setJitter] = useState<boolean>(initial.jitter)
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => (
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ))
  const [playing, setPlaying] = useState<boolean>(() => (
    !(typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  ))
  const [panelOpen, setPanelOpen] = useState<boolean>(false)
  const [classroomOpen, setClassroomOpen] = useState<boolean>(false)
  const [cleanView, setCleanView] = useState<boolean>(false)
  const [moreOpen, setMoreOpen] = useState<boolean>(false)
  const [copied, setCopied] = useState<boolean>(false)
  const [resetSignal, setResetSignal] = useState<number>(0)
  const [activeCodon, setActiveCodon] = useState<number>(0)
  const [rawInput, setRawInput] = useState<string>(initial.dna)
  const copiedTimerRef = useRef<number | null>(null)

  const interact = useCallback(() => controls.registerInteraction(), [controls.registerInteraction])

  const translation = useMemo(() => translateCodingDna(dna), [dna])
  const comparison = useMemo(() => compareToReference(dna, HBB_WILD_TYPE_DNA), [dna])
  const presetId = useMemo(() => detectPresetId(dna), [dna])
  const stageDef = useMemo(() => STAGES.find(s => s.id === stage) ?? STAGES[0], [stage])
  const speedDef = SPEED_MULTIPLIERS[speed]

  // Keep raw input box aligned when preset or base buttons change DNA
  useEffect(() => {
    setRawInput(dna)
  }, [dna])

  // Sync URL query params so any stage/DNA/speed/jitter state is shareable
  useEffect(() => {
    if (typeof window === 'undefined') return
    const query = writeUrlState({ stage, dna, speed, jitter })
    const nextUrl = `${window.location.pathname}${query}${window.location.hash}`
    if (`${window.location.pathname}${window.location.search}${window.location.hash}` !== nextUrl) {
      window.history.replaceState(null, '', nextUrl)
    }
  }, [dna, jitter, speed, stage])

  // Respect prefers-reduced-motion dynamically
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => {
      setReducedMotion(mq.matches)
      if (mq.matches) setPlaying(false)
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return
      if (isWorldPaused()) return
      if (e.code === 'Space') {
        e.preventDefault()
        setPlaying(p => !p)
        interact()
      } else if (e.key === '1') {
        setStage('kinesin'); interact()
      } else if (e.key === '2') {
        setStage('replication'); interact()
      } else if (e.key === '3') {
        setStage('transcription'); interact()
      } else if (e.key === '4') {
        setStage('translation'); interact()
      } else if (e.key === '5') {
        setStage('mutation'); interact()
      } else if (e.key === 'r' || e.key === 'R') {
        setResetSignal(n => n + 1); interact()
      } else if (e.key === 't' || e.key === 'T') {
        setJitter(j => !j); interact()
      } else if (e.key === 'e' || e.key === 'E') {
        setPanelOpen(o => !o); interact()
      } else if (e.key === 'h' || e.key === 'H') {
        setCleanView(c => !c); interact()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [interact])

  const selectStage = useCallback((next: StageId) => {
    setStage(next)
    setResetSignal(n => n + 1)
    interact()
  }, [interact])

  const applyPreset = (nextDna: string) => {
    const clean = sanitizeDnaSequence(nextDna)
    if (clean.length >= 3) {
      setDna(clean)
      interact()
    }
  }

  const cycleBaseAt = (idx: number) => {
    const cur = dna[idx] as DnaBase | undefined
    if (!cur) return
    setDna(dnaAtMutatedIndex(dna, idx, cycleDnaBase(cur)))
    interact()
  }

  const handleRawInputChange = (val: string) => {
    setRawInput(val)
    const clean = sanitizeDnaSequence(val)
    if (clean.length >= 3) {
      setDna(clean)
      interact()
    }
  }

  const copyShareUrl = () => {
    if (typeof window === 'undefined') return
    const query = writeUrlState({ stage, dna, speed, jitter })
    const url = `${window.location.origin}${window.location.pathname}${query}`
    navigator.clipboard?.writeText(url).catch(() => {})
    setCopied(true)
    if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current)
    copiedTimerRef.current = window.setTimeout(() => setCopied(false), 1800)
    interact()
  }

  const guideSteps = useMemo(() => GUIDE_STEPS.map(step => ({
    title: tx(step.titleZh),
    body: tx(step.bodyZh),
    durationMs: 11000,
    action: () => {
      setStage(step.stage)
      setResetSignal(n => n + 1)
      if (step.titleZh === '加上真实的热颤动') setJitter(true)
      if (step.dna) setDna(step.dna)
    },
  })), [tx])

  return (
    <div className={`cd-root${cleanView ? ' cd-clean' : ''}`} data-stage={stage}>
      <div className="cd-canvas-wrap">
        <CentralDogmaScene
          stage={stage}
          playing={playing}
          speedFactor={speedDef.factor}
          jitter={jitter}
          reducedMotion={reducedMotion}
          resetSignal={resetSignal}
          mrna={translation.mrna}
          chain={translation.chain}
          mutatedCodonIndices={comparison.changedCodonIndices}
          isSickle={comparison.isSickleCellVariant}
          onInteract={interact}
          onActiveCodonChange={setActiveCodon}
        />
      </div>

      {/* Subtle corner readability chip (never blocks 3D hero) */}
      <header className="cd-hud-top">
        <div className="cd-stage-badge">
          <span className="cd-kicker">{tx(stageDef.kickerZh)}</span>
          <h1 className="cd-title">{tx(stageDef.titleZh)}</h1>
          <div className="cd-meta">
            <span className="cd-pdb">{stageDef.pdbLabel}</span>
            <span className="cd-sep">·</span>
            <span className="cd-rate">{tx(stageDef.rateValueZh)}</span>
          </div>
        </div>

        <div className="cd-top-actions">
          <button
            type="button"
            className="cd-icon-btn"
            aria-label={tx('编辑 DNA 与突变')}
            aria-pressed={panelOpen}
            onClick={() => { setPanelOpen(o => !o); setClassroomOpen(false); interact() }}
          >
            <Dna size={16} weight="duotone" />
            <span>{tx('改碱基')}</span>
          </button>
          <button
            type="button"
            className="cd-icon-btn"
            aria-label={tx('课堂讨论题')}
            aria-pressed={classroomOpen}
            onClick={() => { setClassroomOpen(o => !o); setPanelOpen(false); interact() }}
          >
            <BookOpen size={16} weight="duotone" />
            <span className="cd-hide-xs">{tx('课堂')}</span>
          </button>
          <button
            type="button"
            className="cd-icon-btn"
            aria-label={tx('复制分享链接')}
            onClick={copyShareUrl}
          >
            <LinkSimple size={16} />
            <span className="cd-hide-xs">{copied ? tx('已复制') : tx('分享')}</span>
          </button>
          <button
            type="button"
            className="cd-icon-btn cd-icon-only"
            aria-label={cleanView ? tx('显示界面') : tx('净画面')}
            onClick={() => { setCleanView(c => !c); interact() }}
          >
            {cleanView ? <Eye size={16} /> : <EyeSlash size={16} />}
          </button>
        </div>
      </header>

      {/* Mutation stage compact side-by-side labels */}
      {stage === 'mutation' && !cleanView && (
        <div className="cd-compare-labels" aria-hidden="true">
          <div className="cd-compare-col">
            <span className="cd-compare-tag">PDB 1A3N</span>
            <strong>{tx('正常 HbA · 亲水分散')}</strong>
          </div>
          <div className="cd-compare-col cd-compare-hbs">
            <span className="cd-compare-tag cd-tag-gold">PDB 2HBS</span>
            <strong>{tx('镰状 HbS · 疏水成纤维')}</strong>
          </div>
        </div>
      )}

      {/* Restore chrome button when in clean view */}
      {cleanView && (
        <button
          type="button"
          className="cd-restore-btn"
          onClick={() => setCleanView(false)}
        >
          <Eye size={15} />
          <span>{tx('显示控制')}</span>
        </button>
      )}

      {/* Collapsible DNA Editor & Molecular Inspector Drawer */}
      <aside className={`cd-drawer${panelOpen ? ' cd-drawer-open' : ''}`} aria-label={tx('编辑 DNA 与突变')}>
        <div className="cd-drawer-head">
          <div>
            <span className="cd-drawer-kicker">{tx('中心法则实时计算')}</span>
            <h2>{tx('亲手改一个碱基')}</h2>
          </div>
          <button type="button" className="cd-close-btn" aria-label={tx('关闭面板')} onClick={() => setPanelOpen(false)}>
            <X size={16} />
          </button>
        </div>

        <div className="cd-drawer-body">
          <div className="cd-presets">
            {SEQUENCE_PRESETS.map(p => (
              <button
                key={p.id}
                type="button"
                className={`cd-preset-btn${presetId === p.id ? ' active' : ''}`}
                onClick={() => applyPreset(p.dna)}
              >
                <span>{tx(p.labelZh)}</span>
              </button>
            ))}
          </div>

          <div className={`cd-status-banner cd-status-${comparison.kind}`}>
            <strong>{tx(comparison.labelZh)}</strong>
            <p>{tx(comparison.detailZh)}</p>
          </div>

          <div className="cd-seq-block">
            <div className="cd-seq-label">
              <span>{tx('DNA 编码链 (5′→3′)')}</span>
              <span className="cd-seq-hint">{tx('点击单碱基切换 A/T/G/C')}</span>
            </div>
            <div className="cd-base-grid" role="group" aria-label={tx('DNA 编码链 (5′→3′)')}>
              {dna.split('').map((b, idx) => {
                const isMut = comparison.changedBaseIndices.includes(idx)
                const isSickleSpot = idx === HBB_MUTATION_INDEX
                return (
                  <button
                    key={idx}
                    type="button"
                    className={`cd-base-chip cd-b-${b}${isMut ? ' mutated' : ''}${isSickleSpot ? ' hotspot' : ''}${idx > 0 && idx % 3 === 0 ? ' codon-gap' : ''}`}
                    title={`#${idx + 1} (${b})`}
                    onClick={() => cycleBaseAt(idx)}
                  >
                    {b}
                  </button>
                )
              })}
            </div>
            <div className="cd-seq-label">
              <span>{tx('DNA 模板链 (3′→5′)')}</span>
              <span className="cd-seq-mono">{translation.templateDna.slice(0, 18)}{translation.templateDna.length > 18 ? '…' : ''}</span>
            </div>
          </div>

          <label className="cd-raw-input-wrap">
            <span>{tx('或直接输入序列（最多 60 bp）')}</span>
            <input
              type="text"
              value={rawInput}
              maxLength={60}
              spellCheck={false}
              autoCapitalize="characters"
              onChange={e => handleRawInputChange(e.target.value)}
            />
          </label>

          <div className="cd-seq-block">
            <div className="cd-seq-label">
              <span>{tx('mRNA 密码子 (5′→3′)')}</span>
              <span className="cd-seq-mono">{translation.mrna.slice(0, 18)}{translation.mrna.length > 18 ? '…' : ''}</span>
            </div>
            <div className="cd-codon-strip">
              {translation.codons.map(c => {
                const changed = comparison.changedCodonIndices.includes(c.index)
                const isActive = stage === 'translation' && activeCodon === c.index
                return (
                  <div
                    key={c.index}
                    className={`cd-codon-cell${changed ? ' changed' : ''}${c.isStop ? ' stop' : ''}${isActive ? ' active' : ''}${c.isTruncatedAfterStop ? ' muted' : ''}`}
                  >
                    <small className="cd-codon-idx">{c.hgvsPos}</small>
                    <span className="cd-codon-rna">{c.mrnaCodon}</span>
                    <strong style={{ color: c.info.color }}>{c.amino3}</strong>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="cd-note-box">
            <p>{tx('HBB 编号说明：成熟 β-珠蛋白切除了起始 Met，因此 HGVS p.Glu7Val 与经典文献 p.Glu6Val（c.20A>T）指同一位点。')}</p>
            <button type="button" className="cd-jump-mut-btn" onClick={() => { selectStage('mutation'); setPanelOpen(false) }}>
              <Sparkle size={14} weight="duotone" />
              <span>{tx('查看 1A3N vs 2HBS 三维对照')}</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Classroom Discussion Drawer */}
      <aside className={`cd-drawer${classroomOpen ? ' cd-drawer-open' : ''}`} aria-label={tx('课堂讨论题')}>
        <div className="cd-drawer-head">
          <div>
            <span className="cd-drawer-kicker">{tx('高中生物必修二')}</span>
            <h2>{tx('三个课堂讨论题')}</h2>
          </div>
          <button type="button" className="cd-close-btn" aria-label={tx('关闭面板')} onClick={() => setClassroomOpen(false)}>
            <X size={16} />
          </button>
        </div>
        <div className="cd-drawer-body">
          {CLASSROOM_QUESTIONS.map((item, idx) => (
            <article key={idx} className="cd-question-card">
              <span className="cd-q-num">Q{idx + 1}</span>
              <h3>{tx(item.qZh)}</h3>
              <p>{tx(item.hintZh)}</p>
            </article>
          ))}
          <div className="cd-note-box">
            <p>{tx('数据出处：RCSB PDB 3J8Y / 7PFO / 1KX5 / 5FLM / 4V6X / 1A3N / 2HBS（CC0）。')}</p>
            <p className="cd-src-line">{stageDef.rateSource}</p>
          </div>
        </div>
      </aside>

      {/* Bottom compact scientific dock */}
      <footer className="cd-hud-bottom">
        <nav className="cd-stage-rail" aria-label={tx('切换分子阶段')}>
          {STAGES.map(s => (
            <button
              key={s.id}
              type="button"
              className={`cd-stage-tab${stage === s.id ? ' active' : ''}`}
              aria-pressed={stage === s.id}
              onClick={() => selectStage(s.id)}
            >
              <span className="cd-tab-idx">0{s.index + 1}</span>
              <span>{tx(s.shortZh)}</span>
            </button>
          ))}
        </nav>

        <div className="cd-controls-bar">
          <div className="cd-ctrl-left">
            <button
              type="button"
              className="cd-pill-btn cd-play-btn"
              aria-label={playing ? tx('暂停') : tx('播放')}
              onClick={() => { setPlaying(p => !p); interact() }}
            >
              {playing ? <Pause size={14} weight="fill" /> : <Play size={14} weight="fill" />}
              <span>{playing ? tx('暂停') : tx('播放')}</span>
            </button>

            <button
              type="button"
              className={`cd-pill-btn cd-mobile-more${moreOpen ? ' active' : ''}`}
              aria-expanded={moreOpen}
              onClick={() => { setMoreOpen(m => !m); interact() }}
            >
              <SlidersHorizontal size={14} />
              <span>{tx('更多')}</span>
            </button>

            <div className={`cd-secondary-ctrls${moreOpen ? ' open' : ''}`}>
            <div className="cd-speed-group" role="group" aria-label={tx('速度控制')}>
              {(['slow', 'teaching', 'literature'] as SpeedMode[]).map(m => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={speed === m}
                  className={speed === m ? 'active' : ''}
                  onClick={() => { setSpeed(m); interact() }}
                >
                  {tx(SPEED_MULTIPLIERS[m].labelZh)}
                </button>
              ))}
            </div>

            <button
              type="button"
              className={`cd-pill-btn${jitter ? ' active' : ''}`}
              aria-pressed={jitter}
              onClick={() => { setJitter(j => !j); interact() }}
            >
              <SlidersHorizontal size={14} />
              <span>{tx('热颤动')}</span>
            </button>

            <button
              type="button"
              className="cd-pill-btn cd-icon-only"
              aria-label={tx('重置视角')}
              onClick={() => { setResetSignal(n => n + 1); interact() }}
            >
              <ArrowCounterClockwise size={14} />
            </button>

            <button
              type="button"
              className="cd-pill-btn"
              onClick={() => {
                window.dispatchEvent(new CustomEvent(GUIDE_REPLAY_EVENT, { detail: { worldId: 'central-dogma' } }))
                interact()
              }}
            >
              <span>{tx('导览')}</span>
            </button>
            </div>
          </div>

          <p className="cd-disclaimer">
            {tx('分子真实运动为随机热碰撞，动画为理想化呈现')}
          </p>
        </div>
      </footer>

      <GuideTour
        worldId="central-dogma"
        steps={guideSteps}
        placement="stage"
        kicker={tx('从 DNA 到蛋白质')}
        exitLabel={tx('结束导览')}
        stagePlan={[{ position: 'bottom-left', mobilePosition: 'top-left', tone: 'dark', treatment: 'caption', width: 'narrow' }]}
      />
    </div>
  )
}
