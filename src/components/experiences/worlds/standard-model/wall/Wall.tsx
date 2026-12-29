import { useEffect, useRef, type CSSProperties } from 'react'
import { ArrowRight } from '@phosphor-icons/react'
import { Card, WorldTitle } from '~/components/experiences/world-kit'
import { museumFacts } from '../museum-data'
import { museumSources, particleDossiers } from '../particle-dossiers'
import { particles, type ParticleId } from '../particle-data'
import { LICENCES, ORDER, PRINTS, WALL } from './prints'
import './wall.css'

const byId = new Map(particles.map(p => [p.id, p]))
/** Where a print hangs on a narrow wall: the usual table, three generations and the forces beside them. */
const TABLE: Record<ParticleId, readonly [column: number, row: number]> = { u: [1, 1], c: [2, 1], t: [3, 1], gluon: [4, 1], d: [1, 2], s: [2, 2], b: [3, 2], gamma: [4, 2], e: [1, 3], mu: [2, 3], tau: [3, 3], z: [4, 3], ve: [1, 4], vmu: [2, 4], vtau: [3, 4], w: [4, 4], higgs: [4, 5] }
const ROWS = [['夸克', 'Quarks'], ['轻子', 'Leptons'], ['传递力的，和希格斯', 'Force carriers and the Higgs']] as const

/** One clean wall with one print for each of the seventeen. */
export function Wall({ en, open, onOpen, title, text }: { en: boolean; open: ParticleId | null; onOpen: (id: ParticleId | null) => void; title: string; text: string }) {
  const wall = useRef<HTMLDivElement>(null), last = useRef<ParticleId | null>(null)
  useEffect(() => {
    if (open) { last.current = open; return }
    if (last.current) wall.current?.querySelector<HTMLElement>(`[data-id="${last.current}"]`)?.focus({ preventScroll: true })
  }, [open])
  useEffect(() => {
    if (!open) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) { e.preventDefault(); e.stopImmediatePropagation(); onOpen(null) } }
    window.addEventListener('keydown', key, true); return () => window.removeEventListener('keydown', key, true)
  }, [open, onOpen])
  const particle = open ? byId.get(open)! : null, print = open ? PRINTS[open] : null, at = open ? ORDER.indexOf(open) : 0, step = (by: number) => onOpen(ORDER[(at + by + ORDER.length) % ORDER.length])
  const facts = open ? museumFacts[open] : null, dossier = open ? particleDossiers[open] : null, lang = en ? 'en' as const : 'zh' as const
  return (
    <div ref={wall} className="smp-wall" data-open={open || undefined}>
      <WorldTitle title={title} text={text}>
        <a className="wk-action smp-read" href="#museum/matter">{en ? 'Reading room' : '去阅览室多读一点'}<ArrowRight aria-hidden="true" /></a>
      </WorldTitle>
      <div className="smp-hang" inert={!!open} data-experience-overlay="true">
        {WALL.map((row, i) => (
          <section key={i} aria-label={ROWS[i][en ? 1 : 0]} style={{ '--n': row.length } as CSSProperties}>
            <h3>{ROWS[i][en ? 1 : 0]}</h3>
            {row.map(id => {
              const p = byId.get(id)!, { image, crop } = PRINTS[id], [column, line] = TABLE[id], name = en ? p.nameEn.replace(/ quark$/, '').replace(/^Higgs boson$/, 'Higgs') : p.name.replace(/斯玻色子$/, '斯')
              return (
                <button key={id} type="button" data-id={id} aria-label={en ? p.nameEn : p.name} style={{ '--c': column, '--r': line } as CSSProperties} onClick={() => onOpen(id)}>
                  <span className="smp-frame"><span><img src={image} alt="" loading="lazy" decoding="async" style={{ objectPosition: crop[0], transform: `scale(${crop[1]})`, transformOrigin: crop[0] }} /></span></span>
                  <span className="smp-plate">{!name.startsWith(p.symbol) && <i>{p.symbol}</i>}<b>{name === '电子中微子' ? <>电子<wbr />中微子</> : name}</b></span>
                </button>
              )
            })}
          </section>
        ))}
      </div>
      {particle && print && facts && dossier && <>
        <button type="button" className="smp-away" tabIndex={-1} aria-hidden="true" onClick={() => onOpen(null)} />
        <figure key={open} className="smp-big" style={{ '--shape': print.shape } as CSSProperties} data-experience-overlay="true"><img src={print.image} alt={print.shows[en ? 1 : 0]} /></figure>
        <Card key={`card-${open}`} kicker={`${at + 1} / ${ORDER.length}`} title={`${en ? particle.nameEn : particle.name}  ${particle.symbol}`} onClose={() => onOpen(null)} closeLabel={en ? 'Back to the wall' : '回到墙前'}
          onPrevious={() => step(-1)} onNext={() => step(1)} previousLabel={en ? 'Previous' : '上一张'} nextLabel={en ? 'Next' : '下一张'}>
          <p className="smp-line">{print.line[en ? 1 : 0]}</p>
          <p className="smp-shows" data-drawn={print.drawn}>{print.shows[en ? 1 : 0]}{print.page && <> <a href={print.page} target="_blank" rel="noreferrer">{print.credit}</a>{en ? ', ' : '，'}{print.cut && (en ? 'cropped, ' : '有剪裁，')}{LICENCES[print.licence] ? <a href={LICENCES[print.licence]} target="_blank" rel="noreferrer license">{print.licence}</a> : en ? 'public domain' : '公有领域'}</>}</p>
          <details>
            <summary>{en ? 'More about it' : '再多说一点'}</summary>
            <dl>
              <div><dt>{en ? 'Mass' : '质量'}</dt><dd>{en ? facts.massEn : facts.mass}</dd></div>
              <div><dt>{en ? 'Charge' : '电荷'}</dt><dd>{particle.charge}</dd></div>
              <div><dt>{en ? 'Spin' : '自旋'}</dt><dd>{particle.spin}</dd></div>
              <div><dt>{en ? 'Found' : '发现'}</dt><dd>{particle.year}</dd></div>
            </dl>
            <p>{dossier.summary.text[lang]}</p>
            <p>{dossier.discovery.text[lang]}</p>
            <p className="smp-sources"><a href={facts.sourceUrl} target="_blank" rel="noreferrer">{facts.edition}</a>{[...new Set([...dossier.summary.sourceIds, ...dossier.discovery.sourceIds])].map(id => <a key={id} href={museumSources[id].url} target="_blank" rel="noreferrer">{museumSources[id].title}</a>)}</p>
          </details>
        </Card>
      </>}
    </div>
  )
}
