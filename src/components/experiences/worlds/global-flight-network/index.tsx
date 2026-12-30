import { markWorldContact } from '~/lib/app-bridge'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AirplaneTilt, ArrowsOutCardinal, ArrowCounterClockwise, Compass, GlobeHemisphereEast, MagnifyingGlass, MapTrifold, Pause, Play, Prohibit, ShareNetwork } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Hint, StepBar, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { atlas } from './atlas'
import { cardText, panel, titles } from './content'
import { flatView, itinerary, makeScene, restore, visit, type Chapter, type Page } from './journey'
import { decodeNetwork, type Airport, type Network } from './model'
import { Directory, RouteStrip, SiteDetails, type Field } from './Places'
import type { Pick } from './routes'
import { useFlightSound } from './sound'
import type { Camera } from './view'
import './styles/flights.css'

const id = 'global-flight-network'
export { FlightNetwork as worldRenderer }

function FlightNetwork({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const [net, setNet] = useState<Network>()
  const [retry, setRetry] = useState(0)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    let ended = false
    const timeout = window.setTimeout(() => controller.abort(), 14000)
    async function load() {
      try {
        const reply = await fetch('/assets/flow/nonstop-2014.bin', { signal:controller.signal, cache:retry ? 'reload' : 'default' })
        if (!reply.ok) throw Error('Network unavailable')
        const data = decodeNetwork(new Uint8Array(await reply.arrayBuffer()))
        if (!ended) setNet(data)
      } catch {
        if (!ended) setFailed(true)
      } finally {
        window.clearTimeout(timeout)
      }
    }
    // A synchronous teardown (navigation or development remount) should
    // not start a second request for the complete historical snapshot.
    queueMicrotask(() => { if (!ended) void load() })
    return () => { ended = true; window.clearTimeout(timeout); controller.abort() }
  }, [retry])
  if (net) return <NetworkWorld net={net} controls={controls} />
  return (
    <WorldStage id={id} controls={controls} label={tx('全球航线')} shade="none">
      <div className="flight-loading" role={failed ? 'alert' : 'status'}>
        <p>{failed ? tx('暂时没能展开航线图。') : tx('正在展开航线图…')}</p>
        {failed && <Action outline onClick={() => { setFailed(false); setRetry(n => n+1) }}>{tx('重新加载')}</Action>}
      </div>
    </WorldStage>
  )
}

