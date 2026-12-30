import { haptic, markWorldContact } from '~/lib/app-bridge'
import { useWorldSounds } from '~/lib/use-world-sounds'
import { recordings } from './recordings'
import './styles/ink-landscape.css'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowClockwise, ArrowCounterClockwise, DownloadSimple, Drop, Info, Mountains, PaintBrush, Stamp, Wind } from '@phosphor-icons/react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, StepBar, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { Explain } from '~/components/experiences/world-ui'
import { useExperienceI18n } from '~/i18n/experience'
import { inApp } from '~/lib/app-bridge'
import { readOption, readPattern } from '~/lib/share-state'
import { worldPrefersReducedMotion } from '~/lib/world-motion'

import brushClean from './art/brush-clean.webp?url'
import brushInk from './art/brush.webp?url'
import cloudyMountains from './art/cloudy-mountains.webp?url'
import { DRY, openDesk, STEPS, WET, type Desk, type StepId } from './desk'
import { packDeed, unpackDeed, type Deed } from './shanshui'

/* ============================================================
   One brush, one dish of ink, one sheet of raw paper. The only thing that changes is the water in the brush:
   a lot of it makes a far mountain, hardly any a near one, and where there is no ink at all there is cloud.
   ============================================================ */

const WORLD_ID = 'ink-landscape'
type Chapter = 'look' | 'water' | 'blank' | 'own'
/** On a phone the scroll is wider than the screen: it slides over to the peaks, so one sees that it can be moved. */
function glide(node: HTMLElement | null) {
  if (!node || node.scrollWidth <= node.clientWidth) return
  const timer = window.setTimeout(() => node.scrollTo({ left: (node.scrollWidth - node.clientWidth) * .8, behavior: worldPrefersReducedMotion() ? 'instant' : 'smooth' }), 700)
  return () => clearTimeout(timer)
}
/** A link carries this many strokes of the visitor's picture, one letter each. */
const SHARED = [...'abcdefghijkl']

