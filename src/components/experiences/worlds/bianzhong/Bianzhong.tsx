import {
  ArrowCounterClockwise, ArrowsInLineHorizontal, ArrowsOutLineHorizontal, ArrowsVertical, BellRinging,
  Circle, Cube, Equalizer, Fire, MusicNotes, Play, Rows, ShareNetwork, Stop, Waveform,
} from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useShareableState } from '~/components/experiences/useShareableState'
import { Action, Pin, StepBar, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { First, Ringing, Tuning } from './Readings'
import { useGestures } from './gestures'
import { FACE, SIDE, START_CENTS, STRIKES } from './model'
import { KEYS, LIMIT, pitchKey, share, type Act } from './performance'
import { PLAYABLE } from './register'
import type { Mark } from './scene'
import { useChimes } from './useChimes'
import './styles/bianzhong.css'

export function Bianzhong({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const c = useChimes()
  const gestures = useGestures(c)
  const {turn,recording,playing,offer} = c
  const {act,struck,heard,round,opened,cents} = turn
  const both = heard===3, circular = round===1, shut = opened===null
  const chapters = [
    { id:'hear', label:tx('敲两下'), icon:BellRinging },
    { id:'see', label:tx('看它抖'), icon:Waveform },
    { id:'round', label:tx('压圆它'), icon:Circle },
    { id:'tune', label:tx('磨一磨'), icon:Equalizer },
    { id:'cast', label:tx('拆开范'), icon:Cube },
    { id:'rack', label:tx('一整架'), icon:Rows },
    { id:'play', label:tx('你来奏'), icon:MusicNotes },
  ] as const
  const titles = {
    hear:tx('一口钟，怎么有两个音？'),
    see:tx('扁扁的钟口，有两种抖法'),
    round:tx('把钟口压圆呢？'),
    tune:tx('音高了，就磨薄一点'),
    cast:tx('土里藏着一口钟'),
    rack:tx('听，六十五口钟'),
    play:tx('接着奏'),
  }
  const steps: Step<Act>[] = chapters.map(({id})=>({
    id,chapter:id,title:titles[id],enter:()=>c.enter(id),
    show:id==='play' || id==='rack' ? undefined : c.show,
    seconds:id==='play' ? 14 : id==='rack' ? c.rackTime : id==='cast' ? 10 : 7,
  }))
  const done = {hear:both,see:both,round:turn.compared,tune:cents<=0,cast:!shut,rack:true,play:true}

  const text = {
    hear:!struck ? tx('敲敲曾侯乙编钟上的两个金点。开声音更好。')
      : both ? tx('旁边的音，比正中高了近一个小三度。')
      : struck===FACE ? tx('再敲旁边，听听音有多高。') : tx('再敲正中，听听音有多低。'),
    see:!both ? tx('金砂处几乎不动。再敲旁边试试。')
      : struck===SIDE ? tx('金砂移到正中。旁边抖得更快，音就更高。')
      : tx('金砂移到旁边。正中抖得更慢，音就更低。'),
    round:circular ? tx('敲哪儿都一样高，余音叠在一起。往外拉回去试试。')
      : round>0 ? tx('钟口越圆，两个音就越近。')
      : tx('把钟口两头往里推，再敲两个金点。'),
    tune:cents<0 ? tx('磨掉的补不回来。')
      : cents===0 ? tx('两条线合上了，音准了。再磨就低了。')
      : tx('沿槽上下磨，正中的音就低了。到金线就停。'),
    cast:shut ? tx('点开陶范，看看刚铸好的钟。') : tx('外范留下花纹，内芯留出钟腔。'),
    rack:c.walking ? tx('沿着钟架听，每组都从低到高。') : tx('从最低到最高，跨了五个多八度。'),
    play:playing==='call' ? tx('听我奏半句，再由你接下去。')
      : playing==='answer' ? tx('这是你敲的曲子。')
      : recording.length>=LIMIT ? tx('已经记满 120 个音了。')
      : offer ? tx('再敲的音会接在末尾。')
      : c.phraseSize===1 ? tx('再敲几下，停下来听。')
      : recording.length ? tx('敲完停一停，听钟奏回这一句。')
      : tx('敲敲这五口钟。你敲的这段会自动记下。'),
  }
  const title = act==='play' && playing==='call' ? tx('我先起个头')
    : act==='play' && playing==='answer' ? tx('听听这一段')
    : act==='hear' ? titles.hear.replace('，','，\n') : titles[act]
  useShareableState({
    state:share(turn,recording),
    summary:act==='play' && recording.length ? tx('我用曾侯乙编钟奏了一小段。') : text[act],
    question:titles[act],
  })

  function shareTake() {
    // Let the site capture this canvas and build the same card and URL
    // as the share action in the header.
    const buttons=c.canvas.current?.closest('.experience-page')
      ?.querySelectorAll<HTMLButtonElement>('.experience-share-button')
    if (buttons) for (const button of buttons) {
      if (button.offsetParent) { button.click(); break }
    }
  }

  function pin(id: Mark,label: string,kind='strike') {
    const Arrow = id==='stone' ? ArrowsVertical : circular ? ArrowsOutLineHorizontal : ArrowsInLineHorizontal
    return <div key={'pin-'+id} ref={el=>{ if (el) c.targets.current[id]=el; else delete c.targets.current[id] }}
      className={`bianzhong-mark bianzhong-${kind}`} data-ready={c.ready} data-active={id===struck}
      data-place={id} data-study={act==='see'} {...gestures(id)}
      onClickCapture={e=>{ if (e.detail) e.stopPropagation() }}>
      <Pin label={label} onClick={()=>c.tap(id)}/>
      {kind==='grip' && <Arrow aria-hidden="true"/>}
    </div>
  }

  return (
    <WorldStage id="bianzhong" label={titles.hear} controls={controls} shade="none">
      <canvas className="bianzhong-hall" data-act={act} ref={c.canvas} aria-label={tx('悬在木厅中的曾侯乙编钟')} {...gestures()}/>
      <WorldTitle key={act} className={`bianzhong-title bianzhong-title-${act}${act==='play' && offer ? ' bianzhong-encore':''}`} opening={act==='hear'}
        title={title} text={c.failed ? tx('三维画面加载失败，请刷新。') : text[act]}
        more={<>
          {(act==='hear' || act==='see') && <First turn={turn} reduced={c.reduced}/>}
          {act==='round' && <Ringing turn={turn}/>}
          {act==='tune' && <Tuning cents={cents}/>}
          {act==='cast' && <div className="bianzhong-rate">
            <span>{tx('中层三组一号钟，范和芯共 126 块。')}</span>
            <span>{shut ? tx('分块示意') : tx('局部放大，冷却加快。')}</span>
          </div>}
          {act==='play' && !playing && !offer && <div className="bianzhong-swipe">{tx('左右拖动换钟')}</div>}
          {act==='play' && <div className="bianzhong-keys">{tx('正中 A S D F G　旁边 Q W E R T')}</div>}
        </>}>
        {act==='tune' && cents<START_CENTS && <Action outline icon={Fire} onClick={c.recast}>{tx('再铸一口')}</Action>}
        {act==='cast' && !shut && <Action outline icon={ArrowCounterClockwise} onClick={c.show}>{tx('合回去')}</Action>}
        {act==='rack' && <Action outline icon={playing ? Stop : Play}
          onClick={()=>playing ? c.stop() : c.sweep()}>{playing ? tx('停下') : tx('听一遍')}</Action>}
        {act==='play' && <>
          {offer && <Action outline icon={ShareNetwork} onClick={shareTake}>{tx('把这一段分享出去')}</Action>}
          <Action outline={!offer} icon={playing ? Stop : Play} onClick={()=>playing ? c.stop() : c.replay()}>
            {playing ? tx('停下') : recording.length ? tx('重放') : tx('听开头')}
          </Action>
          {recording.length>0 && <Action icon={ArrowCounterClockwise} onClick={c.clear}>{tx('重新奏')}</Action>}
        </>}
      </WorldTitle>
      {['hear','see','round'].includes(act) && STRIKES.map(mode=>pin(mode,mode===FACE ? tx('敲正中') : tx('敲旁边')))}
      {act==='round' && <>
        {pin('left',circular ? tx('向左拉开') : tx('向右推圆'),'grip')}
        {pin('right',circular ? tx('向右拉开') : tx('向左推圆'),'grip')}
      </>}
      {act==='tune' && cents>=0 && pin('stone',tx('上下磨一磨'),'grip')}
      {act==='cast' && shut && pin('cast',tx('拆开陶范'))}
      {act==='play' && PLAYABLE.flatMap((_,i)=>STRIKES.map(mode=>pin(`key${pitchKey(i,mode)}`,
        (mode===FACE ? tx('敲正中') : tx('敲旁边'))+' '+KEYS[mode][i],'key')))}
      <StepBar world="bianzhong" label={tx('一钟双音')} chapters={chapters} steps={steps} now={act} shown={done[act]}/>
    </WorldStage>
  )
}

