import type { Lang } from '../contract'
import { finish, view, type Page } from './state'

/** The picture on a share card: the sentence as it stands, in the type of the page.
 * The card trims the sides and fades the bottom, so the words keep well inside. */
export function postcard(lang: Lang, p: Page): string | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d')
  if (!g) return null
  canvas.width = 1200
  canvas.height = 900
  g.fillStyle = '#f4f5f3'
  g.fillRect(0, 0, 1200, 900)
  const plain = p.at === 'two' || p.at === 'same'
  const rows = (plain ? [0, 1] : [p.verb]).map(verb => {
    const base = { verb, gone: plain ? [] : p.gone, tail: plain ? [] : p.tail }
    return view(lang, { ...base, tail: base.tail.length || p.at === 'look' ? base.tail : finish(lang, base) }).units.filter(u => !u.gone)
  })
  const lines = rows.flatMap(row => { const cut = row.findIndex(u => u.kind === 'word') + 1; return cut < row.length ? [row.slice(0, cut), row.slice(cut)] : [row] })
  const font = (size: number) => `900 ${size}px "Shape Heavy", "Songti SC", Georgia, serif`
  const text = (row: typeof lines[number]) => row.map(u => u.text).join('').trimStart()
  g.font = font(100)
  const size = Math.min(170, 100 * 900 / Math.max(...lines.map(row => g.measureText(text(row)).width)), 600 / lines.length / 1.24)
  g.font = font(size)
  g.textBaseline = 'middle'
  lines.forEach((row, i) => {
    let x = 150
    const y = 390 + (i - (lines.length - 1) / 2) * size * 1.24
    row.forEach((u, j) => {
      const word = j ? u.text : u.text.trimStart()
      g.fillStyle = u.kind === 'word' ? '#cf1f2b' : '#17181a'
      g.fillText(word, x, y)
      x += g.measureText(word).width
    })
  })
  return canvas.toDataURL('image/jpeg', .88)
}
