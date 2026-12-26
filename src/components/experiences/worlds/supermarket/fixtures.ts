import * as THREE from 'three'
import { Batch, named, plain, randomStream, type Swatch, white } from './merchandise-geometry'
import { barcode, Print } from './merchandise-print'
import { AISLES, BACK, BAYS, REGISTERS, TILL_Z, clamp, mix, smooth } from './model'

const PI = Math.PI
const ink = '#063b3b',
  jade = '#0d7769',
  mid = '#44a180',
  porcelain = '#fffbef'
const honey = '#eca763',
  ochre = '#ffc353',
  tomato = '#e65736',
  wood = '#bd7941'
const silver = '#b4c4c9',
  nearBlack = '#1a2c34',
  mint = '#a3dfba'

export const FRUIT: [number, number][] = [
  [8.04, -1.77],
  [11.43, -1.77],
  [8.04, 1.38],
  [11.43, 1.38],
]
export const BREAD = [-9.26, -6.24] as const
export const LABELS = [
  ['米面粮油', 'Staples'],
  ['酱料调味', 'Sauces'],
  ['谷物早餐', 'Cereals'],
  ['饼干零食', 'Snacks'],
  ['气泡饮料', 'Sparkling'],
  ['日用清洁', 'Home care'],
] as const

function graphics(en: boolean) {
  const p = new Print(1536)
  const lang = (a: string, b: string) => (en ? b : a)
  const fascia = (x: number, y: number, cn: string, us: string, color: string, small: string) =>
    p.tile(x, y, 504, 124, () => {
      p.rect(0, 0, 504, 124, color)
      p.rect(4, 4, 496, 3, '#ffffff54')
      p.rect(4, 117, 496, 4, '#072f3844')
      p.oval(61, 61, 39, 39, '#ffffff20')
      p.line('M42 73 Q60 64 79 43 M60 62 Q53 56 50 45 M67 55 Q75 57 83 52', porcelain, 6)
      p.oval(67, 48, 5, 11, porcelain, 0.67)
      p.type(lang(cn, us), 285, 55, en ? 48 : 52, porcelain, 340)
      p.type(small, 285, 98, 17, '#ffffffcb', 340, 630)
    })
  const market = p.tile(0, 0, 1020, 180, () => {
    p.rect(0, 0, 1020, 180, ink)
    p.oval(110, 90, 68, 68, ochre)
    p.path(
      'M109 143 C109 85 135 46 174 52 C171 98 148 124 109 143 M106 137 C105 81 82 62 48 61 C46 97 75 124 106 137',
      ink,
    )
    p.oval(109, 54, 12, 25, ink, -0.24)
    p.type(lang('青禾  MARKET', 'GROVE  MARKET'), 586, 91, 112, porcelain, 734, 830)
    p.rect(216, 150, 735, 3, '#f6d29374')
  })
  const swatches = [
    fascia(0, 184, '现烤面包', 'BAKERY', '#95412c', '06:30   /   11:00   /   16:30'),
    fascia(512, 184, '新鲜果蔬', 'PRODUCE', jade, 'F R E S H    •    D A I L Y'),
    fascia(1024, 184, '低温鲜奶', 'DAIRY', '#267793', '2 – 6 °C    /    M E A D O W'),
    fascia(0, 312, '饮料茶水', 'DRINKS', '#336583', 'T E A    /    W A T E R'),
    fascia(512, 312, '咖啡与茶', 'COFFEE & TEA', '#0b736d', 'C O F F E E    /    T E A'),
    fascia(1024, 312, '鲜花小铺', 'FLOWERS', '#bd4f3a', 'G R O V E    /    F L O R A'),
  ]
  const entrance = p.tile(1024, 0, 504, 88, () => {
    p.rect(0, 0, 504, 88, jade)
    p.type(lang('入 口    ↑', 'ENTRANCE    ↑'), 252, 48, 51, porcelain, 435)
  })
  const exit = p.tile(1024, 92, 504, 88, () => {
    p.rect(0, 0, 504, 88, tomato)
    p.type(lang('出 口    ↓', 'EXIT    ↓'), 252, 48, 51, porcelain, 430)
  })
  const aisles = LABELS.map((pair, i) =>
    p.tile((i % 3) * 512, 444 + (i > 2 ? 132 : 0), 504, 124, () => {
      p.rect(0, 0, 504, 124, ink)
      p.rect(0, 0, 138, 124, ochre)
      p.type('0' + (i + 1), 68, 65, 81, ink, 110)
      p.type(lang(pair[0], pair[1]), 329, 66, 54, porcelain, 315)
      p.rect(144, 106, 352, 3, '#e3e5cd77')
    }),
  )
  const numbers = REGISTERS.map((_, i) =>
    p.tile(i * 180, 712, 176, 176, () => {
      p.rect(0, 0, 176, 176, ink)
      p.type('0' + (i + 1), 88, 77, 95, porcelain, 135)
      p.type(lang('收 银', 'CHECKOUT'), 88, 145, 23, mint, 146)
    }),
  )
  const scale = p.tile(724, 712, 320, 202, () => {
    p.rect(0, 0, 320, 202, '#263d43')
    p.rect(9, 8, 302, 45, jade)
    p.type(lang('青禾超市', 'GROVE MARKET'), 154, 31, 25, white, 285)
    for (let i = 0; i < 3; i++) {
      p.rect(12, 65 + i * 28, 130 - i * 22, 12, '#add3c9')
      p.type(['¥ 9.80', '¥ 6.50', '¥ 5.00'][i], 250, 70 + i * 28, 18, white, 102)
    }
    p.type('¥ 21.30', 229, 171, 37, ochre, 146)
    barcode(p, 22, 155, 80, 29)
  })
  const art = p.tile(1052, 712, 472, 585, () => {
    p.rect(0, 0, 472, 585, '#ffe5b4')
    p.rect(14, 14, 444, 557, '#d6412c')
    p.type(lang('当 季 好 味', 'IN SEASON'), 235, 90, 65, '#fff7d6', 378)
    p.type('G R O V E    M A R K E T', 236, 143, 19, '#fffed7', 365)
    p.oval(173, 347, 128, 130, '#ffb024')
    p.oval(318, 399, 118, 115, '#fff1c5')
    p.oval(318, 398, 104, 101, '#ff9c16')
    for (let i = 0; i < 9; i++) {
      const a = (i * PI * 2) / 9
      p.line('M318 398 L' + (318 + 104 * Math.cos(a)) + ' ' + (398 + 101 * Math.sin(a)), '#fff2b5', 7)
    }
    p.oval(248, 229, 94, 38, ink, -0.34)
    p.oval(126, 212, 54, 25, jade, 0.45)
    p.fibres(472, 585)
  })
  const slats = p.tile(0, 918, 508, 388, () => {
    const r = randomStream(229)
    p.rect(0, 0, 508, 388, '#e9b47b')
    for (let i = 0; i < 470; i++) {
      const y = r() * 388,
        x = r() * 508
      p.line(
        'M' + x + ' ' + y + ' q80 ' + (8 * r() - 4) + ' ' + (160 + r() * 300) + ' ' + (8 * r() - 4),
        r() < 0.47 ? '#90461629' : '#ffedb537',
        1.2,
      )
    }
    for (let i = 1; i < 10; i++) p.rect(i * 51, 0, 2, 388, '#704b3550')
  })
  const screen = p.tile(520, 930, 520, 320, () => {
    p.rect(0, 0, 520, 320, ink)
    p.type(lang('今日鲜选', 'FRESH PICKS'), 260, 60, 53, porcelain, 470)
    p.rect(25, 111, 470, 2, '#ffecbc77')
    for (let i = 0; i < 3; i++) {
      p.type(
        [lang('苹果', 'Apples'), lang('香橙', 'Oranges'), lang('青苹果', 'Green apples')][i],
        55,
        150 + 58 * i,
        33,
        porcelain,
        222,
        600,
        'left',
      )
      p.type(['¥ 4.80', '¥ 9.80', '¥ 14.80'][i], 449, 150 + 58 * i, 36, ochre, 155, 680, 'right')
    }
  })
  const bag = p.tile(0, 1316, 194, 214, () => {
    p.rect(0, 0, 194, 214, '#e8bc83')
    p.oval(98, 100, 58, 58, ink)
    p.oval(110, 88, 12, 37, mint, 0.7)
    p.oval(74, 92, 10, 27, ochre, -0.7)
    p.type('GROVE', 95, 133, 21, white, 86)
    p.fibres(194, 214)
  })
  const striped = p.tile(212, 1320, 684, 190, () => {
    for (let i = 0; i < 18; i++) p.rect(i * 38, 0, 39, 190, i % 2 ? '#fff0cd' : '#d84b32')
    p.fibres(684, 190)
  })
  const open = p.tile(910, 1315, 300, 90, () => {
    p.rect(0, 0, 300, 90, jade)
    p.type(lang('营业中', 'OPEN'), 147, 47, 52, white, 248)
  })
  const closed = p.tile(910, 1412, 300, 90, () => {
    p.rect(0, 0, 300, 90, '#ae3a2d')
    p.type(lang('暂停收银', 'CLOSED'), 147, 47, 48, white, 254)
  })
  const collect = p.tile(1218, 1315, 304, 72, () => {
    p.rect(0, 0, 304, 72, jade)
    p.type(lang('自 助 存 包', 'LOCKERS'), 152, 37, 45, porcelain, 284, 640)
  })
  return {
    map: p.texture(),
    market,
    swatches,
    aisles,
    numbers,
    scale,
    art,
    slats,
    screen,
    bag,
    striped,
    open,
    closed,
    entrance,
    exit,
    collect,
  }
}
type Graphics = ReturnType<typeof graphics>

