import { BUILD_ORDER, STACK, type BuildLayer, type LayerId } from './sky130'
import { useBilingual } from './copy'

/** The wiring stack at true scale, from the silicon surface up: each conductor and each layer of
 * contacts or vias between them, so the height of the whole stack can be read and added up.
 * Heights: SkyWater metal_stack.svg (the same values as open_pdks; see SOURCES.md). */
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
const fmt = (v: number) => Number(v.toFixed(3)).toString()

export function StackRuler({ compact = false, layer = null, onPick }: {
  compact?: boolean
  /** The level being patterned in the scan (highlighted), if any. */
  layer?: BuildLayer | null
  /** In the scan the conductors are the level buttons. */
  onPick?: (id: BuildLayer) => void
}) {
  const bi = useBilingual()
  const perUm = compact ? 30 : 40
  const pad = 9
  const height = Math.ceil(7 * perUm) + pad * 2
  const pitch = (height - pad * 2) / ROWS.length
  const y = (z: number) => pad + (7 - z) * perUm
  const axis = 30, band = 36, bandWidth = 13, rowX = 70
  const done = (id: string) => layer !== null && BUILD_ORDER.indexOf(id as BuildLayer) < BUILD_ORDER.indexOf(layer)
  return <figure className="cz-ruler" data-compact={compact} aria-label={bi(`整摞导线的真实高度：第五层金属顶面离硅表面 ${STACK_TOP.toFixed(2)} 微米`, `True height of the wiring stack: the top of metal 5 is ${STACK_TOP.toFixed(2)} µm above the silicon`)}>
    <figcaption>
      <b>{bi('整摞导线有多高', 'How tall is the stack')}</b>
      <small>{bi('不放大，从硅表面量起（µm）', 'True scale, from the silicon (µm)')}</small>
    </figcaption>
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
    <p className="cz-ruler-total">{bi('met5 顶面', 'Top of met5')}<b>{STACK_TOP.toFixed(2)} µm</b></p>
  </figure>
}
