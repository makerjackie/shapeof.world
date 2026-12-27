import { barcode, Print } from './merchandise-print'

const blue = '#073572'
const cobalt = '#135ab4'
const cream = '#fffdf4'
const teal = '#124d4c'

/** The truck and the cartons carry the same dairy crest. */
function crest(p: Print, en: boolean, x: number, y: number, scale: number) {
  const c = p.ctx
  c.save()
  c.translate(x, y)
  c.scale(scale, scale)
  p.path('M-110 0 H110 V76 Q107 114 0 122 Q-107 114 -110 76Z', blue)
  p.line('M-101 0 V75 Q-99 105 0 113 Q99 105 101 75 V0', '#5090d8', 2)
  p.path('M-45 39 L-10 14 L8 26 L24 18 L47 39 Q26 28 10 35 L-10 24Z', cream)
  p.type(en ? 'MEADOW' : '牧 野', 0, 73, en ? 37 : 51, cream, 178, 900)
  c.restore()
}

function trailer(p: Print, en: boolean) {
  p.rect(0, 0, 1024, 416, p.gradient(['#fffef9', '#d6effa', '#8dcbef'], 846, 373))
  p.oval(793, 124, 78, 78, '#ffc846')
  p.path('M390 346 L559 211 L607 228 L745 85 L819 166 L847 154 L1024 287 V420 H390Z', '#5599cc')
  p.path(
    'M606 230 L745 85 L819 166 L849 154 L909 197 L850 175 L818 188 L770 146 L782 172 L744 139 L722 153 L713 142 L686 190 L688 172Z',
    cream,
  )
  p.path('M285 371 Q418 280 487 302 L596 235 L658 269 L855 195 L966 240 L1024 213 V416 H260Z', '#2174a4')
  p.path('M0 361 Q375 369 538 306 Q747 206 1024 274 V416 H0Z', '#26825e')
  p.path('M0 341 Q317 364 590 289 Q767 245 1024 347 V416 H0Z', '#9ac849')
  p.path('M0 368 Q448 418 733 327 Q961 273 1024 303 V416 H0Z', '#60ad55')
  p.path('M0 386 Q372 438 694 387 T1024 374 V416 H0Z', cream)
  p.path('M0 395 Q352 447 701 398 T1024 383 V416 H0Z', cobalt)
  for (const [x, y, h] of [
    [549, 296, 48],
    [572, 290, 76],
    [600, 287, 46],
    [905, 317, 73],
    [939, 316, 116],
    [973, 307, 88],
  ]) {
    p.path('M' + x + ' ' + (y - h) + 'l' + 0.33 * h + ' ' + h + 'h-' + 0.66 * h + 'Z', '#07574e')
  }
  p.oval(753, 344, 106, 8, '#398948')
  for (const x of [689, 707, 798, 816]) {
    p.rect(x, 301, 8, 42, cream)
    p.rect(x, 338, 9, 5, blue)
  }
  p.path('M669 284 Q668 253 726 261 L804 250 L827 263 L823 302 Q804 324 713 314 Q657 315 669 284Z', cream)
  p.path('M671 271 Q690 254 729 262 Q714 279 720 287 Q703 300 687 284 Q678 283 676 303 Q665 289 671 271Z', blue)
  p.path(
    'M725 316 Q732 291 744 301 Q767 295 761 316Z M763 257 Q766 273 785 271 Q795 277 801 294 L828 267 L806 250Z',
    blue,
  )
  p.line('M675 266 Q655 264 653 310', blue, 3)
  p.oval(829, 253, 27, 36, cream)
  p.oval(802, 228, 15, 7, blue, 0.45)
  p.oval(852, 228, 15, 7, blue, -0.45)
  p.oval(819, 248, 10, 12, blue)
  p.oval(820, 248, 2.8, 3, cream)
  p.oval(841, 248, 2.5, 3.2, blue)
  p.oval(831, 276, 21, 13, '#ffb792')
  for (const x of [824, 838]) p.oval(x, 274, 2, 2.7, blue)
  crest(p, en, 267, 0, 1.05)
  p.type(en ? 'FRESH MILK' : '鲜 牛 奶', 265, 208, en ? 84 : 104, blue, 461, 900)
  p.type(en ? 'COLD DELIVERY    2–6 °C' : '冷 藏 配 送    2–6 °C', 264, 295, 33, cobalt, 400, 750)
}

