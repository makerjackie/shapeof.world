import { useEffect, useLayoutEffect, useRef } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import type { MuseumRoute } from './museum-route'
import { MuseumExplore, MuseumNav } from './ui/MuseumExplore'
import './styles/Rooms.css'

/** The reading rooms behind the wall: topics, small laboratories, a timeline. Every old #museum/… link still opens here. */
export function Rooms({ controls, route }: { controls: ExperienceControls; route: Extract<MuseumRoute, { view: 'museum' }> }) {
 const tx=useExperienceI18n(), {locale}=useI18n(), en=locale==='en'
 const routeKey=route.topicId?`#museum/read/${route.topicId}`:route.labId?`#museum/lab/${route.labId}`:`#museum/${route.section??'matter'}`
 const scroll=useRef<HTMLDivElement>(null), positions=useRef<Record<string,number>>({})
 useLayoutEffect(()=>{
  if(scroll.current)scroll.current.scrollTop=positions.current[routeKey]??0
  const title=scroll.current?.querySelector<HTMLElement>('.smm-topic-detail h2,.smm-reading>h2');if(title){title.tabIndex=-1;title.focus({preventScroll:true})}
 },[routeKey])
 useEffect(()=>{
  const key=(event:KeyboardEvent)=>{
   if(event.key!=='Escape'||scroll.current?.closest('[data-panel-open="true"]')||document.querySelector('dialog[open]'))return
   event.preventDefault();event.stopImmediatePropagation();window.location.hash='#museum'
  }
  window.addEventListener('keydown',key,true);return()=>window.removeEventListener('keydown',key,true)
 },[])
 return <div className="smm-world" data-locale={locale} ref={scroll} onScroll={()=>{if(scroll.current)positions.current[routeKey]=scroll.current.scrollTop}}>
  <div className="smm-gallery">
   <header className="smm-masthead" data-experience-content-start="true"><h1>{tx('基本粒子阅览室')}</h1></header>
   <MuseumNav route={route} en={en}/>
   <MuseumExplore key={routeKey} route={route} en={en} onInteract={()=>controls.registerInteraction()}/>
  </div>
 </div>
}
