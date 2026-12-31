import { useId } from 'react'
import { useExperienceI18n } from '~/i18n/experience'
import { LIGHT_SPEED, RETURN_SPEED } from './model'

/** The drawings use the same time, Kelvin scale and diameter scale within each pair. */
export function Comparison({ detail }: { detail: number }) {
  const id = useId(),
    tx = useExperienceI18n()
  const ref = (name: string) => 'url(#' + id + name + ')'
  const distance = 187,
    speed = (distance * RETURN_SPEED) / LIGHT_SPEED
  const photosphere = 28 + (211 * 5773) / 30000
  return (
    <svg viewBox="0 0 270 82" className="lt-comparison" aria-hidden="true" fill="#e7e2ee" fontSize="12.5" fontFamily="inherit">
      <defs>
        <radialGradient id={id + 'glow'}>
          <stop stopColor="#fff" />
          <stop offset=".18" stopColor="#f3e6ff" stopOpacity=".79" />
          <stop offset=".42" stopColor="#b08aff" stopOpacity=".42" />
          <stop offset="1" stopColor="#ae7bff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id + 'sun'} cx=".48" cy=".39">
          <stop stopColor="#fffee0" />
          <stop offset=".73" stopColor="#ffce68" />
          <stop offset="1" stopColor="#e88139" />
        </radialGradient>
        <linearGradient id={id + 'silver'} x2=".7" y2="1">
          <stop stopColor="#69636d" />
          <stop offset=".2" stopColor="#eae3d9" />
          <stop offset=".35" stopColor="#98939b" />
          <stop offset=".69" stopColor="#bcb6c0" />
          <stop offset="1" stopColor="#615966" />
        </linearGradient>
        <linearGradient id={id + 'line'} gradientUnits="userSpaceOnUse" x1="28" x2="239">
          <stop stopColor="#e06832" stopOpacity=".2" />
          <stop offset=".19" stopColor="#ffcb7b" />
          <stop offset=".42" stopColor="#fff9fe" />
          <stop offset="1" stopColor="#b592ff" />
        </linearGradient>
      </defs>
      {detail === 0 && (
        <>
          <text x="1" y="27">
            {tx('光')}
          </text>
          <text x="1" y="65">
            {tx('闪电')}
          </text>
          {[distance, speed].map((d, i) => (
            <g key={i} transform={'translate(59 ' + (23 + 38 * i) + ')'}>
              <path d={'M0 0h' + d} stroke={i ? '#dbcaff' : '#ffcf86'} strokeWidth="2.4" strokeLinecap="round" />
              <circle cx={d} r="21" fill={ref('glow')} />
              <circle cx={d} r="3.2" fill="#fff" />
              {[0, 1, 2, 3].map((t) => (
                <path key={t} d={'M' + (t * distance) / 3 + ' -6v12'} stroke="#fff" opacity=".42" />
              ))}
            </g>
          ))}
        </>
      )}
      {detail === 1 && (
        <>
          <path d="M28 38h211" stroke={ref('line')} strokeWidth="2" strokeLinecap="round" />
          <circle cx={photosphere} cy="38" r="24" fill={ref('sun')} opacity=".1" />
          <circle cx={photosphere} cy="38" r="17.5" fill={ref('sun')} />
          <text x={photosphere} y="76" textAnchor="middle">
            {tx('太阳表面')}
          </text>
          <circle cx="239" cy="38" r="31" fill={ref('glow')} />
          <path d="M244 9l-7 12 3 2 -6 9 8 4 -6 6 3 3 -5 13" stroke="white" fill="none" strokeWidth="2.2" />
          <text x="239" y="76" textAnchor="middle">
            {tx('闪电')}
          </text>
        </>
      )}
      {detail === 2 && (
        <>
          <g transform="translate(69 41)">
            <circle r="27.6" fill="#4c454a" stroke={ref('silver')} strokeWidth="1.1" />
            <circle r={22.25 * 1.15} fill={ref('silver')} stroke="#ece4db" strokeWidth=".93" />
            <circle r="22" fill="none" stroke="#6c6371" strokeWidth=".6" strokeDasharray="1 2.6" />
            <path d="M-7-6l8-7h2v25m-9 0h16" fill="none" stroke="#625d62" strokeWidth="3.8" />
            <path d="M-7-7l8-7h1v25m-9 0h16" fill="none" stroke="#fff6dc" strokeWidth="1.3" />
          </g>
          <g transform="translate(199 41)">
            <circle r="47" fill={ref('glow')} />
            <circle r={24 * 1.15} fill="#e7daff" fillOpacity=".33" stroke="#efe6ff" strokeWidth=".9" />
            <path d="M-27.6 0h55.2m-55.2-5v10m55.2-10v10" stroke="#fff" />
          </g>
        </>
      )}
    </svg>
  )
}
