import { useEffect, useState } from 'react'
import { useSiteBgm } from '~/lib/site-bgm'
import { isWorldPaused, isWorldAudioMuted } from '~/lib/world-playback'
import { bound } from './model'
import type { Journey } from './journey'
import type { Frame, P } from './plan'
import { has } from './tour'
import { footfall, stride } from './walk'
import { strollAt } from './campus/gardenLoop'
import { carPose, instrument } from './campus/drive'

const idles=()=>{}
type Stream={gain:GainNode;pan:StereoPannerNode;pitch:AudioParam;band?:BiquadFilterNode}

/** Procedural foley only. Model time controls events, never the pitch of an alert or lift bell. */
class Acoustics{
  readonly ctx:AudioContext
  private readonly room:GainNode
  private readonly output:GainNode
  private readonly screen:BiquadFilterNode
  private readonly echo:GainNode
  private readonly noise:AudioBuffer
  private readonly voices=new Map<string,Stream>()
  private readonly grains=new Map<string,AudioBuffer>()
  private readonly goals=new WeakMap<AudioParam,number>()
  private seed=861493
  private last=-1
  private view=''
  private driven=0
  private lastFoot=-1
  private person=0
  private lifted=0
  private pumping=false
  private door=0
  private drip=0
  private bubble=0
  private splatter=0
  private slice=0
  constructor(readonly j:Journey){
    const c=this.ctx=new AudioContext({latencyHint:'interactive'})
    this.room=c.createGain()
    this.screen=c.createBiquadFilter()
    this.screen.type='lowpass'
    this.screen.Q.value=.28
    this.output=c.createGain()
    this.output.gain.value=.00001
    const limiter=c.createDynamicsCompressor()
    Object.assign(limiter.threshold,{value:-14})
    limiter.knee.value=12;limiter.ratio.value=5;limiter.attack.value=.004;limiter.release.value=.16
    this.room.connect(this.screen).connect(limiter).connect(this.output).connect(c.destination)
    this.echo=c.createGain()
    this.echo.gain.value=.075
    const reverb=c.createConvolver()
    const size=matchMedia('(pointer: coarse)').matches?.96:1.57
    const impulse=c.createBuffer(2,Math.floor(c.sampleRate*size),c.sampleRate)
    for(let ch=0;ch<2;ch++){
      const out=impulse.getChannelData(ch)
      let low=0
      for(let n=0;n<out.length;n++){
        const sec=n/c.sampleRate
        low=low*.64+this.white()*.36
        out[n]=sec>.019?low*Math.exp(-sec*5.1):0
      }
      for(const ms of [24,43,78,119,187])out[Math.round((ms+.6*ch)*c.sampleRate/1000)]+=.5
    }
    reverb.buffer=impulse
    this.room.connect(reverb).connect(this.echo).connect(this.screen)
    const noise=this.noise=c.createBuffer(1,Math.round(c.sampleRate*2.72),c.sampleRate)
    const a=noise.getChannelData(0)
    for(let i=0;i<a.length;i++)a[i]=this.white()
  }
  private random(){
    this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0
    return this.seed/4294967296
  }
  private white(){return this.random()*2-1}
  private approach(p:AudioParam,value:number,decay=.065){
    if(this.goals.get(p)===value)return
    this.goals.set(p,value)
    p.setTargetAtTime(value,this.ctx.currentTime,decay)
  }
  resume(){
    if(this.ctx.state==='closed')return
    void this.ctx.resume().catch(idles)
    this.approach(this.output.gain,this.j.paused?.00001:.78,.034)
  }
  silence(){
    if(this.ctx.state==='closed')return
    this.approach(this.output.gain,.00001,.008)
    void this.ctx.suspend().catch(idles)
  }
  destroy(){
    this.voices.clear();this.grains.clear()
    void this.ctx.close().catch(idles)
  }
  private stream(id:string,frequency:number,amount:number,pan=0,shape:'sine'|'triangle'|'noise'='noise',q=.66) {
    let v=this.voices.get(id)
    const c=this.ctx
    if(!v) {
      if(amount<.00016)return
      const gain=c.createGain(),p=c.createStereoPanner()
      gain.gain.value=0;gain.connect(p).connect(this.room)
      if(shape==='noise'){
        const s=c.createBufferSource()
        s.buffer=this.noise;s.loop=true
        s.playbackRate.value=.86+this.random()*.27
        const band=c.createBiquadFilter()
        band.type='bandpass';band.Q.value=q;band.frequency.value=frequency
        s.connect(band).connect(gain)
        s.start(0,this.random()*2)
        v={pitch:band.frequency,gain,pan:p,band}
      }else{
        const s=c.createOscillator()
        s.type=shape;s.frequency.value=frequency;s.connect(gain);s.start()
        v={pitch:s.frequency,gain,pan:p}
      }
      this.voices.set(id,v)
    }
    this.approach(v.pitch,frequency)
    this.approach(v.gain.gain,amount)
    this.approach(v.pan.pan,pan,.085)
  }
  // Very short original impulse textures. Use the audio clock for the
  // fine timing inside a burst, even on a 30 Hz display. Variable speed
  // and position keep individual strikes distinct from the noise bed.
  private grain(kind:'glass'|'paving'|'gulp'|'splash',level:number,pan:number,delay=0){
    if(level<.001)return
    const c=this.ctx
    let clip=this.grains.get(kind)
    if(!clip){
      const sr=24000
      clip=c.createBuffer(1,Math.ceil(.17*sr),sr)
      const data=clip.getChannelData(0),turn=Math.PI*2
      let slow=0,prev=0
      for(let i=0;i<data.length;i++){
        const t=i/sr,x=t*turn,r=this.white()
        slow=.75*slow+r*.25
        const edge=1-Math.exp(-t*3400),tail=Math.min(1,(data.length-i)/180)
        if(kind==='glass'){
          // Light strike, a short high ring, then a lower pane response.
          data[i]=edge*tail*(r*.49*Math.exp(-t*508)+Math.sin(x*2863)*.27*Math.exp(-t*210)
            +Math.sin(x*991)*.38*Math.exp(-t*116)+Math.sin(x*373)*.32*Math.exp(-t*78))
        }else if(kind==='paving'){
          data[i]=edge*tail*(r*.34*Math.exp(-410*t)+slow*1.34*Math.exp(-107*t)
            +Math.sin(x*(920+4520*t))*.24*Math.exp(-152*t))
        }else if(kind==='splash'){
          data[i]=edge*tail*((r-prev)*.25*Math.exp(-284*t)+slow*1.27*Math.exp(-83*t)
            +Math.sin(x*(1460+6200*t))*.28*Math.exp(-91*t))
        }else{
          const mouth=(1-Math.exp(-t*530))*Math.exp(-t*46)
          const second=Math.max(0,t-.021)
          data[i]=tail*(mouth*(.66*Math.sin(x*(352+816*t))+.44*slow)
            +.23*(1-Math.exp(-second*800))*Math.exp(-second*74)*Math.sin(turn*second*(704+2577*second)))
        }
        prev=r
      }
      this.grains.set(kind,clip)
    }
    const source=c.createBufferSource(),volume=c.createGain(),stereo=c.createStereoPanner()
    source.buffer=clip
    source.playbackRate.value=(kind==='glass'?.86:kind==='gulp'?.61:.59)+this.random()*(kind==='glass'?.31:kind==='gulp'?1.31:1.04)
    stereo.pan.value=bound(pan,-1,1)
    volume.gain.value=level*(.54+.76*this.random())
    source.connect(volume).connect(stereo).connect(this.room)
    source.start(c.currentTime+delay)
    source.onended=()=>{source.disconnect();volume.disconnect();stereo.disconnect()}
  }
  private impact(freq:number,end:number,level:number,duration:number,delay=0,pan=0,noise=0) {
    const c=this.ctx
    const at=c.currentTime+delay,finish=at+duration
    const gain=c.createGain(),stereo=c.createStereoPanner()
    stereo.pan.value=pan
    gain.connect(stereo).connect(this.room)
    let source:AudioScheduledSourceNode
    if(noise){
      const n=c.createBufferSource(),filter=c.createBiquadFilter()
      n.buffer=this.noise;n.loop=true
      filter.type='bandpass';filter.Q.value=noise
      filter.frequency.setValueAtTime(freq,at)
      filter.frequency.exponentialRampToValueAtTime(end,finish)
      n.connect(filter).connect(gain);source=n
      n.start(at,this.random()*2.25)
    }else{
      const tone=c.createOscillator()
      tone.frequency.setValueAtTime(freq,at);tone.frequency.exponentialRampToValueAtTime(end,finish)
      tone.connect(gain);source=tone;tone.start(at)
    }
    gain.gain.setValueAtTime(.00001,at)
    gain.gain.exponentialRampToValueAtTime(Math.max(.0001,level),at+Math.min(.006,duration*.14))
    gain.gain.exponentialRampToValueAtTime(.00001,finish)
    source.stop(finish+.009)
    source.onended=()=>{source.disconnect();gain.disconnect();stereo.disconnect()}
  }
  effect=(name:string)=>{
    if(!this.j.sound||document.hidden||isWorldPaused()||isWorldAudioMuted())return
    const tone=this.impact.bind(this)
    const click=(t:number,s:number)=>{
      tone(2270,780,.29*s,.074,t,.09,1.5)
      tone(617,320,.091*s,.048,t+.006,.1)
      tone(3840,2250,.17*s,.049,t+.023,.05,.83)
    }
    switch(name){
      case 'chime':
        tone(825,823,.087,1.26,0)
        tone(1663,1660,.016,.64,.004)
        tone(622,619,.092,1.18,.34)
        tone(1254,1248,.017,.51,.347)
        break
      case 'arrive':
        tone(988,985,.105,1.59)
        tone(1989,1985,.023,.70,.003)
        tone(2760,2755,.012,.42,.005)
        break
      case 'press':click(0,.92);tone(740,739,.057,.27,.03);break
      case 'breaker':
        tone(170,54,.16,.42)
        tone(1240,116,.36,.29,.009,.07,.6)
        click(.029,1.1);break
      case 'flush':
        // The button and initial surge are momentary. The bowl and
        // refill continue only while the model has moving water.
        click(0,.83)
        tone(2280,530,.19,.62,.024,-.12,.69)
        tone(726,192,.29,1.15,.095,-.14,.86)
        break
      case 'drain':
        tone(1330,631,.18,.24,0,.05,1.8)
        tone(354,169,.11,.27,.1,.07)
        break
      case 'shoe':{
        const heel=.91+this.random()*.18
        const side=this.lastFoot%2===0?-.14:.14
        tone(157*heel,63,.055,.115,0,side)
        tone(477*heel,183,.11,.135,.005,side,.78)
        tone(2014,891,.046,.127,.042,side,.52)
        break
      }
      case 'charger':
        tone(858,206,.22,.128,0,.15,.69)
        click(.058,.72);tone(1223,1220,.027,.116,.29,.09)
        break
      case 'wheel':
        for(const t of [0,.122]){tone(136,48,.12,.21,t);tone(790,291,.15,.26,t,-.16,.9)}
        break
      case 'door':
        tone(380,84,.23,.62,0,-.13,.77);tone(194,63,.094,.27,.012)
        click(.045,.6)
        break
      case 'board':tone(215,164,.043,.27);tone(1412,310,.1,.81,.02,.04,.95);break
      default: click(0,.88)
    }
  }
  private distance(v:Frame,target:P,r:number){
    const [x,y,z]=target, [u,b,w]=v.target, [a,c,d]=v.camera
    // The foreground is heard from the point of interest, with gradual rolloff when orbiting out.
    const h=Math.hypot(x-u,y-b,z-w)
    const eye=Math.hypot(x-a,y-c,z-d)
    const level=.14+.86/(1+Math.pow((h*.75+eye*.25)/(r+.13*v.distance),1.45))
    const pan=bound(((d-w)*(x-u)-(a-u)*(z-w))/Math.max(1,Math.hypot(d-w,a-u)*Math.max(r,h)),-1,1)*.63
    return {level,pan}
  }
  update=(v:Frame)=>{
    if(this.ctx.state==='closed')return
    if(v.paused||!this.j.sound||document.hidden){
      this.approach(this.output.gain,.00001,.016);this.last=-1;return
    }
    if(this.last>=0&&this.ctx.currentTime-this.last<.029)return
    const elapsed=this.last<0?0:this.ctx.currentTime-this.last
    this.last=this.ctx.currentTime
    this.approach(this.output.gain,.78,.036)
    const {j}=this,p=j.layout.p,clock=this.ctx.currentTime
    const garage=v.place==='garage'||v.place==='drive'&&v.drive>.26
    const indoors=v.place==='flat'||v.place==='core'
    const wet=has(v.focus,'drain','trap','mixer','heater','bath')
    const inWall=has(v.focus,'socket','main','meterPower','media','ont','switch','livingPort','roomPort','bedPort','gauge','fibreDetail','ethernetDetail')
    const travel=j.ridingNow?j.riding!.leg.line:undefined
    const inPipe=!!travel&&has(travel.kind,'fresh','hot','waste')
    const yard=v.place==='site'
    this.approach(this.echo.gain,garage?.59:v.place==='core'?.42:wet?.28:inWall?.058:indoors?.13:.047,.2)
    this.approach(this.screen.frequency,inWall?1480:inPipe?2450:garage?4930:wet?6880:indoors?8700:12200,.135)
    const wind=.92+.09*Math.sin(clock*1.3)+.033*Math.cos(clock*.5)
    this.stream('air',228,wind*(yard?.038:indoors?.009:garage?.021:.019))
    this.stream('leaves',1870,wind*(yard?.011:.0012),-.36)
    const house=this.distance(v,p.ac,4.1)
    this.stream('cooling',361,v.powered.ac?.037*house.level:0,house.pan)
    const dryer=this.distance(v,p.dryer,1.64)
    const blowing=v.powered.hair?dryer.level:0
    this.stream('dryer fan',447+7*Math.sin(clock*2.55),.026*blowing,dryer.pan,'triangle')
    this.stream('dryer nozzle',1840+57*Math.cos(clock*3.7),.109*blowing,dryer.pan)
    const laundry=this.distance(v,p.washer,2.24)
    const cycle=v.powered.washer?laundry.level:0
    this.stream('washer drum',116+4*Math.cos(v.time*3.4),.022*cycle,laundry.pan,'triangle')
    this.stream('laundry',354,.067*cycle*(.54+.46*Math.cos(v.time*3.4)),laundry.pan)
    const condenser=this.distance(v,p.outdoor,1.35)
    const heat=v.powered.ac?condenser.level:0
    this.stream('condenser fan',582+13*wind,.061*heat,condenser.pan)
    this.stream('compressor',104.8,.016*heat,condenser.pan,'triangle')
    const motor=this.distance(v,p.transformer,3.5)
    const machine=(v.focus==='transformer'||v.focus==='plant'?1:garage?.65:.2)*motor.level
    this.stream('core',100,v.grid?.027*machine:0,motor.pan,'sine')
    this.stream('core2',200.21,v.grid?.009*machine:0,motor.pan,'triangle')
    // The utility transformer goes quiet. The operating engine has its own
    // source and slower rough pulses from the adjacent compartment.
    const engine=this.distance(v,p.genset,4.2)
    const running=v.backup?engine.level*(garage?1:yard?.37:.13):0
    const idle=1+.011*Math.sin(clock*5.6)+.003*Math.cos(clock*21)
    this.stream('generator engine',73*idle,.043*running,engine.pan,'triangle')
    this.stream('generator case',183*idle,.106*running*(.88+.12*Math.sin(clock*29)),engine.pan,'noise',2.1)
    this.stream('fans',135,garage&&v.fan?.046:0,-.18)
    this.stream('fan blade',132+Math.sin(clock*.87)*3,garage&&v.fan?.0046:0,-.1,'sine')
    const sump=this.distance(v,p.sump,6)
    const pumping=v.pumpLps===undefined?Number(v.pumping):Math.sqrt(v.pumpLps/10)
    this.stream('sump',92,.067*pumping*sump.level,sump.pan,'triangle')
    this.stream('pump water',451,.105*pumping*sump.level,sump.pan)
    const pump=this.distance(v,p.pump,5)
    const booster=j.boosterRunning?pump.level:0
    this.stream('booster',88.9,.029*booster,pump.pan,'triangle')
    this.stream('impeller',287+wind*27,.067*booster,pump.pan,'noise',2.4)
    const head=this.distance(v,p.sprinkler,2.5)
    const spraying=j.spraying?head.level*(garage?1:.19):0
    this.stream('sprinkler',4130,.14*spraying,head.pan)
    this.stream('spray on floor',997,.072*spraying*wind,head.pan)
    const raising=v.gateSignal>0&&v.gateSignal<1&&j.playing
    this.stream('barrier',314+65*Math.sin(v.gateSignal*Math.PI),raising?.037:0,.21,'triangle')
    // A short band-limited test pulse follows the visible, slowed cone.
    const pulse=v.focus==='pa'&&j.broadcasting?Math.max(0,Math.sin(v.time*1.72*2*Math.PI)):0
    this.stream('speaker',822,.071*pulse,.12,'noise',4.5)
    const rain=Math.sqrt(bound(v.rain/145))
    const pane=this.distance(v,[.3,v.y+1.42,4.46],3.76)
    const atGlass=v.place==='flat'?rain*pane.level:0
    const outside=rain*(garage?.2:indoors?.26:1)
    const gust=wind*(.87+.093*Math.sin(2.7*clock)+.056*Math.cos(8.91*clock))
    const splash=1940+Math.sin(clock*.78)*280
    this.stream('rain',splash,.081*outside*gust,-.15)
    this.stream('drops',4770,.02*outside*gust,.4)
    const surge=Math.sqrt(bound((v.rampLps??0)/65))*(v.focus==='ramp'?.12:v.focus==='sumpWide'?.073:.016)
    this.stream('street',424,.126*outside*gust+surge,.2)
    this.stream('window rain',1130,.085*atGlass*gust,pane.pan,'noise',1.66)
    if(rain>.002&&clock>this.drip){
      this.drip=clock+(.026+this.random()*.064)/Math.max(.18,outside+atGlass)
      const side=this.white()*.77
      this.grain('paving',outside*.095,side)
      this.grain('paving',outside*.043,-side,.01+this.random()*.06)
      if(atGlass>.003){
        this.grain('glass',atGlass*.112,pane.pan+this.white()*.37)
        if(this.random()<.43)this.grain('glass',atGlass*.072,pane.pan+this.white()*.36,.012+this.random()*.071)
      }
    }
    const shower=this.distance(v,p.shower,wet?4.2:2.5)
    const basin=this.distance(v,p.basin,2.1),sink=this.distance(v,p.sink,2.5),bath=this.distance(v,p.tub,3.3)
    const amount=bound(v.flows.shower/10)
    const rinse=shower.level*amount
    const faucet=bound((v.flows.tub*bath.level+v.flows.sink*sink.level+v.flows.basin*basin.level+v.flows.washer*.25)/14)
    const blocked=j.o.clog
    const flush=this.distance(v,p.toilet,3.8)
    const bowl=bound(j.d.flush/1.4)*flush.level
    const fill=bound(v.flows.toilet/7)*flush.level
    this.stream('cistern',2800,.063*fill,flush.pan,'noise',1.47)
    this.stream('bowl',226+bound(j.d.flush/6)*411,.22*bowl,flush.pan,'noise',.78)
    const faucetPan=v.flows.tub?bath.pan:v.flows.basin?basin.pan:sink.pan
    const trapView=has(v.focus,'trap','drain','branch','stack')||travel?.kind==='waste'
    const spray=rinse*(trapView?.44:1)
    this.stream('water spray',3830,.087*spray,shower.pan)
    this.stream('water fall',1070,.076*spray*wind,shower.pan)
    this.stream('faucet',1840,.092*faucet,faucetPan)
    const falling=bound(spray*.87+faucet)
    if(clock>this.splatter&&falling>.055){
      this.splatter=clock+(.022+.035*this.random())/Math.max(.2,falling)
      const pan=(faucet>spray?faucetPan:shower.pan)+this.white()*.18
      this.grain('splash',.108*falling,pan)
      this.grain('splash',.061*falling,pan+this.white()*.151,.011+.027*this.random())
    }
    const drain=this.distance(v,p.trap,wet?4:2.5)
    const waste=travel?.kind==='waste'
    const insideFlow=inPipe?j.playing?1:.12:0
    const swirl=bound(v.drainLps*.64*bath.level+(amount*.74+(j.d.pond>.01?.31:0))*(1-blocked)*drain.level+(waste?insideFlow*.65:0))
    const current=swirl*(.77+.137*Math.sin(15.9*clock)+.106*Math.sin(5.12*clock+.78)+.081*Math.sin(33.1*clock+.39))
    this.stream('turbulence',389+105*Math.sin(clock*2.83),current*.206*wind,drain.pan)
    this.stream('pipes',inPipe?810:523,.077*insideFlow+.033*rinse+.027*faucet,-.05)
    this.stream('water in wall',1840,.046*insideFlow,.32)
    if(clock>this.bubble&&(swirl>.075||faucet>.1||bowl>.012)){
      this.bubble=clock+(.041+this.random()*.127)/Math.max(.36,swirl+.59*faucet+bowl)
      const level=.129*swirl+.046*faucet+.171*bowl
      const pan=bowl>swirl?flush.pan:v.drainLps>0?bath.pan:faucet>swirl?faucetPan:drain.pan
      this.grain('gulp',level,pan)
      if(this.random()<.52)this.grain('gulp',level*.72,pan+.04,.016+this.random()*.051)
    }
    const lift=v.place==='core'&&j.playing
    const same=this.view===v.step
    const velocity=lift&&same&&elapsed>0&&elapsed<.28?bound(Math.abs(v.liftY-this.lifted)/(3.6*elapsed)):0
    this.stream('shaft',159+32*velocity,.039*velocity,.08)
    this.stream('traction',87+48*velocity,.017*velocity,-.16,'triangle')
    this.stream('door motor',671,lift&&v.doors>.01&&v.doors<.99?.099:0,.12)
    this.lifted=v.liftY
    const driving=v.place==='drive'&&j.playing
    const car=carPose(v.drive),speed=driving?bound(instrument(v.drive).speed/15):0
    this.stream('tyres',424+199*speed,(.087+Math.cos(car.s*1.42)*.012)*speed,.07)
    const tread=.5-.5*Math.cos(car.s*Math.PI*2/.36)
    this.stream('joints',183+105*speed,(.056+.095*tread**4)*speed*(v.drive<.41?1:.31),-.2,'noise',1.15)
    this.stream('drive',57+58*speed,.031*speed,-.09,'sine')
    this.stream('traction motor',264+186*speed,.0063*speed,.05,'sine')
    const walking=v.focus==='stroll'&&v.place==='site'
    const foot=walking?Math.floor(2*strollAt(v.progress).steps/stride):v.person>0?footfall(v.person):-1
    if(same){
      if(walking&&j.playing&&this.lastFoot>=0&&foot===this.lastFoot+1)this.effect('shoe')
      if(j.playing&&v.person>this.person&&v.person-this.person<.01){
        if(foot>=0&&this.lastFoot!==foot)this.effect('shoe')
        if(this.person<.236&&v.person>=.236&&v.evs>0)this.effect('charger')
      }
      if(driving&&car.s-this.driven<1.5&&[5.5,43.2,65.5].some(s=>this.driven<s&&car.s>=s))this.effect('wheel')
      if(!this.pumping&&v.pumping&&garage)this.effect('breaker')
      if(v.homeDoor>.03&&this.door<=.03&&v.step==='evening')this.effect('door')
      if(v.focus==='floor'&&v.corner>.07&&this.slice<=.07)this.effect('board')
    }
    this.lastFoot=foot;this.person=v.person
    this.slice=v.corner;this.door=v.homeDoor;this.driven=car.s;this.pumping=v.pumping;this.view=v.step
  }
}