function rounded(width: number, depth: number, height: number, radius: number, tint: string) {
  const w = width / 2 - radius,
    d = depth / 2 - radius
  const s = new THREE.Shape()
  s.absarc(w, d, radius, 0, PI / 2)
  s.absarc(-w, d, radius, PI / 2, PI)
  s.absarc(-w, -d, radius, PI, PI * 1.5)
  s.absarc(w, -d, radius, PI * 1.5, 2 * PI)
  s.closePath()
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: height,
    bevelThickness: 0.045,
    bevelSize: 0.04,
    bevelSegments: 3,
    curveSegments: 8,
  })
  geo.rotateX(-PI / 2)
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: tint, roughness: 0.5 }))
  mesh.receiveShadow = true
  return mesh
}

/** Static contact around joinery and gondolas is painted into a plan-view map.
 * Unlike a screen-space halo it stays attached as the camera moves. */
function terrazzo() {
  const size = 1536,
    w = 27,
    d = 24.4,
    r = randomStream(278)
  const paper = document.createElement('canvas')
  paper.width = paper.height = size
  const c = paper.getContext('2d', { alpha: false })!
  c.fillStyle = '#aaa698'
  c.fillRect(0, 0, size, size)
  const n = 27,
    m = 25
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const dx = size / n,
        dz = size / m
      c.fillStyle = ['#dacfbf', '#ddd4c8', '#d0c9bb', '#dcd3bf', '#e0d6cc'][Math.floor(r() * 5)]
      c.fillRect(i * dx + 0.6, j * dz + 0.6, dx - 1.18, dz - 1.08)
      if (j < 5) {
        c.fillStyle = '#677f8f42'
        c.fillRect(i * dx + 0.55, j * dz + 0.6, dx - 1, dz - 1.1)
      }
    }
  for (let i = 0; i < 37000; i++) {
    c.fillStyle = r() > 0.53 ? '#584c3c19' : '#ffffff50'
    c.fillRect(r() * size, r() * size, r() * 2.5, r() * 1.45)
  }
  c.scale(size / w, size / d)
  c.translate(w / 2, d / 2)
  function patch(x: number, z: number, a: number, b: number, fill: string) {
    c.fillStyle = fill
    c.fillRect(x - a / 2, z - b / 2, a, b)
  }
  patch(0, 9.8, 27, 4.75, '#f7d8a660')
  patch(9.69, -0.25, 7.48, 6.15, '#dab17448')
  patch(-0.55, 4.02, 19.35, 0.05, '#1c704e8f')
  for (const x of REGISTERS) {
    for (let i = 0; i < 4; i++) {
      patch(x, TILL_Z - i * 1.33, 1.11, 0.05, '#2a8873af')
      patch(x, TILL_Z - i * 1.33 + 0.055, 1.13, 0.03, '#f9fff7')
    }
  }
  for (const x of [10.96, -10.91]) {
    patch(x, 11.432, 2.79, 0.945, '#154f4c')
    for (let i = 0; i < 23; i++) patch(x, 11.034 + i * 0.037, 2.63, 0.012, '#a1c9b75b')
    c.save()
    c.translate(x, 10.09)
    if (x > 0) c.rotate(PI)
    c.fillStyle = x > 0 ? '#238877' : '#e9754b'
    for (let k = 0; k < 2; k++) {
      c.beginPath()
      c.moveTo(-0.54, -0.2 + k * 0.6)
      c.lineTo(0, 0.14 + k * 0.6)
      c.lineTo(0.54, -0.2 + k * 0.6)
      c.lineTo(0.54, 0.04 + k * 0.6)
      c.lineTo(0, 0.39 + k * 0.6)
      c.lineTo(-0.54, 0.04 + k * 0.6)
      c.fill()
    }
    c.restore()
  }
  function ao(x: number, z: number, a: number, b: number, weight = 1) {
    for (let s = 20; s > 0; s--) {
      const e = s * 0.052
      c.fillStyle = 'rgba(37,34,23,' + weight * 0.13 * Math.exp(-e * 4) + ')'
      c.beginPath()
      c.roundRect(x - a / 2 - e, z - b / 2 - e, a + 2 * e, b + 2 * e, e * 0.87)
      c.fill()
    }
  }
  for (const x of AISLES) ao(x, 0.05, 1, 3.8)
  for (const [x, z] of FRUIT) ao(x, z, 2.3, 1.38)
  for (const x of BAYS) ao(x, BACK, 4.65, 1.02)
  for (const x of REGISTERS) {
    ao(x + 0.98, TILL_Z - 0.4, 0.86, 2.62)
    ao(x + 0.94, TILL_Z - 2.36, 0.582, 1.41, 0.91)
  }
  ao(-12.86, 6.72, 0.63, 4.85)
  ao(8.456, 8.63, 0.78, 1.27)
  ao(-11.996, 9.55, 0.78, 0.59)
  ao(BREAD[0], BREAD[1], 3.8, 1)
  ao(0, -7, 27, 0.12, 0.75)
  ao(0, -12.2, 27, 0.15)
  ao(0, 12.2, 17, 0.08, 0.6)
  ao(12.96, 6.5, 0.95, 5)
  ao(-13.4, 0, 0.34, 23)
  ao(13.45, 0, 0.2, 23)
  ao(-0.1, -11.47, 6, 1.3)
  ao(9.29, -10.83, 7.93, 2.6)
  ao(7.13, 8.5, 1.6, 3.33)
  const map = new THREE.CanvasTexture(paper)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  return map
}

