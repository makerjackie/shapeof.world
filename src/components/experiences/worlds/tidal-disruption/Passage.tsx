import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { ArrowClockwise, HandGrabbing } from '@phosphor-icons/react'
import { Action, Card, Pin, Transport, WorldTitle } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { TITLES } from './course'
import type { Places } from './flyby'
import { SUN_KM } from './orbit'
import { LIMIT, outcome, RANGE, SIDES, type Pass } from './pass'

/** Follows the picture without drawing the page again for every frame. */
export type Follow = (places: Places) => void
/** wait: the star has not gone through the circle. in: it is about to. out: the gas has gone two ways. */
type Beat = 'wait' | 'in' | 'out'

/** The words and handles of one pass. The scene itself belongs to the theatre: see flyby.ts. */
export function Passage({ value, change, aim, again, follow, length, quiet }: {
  value: Pass
  change: (pass: Pass) => void
  aim: (radius: number) => void
  again: () => void
  follow: RefObject<Follow | null>
  length: (km: number) => string
  /** Another card is open. */
  quiet: boolean
}) {
  const tx = useExperienceI18n()
  const marks = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null)
  const [beat, setBeat] = useState<Beat>('wait'), [ended, setEnded] = useState(false)

  useLayoutEffect(() => {
    follow.current = places => {
      const box = marks.current
      if (!box) return
      const { offsetWidth: w, offsetHeight: h } = box
      const put = (child: number, at: [number, number] | null, shown = true) => {
        const el = box.children[child] as HTMLElement | undefined
        if (!el) return
        const on = shown && !!at && Math.abs(at[0]) < .97 && Math.abs(at[1]) < .97
        el.style.visibility = on ? 'visible' : 'hidden'
        if (on) el.style.transform = `translate(${((at[0] * .5 + .5) * w).toFixed(1)}px, ${((.5 - at[1] * .5) * h).toFixed(1)}px)`
      }
      const parted = places.since > .8
      put(0, places.near, parted); put(1, places.far, parted)
      const out = places.torn && places.stage !== 'aim' && places.since > 2.1
      // The returning gas runs through the name of the circle, which has done its work by then.
      put(2, places.grip, places.stage !== 'fly'); put(3, places.ring, !out)
      setBeat(!places.torn ? 'wait' : out ? 'out' : 'in')
      setEnded(places.torn && places.stage === 'rest')
    }
    return () => { follow.current = null }
  }, [follow])

  const { side, radius, compared } = value
  const { ratio, fate } = outcome(radius, side ?? 'near')
  const name = (s: typeof SIDES[number]) => tx(s === 'near' ? '近侧' : '远侧')
  const words = beat === 'in' ? ['进到圈里了', '在圈里，黑洞拉两头的力气差得太多，星自己的引力抓不住了。']
    : beat === 'out' ? ['一半掉回来，一半逃走', '近侧的气体离黑洞更近，飞不出去。远侧的气体离得更远，再也不回来。']
    : compared ? ['没进圈，整颗离开了', '靠得还不够近，恒星靠自己的引力留住了气体。再往里拖一点。']
    : [TITLES.pass, '换一个轻些的黑洞，一百万个太阳重。这颗星从远处飞来，绕过它就走。把路线往里拖。']
  return <>
    <div ref={stage} className="td-pass" data-side={side} data-tried={compared || undefined} data-beat={beat}>
      <div ref={marks} className="td-marks">
        {SIDES.map(s => <div className="td-handle" key={s} data-active={s === side || undefined}>
          <Pin always label={name(s)} onClick={() => change({ ...value, side: s === side ? undefined : s })} />
        </div>)}
        <span className="td-grip" aria-hidden="true"><i><HandGrabbing weight="fill" /></i></span>
        <span className="td-ring"><span>{tx('进圈就会被扯碎')} <b>{length(LIMIT * SUN_KM)}</b></span></span>
      </div>
    </div>
    <WorldTitle key={words[0]} kicker={tx('近掠 · 恒星放大 32 倍')} title={tx(words[0])} text={tx(words[1])}>
      {ended && <Action outline icon={ArrowClockwise} onClick={again}>{tx('再看一遍')}</Action>}
    </WorldTitle>
    {side && beat === 'out' && !quiet && <Card kicker={name(side) + ' · ' + tx('潮汐强度') + ' ×' + Number(ratio.toFixed(1))}
      title={tx(fate === 'bound' ? '绕回黑洞' : '飞向远处')} onClose={() => change({ ...value, side: undefined })} closeLabel={tx('关闭')}>
      <p>{tx(fate === 'bound' ? '它和星心飞得一样快，却离黑洞更近，飞不出去。这里的回程缩短了很多，真实的气体最早约 41 天后才回来。'
        : '它和星心飞得一样快，却离黑洞更远，黑洞拉不回来。真实的恒星不一定全部散开，可能只丢掉外层。')}</p>
    </Card>}
    <Transport label={tx('最近距离')} start={tx('近')} end={tx('远')} min={RANGE.min} max={RANGE.max}
      step={1} value={radius} onChange={aim} readout={length(radius * SUN_KM)} />
  </>
}
