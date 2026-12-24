/** The phone in the race: it knocks when the alert comes, counts down to the slow wave, and draws how the ground under it moves. */
import { useEffect, useRef } from 'react'
import { useExperienceI18n } from '~/i18n/experience'
import { ALERT, intensity, motion } from './waves'

/** Levels of the Chinese alert, by the intensity expected where the phone is. */
const levelOf = (i: number) => (i >= 7 ? 'red' : i >= 5 ? 'orange' : i >= 3 ? 'yellow' : 'blue')

export function Phone({ clock, across, away, lead, slow, fast, over, speed }: { clock: number; across: number; away: number; lead: number; slow: number; fast: number; over: number; speed: number }) {
  const tx = useExperienceI18n(), canvas = useRef<HTMLCanvasElement>(null), degree = intensity(speed), rings = clock >= ALERT, left = Math.ceil(slow - clock), state = !rings ? 'quiet' : clock < slow ? 'count' : clock < over ? 'now' : 'done'
  useEffect(() => {
    const c = canvas.current, g = c?.getContext('2d'); if (!c || !g) return
    const ratio = Math.min(3, window.devicePixelRatio || 1), w = c.clientWidth * ratio, h = c.clientHeight * ratio; if (c.width !== w || c.height !== h) { c.width = w; c.height = h }
    g.clearRect(0, 0, w, h); const long = over + 1, x = (t: number) => (t / long) * w, mid = h / 2; g.lineWidth = 1.2 * ratio; g.strokeStyle = '#ffffff2e'; g.beginPath(); g.moveTo(0, mid); g.lineTo(w, mid); g.stroke()
    if (clock < 0) return
    const draw = (from: number, to: number, color: string) => { if (to <= from) return; g.strokeStyle = color; g.beginPath(); for (let t = from, first = true; t <= to; t += long / (w / ratio) / 2.5) { const y = mid - (motion(across, away, t).speed / speed) * h * 0.46; if (first) g.moveTo(x(t), y); else g.lineTo(x(t), y); first = false } g.stroke() }
    g.lineJoin = 'round'; draw(0, Math.min(clock, slow), '#ffdf9a'); draw(slow, Math.min(clock, long), '#ff6a3c'); if (rings) { g.fillStyle = '#9ff5df'; g.fillRect(x(ALERT) - ratio * 0.75, 0, 1.5 * ratio, h) }
  }, [clock, across, away, slow, over, speed, rings])
  void fast
  return (
    <div className="eq-phone" data-state={state} data-level={levelOf(degree)} data-experience-overlay="true" role="status" aria-live="off">
      <div>
        {state === 'quiet' ? <><time>20:16</time><p>{tx('地震预警已打开')}</p></> : <>
          <small>{tx('地震预警')}</small>
          {state === 'count' ? <><strong>{left}</strong><p>{tx('秒后大晃')}</p></> : state === 'now' ? <><strong className="is-word">{tx(lead > 0 ? '大晃到了' : '已经在晃')}</strong><p>{tx('护住头，抓牢')}</p></> : <><strong className="is-word">{tx('大晃停了')}</strong><p>{tx('走到空旷的地方')}</p></>}
          <span>{tx('预计烈度')} {Math.round(degree)} {tx('度')}</span>
        </>}
        <canvas ref={canvas} aria-hidden="true" /><em>{tx('脚下的地')}</em>
      </div>
    </div>
  )
}