function placard(b: Batch, x: number, y: number, z: number, w: number, h: number, uv: Swatch, tint = ink, yaw = 0) {
  b.place(x, y, z, yaw, () => {
    b.box(0, 0, 0, w + 0.048, h + 0.048, 0.077, tint)
    b.face(0, 0, 0.039, w, h, uv)
  })
}
function pole(b: Batch, x: number, y: number, z: number, r: number, h: number, color: string, sides = 10) {
  b.place(x, y, z, 0, () =>
    b.turned(
      sides,
      [
        [0, r, r],
        [h, r, r],
      ],
      color,
    ),
  )
}

/** Belt, laser scanner, register, bag well, receipt printer and pole display. */
function checkoutStation(b: Batch, art: Graphics, i: number) {
  const x = REGISTERS[i] + 0.94,
    z = TILL_Z - 0.21
  b.place(x, 0, z, 0, () => {
    b.box(0, 0.086, 0, 0.76, 0.17, 2.62, nearBlack)
    b.box(0, 0.495, 0, 0.84, 0.75, 2.7, jade, plain, 0.59, 1)
    b.box(0, 0.832, 0, 0.872, 0.079, 2.75, ink)
    b.box(0, 0.881, 0, 0.9, 0.043, 2.75, silver)
    b.box(0, 0.923, -0.669, 0.77, 0.045, 1.36, '#233539')
    for (let j = 0; j < 23; j++) b.box(0, 0.946, -1.318 + j * 0.057, 0.73, 0.005, 0.006, '#425555')
    for (const side of [-1, 1]) {
      b.box(0.42 * side, 0.93, 0, 0.073, 0.11, 2.73, porcelain)
      b.box(0.424 * side, 0.993, 0, 0.07, 0.02, 2.76, silver)
      b.box(0.439 * side, 0.718, 0, 0.021, 0.048, 2.69, ochre)
    }
    b.box(0, 0.935, 0.202, 0.63, 0.064, 0.33, '#1b2327')
    b.box(0, 0.968, 0.202, 0.41, 0.015, 0.254, '#384a50')
    b.box(0, 0.98, 0.202, 0.026, 0.009, 0.217, '#ff4a32')
    b.box(0, 0.915, 0.83, 0.73, 0.046, 0.801, '#dce4e1')
    for (let j = 0; j < 6; j++) b.box(0, 0.943, 0.53 + 0.091 * j, 0.67, 0.012, 0.023, '#bcc8c6')
    b.box(0.466, 0.85, 0.55, 0.32, 0.162, 0.46, nearBlack)
    pole(b, 0.478, 0.921, 0.502, 0.04, 0.3, silver)
    b.place(
      0.473,
      1.23,
      0.498,
      1.17,
      () => {
        b.box(0, 0, 0, 0.362, 0.262, 0.068, nearBlack)
        b.face(0, 0, 0.035, 0.334, 0.234, art.scale)
        b.box(0, -0.15, 0, 0.236, 0.037, 0.16, ink)
      },
      -0.14,
    )
    b.box(0.26, 0.996, 0.096, 0.16, 0.15, 0.161, porcelain)
    b.box(0.26, 1.079, 0.096, 0.137, 0.018, 0.02, '#0c2730')
    b.place(0.26, 1.145, 0.063, 0, () => b.box(0, 0, 0, 0.094, 0.139, 0.002, white), -0.47)
    pole(b, -0.32, 0.994, -0.046, 0.022, 0.188, nearBlack)
    b.place(
      -0.302,
      1.17,
      -0.04,
      -1.86,
      () => {
        b.box(0, 0, 0, 0.149, 0.206, 0.059, nearBlack)
        b.box(0, 0.033, 0.033, 0.12, 0.097, 0.024, '#75e0cc')
        for (let j = 0; j < 3; j++)
          b.box(-0.044 + j * 0.044, -0.058, 0.034, 0.028, 0.034, 0.014, j === 2 ? mid : silver)
      },
      -0.62,
    )
    b.box(0, 0.42, 1.357, 0.765, 0.571, 0.03, mint)
    b.face(0, 0.45, 1.379, 0.438, 0.438, art.numbers[i])
    b.place(0, 0, 0, Math.PI, () => b.face(0, 0.477, 1.355, 0.466, 0.466, art.numbers[i]))
    b.place(0.07, 0.948, 0.957, -0.25, () => {
      b.box(0, 0.16, 0, 0.251, 0.318, 0.18, '#dba565')
      b.face(0, 0.16, 0.091, 0.25, 0.31, art.bag)
      b.box(0, 0.32, 0, 0.238, 0.006, 0.168, '#94633d')
      for (const q of [-0.065, 0.065]) {
        for (const a of [-0.057, 0.057]) b.box(a, 0.36, q, 0.011, 0.081, 0.012, '#b6804d')
        b.box(0, 0.395, q, 0.126, 0.015, 0.014, '#aa7040')
      }
    })
    pole(b, 0.345, 0.97, -1.207, 0.034, 1.378, nearBlack)
    pole(b, 0.345, 0.97, -1.207, 0.025, 1.472, porcelain)
    b.box(0.345, 2.362, -1.207, 0.515, 0.535, 0.166, ink)
    b.face(0.345, 2.362, -1.122, 0.494, 0.498, art.numbers[i])
    b.place(0.345, 2.362, -1.207, PI, () => b.face(0, 0, 0.085, 0.494, 0.498, art.numbers[i]))
    b.box(0.345, 2.61, -1.207, 0.558, 0.063, 0.19, porcelain)
  })
}

