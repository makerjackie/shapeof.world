import { useLayoutEffect, useRef } from 'react'
import { Card } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { clamp } from './model'
import { describe } from './guideStar'
import type { Target } from './targets'

type Props = { point: Target; data?: DataView; ms: number; en: boolean; close: () => void; label: string }
export function ObjectCard({ point, data, ms, en, close, label }: Props) {
  const anchor = useRef<HTMLDivElement>(null)
  const tx = useExperienceI18n()
  const { title, kicker, story } = describe(point, data, ms, { en, tx })
  useLayoutEffect(() => {
    const box = anchor.current!,
      panel = box.querySelector('aside')!
    const container = box.parentElement!
    const position = () => {
      const w = container.clientWidth,
        h = container.clientHeight
      const pw = panel.offsetWidth,
        ph = panel.offsetHeight
      const x = w * point.x,
        y = h * point.y
      const gap = 22,
        start = h < 510 ? 54 : 68,
        bottom = h - (h < 510 ? 75 : 140) - ph
      const right = w - x > pw + gap + 9,
        left = x > pw + gap + 9
      const px = right ? x + gap : left ? x - pw - gap : clamp(x - pw * 0.5, 10, w - 10 - pw)
      const above = y - gap - ph,
        below = y + gap
      const py = right || left ? clamp(y - ph * 0.55, start, bottom) : above >= start || below > bottom ? above : below
      box.style.left = px + 'px'
      box.style.top = py + 'px'
    }
    const observer = new ResizeObserver(position)
    observer.observe(panel)
    observer.observe(container)
    position()
    return () => observer.disconnect()
  }, [point])
  return (
    <div className="night-object" ref={anchor} data-experience-overlay="true" aria-live="polite">
      <Card kicker={kicker} title={title} onClose={close} closeLabel={label}>
        {story && <p>{story}</p>}
      </Card>
    </div>
  )
}
