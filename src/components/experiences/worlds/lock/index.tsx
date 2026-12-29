import { ArrowClockwise, ArrowsOutLineVertical, CircleHalf, Key, LockKey, LockKeyOpen } from '@phosphor-icons/react'
import { useEffect, useReducer, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, StepBar, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { useSiteBgm } from '~/lib/site-bgm'
import { subscribeWorldPlayback } from '~/lib/world-playback'
import { loadStock } from './hardware'
import { Bench } from './scene'
import { Workshop, type Chapter } from './workshop'
import './styles/lock.css'

export function Lock({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const canvas = useRef<HTMLCanvasElement>(null)
  const incoming = useIncomingShareState()
  const [lock] = useState(() => new Workshop(incoming))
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

  const { chapter, seated, open, count, blocked, shown } = lock.status
  function caption() {
    if (chapter === 'turn') {
      const text = open ? tx('锁舌缩回去了。里面发生了什么？') : seated ? tx('按住钥匙往下拖，拧一下。') : tx('把钥匙推到底，再拧一下。')
      return [tx('它怎么认得出你的钥匙？'), text]
    }
    if (chapter === 'inside') {
      const text = seated ? tx('钥匙顶起了弹子。往回拔，看哪一截会卡住锁芯。') : tx('弹簧把弹子压进锁芯。慢慢推钥匙，看它们怎么动。')
      return [tx('是谁卡住了锁芯？'), text]
    }
    if (open) return [tx('锁芯转了'), tx('上半截留在壳里，下半截跟着锁芯转。钥匙上高高低低的牙，就是一串密码。')]
    if (count === 5) return [tx('全对齐了'), tx('五道缝都落在锁芯边上。现在拧一下。')]
    if (blocked) return [tx('差一根也转不动'), tx('还有弹子横跨着这条线。把发亮的接缝拖到线上。')]
    return [tx('把五道缝排成一线'), tx('向上拖弹子，让接缝对准锁芯的边。松手后先帮你托住。')]
  }
  const [title, text] = caption()
  const steps: Step<Chapter>[] = [
    { id: 'turn', chapter: 'turn', title: tx('拧一下'), enter: () => lock.go('turn'), show: lock.show },
    { id: 'inside', chapter: 'inside', title: tx('剖开它'), enter: () => lock.go('inside'), show: lock.show },
    { id: 'line', chapter: 'line', title: tx('对齐一条线'), enter: () => lock.go('line'), show: lock.show },
  ]
  return (
    <WorldStage id="lock" label={tx('一把锁')} controls={controls} shade="none">
      <div className="lock-bench" data-view={chapter}>
        <canvas
          tabIndex={0}
          ref={canvas}
          aria-label={
            chapter === 'line' ? tx('左右键选弹子，上下键调高度，回车试转。') : tx('拖动钥匙，或用上下键推拉，回车演示。')
          }
        />
      </div>
      <WorldTitle key={chapter} opening={chapter === 'turn'} title={title} text={failed ? tx('这台设备没能显示三维锁芯。') : text}>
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
        chapters={[
          { id: 'turn', label: tx('拧一下'), icon: Key },
          { id: 'inside', label: tx('剖开它'), icon: CircleHalf },
          { id: 'line', label: tx('对齐一条线'), icon: ArrowsOutLineVertical },
        ]}
      />
    </WorldStage>
  )
}

export { Lock as worldRenderer }