function tills(scene: THREE.Group, art: Graphics, mat: THREE.Material) {
  const desks = new Batch(),
    enabled = new Batch(),
    dark = new Batch(),
    goods = new Batch()
  for (let i = 0; i < REGISTERS.length; i++) checkoutStation(desks, art, i)
  desks.add(scene, mat)
  for (const [batch, open] of [
    [enabled, true],
    [dark, false],
  ] as const) {
    batch.box(0.345, 2.69, -1.207, 0.52, 0.114, 0.172, open ? '#65f39b' : '#ff473d')
    for (const sign of [-1, 1]) {
      batch.place(0.345, 1.974, -1.136, sign === 1 ? 0 : PI, () => {
        batch.box(0, 0, 0, 0.62, 0.191, 0.038, nearBlack)
        batch.face(0, 0, 0.022, 0.61, 0.178, open ? art.open : art.closed)
      })
    }
    if (!open) {
      pole(batch, -1.41, 0.005, -1.3, 0.038, 0.866, silver)
      pole(batch, -1.41, 0.005, -1.3, 0.139, 0.048, nearBlack)
      batch.box(-0.97, 0.85, -1.3, 0.996, 0.132, 0.076, '#fbf1dd')
      for (let j = 0; j < 6; j++)
        batch.place(-1.362 + j * 0.155, 0.85, -1.3, 0, () => batch.box(0, 0, 0, 0.079, 0.146, 0.079, tomato), 0, 0.32)
    }
  }
  const tray = named('Shopping basket on the belt')
  goods.box(0.155, 0.084, -0.12, 0.16, 0.168, 0.095, ochre)
  goods.box(0.155, 0.097, -0.123, 0.162, 0.077, 0.1, tomato)
  goods.place(-0.075, 0, -0.27, 0.23, () => {
    goods.turned(
      9,
      [
        [0, 0.051, 0.051],
        [0.137, 0.051, 0.051],
        [0.17, 0.024, 0.024],
        [0.205, 0.022, 0.022],
      ],
      '#36775c',
    )
    goods.turned(
      9,
      [
        [0.05, 0.052, 0.052],
        [0.13, 0.052, 0.052],
      ],
      '#f1d88b',
    )
    pole(goods, 0, 0.198, 0, 0.025, 0.032, tomato)
  })
  goods.place(-0.139, 0.009, -0.04, 0, () =>
    goods.turned(
      10,
      [
        [0, 0.029, 0.03],
        [0.042, 0.064, 0.055],
        [0.094, 0.047, 0.046],
        [0.11, 0.017, 0.019],
      ],
      '#e65434',
    ),
  )
  goods.add(tray, mat)
  const active = named('Open lane'),
    closed = named('Closed lane')
  enabled.add(active, mat)
  dark.add(closed, mat)
  const lightMaterial = (color: string) => new THREE.MeshBasicMaterial({ color })
  const openLight = lightMaterial('#56fb9c'),
    darkLight = lightMaterial('#ff4a35')
  const light = new THREE.BoxGeometry(0.56, 0.074, 0.185)
  for (const [group, mat] of [
    [active, openLight],
    [closed, darkLight],
  ] as const) {
    const m = new THREE.Mesh(light, mat)
    m.position.set(0.345, 2.738, -1.207)
    group.add(m)
  }
  const lanes = REGISTERS.map((x, i) => {
    const item = tray.clone(),
      on = active.clone(),
      off = closed.clone()
    for (const obj of [item, on, off]) {
      obj.position.set(x + 0.94, 0, TILL_Z - 0.21)
      scene.add(obj)
    }
    item.position.y = 0.955
    item.rotation.y = i * 0.04
    return { item, on, off }
  })
  return (n: number, time: number, occupied: readonly boolean[]) => {
    for (let i = 0; i < lanes.length; i++) {
      const { item, on, off } = lanes[i]
      on.visible = i < n
      off.visible = !on.visible
      item.visible = on.visible && !!occupied[i]
      item.position.z = TILL_Z - 1.12 + ((time * 0.23 + i * 0.42) % 1) * 1.06
    }
  }
}

