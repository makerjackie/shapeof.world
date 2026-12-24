import { useCallback, useEffect, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareCapture } from '~/components/experiences/useShareableState'
import { WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readPattern } from '~/lib/share-state'
import { decodeSky, LIFE, SKY_CODE } from './life'
import { still, Theatre, type Live } from './theatre'
import './styles/snowflake.css'

export const HERO = 'mumumumumuuuuuuuuuqAqAqAqAuAuAuAuAoGoGoGoGuGuGuGuGoMoMoMoMoM'

export function Snowflake({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), theatre = useRef<Theatre | null>(null), [broken, setBroken] = useState(false)
  const incoming = useIncomingShareState(), sky = readPattern(incoming, 'sky', SKY_CODE, HERO)
  const live = useRef<Live>({ mode: 'watch', age: readNumber(incoming, 'age', 3, { min: 0, max: LIFE }), playing: true, hand: still(), still: false })
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))
  useEffect(() => {
    let t: Theatre
    try { t = theatre.current = new Theatre(canvas.current!, host.current!, live.current, decodeSky(sky)) } catch (error) { console.error(error); setBroken(true); return }
    t.onTick = d => { const l = live.current; if (l.playing) l.age = Math.min(LIFE, l.age + d * 2) }
    return () => { t.dispose(); theatre.current = null }
  }, [sky])
  return (
    <WorldStage id="snowflake" label={tx('雪花')} controls={controls} shade="side">
      <div ref={host} className="sf-stage"><canvas ref={canvas} aria-hidden="true" /></div>
      {broken && <p className="sf-broken" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}</p>}
      <WorldTitle opening title={tx('雪花为什么都是六个角？')} text={tx('一片雪花的样子，就是它一路飘下来经过的天气。')} />
    </WorldStage>
  )
}
