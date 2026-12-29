import * as T from 'three'
import { randomSequence, type UV } from './architecture-batch'
import { lampLight } from './architecture-light'

function panel(x: number, y: number, w: number, h: number): UV {
  return [(x + 3) / 1024, 1 - (y + h - 3) / 1024, (x + w - 3) / 1024, 1 - (y + 3) / 1024]
}

const shopfronts = [
  ['听 雨 书 局', 'RAIN BOOKS', '#213135', '#ffe6b7'],
  ['潮 汐 咖 啡', 'TIDE COFFEE', '#81422c', '#ffe4b2'],
  ['南 岸 小 馆', 'SOUTH QUAY', '#d99855', '#32271f'],
  ['湾 区 花 房', 'BAY FLORIST', '#1d5454', '#e2eacd'],
]
export const panels = {
  shops: shopfronts.map((_, i) => panel(0, 112 * i, 512, 112)),
  stop: panel(512, 0, 512, 96),
  map: panel(512, 96, 256, 352),
  poster: panel(768, 96, 256, 352),
  wall: panel(0, 448, 672, 384),
  blinds: panel(0, 832, 672, 192),
  wave: panel(672, 448, 352, 576),
}

/** All the lettering, posters, route markings and books share one locally drawn atlas. */
export function streetPrint() {
  const sheet = document.createElement('canvas')
  sheet.width = sheet.height = 1024
  const c = sheet.getContext('2d')!
  const rnd = randomSequence(4738)
  function rect(x: number, y: number, w: number, h: number, fill: string | CanvasGradient) {
    c.fillStyle = fill
    c.fillRect(x, y, w, h)
  }
  function dot(x: number, y: number, r: number, fill: string) {
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fillStyle = fill
    c.fill()
  }
  function text(x: number, y: number, copy: string, size: number, fill: string, width: number, weight = 600) {
    c.font = weight + ' ' + size + 'px "PingFang SC","Microsoft YaHei",sans-serif'
    c.fillStyle = fill
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(copy, x, y, width)
  }

  shopfronts.forEach(([cn, en, ground, ink], i) => {
    const y = i * 112
    rect(0, y, 512, 112, ground)
    text(286, y + 43, cn, 51, ink, 365)
    text(286, y + 86, en.split('').join(' '), 16, ink, 360, 520)
    c.save()
    c.translate(75, y + 54)
    c.strokeStyle = ink
    c.fillStyle = ink
    c.lineWidth = 4
    if (i === 0) {
      for (const side of [-1, 1]) {
        c.beginPath()
        c.moveTo(0, -13)
        c.quadraticCurveTo(side * 10, -23, side * 26, -19)
        c.lineTo(side * 26, 16)
        c.quadraticCurveTo(side * 12, 13, 0, 21)
        c.closePath()
        c.stroke()
      }
    } else if (i === 1) {
      c.beginPath()
      c.arc(17, 3, 10, -Math.PI / 2, Math.PI / 2)
      c.stroke()
      c.beginPath()
      c.arc(-2, -5, 20, 0, Math.PI)
      c.fill()
      for (const x of [-10, 0, 10]) rect(x, -23, 3, 12, ink)
      rect(-27, 19, 52, 4, ink)
    } else if (i === 2) {
      c.beginPath()
      c.arc(0, 1, 26, 0, Math.PI)
      c.fill()
      c.rotate(-.4)
      rect(-18, -12, 49, 4, ink)
      rect(-17, -21, 49, 4, ink)
    } else {
      for (let k = 0; k < 6; k++) {
        dot(0, 16, 8, ink)
        c.rotate(Math.PI / 3)
      }
      dot(0, 0, 5, ink)
    }
    c.restore()
  })

  rect(512, 0, 512, 96, '#123f4a')
  rect(512, 0, 95, 96, '#d49750')
  text(559, 49, '06', 48, '#fffce3', 73)
  text(713, 36, '潮 湾 大 道', 34, '#eff9da', 207)
  text(713, 73, 'TIDEWATER AVE', 18, '#ebf9db', 207)
  text(919, 47, 'M12   B67', 27, '#ffe49d', 163)

  rect(512, 96, 256, 352, '#c5d5c9')
  rect(512, 96, 256, 48, '#195960')
  text(640, 120, '潮湾   ·   TRANSIT', 21, '#faf9df', 228)
  for (let row = 0; row < 4; row++) {
    const y = 166 + row * 70
    const color = ['#1f828a', '#b97541', '#526174', '#388072'][row]
    rect(527, y - 9, 43, 18, color)
    text(548, y, row < 2 ? 'M12' : 'B67', 13, '#f5f7ea', 36)
    text(663, y, row % 2 ? '←   06:30 – 23:00' : '06:00 – 23:30   →', 13, '#344952', 162)
    rect(527, y + 28, 223, 3, color)
    for (let i = 0; i < 9; i++) {
      dot(530 + i * 27, y + 30, 5, color)
      dot(530 + i * 27, y + 30, 2, '#f6f5e4')
      rect(525 + i * 27, y + 42, 9 + rnd() * 10, 3, '#617673')
    }
  }

  rect(768, 96, 256, 352, '#db8b56')
  dot(899, 253, 94, '#f1c292')
  for (let i = 0; i < 7; i++) {
    const x = 783 + 31 * i
    const y = 300 - 45 * Math.sin(i * 2.75 + 1.4) - 6 * i
    rect(x, y, 26, 417 - y, i % 2 ? '#27434b' : '#32525a')
    for (let f = 0; f < 12; f++) rect(x + 3, y + 9 * f, 16, 1.5, '#eac39d')
  }
  rect(768, 361, 256, 87, '#203f48')
  text(896, 389, '城   市   之   夜', 26, '#f4e6cd', 224)
  text(896, 420, 'CITY NIGHTS', 16, '#f4e6cd', 194)

  // Each bookcase bay is set back from the window in the scene.
  const spines = ['#9f4c32', '#ffbd56', '#403637', '#d86f44', '#325252', '#957257', '#e6c897']
  rect(0, 448, 672, 384, '#473026')
  for (let i = 0; i < 6; i++) {
    const y = 448 + i * 64
    for (let x = 5; x < 651;) {
      const h = 29 + rnd() * 24, w = 6 + rnd() * 8
      rect(x, y + 57 - h, w, h, spines[Math.floor(rnd() * spines.length)])
      rect(x + 1, y + 61 - h, w - 2, 4, '#ffe29e')
      if (rnd() > .48) rect(x + 1, y + 49, w - 2, 3, '#472319')
      x += w + 1
    }
    const light = c.createLinearGradient(0, y, 0, y + 60)
    light.addColorStop(0, '#ffbb68cb')
    light.addColorStop(.35, '#ffb96033')
    light.addColorStop(1, '#140b0866')
    rect(0, y, 672, 61, light)
    rect(0, y + 57, 672, 7, '#3a2017')
    rect(0, y + 57, 672, 2, '#bc7644')
  }
  for (let x = 0; x < 672; x += 168) rect(x, 448, 8, 384, '#452717')
  rect(0, 832, 672, 192, '#926443')
  for (let x = 0; x < 672; x += 12) {
    rect(x, 832, 5, 192, '#573c2d')
    rect(x + 5, 832, 2, 192, '#eba867')
  }
  rect(672, 448, 352, 576, '#224e55')
  dot(847, 659, 123, '#efb268')
  for (let i = 0; i < 6; i++) {
    const y = 790 + i * 37
    c.beginPath()
    c.moveTo(672, y)
    c.bezierCurveTo(823, y - 18, 813, y - 110, 1024, y - 115)
    c.lineTo(1024, 1024)
    c.lineTo(672, 1024)
    c.fillStyle = ['#7eb7aa', '#57989a', '#387b83', '#2f686e', '#295360', '#223f4c'][i]
    c.fill()
  }
  text(848, 913, '潮   湾', 49, '#ffedc8', 280)
  text(848, 971, 'T I D E W A T E R   B A Y', 18, '#ffedc8', 282)
  const map = new T.CanvasTexture(sheet)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return lampLight(new T.MeshBasicMaterial({ map, vertexColors: true, side: T.DoubleSide }), true)
}