export function InkLandscape({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), incoming = useIncomingShareState()
  const canvas = useRef<HTMLCanvasElement>(null), brush = useRef<HTMLDivElement>(null), desk = useRef<Desk | null>(null)
  const [step, setStep] = useState<StepId>(() => readOption(incoming, 'step', STEPS, 'look'))
  const [water, setWater] = useState(() => step === 'dry' ? DRY : WET)
  /** The visitor, or the button, has painted at this step. */
  const [done, setDone] = useState(false)
  const [why, setWhy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [deeds] = useState<Deed[]>(() => SHARED.map(key => unpackDeed(readPattern(incoming, key, /^[0-9a-z]{7,39}$/, ''))).filter(deed => deed !== null))
  const [count, setCount] = useState(deeds.length)
  const now = useRef({ step, water })
  now.current = { step, water }

  useEffect(() => { controls.completeOnboarding() }, [controls])
  useShareableState({ state: { step, ...(step === 'own' ? Object.fromEntries(deeds.slice(-SHARED.length).map((deed, i) => [SHARED[i], packDeed(deed)])) : {}) } })
  useShareCapture(useCallback(() => desk.current?.picture() ?? null, []))

  const sounds = useWorldSounds(recordings)
  const go = useCallback((next: StepId) => {
    const from = now.current.step, dial = next === 'dry' ? DRY : WET
    now.current = { step: next, water: dial }
    setStep(next)
    setWater(dial)
    setDone(false)
    setWhy(false)
    desk.current?.enter(next, from)
  }, [])
  const show = useCallback(() => {
    // The brush touches the paper on the next animation frame.
    if (desk.current) markWorldContact()
    desk.current?.show()
    setDone(true)
  }, [])
  const soak = useCallback((value: number) => {
    setWater(value)
    desk.current?.soak(value)
  }, [])

  useEffect(() => {
    if (!canvas.current || !brush.current) return
    const opened = openDesk(canvas.current, brush.current, {
      touch: water => {
        haptic('tick', .2)
        sounds.play('brush', .92, 1.11 - .24 * water)
      },
      deeds, now: () => now.current, done: () => setDone(true), painted: () => setCount(deeds.length), failed: () => setFailed(true),
    })
    desk.current = opened
    return () => { opened.dispose(); desk.current = null }
  }, [deeds, sounds])

  const save = () => {
    const url = desk.current?.picture()
    if (!url) return
    const link = document.createElement('a')
    link.href = url
    link.download = 'shapeof-world-ink.jpg'
    link.click()
  }

  const far = water > .6 ? 'far' : water < .34 ? 'near' : 'between'
  const painted: Record<typeof far, [string, string]> = {
    far: [tx('山退到了远处'), tx('水带着墨往外跑，边化开了，颜色也淡了。')],
    between: [tx('不远也不近'), tx('水少一分，石头的纹路就多一分。')],
    near: [tx('山到了眼前'), tx('墨跑不动，笔毛蹭到哪里就停在哪里，留下一道道干痕。')],
  }
  const words: Record<StepId, [string, string]> = {
    look: [tx('山有多远，水说了算'), tx('一支笔，一碟墨。远山和近石，差的只是笔里的水。')],
    wet: done ? painted[far] : [tx('多蘸点水'), tx('在纸上横着划一道。')],
    dry: done ? painted[far] : [tx('这回少蘸水'), tx('还是横着划一道，画低一点。')],
    mist: done
      ? [tx('山腰一白，山就高了'), tx('这片云没有用墨，它就是纸。九百多年前的画家郭熙写过：“烟霞锁其腰，则高矣。”')]
      : [tx('画满了，反而矮'), tx('蘸清水，在山腰横着抹一道。')],
    old: [tx('八百多年前的《云山图》'), tx('远山是湿墨，近树才用浓墨。云和水，是留出来的纸。')],
    own: [tx('你来画一张'), tx('水多画远山，水少画近石。竖着划是松，轻点一下是船和鸟。')],
  }
  const titles: Record<StepId, string> = {
    look: tx('山有多远，水说了算'), wet: tx('多蘸点水'), dry: tx('这回少蘸水'), mist: tx('画满了，反而矮'), old: tx('八百多年前的《云山图》'), own: tx('你来画一张'),
  }
  const chapterOf: Record<StepId, Chapter> = { look: 'look', wet: 'water', dry: 'water', mist: 'blank', old: 'blank', own: 'own' }
  const chapters = [
    { id: 'look' as const, label: tx('看画'), icon: Mountains },
    { id: 'water' as const, label: tx('蘸水'), icon: Drop },
    { id: 'blank' as const, label: tx('留白'), icon: Wind },
    { id: 'own' as const, label: tx('你来画'), icon: PaintBrush },
  ]
  const steps: Step<Chapter>[] = STEPS.map(id => ({
    id, chapter: chapterOf[id], title: titles[id], enter: () => go(id), seconds: 9,
    ...(id === 'wet' || id === 'dry' || id === 'mist' ? { show } : {}),
  }))
  const dial = step === 'own' || step === 'wet' || step === 'dry'

  return (
    <WorldStage id={WORLD_ID} label={tx('一张宣纸')} controls={controls} shade="none">
      <div className="ink-paper is-ready" data-step={step}>
        <canvas ref={canvas} aria-label={tx('一张湿润的宣纸，用手指或鼠标在上面作画。')} />
        <div ref={brush} className="ink-brush" data-clean={step === 'mist' || undefined} aria-hidden="true">
          <img src={brushInk} alt="" /><img src={brushClean} alt="" />
        </div>
      </div>

      {step === 'old' && (
        <figure className="ink-old" ref={glide}>
          <div>
            <img src={cloudyMountains} width={1800} height={861} alt={tx('米友仁《云山图》：湿墨画的远山，山脚化进云里，前面几丛深色的树。')} />
            <span style={{ left: '71%', top: '13%' }}>{tx('湿墨')}</span>
            <span style={{ left: '56%', top: '61%' }}>{tx('浓墨')}</span>
            <span style={{ left: '34%', top: '47%' }}>{tx('没有墨')}</span>
          </div>
          <figcaption>{tx('米友仁《云山图》，1200 年以前，纸本。')}<a href="https://www.metmuseum.org/art/collection/search/40007" target="_blank" rel="noreferrer">{tx('大都会艺术博物馆')}</a></figcaption>
        </figure>
      )}

      {failed && <p className="ink-fallback" role="note">{tx('这台设备打不开 WebGL，墨洇不开。')}</p>}

      <WorldTitle key={step + (done && step !== 'own' ? (dial ? far : 'done') : '')} opening={step === 'look'} title={words[step][0]} text={words[step][1]}>
        {step === 'own' && (count > 0 ? <>
          <Action outline icon={Stamp} onClick={() => desk.current?.seal()}>{tx('盖章')}</Action>
          {!inApp() && <Action outline icon={DownloadSimple} onClick={save}>{tx('存成图')}</Action>}
          <Action outline icon={ArrowCounterClockwise} onClick={() => desk.current?.undo()}>{tx('撤销')}</Action>
        </> : <Action outline icon={PaintBrush} onClick={() => desk.current?.help()}>{tx('先替我画几笔')}</Action>)}
      </WorldTitle>

      {dial && <Transport label={tx('笔里的水')} value={water} onChange={soak} start={tx('水少')} end={tx('水多')} />}
      <Tools>
        <Tool icon={Info} label={tx('水怎么把山推远')} pressed={why} onClick={() => setWhy(true)} />
        <Tool icon={ArrowClockwise} label={tx('换一张纸')} onClick={() => {
          haptic('tap', .3)
          sounds.play('sheet')
          if (step === 'own') { deeds.length = 0; setCount(0) } go(step) }} />
      </Tools>

      <StepBar world={WORLD_ID} label={tx('选择看哪里')} chapters={chapters} steps={steps} now={step} shown={done} />

      {why && <Explain title={tx('水怎么把山推远')} closeLabel={tx('关闭')} onClose={() => setWhy(false)}>
        <p>{tx('墨是烟灰和胶做的，磨进水里，烟灰就浮在水中。生宣没有上矾，像一张细密的灯芯，水一落下就顺着纤维往外走，也把烟灰带走。')}</p>
        <p>{tx('水多，墨走得远，也被冲得淡，边界是软的。空气会让远山也变淡、变软，所以湿墨看着就远。')}</p>
        <p>{tx('水少，墨来不及走就干了。笔毛分了叉，中间露出纸的白，叫“飞白”。一道道干笔擦出石头的纹路，叫“皴”。看得清纹路的山，自然就近。')}</p>
        <p>{tx('郭熙把这叫“远山无皴，远水无波，远人无目”：不是没有，是太远，看不见。')}</p>
        <p>{tx('纸上的洇墨是实时算的：水在纤维里扩散，纸越干水走得越慢，墨跟着水走，水干了就留下。山的轮廓跟着你的手，山石、松针和小船由程序按古画的笔法补上。真画画时，干笔更常用上过矾的熟纸，云也多半是一开始就留出来的。')}</p>
        <small>
          <a href="https://zh.wikisource.org/wiki/%E6%9E%97%E6%B3%89%E9%AB%98%E8%87%B4%E9%9B%86" target="_blank" rel="noreferrer">{tx('郭熙《林泉高致》')}</a>{' · '}
          <a href="https://education.asianart.org/wp-content/uploads/sites/6/2019/09/Brushstrokes.pdf" target="_blank" rel="noreferrer">{tx('旧金山亚洲艺术博物馆：中国画的笔法')}</a>{' · '}
          <a href="https://grail.cs.washington.edu/projects/watercolor/paper_small.pdf" target="_blank" rel="noreferrer">Curtis et al., Computer-Generated Watercolor (1997)</a>
        </small>
      </Explain>}
    </WorldStage>
  )
}
