import * as T from 'three'
import { Street, randomSequence, type Point, type UV } from './architecture-batch'

const palmStrip = [0.013, .527, .99, .985] as const
const leaves: UV = [.012, .014, .492, .486]
const blade: UV = [.51, .096, .99, .421]
const turn = Math.PI * 2

/** An areca frond, a small spray of broad leaves and a split banana leaf. */
function leafPrint() {
  const rnd = randomSequence(1092)
  const sheet = document.createElement('canvas')
  sheet.width = sheet.height = 512
  const c = sheet.getContext('2d')!
  function lance(x: number, y: number, x2: number, y2: number, w: number, shade: string) {
    const a = Math.atan2(y2 - y, x2 - x), l = Math.hypot(y2 - y, x2 - x)
    c.save()
    c.translate(x, y)
    c.rotate(a)
    c.fillStyle = shade
    c.beginPath()
    c.moveTo(0, 0)
    c.bezierCurveTo(l * .25, -w, l * .83, -w, l, 0)
    c.bezierCurveTo(l * .6, w * .7, l * .13, w, 0, 0)
    c.fill()
    c.restore()
  }
  const greens = ['#73995c', '#55805a', '#84a65a', '#a7bb6c', '#478061']
  for (let i = 0; i < 52; i++) {
    const k = i / 52
    for (const side of [-1, 1]) {
      const x = 13 + k * 470, span = 96 * (.48 + .52 * Math.sin(k * Math.PI)) * (1 - k ** 5)
      lance(x, 125, x + (65 + rnd() * 45) * (1 - k ** 4), 125 + (span + rnd() * 13) * side, 4 + rnd() * 5, greens[i % 5])
    }
  }
  lance(9, 125, 504, 125, 5, '#b6ba6a')
  for (let i = 0; i < 11; i++) {
    const a = rnd() * turn, l = 36 + rnd() * 64
    const x = 128 + Math.cos(a) * l, y = 384 + Math.sin(a) * l
    lance(128, 384, x, y, 2, '#55734a')
    for (let j = 0; j < 15; j++) {
      const b = turn * rnd()
      const dist = 17 + rnd() * 19
      const d = .6 + rnd() * .42
      const bx = 128 + (x - 128) * d, by = 384 + (y - 384) * d
      lance(bx, by, T.MathUtils.clamp(bx + Math.cos(b) * dist, 12, 244),
        T.MathUtils.clamp(by + Math.sin(b) * dist, 268, 502), 5 + rnd() * 6, greens[j % 5])
    }
  }
  lance(263, 384, 506, 384, 88, '#a3b758')
  for (let i = 0; i < 16; i++) {
    const x = 274 + i * 13
    for (const side of [-1, 1]) lance(x, 384, x + 28, 384 + side * Math.sin(i / 16 * Math.PI) * 76, 9, greens[i % 5])
  }
  lance(262, 384, 505, 384, 3, '#cddd7a')
  for (let i = 0; i < 5; i++) {
    const x = 282 + 47 * i
    for (let k = 0; k < 11; k++) {
      const a = k / 11 * turn
      lance(x, 489, x + Math.sin(a) * 19, 489 + Math.cos(a) * 19, 7, k % 3 ? '#fff6de' : '#ffcd79')
    }
    c.fillStyle = '#ffc34c'
    c.beginPath()
    c.arc(x, 489, 6, 0, turn)
    c.fill()
  }
  const map = new T.CanvasTexture(sheet)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

function palm(s: Street, x: number, y: number, z: number, h: number, rnd: () => number, mobile: boolean) {
  const dx = (rnd() - .5) * .86
  let prev: Point = [x, y, z]
  for (let i = 1; i <= 11; i++) {
    const k = i / 11
    const next: Point = [x + Math.sin(k * 1.77) * dx, y + h * k, z + .32 * k * k]
    s.rod(prev, next, (.144 - .054 * k) * (h / 6) ** .35, i % 2 ? 0x76634a : 0x685844)
    prev = next
  }
  const [cx, cy, cz] = prev
  s.rod([cx, cy - .5, cz], [cx, cy + .26, cz], .156, 0x778640)
  const count = mobile ? 14 : 23
  for (let i = 0; i < count; i++) {
    const a = i * 2.4 + rnd() * .25, cs = Math.cos(a), sn = Math.sin(a)
    const k = i / count
    const spread = (1.76 + rnd() * .91) * (.94 - .81 * k ** 3) * (h / 6) ** .65
    const drop = (k - .61) * 2.81 * (h / 6) ** .65
    const slope = (rnd() - .5) * 2
    const width = .39 + rnd() * .19
    function edge(t: number, side: number): Point {
      const w = side * width * (.38 + .62 * Math.sin(t * 2.52))
      return [
        cx + cs * spread * t - sn * w,
        cy + t * drop + 3.23 * t * (1 - t) + w * slope,
        cz + sn * spread * t + cs * w,
      ]
    }
    const segments = mobile ? 3 : 5
    for (let seg = 0; seg < segments; seg++) {
      const u = seg / segments, v = (seg + 1) / segments
      const uv: UV = [.013 + .977 * u, palmStrip[1], .013 + .977 * v, palmStrip[3]]
      s.leaves.quad(edge(u, -1), edge(v, -1), edge(v, 1), edge(u, 1), k < .3 ? 0x93aea1 : 0xd5edb6, uv, 1.12 + k)
    }
  }
}

function canopy(s: Street, x: number, y: number, z: number, h: number, rnd: () => number, mobile: boolean) {
  s.rod([x, y, z], [x, y + h * .76, z], .129, 0x614c3b)
  const n = mobile ? 12 : 20
  for (let i = 0; i < n; i++) {
    const angle = i * 2.4, k = i / n, reach = (1.14 + rnd() * .68) * (1 - .89 * k ** 4)
    const u = x + reach * Math.cos(angle), w = z + reach * Math.sin(angle)
    const v = y + h * (.59 + .37 * k) + rnd() * .32
    s.rod([x, v - 1.16, z], [u, v, w], .041, 0x514d37)
    for (let j = 0; j < (mobile ? 6 : 12); j++) {
      const a = j * 2.4 + k
      const px = u + (rnd() - .5) * .78, pz = w + (rnd() - .5) * .78
      const dx = Math.sin(a) * .64, dz = Math.cos(a) * .64
      const dy = rnd() * .44 + .18, tilt = rnd() - .5
      const py = v + rnd() * .54
      s.leaves.quad(
        [px - dx - tilt, py - dy, pz - dz - tilt], [px + dx - tilt, py - dy, pz + dz - tilt],
        [px + dx + tilt, py + dy, pz + dz + tilt], [px - dx + tilt, py + dy, pz - dz + tilt],
        j % 3 ? 0x8fcfa9 : 0xdacf91, leaves, .68 + k,
      )
    }
  }
}

function planter(s: Street, x: number, y: number, z: number, w: number, rnd: () => number, mobile: boolean) {
  if (y < 1) s.footprint(x, z, w * 1.19, 1.23, 1.38)
  s.box(x, y + .184, z, w, .368, .87, 0xa9a294)
  s.box(x, y + .37, z, w + .06, .084, .96, 0xd3ccbd)
  s.box(x, y + .41, z, w - .13, .1, .786, 0x392c26)
  const count = Math.floor((mobile ? 7 : 13) * w)
  for (let i = 0; i < count; i++) {
    const a = rnd() * turn
    const u = x + (rnd() - .5) * (w - .33), v = y + .44, p = z + (rnd() - .5) * .58
    const l = .21 + rnd() * .47, sn = Math.sin(a), cs = Math.cos(a)
    const rise = l * .33 + rnd() * .29
    const r = .116 + rnd() * .129
    s.leaves.quad(
      [u - r * sn, v, p + r * cs], [u + l * cs - r * sn, v + rise, p + l * sn + r * cs],
      [u + l * cs + r * sn, v + rise, p + l * sn - r * cs], [u + r * sn, v, p - r * cs],
      i % 3 ? 0x88cda3 : 0xb2d893, i % 5 ? blade : leaves, 1.24,
    )
  }
}

export function greenery(s: Street, mobile: boolean) {
  const rnd = randomSequence(58943)
  for (const x of [-55.6, -42.4, -30.1, -18.54, -5.81, 5.38, 16.65, 26.7, 37.15, 48.63, 57.9]) {
    const z = -8
    s.footprint(x, z, 1.89, 1.67, 1)
    s.footprint(x - .4, z - .38, 3.05, 2.94, .52)
    s.box(x, .171, z, 1.46, .025, 1.46, 0x262e2c)
    for (let i = -4; i <= 4; i++) s.box(x + i * .15, .185, z, .073, .014, 1.43, 0x414b4e)
    if ([-42.4, -18.54, 16.65, 37.15, 57.9].includes(x)) canopy(s, x, .17, z, 4.7 + rnd() * 1.17, rnd, mobile)
    else palm(s, x, .17, z, 5.32 + rnd() * 1.4, rnd, mobile)
  }
  for (const x of [-51, -38, -28.7, -20.4, -4.56, 10.38, 18.3, 28, 39.36, 49.92]) planter(s, x, .16, -10.82, 2.11, rnd, mobile)
  for (const x of [-45, -34, 44.9, 54.7]) planter(s, x, 4.67, -14.32, 6.7, rnd, mobile)
  for (const x of [18.3, 30.18]) palm(s, x, .16, -14.26, 7, rnd, mobile)

  const wind = { value: 0 }
  const material = new T.MeshLambertMaterial({
    map: leafPrint(), color: 0xf4f6e6, vertexColors: true, alphaToCoverage: true, alphaTest: .24, side: T.DoubleSide,
  })
  material.onBeforeCompile = shader => {
    shader.uniforms.uWind = wind
    shader.vertexShader = 'uniform float uWind;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      float leafWind = sin(.8 * uWind + .53 * position.x) + .4 * sin(1.83 * uWind + position.z);
      transformed.x += .053 * smoothstep(1., 7., position.y) * leafWind;
    `)
  }
  return { material, wind }
}
