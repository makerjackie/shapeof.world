import {useEffect, useRef, useState, type RefObject} from 'react'
import {usePartText} from './localized-parts'
import {useExperienceI18n} from '~/i18n/experience'
import {ENGINE_PARTS} from './engine-parts'
import type {ProjectedAnchor} from './Scene'
import type {TeardownDefinition} from './teardown-types'
import {partNote, SOURCE_TEXT} from './part-notes'
export type PartAnchors = Record<string, ProjectedAnchor>
const number = (i: number) => String(i + 1).padStart(2, '0')

/** Poll the renderer's mutable projections into an immutable snapshot (they change every frame). */
function useAnchorSnapshot(anchorsRef: RefObject<PartAnchors>, parts: readonly TeardownDefinition[], enabled: boolean, interval = 60) {
	const [anchors, setAnchors] = useState<PartAnchors>({})
	useEffect(() => {
		if (!enabled) return
		const read = () => {
			const next: PartAnchors = {}
			for (const part of parts) {
				const anchor = anchorsRef.current[part.id]
				if (anchor) next[part.id] = {...anchor}
			}
			setAnchors((previous) => {
				const same =
					Object.keys(previous).length === Object.keys(next).length &&
					Object.entries(next).every(([id, a]) => {
						const b = previous[id]
						return b && a.visible === b.visible && Math.abs(a.x - b.x) < 0.3 && Math.abs(a.y - b.y) < 0.3
					})
				return same ? previous : next
			})
		}
		read()
		const timer = setInterval(read, interval)
		return () => clearInterval(timer)
	}, [enabled, anchorsRef, parts, interval])
	return anchors
}

/** The selected system's parts. Collapsed to one line until the parts are taken apart or opened. */
export function EnginePartsList({
	parts = ENGINE_PARTS,
	hovered,
	selected,
	anchorsRef,
	exploded,
	onHover,
	onSelect,
}: {
	parts?: readonly TeardownDefinition[]
	hovered: string | null
	selected: string | null
	anchorsRef: RefObject<PartAnchors>
	exploded: boolean
	onHover: (id: string | null) => void
	onSelect: (id: string) => void
}) {
	const partText = usePartText()
	const tx = useExperienceI18n()
	const [open, setOpen] = useState(exploded)
	useEffect(() => {
		if (exploded) setOpen(true)
	}, [exploded])
	const anchors = useAnchorSnapshot(anchorsRef, parts, open, 250)
	return (
		<aside className={`ct-parts-list ${open ? 'is-open' : ''}`} data-experience-overlay="true" aria-label={tx('零件清单')}>
			<button className="ct-parts-heading" aria-expanded={open} onClick={() => setOpen(!open)}>
				<span>{tx('零件')}</span>
				<small>
					{parts.length} {tx('组')}
				</small>
				<span aria-hidden="true">{open ? '−' : '+'}</span>
			</button>
			{open && (
				<div className="ct-parts-items">
					{parts.map((p, i) => (
						<button
							key={p.id}
							className={hovered === p.id || selected === p.id ? 'is-active' : ''}
							aria-pressed={selected === p.id}
							data-part={p.id}
							data-in-view={anchors[p.id]?.visible ? 'true' : 'false'}
							onPointerEnter={() => onHover(p.id)}
							onPointerLeave={() => onHover(null)}
							onFocus={() => onHover(p.id)}
							onBlur={() => onHover(null)}
							onClick={() => onSelect(p.id)}
						>
							<span>{number(i)}</span>
							<strong>{partText(p.name)}</strong>
							<small>×{p.count}</small>
						</button>
					))}
					<p className="ct-parts-hint">{tx('悬停或点击零件看名字和作用；灰色的不在当前视角里。')}</p>
				</div>
			)}
		</aside>
	)
}

