/** A fictional bedside display. Values and relative phases are chosen for a
 * legible diagram, not fitted to a recording. Both the audible tick and the
 * newest trace sample use the same simulation time in seconds. */
export const pulseRate = 72, breathRate = 15
const rPeak = .371
export const beatNumber = (t: number) => Math.floor(t * pulseRate / 60 - rPeak)
const tau = Math.PI * 2

export function vitalTrace(channel: number, t: number) {
  if (channel === 2) return .442 * Math.sin(t * tau * breathRate / 60)
  const beat = t * pulseRate / 60
  const k = beat - Math.floor(beat)
  const bell = (u: number, r: number) => Math.exp(-(((k - u) / r) ** 2))
  if (channel === 1) {
    // A smooth optical pulse, drawn with a small delay after each R peak.
    const cycle = beat - .518 - Math.floor(beat - .518)
    const a = cycle * 7.6
    return -.32 + .949 * a * a * Math.exp(2 - 2 * a)
      + .213 * Math.exp(-(((cycle - .387) / .077) ** 2))
  }
  return .1 * bell(.19, .041) - .21 * bell(.34, .022) + .91 * bell(rPeak, .013)
    - .28 * bell(.4, .018) + .23 * bell(.636, .083)
}

export function paintMonitor(c: CanvasRenderingContext2D, t: number) {
  c.fillStyle = '#041119'; c.fillRect(0, 0, 512, 320)
  c.fillStyle = '#122730'
  for (let x = 5; x < 395; x += 20) c.fillRect(x, 8, 1, 291)
  for (let y = 8; y < 300; y += 20) c.fillRect(4, y, 388, 1)
  c.fillStyle = '#183541'
  c.fillRect(404, 5, 2, 291)
  c.lineJoin = 'round'
  for (let j = 0; j < 3; j++) {
    const top = 100 * j
    c.fillStyle = c.strokeStyle = ['#7bef9f', '#65d5f2', '#ffd85a'][j]
    c.lineWidth = 3
    c.font = '600 59px Helvetica, sans-serif'
    c.fillText([String(pulseRate), '98', String(breathRate)][j], 422, 69 + top)
    c.font = '600 17px Helvetica, sans-serif'
    c.fillText(['ECG', 'SpO₂', 'RESP'][j], 10, 23 + top)
    c.fillText(['bpm', '%', '/min'][j], 450, 88 + top)
    c.beginPath()
    for (let x = 5; x <= 394; x++) {
      const q = vitalTrace(j, t - (394 - x) / 82)
      c.lineTo(x, 65 + top - q * 47)
    }
    c.stroke()
    c.beginPath()
    c.arc(394, 65 + top - vitalTrace(j, t) * 47, 4, 0, tau)
    c.fill()
  }
  c.fillStyle = beatNumber(t - .107) !== beatNumber(t) ? '#a3ffb1' : '#2c6f58'
  c.beginPath(); c.arc(382, 15, 6, 0, tau); c.fill()
  c.fillStyle = '#51b8a7'; c.fillRect(10, 304, 492, 3)
}

export function standBy(c: CanvasRenderingContext2D, chinese: boolean) {
  c.fillStyle = '#0b1e2b'; c.fillRect(0, 0, 512, 320)
  c.strokeStyle = c.fillStyle = '#78d6cf'
  c.lineWidth = 10; c.lineCap = 'round'
  c.beginPath(); c.arc(256, 120, 47, -.318 * Math.PI, 1.318 * Math.PI); c.stroke()
  c.beginPath(); c.moveTo(256, 62); c.lineTo(256, 114); c.stroke()
  c.textAlign = 'center'; c.font = '500 41px Helvetica, sans-serif'
  c.fillText(chinese ? '待机' : 'STANDBY', 256, 245)
}
