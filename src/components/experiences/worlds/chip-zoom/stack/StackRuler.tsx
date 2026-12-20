import { CaretDown } from '@phosphor-icons/react'
import { BUILD_ORDER, PASSIVATION_TOP, STACK, SURFACE, type BuildLayer, type LayerId } from './sky130'
import { useBilingual } from './copy'

/** The wiring stack at true scale, from the silicon surface up: each conductor and each layer of
 * contacts or vias between them, so the height of the whole stack can be read and added up.
 * Heights: SkyWater metal_stack.svg, measured from the silicon surface (the same wiring heights
 * as open_pdks; see SOURCES.md). */
type Row = { id: string; z0: number; z1: number; conductor: boolean }
const ROWS: Row[] = [
  { id: 'met5', ...span('met5'), conductor: true },
  { id: 'via4', ...span('via4'), conductor: false },
  { id: 'met4', ...span('met4'), conductor: true },
  { id: 'via3', ...span('via3'), conductor: false },
  { id: 'met3', ...span('met3'), conductor: true },
  { id: 'via2', ...span('via2'), conductor: false },
  { id: 'met2', ...span('met2'), conductor: true },
  { id: 'via1', ...span('via1'), conductor: false },
  { id: 'met1', ...span('met1'), conductor: true },
  { id: 'mcon', ...span('mcon'), conductor: false },
  { id: 'li1', ...span('li1'), conductor: true },
  // A contact on active area rises from the silicon surface itself (metal_stack.svg: 0 to 0.9361 µm).
  { id: 'licon', z0: 0, z1: STACK.li1.z0, conductor: false },
]
function span(id: LayerId) {
  return { z0: STACK[id].z0, z1: STACK[id].z1 }
}
export const STACK_TOP = STACK.met5.z1
/** The six conductors' thicknesses added up (3.77 µm) and the contacts and vias between them (2.86 µm). */
export const CONDUCTOR_TOTAL = ROWS.filter((r) => r.conductor).reduce((sum, r) => sum + r.z1 - r.z0, 0)
export const HOLE_TOTAL = ROWS.filter((r) => !r.conductor).reduce((sum, r) => sum + r.z1 - r.z0, 0)
const fmt = (v: number) => Number(v.toFixed(3)).toString()
const sum = (rows: Row[]) => rows.map((r) => fmt(r.z1 - r.z0)).join(' + ')
/** Pixels per micrometre that fit the stack and its notes into `room` px of height; never so small
 * that the twelve 16 px rows run into each other (7 µm × 29 px = 12 rows of 17 px). */
export function rulerScale(room: number) {
  return Math.max(29, Math.min(40, Math.floor((room - 230) / 7)))
}

