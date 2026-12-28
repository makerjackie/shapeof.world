import { useCallback, useEffect, useRef, useState } from 'react'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { decodeShareState, SHARE_STATE_PARAM, withShareState } from '~/lib/share-state'
import { useWorldReducedMotion } from '~/lib/world-motion'
import type { Lang, SceneProps } from './contract'
import { useWords } from './copy'
import { useLab } from './lab'
import { chapters, demonstrate, edit, enter, feedback, initial, prefixFor, publish, restore, WORLD, type Setup, type Stop } from './model'
import { localPicture, type Picture } from './picture'
import { useSonifier, type Cue } from './sound'
import { story } from './story'
import { machineIndex, unitAt } from './pathway'
import { locateOutline, signalOrder, visitOutline, zoomTo } from './signal/order'
import { operatorAt, useWalk, walk } from './walker'
import type { OperatorId } from './evidence/operators'

const publicCover = () => '/assets/posters/' + WORLD + '.webp'
type Move = 'push' | 'replace' | 'restore'

/** Only chapter jumps add history entries. Dragging and demonstrations update in place. */
function useLocation(s: Setup, lang: Lang, local: boolean, summary: string, capture: () => string, open: (s: Setup) => void) {
  const packed = useShareableState({ state: publish(s, lang, local),
    summary:local?'DeepSeek-V4.1-Flash':summary })
  useShareCapture(local ? publicCover : capture)
  const move = useRef<Move>('restore')
  const pending = useRef<string | null>(null)
  const path = useRef(typeof location !== 'undefined' ? location.pathname : '')
  const newest = useRef(open)
  newest.current = open
  useEffect(() => {
    path.current = location.pathname
    const back = () => {
      if (location.pathname !== path.current) return
      move.current = 'restore'
      pending.current = null
      const data = decodeShareState(new URL(location.href).searchParams.get(SHARE_STATE_PARAM))
      newest.current(restore(data, lang))
    }
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [lang])
  useEffect(() => {
    if (move.current === 'restore') return
    const save = () => {
      if (path.current !== location.pathname || move.current === 'restore') return
      try {
        // A chapter jump may arrive before the slider debounce has elapsed.
        // Finish that entry first so Back restores the last visible experiment.
        if (move.current === 'push' && pending.current != null) {
          const previous = withShareState(location.href, pending.current)
          if (previous !== location.href) history.replaceState(history.state, '', previous)
        }
        const url = withShareState(location.href, packed)
        if (url !== location.href) {
          if (move.current === 'push') history.pushState(history.state, '', url)
          else history.replaceState(history.state, '', url)
        }
      } catch { /* The share store still works where history writes are restricted. */ }
      pending.current = null
      move.current = 'replace'
    }
    if (move.current === 'push') { save(); return }
    pending.current = packed
    const timer = window.setTimeout(save, 85)
    window.addEventListener('pagehide', save)
    return () => { clearTimeout(timer); window.removeEventListener('pagehide', save) }
  }, [packed])
  return move
}

export function useSession(lang: Lang) {
  const incoming = useIncomingShareState()
  const [s, assign] = useState<Setup>(() => restore(incoming, lang))
  const [local, setLocal] = useState<Picture | null>(null)
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle')
  const [details, inspect] = useState(false)
  const [topic, setTopic] = useState<OperatorId>()
  const [running, run] = useState(false)
  const paused = useRef<Setup | null>(null)
  const stop = useCallback(() => { run(false) },[])
  const [reset, refresh] = useState(0)
  const history = useRef<Setup[]>([])
  const group = useRef('')
  // Coalesce updates from one pointer gesture only. A second click or a new
  // slider drag must be individually reversible even on the same control.
  const beginGesture = useCallback(()=>{ group.current='' },[])
  const request = useRef(0)
  const w = useWords()
  const reduced = useWorldReducedMotion()
  const { muted, toggle, cues } = useSonifier()
  const lab = useLab(s, lang, local)
  const copy = story(lab, w)
  const captureRef = useRef<(() => string | null) | null>(null)
  const capture = useCallback(() => captureRef.current?.() ?? publicCover(), [])
  const move = useLocation(s, lang, lab.local, copy.summary, capture, next => {
    inspect(false)
    history.current = []
    run(false)
    paused.current = null
    request.current++
    setStatus('idle')
    setLocal(null)
    assign(next)
  })

  const change = (next: Setup, cue: Cue = 'pick', value = .5, key = '', chapter = false) => {
    if(next.tour===3 && (next.depth<3 || next.depth===4&&locateOutline(next.layer,next.signal)<0))next={...next,tour:0}
    if(next.margin && (next.depth!==3 || next.against===-2)) next={...next,margin:false}
    // A manual choice belongs to one specific query position.
    if (next.at==='neurons' && next.pick!==s.pick && next.choice>=0)
      next = {...next,manual:false,choice:-1}
    if (key !== 'walk') {
      run(false)
      paused.current = null
    }
    if (local && !next.image) {
      // Removing a private image drops its in-memory source and any image-dependent undo states.
      setLocal(null)
      request.current++
      setStatus('idle')
      history.current = []
      next = { ...next, crop: 100, patch: -1, marker: 1 }
    } else if (!key || group.current !== key) {
      history.current.push(s)
      if (history.current.length > 60) history.current.shift()
    }
    group.current = key
    move.current = chapter ? 'push' : 'replace'
    assign(next)
    cues.play(cue, value)
  }
  const set = (fields: Partial<Setup>, key = '', value = .5) => change({ ...s, ...fields }, key ? 'edit' : 'pick', value, key)
  const alter = (fields: Partial<Setup>, key = '', value = .5) => {
    const changed = fields.scene == null ? fields : {cut: prefixFor(s, lang, fields.scene), ...fields}
    change(edit(s, changed), key ? 'edit' : 'gather', value, key)
  }
  const go = (to: Stop, fields:Partial<Setup>={}) => {
    inspect(false)
    request.current++
    setStatus('idle')
    const next = { ...enter(s, to), ...fields }
    if (to === 'again' && s.choice < 0) next.choice = lab.drawn.id
    change(next, to === 'tokens' ? 'back' : 'gather', .55, '', chapters[s.at] !== chapters[to] || s.depth!==next.depth ||
      (s.at!==to && (to==='board' || to==='neurons' || to==='flow' || to==='machine')))
  }
  const show = () => {
    inspect(false)
    change(demonstrate(s, lab.next), s.at === 'sample' ? 'draw' : s.at === 'tokens' ? 'pick' : 'gather', lab.next.p)
  }
  const commit = () => change(feedback(s, lab.next), 'gather', lab.next.p)
  const undo = () => {
    run(false)
    paused.current = null
    const past = history.current.pop()
    if (!past) return
    group.current = ''
    move.current = 'replace'
    inspect(false)
    request.current++
    setStatus('idle')
    assign(past)
    cues.play('back')
  }
  const restart = () => {
    run(false)
    paused.current = null
    move.current = 'replace'
    inspect(false)
    request.current++
    setStatus('idle')
    history.current = []
    group.current = ''
    setLocal(null)
    refresh(x => x + 1)
    assign(initial)
    cues.play('back')
  }
  const load = async (file?: File) => {
    const token = ++request.current
    setStatus('loading')
    try {
      const photo = file ? await localPicture(file) : null
      if (token !== request.current) return
      setLocal(photo)
      setStatus('idle')
      // Never retain previous photo objects, even on the undo stack.
      history.current = []
      group.current = ''
      move.current = 'replace'
      assign(prev => edit(prev, { image: true, crop: 100, shown: prev.at === 'crop', focus: false }))
      cues.play('gather')
    } catch {
      if (token === request.current) setStatus('error')
    }
  }
  useEffect(() => () => { request.current++ }, [])
  const guide = () => {
    // Starting the tour is an explicit play gesture. A user can stop at
    // any time and a refresh only restores the position, never playback.
    change({...s,...visitOutline(0),focus:false,outputRow:-1},'gather',.42,'walk')
    run(true)
  }
  const play = () => {
    if (running) {
      paused.current=s
      run(false)
      return
    }
    const first = walk(s,true)
    if (!first) return
    if(s.depth===4&&s.tour)change({...s,shown:true},'gather',.4,'walk')
    else if (paused.current!==s || !walk(s)) change(first,'gather',.4,'walk')
    run(true)
  }
  const advance = useCallback((next:Setup|null)=>{
    if (!next) { run(false); paused.current=null; return }
    move.current = 'replace'
    assign(next)
  },[move])
  useWalk(s,running,advance)
  const onPick: SceneProps['onPick'] = (what, index) => {
    if(lab.depth) {
      const d=lab.depth
      const q=lab.signal
      if(q && (what==='node'||what==='edge')){
        const selected=what==='node'?q.focus.node:q.focus.edge
        if(index===selected)open()
        else if(what==='edge'&&q.net.edges[index])set({...q.pair(index),shown:true})
        else if(what==='node')set({node:index,edge:-1,shown:true})
        return
      }
      if(what==='module' && signalOrder[index]){set(zoomTo(s.layer,signalOrder[index]));return}
      if(what==='layer' && index>=0 && index<40)
        set({layer:index,depth:index===s.layer?2:1,shown:true})
      if(what==='expert'){
        const rank=d.graph.branches.findIndex(b=>b.id===index)
        if(rank>=0) {
          if(s.depth===2 && s.branchRank===rank)open()
          else set({branchRank:rank,depth:2,shown:true})
        }
      }
      if(what==='node' && index>=0 && index<12){
        if(d.graph.comparison && index===s.channel)open()
        else set({channel:index,depth:3,shown:true})
      }
      if(what==='edge' && index>=0 && index<72)set({channel:index%12,outputRow:Math.floor(index/12),depth:3,shown:true})
      if(what==='candidate'){
        const row=d.head.findIndex(c=>c.candidate.id===index)
        if(row>=0)set({depth:3,margin:false,outputRow:row,shown:true})
      }
      if(what==='token' && index>=0 && index<lab.input.ids.length)
        set({pick:index,choice:-1,manual:false,against:-2,ablate:-2,outputRow:-1,depth:details?s.depth:1,shown:true})
      return
    }
    if (what==='module') {
      if (s.at==='machine') {
        if (machineIndex(s)===index) go('board')
        else set({...unitAt(index),part:0,shown:true})
      }
      if (s.at==='board') {
        if (index===lab.partIndex) explain(lab.part.ops[0])
        else set({part:index,shown:true})
      }
      if (s.at==='flow' || lab.scene.explore?.entrance) {
        const point=lab.flow?.points[index]
        if (point) go('neurons',{...operatorAt(point.op), point:index, tiny:point.expert??-1})
      }
      return
    }
    if (what==='node' || what==='edge') {
      const selection = { node:what==='node'?index:-1, edge:what==='edge'?index:-1, gain:1 }
      if (s.at!=='neurons') go('neurons',{...operatorAt('head'), point:11, ...selection})
      else set({...selection,shown:true})
      return
    }
    if (what === 'token') {
      const n = Math.min(index, lab.input.tokens.length - 1)
      if (n < 0) return
      if (s.at === 'context' && n > lab.input.end) { set({ future: false, pick: -1 }); return }
      if (s.at === 'again' && s.shown) { set({ pick: n, focus: true }); return }
      if (s.at !== 'tokens' && s.at !== 'context') {
        change({ ...enter(s,'context'), pick: n, focus: true }, 'pick', .5, '', true)
        return
      }
      set({ pick: n, shown: s.shown || (s.at === 'tokens' && n === lab.input.end), focus: true }, '', (n + 1) / lab.input.tokens.length)
    }
    if (what === 'layer') {
      if (s.at === 'tokens' || s.at === 'again' || s.at==='machine' && s.unit===-1 && s.layer===index) {
        go('board',{ layer:index, unit:-1,part:0 })
      } else if (s.at==='machine') {
        set({ unit:-1,layer:index,part:0,shown:true })
      } else set({ layer: index, focus: true, shown: s.shown || s.at === 'sparse' })
    }
    if (what === 'expert') set({ expert: index, focus: true }, '', index / 383)
    if (what === 'patch') set({ patch: index, marker: 1, focus: true, shown: s.at === 'merge' || s.shown })
    if (what === 'slot' && lab.vision && lab.cell) {
      const marker = lab.vision.types[index] as Setup['marker']
      const row = Math.floor(index / (lab.vision.grid.w + 1)) - 1
      set({ marker, patch: marker === 2 ? row * lab.vision.grid.w + lab.cell.col : s.patch, shown: true })
    }
    if (what === 'position') {
      if (s.at === 'ced') set({ split: Math.max(lab.minPrompt, Math.min(lab.length - 1, index + 1)), shown: true })
      else set({ cursor: index, shown: true })
    }
    if (what === 'candidate') {
      const option = lab.choices.find(x => x.id === index)
      if (option) change({ ...s, choice: index, manual: true, focus: true, shown: s.at === 'sample' }, 'draw', option.p)
    }
  }
  const draw = () => change({ ...s, choice: lab.drawn.id, manual: false, shown: true, focus: true }, 'draw', lab.drawn.p)
  const close = useCallback(() => inspect(false), [])
  const open = () => { run(false); setTopic(undefined); inspect(true); cues.play('pick', .35) }
  const explain = (operator:OperatorId) => { run(false); setTopic(operator); inspect(true); cues.play('pick',.6) }
  return { lab, beginGesture, guide, play, running, stop, topic, explain, setTopic, w, copy, set, alter, go, show, onPick, commit, draw, load, status, details, open, close,
    backToSignal:s.at==='board'&&history.current[history.current.length-1]?.depth===4,
    captureRef: lab.local ? undefined : captureRef, undo, canUndo: history.current.length > 0, restart, toggle, muted, reduced, reset }
}
export type Session = ReturnType<typeof useSession>
