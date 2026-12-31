import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useIncomingShareState, useShareCapture } from '~/components/experiences/useShareableState'
import { haptic, markWorldContact, TimedHaptics } from '~/lib/app-bridge'
import { getSiteBgmController, useSiteBgm } from '~/lib/site-bgm'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { soft } from './camera'
import { loadCasting } from './load'
import { FACE, SIDE, START_CENTS, filedPair, grind, type Strike } from './model'
import { Take, mark, place, readTurn, start, unpack, type Act, type Note, type Turn } from './performance'
import { CALL, PLAYABLE, SWEEP, type Bell } from './register'
import { BellScene, LEAD, type Mark, type Targets } from './scene'
import { BronzeVoice } from './sound'
import { END, WALK } from './tour'

type Playing = 'call' | 'answer' | 'sweep' | null

export function useChimes() {
  const incoming = useIncomingShareState()
  const { muted } = useSiteBgm()
  const reduced = useWorldReducedMotion()
  const [turn,setTurn] = useState(()=>readTurn(incoming))
  const [recording,setRecording] = useState<Note[]>(()=>turn.act==='play' ? unpack(incoming) : [])
  const take = useRef(new Take(recording))
  const [offer,setOffer] = useState(recording.length>0)
  const [walk,setWalk] = useState(false)
  const [playing,setPlaying] = useState<Playing>(null)
  const [ready,setReady] = useState(false)
  const [failed,setFailed] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const targets = useRef<Targets>({})
  const scene = useRef<BellScene | null>(null)
  const voice = useRef<BronzeVoice | null>(null)
  const [strikes] = useState(()=>new TimedHaptics())
  const pending = useRef(new Set<number>())
  const tween = useRef(0)
  const visit = useRef(0)
  const current = useRef(turn)
  const previousTap = useRef(0)
  const latch = useRef(false)

  useShareCapture(useCallback(()=>scene.current?.snapshot() ?? null,[]))

  function cancel() {
    visit.current++
    strikes.clear()
    scene.current?.stopWalk()
    for (const timer of pending.current) window.clearTimeout(timer)
    pending.current.clear()
    cancelAnimationFrame(tween.current)
    setPlaying(null)
  }

  useEffect(()=>{
    const abort = new AbortController()
    const hush = () => {
      if (document.hidden) {
        stop()
      }
    }
    document.addEventListener('visibilitychange',hush)
    loadCasting(abort.signal).then(async art=>{
      if (abort.signal.aborted) { art.dispose(); return }
      scene.current = new BellScene(canvas.current!,art,targets.current)
      await scene.current.prepare(current.current.act)
      if (!abort.signal.aborted) setReady(true)
    }).catch(error=>{
      if (!abort.signal.aborted) {
        console.error(error)
        setFailed(true)
      }
    })
    return () => {
      document.removeEventListener('visibilitychange',hush)
      cancel()
      abort.abort()
      voice.current?.dispose()
      voice.current = null
      scene.current?.dispose()
      scene.current = null
    }
  },[])

  useLayoutEffect(()=>{ if (ready) scene.current?.select(turn,reduced,playing!==null,playing==='answer') },[turn,ready,reduced,playing])
  useEffect(()=>{ if (muted) voice.current?.stop() },[muted])

  function audio() {
    if (getSiteBgmController().isMuted() || document.hidden) return
    return voice.current ??= new BronzeVoice()
  }

  function later(ms: number, fn: ()=>void) {
    const id = window.setTimeout(()=>{
      pending.current.delete(id)
      if (!document.hidden) fn()
    },ms)
    pending.current.add(id)
  }

  function animate(ms: number, update: (t: number)=>void) {
    cancelAnimationFrame(tween.current)
    if (reduced) { update(1); return }
    const since = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1,(now-since)/ms)
      update(soft(t))
      if (t<1) tween.current = requestAnimationFrame(tick)
    }
    tween.current = requestAnimationFrame(tick)
  }

  // Immediate state is also read by simultaneous touches and scheduled notes.
  function change(values: Partial<Turn>) {
    current.current = {...current.current,...values}
    setTurn(current.current)
  }

  function ring(mode: Strike, force=1) {
    const t = current.current
    const delay = reduced || t.act==='tune' ? 0 : LEAD
    const heard = t.heard | mark(mode)
    const compared = t.compared || (t.act==='round' && t.round===1 && heard===3)
    change({struck:mode, when:performance.now()+delay*1000, heard, compared, force})
    strikes.after(delay*1000,'thud',force)
    audio()?.hit(mode,{force,delay,round:t.round,pitches:t.act==='tune' ? filedPair(t.cents) : undefined})
  }

  function bend(value: number) {
    const round = Math.max(0,Math.min(1,value))
    if (round===current.current.round) return
    voice.current?.damp(round)
    change({round,heard:0})
  }

  function compare() {
    cancel()
    markWorldContact()
    audio()?.prepare()
    const from = current.current.round, goal = from<.99 ? 1 : 0
    animate(860,t=>{
      bend(from+(goal-from)*t)
      if (t===1) {
        ring(FACE)
        later(740,()=>ring(SIDE))
      }
    })
  }

  function grindBy(stone: number, travel: number) {
    const t = current.current
    if (t.cents<0 || latch.current || !travel) return
    const cents = grind(t.cents,t.cents ? travel*9 : 7)
    const now = performance.now()
    change({cents,stone,filed:now})
    audio()?.rub(Math.min(1,travel*7))
    voice.current?.retune(filedPair(cents).face)
    if (cents<=0 || now-previousTap.current>510) {
      previousTap.current = now
      ring(FACE,cents<=0 ? .98 : .39)
    }
    latch.current = cents===0
  }

  function stroke() {
    latch.current = false
    const t = current.current.stone
    grindBy(t<.5?.86:.14,.69)
  }

  function tune() {
    cancel()
    latch.current = false
    const { cents } = current.current
    if (cents<=0) { recast(); return }
    markWorldContact()
    let previous = 0
    animate(2180,t=>{
      if (reduced) return grindBy(.33,6)
      if (t>previous) grindBy(.5-.42*Math.cos(10*Math.PI*t),(t-previous)*cents/9)
      previous = t
    })
  }

  function recast() {
    cancel()
    voice.current?.stop()
    change(start('tune'))
    ring(FACE,.69)
  }

  function release() {
    cancel()
    const open = current.current.opened!==null
    change({opened:open ? null : performance.now()})
  }

  function shine(bell: Bell, strike: Strike, force: number, pan: number,follow=false) {
    scene.current?.illuminate(bell.row,strike,force,follow)
    haptic('thud',force)
    audio()?.hit(strike,{pitches:bell,force,pan})
  }

  function sweep(wait=0) {
    cancel()
    if (!wait) markWorldContact()
    audio()?.prepare()
    setPlaying('sweep')
    const lead=scene.current?.walk(wait) ?? 0
    setWalk(lead>0)
    const sequence=lead ? WALK : SWEEP.map((note,i)=>({...note,ms:i*112}))
    sequence.forEach(({bell,strike,ms},i)=>{
      later((lead || wait)+ms,()=>shine(bell,strike,.55-.24*i/64,scene.current?.pan(bell.row) ?? 0))
    })
    later(lead ? lead+END : wait+SWEEP.length*112+440,()=>setPlaying(null))
  }

  function note({key,force}: Note,follow=false) {
    const i = key>>1
    shine(PLAYABLE[i],place(key),force,(i-2)*.17,follow)
  }

  function perform(notes: Note[],wait=0) {
    cancel()
    if (!wait && notes.length) markWorldContact()
    audio()?.prepare()
    take.current.finish()
    const demo=notes===CALL
    setPlaying(demo ? 'call':'answer')
    // Make room for both ends of the keyboard before the first note.
    if (!demo && !reduced && scene.current?.compactKeys) wait=806
    notes.forEach(n=>later(wait+n.ms,()=>note(n)))
    later(wait+notes.at(-1)!.ms+870,()=>{
      setPlaying(null)
      if (!demo) setOffer(true)
    })
  }

  function record(key: number, force: number, released: boolean) {
    const saved=take.current
    note({key,force,ms:0},true)
    const added=saved.append(key,force,performance.now())
    if (added) {
      setRecording(saved.notes)
      setOffer(false)
    }
    if (released) awaitPause()
  }

  // Swiping along the rail is part of playing. Start counting silence
  // after the last finger comes off the glass, never mid-gesture.
  function awaitPause() {
    const saved=take.current
    if (!saved.pending) { setOffer(saved.notes.length>0); return }
    later(1710,()=>{
      const phrase=saved.finish()
      const covered=canvas.current?.closest('[inert],[data-panel-open=true]') ||
        document.querySelector('dialog[open]')
      if (phrase.length>=2 && !covered) perform(phrase)
      else setOffer(true)
    })
  }

  function stop() {
    cancel()
    voice.current?.stop()
    take.current.finish()
    setOffer(take.current.notes.length>0)
  }

  function clear() {
    stop()
    take.current=new Take()
    setRecording([])
    setOffer(false)
  }

  function enter(act: Act) {
    stop()
    audio()?.prepare()
    latch.current = false
    const ticket = visit.current
    const startAct = () => {
      if (ticket!==visit.current) return
      change(start(act))
      if (act==='see') ring(FACE)
      if (act==='tune') later(reduced?0:1040,()=>ring(FACE,.69))
      if (act==='rack') sweep(reduced?0:1590)
      if (act==='play' && !recording.length) perform(CALL,reduced?150:1510)
    }
    const loading = scene.current?.prepare(act)
    if (!loading) return startAct()
    void loading.then(startAct).catch(error=>{
      if (ticket!==visit.current) return
      console.error(error)
      setFailed(true)
    })
  }

  function show() {
    cancel()
    const {act,heard} = current.current
    if (act==='round' && current.current.round<1) return compare()
    if (act==='tune') return tune()
    if (act==='cast') return release()
    ring(heard===1 ? SIDE : FACE)
    if (!heard) later(1340,()=>ring(SIDE))
  }

  function tap(id: Mark,force=.86,released=true) {
    cancel()
    if (id===FACE || id===SIDE) ring(id,force)
    else if (id==='left' || id==='right') compare()
    else if (id==='stone') stroke()
    else if (id==='cast') release()
    else record(Number(id.slice(3)),force,released)
  }

  function touch() {
    cancel()
    audio()?.prepare()
    latch.current = false
  }

  return {
    turn, current, playing, recording, phraseSize:take.current.pending, offer:offer && !playing, walking:walk && playing==='sweep', rackTime:walk ? Math.ceil(END/1000)+3 : 10, ready, failed, reduced, scene, canvas, targets,
    enter, show, tap, touch, awaitPause, bend, grindBy, stroke, ring, recast, stop, sweep, clear,
    replay:()=>perform(recording.length ? recording : CALL),
  }
}

export type Chimes = ReturnType<typeof useChimes>

