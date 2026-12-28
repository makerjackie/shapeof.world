import { useId, type CSSProperties } from 'react'
import type { Gas } from './SpectrumModel'

// A bent-glass shop sign. Each run is drawn once, then reused for the
// stand-off shadow, glass edge, electrode glow and luminous core.
const lettering = 'M160 139L176 59Q177 52 181 59L212 137Q214 142 216 136L232 56 ' +
  'M274 59C233 59 228 140 263 140C303 140 320 55 280 55 ' +
  'M318 56L331 135Q333 144 338 136L384 56 ' +
  'M374 140L424 58Q426 54 428 59L442 140M401 112H432'
const star = 'M98 21Q103 69 115 79L148 88L115 95Q103 102 98 155Q90 104 81 97L48 89L80 81Q91 76 98 21Z'
const trim = 'M141 37H443Q469 37 469 63V132Q469 157 443 157H135M59 120V135Q59 157 82 157M59 60Q59 37 78 37'

export const light: Record<Gas, string> = { Ne: '#ff5326', He: '#ffc185', H: '#fa669a' }

export function SpectrumSign({ gas }: { gas?: Gas }) {
  const id = useId()
  const url = (key: string) => 'url(#' + id + key + ')'
  const glow = gas ? light[gas] : '#a08c74'
  return <div className="sl-sign" data-lit={!!gas} style={{ '--sl-glow': glow } as CSSProperties} aria-hidden="true">
    <svg viewBox="0 0 530 196" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <defs>
        <linearGradient id={id + 'panel'} x1="0" y1="0" x2=".2" y2="1">
          <stop stopColor="#6b4632"/><stop offset=".29" stopColor="#40271a"/>
          <stop offset="1" stopColor="#22140d"/>
        </linearGradient>
        <linearGradient id={id + 'rim'} x2=".8" y2="1">
          <stop stopColor="#d4be9b"/><stop offset=".32" stopColor="#807869"/>
          <stop offset=".7" stopColor="#413732"/><stop offset="1" stopColor="#978570"/>
        </linearGradient>
        <g id={id + 'tube'}><path d={lettering}/><path d={star}/><path d={trim} strokeDasharray="185 9 212 8"/></g>
      </defs>
      <path d="M55 63Q55 46 75 47H431Q470 44 470 107T443 164H86Q54 171 48 150" stroke="#0d0704" strokeWidth="19"/>
      {[125,400].map(x => <g key={x} transform={'translate('+x+' 0)'}>
        <path d="M0 -180V33" stroke="#120a06" strokeWidth="7"/>
        <path d="M-2 -180V33" stroke="#8c7458" strokeWidth="1.4"/>
        <circle cy="23" r="8" stroke={url('rim')} strokeWidth="4"/>
      </g>)}
      <rect x="43" y="31" width="441" height="146" rx="35" fill="#0f0805" stroke="#403124" strokeWidth="5"/>
      <rect x="44" y="23" width="440" height="148" rx="35" fill={url('panel')} stroke={url('rim')} strokeWidth="6"/>
      <rect x="50" y="29" width="428" height="136" rx="29" stroke="#ffd9ae" strokeOpacity=".26"/>
      {[72, 164, 251, 357, 437].map(x => <g key={x}>
        <circle cx={x} cy="165" r="2.3" fill="#0d0704"/><circle cx={x} cy="164" r="1.5" fill="#9b937f"/>
      </g>)}
      <path d="M158 139V125H214M216 136V150H266V138M318 56H382M376 138H442" stroke="#140c07" strokeWidth="4"/>
      <use href={'#'+id+'tube'} stroke="#0e0704" strokeWidth="10" transform="translate(2 5)"/>
      <use href={'#'+id+'tube'} stroke="#75675a" strokeWidth="8"/>
      <use href={'#'+id+'tube'} stroke="#c8b8a4" strokeOpacity=".76" strokeWidth="2" transform="translate(-1 -1)"/>
      <g className="sl-current">
        <use href={'#'+id+'tube'} stroke={glow} strokeWidth="13" style={{ filter: 'blur(8px)' }}/>
        <use href={'#'+id+'tube'} stroke={glow} strokeWidth="9"/>
        <use href={'#'+id+'tube'} stroke="#fff4da" strokeWidth="4"/>
      </g>
    </svg>
  </div>
}
