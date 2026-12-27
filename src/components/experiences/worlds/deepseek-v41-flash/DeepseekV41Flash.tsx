import {
  ArrowCounterClockwise, ArrowUUpLeft, CirclesThreePlus, Database, ImageSquare, MagnifyingGlassMinus,
  MagnifyingGlassPlus, PenNib, SpeakerHigh, SpeakerSlash, TextT,
} from '@phosphor-icons/react'
import { memo, type SyntheticEvent } from 'react'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { Pin, StepBar, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { Bench, Evidence } from './Bench'
import { Inspector } from './Inspector'
import { Scene } from './Scene'
import { setGuideAutoplay } from '~/components/experiences/GuideTour'
import { useSession, type Session } from './session'
import { narration } from './story'
import { chapters, stops, WORLD, type Chapter } from './model'
import './styles/deepseek-v41-flash.css'

const tabs = [
  {id:'read', icon:TextT}, {id:'look', icon:ImageSquare}, {id:'store', icon:Database},
  {id:'route', icon:CirclesThreePlus}, {id:'write', icon:PenNib},
] as const

export function DeepseekV41Flash({ controls }: { controls: ExperienceControls }) {
  const {locale} = useI18n()
  return <Journey key={locale} controls={controls} />
}

function Journey({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const { locale } = useI18n()
  const ui = useSession(locale === 'en' ? 'en' : 'zh')
  const { w, lab, copy, reduced } = ui
  const { s, stage } = lab
  const steps: Step<Chapter>[] = stops.map(at => ({
    id: at, chapter: chapters[at], title: w[at], enter: () => ui.go(at), show: ui.show, seconds: at === 'tokens' ? 5 : 6,
  }))
  const opening = s.at === 'tokens' && !s.shown && s.pick < 0
  const gap = locale === 'en' ? ' ' : ''
  const title = opening ? <>
    {tx('为什么两次都是')}{gap}<em>{tx('苹果')}</em>{locale === 'en' ? gap : '，'}<wbr />{tx('它却能接出不同的话？')}
  </> : copy.title
  const material = s.at === 'tokens' || stage === 'vision' ? 'verified'
    : s.at === 'sparse' ? 'illustration' : s.at === 'ced' ? 'architecture' : 'mini'
  function takeControl(e: SyntheticEvent) {
    if (e.currentTarget.closest('[data-guide-autoplay="true"]')) setGuideAutoplay(WORLD, false)
  }
  return <WorldStage id={WORLD} label={tx('拆开 DeepSeek-V4.1-Flash')} controls={controls} shade="none">
    <div className="ds41" data-at={s.at} data-language={lab.lang} data-shown={s.shown}
      data-local={lab.local || undefined} data-calm={reduced || undefined} data-focus={s.focus || undefined}>
      <div className="ds-page">
        <div className="ds-column">
          <WorldTitle key={s.at + '-' + s.shown} opening={opening}
            kicker={opening ? 'DeepSeek-V4.1-Flash' : ('0' + (tabs.findIndex(t => t.id === chapters[s.at]) + 1)) + '  /  ' + w[chapters[s.at]]}
            title={title} text={<>
              <span className="ds-hands">
                <span className="ds-normal">{copy.text}</span>
                <span className="ds-brief">{copy.short}</span>
              </span>
              <span className="ds-cinema">{narration(lab,w)}</span>
            </>}
            more={<div className="ds-cinema"><Evidence type={material}>{copy.caption[0]}</Evidence></div>} />
          <Bench ui={ui} />
        </div>
        <div className="ds-machine">
          <div className="ds-viewport" title={w.lens} onPointerUp={takeControl} onWheel={takeControl} onKeyDownCapture={takeControl}>
            <Cutaway ui={ui} />
          </div>
          <div className="ds-caption" data-experience-overlay="true">
            <Pin label={w.info} onClick={ui.open} />
            <button type="button" onClick={ui.open} aria-haspopup="dialog">
              <Evidence type={material}>
                <span className="ds-normal">{copy.caption[0]}</span>
                <span className="ds-brief">{lab.lang === 'zh' ? copy.caption[0] :
                  ({mini:'Mini · computed',architecture:'Architecture',verified:'Verified data',illustration:'Illustration'})[material]}</span>
                <span aria-hidden="true">›</span>
              </Evidence>
              <span className="ds-normal">{copy.caption[1]}</span>
              <span className="ds-brief">{copy.narrow}</span>
            </button>
          </div>
          <Key ui={ui} />
          <div className="ds41-tools" data-experience-overlay="true">
        <Tools>
          <Tool icon={s.focus ? MagnifyingGlassMinus : MagnifyingGlassPlus} label={s.focus ? w.zoomOut : w.zoom}
            pressed={s.focus} onClick={() => ui.set({ focus:!s.focus })} />
          {ui.canUndo && <Tool icon={ArrowUUpLeft} label={w.undo} onClick={ui.undo} />}
          <Tool icon={ArrowCounterClockwise} label={w.home} onClick={ui.restart} />
          <Tool icon={ui.muted ? SpeakerSlash : SpeakerHigh} label={ui.muted ? w.unmute : w.mute} pressed={!ui.muted} onClick={ui.toggle} />
        </Tools>
          </div>
        </div>
      </div>
      {ui.details && <Inspector ui={ui} />}
    </div>
    <StepBar world={WORLD} label={w.guide} chapters={tabs.map(item => ({ ...item, label:w[item.id] }))}
      steps={steps} now={s.at} shown={s.shown} />
  </WorldStage>
}

/** Opening a dialog must not rebuild the same GPU buffers just before capture.
 * The setup is immutable. A picture, language or motion preference may change independently. */
const Cutaway = memo(function Cutaway({ ui }: { ui: Session }) {
  return <Scene {...ui.lab.scene} captureRef={ui.captureRef} onPick={ui.onPick} reset={ui.reset} reduced={ui.reduced} />
}, ({ui:a}, {ui:b}) =>
  a.lab.s === b.lab.s && a.lab.vision === b.lab.vision && a.lab.lang === b.lab.lang &&
  a.captureRef === b.captureRef && a.reset === b.reset && a.reduced === b.reduced)

function Key({ui}: {ui:Session}) {
  const {w, lab:{stage,s}, copy:{line}} = ui
  const structure = stage === 'tokens' || stage === 'ced' || stage === 'sparse'
  const information = structure
    ? <><span className="ds-encoder">{w.encode} 20</span><span className="ds-decoder">{w.decode} 20</span></>
    : stage === 'vision' ? line('图像格点实算 · 亮度示意', 'Computed grid · brightness example')
      : stage === 'moe' ? line('示例分数 · 另有 1 共享', 'Example scores · 1 shared')
        : stage === 'engram' ? line('教学小表 · 3 个地址', '3 miniature table addresses')
          : stage === 'context' ? 'E  ' + w.entry + '   /   H  ' + w.hidden
            : line('小词表 · 6 个候选', 'Tiny vocabulary · 6 choices')
  return <div className="ds-key" data-experience-overlay="true">
    {structure && <small>{w.illustration}</small>}{information}
    {(stage === 'ced' || stage === 'sparse') && <small>L{s.layer}</small>}
  </div>
}
