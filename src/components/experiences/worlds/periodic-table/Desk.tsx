import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowUpRight, Atom, CaretLeft, CaretRight, Flask, Lightbulb } from '@phosphor-icons/react'
import { useExperienceI18n } from '~/i18n/experience'
import { Action } from '../../world-kit'
import { cabinetTransform, type CabinetBounds } from './cabinet-motion'
import { completeElementData } from './complete-element-data'
import { displayImageFor } from './display-images'
import { chineseNames, elements, familyOf, sourceFor, type Element } from './element-model'
import { elementStories } from './element-stories'
import { isotopesFor } from './isotopes'
import { phase, ROOM, short } from './looks'
import { materialProperties } from './material-properties'
import type { ElementPhotoKind } from './photo-data'
import { isPrint, photoOf, Piece } from './picture'
import { experimentsFor, experimentText } from './reaction-model'
import { specimens } from './specimens'
import { synthesisReactions } from './synthesis-data'
import { reactionText } from './synthesis-graphic'
import { SynthesisStudy } from './synthesis-study'

export const loadReactionLab = () => import('./reaction-lab')
export const loadAtomSpecimen = () => import('./atom-specimen')
const ReactionLab = lazy(() => loadReactionLab().then(m => ({ default: m.ReactionLab })))
const AtomSpecimen = lazy(() => loadAtomSpecimen().then(m => ({ default: m.AtomSpecimen })))

export type Pane = 'story' | 'lab' | 'atom' | 'data' | 'source'
/** The three gases whose light the bench can take apart. */
export type Gas = 'Ne' | 'He' | 'H'
export const isGas = (symbol: string): symbol is Gas => symbol === 'Ne' || symbol === 'He' || symbol === 'H'

const kinds: Record<ElementPhotoKind, [zh: string, en: string]> = {
  specimen: ['单质标本', 'Pure element'], discharge: ['通电发光的气体', 'Gas, lit by electricity'], mineral: ['含有它的矿物', 'A mineral that holds it'],
  compound: ['它的化合物', 'A compound of it'], sample: ['实验样品', 'Laboratory sample'], observation: ['实验观测', 'Laboratory observation'],
  diagram: ['合成示意', 'How it is made'], apparatus: ['相关的研究现场', 'Where it is studied'],
}
const Config = ({ text }: { text: string }) => <span className="pm-config">{text.split(/(\d+[spdf]\d+)/g).map((part, i) => {
  const orbital = part.match(/^(\d+[spdf])(\d+)$/)
  return orbital ? <span key={i}>{orbital[1]}<sup>{orbital[2]}</sup> </span> : part
})}</span>

