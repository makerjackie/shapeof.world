// The near knoll spans the lens. Its profile is expressed in thousandths of
// picture height, so the observer remains just under 4% in both orientations.
export function campsite(width: number, height: number, close = 1) {
  const canvas = document.createElement('canvas')
  const w = (1000 * width) / height
  canvas.width = Math.min(4096, Math.ceil(w * 3))
  canvas.height = 480
  const c = canvas.getContext('2d')!
  c.scale(canvas.width / w, 3)
  c.translate(w * 0.674, 64)
  let seed = 3839
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  // Stay within the texture at the edges, even on ultrawide screens.
  const hill = (x: number) =>
    51 * (1 - Math.exp(-((x / 200) ** 2))) +
    11 * Math.tanh(-x / 540) +
    8 * Math.sin(-x * 0.015) +
    Math.min(1, Math.abs(x) * 0.01) * (3 * Math.sin(x * 0.053) + 1.35 * Math.cos(x * 0.17))
  const ink = '#030409'
  const path = (d: string, paint: string | CanvasGradient = ink) => {
    c.fillStyle = paint
    c.fill(new Path2D(d))
  }
  // Dome lit from inside. Ridge seam, fly, opening, and a faint rim on the
  // ground. Leave a gap of unlit grass between the tent and the figure.
  c.save()
  const site = 65 + 33 * (close - 1)
  c.translate(site, hill(site))
  c.rotate(0.101)
  c.scale(0.94 * close, 0.97 * close)
  const ember = c.createRadialGradient(-5, -6, 1, -5, -6, 35)
  ember.addColorStop(0, '#ffd488')
  ember.addColorStop(0.24, '#bf793c')
  ember.addColorStop(0.51, '#824126')
  ember.addColorStop(0.83, '#471f14')
  ember.addColorStop(1, '#25120c')
  path('M-33 1 Q-22 -20 -7 -20 Q15 -21 29 1 Z', ember)
  path('M-33 1 Q-21 -20 -6 -20 Q-19 -17 -20 2 Z', '#080611b0')
  path('M-6 -20 Q9 -16 18 3 L15 4 Q7 -15 -6 -20', '#170608af')
  path('M-16 1 Q-9 -21 6 -14 Q-7 -18 -11 1 Z', '#e7af7a85')
  path('M-7 -18 Q4 -15 8 1 L7 1 Q3 -13 -7 -18', '#feae5363')
  path('M-21 0 L-7 -18 L-19 0 M-6 -17 L4 -4 L10 0 Z', '#5b1b144f')
  path('M-6 -20 Q-1 -23 7 -19 L14 -17 L9 -15 Z M13 -14 L32 2 L30 2 Z')
  c.restore()
  // Weight on the right foot. Head tipped back and a little left, a raised
  // jacket collar, relaxed elbows, loose trouser cuffs and offset boots.
  c.save()
  c.scale(0.192 * close, 0.192 * close)
  path(
    'M-15 -158 L-14 -167 L-20 -176 L-15 -179 C-17 -198 -1 -204 11 -198 C19 -194 20 -183 16 -177 L14 -167 L18 -165 L15 -158 Z',
  )
  path(
    'M-29 -145 L-27 -159 Q-22 -169 -17 -168 L12 -171 L22 -166 L22 -161 L29 -157 L33 -150 L35 -128 L39 -108 L33 -93 L27 -86 L26 -76 L21 -73 L23 -56 L22 -49 L24 -19 L21 -13 L24 -7 L33 -4 L33 1 L8 1 L7 -9 L4 -11 L7 -16 L3 -36 L4 -45 L-2 -73 L-6 -74 L-13 -52 L-13 -45 L-18 -28 L-19 -19 L-23 -14 L-21 -9 L-25 -3 L-49 -3 L-48 -7 L-39 -11 L-38 -17 L-35 -19 L-36 -24 L-32 -41 L-31 -49 L-27 -70 L-28 -81 L-32 -84 L-33 -96 L-38 -109 L-31 -131 Z',
  )
  path('M21 -155 Q30 -149 29 -109 L25 -101 L31 -110 L27 -141 Z M16 -63 L21 -20 L19 -49 Z', '#93502b72')
  c.restore()
  c.fillStyle = ink
  c.beginPath()
  c.moveTo(-w, 120)
  for (let i = -Math.ceil(w * 0.675); i <= w * 0.33 + 1; i += 0.38) {
    const y = hill(i)
    c.lineTo(i, y + rand() * 1.4 - 1)
    if (rand() < 0.48) {
      const height = (0.4 + Math.min(1, Math.abs(i) * 0.03)) * (1 + Math.sin(i * 0.22 + 2) * 0.55)
      c.lineTo(i + rand() * 2 - 0.4, y - height * rand() * 3.15)
      c.lineTo(i + 0.18, y)
    }
  }
  c.lineTo(w, 120)
  c.fill()
  const spill = c.createRadialGradient(site - 4, hill(site), 1, site, hill(site), 36 * close)
  spill.addColorStop(0, '#ffad5448')
  spill.addColorStop(0.33, '#db652223')
  spill.addColorStop(1, '#fe831a00')
  c.globalCompositeOperation = 'source-atop'
  c.scale(1, 0.33)
  c.fillStyle = spill
  c.fillRect(site - 56, hill(site) * 3 - 2, 112, 51)
  return canvas
}
