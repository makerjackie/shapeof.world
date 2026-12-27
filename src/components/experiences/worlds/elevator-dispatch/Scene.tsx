import { memo, useId } from 'react'

/** Distant facades seen through early morning haze. Geometry is stable across replays. */
export const Skyline = memo(function Skyline() {
  const id = useId().replace(/:/g, '')
  let seed = 21
  const next = () => (seed = seed * 16807 % 2147483647) / 2147483647
  return (
    <svg className="ed-sky" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={id + 'sky'} x2="0" y2="1">
          <stop stopColor="#0c1928"/><stop offset=".37" stopColor="#294964"/>
          <stop offset=".59" stopColor="#86707a"/><stop offset=".71" stopColor="#f7b080"/>
          <stop offset="1" stopColor="#31445c"/>
        </linearGradient>
        <radialGradient id={id + 'sun'}>
          <stop stopColor="#fee8c9"/><stop offset=".3" stopColor="#ffb370" stopOpacity=".48"/><stop offset="1" stopColor="#ff9766" stopOpacity="0"/>
        </radialGradient>
        <pattern id={id + 'windows'} width="58" height="79" patternUnits="userSpaceOnUse">
          <path d="M3 6h6m3 0h6m15 9h6M3 26h6m12 0h6m-6 21h6m0 10h6M3 67h6m30 0h6" stroke="#a1b4d0" strokeWidth="3" opacity=".16"/>
          <path d="M11 35h6m23 9h6M30 10h5m-4 59h6" stroke="#ffc88a" strokeWidth="3" opacity=".45"/>
        </pattern>
      </defs>
      <path fill={'url(#' + id + 'sky)'} d="M0 0h1600v900H0z"/>
      <ellipse fill={'url(#' + id + 'sun)'} cx="1280" cy="607" rx="630" ry="335"/>
      {[0, 1, 2].map(layer => {
        const skylines = []
        const ink = ['#434764', '#1b2e45', '#101e31'][layer]
        for (let x = -65; x < 1600;) {
          const w = Math.floor(24 + next() * 54 + 18 * layer)
          const y = Math.floor(632 + layer * 72 - next() ** 2 * 267)
          const tower = next() > .6
          skylines.push(<g key={x}>
            {tower && <path fill={ink} d={`M${x + w * .4} ${y}v-55h2v44h${w / 3}v11z`}/>}
            <rect x={x} y={y} width={w} height={910 - y} fill={ink}/>
            <rect x={x} y={y} width={w * .73} height={910 - y} fill={'url(#' + id + 'windows)'}/>
            <rect x={x + w * .73} y={y} width={w * .27} height={910 - y} fill="#fdb982" opacity=".065"/>
          </g>)
          x += w + Math.floor(next() * 18)
        }
        return <g key={layer} opacity={[.3, .68, 1][layer]}>{skylines}</g>
      })}
    </svg>
  )
})