/** Springy wire buckets and distinct petals, all batched with the store shell. */
function flowerStand(b: Batch, art: Graphics) {
  const r = randomStream(9383)
  b.place(12.8, 0, 6.8, -PI / 2, () => {
    b.box(0, 0.3, 0, 5.0, 0.59, 0.89, ink)
    b.box(0, 0.64, 0, 5.1, 0.096, 1.08, wood, art.slats)
    b.box(0, 0.27, 0.452, 4.92, 0.3, 0.024, jade)
    for (let k = 0; k < 9; k++) {
      const x = (k - 4) * 0.545
      b.place(x, 0.68, 0, 0, () => {
        b.turned(
          12,
          [
            [0, 0.17, 0.17],
            [0.34, 0.232, 0.232],
            [0.373, 0.241, 0.241],
            [0.391, 0.23, 0.23],
          ],
          k % 2 ? silver : '#e9e5cd',
        )
        b.turned(
          12,
          [
            [0.389, 0.223, 0.223],
            [0.394, 0.223, 0.223],
          ],
          ink,
        )
        const tint = ['#ffbe21', '#f44a54', '#ffa190', '#ffeeda', '#d85673', '#a66ccb'][k % 6]
        for (let j = 0; j < 11; j++) {
          const t = r() * 2 * PI,
            radius = Math.sqrt(r()) * 0.263,
            dx = radius * Math.sin(t),
            dz = radius * Math.cos(t),
            h = 0.67 + r() * 0.3
          b.turned(
            4,
            [
              [0.391, 0.008, 0.008, dx * 0.43, dz * 0.43],
              [h, 0.007, 0.007, dx, dz],
            ],
            '#33734d',
          )
          b.place(
            dx,
            h,
            dz,
            t,
            () => {
              b.turned(
                7,
                [
                  [-0.041, 0.042, 0.042],
                  [0.026, 0.074, 0.074],
                  [0.044, 0.029, 0.029],
                ],
                tint,
                undefined,
                0,
                true,
                false,
              )
              b.turned(
                6,
                [
                  [0.044, 0.034, 0.034],
                  [0.055, 0.024, 0.024],
                ],
                '#ffce4c',
              )
            },
            0.23,
          )
        }
      })
    }
    placard(b, 0, 2.08, -0.424, 2.3, 0.569, art.swatches[5], wood)
  })
}

function plant(b: Batch, x: number, z: number, size: number, r: () => number) {
  b.place(x, 0, z, 0, () => {
    b.turned(
      12,
      [
        [0, 0.33 * size, 0.33 * size],
        [0.51 * size, 0.438 * size, 0.438 * size],
        [0.64 * size, 0.45 * size, 0.45 * size],
      ],
      '#b86440',
    )
    b.turned(
      12,
      [
        [0.63 * size, 0.425 * size, 0.425 * size],
        [0.652 * size, 0.42 * size, 0.42 * size],
      ],
      '#58422e',
    )
    for (let i = 0; i < 30; i++) {
      const a = r() * 2 * PI
      const y = (0.34 + r() * 0.86) * size
      b.place(
        0,
        0.643 * size,
        0,
        a,
        () => {
          b.turned(
            5,
            [
              [0, 0.02, 0.02],
              [y * 0.59, 0.143 * size, 0.027 * size, 0, y * 0.19],
              [y, 0.001, 0.001, 0, y * 0.46],
            ],
            [jade, '#629b4a', '#97bc52', '#2d8453', '#2e6443'][i % 5],
            undefined,
            0,
            false,
            false,
          )
        },
        0.25 * r(),
      )
    }
  })
}

