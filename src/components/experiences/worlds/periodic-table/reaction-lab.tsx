import { useCorrectAnswer } from '~/components/experiences/world-kit/feedback'
import {elementPlayText} from './element-play-text'
import {useEffect,useId,useRef,useState,type CSSProperties} from 'react'
import {ArrowClockwise,ArrowUpRight,Play,Pause,Check,Power} from '@phosphor-icons/react'
import {useAudioTransport, Action} from '~/components/experiences/world-kit'
import {useI18n} from '~/i18n'
import {useExperienceI18n} from '~/i18n/experience'
import {experimentsFor,experimentText,clampProgress,type ExhibitEffect} from './reaction-model'
import {drawReactionScene} from './reaction-scene'
import {useReactionPlayback} from './reaction-playback'
import {reactionPresentation} from './reaction-presentation'

/** The stage is the picture; everything to choose, scrub and read stands beside it (below it on a phone). */
/** The serif face has no small figures of its own, so H₂O, Cu²⁺ and ²²²Rn are set with real sub- and superscripts. */
const formula=(text:string)=>text.split(/([₀-₉]+|[²³¹⁴-⁹⁰⁺⁻]+)/).map((part,i)=>i%2===0?part:/[₀-₉]/.test(part)?<sub key={i}>{part.normalize('NFKC')}</sub>:<sup key={i}>{part.normalize('NFKC')}</sup>)

