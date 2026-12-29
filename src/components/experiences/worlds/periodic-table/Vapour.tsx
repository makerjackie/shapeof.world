import { memo } from 'react'

/** Spacing represents dispersed atoms. Colour identifies the sample. */
export const Vapour = memo(function Vapour({ symbol }: { symbol: string }) {
  const angle = symbol.charCodeAt(0) * .19
  return <svg className="pm-vapour" viewBox="0 0 96 72" aria-hidden="true">
    {Array.from({ length: 34 }, (_, i) => {
      const a = angle + i * 2.39996, r = Math.sqrt((i + .5) / 34)
      const x = 48 + Math.cos(a) * r * 39, y = 36 + Math.sin(a) * r * 31
      const size = 1.1 + .74 * Math.cos(i * 9.2) + .85 * (1 - r)
      return <circle key={i} cx={x} cy={y} r={size} fill="currentColor" opacity={.94 - .54 * r}/>
    })}
  </svg>
})
