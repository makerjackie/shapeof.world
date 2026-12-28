import { readBoolean, readNumber, readOption, readPattern, type ShareState } from '~/lib/share-state'
import { clamp, type CupId } from './bench'
import { reaction, type ReactionId, type Reaction } from './chemistry/atlas'
import type { CupFrame, Impact, LabFrame, Reagent, SoundEvent } from './frame'
import { cloudFocus } from './glass'
import { lensGeometry, placement, standing, type Viewport } from './layout'
import { freshLens } from './tour'
import { addNames, book } from './reactionWords'

export const ids: ReactionId[] = ['lime','copper','iron','silver','neutral','plate','chalk','oxygen']
type Entry = { at: number; x: number }
type Stir = { at: number; effort: number; after: number }
type Sample = { stock: number; time: number; log: Entry[]; stirs: Stir[]; aim: number; dye: boolean }
type Flight = { at: number; duration: number; x: number }
const empty = (): Sample => ({ stock: 8, time: 0, log: [], stirs: [], aim: .09, dye: true })

// A moving drop is never counted in a measurement or a frozen comparison.
export class Reactor {
  reactionId: ReactionId
  state = { lens: freshLens('snow'), paused: false, slow: false, cup: 'A' as CupId }
  reduced = false
  message = null
  panel: 'reactions' | 'facts' | null = null
  notify: () => void = () => {}
  sound: (e: SoundEvent) => void = () => {}
  A = empty()
  B: Sample | null = null
  flight: Flight | null = null
  /** As in Runner: the scene gives the hand its travel time and the stream its rhythm. */
  travel = 0
  beat = .413
  reach = 0
  pour: { from: number; until: number } | null = null
  private held = false
  private rest = 0
  private queue = 0
  private batch = false
  get demonstrating() { return this.busy && this.batch }
  private next = 0
  private refresh = 0
  constructor(id: ReactionId) { this.reactionId = id }
  get frozen() { return this.state.cup === 'B' }
  get current() { return this.frozen && this.B ? this.B : this.A }
  get doses() { return this.current.log.length }
  get reading() { return reaction(this.reactionId, this.doses, this.current.stock) }
  get busy() { return !!this.flight || this.queue > 0 }
  get flowing() { return this.queue === Infinity }
  get quiet() {
    return !this.busy && !this.held && !this.reach && this.A.time - Math.max(this.A.log.at(-1)?.at ?? -Infinity,
      this.A.stirs.at(-1)?.at ?? -Infinity) > 26
  }
  get goal() {
    const {stock:s,id,doses} = this.reading
    return id==='oxygen' ? 8 : id==='iron' ? s*3 :
      id==='chalk' || id==='copper' || id==='lime' && doses>=s ? s*2 : s
  }
  get shown() { return !this.busy && this.doses >= Math.min(24, this.goal) }
  private cancel() {
    this.flight = null; this.queue = 0; this.next = 0; this.batch = false
    if (this.pour) this.pour.until = Math.min(this.pour.until, this.A.time)
  }
  grab(id: string | null) { this.held = !!id && !this.frozen; this.notify() }
  tip() { this.drop() }
  private cue(kind: SoundEvent['kind'], intensity = .52) {
    this.sound({kind,intensity,pan:this.A.aim*1.9})
  }
  toggle(tab: Reactor['panel']) {
    this.panel = tab === this.panel ? null : tab
    this.notify()
  }
  select(id: CupId) {
    if (id==='B' && !this.B || this.state.lens.open) return
    this.cancel()
    this.state.cup = id
    this.notify()
  }
  snapshot() {
    this.cancel()
    this.B = this.B ? null : { ...this.A, log:this.A.log.slice(), stirs:this.A.stirs.slice() }
    this.state.cup = 'A'
    this.cue('glass')
    this.notify()
  }
  reset() {
    this.cancel()
    this.A = { ...empty(), stock:this.A.stock }
    this.state = { ...this.state, cup:'A', paused:false, lens:freshLens('snow') }
    this.notify()
  }
  amount(n: number, stock = this.A.stock) {
    if (this.frozen || this.state.lens.open) return
    this.cancel()
    const reading = reaction(this.reactionId,n,stock)
    this.A.stock = reading.stock
    const log = this.A.log.slice(0,reading.doses)
    while (log.length < reading.doses) log.push({ at:(log.at(-1)?.at ?? -.413)+.413, x:this.A.aim })
    this.A.log = log
    this.A.time = log.length ? log.at(-1)!.at+1.24 : 0
    this.A.stirs = []
    this.notify()
  }
  undo() {
    if (this.frozen || this.state.lens.open) return
    this.pour = null
    if (this.busy) this.cancel()
    else if (this.A.stirs.at(-1)?.after === this.doses) this.A.stirs.pop()
    else if (this.doses) {
      this.A.log.pop()
      this.A.time = Math.max(this.A.stirs.at(-1)?.at ?? 0, (this.A.log.at(-1)?.at ?? -1.24)+1.24)
    }
    this.notify()
  }
  aim(x: number) { this.A.aim = clamp(x,-.32,.32) }
  private launch() {
    if (!this.queue || this.flight || this.A.time < this.next) return
    if (this.doses >= 24) { this.queue=0; return }
    this.queue--
    const lead = this.reduced ? 0 : this.travel*(1-this.reach), now = this.A.time
    this.flight = { at:now+lead, duration:this.reduced ? .05 : .27, x:this.A.aim }
    this.next = now+lead+(this.reduced ? .15 : this.beat)
    const until = this.next+.04
    if (this.pour && this.pour.until >= now) this.pour.until = until
    else this.pour = { from:now+lead, until }
    this.rest = .45
  }
  private schedule(count: number) {
    if (this.frozen || this.state.lens.open || this.doses >= 24) return
    if (!this.busy) this.batch = count>1
    this.queue = count===Infinity ? Infinity : Math.min(24-this.doses-Number(!!this.flight),this.queue+count)
    this.state.paused = false
    this.launch()
    this.notify()
  }
  drop() { this.schedule(1) }
  startFlow() { this.schedule(Infinity) }
  stopFlow() { if (this.flowing) { this.queue=0; this.notify() } }
  show() {
    if (this.frozen) return this.select('A')
    if (this.state.lens.open) return this.zoom(false)
    if (this.busy) return this.pause()
    if (this.shown) return this.reset()
    this.schedule(Math.max(1,this.goal-this.doses))
  }
  edit(e: { type:'stir'; cup:CupId; effort?:number }) {
    if (this.frozen || this.state.lens.open) return
    this.A.stirs.push({at:this.A.time, effort:e.effort ?? 1, after:this.doses})
    if (this.A.stirs.length>48) this.A.stirs.shift()
    this.cue('stir', e.effort)
    this.notify()
  }
  pause() {
    if (this.state.lens.open) return this.playFilm()
    this.state.paused = !this.state.paused
    this.notify()
  }
  zoom(open:boolean) {
    if (open && !this.doses) return
    this.panel = null
    const l = this.state.lens
    if (open) { l.progress = this.reduced ? 1 : 0; l.time=0 }
    l.open=open
    l.playing=open && !this.reduced
    if (this.reduced) l.zoom=+open
    this.cue('zoom')
    this.notify()
  }
  playFilm() {
    const l=this.state.lens
    if (l.progress>=1) l.progress=0
    l.playing=!l.playing
    this.notify()
  }
  seek(t:number) {
    const l=this.state.lens
    l.playing=false
    l.progress=clamp(t)
    this.notify()
  }
  tick(dt:number) {
    const {lens,paused,slow}=this.state
    let update=false
    if (lens.open || lens.zoom) {
      lens.zoom = this.reduced ? +lens.open : clamp(lens.zoom + (lens.open ? 1 : -1)*dt/.78)
      if (lens.open && lens.playing && lens.zoom===1) {
        lens.time += dt
        lens.progress = clamp(lens.progress + dt/5.6)
        if (lens.progress===1) { lens.playing=false; update=true }
      }
    } else if (!paused) {
      this.A.time += dt*(slow ? .25 : 1)
      const f=this.flight
      if (f && this.A.time >= f.at+f.duration) {
        const before=this.reading
        this.A.log.push({at:f.at+f.duration, x:f.x})
        this.flight=null
        const after=this.reading
        this.cue(after.id==='lime' ? 'bubble' : 'pour', .65)
        if (after.gas>before.gas) this.cue('bubble',.47)
        if (this.doses===24) this.queue=0
        update=true
      }
      this.launch()
    }
    const hold = this.busy && !paused || this.held
    if (!hold) this.rest = Math.max(0, this.rest-dt)
    const step = this.travel > 0 && !this.reduced ? dt/this.travel : 1
    this.reach = clamp(this.reach + (hold || this.rest > 0 ? step : -step*.8))
    this.refresh+=dt
    if (update || this.refresh >= (lens.open ? .06 : .36) && (lens.playing || (!lens.open && !paused && !this.quiet))) {
      this.refresh=0
      this.notify()
    }
  }
  frame(view:Viewport):LabFrame {
    const active=this.vessel(view,this.state.cup), id=this.reactionId, t=this.A.time
    const tint=id==='plate' ? '#3f97d8' : null
    const bottles=id==='lime' || this.frozen ? [] : standing(view,active,[{
      id:'add', name:addNames[id][view.locale], formula:book[id].add, amber:id==='oxygen', tint, reach:this.reach,
    }])
    const pour=id!=='lime' && this.pour && t>=this.pour.from ?
      { head:t-this.pour.from, tail:t-this.pour.until, seconds:.27, tint } : null
    return { ...view,bottles,pour,cups:[active],active,paused:this.state.paused,reduced:this.reduced,lens:lensGeometry(view,this.state.lens) }
  }
  private vessel(view:Viewport, id:CupId):CupFrame {
    const sample=id==='B' && this.B ? this.B : this.A
    const { log,time,stock,dye }=sample
    const active=id==='A' && !this.frozen
    const f=active ? this.flight : null
    const x=f?.x ?? sample.aim
    const { cx,bottom,width,height }=placement(view)
    const key=this.reactionId
    const neutral=key==='neutral', air=key==='lime'
    const reagent: Reagent = neutral || key==='iron' || key==='copper' ? 'base' : key==='chalk' ? 'acid' : 'salt'
    const color=(r:Reaction)=>neutral && !dye ? null : r.color
    let gas=0, r=reaction(key,0,stock)
    const impacts:Impact[]=log.map((entry,i)=>{
      const prev=r, age=Math.max(0,time-entry.at)
      r=reaction(key,i+1,stock)
      const released=r.gas-prev.gas
      gas+=released*Math.exp(-age/4)
      return { id:i+1,age,x:entry.x,reagent,ml:air ? 0 : 1,solid:r.solid-prev.solid,gas:released,
        before:color(prev),after:color(r) }
    })
    const volume=air ? 60 : 60+log.length
    const surface=bottom-width*(.07+volume/100)
    const tip={x:cx+x*width,y:bottom-height-.2*width}
    const ages=sample.stirs.slice(-8).reverse().map(s=>time-s.at)
    const stirAge=ages[0] ?? Infinity
    const cup:CupFrame={
      id,active,frozen:id==='B',cx,bottom,width,height,tip,tilt:.42,surface,focus:{x:cx,y:surface+width*.22},
      aim:x,fall:f ? clamp((time-f.at)/f.duration) : null,experiment:neutral ? 'ph' :
        key==='oxygen' || key==='chalk' ? 'gas' : 'snow',reagent,seed:1751,time,capacity:100,volume,
      solid:r.solid,gas,escaped:Math.max(0,r.gas-gas),ph:r.ph,ions:{Ca:0,CO3:0,Na:0,Cl:0,C:0,H:0,OH:0},
      acetic:0,acetate:0,color:color(r),impacts,reaction:r,stirAge,stirAges:ages,
      stir:(sample.stirs.at(-1)?.effort ?? 0)*Math.exp(-stirAge/2.2),
    }
    if (!neutral) cup.focus=cloudFocus(cup)
    return cup
  }
  share():ShareState {
    const {lens,paused,slow}=this.state
    const data:ShareState={rx:this.reactionId,n:this.A.log.length,stock:this.A.stock}
    const pack=(s:Sample,p:string)=>{
      if (!s.dye) data[p+'off']=1
      data[p+'x']=+s.aim.toFixed(3)
      if (!s.log.length) return
      data[p+'age']=+Math.min(90,s.time-s.log.at(-1)!.at).toFixed(2)
      // Two base-36 digits per impact, offsets at 0.01 cup and times at 0.1 s.
      const seq=(n:number)=>clamp(Math.round(n),0,1295).toString(36).padStart(2,'0')
      data[p+'path']=s.log.map(e=>seq(100+100*e.x)).join('')
      data[p+'gaps']=s.log.map((e,i)=>seq(i ? 10*(e.at-s.log[i-1].at) : 0)).join('')
    }
    pack(this.A,'')
    if (this.B) { data.b=this.B.log.length; data.bs=this.B.stock; pack(this.B,'b') }
    if (this.frozen) data.side='B'
    if (paused) data.hold=1
    if (slow) data.slow=1
    if (lens.open) { data.micro=1; data.p=+lens.progress.toFixed(3); if(lens.playing)data.play=1 }
    return data
  }
}

