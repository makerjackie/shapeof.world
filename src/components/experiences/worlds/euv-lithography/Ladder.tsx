/** What is left of the light after each mirror: one bar for each bounce. */
import { Minus, Plus } from '@phosphor-icons/react'
import { bounces, left } from './model'
import type { Tx } from './TinPanel'

export function Ladder({ tx, count, now, onCount, onPick }: { tx: Tx; count: number; now: number; onCount: (count: number) => void; onPick: (bounce: number) => void }) {
  const percent = (part: number) => `${(part * 100).toFixed(part < 0.0995 ? 1 : 0)}%`
  return (
    <figure className="euv-ladder" data-experience-overlay="true">
      <figcaption><span>{tx('每照一面镜子，少三成')}</span><span>{count === bounces ? tx('{n} 面以后').replace('{n}', String(count)) : tx('要是有 {n} 面').replace('{n}', String(count))} <b>{percent(left(count))}</b></span></figcaption>
      <div>
        <button type="button" className="wk-round" aria-label={tx('少一面镜子')} title={tx('少一面镜子')} disabled={count <= 1} onClick={() => onCount(count - 1)}><Minus aria-hidden="true" /></button>
        <ol>{Array.from({ length: count + 1 }, (_, i) => <li key={i} data-state={i > bounces ? 'extra' : i === now ? 'now' : i < now ? 'done' : undefined} data-kind={i === 5 ? 'mask' : undefined}>
          <button type="button" disabled={i > bounces} aria-label={`${i}: ${percent(left(i))}`} onClick={() => onPick(i)}><i style={{ height: `${Math.max(1.5, left(i) * 100)}%` }} />{(i === now || i === count) && <em style={{ bottom: `min(${left(i) * 100}% + 3px, 100% - 12px)` }}>{percent(left(i))}</em>}</button>
        </li>)}</ol>
        <button type="button" className="wk-round" aria-label={tx('多一面镜子')} title={tx('多一面镜子')} disabled={count >= 16} onClick={() => onCount(count + 1)}><Plus aria-hidden="true" /></button>
      </div>
    </figure>
  )
}