function NetworkWorld({ net, controls }: { net: Network; controls: ExperienceControls }) {
  const tx = useExperienceI18n(), en = useI18n().locale === 'en', reduce = useWorldReducedMotion()
  const incoming = useIncomingShareState()
  const [first] = useState(() => restore(incoming, net))
  const [page,setPage] = useState(first.page), [camera,setCamera] = useState(first.camera)
  const [picked,setPicked] = useState<Pick | null>(first.picked)
  const [field,setField] = useState<Field>()
  const [paused,setPaused] = useState(reduce)
  const stage = useRef<HTMLDivElement>(null), engine = useRef<ReturnType<typeof atlas> | null>(null)
  const scene = useMemo(() => makeScene(net,page),[net,page])
  const { title, line, facts } = panel(scene,tx,en)
  const progress = useFlightSound(paused)
  const experiment = page.id === 'options' || page.id === 'bridge' || page.id === 'records'
  const toggle = () => change({ ...page,tried:!page.tried })
  const capture = useCallback(() => engine.current?.capture() ?? null, [])
  useShareCapture(capture)
  useShareableState({
    state: { at:page.id,a:page.from,b:page.to,no:page.cut,done:page.tried,x:camera.lon,y:camera.lat,
      z:camera.zoom,map:camera.flat,pick:picked?.port.code ?? '',via:picked?.via?.code ?? '' },
    ...cardText(scene,picked,title,tx),
  })
  useLayoutEffect(() => {
    const map = atlas(stage.current!,net,first.camera,{ selected:setPicked, moved:setCamera, progress })
    engine.current = map
    return () => { map.dispose(); engine.current = null }
  }, [net,first,progress])
  useLayoutEffect(() => { engine.current?.update(scene,picked?.port ?? null,en,camera) },[scene, picked, en, camera])
  useEffect(() => { setPaused(reduce) },[reduce])
  useEffect(() => { engine.current?.stop(paused) },[paused])
  useEffect(() => {
    if (!picked || field) return
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]')) { e.preventDefault(); setPicked(null) } }
    window.addEventListener('keydown',escape)
    return () => window.removeEventListener('keydown',escape)
  }, [picked,field])
  function change(next: Page) {
    // The map plays the arrival when the next scene has been drawn.
    if (next.id !== page.id || next.tried !== page.tried || next.from !== page.from ||
        next.to !== page.to || next.cut !== page.cut) markWorldContact()
    setPicked(null); setField(undefined)
    setPage(next)
    const home = makeScene(net,next).home
    setCamera(home)
    if (next.id === 'plan') controls.finish()
  }
  function inspect(port: Airport) { change({ ...visit('start'),from:port.code }) }
  function fly(origin: Airport, end?: Airport) {
    const to = end?.code ?? (origin.code === 'JFK' ? 'WUH' : 'JFK')
    change({ ...visit('plan'),from:origin.code,to })
  }
  function choose(place: Airport) {
    if (field === 'inspect') inspect(place)
    else if (field === 'cut') change({ ...page,cut:place.code,tried:true })
    else if (field) change({ ...page,[field]:place.code,cut:'',tried:false })
  }
  function projection() {
    setPicked(null)
    if (scene.curve) { change(visit(camera.flat ? 'pole' : 'shorter')); return }
    const next: Camera = camera.flat ? scene.home : flatView(scene,camera)
    engine.current?.reset(next)
  }
  function find() { setPicked(null); setField('inspect') }
  const steps: Step<Chapter>[] = itinerary.map(([key,chapter]) => ({
    id:key, chapter, title:tx(titles[key]),
    enter:() => {
      if (key === 'plan' && page.id === 'start') fly(scene.origin)
      else if (key === 'start' && page.id === 'plan') inspect(scene.origin)
      else change(visit(key))
    },
    show:key === 'options' || key === 'bridge' || key === 'records' ? () => change({ ...visit(key),tried:true }) : undefined,
    seconds:key === 'sky' ? 6 : 8,
  }))
  const label = page.id === 'records'
    ? (page.tried ? tx('保留共享记录') : tx('滤掉共享记录'))
    : page.tried ? tx('恢复机场') : (page.id === 'options' ? tx('移除北京首都') : tx('移除武汉'))
  return (
    <WorldStage id={id} controls={controls} label={tx('全球航线')} shade="side">
      <div ref={stage} className="flight-atlas" tabIndex={0} data-page={page.id}
        aria-label={tx('拖动旋转，双指缩放。键盘用 WASD 移动，用加减键缩放。')} role="group">
        <div className="flight-earth" aria-hidden="true" />
        <canvas className="flight-lines" aria-hidden="true" />
      </div>
      <WorldTitle className="flight-copy" key={page.id + String(page.tried)} opening={page.id === 'sky'}
        kicker="OpenFlights · 2014.06" title={title} text={line} more={facts.length ?
          <dl className="flight-facts">{facts.map(([label,value,kind]) =>
            <div key={label} data-colour={kind}><dt>{label}</dt><dd>{value}</dd></div>)}</dl> : null}>
        {experiment ? <Action outline icon={page.tried ? ArrowCounterClockwise : Prohibit} onClick={toggle}>{label}</Action> :
          page.id === 'start' ? <Action outline icon={AirplaneTilt} onClick={() => fly(scene.origin)}>{tx('从这里试飞')}</Action> :
            page.id === 'sky' ? <Action outline icon={MagnifyingGlass} onClick={find}>{tx('找一座机场')}</Action> : null}
      </WorldTitle>
      {page.id === 'plan' && !picked && <RouteStrip scene={scene} change={change} edit={setField} />}
      {picked && <SiteDetails picked={picked} en={en} dismiss={() => setPicked(null)} inspect={inspect} fly={fly} />}
      {field && <Directory net={net} scene={scene} field={field} en={en} choose={choose} close={() => setField(undefined)} />}
      <Tools>
        {page.id !== 'sky' && <Tool icon={MagnifyingGlass} label={tx('找一座机场')} onClick={find} />}
        <Tool icon={camera.flat ? GlobeHemisphereEast : MapTrifold} label={camera.flat ? tx('看地球') : tx('展开地图')} pressed={camera.flat} onClick={projection} />
        <Tool icon={ArrowCounterClockwise} label={tx('复位视角')} onClick={() => { setPicked(null); engine.current?.reset(scene.home) }} />
        <Tool icon={paused ? Play : Pause} label={paused ? tx('继续移动') : tx('暂停移动')} onClick={() => setPaused(v => !v)} />
      </Tools>
      <Hint>{tx('拖动旋转 · 点机场或航线')}</Hint>
      <StepBar world={id} label={tx('探索全球航线')} now={page.id} steps={steps} shown={page.tried} chapters={[
        { id:'network',label:tx('出发'),icon:AirplaneTilt }, { id:'hubs',label:tx('枢纽'),icon:ShareNetwork },
        { id:'curve',label:tx('弯路'),icon:GlobeHemisphereEast }, { id:'reroute',label:tx('绕行'),icon:ArrowsOutCardinal },
        { id:'explore',label:tx('试飞'),icon:Compass },
      ]} />
    </WorldStage>
  )
}
