import { useWorldCue } from '~/components/experiences/world-kit/feedback'
import {elementPlayText} from './element-play-text'
import {useState,type ReactNode} from 'react'
import {ArrowRight,Check,Lightbulb} from '@phosphor-icons/react'
import {useI18n} from '~/i18n'
import {useExperienceI18n} from '~/i18n/experience'
import {elements,chineseNames,type Element} from './element-model'
import {elementMysteries} from './element-mysteries'

export function ElementDetective({picture,onChoose,onInteract}:{picture:(e:Element)=>ReactNode;onChoose:(e:Element,node:HTMLButtonElement)=>void;onInteract:()=>void}) {
 const cue = useWorldCue()
 const tx=useExperienceI18n()
 const {locale}=useI18n()
 const words=elementPlayText[locale==='en'?'en':'zh']
 const [index,setIndex]=useState(0),[attempts,setAttempts]=useState<string[]>([]),[hint,setHint]=useState(false)
 const [solved,setSolved]=useState<Set<number>>(()=>new Set())
 const mystery=elementMysteries[index],revealed=solved.has(index)
 const next=()=>{onInteract();setIndex((index+1)%elementMysteries.length);setAttempts([]);setHint(false)}
 return <section className="pm-detective" aria-label={tx('元素侦探')}>
  <div className="pm-mystery-question"><span>{index+1} / {elementMysteries.length}</span><h2>{locale==='en'?mystery.titleEn:mystery.title}</h2><p>{words.pickPrompt}</p></div>
  <div className="pm-mystery-specimens" key={index}>{mystery.choices.map(symbol=>{
   const e=elements.find(e=>e.symbol===symbol)!,correct=revealed&&symbol===mystery.symbol,miss=attempts.includes(symbol)&&!correct
   return <button key={symbol} type="button" data-element={symbol} data-correct={correct} data-miss={miss} disabled={miss||(revealed&&!correct)} aria-label={`${tx(correct?'取出观察':words.choose)} ${tx(chineseNames[e.atomicNumber-1])}`} onClick={event=>{
    if(correct){onChoose(e,event.currentTarget);return}
    onInteract()
    if(symbol===mystery.symbol){
     cue('correct')
     setSolved(current=>new Set([...current,index]))
    }
    else {setAttempts(current=>[...current,symbol]);setHint(true)}
   }}><span className="pm-mystery-image">{picture(e)}</span><span className="pm-mystery-name"><b>{symbol}</b>{tx(chineseNames[e.atomicNumber-1])}</span><span className="pm-mystery-pick">{correct?<><Check aria-hidden="true"/>{tx('取出观察')}</>:miss?words.tryAnother:words.isThisIt}</span></button>
  })}</div>
  <div className="pm-mystery-feedback" aria-live="polite">{revealed?<><strong>{words.found}</strong><p>{locale==='en'?mystery.revealEn:mystery.reveal}</p></>:hint?<p>{locale==='en'?mystery.hintEn:mystery.hint}</p>:null}</div>
  <footer><button type="button" onClick={()=>{onInteract();setHint(!hint)}} disabled={revealed}><Lightbulb aria-hidden="true"/>{hint?words.hideHint:words.showHint}</button><button type="button" onClick={next}>{revealed?words.nextClue:words.changeClue}<ArrowRight aria-hidden="true"/></button></footer>
 </section>
}
