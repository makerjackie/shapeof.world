import {haptic} from '~/lib/app-bridge'
import {isWorldAudioMuted,isWorldPaused} from '~/lib/world-playback'

/** Original, quiet synthesized chimes; no game recordings or remote audio assets. */
export class CardSound {
 private context:AudioContext|null=null
 private voices:OscillatorNode[]=[]
 private revision=0
 /** A specimen leaves the shelf: a soft touch of glass. */
 lift(){this.playCue('lift')}
 /** And is put back: wood. */
 settle(){this.playCue('settle')}
 switchPower(on:boolean){this.playCue(on?'on':'off')}
 private playCue(cue:'lift'|'settle'|'on'|'off'){
  if(cue==='settle')window.setTimeout(()=>haptic('tap'),340);else haptic('tick')
  if(document.hidden||isWorldPaused()||isWorldAudioMuted())return
  try{
   const context=this.context??=new AudioContext()
   this.stop()
   const revision=this.revision
   void context.resume().then(()=>{
    if(this.context!==context||revision!==this.revision||document.hidden||isWorldPaused()||isWorldAudioMuted())return
    const now=context.currentTime
    const tone=(frequency:number,at:number,length:number,volume:number)=>{
     const oscillator=context.createOscillator(),gain=context.createGain()
     oscillator.type='sine';oscillator.frequency.setValueAtTime(frequency,at)
     gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(volume,at+.018);gain.gain.exponentialRampToValueAtTime(.0001,at+length)
     oscillator.connect(gain);gain.connect(context.destination);oscillator.start(at);oscillator.stop(at+length+.02)
     oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();this.voices=this.voices.filter(v=>v!==oscillator)}
     this.voices.push(oscillator)
    }
    // The switch feedback is a short, abstract relay click.
    if(cue==='on'||cue==='off')tone(cue==='on'?1160:575,now,.045,.035)
    else if(cue==='lift'){tone(1318,now,.5,.018);tone(1976,now+.07,.6,.012)}
    else {tone(174,now+.34,.16,.05);tone(262,now+.35,.09,.02)}
   }).catch(()=>{})
  }catch{/* Audio is optional when the browser has no usable output context. */}
 }
 stop(){this.revision++;for(const voice of this.voices){try{voice.stop()}catch{}}this.voices=[]}
 dispose(){this.stop();const context=this.context;this.context=null;if(context)void context.close().catch(()=>{})}
}