export function reactorFrom(params: Record<string, string>) {
  const id = readOption<ReactionId | ''>(params, 'rx', ids, '')
  if (!id) return null
  const lab = new Reactor(id)
  const count = (key: string, fallback: number) => readNumber(params, key, fallback, { min: 0, max: 24 })

  function read(doses: number, stock: string, prefix: string) {
    const s = empty()
    const rx = reaction(lab.reactionId, doses, readNumber(params, stock, 8))
    s.stock = rx.stock
    s.dye = !readBoolean(params, prefix + 'off', false)
    s.aim = readNumber(params, prefix + 'x', .09, { min: -.32, max: .32 })
    // A drop occupies exactly two base-36 digits. Never use a partial pair.
    const pairs = (key: string) => readPattern(params, prefix + key, /^(?:[0-9a-z]{2}){1,24}$/, '')
    const gaps = pairs('gaps'), path = pairs('path')
    const unpack = (source: string, i: number, fallback: number) =>
      source.length >= 2 * (i + 1) ? parseInt(source.slice(i * 2, i * 2 + 2), 36) : fallback
    for (let i = 0; i < rx.doses; i++) {
      if (i) s.time += clamp(unpack(gaps, i, 4) / 10, .1, 129.5)
      s.log.push({ at: s.time, x: clamp((unpack(path, i, 100 + 100 * s.aim) - 100) / 100, -.32, .32) })
    }
    s.time += readNumber(params, prefix + 'age', 1.24, { min: 0, max: 90 })
    return s
  }
  lab.A = read(count('n', 0), 'stock', '')
  const paired = count('b', NaN)
  if (Number.isFinite(paired)) lab.B = read(paired, 'bs', 'b')
  lab.state.cup = lab.B ? readOption<CupId>(params, 'side', ['A', 'B'], 'A') : 'A'
  lab.state.paused = readBoolean(params, 'hold', false)
  lab.state.slow = readBoolean(params, 'slow', false)
  if (lab.doses && readBoolean(params, 'micro', false)) Object.assign(lab.state.lens, {
    open: true, zoom: 1, playing: readBoolean(params, 'play', false),
    progress: readNumber(params, 'p', .65, { min: 0, max: 1 }),
  })
  return lab
}
