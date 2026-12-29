import {
  ArrowClockwise,
  ArrowsOutLineVertical,
  CircleHalf,
  Key,
  LockKey,
  LockKeyOpen,
  Keyhole,
  MagnifyingGlass,
  Door,
  ClockCounterClockwise,
} from '@phosphor-icons/react'
import { useEffect, useReducer, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, StepBar, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { useSiteBgm } from '~/lib/site-bgm'
import { readOption } from '~/lib/share-state'
import { subscribeWorldPlayback } from '~/lib/world-playback'
import { loadStock } from './hardware'
import { Bench } from './scene'
import { Workshop } from './workshop'
import { CHAPTERS, poseFrom, type Chapter } from './pose'
import { LEVELS, RAW, USABLE, MANAGER } from './mechanisms'
import './styles/lock.css'

export function Lock({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const canvas = useRef<HTMLCanvasElement>(null)
  const incoming = useIncomingShareState()
  const [lock] = useState(() => new Workshop(poseFrom(incoming), !readOption(incoming, 'step', ['', ...CHAPTERS], '')))
  const [failed, setFailed] = useState(false)
  const [, refresh] = useReducer(n => n + 1, 0)
  const { muted } = useSiteBgm()
  useEffect(() => {
    lock.sound.muted = muted
    if (muted) lock.sound.stop()
  }, [muted, lock])
  useEffect(() => {
    const request = new AbortController()
    lock.change = refresh
    const stop = subscribeWorldPlayback({ onPause: lock.sound.stop })
    let release: (() => void) | undefined
    loadStock(request.signal)
      .then(parts => {
        if (request.signal.aborted) return
        const el = canvas.current!
        release = lock.mount(el, new Bench(el, parts))
      })
      .catch(error => {
        if (!request.signal.aborted) {
          console.error(error)
          setFailed(true)
        }
      })
    return () => {
      request.abort()
      stop()
      release?.()
    }
  }, [lock])
  useShareCapture(lock.capture)
  useShareableState({ state: lock.share })

  const {
    chapter,
    seated,
    open,
    count,
    blocked,
    shown,
    touched,
    valid,
    compared,
    caught,
    visited,
    rejected,
    swapped,
    past,
    selected,
    lifted,
  } = lock.status
  function caption() {
    if (chapter === 'turn') {
      const text = open
        ? tx('锁舌缩回去了。里面发生了什么？')
        : seated
          ? tx('按住钥匙往下拖，拧一下。')
          : tx('把钥匙推到底，再拧一下。')
      return [tx('它怎么认得出你的钥匙？'), text]
    }
    if (chapter === 'inside') {
      const text = seated
        ? tx('钥匙顶起了弹子。往回拔，看哪一截会卡住锁芯。')
        : tx('弹簧把弹子压进锁芯。慢慢推钥匙，看它们怎么动。')
      return [tx('是谁卡住了锁芯？'), text]
    }
    if (chapter === 'cut') {
      if (!valid) return [tx('相邻的牙差得太多'), tx('相邻最多差七档。把发亮的齿谷调近些。')]
      if (touched === 5) return [tx('每天一把，够用两百多年'), tx('去掉相邻两齿相差超过七档的。')]
      return touched
        ? [tx('多一齿，就乘十'), tx('再拖一个齿谷。先不管相邻两齿能差多少。')]
        : [tx('能配出多少把钥匙？'), tx('上下拖动五个齿谷。每个都有十档深浅。')]
    }
    if (chapter === 'gap')
      return compared
        ? [tx('先碰到的那根变了'), tx('锁芯一受力，缝最小的先碰到孔壁。有些便宜锁的孔更松。')]
        : [tx('哪一根先碰到孔壁？'), tx('五个孔的位置总有些偏差。左右拖，换一排孔看看。')]
    if (chapter === 'spool')
      return caught
        ? [tx('动了一点，还是卡着'), tx('细腰让锁芯动了一点，两头还卡在孔里。这点松动会骗人。')]
        : [tx('为什么把中间做细？'), tx('有些锁把上弹子做成线轴形。向右推一推锁芯。')]
    if (chapter === 'master') {
      if (rejected) return [tx('这把开不了这扇门'), tx('住户的银钥匙只能开自家。换下面那把铜钥匙试试。')]
      if (visited === 7) return [tx('一把钥匙，三扇门'), tx('三家各有自己的钥匙。为什么管理员这一把也能开？')]
      if (selected !== MANAGER) return [tx('住户的钥匙'), tx('把银钥匙拖到门上试试。每把只开自己那一扇。')]
      return [tx('一把能开三家吗？'), tx('银钥匙各开一扇。拖最下面的铜钥匙，替管理员试试。')]
    }
    if (chapter === 'wafer')
      return swapped
        ? [tx('每扇门都认四种齿形'), tx('两根弹子各有两道缝。除了住户和管理员，还有两种没配过的钥匙也能开。')]
        : [tx('多一截，多一道缝'), tx('两根弹子各多了一片红铜。换把钥匙，看哪道缝对上亮线。')]
    if (chapter === 'wood') {
      if (past) return [tx('两把锁，都开了'), tx('木销让开，门闩就能滑。弹子让开，锁芯就能转。')]
      if (lifted) return [tx('木销抬起来了'), tx('再往上拖一点，门闩就能从门框里抽出来。')]
      return [tx('四千年前就有了？'), tx('还没有定论。这件埃及木锁约有一千七百年。')]
    }
    if (open) return [tx('锁芯转了'), tx('上半截留在壳里，下半截跟着锁芯转。钥匙上高高低低的牙，就是一串密码。')]
    if (count === 5) return [tx('全对齐了'), tx('五道缝都落在锁芯边上。现在拧一下。')]
    if (blocked) return [tx('差一根也转不动'), tx('还有弹子横跨着这条线。把发亮的接缝拖到线上。')]
    return [tx('把五道缝排成一线'), tx('向上拖弹子，让接缝对准锁芯的边。松手后先帮你托住。')]
  }
  const [title, text] = caption()
  const chapters = [
    { id: 'turn', label: tx('拧一下'), icon: Key },
    { id: 'inside', label: tx('剖开它'), icon: CircleHalf },
    { id: 'line', label: tx('对齐'), icon: ArrowsOutLineVertical },
    { id: 'cut', label: tx('换钥匙'), icon: Keyhole },
    { id: 'gap', label: tx('那道缝'), icon: MagnifyingGlass },
    { id: 'master', label: tx('万能钥匙'), icon: Door },
    { id: 'wood', label: tx('四千年前'), icon: ClockCounterClockwise },
  ] as const
  const steps: Step<Chapter>[] = CHAPTERS.map(id => {
    const section = id === 'spool' ? 'gap' : id === 'wafer' ? 'master' : id
    return {
      id,
      chapter: section,
      title:
        id === 'spool'
          ? tx('细腰的弹子')
          : id === 'wafer'
            ? tx('多一截，多一道缝')
            : chapters.find(item => item.id === section)!.label,
      enter: () => lock.go(id),
      show: lock.show,
    }
  })
  const hints = {
    turn: tx('拖动钥匙，或用上下键推拉，回车演示。'),
    inside: tx('拖动钥匙，或用上下键推拉，回车演示。'),
    line: tx('左右键选弹子，上下键调高度，回车试转。'),
    cut: tx('左右键选齿，上下键改变高度，回车配完。'),
    gap: tx('左右键换一排孔，回车演示。'),
    spool: tx('左右键移动锁芯，回车演示。'),
    master: tx('左右键选门，上下键换钥匙，回车试开。'),
    wafer: tx('左右键推拉，回车换钥匙。'),
    wood: tx('上下键同时开合两把锁，回车演示。'),
  }
  const number = (v: number) => v.toLocaleString('en-US')
  const figure =
    chapter === 'cut' && touched > 0 ? (
      <output key={touched} className="lock-total">
        {touched === 5 ? (
          <>
            <span>{number(RAW)} → </span>
            {number(USABLE)}
          </>
        ) : (
          number(LEVELS ** touched)
        )}{' '}
        {tx('种齿形')}
      </output>
    ) : chapter === 'gap' || chapter === 'spool' ? (
      <small className="lock-note">{tx('间隙放大七倍')}</small>
    ) : chapter === 'wood' ? (
      <small className="lock-note">{past ? tx('两把锁比例不同') : tx('向上拖，一起开。两把锁比例不同。')}</small>
    ) : null
  return (
    <WorldStage id="lock" label={tx('一把锁')} controls={controls} shade="none">
      <div className="lock-bench" data-view={chapter}>
        <canvas tabIndex={0} ref={canvas} aria-label={hints[chapter]} />
      </div>
      <WorldTitle
        key={chapter}
        opening={chapter === 'turn'}
        more={figure}
        title={title}
        text={failed ? tx('这台设备没能显示三维锁芯。') : text}
      >
        {chapter === 'wafer' && (
          <Action outline icon={Key} onClick={lock.show}>
            {swapped ? tx('换回住户的') : tx('换管理员的')}
          </Action>
        )}
        {chapter === 'line' && (
          <Action outline icon={open || count === 5 ? LockKeyOpen : LockKey} onClick={lock.tryTurn}>
            {open ? tx('转回去') : tx('拧一下')}
          </Action>
        )}
      </WorldTitle>
      {chapter !== 'turn' && (
        <Tools>
          <Tool icon={ArrowClockwise} label={tx('重来')} onClick={() => lock.go(chapter)} />
        </Tools>
      )}
      <StepBar
        world="lock"
        label={tx('看看锁里有什么')}
        steps={steps}
        now={chapter}
        shown={shown}
        chapters={chapters}
      />
    </WorldStage>
  )
}

export { Lock as worldRenderer }