/** A bank of lockers beside the exit. */
function pickup(b: Batch, art: Graphics) {
  b.place(-12.866, 0, 6.724, PI / 2, () => {
    b.box(0, 0.064, 0, 4.726, 0.128, 0.57, nearBlack)
    b.box(0, 1, 0, 4.831, 1.802, 0.638, ink)
    b.box(0, 1.932, 0, 4.881, 0.104, 0.701, wood, art.slats)
    b.box(0, 2.137, 0, 4.819, 0.313, 0.608, jade)
    b.face(0, 2.142, 0.307, 1.234, 0.285, art.collect)
    for (let col = 0; col < 9; col++) {
      const x = (col - 4) * 0.529
      if (col === 4) {
        b.box(0, 0.996, 0.344, 0.516, 1.79, 0.074, porcelain)
        b.box(0, 1.28, 0.407, 0.381, 0.346, 0.093, nearBlack)
        b.face(0, 1.28, 0.455, 0.332, 0.216, art.scale)
        b.box(0, 0.945, 0.398, 0.252, 0.112, 0.076, ink)
        b.box(0, 0.952, 0.44, 0.173, 0.02, 0.021, tomato)
        b.face(0, 0.575, 0.385, 0.176, 0.181, art.bag)
        continue
      }
      for (let row = 0; row < 4; row++) {
        const y = 0.354 + row * 0.441
        b.box(x, y, 0.344, 0.516, 0.428, 0.064, row === 2 ? ochre : row === 1 ? '#e8e1cd' : porcelain)
        b.box(x + 0.188, y, 0.382, 0.037, 0.127, 0.021, nearBlack)
        b.box(x + 0.188, y + 0.038, 0.396, 0.022, 0.034, 0.012, (col + row) % 4 ? mid : tomato)
        b.box(x - 0.169, y + 0.13, 0.382, 0.119, 0.038, 0.016, jade)
        for (let i = 0; i < 3; i++) b.box(x, y - 0.143 + i * 0.027, 0.379, 0.166, 0.008, 0.01, '#8e918a')
      }
    }
    for (const side of [-1, 1]) {
      b.box(side * 2.346, 2.137, 0.312, 0.018, 0.261, 0.015, ochre)
      b.box(side * 1.493, 2.137, 0.312, 1.498, 0.026, 0.015, '#8adcac')
    }
  })
}

/** Stacked baskets in a wheeled metal caddy. */
function basketReturn(b: Batch, x: number, z: number) {
  const steel = '#829597'
  b.place(x, 0, z, 0, () => {
    b.box(0, 0.097, 0, 0.739, 0.059, 0.574, nearBlack)
    for (const s of [-1, 1])
      for (const t of [-1, 1]) {
        b.box(0.291 * s, 0.053, t * 0.198, 0.087, 0.106, 0.064, nearBlack)
        pole(b, s * 0.354, 0.116, t * 0.256, 0.022, 0.883, steel, 6)
      }
    for (let i = 0; i < 13; i++) {
      const y = 0.144 + 0.047 * i
      b.box(0, y, 0, 0.574, 0.091, 0.408, jade)
      b.box(0, y + 0.057, 0, 0.643, 0.034, 0.457, i % 2 ? jade : '#176658')
      b.box(0, y + 0.046, 0.221, 0.217, 0.019, 0.033, ochre)
    }
    b.box(0, 0.785, 0, 0.57, 0.012, 0.403, '#154b47')
    for (const s of [-1, 1]) {
      b.box(0, 0.802, 0.176 * s, 0.559, 0.025, 0.03, ochre)
      b.box(0.354 * s, 1.012, 0, 0.047, 0.048, 0.56, steel)
    }
  })
}

function trolleyPark(b: Batch) {
  b.place(7.02, 0, 8.16, PI, () => {
    for (const q of [-0.61, 0.61]) {
      for (const z of [-1.31, 1.31]) pole(b, q, 0.005, z, 0.036, 0.89, silver)
      b.box(q, 0.872, 0, 0.078, 0.076, 2.71, silver)
    }
    for (let j = 0; j < 8; j++) {
      b.place(0, 0, -1.29 + 0.28 * j, 0, () => {
        for (const side of [-1, 1]) {
          b.box(side * 0.28, 0.181, 0.45, 0.033, 0.052, 0.93, silver)
          b.box(side * 0.29, 0.572, 0.023, 0.032, 0.794, 0.039, silver)
          b.place(
            side * 0.28,
            0.094,
            0.055,
            0,
            () =>
              b.turned(
                8,
                [
                  [-0.031, 0.088, 0.088],
                  [0.031, 0.088, 0.088],
                ],
                nearBlack,
              ),
            0,
            PI / 2,
          )
          b.box(side * 0.291, 0.83, 0.451, 0.026, 0.032, 0.889, silver)
          b.box(side * 0.291, 0.46, 0.451, 0.023, 0.021, 0.866, silver)
          for (let n = 0; n < 9; n++) b.box(side * 0.291, 0.65, 0.058 + 0.1 * n, 0.013, 0.365, 0.016, silver)
        }
        b.box(0, 0.966, 0, 0.65, 0.052, 0.051, tomato)
        b.box(0, 0.743, 0.019, 0.567, 0.113, 0.026, jade)
        for (let n = 0; n < 5; n++) b.box(0, 0.49 + 0.078 * n, 0.89, 0.59, 0.016, 0.013, silver)
      })
    }
  })
}

