import { ArrowDown, ArrowUp } from '@phosphor-icons/react'
import { Action, Card, Pin } from '~/components/experiences/world-kit'
import type { Ring } from './director'
import type { ImagePath } from './ray'
import type { Source, Spot } from './trace'

type Tx = (text: string) => string
type Size = { width: number; height: number }

const pixel = (p: Spot, { width, height }: Size) => ({ x: (1 + p.x) * width / 2, y: (1 - p.y) * height / 2 })
const within = (p: Spot, { width, height }: Size, pad: number) => p.x > pad && p.x < width - pad && p.y > pad && p.y < height - pad

/** The pins offer the same choice to keyboard users as a tap on the disc. */
export function RayPins({ tx, ring, size, choose }: { tx: Tx; ring: Ring; size: Size; choose: (point: Spot) => void }) {
  const { spots, path } = ring
  const pin = (point: Spot | undefined | null, label: string) => {
    if (!point) return null
    const at = pixel(point, size)
    if (!within(at, size, 21) || at.y < 52 || at.y > size.height - (size.height <= 510 ? 108 : 150)) return null
    return <Pin {...at} label={label} always={!spots} onClick={() => choose(point)} />
  }
  return (
    <div className="bh-pins">
      {pin(spots?.over ?? path?.image, spots ? tx('追踪盘面来光') : tx('追这束光'))}
      {pin(spots?.under, tx('追踪盘底来光'))}
    </div>
  )
}

/** A slice along the orbital plane of this ray, viewed edge-on to the disc.
 * Only lengths in the section use one scale. Dots, eye and strokes are symbols. */
function Section({ tx, path, mass }: { tx: Tx; path: ImagePath; mass: number }) {
  const { section } = path
  const xs = section.map(p => p.x), ys = section.map(p => p.y)
  const left = Math.min(-9, ...xs), right = Math.max(9, ...xs), low = Math.min(-1.6, ...ys), high = Math.max(1.6, ...ys)
  const scale = Math.min(166 / (right - left), 54 / (high - low))
  const x = (value: number) => 94 + (value - (left + right) / 2) * scale
  const y = (value: number) => 35 - (value - (low + high) / 2) * scale
  const eye = section[0], source = section[section.length - 1]
  const points = section.map(p => x(p.x).toFixed(2) + ',' + y(p.y).toFixed(2)).join(' ')
  return (
    <svg className="bh-section" viewBox="0 0 188 70" role="img" aria-label={tx('盘上的圆点发光。实线是光路，虚线是直视方向。')}>
      <path d={`M${x(Math.max(-13, left))} ${y(0)}H${x(-3)}M${x(3)} ${y(0)}H${x(Math.min(13, right))}`} stroke="#bb9271" strokeWidth="3" strokeLinecap="round" />
      <circle cx={x(0)} cy={y(0)} r={mass * scale} fill="#000" stroke="#ffe0ae77" />
      <line x1={x(source.x)} y1={y(0)} x2={x(eye.x)} y2={y(eye.y)} stroke="#ffffffbb" strokeDasharray="3 3" />
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.9" />
      <circle cx={x(source.x)} cy={y(0)} r="4" fill="currentColor" stroke="#22222e" strokeWidth="1.5" />
      <g transform={`translate(${x(eye.x)} ${y(eye.y)})`} stroke="#fbf8ef" strokeWidth="1.4">
        <path d="M-8 0 Q0 -10 8 0 Q0 10 -8 0Z" fill="#0f1725" />
        <circle r="2" fill="#fbf8ef" />
      </g>
    </svg>
  )
}

export function LightPath({ tx, size, source, path, bend, flat, change, close }: {
  tx: Tx; size: Size; source: Source; path: ImagePath | null; bend: number; flat: boolean
  change: (goal: 0 | 1) => void; close: () => void
}) {
  const image = path?.image && pixel(path.image, size), target = path?.straight && pixel(path.straight, size)
  const visible = image && within(image, size, 0)
  const showTarget = target && within(target, size, 0) && image && Math.hypot(target.x - image.x, target.y - image.y) > 24
  const face = source.upper
    ? path?.far ? tx('盘的远端，朝上的一面') : tx('盘的近端，朝上的一面')
    : path?.far ? tx('盘的远端，朝下的一面') : tx('盘的近端，朝下的一面')
  return (
    <div className="bh-ray" data-face={source.upper ? 'upper' : 'lower'} data-experience-overlay="true">
      {visible && <svg className="bh-marker" width={size.width} height={size.height} aria-hidden="true">
        {showTarget && <g stroke="white" strokeDasharray="3 4">
          <line x1={image.x} y1={image.y} x2={target.x} y2={target.y} />
          <circle cx={target.x} cy={target.y} r="7" fill="#0d111c99" strokeWidth="2" />
        </g>}
        <circle cx={image.x} cy={image.y} r="10" fill="none" stroke="#16111a" strokeWidth="4" />
        <circle cx={image.x} cy={image.y} r="10" fill="none" stroke="currentColor" strokeWidth="2.5" />
        <circle cx={image.x} cy={image.y} r="3" fill="currentColor" stroke="#171421" />
      </svg>}
      <Card kicker={tx('固定发光区 · 光路示意')} title={path ? face : tx('盘底的光看不见了')} onClose={close} closeLabel={tx('关闭')}>
        {path && visible ? (
          <div className="bh-diagram">
            <Section path={path} mass={bend * bend} tx={tx} />
            <p>{tx('距直视方向')}<b>{path.offset.toFixed(1)}°</b></p>
          </div>
        ) : <p>{path ? tx('光点已在画外。缩小或转动视角找回它。') : bend === 0 && !source.upper
          ? tx('光走直线时，从盘底向下发出的光到不了上方的眼睛。')
          : tx('此时无法分辨这条光路。让光弯回来，或换个视角。')}</p>}
        <Action outline icon={flat ? ArrowUp : ArrowDown} onClick={() => change(flat ? 1 : 0)}>{flat ? tx('让光弯回来') : tx('让光走直线')}</Action>
      </Card>
    </div>
  )
}
