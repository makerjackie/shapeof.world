import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowCounterClockwise, ArrowUUpLeft, Circuitry, HandGrabbing, Info, ListMagnifyingGlass, Mountains, Scales, Stack } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useRegisterExperienceCapabilities } from '~/components/experiences/ExperienceCapabilities'
import { useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, Pin, StepBar, Tool, Tools, Transport, WorldStage, WorldTitle, type Mode, type Step } from '~/components/experiences/world-kit'
import { Explain } from '~/components/experiences/world-ui'
import { markWorldContact } from '~/lib/app-bridge'
import { useExperienceI18n } from '~/i18n/experience'
import one from './art/ground-one.webp'
import row from './art/ground-row.webp'
import heaps from './art/heaps.bin?url'
import phone from './art/phone.bin?url'
import paint from './art/phone.webp'
import skin from './art/rock.webp'
import rocks from './art/rocks.bin?url'
import table from './art/rocks.json'
import { ties } from './labels'
import { chapterOf, duration, focusAt, guide, heapAt, opticParts, publish, reclaim, sequence, stepKey, where, type Chapter, type OpticPart, type Stop } from './model'
import { GRAM, HEAPS, MEASURED, ORE, oreKg, rockAll } from './numbers'
import { usePhoneSound } from './sound'
import { Theatre, type Loading } from './theatre'
import { useDemo } from './useDemo'
import { smelted } from './specimen'
import { drives, leftOut, oreDetails, parts, pulls, rockWords, specimenWords, stuff, weighWords, type PartId } from './words'
import './styles/PhoneElements.css'

const FILES = { phone, paint, rocks, skin, one, row, heaps, table }
const pins: Record<PartId, string> = {
  glass: '玻璃', touch: '触摸层', screen: '屏幕', frame: '中框', board: '主板', chip: '芯片',
  camera: '摄像头', battery: '电池', coil: '线圈', motor: '马达', speaker: '喇叭', back: '后盖',
}
const mass = (g: number) => g < 1 ? Number((g * 1000).toFixed(1)) + ' mg' : Number(g.toFixed(2)) + ' g'
const kg = (n: number) => Number(n.toFixed(1)) + ' kg'
const percent = (p: number) => Math.round(p * 100) + '%'
const units = (n: number) => Number(n.toFixed(2)).toString()
const microns = (mm: number) => mm > 0 && mm < .0005 ? '<1' : String(Math.round(mm * 1000))
const opticNames: Record<OpticPart, string> = { lens: '镜片', coil: '线圈', magnet: '磁铁' }
const clues: Record<OpticPart, string> = {
  lens: '镜片停在远焦位。谁能推它？',
  coil: '铜线圈通电时，谁提供外磁场？',
  magnet: '含钕磁铁移开了，线圈推不动镜片。',
}
const rare = HEAPS.findIndex(h => h.id === 'rare') + 1
type Panel = 'index' | 'data'

