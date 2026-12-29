import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { CaretDown, CirclesThree, Cube, Wrench } from '@phosphor-icons/react'
import { Card } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { benchParts, hasOverview, ASSEMBLIES, type Assembly } from './subassemblies'
import { partNote, SOURCE_TEXT } from './part-notes'
import { bodySubject } from './cabin-view'
import type { AnchorMap, ProjectedAnchor } from './Scene'
import { usePartText } from './localized-parts'
import { systemNames, systems } from './journey'
import type { Drive } from './use-drive'
import type { SystemId } from './parts'

export type PartAnchors = Record<string, ProjectedAnchor>

function Locator({ point, label }: { point: () => ProjectedAnchor | undefined; label?: string }) {
	const node = useRef<HTMLSpanElement>(null)
	useEffect(() => {
		let cursor = 0
		const draw = () => {
			const here = point(),
				el = node.current
			if (el) {
				el.hidden =
					!here?.visible ||
					here.x < 0 ||
					here.y < 0 ||
					here.x > (el.parentElement?.clientWidth ?? 0) ||
					here.y > (el.parentElement?.clientHeight ?? 0)
				if (here) el.style.transform = 'translate(' + here.x + 'px,' + here.y + 'px)'
			}
			cursor = requestAnimationFrame(draw)
		}
		draw()
		return () => cancelAnimationFrame(cursor)
	}, [point])
	return (
		<span className="ct-locator" hidden aria-hidden="true" ref={node} data-experience-overlay="true">
			{label && <span>{label}</span>}
		</span>
	)
}

/** Wide screens get the callouts of a printed exploded view: a name in the margin and a hairline to the
 * part. Upright and small screens get the same seven names as a row of buttons. */
export function SystemPicker({ drive, anchorsRef }: { drive: Drive; anchorsRef: RefObject<AnchorMap> }) {
	const txt = usePartText(),
		t = (zh: string, en: string) => txt({ zh, en })
	const { s, enter } = drive
	const high = useRef<SystemId | null>(null)
	const nav = useRef<HTMLElement>(null)
	useEffect(() => {
		const node = nav.current
		if (!node) return
		let cursor = 0
		const draw = () => {
			cursor = requestAnimationFrame(draw)
			const world = node.parentElement
			if (!world) return
			const width = world.clientWidth,
				height = world.clientHeight
			const wide = width >= 1000 && height >= 600 && width > height * 1.2
			if (node.dataset.callouts !== String(wide)) {
				node.dataset.callouts = String(wide)
				if (!wide) node.querySelectorAll('button').forEach((button) => button.style.removeProperty('transform'))
			}
			if (!wide) return
			const list = systems
				.map((id) => ({ id, at: anchorsRef.current[id], row: node.querySelector<HTMLElement>('[data-system="' + id + '"]') }))
				.filter((item) => item.at && item.row)
				.sort((a, b) => a.at!.y - b.at!.y)
			const gap = Math.min(58, (height * 0.66) / systems.length),
				edge = width - 56 - Math.max(...list.map(({ row }) => row!.offsetWidth))
			let last = height * 0.12 - gap
			const room = height * 0.12 + gap * systems.length
			list.forEach(({ id, at, row }, i) => {
				const y = Math.min(Math.max(last + gap, at!.y), Math.max(room, height * 0.72) - gap * (list.length - 1 - i))
				last = y
				row!.style.transform = 'translate(' + edge + 'px,' + (y - 20) + 'px)'
				const line = node.querySelector<SVGPathElement>('[data-line="' + id + '"]')
				line?.setAttribute('d', 'M' + (edge - 6) + ' ' + y + 'H' + Math.max(edge - 40, at!.x + 14) + 'L' + at!.x + ' ' + at!.y)
				line?.toggleAttribute('data-on', high.current === id)
				const dot = node.querySelector<SVGCircleElement>('[data-dot="' + id + '"]')
				dot?.setAttribute('cx', String(at!.x))
				dot?.setAttribute('cy', String(at!.y))
			})
		}
		draw()
		return () => cancelAnimationFrame(cursor)
	}, [anchorsRef, s.place])
	if (s.place === 'workshop') return null
	const over = (id: SystemId | null) => () => {
		high.current = id
	}
	return (
		<nav ref={nav} className="ct-systems" data-apart={s.explode > 0.42} data-experience-overlay="true" aria-label={t('七大系统', 'Seven systems')}>
			<svg aria-hidden="true">
				{systems.map((sys) => (
					<g key={sys}>
						<path data-line={sys} />
						<circle data-dot={sys} r="3.5" />
					</g>
				))}
			</svg>
			{systems.map((sys) => (
				<button
					key={sys}
					type="button"
					data-system={sys}
					onClick={() => enter('workshop', sys)}
					onPointerEnter={over(sys)}
					onPointerLeave={over(null)}
					onFocus={over(sys)}
					onBlur={over(null)}
				>
					{txt(systemNames[sys])}
				</button>
			))}
		</nav>
	)
}