export function useAcoustics(j:Journey){
  const {muted,toggleMuted}=useSiteBgm()
  const [holder]=useState<{player?:Acoustics;armed:boolean}>(()=>({armed:false}))
  const start=()=>{
    if(document.hidden||typeof AudioContext==='undefined')return
    try{
      const player=holder.player??=new Acoustics(j)
      holder.armed=true
      j.sounds=player.effect;j.listen=player.update
      j.sound=true;player.resume()
    }catch{j.sound=false}
  }
  useEffect(()=>{
    const wake=(e:Event)=>{
      if(muted||j.sound||e.target instanceof Element&&e.target.closest('.wk-tools'))return
      holder.armed=true
      start()
      j.touch()
    }
    function sync(){
      if(document.hidden||muted){
        holder.player?.silence();j.sound=false
      }else if(holder.armed)start()
      j.touch()
    }
    sync()
    window.addEventListener('pointerdown',wake)
    window.addEventListener('keydown',wake)
    document.addEventListener('visibilitychange',sync)
    return ()=>{
      window.removeEventListener('pointerdown',wake)
      window.removeEventListener('keydown',wake)
      document.removeEventListener('visibilitychange',sync)
    }
  },[j,muted,holder])
  useEffect(()=>()=>{holder.player?.destroy();holder.player=undefined;j.listen=idles;j.sounds=idles},[holder,j])
  return ()=>{
    if(!holder.armed&&!muted){
      start();j.sounds('click')
    }else if(toggleMuted()){
      holder.player?.silence();j.sound=false
    }else{
      start();j.sounds('click')
    }
    j.touch()
  }
}
