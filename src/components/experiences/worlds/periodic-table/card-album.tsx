import { useState, type ReactNode } from 'react'
import { Check } from '@phosphor-icons/react'
import { useI18n } from '~/i18n'
import { cardCollections } from './card-collections'
import { chineseNames, elements, type Element } from './element-model'

/** Everything the visitor has taken out of the cabinet. What is still waiting shows only as a silhouette. */
export function CardAlbum({ collected, picture, onChoose }: {
  collected: ReadonlySet<string>
  picture: (e: Element) => ReactNode
  onChoose: (e: Element, node: HTMLButtonElement) => void
}) {
  const { locale } = useI18n(), en = locale === 'en'
  const [group, setGroup] = useState('all')
  const trail = cardCollections.find(c => c.id === group)
  const pool = elements.filter(e => !trail || trail.symbols.includes(e.symbol))
  const cards = [...pool.filter(e => collected.has(e.symbol)), ...pool.filter(e => !collected.has(e.symbol))]
  const name = (e: Element) => en ? e.name : chineseNames[e.atomicNumber - 1]
  return <section className="pm-album">
    <header><h2>{en ? 'Your collection' : '元素卡册'}</h2>
      <p>{trail ? en ? trail.descriptionEn : trail.description
        : en ? `You have taken out ${collected.size} of 118. Tap a shadow to meet the next one.` : '你已经取出过 ' + collected.size + ' 种，一共 118 种。点一个影子，认识下一个。'}</p></header>
    <div className="pm-chips" role="group" aria-label={en ? 'Themes' : '专题'}>
      <button type="button" aria-pressed={group === 'all'} onClick={() => setGroup('all')}>{en ? 'All' : '全部'}</button>
      {cardCollections.map(c => {
        const whole = c.symbols.every(s => collected.has(s))
        return <button key={c.id} type="button" aria-pressed={group === c.id} onClick={() => setGroup(c.id)}>{en ? c.nameEn : c.name}{whole && <Check aria-label={en ? 'complete' : '已集齐'}/>}</button>
      })}
    </div>
    <div className="pm-album-grid" key={group}>{cards.map(e => <button key={e.symbol} type="button" data-element={e.symbol} data-collected={collected.has(e.symbol)}
      aria-label={`${e.symbol} ${name(e)}${collected.has(e.symbol) ? '' : en ? ', not taken out yet' : '，还没取出过'}`} onClick={ev => onChoose(e, ev.currentTarget)}>
      <span>{picture(e)}</span><b>{e.symbol}</b><i>{name(e)}</i>
    </button>)}</div>
  </section>
}