export function PartInspector({
	drive,
	assembly,
	anchorsRef,
	hovered,
	picked,
	onSelect,
	onHover,
}: {
	drive: Drive
	assembly?: Assembly
	anchorsRef: RefObject<PartAnchors>
	picked: boolean
	hovered: string | null
	onSelect: (id: string) => void
	onHover: (id: string | null) => void
}) {
	const txt = usePartText(),
		t = (zh: string, en: string) => txt({ zh, en })
	const { s, enter } = drive
	const tx = useExperienceI18n()
	const list = ASSEMBLIES.filter((a) => a.system === s.bench)
	const parts = useMemo(() => benchParts(s.bench, assembly), [assembly, s.bench])
	const index = parts.findIndex((p) => p.id === s.part)
	const part = parts[index],
		note = part && partNote(part.id)
	const focus = s.part || hovered
	const close = () => {
		onSelect('')
		onHover(null)
	}
	useEffect(() => {
		if (!part) return
		const key = (e: KeyboardEvent) => {
			if (e.key === 'Escape') {
				e.preventDefault()
				close()
			}
		}
		window.addEventListener('keydown', key, true)
		return () => window.removeEventListener('keydown', key, true)
	})
	const move = (n: number) => onSelect(parts[(index + n + parts.length) % parts.length].id)
	return (
		<>
			{!part && (
				<div className="ct-pickers" data-experience-overlay="true">
					<label className="ct-select wk-glass">
						<CirclesThree />
						<select aria-label={t('系统', 'System')} value={s.bench} onChange={(e) => enter('workshop', e.target.value as SystemId)}>
							{systems.map((id) => (
								<option key={id} value={id}>
									{txt(systemNames[id])}
								</option>
							))}
						</select>
						<CaretDown />
					</label>
					{(list.length > 1 || hasOverview(s.bench)) && (
						<label className="ct-select wk-glass">
							<Cube />
							<select
								aria-label={t('分总成', 'Assembly')}
								value={assembly?.id ?? 'all'}
								onChange={(e) => enter('workshop', s.bench, e.target.value)}
							>
								{hasOverview(s.bench) && <option value="all">{t('系统全貌', 'Full system')}</option>}
								{list.map((a) => (
									<option key={a.id} value={a.id}>
										{txt(a.name)}
									</option>
								))}
							</select>
							<CaretDown />
						</label>
					)}
					<label className="ct-select wk-glass">
						<Wrench />
						<select aria-label={tx('零件清单')} value="" onChange={(e) => onSelect(e.target.value)}>
							<option value="">
								{tx('零件')} · {parts.length}
							</option>
							{parts.map((p, i) => (
								<option value={p.id} key={p.id}>
									{String(i + 1).padStart(2, '0')} {txt(p.name)}
								</option>
							))}
						</select>
						<CaretDown />
					</label>
				</div>
			)}
			{focus && (
				<Locator
					point={() => anchorsRef.current[picked ? '@hit' : focus]}
					label={txt(parts.find((p) => p.id === focus)?.name ?? systemNames[s.bench])}
				/>
			)}
			{part && (
				<Card
					key={part.id}
					title={txt(part.name)}
					kicker={index + 1 + ' / ' + parts.length + '   ·   ' + txt(systemNames[s.bench])}
					onPrevious={() => move(-1)}
					previousLabel={t('上一件', 'Previous part')}
					onNext={() => move(1)}
					nextLabel={t('下一件', 'Next part')}
					onClose={close}
					closeLabel={tx('关闭零件卡')}
				>
					{bodySubject(part.id)?.cut ? (
						<small>{t('已移开遮挡的外板与内饰，关闭卡片即可复原。', 'Panels and trim are cut away. Close the card to restore them.')}</small>
					) : s.parts < 0.5 && (
						<button type="button" className="ct-reveal" onClick={drive.separate}>
							{t('拆开查看', 'Reveal part')}
						</button>
					)}
					<p>{txt(part.description)}</p>
					{note && (
						<>
							<p>{txt(note.works)}</p>
							<div className="ct-mates">
								{note.mates.map((id) => {
									const mate = parts.find((p) => p.id === id)
									return (
										mate && (
											<button type="button" key={id} data-part={id} onClick={() => onSelect(id)}>
												{txt(mate.name)}
											</button>
										)
									)
								})}
							</div>
						</>
					)}
					<dl>
						<div>
							<dt>{note?.source === 'concept' ? tx('外观') : tx('常见材料')}</dt>
							<dd>{txt(part.material)}</dd>
						</div>
						<div>
							<dt>{t('数量', 'Count')}</dt>
							<dd>{part.count}</dd>
						</div>
						{part.data.map((d) => (
							<div key={d.label.zh}>
								<dt>{txt(d.label)}</dt>
								<dd>{typeof d.value === 'string' ? d.value : txt(d.value)}</dd>
							</div>
						))}
					</dl>
					{note && (
						<small>
							{txt(SOURCE_TEXT[note.source])}
							{note.limit ? ' · ' + txt(note.limit) : ''}
						</small>
					)}
				</Card>
			)}
		</>
	)
}
