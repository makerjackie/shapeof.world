/** Split the printed card copy by visual width. Keep labels, numeric units
 * and trailing punctuation together, including routes using a middle dot. */
export function cardLines(
  measure: (text: string) => number,
  text: string,
  width: number,
  rows: number,
) {
  const parts = text.trim().match(/(?:\d+(?:[,.:]\d+)*\s?(?:km\/s|km|kg|m\/s|ms|m|s|°C|°|%)\b|[\p{Script=Latin}\p{N}'’%$¥-]+|.)[，。？！、；：》」）,.?!;:)”]*\s*(?:[·→]\s*)?/gu) ?? []
  const units = parts.flatMap(value => measure(value.trim()) > width ? Array.from(value) : [value])
  function split(max: number) {
    const lines: string[] = []
    let line = ''
    for (const unit of units) {
      if (line && measure((line + unit).trimEnd()) > max) {
        lines.push(line.trim())
        if (lines.length === rows) {
          const last = Array.from(lines[rows-1])
          while (last.length && measure(last.join('')+'…') > width) last.pop()
          lines[rows-1] = last.join('').trimEnd() + '…'
          return { lines, clipped: true }
        }
        line = ''
      }
      line += unit
    }
    if (line.trim()) lines.push(line.trim())
    return { lines, clipped: false }
  }
  const initial = split(width)
  if (initial.clipped || initial.lines.length <= 1) return initial.lines

  // Balance short captions so the last word or unit is never alone if the
  // two lines can carry similar amounts of text.
  let best = initial.lines
  let low = Math.max(...units.map(unit => measure(unit.trim()))), high = width
  while (high-low > 1) {
    const mid = (low+high)/2, result = split(mid)
    if (result.clipped || result.lines.length > initial.lines.length) low = mid
    else { high = mid; best = result.lines }
  }
  return best
}