function frame(b: Batch, glass: Batch, x: number, z: number, w: number, h: number, yaw: number, count: number) {
  b.place(x, 0, z, yaw, () => {
    b.box(0, 0.135, 0, w, 0.27, 0.162, ink)
    b.box(0, h - 0.06, 0, w, 0.12, 0.153, ink)
    b.box(0, 1.01, 0, w, 0.081, 0.117, jade)
    for (let i = 0; i <= count; i++) b.box((i / count - 0.5) * w, h * 0.5, 0, 0.081, h, 0.111, silver)
  })
  glass.place(x, 0, z, yaw, () => glass.box(0, h / 2, 0, w, h, 0.021, '#98d7d8'))
}
function architecture(group: THREE.Group, mat: THREE.Material, art: Graphics) {
  const walls = new Batch(),
    shell = new Batch(),
    glass = new Batch(),
    front = new Batch(),
    pane = new Batch(),
    r = randomStream(753)
  // The side wall is cut low toward the entrance to keep sight lines open.
  for (const sign of [-1, 1]) {
    const shell = walls
    const x = sign * 13.41
    shell.box(x, 1.26, -3.81, 0.17, 2.52, 6.34, porcelain)
    shell.box(x, 2.57, -3.81, 0.212, 0.144, 6.34, jade)
    shell.box(x, 0.254, -3.81, 0.221, 0.508, 6.34, ink)
    for (let i = 0; i < 35; i++) shell.box(x - sign * 0.094, 1.44, -6.84 + 0.178 * i, 0.03, 1.93, 0.037, '#dfd4b3')
    placard(shell, x - sign * 0.165, 1.45, -2.45, 1.316, 1.65, art.art, ink, (-sign * PI) / 2)
    frame(shell, glass, x, 5.738, 12.83, 2.34, PI / 2, 7)
    shell.box(x, 2.43, 5.738, 0.28, 0.148, 12.96, ink)
    shell.box(x, 2.536, 5.738, 0.29, 0.077, 12.99, honey)
    for (let i = 0; i < 4; i++) {
      const z = 1.19 + i * 3.63
      shell.box(x - sign * 0.108, 1.224, z, 0.277, 2.462, 0.31, porcelain)
      shell.box(x - sign * 0.108, 0.37, z, 0.328, 0.752, 0.36, jade)
    }
  }
  // Crockery, oven doors and the scalloped sunshade above the bakehouse.
  walls.place(BREAD[0], 0, -6.85, 0, () => {
    const shell = walls
    shell.box(0, 1.36, 0, 6.75, 2.72, 0.132, wood, art.slats)
    for (const side of [-1, 1]) {
      const xx = side * 2.57
      shell.box(xx, 1.163, 0.349, 1.05, 2.31, 0.596, '#504037')
      for (let k = 0; k < 4; k++) {
        shell.box(xx, 0.466 + k * 0.495, 0.695, 0.931, 0.431, 0.13, silver)
        shell.box(xx, 0.468 + k * 0.495, 0.766, 0.823, 0.343, 0.052, '#61422f')
        shell.box(xx, 0.424 + k * 0.495, 0.796, 0.786, 0.072, 0.027, '#eda351')
        shell.box(xx, 0.604 + k * 0.495, 0.824, 0.72, 0.027, 0.062, '#191f24')
      }
    }
    shell.place(
      0,
      2.5,
      0.766,
      0,
      () => {
        shell.box(0, 0, 0, 6.55, 0.105, 1.54, '#fffaf3', art.striped)
        shell.box(0, -0.127, 0.732, 6.55, 0.252, 0.098, '#fffaf3', art.striped)
        for (let i = 0; i < 18; i++) {
          shell.place(
            -3.094 + i * 0.364,
            -0.232,
            0.745,
            0,
            () => {
              shell.turned(
                12,
                [
                  [-0.046, 0.18, 0.105],
                  [0.046, 0.18, 0.105],
                ],
                i % 2 ? '#fff0cd' : '#d84b32',
              )
            },
            PI / 2,
          )
        }
      },
      0.19,
    )
    placard(shell, 0, 2.804, 0.56, 3.01, 0.726, art.swatches[0], '#682f1f')
  })
  // Shop windows, floating entrance canopy and an original house mark.
  frame(front, pane, 0, 12.12, 18.42, 2.43, 0, 10)
  for (const s of [-1, 1]) {
    frame(front, pane, s * 12.94, 12.12, 0.991, 2.43, 0, 1)
    const x = s * 10.84
    front.box(x, 2.477, 12.09, 3.26, 0.212, 0.212, ink)
    placard(front, x, 2.486, 12.26, 2.474, 0.411, s > 0 ? art.entrance : art.exit)
    placard(front, x, 2.486, 11.926, 2.474, 0.411, s > 0 ? art.entrance : art.exit, ink, PI)
    for (const q of [-1, 1]) {
      front.box(x + q * 1.539, 1.23, 12.115, 0.169, 2.46, 0.18, ink)
      front.box(x + q * 1.539, 0.27, 12.115, 0.217, 0.54, 0.23, ochre)
    }
  }
  front.box(0, 2.557, 12.154, 18.65, 0.336, 0.581, jade)
  front.box(0, 2.722, 12.154, 18.65, 0.114, 0.89, porcelain)
  for (const s of [-1, 1]) front.box(s * 6.84, 2.605, 12.606, 4.82, 0.043, 0.05, ochre)
  front.box(0, 2.226, 12.293, 8.77, 1.516, 0.598, ink)
  front.face(0, 2.228, 12.6, 8.61, 1.483, art.market)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      front.box(s * (4.67 + i * 0.486), 2.028, 12.229, 0.181, 0.877, 0.156, wood)
      front.box(s * (4.67 + i * 0.486), 2.028, 12.306, 0.142, 0.88, 0.074, honey)
    }
    plant(shell, s * 8.413, 12.78, 0.86, r)
    plant(shell, s * 12.68, 12.91, 1.22, r)
    plant(shell, s * 13.94, -5.573, 0.94, r)
  }
  for (const x of [-19.89, -17.52, -15.15]) {
    shell.box(x, 0.005, -7.51, 1.18, 0.014, 0.09, porcelain)
    shell.box(x, 0.005, -11.62, 1.18, 0.014, 0.09, porcelain)
  }
  for (const x of [-12, -5, 3, 11]) {
    shell.box(x, 0.017, 14.26, 3.91, 0.04, 0.282, porcelain)
    for (let j = 0; j < 5; j++)
      shell.box(x - 1.499 + j * 0.745, 0.043, 14.262, 0.32, 0.023, 0.291, j % 2 ? nearBlack : ochre)
  }
  // Produce scale and small overhead price board.
  shell.place(13.071, 0, 1.81, -PI / 2, () => {
    pole(shell, 0, 0.025, 0, 0.046, 2.14, silver)
    placard(shell, 0, 1.98, 0, 1.49, 0.903, art.screen)
    shell.box(0, 0.85, 0.1, 0.781, 0.2, 0.622, mint)
    shell.box(0, 0.957, 0.112, 0.793, 0.045, 0.576, silver)
    shell.box(0, 0.449, 0.047, 0.583, 0.814, 0.422, ink)
    shell.place(0.18, 1.075, 0.32, 0, () => shell.face(0, 0, 0, 0.224, 0.137, art.scale), -0.3)
  })
  placard(shell, 13.144, 2.146, -4.73, 3.286, 0.787, art.swatches[1], ink, -PI / 2)
  for (let i = 0; i < AISLES.length; i++) {
    const x = AISLES[i]
    for (const s of [-1, 1]) pole(shell, x, 1.45, 0.903 + s * 0.083, 0.022, 0.574, silver, 6)
    placard(shell, x, 2.046, 1.152, 1.724, 0.42, art.aisles[i], porcelain)
  }
  trolleyPark(shell)
  pickup(shell, art)
  basketReturn(shell, 8.456, 8.94)
  basketReturn(shell, 8.456, 8.288)
  basketReturn(shell, -11.996, 9.552)
  flowerStand(shell, art)
  shell.add(group, mat)
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#dafbff',
    vertexColors: true,
    transparent: true,
    opacity: 0.24,
    roughness: 0.18,
    metalness: 0.1,
    depthWrite: false,
  })
  const edges = named('Side walls & awning')
  walls.add(edges, mat)
  glass.add(edges, glassMat, false, false)
  group.add(edges)
  const facade = named('Shopfront')
  front.add(facade, mat)
  pane.add(facade, glassMat, false, false)
  group.add(facade)
  const doors = [-10.84, 10.84].map((x) =>
    [-1, 1].map((s) => {
      const leaf = named('Sliding door')
      const g = new Batch(),
        t = new Batch()
      for (const side of [-1, 1]) g.box(side * 0.68, 1.15, 0, 0.063, 2.286, 0.078, silver)
      g.box(0, 0.15, 0, 1.38, 0.24, 0.074, ink)
      g.box(0, 1.02, 0, 1.352, 0.083, 0.075, ochre)
      g.box(0, 2.272, 0, 1.37, 0.062, 0.071, silver)
      g.add(leaf, mat, false)
      t.box(0, 1.14, 0, 1.355, 2.22, 0.026, '#9cced3')
      t.add(leaf, glassMat, false, false)
      leaf.position.set(x + s * 0.695, 0, 12.012)
      facade.add(leaf)
      return { leaf, x, s }
    }),
  )
  return { facade, doors, edges }
}

