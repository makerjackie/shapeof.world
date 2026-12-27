import { useId } from 'react'
import { HILL, type DriveFrame } from '~/lib/drive-compare'
import { temperatureColor } from './thermal'

/** Context-loss view. All positions are read from the same descent sample.
 * The cabin is diagrammatic. The axle spacing and road use 110 px/metre. */
export function HillSketch({ f }: { f:DriveFrame }) {
  const id = useId()
  const rotation = f.car.wheelAngle * 180 / Math.PI
  const force = Math.min(1,f.frictionKW/95)
  const charge = Math.min(1,f.regenKW/68)
  const heat = temperatureColor(f.brakeC).getStyle()
  const inZone = f.metres >= HILL.from && f.metres <= HILL.to
  const wheel = (x:number) => <g transform={'translate('+x+' 175)'}>
    <circle r="40" fill="#0b131e" stroke="#65768a" strokeWidth="2"/>
    <circle r="30" fill="#182738" stroke="#bbd1de" strokeWidth="3"/>
    <circle r="21" fill={heat} />
    <circle r="15" fill="none" stroke="#131e2d" strokeWidth="2" strokeDasharray="1.6 3.1"/>
    <g transform={'rotate('+rotation+')'} stroke="#d3dee4" strokeWidth="4" fill="none">
      {[0,72,144,216,288].map(a=><path key={a} transform={'rotate('+a+')'} d="M0 -6L-8 -27M0 -8L3 -28" />)}
      <circle r="7" fill="#142330"/>
    </g>
    <path d="M-16 -15Q-27 -6 -22 10L-13 8L-10 -9Z" fill="#f69a65" opacity={.4+force*.6}/>
  </g>
  return <svg className="ec-hill-sketch" aria-hidden="true" viewBox="0 0 660 274">
    <defs>
      <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="#84a8c4"/><stop offset=".5" stopColor="#405f7e"/><stop offset="1" stopColor="#12283c"/>
      </linearGradient>
    </defs>
    <g transform={'rotate('+Math.atan(-HILL.grade/100)*180/Math.PI+' 330 176)'}>
      <path d="M0 222H660" stroke="#425265" strokeWidth="10"/>
      <path d="M0 217H660" stroke={inZone?'#85eac8':'#93afbe'} strokeWidth="3"/>
      <path d="M0 240H660" stroke="#648295" strokeWidth="2" strokeDasharray="72 38" strokeDashoffset={110*(f.metres%1)}/>
      <path d="M68 178L60 161L70 109L110 95Q216 33 329 50Q379 53 466 100L547 114Q588 118 596 157L590 181H537A47 47 0 0 0 443 181H217A47 47 0 0 0 123 181Z"
        fill={'url(#'+id+')'} stroke="#b7d6e9" strokeWidth="3"/>
      <path d="M157 99Q192 65 256 61L283 60L296 103ZM300 60Q345 53 443 104L313 103Z" fill="#081b2f" stroke="#90adbf" strokeWidth="2"/>
      <path d="M180 109H450M210 120H237M318 120H345" stroke="#cbdfef" strokeWidth="3"/>
      <path d="M302 109V169M92 139H130M535 146H576" stroke="#233949" strokeWidth="2"/>
      <path d="M67 117L146 119L134 127L66 126Z" fill={f.pedal>0?'#ff845e':'#733c42'}/>
      <path d="M518 116L570 126L581 135L536 130Z" fill="#e7fbff"/>
      <rect x="220" y="158" rx="5" width="219" height="30" fill="#112937" stroke="#a7c8d4" strokeWidth="2"/>
      <rect x="225" y="163" rx="2" width={209*f.soc} height="20" fill="#78ddca"/>
      <path d="M241 161V185M258 161V185M276 161V185M294 161V185M312 161V185M330 161V185M348 161V185M366 161V185M384 161V185M402 161V185M420 161V185" stroke="#0c2538" strokeWidth="3"/>
      <path d="M189 146H345" fill="none" stroke="#a1fdec" strokeWidth={3+charge*4}
        strokeDasharray="12 8" strokeDashoffset={-f.time*48} opacity={charge ? .6+charge*.4 : 0}/>
      {charge>0 && <path d="M344 138L360 146L344 154Z" fill="#a1fdec"/>}
      {wheel(170)}{wheel(489)}
    </g>
  </svg>
}
