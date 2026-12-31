import { useMemo, useRef, type CSSProperties, type PointerEvent } from 'react'
import { Action } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { examples, evolve, nameWords, SHAPES, standard, type Shape } from './collection'
import type { Point, Rules } from './model'

export function useLabels() {
  const tx = useExperienceI18n()
  return {
    lorenz: [tx('洛伦兹'), tx('洛伦兹在算受热的流体如何翻滚。')],
    rossler: [tx('勒斯勒'), tx('勒斯勒想用更简单的算式造出混沌。')],
    chua: [tx('双涡卷'), tx('松本、蔡少棠和小室在研究电路。')],
    thomas: [tx('托马斯'), tx('托马斯让三个量轮流影响下一个。')],
    wang: [tx('四翼'), tx('王增会等人用更短的算式画出四翼。')],
  }
}

export function useSpecimenName(shape: Shape, rules: Rules) {
  const tx = useExperienceI18n()
  const [i, j] = nameWords(shape, rules)
  const where = tx('清晨|暮色|雪夜|夏日|春天|秋日|冬夜|山间|黄昏|午后|庭前|深海|雨后|晨雾|云间|湖畔|风中|星空|林间|日落|海上').split('|')
  const what = tx('飞燕|星环|风铃|纸鸢|漩涡|双星|流萤|海螺|浪花|花瓣|风车|羽毛|涟漪|月牙|贝壳|飞鱼|波纹|蝴蝶|弧光|金叶|丝带').split('|')
  return tx('{where}的{what}').replace('{where}', where[i]).replace('{what}', what[j])
}

// The five little engravings are short integrations in a fixed view, not
// downloaded logos, static paths or inputs to the main flow.
function engraving(shape: Shape) {
  const { h, seed, warm } = examples[shape], rule = standard(shape)
  let p: Point = seed
  for (let n = 0; n < warm / h; n++) p = evolve(shape, p, h, rule)
  const points: [number, number][] = []
  for (let i = 0; i < 1800; i++) {
    p = evolve(shape, p, h, rule)
    if (i % 3) continue
    const [x, y, z] = p
    if (shape === 'lorenz') points.push([x + .45 * y, z])
    if (shape === 'rossler') points.push([x, .89 * y + .42 * z])
    if (shape === 'chua') points.push([x - .47 * z, .58 * x + z])
    if (shape === 'thomas') points.push([y - x, (2 * z - x - y) / Math.sqrt(3)])
    if (shape === 'wang') points.push([x, y])
  }
  const xs = points.map(p => p[0]), ys = points.map(p => p[1])
  const l = Math.min(...xs), t = Math.min(...ys)
  const w = Math.max(...xs) - l, height = Math.max(...ys) - t
  return 'M' + points.map(([u, v]) => [Math.round((u - l) / w * 112 + 4), Math.round(61 - (v - t) / height * 58)].join(',')).join(' ')
}

type Props = { shape: Shape; open: boolean; pull: (shape: Shape) => void }

export function Cabinet({ shape, open, pull }: Props) {
  const tx = useExperienceI18n(), labels = useLabels()
  const plates = useMemo(() => SHAPES.map(engraving), [])
  // The five tray centres span 90.8% of the cabinet. Translate the card
  // relative to the 79.3% wide inscription, from the selected tray.
  const from = (SHAPES.indexOf(shape) - 2) * 90.8 / (5 * .793)
  const touch = useRef<{ key: number; y: number; button: HTMLButtonElement } | null>(null)
  const dragged = useRef<HTMLButtonElement | null>(null)
  function down(e: PointerEvent) {
    if (e.button !== 0 || touch.current) return
    const button = (e.target as Element).closest('button')
    if (!button) return
    dragged.current = null
    button.setPointerCapture(e.pointerId)
    touch.current = { key: e.pointerId, y: e.clientY, button }
  }
  function move(e: PointerEvent) {
    const t = touch.current
    if (!t || t.key !== e.pointerId) return
    const f = Math.min(1, Math.max(0, (e.clientY - t.y) / (t.button.clientHeight * .4)))
    t.button.parentElement!.style.setProperty('--open', String(f))
  }
  function up(e: PointerEvent) {
    const t = touch.current
    if (!t || t.key !== e.pointerId) return
    touch.current = null
    t.button.parentElement!.style.removeProperty('--open')
    // Touch browsers cancel a native click after a pull. Commit the drawer
    // on release, suppressing only a following pointer-generated duplicate.
    if (e.type === 'pointerup' && e.clientY - t.y > 5) {
      dragged.current = t.button
      t.button.click()
    }
  }
  return (
    <div className="sa-cabinet" data-experience-overlay="true">
      <div className="sa-tablet" aria-live="polite" aria-atomic="true">
        <div key={open ? shape : 'closed'} data-from={open || undefined}
          style={{ '--sa-from': from + '%' } as CSSProperties}>
          <strong>{labels[shape][0]} <time>{examples[shape].year}</time></strong>
          <span>{labels[shape][1]}</span>
        </div>
      </div>
      <div className="sa-trays" role="group" aria-label={tx('抽屉')}
        onClickCapture={e => {
          if (e.detail && e.target === dragged.current) { e.preventDefault(); e.stopPropagation() }
        }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}>
        {SHAPES.map((id, i) =>
          <div key={id} className="sa-slot" data-shape={id} data-open={open && shape === id || undefined}
            style={{ '--offset': i * 25 + '%' } as CSSProperties}>
            <Action onClick={() => pull(id)}>
              <svg viewBox="0 0 120 64" aria-hidden="true">
                <path d={plates[i]} fill="none" stroke="currentColor" strokeWidth="1.9" />
              </svg>
              <span className="sr-only">{labels[id][0]} {examples[id].year}{open && id === shape && tx('，已拉开')}</span>
            </Action>
          </div>)}
      </div>
    </div>
  )
}