/** An element out of its case: the specimen large on the left, and one thing to read, try or look up beside it. */
export function Desk({ e, en, pane, from, to, reduced, active, cue, focus, discoveries, onPane, onClose, onClosed, onGo, onInteract, onDiscover, onTried, onPower, onSpectrum }: {
  e: Element; en: boolean; pane: Pane
  /** Where the specimen was standing; it travels from there, and back `to` there when it is put away. */
  from: CabinetBounds | null; to: CabinetBounds | null | undefined
  reduced: boolean; active: boolean; cue: number; discoveries: ReadonlySet<string>
  /** Which button the visitor's focus lands on; none when a link opened this page. */
  focus: 'back' | 'previous' | 'next' | null
  onPane: (pane: Pane) => void; onClose: () => void; onClosed: () => void; onGo: (e: Element, way: 'previous' | 'next') => void
  onInteract: () => void; onDiscover: (id: string) => void; onTried: () => void; onPower: (on: boolean) => void; onSpectrum: (gas: Gas) => void
}) {
  const tx = useExperienceI18n(), say = (zh: string, english: string) => en ? english : zh
  const [original, setOriginal] = useState(false)
  const [shell, setShell] = useState<number | null>(null), [massChoice, setMassChoice] = useState<number | null>(null)
  const plinth = useRef<HTMLDivElement>(null), bar = useRef<HTMLDivElement>(null), panel = useRef<HTMLDivElement>(null)
  const closing = to !== undefined, done = useRef(onClosed)
  done.current = onClosed

  const story = elementStories[e.symbol], photo = photoOf(e), about = specimens[e.symbol], reaction = synthesisReactions[e.symbol]
  const facts = completeElementData[e.symbol], checked = materialProperties[e.symbol], painted = displayImageFor(e.symbol)
  const experiments = experimentsFor(e.symbol)
  const name = (of: Element) => en ? of.name : chineseNames[of.atomicNumber - 1]
  const previous = elements[(e.atomicNumber + 116) % 118], next = elements[e.atomicNumber % 118]

  useLayoutEffect(() => { if (focus) bar.current?.querySelector<HTMLElement>(`[data-way='${focus}']`)?.focus({ preventScroll: true }) }, [])
  useLayoutEffect(() => {
    const piece = plinth.current?.querySelector<HTMLElement>('.pm-piece')
    if (!piece || !from || reduced) return
    const start = cabinetTransform(from, piece.getBoundingClientRect())
    const flight = piece.animate([{ transform: start }, { transform: 'none' }], { duration: 760, easing: 'cubic-bezier(.22,.8,.3,1)' })
    return () => flight.cancel()
  }, [])
  useLayoutEffect(() => {
    if (!closing) return
    const piece = plinth.current?.querySelector<HTMLElement>('.pm-piece')
    if (!piece || !to || reduced) { const timer = window.setTimeout(() => done.current(), reduced ? 0 : 240); return () => clearTimeout(timer) }
    const flight = piece.animate([{ transform: getComputedStyle(piece).transform }, { transform: cabinetTransform(to, piece.getBoundingClientRect()) }],
      { duration: 520, easing: 'cubic-bezier(.3,.1,.25,1)', fill: 'forwards' })
    flight.onfinish = () => done.current()
    return () => { flight.onfinish = null; flight.cancel() }
  }, [closing])
  useEffect(() => { panel.current?.scrollTo({ top: 0 }) }, [pane])

  const isotopes = isotopesFor(e.atomicNumber), shown = reaction?.product.mass ?? photo.isotopeMass
  const options = shown && !isotopes.some(i => i.mass === shown) ? [...isotopes, { mass: shown, abundance: null }].sort((a, b) => a.mass - b.mass) : isotopes
  const usual = options.reduce<typeof options[number] | undefined>((best, i) => !best || (i.abundance ?? -1) > (best.abundance ?? -1) ? i : best, undefined)
  const mass = massChoice ?? shown ?? usual?.mass ?? (e.massKind === 'isotope' ? Number(e.atomicMass.replace(/[[\]]/g, '')) : null)

  const panes = [
    { id: 'story', label: say('标本', 'Specimen') },
    ...experiments.length ? [{ id: 'lab', label: say('试一试', 'Try it') }] : [],
    ...facts?.shells ? [{ id: 'atom', label: say('原子', 'Atom') }] : [],
    { id: 'data', label: say('数据', 'Data') }, { id: 'source', label: say('来源', 'Sources') },
  ] as { id: Pane; label: string }[]

  const state = checked || facts?.melt != null ? phase(e.symbol, ROOM) : 'unknown'
  const now = { solid: say('固体', 'Solid'), liquid: say('液体', 'Liquid'), gas: say('气体', 'Gas'), unknown: '' }[state]
  const melt = checked?.melt ?? facts?.melt, density = checked?.density ?? facts?.density
  const caption = en ? photo.captionEn : photo.caption
  const story2 = reaction ? (en ? reaction.contextEn : reaction.context)
    : photo.kind === 'specimen' && !about?.text ? '' : about?.text && !['apparatus', 'observation', 'sample', 'mineral'].includes(photo.kind) ? tx(about.text) : caption
  const boundary = reaction ? say('根据已发表的实验画成。形状、颜色和时间都是示意。', 'Drawn from a published experiment. Shapes, colours and timing are illustrative.')
    : photo.kind === 'apparatus' ? say('照片拍的是研究它的地方，不是它本身。', 'The photograph shows where it is studied, not the element itself.')
    : photo.kind === 'observation' ? say('照片记录的是实验信号，不是它平常的样子。', 'The photograph records a laboratory signal, not how the element normally looks.')
    : photo.kind === 'compound' || photo.kind === 'mineral' || photo.kind === 'sample' ? say('照片里是含有它的材料，不是纯净的单质。', 'The photograph shows a material that contains it, not the pure element.') : ''
  const caution = e.symbol === 'C' ? say('碳在常压下直接升华，表里的熔点和沸点不是常压下加热的先后顺序。', 'At ordinary pressure carbon turns straight into gas, so these two points are not a heating sequence.')
    : e.symbol === 'He' ? say('常压下怎么冷却，氦都不会结冰。这里的熔点需要加压。', 'Helium never freezes at ordinary pressure. This melting point needs added pressure.')
    : e.symbol === 'As' ? say('砷在常压下直接升华，这里的熔点大约对应 28 个大气压。', 'At ordinary pressure arsenic turns straight into gas. This melting point applies at about 28 atmospheres.')
    : say('数值会随压力、温度和晶体形态变化。', 'Values shift with pressure, temperature and crystal form.')

  const row = (label: string, value: ReactNode, unit = '') => <div key={label}><dt>{label}</dt><dd>{value ?? '—'}{value != null && unit && <small> {unit}</small>}</dd></div>
  const link = (href: string, label: ReactNode) => <a href={href} target="_blank" rel="noreferrer">{label}<ArrowUpRight aria-hidden="true"/></a>

  return <section className="pm-desk" data-pane={pane} data-closing={closing || undefined} data-element={e.symbol} aria-label={`${e.symbol} ${name(e)}`}
    onClick={ev => { if (ev.target === ev.currentTarget) onClose() }}>
    <div className="pm-desk-bar" ref={bar}>
      <button type="button" data-way="back" className="pm-back" onClick={onClose}><ArrowLeft aria-hidden="true"/>{say('放回展柜', 'Put it back')}</button>
      <nav className="pm-neighbours" aria-label={say('前后两种元素', 'Neighbouring elements')}>
        <button type="button" data-way="previous" onClick={() => onGo(previous, 'previous')} aria-label={`${say('上一个', 'Previous')} ${name(previous)}`}><CaretLeft aria-hidden="true"/><b>{previous.symbol}</b></button>
        <button type="button" data-way="next" onClick={() => onGo(next, 'next')} aria-label={`${say('下一个', 'Next')} ${name(next)}`}><b>{next.symbol}</b><CaretRight aria-hidden="true"/></button>
      </nav>
    </div>
    <header className="pm-name" key={`${e.symbol}-name`}>
      <p>{e.atomicNumber}<i/>{say(familyOf(e), tx(familyOf(e)))}</p>
      <h2>{name(e)}<b>{e.symbol}</b></h2>
      <strong>{en ? story.titleEn : story.title}</strong>
    </header>
    <div className="pm-panes" role="group" aria-label={say('看这种元素的哪一面', 'What to look at')}>
      {panes.map(p => <button key={p.id} type="button" aria-pressed={pane === p.id} onClick={() => { onInteract(); onPane(p.id) }}>{p.label}</button>)}
    </div>

    {pane === 'lab' ? <Suspense fallback={null}><ReactionLab key={e.symbol} symbol={e.symbol} reduced={reduced} active={active && !closing} cue={cue}
      discoveries={discoveries} onInteract={onInteract} onDiscovery={onDiscover} onTried={onTried} onPower={onPower}
      onSpectrum={isGas(e.symbol) ? () => onSpectrum(e.symbol as Gas) : undefined}/></Suspense>
    : pane === 'atom' && facts?.shells ? <Suspense fallback={null}><AtomSpecimen key={e.symbol} symbol={e.symbol} atomicNumber={e.atomicNumber} massNumber={mass ?? undefined}
      shells={facts.shells} reduced={reduced} activeShell={shell} onShellChange={setShell} onInteract={onInteract}>
      <h3>{say('换一种同位素', 'Try another isotope')}</h3>
      <div className="pm-chips">{options.map(i => <button key={i.mass} type="button" aria-pressed={mass === i.mass} onClick={() => { onInteract(); setMassChoice(i.mass) }}><sup>{i.mass}</sup>{e.symbol}</button>)}</div>
      <p className="pm-fine">{say('质子数不变，变的是中子数。这里没有标出哪些会衰变。', 'The protons stay the same; only the neutrons change. Which ones decay is not marked here.')}</p>
      <h3>{say('电子怎么排', 'How its electrons are arranged')}</h3>
      <p>{facts.config ? <Config text={facts.config}/> : '—'}</p>
      {facts.configPredicted && <p className="pm-fine">{say('这个排布来自理论预测。', 'This arrangement is a theoretical prediction.')}</p>}
    </AtomSpecimen></Suspense>
    : <>
      <div className="pm-plinth" ref={plinth} key={`${e.symbol}-${original}`} data-print={original || isPrint(e) || undefined}>
        {reaction ? <SynthesisStudy key={e.symbol} reaction={reaction} reduced={reduced} onInteract={onInteract}/>
          : original ? <img className="pm-piece" src={photo.src} alt={caption} draggable={false}/>
          : <Piece e={e} size="large" alt={painted ? `${say('AI 展示图，参考真实照片', 'AI display image based on a real photograph')} · ${name(e)}` : caption} lead/>}
        {!reaction && <p className="pm-label"><span>{say(...kinds[photo.kind])}{painted && !original && say(' · AI 展示图，参考实拍', ' · AI display image from a real photo')}</span>
          {painted && <button type="button" onClick={() => { onInteract(); setOriginal(!original) }}>{original ? say('看展示图', 'See display image') : say('看真实照片', 'See the real photo')}</button>}</p>}
      </div>
      <div className="pm-read" key={`${e.symbol}-${pane}`} ref={panel}>
        {pane === 'story' ? <>
          <p className="pm-lead">{en ? story.usesEn : story.uses}</p>
          <div className="pm-try">
            {isGas(e.symbol) && <Action outline icon={Lightbulb} onClick={() => onSpectrum(e.symbol as Gas)}>{say('点亮它，看光谱', 'Light it and see its spectrum')}</Action>}
            {experiments.length > 0 && <Action outline icon={Flask} onClick={() => { onInteract(); onPane('lab') }}>{experiments[0].effect === 'glow' ? say('接通电源', 'Switch on the power')
              : experimentText(experiments[0], 'title', en ? 'en' : 'zh')}</Action>}
            {!experiments.length && !isGas(e.symbol) && facts?.shells && <Action outline icon={Atom} onClick={() => { onInteract(); onPane('atom') }}>{say('看看它的原子', 'Look at one atom')}</Action>}
          </div>
          {story2 && <p>{story2}</p>}
          {boundary && <p className="pm-fine">{boundary}</p>}
          {reaction && <div className="pm-made"><h3>{say('它是这样造出来的', 'How it was made')}</h3><p className="pm-equation">{reactionText(reaction)}</p>
            <p className="pm-fine">{say('两个原子核撞在一起，再甩掉几个中子。绝大多数碰撞都不成功，成功的也很快衰变。', 'Two nuclei fuse and shed a few neutrons. Most collisions fail, and the new atom soon decays.')}</p>
            {link(reaction.sourceUrl, say('查看实验依据', 'Read about the experiment'))}</div>}
          {checked && <><h3>{say('它是怎么被认识的', 'How people came to know it')}</h3><p>{tx(checked.discovery)}</p></>}
          {!reaction && now && <dl className="pm-three">
            {row(say('室温下', 'At room temperature'), now)}
            {row(say('熔点', 'Melts at'), melt != null ? short(melt) : null, '°C')}
            {row(say('密度', 'Density'), density != null ? short(density) : null, 'g/cm³')}
          </dl>}
        </> : pane === 'data' ? <><dl className="pm-data">
          {row(say('原子序数', 'Atomic number'), e.atomicNumber)}
          {row(e.massKind === 'isotope' ? say('代表性同位素的质量数', 'Mass number of a representative isotope') : say('标准原子量', 'Standard atomic weight'), e.atomicMass)}
          {row(say('位置', 'Position'), e.group ? say('第 ' + e.period + ' 行，第 ' + e.group + ' 列', `Row ${e.period}, column ${e.group}`) : say('第 ' + e.period + ' 行，' + e.series, `Row ${e.period}, ${tx(e.series ?? '')}`))}
          {row(say('熔点', 'Melting point'), facts?.melt, '°C')}
          {row(say('沸点', 'Boiling point'), facts?.boil, '°C')}
          {row(say('密度', 'Density'), facts?.density, 'g/cm³')}
          {row(say('电负性（鲍林标度）', 'Electronegativity (Pauling)'), facts?.electronegativity)}
          {row(e.atomicNumber >= 104 ? say('氧化态（含预测）', 'Oxidation states (some predicted)') : say('常见氧化态', 'Common oxidation states'), facts?.oxidation)}
          {row(say('范德华半径', 'Van der Waals radius'), facts?.atomicRadius, 'pm')}
          {row(say('第一电离能', 'First ionisation energy'), facts?.ionization, 'eV')}
          {about?.page && row(say('照片里这件的大小', 'Size of the piece in the photo'), about.size)}
        </dl><p className="pm-fine">{caution}</p></>
        : <div className="pm-sources">
          <p>{caption}</p>
          <p className="pm-fine">{photo.credit}</p>
          <p>{link(photo.sourceUrl, reaction ? say('合成反应的实验依据', 'Evidence for the reaction') : say('照片的原始页面', 'Original page of the photograph'))}{link(photo.licenseUrl, photo.license)}</p>
          <p className="pm-fine">{reaction ? say('示意图是我们画的，没有用生成图片冒充元素照片。', 'We drew the diagram. No generated picture stands in for a photograph of the element.')
            : painted ? say('展示图以这张真实照片为输入，由 AI 重新布光和抠底。外观以真实照片为准。', 'The display image was generated from this photograph, with new lighting and background. The photograph is the evidence.')
            : say('真实摄影，只裁切和压缩过，没有用 AI 重绘。', 'A real photograph, only cropped and compressed, never redrawn by AI.')}</p>
          <h3>{say('数据来自', 'Data from')}</h3>
          <p>{link(sourceFor(e), `RSC · ${name(e)}`)}{link('https://pubchem.ncbi.nlm.nih.gov/periodic-table/', say('PubChem · 物性与电子排布', 'PubChem · properties and electrons'))}
            {link('https://physics.nist.gov/PhysRefData/Compositions/', say('NIST · 同位素', 'NIST · isotopes'))}{link('https://github.com/SeanWong17/Future-Style-Periodic-Table', say('原子模型改编自 Future-Style-Periodic-Table（MIT）', 'Atom model adapted from Future-Style-Periodic-Table (MIT)'))}</p>
        </div>}
      </div>
    </>}
  </section>
}