export function createStore(en: boolean) {
  const group = named('Grove Market')
  const art = graphics(en)
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: art.map, roughness: 0.57, metalness: 0.071 })
  const base = rounded(30.86, 27.67, 0.79, 0.98, '#194944')
  base.position.set(0, -1.01, 0.711)
  group.add(base)
  const deck = rounded(30.79, 27.62, 0.165, 0.95, '#dfceab')
  deck.position.set(0, -0.219, 0.711)
  group.add(deck)
  const bay = rounded(11.24, 6.37, 0.71, 0.743, '#34605a')
  bay.position.set(-16.779, -0.999, -9.465)
  group.add(bay)
  const road = rounded(11.17, 6.31, 0.23, 0.71, '#757d73')
  road.position.set(-16.78, -0.287, -9.465)
  group.add(road)
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(27, 24.4),
    new THREE.MeshStandardMaterial({
      map: terrazzo(),
      roughness: 0.47,
      metalness: 0.046,
    }),
  )
  ground.receiveShadow = true
  ground.rotation.x = -PI / 2
  group.add(ground)
  const { facade, doors, edges } = architecture(group, mat, art)
  const setTills = tills(group, art, mat)
  const headings = [2, 3, 4].map((id, i) => {
    const signage = named('Bay fascia')
    const b = new Batch()
    for (const s of [-1, 1]) pole(b, s * 1.78, i === 0 ? 2.07 : 1.445, -0.05, 0.033, i === 0 ? 0.58 : 1.034, silver)
    placard(b, 0, 2.545, 0.01, 2.872, 0.677, art.swatches[id], porcelain)
    b.add(signage, mat)
    group.add(signage)
    return signage
  })
  const street = new Batch()
  for (let i = 0; i < 5; i++) {
    street.box(-17.83 + i * 0.82, 0.013, -7.036, 0.367, 0.022, 0.935, '#e4d2a2')
    street.box(-17.83 + i * 0.82, 0.013, -11.914, 0.367, 0.022, 0.681, '#e4d2a2')
  }
  for (const z of [-11.638, -7.522]) {
    for (const x of [-14.139, -15.42]) {
      pole(street, x, 0, z, 0.12, 0.13, nearBlack)
      pole(street, x, 0.125, z, 0.073, 0.744, ochre)
      for (let i = 0; i < 2; i++) pole(street, x, 0.19 + i * 0.277, z, 0.076, 0.134, nearBlack)
    }
  }
  street.add(group, mat)
  return {
    group,
    headings,
    setTills,
    edges,
    updateDoors(enter: number, exit: number, cut: number) {
      const s = 1 - 0.963 * smooth(cut)
      facade.scale.y = s
      facade.visible = s > 0.065
      for (let i = 0; i < 2; i++)
        for (const { leaf, s: sign, x } of doors[i]) {
          leaf.position.x = x + sign * mix(0.711, 1.977, clamp(i ? enter : exit))
        }
    },
  }
}
