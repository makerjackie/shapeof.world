import { useEffect, useId, useRef } from 'react'
import type { Lang } from '../contract'

/** Two outlines share one measure of red ink. The more likely meaning holds more of it. Drawn for this page. */
const drawings = {
  fruit: {
    body: 'M100 64C84 50 58 45 38 59C12 77 10 119 24 155C36 187 58 209 78 207C88 206 92 201 100 201C108 201 112 206 122 207C142 209 164 187 176 155C190 119 188 77 162 59C142 45 116 50 100 64Z',
    lines: 'M100 66C99 48 103 32 112 20M113 42C121 24 143 15 163 21C156 40 135 50 113 42Z',
    top: 48, foot: 208,
  },
  phone: {
    body: 'M66 12H134C145 12 154 21 154 32V188C154 199 145 208 134 208H66C55 208 46 199 46 188V32C46 21 55 12 66 12Z',
    lines: 'M89 27H111M84 193H116', top: 12, foot: 208,
  },
  river: {
    body: 'M116 66H136C152 84 98 92 95 109C92 128 172 132 188 207H16C20 160 74 142 56 118C42 98 110 90 116 66Z',
    lines: 'M8 66C34 30 62 34 86 66M136 66C152 42 176 42 194 66M8 66H116M136 66H194M36 118V96M36 96C22 96 20 78 36 74C52 78 50 96 36 96ZM158 116V98M158 98C146 98 145 84 158 80C171 84 170 98 158 98Z',
    top: 66, foot: 207,
  },
  money: {
    body: 'M100 18L188 68V82H12V68ZM26 82H50V176H26ZM68 82H92V176H68ZM108 82H132V176H108ZM150 82H174V176H150ZM10 176H190V207H10Z',
    lines: 'M12 82H188M10 176H190', top: 18, foot: 207,
  },
} as const
type Drawing = keyof typeof drawings

function surface(level: number, swing: number, phase: number, { top, foot }: { top: number; foot: number }) {
  const y = foot + 8 - level * (foot - top + 14)
  let d = 'M0 230V' + y.toFixed(1)
  for (let x = 0; x <= 200; x += 20) d += 'L' + x + ' ' + (y + swing * Math.sin(phase + x / 31)).toFixed(1)
  return d + 'V230Z'
}

function Vessel({ kind, ink }: { kind: Drawing; ink: (path: SVGPathElement | null) => void }) {
  const clip = useId(), { body, lines } = drawings[kind]
  return <svg viewBox="0 0 200 222" aria-hidden="true">
    <clipPath id={clip}><path d={body} /></clipPath>
    <path className="dsp-body" d={body} />
    <g clipPath={`url(#${clip})`}><path className="dsp-ink" ref={ink} /></g>
    <path className="dsp-pen" d={body} /><path className="dsp-pen" d={lines} />
  </svg>
}

export function Sense({ lang, lean, reduced, line }: {
  lang: Lang; lean: number; reduced: boolean; line: (zh: string, en: string) => string
}) {
  const kinds: [Drawing, Drawing] = lang === 'zh' ? ['fruit', 'phone'] : ['river', 'money']
  const names = [line('水果', 'River'), line('手机', 'Money')]
  const ink = useRef<(SVGPathElement | null)[]>([null, null])
  const level = useRef({ now: .5, speed: 0 }), first = kinds[0]
  useEffect(() => {
    let frame = 0, last = performance.now()
    const state = level.current
    const paint = (swing: number, time: number) => [state.now, 1 - state.now].forEach((v, i) =>
      ink.current[i]?.setAttribute('d', surface(Math.max(0, v), i ? -swing : swing, time / 130, drawings[kinds[i]])))
    if (reduced) { state.now = lean; state.speed = 0; paint(0, 0); return }
    const step = (time: number) => {
      const dt = Math.min(.033, (time - last) / 1000)
      last = time
      state.speed += ((lean - state.now) * 46 - state.speed * 8.4) * dt
      state.now += state.speed * dt
      const rest = Math.abs(lean - state.now) < .001 && Math.abs(state.speed) < .004
      paint(rest ? 0 : Math.max(-9, Math.min(9, state.speed * 7)), time)
      if (!rest) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [lean, reduced, first])
  const share = [lean, 1 - lean], sure = Math.max(...share) > .75
  return <div className="dsp-sense" role="img" aria-label={names.map((n, i) => n + ' ' + Math.round(share[i] * 100) + '%').join(line('，', ', '))}>
    {kinds.map((kind, i) => <div key={kind} data-key={'sense' + i} data-won={sure && share[i] > .5 || undefined} data-lost={sure && share[i] < .5 || undefined}>
      <Vessel kind={kind} ink={path => { ink.current[i] = path }} />
      <span>{names[i]}{sure && share[i] > .5 && <small>{Math.min(99, Math.round(share[i] * 100))}%</small>}</span>
    </div>)}
  </div>
}
