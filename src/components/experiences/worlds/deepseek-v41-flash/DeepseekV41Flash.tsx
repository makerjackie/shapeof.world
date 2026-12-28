import {
  ArrowCounterClockwise, ArrowUUpLeft, CaretLeft, Graph, Stack, ImageSquare, MagnifyingGlassMinus,
  MagnifyingGlassPlus, PenNib, SpeakerHigh, SpeakerSlash, TextT,
} from '@phosphor-icons/react'
import { memo, type SyntheticEvent } from 'react'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { Pin, StepBar, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { detailSteps } from './signal/steps'
import { Bench } from './Bench'
import { Evidence } from './Controls'
import { Inspector } from './Inspector'
import { Scene } from './Scene'
import { setGuideAutoplay } from '~/components/experiences/GuideTour'
import { useSession, type Session } from './session'
import { narration } from './story'
import { chapters, stops, WORLD, type Chapter } from './model'
import './styles/deepseek-v41-flash.css'
import './styles/inside.css'

const tabs = [
  {id:'read', icon:TextT}, {id:'look', icon:ImageSquare}, {id:'store', icon:Stack},
  {id:'route', icon:Graph}, {id:'write', icon:PenNib},
] as const

export function DeepseekV41Flash({ controls, onBack }: { controls: ExperienceControls; onBack?: () => void }) {
  const {locale} = useI18n()
  return <Journey key={locale} controls={controls} onBack={onBack} />
}

function Journey({ controls, onBack }: { controls: ExperienceControls; onBack?: () => void }) {
  const tx = useExperienceI18n()
  const { locale } = useI18n()
  const ui = useSession(locale === 'en' ? 'en' : 'zh')
  const { w, lab, copy, reduced } = ui
  const { s, stage } = lab
  const primary: Step<Chapter>[] = stops.map(at => ({
    id: at, chapter: chapters[at], title: w[at], enter: () => ui.go(at), show: ui.show, seconds: at === 'tokens' ? 5 : 6,
  }))
  const {steps,now}=detailSteps(ui,primary)
  const hasNetwork = !!lab.scene.explore?.entrance || ['machine','board','flow','neurons'].includes(s.at)
  const opening = s.at === 'tokens' && !s.shown && s.pick < 0
  const gap = locale === 'en' ? ' ' : ''
  const title = opening ? <>
    {tx('为什么两次都是')}{gap}<em>{tx('苹果')}</em>{locale === 'en' ? gap : '，'}<wbr />{tx('它却能接出不同的话？')}
  </> : copy.title
  const material = lab.depth ? 'mini' : s.at === 'tokens' || stage === 'vision' ? 'verified'
    : s.at === 'sparse' ? 'illustration' : s.at === 'ced' || s.at==='machine' || s.at==='board' ? 'architecture' : 'mini'
  function takeControl(e: SyntheticEvent) {
    if (ui.running) ui.stop()
    if (e.currentTarget.closest('[data-guide-autoplay="true"]')) setGuideAutoplay(WORLD, false)
  }
  return <WorldStage id={WORLD} label={tx('拆开 DeepSeek-V4.1-Flash')} controls={controls} shade="none">
    <div className="ds41" data-at={s.at} data-depth={s.depth||undefined} data-language={lab.lang} data-shown={s.shown} data-lens={hasNetwork&&s.focus||undefined}
      onPointerDownCapture={ui.beginGesture} onKeyDownCapture={e=>{if(!e.repeat)ui.beginGesture()}}
      data-local={lab.local || undefined} data-calm={reduced || undefined} data-focus={s.focus || undefined}>
      {onBack && <button type="button" className="ds-return" data-experience-overlay="true" onClick={onBack}><CaretLeft aria-hidden="true" />{copy.line('回到「同一个苹果」', 'Back to “bank”')}</button>}
      <div className="ds-page">
        <div className="ds-column">
          <WorldTitle key={s.at + '-' + s.shown} opening={opening}
            kicker={opening ? 'DeepSeek-V4.1-Flash  ·  ' + copy.line('主干约 5520 亿参数','552B backbone') : ('0' + (tabs.findIndex(t => t.id === chapters[s.at]) + 1)) + '  /  ' + w[chapters[s.at]]}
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
      steps={steps} now={now} shown={s.shown} />
  </WorldStage>
}

/** Opening a dialog must not rebuild the same GPU buffers just before capture.
 * The setup is immutable. A picture, language or motion preference may change independently. */
const Cutaway = memo(function Cutaway({ ui }: { ui: Session }) {
  const {scene,parts,partIndex} = ui.lab
  const topic = ui.details ? ui.topic : undefined
  const nearest = !topic || parts[partIndex].ops.includes(topic) ? partIndex : parts.findIndex(p=>p.ops.includes(topic))
  const explore = scene.stage==='board' && scene.explore && nearest>=0 && nearest!==partIndex
    ? {...scene.explore,module:nearest} : scene.explore
  return <Scene {...scene} explore={explore} captureRef={ui.captureRef} onPick={ui.onPick} reset={ui.reset} reduced={ui.reduced} />
}, ({ui:a}, {ui:b}) =>
  (a.lab.stage!=='board' || (a.details&&a.topic)===(b.details&&b.topic)) &&
  a.lab.s === b.lab.s && a.lab.vision === b.lab.vision && a.lab.lang === b.lab.lang &&
  a.captureRef === b.captureRef && a.reset === b.reset && a.reduced === b.reduced)

function Key({ui}: {ui:Session}) {
  const {w, lab:{stage,s,scene}, copy:{line,referenceLabel}} = ui
  const opening = !!scene.explore?.entrance
  const structure = stage === 'tokens' && !opening || stage === 'ced' || stage === 'sparse'
  const delta=s.depth===1 && ui.lab.depth?.different
  const information = ui.lab.depth ? <>
      <Evidence type="mini">{s.image?line('40 层实算 · 纯文字','40-layer · text only'):line('40 层微型实算 · 12 维','40-layer mini · 12D')}</Evidence>
      <span className="ds-entry">{delta?line('增加','Increase'):line('正值','Positive')}</span>
      <span className="ds-negative">{delta?line('减少','Decrease'):line('负值','Negative')}</span>
    </> : stage==='machine'
    ? <><span className="ds-entry">{w.encode} 20</span><span className="ds-hidden">{w.decode} 20</span><small>ViT 32 · DSpark 3</small></>
    : stage==='board' ? <><small>{line('连线表示计算依赖','Lines show dependencies')}</small><span className="ds-reference">{line('所选路径','Selection')}</span></>
    : opening ? <><Evidence type="mini">{line('两层微型实算 · 12 维','2-layer mini · 12D')}</Evidence>
        <span className="ds-entry">{line('正值','Positive')}</span><span className="ds-negative">{line('负值','Negative')}</span></>
    : stage==='neurons' || stage==='flow' ? <>
        <span className="ds-entry">{line('正值','Positive')}</span><span className="ds-negative">{line('负值','Negative')}</span>
        <small>{stage==='flow'?line('微型模型 · 1 + 1 层','Mini · 1 + 1 layers'):line('微型模型 · 12 维','Mini · 12D')}</small>
      </>
    : structure
    ? <><span className="ds-encoder">{w.encode} 20</span><span className="ds-decoder">{w.decode} 20</span></>
    : stage === 'vision' ? line('图像格点实算 · 亮度示意', 'Computed grid · brightness example')
      : stage === 'moe' ? line('示例分数 · 另有 1 共享', 'Example scores · 1 shared')
        : stage === 'engram' ? line('教学小表 · 3 个地址', '3 miniature table addresses')
          : stage === 'context' ? <>
              <span className="ds-entry">E  {w.entry}</span><span className="ds-hidden">H  {w.hidden}</span>
              {scene.reference && <span className="ds-reference">{referenceLabel}</span>}
            </>
            : line('小词表 · 6 个候选', 'Tiny vocabulary · 6 choices')
  return <div className="ds-key" data-experience-overlay="true">
    {structure && <small>{w.illustration}</small>}{information}
    {(stage === 'ced' || stage === 'sparse') && <small>L{s.layer}</small>}
  </div>
}