export function ReactionLab({symbol,reduced,onInteract,onDiscovery,discoveries,active=true,cue=0,onTried,onSpectrum,onPower}:{
 symbol:string;reduced:boolean;active?:boolean;onInteract:()=>void;onDiscovery:(id:string)=>void
 discoveries:ReadonlySet<string>
 /** Raise it to run the experiment for a visitor who pressed "next" without trying it. */
 cue?:number;onTried?:()=>void
 onSpectrum?:()=>void;onPower?:(on:boolean)=>void
}){
 const {locale}=useI18n(),en=locale==='en'
 const words=elementPlayText[en?'en':'zh']
 const tx=useExperienceI18n(),experiments=experimentsFor(symbol)
 const [visible,setVisible]=useState(true)
 const [choice,setChoice]=useState(experiments[0]?.id??''),[guess,setGuess]=useState<ExhibitEffect|null>(null)
 const canvas=useRef<HTMLCanvasElement>(null),id=useId()
 const experiment=experiments.find(e=>e.id===choice)??experiments[0]
 const playback=useReactionPlayback(choice,reduced,onDiscovery,active&&visible)
 const switchAt=useRef(-Infinity),cued=useRef(cue)
 const {progress,running,started}=playback,finished=progress===1
 useCorrectAnswer(finished, !!guess && guess === experiment?.effect)
 const syncAudio=useAudioTransport(active?running:undefined,choice)
 const beat=!started?'ready':progress<.2?'contact':progress<.85?'change':'result'
 const render=useRef(()=>{})
 render.current=()=>{const c=canvas.current;if(!c||!experiment)return;const ctx=c.getContext('2d');if(!ctx)return;const box=c.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);const w=Math.round(box.width*dpr),h=Math.round(box.height*dpr);if(c.width!==w||c.height!==h){c.width=w;c.height=h}ctx.setTransform(dpr,0,0,dpr,0,0);drawReactionScene(ctx,box.width,box.height,experiment,progress,symbol)}
 useEffect(()=>{render.current()},[progress,experiment,symbol])
 useEffect(()=>{const c=canvas.current;if(!c)return;const ro=new ResizeObserver(()=>render.current());ro.observe(c);const io=new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting));io.observe(c);return()=>{ro.disconnect();io.disconnect()}},[])
 const neon=experiment?.id==='Ne-power'
 const powered=progress>.13
 /** On a phone the button can sit below the picture: bring the picture back before it moves. */
 const start=()=>{onInteract();onTried?.();canvas.current?.parentElement?.scrollIntoView({block:'nearest',behavior:reduced?'auto':'smooth'});playback.play()}
 const setPower=(on:boolean)=>{onInteract();onTried?.();if(on)playback.seek(1);else playback.reset();onPower?.(on)}
 function togglePower(){
  // Keep a held keyboard key or a burst of taps from flashing the tube.
  const now=performance.now()
  if(!active||now-switchAt.current<300)return
  switchAt.current=now
  setPower(!powered)
 }
 useEffect(()=>{
  if(cue===cued.current)return
  cued.current=cue
  if(neon){if(!powered)setPower(true)}else start()
 },[cue])
 if(!experiment)return null
 const presentation=reactionPresentation(experiment,locale)
 const predictions:Record<ExhibitEffect,string>={bubbles:words.bubbles,deposit:words.deposit,oxide:words.oxide,burn:words.burn,melt:words.melt,glow:words.glow,still:words.still,decay:words.decay}
 const alternatives:Record<ExhibitEffect,ExhibitEffect[]>={bubbles:['still','bubbles','melt'],deposit:['deposit','still','bubbles'],oxide:['melt','oxide','still'],burn:['still','melt','burn'],melt:['bubbles','melt','still'],glow:['burn','still','glow'],still:['bubbles','deposit','still'],decay:['still','decay','glow']}
 return <section className="pm-lab" data-running={running} data-beat={beat} data-effect={experiment.effect} style={{'--reaction-color':presentation.color} as CSSProperties} aria-labelledby={`${id}-title`}>
  <div className="pm-lab-stage" style={{scrollMarginTop:80}}>
   <canvas ref={canvas} aria-label={experimentText(experiment,'title',locale)} role="img"/>
   {neon?<button className="pm-neon-power" type="button" aria-pressed={powered} aria-label={tx('氖气管电源')} onClick={togglePower}>
     <span><Power aria-hidden="true"/>{powered?(en?'Switch off':'关灯'):(en?'Switch on':'接通电源')}</span>
    </button>:<p className="pm-lab-cue" key={`${choice}-${beat}`}>{beat==='ready'?<>{symbol}{experiment.effect!=='decay'&&<> + {formula(presentation.glyph)}</>}</>:beat==='contact'?'':presentation.cue}</p>}
   <small>{neon?(en?'Illustration':'示意'):en?'Illustration, time sped up':'示意，时间压缩过'}</small>
  </div>
  <div className="pm-lab-side">
   <h3 id={`${id}-title`}>{experimentText(experiment,'title',locale)}</h3>
   {experiments.length>1&&<div className="pm-chips" role="group" aria-label={tx('选择实验条件')}>{experiments.map(e=><button key={e.id} type="button" aria-pressed={experiment.id===e.id} onClick={()=>{onInteract();setChoice(e.id);setGuess(null);playback.reset()}}>{experimentText(e,'partner',locale)}{discoveries.has(e.id)&&<Check aria-hidden="true"/>}</button>)}</div>}
   <p className="pm-lab-condition" aria-live={neon?'polite':undefined}>{experimentText(experiment,neon&&finished?'explanation':'condition',locale)}</p>
   {neon?onSpectrum&&<div className="pm-try"><Action outline onClick={onSpectrum}>{en?'See the lines in its light':'看看它光里的亮线'}</Action></div>:<>
    {!started&&<div className="pm-guess"><span id={`${id}-guess`}>{words.predictionTitle}</span><div className="pm-chips" role="group" aria-labelledby={`${id}-guess`}>{alternatives[experiment.effect].map(effect=><button key={effect} type="button" aria-pressed={guess===effect} onClick={()=>{onInteract();setGuess(effect)}}>{predictions[effect]}</button>)}</div></div>}
    <div className="pm-lab-playback">
     <button type="button" onClick={()=>{syncAudio();if(running){onInteract();playback.pause()}else start()}}>{running?<Pause aria-hidden="true"/>:finished?<ArrowClockwise aria-hidden="true"/>:<Play aria-hidden="true" weight="fill"/>}{running?words.pause:tx(finished?'再看一次':started?words.continue:'开始实验')}</button>
     {started&&<input type="range" min="0" max="1000" step="1" value={Math.round(progress*1000)} aria-label={words.progress} aria-valuetext={`${Math.round(progress*100)}%`} style={{'--filled':`${progress*100}%`} as CSSProperties} className="wk-slider" onChange={event=>{onInteract();onTried?.();playback.seek(clampProgress(Number(event.target.value)/1000))}}/>}
    </div>
   </>}
   <div className="pm-lab-result" aria-live="polite">{finished&&<>
    {!neon&&<><b>{experimentText(experiment,'result',locale)}</b>
     {guess&&<p>{guess===experiment.effect?words.predictionCorrect:words.predictionDifferent}</p>}
     {experiment.equation!=='—'&&<p className="pm-equation">{formula(experiment.equation)}</p>}
     <p>{experimentText(experiment,'explanation',locale)}</p></>}
    <a href={experiment.source} target="_blank" rel="noreferrer">{tx('查看现象依据')}<ArrowUpRight aria-hidden="true"/></a>
   </>}</div>
   {!neon&&<p className="pm-fine">{tx('屏幕中的演示，请勿据此操作真实试剂。')}</p>}
  </div>
 </section>
}