export function StackRuler({ compact = false, layer = null, onPick, open = true, onToggle, perUm = compact ? 30 : 40, surface = false }: {
  compact?: boolean
  /** The level being patterned in the scan (highlighted), if any. */
  layer?: BuildLayer | null
  /** In the scan the conductors are the level buttons. */
  onPick?: (id: BuildLayer) => void
  /** Folded: a slim card with the stack drawn to scale and its height; a click opens it. */
  open?: boolean
  onToggle?: () => void
  perUm?: number
  /** Mark where the close-up draws the silicon surface (the extraction model's 0.33 µm). */
  surface?: boolean
}) {
  const bi = useBilingual()
  const label = bi(`整摞导线的真实高度：第五层金属顶面离硅表面 ${STACK_TOP.toFixed(2)} 微米`, `True height of the wiring stack: the top of metal 5 is ${STACK_TOP.toFixed(2)} µm above the silicon`)
  if (!open && !compact) return <MiniRuler label={label} onToggle={onToggle} layer={layer} />
  const pad = 9
  const height = Math.ceil(7 * perUm) + pad * 2
  const pitch = (height - pad * 2) / ROWS.length
  const y = (z: number) => pad + (7 - z) * perUm
  const axis = 30, band = 36, bandWidth = 13, rowX = 70
  const done = (id: string) => layer !== null && BUILD_ORDER.indexOf(id as BuildLayer) < BUILD_ORDER.indexOf(layer)
  const liconDrawn = fmt(STACK.licon.z1 - STACK.licon.z0)
  return <figure className="cz-ruler" data-compact={compact} aria-label={label}>
    <figcaption>
      <b>{bi('整摞导线有多高', 'How tall is the stack')}</b>
      {onToggle && <button type="button" className="cz-ruler-fold" aria-expanded="true" onClick={onToggle}>{bi('收起', 'Fold')}<CaretDown size={13} weight="bold" /></button>}
      <small>{bi('不放大，从硅表面量起（µm）', 'True scale, from the silicon (µm)')}</small>
    </figcaption>
    {/* Above the wiring: the passivation, its top far off this scale. */}
    <p className="cz-ruler-cap"><i aria-hidden="true" />{bi('钝化层顶面', 'Top of the passivation')} <b>{PASSIVATION_TOP.toFixed(2)}</b><small>{bi('（不按比例）', ' (off scale)')}</small></p>
    <div className="cz-ruler-body" style={{ height }}>
      <svg width={rowX} height={height} aria-hidden="true">
        <line className="cz-ruler-axis" x1={axis + 3} y1={y(7)} x2={axis + 3} y2={y(0)} />
        {[0, 1, 2, 3, 4, 5, 6, 7].map((z) => <g key={z}>
          <line className="cz-ruler-tick" x1={axis} y1={y(z)} x2={axis + 6} y2={y(z)} />
          <text x={axis - 5} y={y(z)} dy="0.35em" textAnchor="end">{z}</text>
        </g>)}
        {ROWS.map((r, i) => {
          const cy = (y(r.z0) + y(r.z1)) / 2, ry = pad + pitch * (i + 0.5)
          return <g key={r.id} className={r.conductor ? (r.id === 'li1' ? 'is-tin' : 'is-metal') : 'is-hole'} data-on={layer === r.id}>
            {r.conductor
              ? <rect x={band} y={y(r.z1)} width={bandWidth} height={Math.max(1.5, y(r.z0) - y(r.z1))} />
              : <line className="cz-ruler-plug" x1={band + bandWidth / 2} y1={y(r.z1) + 1} x2={band + bandWidth / 2} y2={y(r.z0) - 1} />}
            <polyline className="cz-ruler-lead" points={`${band + bandWidth + 2},${cy} ${band + bandWidth + 8},${cy} ${rowX - 8},${ry} ${rowX - 2},${ry}`} />
          </g>
        })}
        <line className="cz-ruler-top" x1={axis - 2} y1={y(STACK_TOP)} x2={band + bandWidth + 3} y2={y(STACK_TOP)} />
        {surface && <line className="cz-ruler-surface" x1={axis - 2} y1={y(SURFACE)} x2={band + bandWidth + 3} y2={y(SURFACE)} />}
      </svg>
      <ol className="cz-ruler-rows" style={{ left: rowX }}>
        {ROWS.map((r, i) => {
          const text = <><b>{r.id}</b><span>{fmt(r.z1 - r.z0)}</span></>
          const style = { top: pad + pitch * i, height: pitch }
          const pickable = onPick && r.conductor
          return <li key={r.id} style={style} data-kind={r.conductor ? 'conductor' : 'hole'} data-on={layer === r.id} data-done={done(r.id)}>
            {pickable
              ? <button type="button" aria-pressed={layer === r.id} onClick={() => onPick(r.id as BuildLayer)}>{text}</button>
              : text}
          </li>
        })}
      </ol>
    </div>
    <p className="cz-ruler-legend"><span><i className="is-wire" aria-hidden="true" />{bi('导线', 'Wires')}</span><span><i className="is-hole" aria-hidden="true" />{bi('接触孔、通孔', 'Contacts, vias')}</span></p>
    <p className="cz-ruler-total">{bi('met5 顶面', 'Top of met5')}<b>{STACK_TOP.toFixed(2)} µm</b></p>
    {surface && <p className="cz-ruler-note"><i aria-hidden="true" />{bi(`单元画面按提取模型：硅面画在 ${SURFACE.toFixed(2)} µm 处，有源区上的接触孔画成 ${liconDrawn} µm`, `The close-up follows the extraction model: its silicon is drawn at ${SURFACE.toFixed(2)} µm, the contacts on active area ${liconDrawn} µm tall`)}</p>}
    {/* For the teacher: classroom question 3, folded until asked for. */}
    <details className="cz-ruler-answer">
      <summary>{bi('第 3 题的答案（给老师）', 'Answer to question 3 (for the teacher)')}</summary>
      <p>{bi('导线：', 'Wires: ')}{sum(ROWS.filter((r) => r.conductor).reverse())} = <b>{CONDUCTOR_TOTAL.toFixed(2)} µm</b></p>
      <p>{bi('接触孔和通孔：', 'Contacts and vias: ')}{sum(ROWS.filter((r) => !r.conductor).reverse())} = <b>{HOLE_TOTAL.toFixed(2)} µm</b></p>
      <p>{bi('合起来是 met5 顶面：', 'Together, the top of met5: ')}<b>{STACK_TOP.toFixed(2)} µm</b>{bi(`。差出来的 ${HOLE_TOTAL.toFixed(2)} µm 是穿过层间绝缘的接触孔和通孔。`, `. The difference, ${HOLE_TOTAL.toFixed(2)} µm, is the contacts and vias standing in the insulator.`)}</p>
      <p>{bi('和 3.6 毫米宽的芯片比：', 'Beside the 3.6 mm wide chip: ')}{STACK_TOP.toFixed(2)} µm ÷ 3600 µm ≈ <b>1/{Math.round(3600 / STACK_TOP / 10) * 10}</b></p>
    </details>
  </figure>
}