/** Part card: what it is, what it does, how it works with its neighbours, and what is real or illustrative. */
export function EnginePartCard({
	id,
	parts = ENGINE_PARTS,
	onClose,
	onSelect,
}: {
	id: string
	parts?: readonly TeardownDefinition[]
	onClose: () => void
	onSelect: (id: string) => void
}) {
	const partText = usePartText()
	const tx = useExperienceI18n(),
		part = parts.find((p) => p.id === id)
	const heading = useRef<HTMLHeadingElement>(null)
	useEffect(() => {
		// Esc closes the card first; the shell never leaves the world on Esc.
		const close = (event: KeyboardEvent) => {
			if (event.key !== 'Escape') return
			event.preventDefault()
			onClose()
		}
		window.addEventListener('keydown', close, true)
		return () => window.removeEventListener('keydown', close, true)
	}, [onClose])
	if (!part) return null
	const note = partNote(part.id)
	const mates = (note?.mates ?? []).map((mate) => parts.find((p) => p.id === mate)).filter((p): p is TeardownDefinition => !!p)
	return (
		<aside className="ct-part-card" aria-label={tx('零件资料')} data-experience-overlay="true">
			<div className="ct-part-card-heading">
				<span>
					{tx('零件')} {number(parts.indexOf(part))} / {String(parts.length).padStart(2, '0')}
				</span>
				<button aria-label={tx('关闭零件卡')} onClick={onClose}>
					×
				</button>
			</div>
			<h2 ref={heading}>{partText(part.name)}</h2>
			{note && <p className={`ct-part-source is-${note.source}`}>{partText(SOURCE_TEXT[note.source])}</p>}
			<p>{partText(part.description)}</p>
			{note && (
				<section className="ct-part-works">
					<h3>{tx('怎么配合')}</h3>
					<p>{partText(note.works)}</p>
					{mates.length > 0 && (
						<div className="ct-part-mates">
							{mates.map((mate) => (
								<button key={mate.id} data-part={mate.id} onClick={() => onSelect(mate.id)}>
									{partText(mate.name)}
								</button>
							))}
						</div>
					)}
				</section>
			)}
			{note?.limit && <p className="ct-part-limit">{partText(note.limit)}</p>}
			<dl>
				<div>
					<dt>{tx(note?.source === 'concept' ? '外观' : '常见材料')}</dt>
					<dd>{partText(part.material)}</dd>
				</div>
				<div>
					<dt>{tx('数量')}</dt>
					<dd>{part.count}</dd>
				</div>
				{part.data.map((d) => (
					<div key={d.label.zh}>
						<dt>{partText(d.label)}</dt>
						<dd>{typeof d.value === 'string' ? d.value : partText(d.value)}</dd>
					</div>
				))}
			</dl>
			<button className="ct-back-instruments" onClick={onClose}>
				{tx('返回')}
			</button>
		</aside>
	)
}

/** Numbered markers on every visible part once the system is taken apart; a leader label for the
 * hovered and the selected part. Markers stay small so twenty parts never fill the frame. */
export function EnginePartLabels({
	parts = ENGINE_PARTS,
	selected,
	anchorsRef,
	exploded,
	hovered,
	onHover,
	onSelect,
}: {
	parts?: readonly TeardownDefinition[]
	selected?: string | null
	anchorsRef: RefObject<PartAnchors>
	exploded: boolean
	hovered: string | null
	onHover: (id: string | null) => void
	onSelect: (id: string) => void
}) {
	const partText = usePartText()
	const tx = useExperienceI18n(),
		host = useRef<SVGSVGElement>(null)
	const active = exploded || !!hovered || !!selected
	const anchors = useAnchorSnapshot(anchorsRef, parts, active)
	const [box, setBox] = useState({width: 1600, height: 1000})
	useEffect(() => {
		const element = host.current
		if (!element) return
		const observer = new ResizeObserver(([entry]) => setBox({width: entry.contentRect.width, height: entry.contentRect.height}))
		observer.observe(element)
		return () => observer.disconnect()
	}, [])
	const mobile = box.width < 700
	const shown = parts.flatMap((p, i) => (anchors[p.id]?.visible ? [{part: p, index: i, anchor: anchors[p.id]}] : []))
	const focus = shown.filter(({part}) => part.id === hovered || part.id === selected)
	return (
		<svg ref={host} className={`ct-labels ct-part-labels ${active ? 'is-visible' : ''}`} aria-label={tx('零件标注')} data-experience-overlay="true">
			{exploded &&
				!mobile &&
				shown.map(({part, index, anchor}) => (
					<g
						key={part.id}
						className={`ct-part-marker ${part.id === hovered || part.id === selected ? 'is-hovered' : ''}`}
						onPointerEnter={() => onHover(part.id)}
						onPointerLeave={() => onHover(null)}
						onClick={() => onSelect(part.id)}
					>
						<circle cx={anchor.x} cy={anchor.y} r={10} />
						<text x={anchor.x} y={anchor.y + 3.5} textAnchor="middle">
							{index + 1}
						</text>
					</g>
				))}
			{focus.map(({part, index, anchor}) => {
				const right = anchor.x < box.width * 0.62
				const width = mobile ? 150 : 210
				const x = Math.max(8, Math.min(box.width - width - 8, right ? anchor.x + 46 : anchor.x - 46 - width))
				const y = Math.max(16, Math.min(box.height - 40, anchor.y - 44))
				const end = right ? x : x + width
				return (
					<g key={part.id} className="ct-part-leader is-hovered" onClick={() => onSelect(part.id)}>
						<circle cx={anchor.x} cy={anchor.y} r={3} />
						<path d={`M${anchor.x},${anchor.y} L${end},${y + 14}`} />
						<foreignObject x={x} y={y} width={width} height={30}>
							<div className={`ct-part-label-text ${right ? '' : 'is-left'}`}>
								<span>{number(index)}</span> {partText(part.name)}
							</div>
						</foreignObject>
					</g>
				)
			})}
		</svg>
	)
}
