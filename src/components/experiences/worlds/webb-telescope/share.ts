import type { ExperienceTextTranslator as Tx } from '~/i18n/experience'
import { comparison, distances, fieldFrame } from './framing'
import { caption } from './captions'
import { degreesC, shieldHeat, type Moment } from './story'

// Same aspect as MomentCard's image area. Reframe the scene instead of
// centre-cropping the user's screen, which cuts off a phone's dial or a wing.
export function cardView({ step }: Moment) {
  const wide = step !== 'focus' && step !== 'deep'
  const left = !wide ? 0 : step === 'infrared' ? 310 : step === 'unfold' ? 315 : 348
  return { w: wide ? 1440 : 1080, h: 918, left }
}

export function cardWords(tx: Tx, m: Moment) {
  const { title, status, note } = caption(tx, m)
  const ask = (question: string, summary: string = title) => ({ question, summary })
  switch (m.step) {
    case 'pack':
      return ask(title, tx('折起来的望远镜'))
    case 'unfold':
      return ask(tx('你能把韦布再折回去吗？'), title + ' · ' + note)
    case 'heat':
      return ask(tx('韦布为什么怕热？'), m.t === 1 ? title : tx('五层遮阳膜'))
    case 'wings':
      return ask(tx('两翼各藏了几块镜子？'), title)
    case 'focus':
      return ask(tx('怎样把星光拧成一点？'), status)
    case 'infrared':
      return ask(tx('尘柱后面有什么？'), tx('创生之柱'))
    case 'deep':
      return ask(tx('这个红点有多远？'), m.t > 0 ? title : tx('韦布的第一张深场照片'))
  }
}

export function cardImage(source: HTMLCanvasElement, tx: Tx, m: Moment) {
  const { step, t } = m
  const { left, w, h } = cardView(m)
  const card = document.createElement('canvas')
  card.width = 1080
  card.height = h
  const ctx = card.getContext('2d')!
  ctx.drawImage(source, -left, 0, w, h)
  ctx.textAlign = 'center'
  ctx.shadowColor = '#030305'
  ctx.shadowBlur = 7
  const text = (str: string, y: number, size = 27, x = 540, color = '#fffdfa') => {
    ctx.fillStyle = color
    ctx.font = '500 ' + size + 'px system-ui, "PingFang SC", sans-serif'
    ctx.fillText(str, x, y, 1015)
  }
  const credit = (...lines: string[]) => {
    const grad = ctx.createLinearGradient(0, 0, 0, lines.length * 32 + 120)
    grad.addColorStop(0, '#030305fc')
    grad.addColorStop(0.62, '#030305af')
    grad.addColorStop(1, '#03030500')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 1080, h)
    lines.forEach((line, i) => text(line, i * 32 + 47, 23))
  }
  const by = 'CC BY 4.0 · creativecommons.org/licenses/by/4.0/'
  if (step === 'heat') {
    const label = (shown: boolean, n: number) => (shown ? '  ' + degreesC(n) + '°C' : '')
    text(tx('背阴面') + label(t >= 0.94, shieldHeat.cold), 160, 46, 540, '#e6ecff')
    text(tx('向阳面') + label(t >= 0.18, shieldHeat.hot), 705, 46, 540, '#ffb26d')
    text(tx('层距放大 · 温度为模型极值'), 765, 25)
  } else if (step === 'focus') {
    credit(tx('星像来自 NASA') + ' · ' + tx('间距、校准和星芒示意'))
  } else if (step === 'infrared') {
    const x = comparison(w, h, t).divider - left
    if (x >= 260) text(tx('哈勃 · 可见光'), 686, 28, x / 2)
    if (1080 - x >= 304) text(tx('韦布 · 近红外'), 686, 28, (1080 + x) / 2)
    credit(
      'NASA, ESA, CSA, STScI, J. DePasquale, A. Koekemoer, A. Pagan (STScI),',
      'ESA/Hubble and the Hubble Heritage Team',
      'esawebb.org/images/comparisons/weic2216/ · ' + tx('旋转裁切'),
      by,
    )
  } else if (step === 'deep') {
    if (t < 0.588) {
      credit('NASA, ESA, CSA, and STScI · esawebb.org/images/weic2209a/ · ' + tx('裁切'), by)
      if (t === 0) {
        const { x, y } = fieldFrame(w, h, t)
        ctx.strokeStyle = '#ffcf86'
        ctx.lineWidth = 2.7
        ctx.beginPath()
        ctx.arc(x, y, 23, 0, 2 * Math.PI)
        ctx.stroke()
        text(tx('圈内放大'), y + 69, 22, x)
      }
    }
    if (t > 0.954) {
      const { earth, moon, webb, radius, span } = distances(w, h)
      text(tx('距离按比例，大小放大'), 137, 26)
      text(tx('地球'), earth.y + radius + 50, 29, earth.x)
      text(tx('月球'), moon.y + radius * 0.273 + 50, 29, moon.x)
      text(tx('韦布'), webb.y + span * 0.5 + 42, 29, webb.x)
    }
  }
  return card.toDataURL('image/jpeg', 0.94)
}
