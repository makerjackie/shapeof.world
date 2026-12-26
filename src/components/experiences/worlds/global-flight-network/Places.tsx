import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, ArrowsLeftRight, MagnifyingGlass, X } from '@phosphor-icons/react'
import { useExperienceI18n } from '~/i18n/experience'
import { Action, Card } from '~/components/experiences/world-kit'
import { summarize, type Airport, type Network } from './model'
import { nameOf, searchDirectory } from './search'
import { number } from './content'
import type { Page, Scene } from './journey'
import type { Pick } from './routes'

export type Field = 'from' | 'to' | 'cut' | 'inspect'
const initials = ['WUH','JFK','ENH','PEK','LHR','SZX','SIN','HKG','NRT','PVG','ATL','DXB','CDG','SYD','LAX','FRA']

export function Directory({ net, scene, field, en, close, choose }: {
  net: Network; scene: Scene; field: Field; en: boolean; close: () => void; choose: (port: Airport) => void
}) {
  const tx = useExperienceI18n()
  const title = useId()
  const el = useRef<HTMLDialogElement>(null), search = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState(''), [limit, setLimit] = useState(32)
  const find = useMemo(() => searchDirectory(net), [net])
  const options = useMemo(() => {
    const block = new Set([field === 'cut' || field === 'from' ? scene.end : null, field === 'cut' || field === 'to' ? scene.origin : null])
    const suggested = field === 'cut' ? scene.original?.stops.slice(1,-1) ?? [] : []
    const results = query.trim() ? find(query) : [
      ...new Set([...suggested,...initials.map(code => net.byCode.get(code)!),...net.ranked]),
    ]
    return results.filter(port => !block.has(port))
  }, [field, query, find, net, scene])
  const prompt = field === 'from' ? tx('选择起点') : field === 'to' ? tx('选择终点') :
    field === 'cut' ? tx('移除哪座机场？') : tx('找一座机场')
  useLayoutEffect(() => {
    const dialog = el.current!
    const previous = document.activeElement
    dialog.showModal()
    search.current?.focus({ preventScroll:true })
    return () => {
      dialog.close()
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll:true })
    }
  }, [])
  return (
    <dialog ref={el} className="flight-search" aria-labelledby={title} data-experience-overlay="true"
      onCancel={close} onClick={e => { if (e.currentTarget === e.target) close() }}
      onKeyDown={e => {
        if (e.nativeEvent.isComposing || e.altKey || e.metaKey || e.ctrlKey) return
        const rows = [...list.current!.querySelectorAll<HTMLButtonElement>('button')]
        if (e.key === 'Enter' && e.target === search.current && options[0]) {
          e.preventDefault(); choose(options[0])
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          const i = rows.indexOf(e.target as HTMLButtonElement)
          e.preventDefault()
          if (e.key === 'ArrowUp' && i <= 0) search.current?.focus()
          else rows[i+(e.key === 'ArrowDown' ? 1 : -1)]?.focus()
        }
      }}>
      <div>
        <header><h3 id={title}>{prompt}</h3><button type="button" aria-label={tx('关闭')} onClick={close}><X /></button></header>
        <label><MagnifyingGlass aria-hidden="true" />
          <input ref={search} type="search" autoComplete="off" spellCheck={false} maxLength={70} value={query}
            placeholder={tx('城市、机场或三字代码')} aria-label={tx('城市、机场或三字代码')}
            onChange={e => { setQuery(e.target.value); setLimit(32); if (list.current) list.current.scrollTop = 0 }} />
        </label>
        <p role="status"><span>{tx('2014 年 6 月')}</span><span>{tx('匹配机场')} · {number(options.length)}</span></p>
        <div className="flight-results" ref={list}>
          {options.slice(0,limit).map(port =>
            <button type="button" key={port.code} onClick={() => choose(port)}>
              <b>{port.code}</b><span>{nameOf(port,en)}<small>{port.name}</small></span><ArrowRight aria-hidden="true" />
            </button>)}
          {options.length > limit && <button type="button" onClick={() => setLimit(n => n+64)}>{tx('显示更多')}</button>}
          {!options.length && <p>{tx('没有匹配。试试三字代码或英文城市名，部分机场当时还没收录。')}</p>}
        </div>
      </div>
    </dialog>
  )
}

export function SiteDetails({ picked, en, dismiss, inspect, fly }: {
  picked: Pick; en: boolean; dismiss: () => void; inspect: (port: Airport) => void; fly: (from: Airport, to?: Airport) => void
}) {
  const tx = useExperienceI18n()
  const { port, via } = picked
  const facts = summarize(port)
  const leg = via?.out.find(link => link.to === port)
  const heading = via ? via.code + ' → ' + port.code : port.code + ' · ' + nameOf(port,en)
  return (
    <Card kicker="OpenFlights · 2014.06" title={heading} onClose={dismiss} closeLabel={tx('关闭')}>
      {via && leg ? <>
        <p>{nameOf(via,en)} → {nameOf(port,en)} · {number(leg.km)} km</p>
        <p>{leg.sharedOnly ? tx('这段只有代码共享记录。') : tx('有这个方向的不经停记录。')}</p>
      </> : <>
        <p>{port.name}</p>
        <dl>
          <div><dt>{tx('不经停目的地')}</dt><dd>{facts.total}</dd></div>
          <div><dt>{tx('仅代码共享')}</dt><dd>{facts.sharedOnly}</dd></div>
          {facts.longest && <div><dt>{tx('最远一站')}</dt><dd>{facts.longest.to.code} · {number(facts.longest.km)} km</dd></div>}
        </dl>
      </>}
      <div className="flight-card-actions">
        <Action outline onClick={() => inspect(port)}>{tx('展开出发线')}</Action>
        <Action outline onClick={() => fly(via ?? port, via ? port : undefined)}>{tx('试排路线')}</Action>
      </div>
    </Card>
  )
}

export function RouteStrip({ scene, edit, change }: {
  scene: Scene; edit: (key: Field) => void; change: (next: Page) => void
}) {
  const tx = useExperienceI18n()
  const { page, route, closed } = scene
  const middle = route?.stops.slice(1,-1) ?? []
  return (
    <div className="flight-strip wk-glass" data-experience-overlay="true">
      <div className="flight-pair">
        <button type="button" onClick={() => edit('from')} aria-label={tx('选择起点')+' '+page.from}><small>{tx('起点')}</small>{page.from}</button>
        <button type="button" className="flight-exchange" onClick={() => change({ ...page,from:page.to,to:page.from })} title={tx('交换起点和终点')} aria-label={tx('交换起点和终点')}><ArrowsLeftRight /></button>
        <button type="button" onClick={() => edit('to')} aria-label={tx('选择终点')+' '+page.to}><small>{tx('终点')}</small>{page.to}</button>
        {closed ? <button type="button" data-cut onClick={() => change({ ...page,cut:'',tried:false })}><small>{tx('恢复')}</small>{closed.code}</button> :
          <button type="button" onClick={() => edit('cut')}><small>{tx('移除机场')}</small><span>−</span></button>}
      </div>
      <p>{route ? middle.length ? tx('经由') + ' ' + middle.map(p => p.code).join(' → ') : tx('不经停') : tx('没有找到路径')}</p>
    </div>
  )
}