export function shippingLabels(en: boolean) {
  const p = new Print(1280)
  function tile(x: number, y: number, w: number, h: number, draw: () => void) {
    const [u, v, r, t] = p.tile(x, y, w, h, draw)
    return [u, v, r - u, t - v]
  }
  function station(x: number, y: number, code: string, name: string, color: string) {
    return tile(x, y, 416, 112, () => {
      p.rect(0, 0, 416, 112, color)
      p.rect(14, 14, 84, 84, cream)
      p.type(code, 56, 58, 49, color, 70, 900)
      p.type(name, 259, 58, en ? 39 : 46, cream, 277, 800)
      p.rect(109, 14, 2, 84, '#fffffe77')
    })
  }
  function batch(x: number, a: boolean) {
    return tile(x, 550, 320, 112, () => {
      const ink = a ? '#522500' : cream
      p.rect(0, 0, 320, 112, a ? '#ffad43' : '#1268b7')
      p.type(a ? 'A' : 'B', 41, 57, 75, ink, 72, 900)
      p.type(a ? (en ? 'FIRST OUT' : '优先出库') : en ? 'LATER' : '后到期', 191, 36, 31, ink, 202, 810)
      barcode(p, 96, 65, 191, 26)
    })
  }
  function monitor(x: number, program: string) {
    return tile(x, 683, 384, 210, () => {
      p.rect(0, 0, 384, 210, '#082633')
      p.rect(0, 0, 384, 46, '#135464')
      p.oval(29, 23, 8, 8, '#99ffc8')
      p.type(program, 205, 25, 25, '#defff4', 296, 700)
      p.type('4.0', 143, 114, 116, '#69f3dc', 212, 700)
      p.type('°C', 294, 106, 52, '#adf6e4', 82)
      for (let k = 0; k < 16; k++) p.rect(26 + 21 * k, 182, 16, 8, k < 8 ? '#6afac8' : '#2f5b63')
    })
  }
  const uv = {
    truck: tile(0, 0, 1024, 416, () => trailer(p, en)),
    receive: station(0, 427, '01', en ? 'RECEIVING' : '收 货 区', teal),
    cold: station(424, 427, '02', en ? 'COLD ROOM' : '冷 藏 库', '#0a5182'),
    reserve: station(848, 427, '03', en ? 'DRY STORE' : '常 温 库', teal),
    early: batch(0, true),
    late: batch(332, false),
    trip: monitor(0, en ? 'AT DELIVERY' : '到货测温'),
    temp: monitor(398, en ? 'COLD ROOM' : '冷库温度'),
    milk: tile(1034, 0, 220, 416, () => {
      p.rect(0, 0, 220, 416, cream)
      crest(p, en, 110, 0, 0.52)
      p.type(en ? 'FRESH' : '鲜牛奶', 110, 119, en ? 47 : 61, blue, 196, 900)
      p.type(en ? 'MILK' : 'FRESH MILK', 110, 177, en ? 55 : 23, cobalt, 181, 900)
      p.oval(164, 248, 34, 34, '#ffc846')
      p.path('M0 304 L94 214 L198 281 L220 255 V416 H0Z', '#5697c7')
      p.path('M51 256 L94 214 L145 247 L110 236 L106 246 L87 235 L75 248Z', cream)
      p.path('M0 289 Q123 342 220 277 V416 H0Z', '#60ad55')
      p.rect(0, 356, 220, 60, cobalt)
      p.type('2–6 °C', 57, 388, 23, cream, 96)
      p.type('1 L', 169, 388, 34, cream, 72)
    }),
    carton: tile(804, 686, 456, 200, () => {
      p.rect(0, 0, 456, 200, '#fffcf2')
      p.type('↑↑', 76, 73, 88, teal, 113)
      p.type('B  ·  0726', 286, 46, 46, teal, 226)
      p.rect(167, 87, 246, 7, teal)
      p.type('12 × 1 L', 284, 139, 45, teal, 223)
      barcode(p, 27, 135, 99, 45)
    }),
    board: tile(0, 904, 430, 322, () => {
      p.rect(0, 0, 430, 322, '#fefdf7')
      p.rect(0, 0, 430, 69, teal)
      p.type(en ? 'TRIP LOG' : '运输温度记录', 165, 36, 34, cream, 268, 800)
      p.type('°C', 373, 36, 30, cream, 46)
      for (const y of [111, 164, 217]) {
        p.type(String(6 - ((y - 111) / 53) * 2), 41, y, 20, teal, 22)
        p.rect(61, y, 338, 2, '#b3cfd8')
      }
      p.rect(61, 112, 338, 104, '#d7f6dd7f')
      p.line(
        'M62 160 L94 164 L126 152 L146 150 L168 168 L205 171 L233 161 L250 174 L273 160 L299 162 L321 153 L341 157 L359 168 L396 164',
        cobalt,
        5,
      )
      p.type(en ? '0 min' : '0 分', 94, 248, 20, teal, 83)
      p.type(en ? '60 min' : '60 分', 361, 248, 20, teal, 77)
      barcode(p, 52, 279, 220, 28)
      p.type('4.0 °C', 348, 292, 24, teal, 94)
    }),
    caution: tile(693, 550, 556, 112, () => {
      p.rect(0, 0, 556, 112, '#ffb635')
      for (let x = -56; x < 540; x += 93) p.path('M' + x + ' 0 h47 l56 112 h-47 Z', '#263334')
    }),
    passage: tile(463, 919, 372, 144, () => {
      p.rect(0, 0, 372, 144, teal)
      p.type(en ? 'STAFF ONLY' : '员工通道', 185, 73, 48, cream, 318, 800)
    }),
    barcode: tile(850, 919, 368, 128, () => {
      p.rect(0, 0, 368, 128, cream)
      barcode(p, 18, 11, 332, 71)
      p.type('03  ·  126  ·  030', 184, 107, 19, teal, 321)
    }),
    van: tile(477, 1092, 353, 151, () => {
      p.rect(0, 0, 353, 151, cream)
      crest(p, en, 177, 0, 1.14)
    }),
  }
  return { map: p.texture(), uv }
}

export type Label = keyof ReturnType<typeof shippingLabels>['uv']