/** The folded ruler: the stack drawn to scale, small, with its height. Always on screen. */
function MiniRuler({ label, onToggle, layer }: { label: string; onToggle?: () => void; layer: BuildLayer | null }) {
  const bi = useBilingual()
  const perUm = 17, pad = 4, height = Math.ceil(7 * perUm) + pad * 2
  const y = (z: number) => pad + (7 - z) * perUm
  return <button type="button" className="cz-ruler-mini" aria-expanded="false" aria-label={`${label}${bi('。展开标尺', '. Open the ruler')}`} onClick={onToggle}>
    <b>{bi('整摞多高', 'Stack height')}</b>
    <svg width={34} height={height} aria-hidden="true">
      <line className="cz-ruler-axis" x1={6} y1={y(7)} x2={6} y2={y(0)} />
      {[0, 7].map((z) => <line key={z} className="cz-ruler-tick" x1={3} y1={y(z)} x2={9} y2={y(z)} />)}
      {ROWS.map((r) => <g key={r.id} className={r.conductor ? (r.id === 'li1' ? 'is-tin' : 'is-metal') : 'is-hole'} data-on={layer === r.id}>
        {r.conductor
          ? <rect x={13} y={y(r.z1)} width={14} height={Math.max(1.5, y(r.z0) - y(r.z1))} />
          : <line className="cz-ruler-plug" x1={20} y1={y(r.z1) + 1} x2={20} y2={y(r.z0) - 1} />}
      </g>)}
      <line className="cz-ruler-top" x1={4} y1={y(STACK_TOP)} x2={30} y2={y(STACK_TOP)} />
    </svg>
    <span>{STACK_TOP.toFixed(2)}<small> µm</small></span>
    <em>{bi('展开', 'Open')}<CaretDown size={12} weight="bold" /></em>
  </button>
}
