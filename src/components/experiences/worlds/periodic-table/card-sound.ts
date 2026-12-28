import {isWorldAudioMuted,isWorldPaused} from '~/lib/world-playback'

/** Original, quiet synthesized chimes; no game recordings or remote audio assets. */
export class CardSound {
 private context:AudioContext|null=null
 private voices:OscillatorNode[]=[]
 private revision=0
 play(stars:number){this.playCue(stars)}
 switchPower(on:boolean){this.playCue(0,on)}
 private playCue(stars:number,power?:boolean){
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
    if(power!==undefined){
     // The switch feedback is a short, abstract relay click.
     tone(power?1160:575,now,.045,.035)
     return
    }
    tone(196,now,.45,.035);tone(392,now+.15,.55,.025)
    const notes=[784,988,1175,1568,1976]
    for(let i=0;i<stars;i++){tone(notes[i],now+.53+i*.09,.65,.03);tone(notes[i]*2,now+.53+i*.09,.3,.006)}
    tone(392,now+1.92,.45,.018)
   }).catch(()=>{})
  }catch{/* Audio is optional when the browser has no usable output context. */}
 }
 stop(){this.revision++;for(const voice of this.voices){try{voice.stop()}catch{}}this.voices=[]}
 dispose(){this.stop();const context=this.context;this.context=null;if(context)void context.close().catch(()=>{})}
}