export function PhoneElements({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const { live, ui, enter, visit, toggle, show, patch, reset, tick, refresh, interrupt, diagnose, probe, fit, back, repair } = useDemo()
  // In reduced motion the retry control replaces Refit immediately.
  // Absorb a repeated tap at the same point, while allowing keyboard
  // activation or a deliberate tap at a different position straight away.
  const lastRefit = useRef<{ x: number; y: number; time: number } | null>(null)
  const magnets = (e?: React.MouseEvent) => {
    const retry = live.af === 'in', prev = lastRefit.current
    const at = e?.detail ? { x: e.clientX, y: e.clientY, time: e.timeStamp } : null
    lastRefit.current = at
    if (retry && prev && at && at.time - prev.time < 320 && Math.hypot(at.x - prev.x, at.y - prev.y) < 14) return
    if (retry) diagnose()
    else fit()
  }
  const canvas = useRef<HTMLCanvasElement>(null), host = useRef<HTMLDivElement>(null)
  const theatre = useRef<Theatre | null>(null), marks = useRef(new Map<string, HTMLElement>())
  const [panel, setPanel] = useState<Panel | null>(null), [load, setLoad] = useState<Loading>('loading'), [retry, setRetry] = useState(0)
  const audio = usePhoneSound(load === 'ready' && !ui.held && !panel)
  const ready = load === 'ready'
  useRegisterExperienceCapabilities('phone-elements-sound', { hasWorldAudio: true })
  const face = useMemo(() => ({ caller: tx('妈妈'), calling: tx('来电……'), missed: tx('3 个未接来电'), lost: tx('无信号'), charging: tx('正在充电'), stopped: tx('充电中断') }), [tx])
  const faceRef = useRef(face)
  faceRef.current = face
  const restart = useCallback(() => { setLoad('loading'); setRetry(n => n + 1) }, [])
  useEffect(() => {
    let closed = false
    // Avoid opening a GPU context and fetching the same model twice when
    // React probes effects on first mount.
    queueMicrotask(() => {
      if (closed || !canvas.current || !host.current) return
      let t: Theatre
      try { t = new Theatre(canvas.current, host.current, FILES, live, marks.current) }
      catch { setLoad('error'); return }
      theatre.current = t
      t.name(faceRef.current)
      t.onState = setLoad; t.onRefresh = restart
      t.onVisit = visit; t.onDemo = toggle; t.onStop = interrupt; t.onChange = refresh
      t.onDiagnose = diagnose; t.onProbe = probe; t.onTick = tick
      t.onSound = () => { if (t.faults) audio.current?.follow(t.faults.heard, live) }
    })
    return () => { closed = true; theatre.current?.dispose(); theatre.current = null }
  }, [audio, live, retry, restart, tick, visit, toggle, interrupt, refresh, diagnose, probe])
  useEffect(() => { theatre.current?.name(face) }, [face, retry])
  useEffect(() => {
    // The refit action appears above the pins in reading order. Make it the
    // next keystroke for someone who selected the magnet with the keyboard.
    const button = marks.current.get('af-magnet')?.querySelector('button')
    if (ui.probe === 'magnet' && button?.matches(':focus-visible'))
      host.current?.closest('.wk')?.querySelector<HTMLButtonElement>('.pe-focus .wk-actions button')?.focus({ preventScroll: true })
  }, [ui.probe])
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))

  const current = where(ui), now = stepKey(current)
  const title = (s: Stop) => {
    switch (s.kind) {
      case 'intro': return ui.opening && ui.mode === 'open' ? tx('你的手机是石头变的') : tx('这堆石头和手机有什么关系？')
      case 'layers': return tx('把手机一层层拆开')
      case 'seal': return tx('重新合上手机')
      case 'detail': return tx(parts[s.id].title)
      case 'remove': return tx(pulls[s.id].take)
      case 'weight': return s.index ? tx(stuff[HEAPS[s.index - 1].id].name) : tx(weighWords.all.title)
      case 'quarry': return tx(rockWords[s.id].title)
    }
  }
  const chapters: Mode<Chapter>[] = [
    { id: 'open', label: tx('拆开'), icon: Stack },
    { id: 'inside', label: tx('零件'), icon: Circuitry },
    { id: 'pull', label: tx('抽走一种'), icon: HandGrabbing },
    { id: 'weigh', label: tx('称一称'), icon: Scales },
    { id: 'rock', label: tx('看石头'), icon: Mountains },
  ]
  const steps: Step<Chapter>[] = guide(now).map(s => ({
    id: stepKey(s), chapter: chapterOf(s), title: title(s),
    // The renderer reports the new part or pile on its next frame.
    enter: () => { markWorldContact(); enter(s) },
    show: duration(s) ? () => { markWorldContact(); show() } : undefined,
    seconds: duration(s) ? ui.tried ? duration(s) + 2.6 : 4.5 :
      s.kind === 'weight' && s.index && s.index < HEAPS.length ? 4.2 : 6.8,
  }))
  const heap = HEAPS[heapAt(ui.walk) - 1], ore = ui.ore - 1
  const oreName = (i: number) => i < 0 ? tx('全部') : i < ORE.length ? tx(stuff[ORE[i]].name) : tx('其他金属')
  const value = reclaim(ui.phones)
  const stone = ui.part === 'back' && smelted(ui.drive) < .5
  const drive = ui.part && drives[ui.part], pull = pulls[ui.pull]
  const optics = focusAt(ui.drive, ui.af === 'out', ui.seat)
  const outcome = !optics.needed ? tx('远处仍清晰') : ui.seat < 1 ? tx('正在对焦') : optics.mismatch ? tx('近处拍不清') : tx('对上焦了')
  const travel = microns(optics.travel) + ' / ' + microns(optics.needed) + ' μm'
  const summary = ui.af ? outcome + ' · ' + travel : ui.mode === 'pull' ? tx((ui.gone ? pull.gone : pull.works).title)
    : ui.mode === 'weigh' && heap ? title(current) + ' · ' + mass(heap.grams)
      : ui.mode === 'rock' && ui.rock === 'old' ? '×' + ui.phones + ' · Au ' + mass(value.gold)
        : ui.mode === 'rock' && ui.rock === 'sort' && ui.ore ? oreName(ore) + ' · ' + kg(oreKg[ore])
          : title(current)
  useShareableState({ state: publish(ui), summary })
  const openPanel = (p: Panel) => { interrupt(); setPanel(p) }
  const focus = (id: PartId | null) => { if (theatre.current) theatre.current.focus = id }
  const mark = (id: string, children: ReactNode) => (
    <div key={id} className="pe-mark" data-experience-overlay="true" ref={el => {
      if (el) marks.current.set(id, el)
      else marks.current.delete(id)
    }}>{children}</div>
  )
  const label = (id: string, name: string, click: () => void, selected = false) => mark(id,
    <><i /><span className="pe-probe" data-selected={selected || undefined}><Pin label={name} always onClick={click} /></span></>)
  const header = (s: Stop) => {
    switch (s.kind) {
      case 'intro':
        if (ui.mode === 'rock') return <WorldTitle opening className="pe-pit" title={title(s)}
          text={tx('拆开手机，找找藏在里面的金属。')} />
        return <WorldTitle opening kicker={tx('一部手机 · 40 公斤石头')} title={title(s)}
          text={tx('把它拆开，看看石头都变成了什么。')} />
      case 'layers': case 'seal':
        return <WorldTitle kicker={'169 g · ' + percent(ui.apart)} title={title(s)}
          text={s.kind === 'seal' ? tx('把零件推回去，看看摄像头怎样对准后盖。接下来，试着抽走一种元素。') : tx('拖动滑杆分开各层。点零件或元素符号进入近景，双指缩放，单指旋转。')} />
      case 'detail': {
        const p = parts[s.id], take = p.pull, index = HEAPS.findIndex(h => h.id === p.material) + 1
        if (ui.af) {
          const fixed = ui.af === 'in'
          const words = !optics.needed ? '镜片不动也能拍清远处。把目标拉近试试。'
            : fixed ? '线圈在磁场中推动镜片，光线会聚在感光芯片上。' : '点零件，找出镜片不动的原因。'
          return <WorldTitle className="pe-focus" kicker={<>
            <button type="button" className="wk-round" onClick={back} aria-label={tx('返回')} title={tx('返回')}><ArrowUUpLeft /></button>
            <span className="pe-target" aria-hidden="true" data-sharp={!optics.mismatch || undefined}>
              <span style={{ filter: 'blur(' + optics.blur * .71 + 'em)' }} />
            </span>
            <span>{tx('实际 / 所需行程')}<strong>{travel}</strong></span>
          </>} title={<span aria-live="polite" data-repair={repair}>{outcome}{repair === 'demo' && <small> · {tx('示范')}</small>}</span>}
            text={!ui.probe && tx(words)} more={ui.probe &&
              <div aria-live="polite"><Card title={tx(opticNames[ui.probe])}>{tx(clues[ui.probe])}</Card></div>}>
            {fixed ? ui.seat === 1 && <Action outline icon={HandGrabbing} onClick={magnets}>{tx('再抽走钕')}</Action>
              : ui.probe === 'magnet' && <Action outline icon={ArrowUUpLeft} onClick={magnets}>{tx('装回磁铁')}</Action>}
          </WorldTitle>
        }
        return <WorldTitle kicker={tx(pins[s.id]) + '　·　' + p.symbol + ' ' + tx(p.name)} title={title(s)} className={s.id === 'camera' ? 'pe-camera' : 'pe-detail'} text={tx(p.text)}>
          {take ? <Action outline icon={HandGrabbing} onClick={s.id === 'camera' ? diagnose : () => { visit({ kind: 'remove', id: take }); show() }}>{tx(pulls[take].take)}</Action> :
            <Action outline icon={Scales} onClick={() => visit({ kind: 'weight', index })}>{tx('称一称')} · {tx(stuff[p.material].name)}</Action>}
        </WorldTitle>
      }
      case 'remove': {
        const info = ui.gone ? pull.gone : pull.works
        return <WorldTitle kicker={pull.symbol + ' ' + tx(pull.name) + '　·　' + tx(pull.much ?? pull.where ?? '')} title={tx(info.title)} text={tx(info.text)}>
          <Action outline icon={ui.gone ? ArrowUUpLeft : HandGrabbing} onClick={toggle}>{ui.gone ? tx('放回去') : tx(pull.take)}</Action>
        </WorldTitle>
      }
      case 'weight': {
        const position = heap ? ORE.findIndex(id => id === heap.id) : -1
        return <WorldTitle className={heap?.id === 'rare' ? 'pe-rare' : 'pe-detail'} kicker={heap ? (s.index + ' / ' + HEAPS.length + '　·　' + mass(heap.grams)) : tx('22 堆材料')}
          title={title(s)} text={tx(heap ? stuff[heap.id].text : weighWords.all.text)}>
          {heap?.id === 'rare' && <Action outline icon={Mountains} onClick={() => visit({ kind: 'quarry', id: 'one' })}>{tx('看石头')}</Action>}
          {position >= 0 && <Action outline icon={Mountains} onClick={() => {
            visit({ kind: 'quarry', id: 'sort' })
            patch({ ore: position + 1, tried: true })
          }}>{tx('查看对应的矿石')} · {kg(oreKg[position])}</Action>}
        </WorldTitle>
      }
      case 'quarry': {
        const sort = s.id === 'sort' && ui.ore > 0
        const figure = sort ? kg(oreKg[ore]) + '　·　' + percent(oreKg[ore] / rockAll) :
          s.id === 'old' ? 'Au ' + mass(value.gold) + '　·　' + kg(value.ore) : '169 g　·　' + kg(rockAll)
        const index = sort && ore < ORE.length ? HEAPS.findIndex(h => h.id === ORE[ore]) + 1 : 0
        return <WorldTitle className="pe-detail" kicker={figure} title={sort ? oreName(ore) : title(s)}
          text={tx(sort ? oreDetails[ore] : rockWords[s.id].text)}>
          {index > 0 && <Action outline icon={Scales} onClick={() => visit({ kind: 'weight', index })}>
            {tx('查看这堆材料')} · {mass(HEAPS[index - 1].grams)}
          </Action>}
        </WorldTitle>
      }
    }
  }
  const bar = (s: Stop) => {
    switch (s.kind) {
      case 'layers': case 'seal':
        return <Transport label={tx('拆开多少')} value={ui.apart} start={tx('合上')} end={tx('拆开')}
          onChange={apart => patch({ apart, tried: true })} />
      case 'detail':
        if (ui.af) return <Transport label={tx('物距')} value={ui.drive} start={tx('远处')} end={tx('近处')} step={.01}
          onChange={drive => patch({ drive })} readout={ui.drive ? units(optics.distance / 10) + ' cm' : '∞'}
          note={tx('焦距 4 mm · 行程放大约 21 倍 · 光斑示意')} />
        return drive && <Transport label={tx(drive.label)} value={ui.drive} start={tx(drive.start)} end={tx(drive.end)}
          onChange={drive => patch({ drive, tried: true })} note={tx(drive.note)} />
      case 'weight':
        return <Transport label={tx('走到哪一堆')} value={ui.walk} start={tx('全部')} end={tx('一粒金')}
          onChange={walk => patch({ walk, playing: false })} playing={ui.playing} playLabel={ui.playing ? tx('暂停') : tx('播放')}
          onPlay={() => patch(ui.walk >= .999 ? { walk: 0, playing: true } : { playing: !ui.playing })} />
      case 'quarry':
        if (s.id === 'sort') return <Transport label={tx('按金属分开')} value={ui.ore} max={oreKg.length} step={1}
          onChange={ore => patch({ ore, tried: true })} start={tx('按金属分开')} readout={oreName(ore)} />
        if (s.id === 'old') return <Transport label={tx('旧手机数量')} min={1} max={GRAM.phones} value={ui.phones} step={1}
          onChange={phones => patch({ phones, tried: true })} start={tx('旧手机')} readout={'× ' + ui.phones} note={tx('只比较含金量，不计回收损耗')} />
    }
  }

  return (
    <WorldStage id="phone-elements" label={tx('你的手机是石头变的')} controls={controls}>
      <div ref={host} className="pe-stage" data-pit={ui.opening && ui.mode === 'rock' || undefined} data-draw={ui.part === 'touch' || ui.mode === 'pull' && ui.pull === 'in' || undefined}>
        <canvas ref={canvas} key={retry} tabIndex={0} aria-label={tx('拖动旋转，滚轮或双指缩放。方向键旋转，加减键缩放，按 0 复位。')} />
      </div>
      {!ready && <div className="pe-loading" role={load === 'loading' ? 'status' : 'alert'} data-error={load !== 'loading' || undefined}>
        {load === 'loading' ? <span>{tx('正在加载模型')}</span> : <>
          <p>{load === 'materials' ? tx('材料模型暂时无法加载，仍可继续拆解手机。') : tx('三维画面暂时无法加载，请检查网络或浏览器的硬件加速。')}</p>
          <div className="pe-recovery">
            <Action outline onClick={restart}>{tx('重新加载')}</Action>
            {load === 'materials' && <Action onClick={() => visit({ kind: 'layers' })}>{tx('回到手机')}</Action>}
          </div>
        </>}
      </div>}
      {header(current)}
      {ready && ui.af === 'out' && opticParts.map(id => label('af-' + id, tx(opticNames[id]), () => probe(id), ui.probe === id))}
      {ready && ui.af === 'in' && label('af-weight', tx('整机稀土') + ' · ' + mass(MEASURED.rare), () => visit({ kind: 'weight', index: rare }))}
      {ready && ui.mode === 'pull' && ui.pull === 'nd' && ui.gone && label('af-camera', tx('检查相机'), diagnose)}
      {ready && ui.mode === 'open' && !ui.part && !ui.closing && ties.map(({ id }) =>
        mark('tile-' + id, <><i /><button className="pe-tile" type="button" aria-label={tx(pins[id]) + ' · ' + tx(parts[id].name)}
          onPointerEnter={() => focus(id)} onPointerLeave={() => focus(null)} onClick={() => visit({ kind: 'detail', id })}>
          <b>{parts[id].symbol}</b><span>{tx(pins[id])}</span>
        </button></>))}
      {ready && ui.part && ui.part !== 'glass' && !ui.af && mark('specimen', <b className="pe-value pe-specimen">
        <span>{stone ? tx(specimenWords.stone) : <><em>{parts[ui.part].symbol}</em>{tx(parts[ui.part].name)}</>}</span>
        <small>{tx(stone ? specimenWords.ore : specimenWords.metal)}</small></b>)}
      {ready && ui.mode === 'pull' && mark('lump', <b className="pe-value">{ui.pull === 'nd' ? tx('整机稀土') : pull.symbol + ' · ' + tx(pull.name)}</b>)}
      {ready && ui.mode === 'weigh' && !heap && HEAPS.map((h, i) => mark('heap-' + h.id,
        <><i /><button type="button" className="pe-value" onClick={() => visit({ kind: 'weight', index: i + 1 })}>{tx(stuff[h.id].name)}</button></>))}
      {ready && ui.mode === 'rock' && (ui.rock === 'sort' ? oreKg.map((n, i) => mark('ore-' + i,
        <button type="button" className="pe-value" onClick={() => patch({ ore: i + 1, tried: true })}>{oreName(i)}<small>{kg(n)}</small></button>))
        : ui.rock === 'old' && <>{mark('old-ore', <b className="pe-value">{kg(value.ore)}</b>)}{mark('old-phones', <b className="pe-value">× {units(ui.phones)}</b>)}</>)}
      {ready && ((ui.mode === 'weigh' && heap) || (ui.mode === 'rock' && ui.rock === 'sort' && ui.ore > 0))
        && mark('ruler', <b className="pe-ruler" />)}
      {bar(current)}
      <StepBar world="phone-elements" label={tx('选择体验')} chapters={chapters} steps={steps} now={now} shown={ui.tried} />
      <Hint>{ui.part === 'touch' || ui.mode === 'pull' && ui.pull === 'in' ? tx('在屏幕上划划看') : tx('拖动，转着看')}</Hint>
      <Tools>
        <Tool icon={ListMagnifyingGlass} label={tx('零件和实验')} onClick={() => openPanel('index')} />
        <Tool icon={ArrowCounterClockwise} label={tx('复位视角')} onClick={reset} />
        <Tool icon={Info} label={tx('数字怎么来的')} onClick={() => openPanel('data')} />
      </Tools>
      {panel && <Explain title={panel === 'index' ? tx('零件和实验') : tx('数字怎么来的')} closeLabel={tx('关闭')} onClose={() => setPanel(null)}>
        {panel === 'data' ? leftOut.map(w => <section key={w.title}><h3>{tx(w.title)}</h3><p>{tx(w.text)}</p></section>) :
          chapters.map(c => <section key={c.id} className="pe-contents"><h3>{c.label}</h3><div>
            {sequence.filter(s => chapterOf(s) === c.id).map(s =>
              <button type="button" key={stepKey(s)} aria-current={stepKey(s) === now ? 'step' : undefined} onClick={() => { setPanel(null); visit(s) }}>
                {s.kind === 'detail' ? tx(pins[s.id]) : title(s)}
              </button>)}
          </div></section>)}
      </Explain>}
    </WorldStage>
  )
}

export type { PartId }
