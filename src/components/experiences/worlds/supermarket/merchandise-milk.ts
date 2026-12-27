import * as THREE from 'three'
import { Batch, named, plain, white } from './merchandise-geometry'
import { barcode, Print } from './merchandise-print'

const navy = '#073572'
const cobalt = '#135ab4'
const paper = '#fffdf4'
const grass = '#60ad55'

function meadow(p: Print) {
  // Layers of sky, a snow line and the pastures on the front panel.
  p.rect(0, 0, 512, 960, p.gradient(['#eff9ff', '#fffef2', '#addef9', '#4cb5d6'], 0, 775))
  p.oval(382, 491, 72, 72, '#ffc846')
  p.path('M-12 516 Q-2 498 20 501 Q46 447 77 485 Q96 481 111 505 Q154 504 167 520 Z', '#f9ffff')
  p.path('M391 541 Q418 501 443 523 Q482 469 531 520 V543 Z', '#fffaed')
  p.path('M0 607 L126 534 155 549 239 455 340 560 361 544 512 620 V770 H0Z', '#548dc3')
  p.path('M175 527 L239 455 322 541 287 524 271 535 247 501 235 521 225 505 190 535 197 511Z', '#fafdfd')
  p.path('M0 575 L48 557 154 621 223 563 307 618 412 567 512 593 V724 H0Z', '#2779a9')
  p.path('M0 670 Q235 569 512 638 V860 H0Z', '#3f9c72')
  p.path('M0 643 Q200 709 512 651 V918 H0Z', '#abd258')
  for (const [x, y, s] of [
    [23, 699, 78],
    [50, 699, 109],
    [81, 693, 59],
    [466, 681, 94],
    [492, 679, 54],
  ]) {
    p.path('M' + x + ' ' + (y - s) + 'l' + 0.31 * s + ' ' + s + 'h-' + 0.62 * s + 'Z', '#096354')
    p.rect(x - 2, y, 4, 10, '#287546')
  }
  p.path('M0 810 Q179 733 300 794 Q403 823 512 727 V960 H0Z', grass)
  p.oval(248, 787, 174, 15, '#397f42')
  for (let i = 0; i < 9; i++) {
    const x = 16 + ((i * 47) % 480),
      y = 774 + Math.sin(i * 3) * 22
    p.oval(x, y, 6, 3, '#ffed8c')
  }
  // A grazing Holstein, drawn as the mark of this fictional dairy.
  p.line('M145 662 Q104 680 110 736 M110 731 L102 750', navy, 7)
  for (const x of [158, 196, 287, 327]) {
    p.path('M' + x + ' 703 h23 l-8 82 h-15Z', x === 158 || x === 287 ? paper : '#91adba')
    p.rect(x, 776, 16, 12, navy)
  }
  p.oval(183, 742, 28, 12, '#efad91')
  p.path('M128 679 C131 626 224 633 276 644 L344 626 Q378 684 333 724 Q298 748 196 742 Q117 744 128 679Z', paper)
  p.path('M134 660 Q168 629 219 639 Q198 655 208 675 Q212 695 181 697 Q155 699 145 729 Q114 703 134 660 Z', navy)
  p.path('M225 741 Q213 720 226 696 Q244 685 268 703 Q284 716 277 740Z', navy)
  p.path('M267 644 Q265 667 293 668 Q330 668 337 712 L361 661 344 626Z', navy)
  p.oval(313, 607, 28, 11, navy, 0.58)
  p.oval(416, 607, 30, 12, navy, -0.56)
  p.path('M334 617 Q309 602 329 576 Q330 594 349 594 L388 594 Q409 594 406 575 Q423 606 395 618Z', '#ddb777')
  p.path('M315 624 Q361 565 413 619 L403 694 Q364 727 327 696Z', paper)
  p.oval(340, 635, 21, 26, navy, -0.45)
  p.oval(342, 634, 5, 6, paper)
  p.oval(390, 636, 6, 7, navy)
  p.oval(367, 685, 42, 24, '#ffb29e')
  p.oval(348, 680, 4, 6, navy, -0.3)
  p.oval(386, 680, 4, 6, navy, 0.3)
  p.line('M359 696 Q367 700 376 696', navy, 3)
  p.path('M0 813 Q120 848 253 825 T512 805 V960 H0Z', paper)
  p.path('M0 827 Q120 861 253 838 T512 818 V960 H0Z', cobalt)
}

function logo(p: Print, en: boolean) {
  p.path('M114 0 H398 V99 Q389 158 256 160 Q123 158 114 99Z', navy)
  p.line('M126 6 V97 Q136 143 256 148 Q373 143 386 97 V6', '#6badea', 3)
  p.path('M199 50 L242 19 L264 34 L285 23 L313 50 Q284 36 268 45 L242 32Z', paper)
  p.type(en ? 'MEADOW' : '牧 野', 256, 98, en ? 49 : 69, paper, 230, 850)
}

function laminate(p: Print) {
  p.fibres(512, 960)
  // Subtle print folds along the cardboard edges and the sealed bottom.
  const g = p.ctx.createLinearGradient(0, 0, 512, 0)
  for (const [t, c] of [
    [0, '#122c5030'],
    [0.016, '#fffef33b'],
    [0.045, '#00234d00'],
    [0.85, '#fff5ea0a'],
    [0.975, '#fffef34a'],
    [1, '#0b294f36'],
  ] as const)
    g.addColorStop(t, c)
  p.rect(0, 0, 512, 960, g)
  p.rect(0, 938, 512, 3, '#0b1c4036')
  p.rect(0, 942, 512, 3, '#faffff4a')
}

function artwork(en: boolean) {
  const p = new Print(1536)
  const front = p.tile(0, 0, 512, 960, () => {
    meadow(p)
    logo(p, en)
    if (en) {
      p.type('FRESH', 255, 243, 94, navy, 425, 900)
      p.type('MILK', 255, 354, 143, navy, 420, 900)
    } else {
      p.type('鲜牛奶', 256, 281, 141, navy, 445, 900)
      p.type('F R E S H   M I L K', 256, 398, 37, cobalt, 396, 850)
    }
    p.type(en ? 'PASTEURISED' : '巴氏杀菌乳', 37, 894, 36, paper, 302, 750, 'left')
    p.type('1 L', 467, 887, 72, paper, 115, 900, 'right')
    laminate(p)
  })
  const side = p.tile(512, 0, 512, 960, () => {
    p.rect(0, 0, 512, 960, paper)
    logo(p, en)
    p.type(en ? 'KEEP COLD' : '请冷藏', 256, 244, 56, navy, 412)
    p.rect(46, 292, 420, 174, '#e0f2fa')
    p.line('M123 404 V340 Q103 301 83 340 V404', cobalt, 9)
    p.oval(103, 417, 27, 25, cobalt)
    p.line('M103 409 V370', cobalt, 10)
    p.type('2–6 °C', 300, 378, 74, cobalt, 258)
    p.type(en ? 'PASTEURISED MILK' : '巴氏杀菌乳', 48, 528, 37, navy, 420, 800, 'left')
    p.type(en ? 'Keep refrigerated.' : '请按包装标示冷藏。', 48, 591, 33, navy, 420, 550, 'left')
    p.type(en ? 'Check the date.' : '请核对保质期。', 48, 645, 33, navy, 420, 550, 'left')
    p.rect(48, 704, 415, 4, cobalt)
    p.type(en ? 'NET VOLUME   1 L' : '净含量  1 L', 48, 757, 40, navy, 420, 800, 'left')
    barcode(p, 53, 817, 315, 87)
    p.line('M397 875 L428 821 459 875Z', grass, 7)
    p.type('PAP', 429, 904, 19, grass, 58)
    laminate(p)
  })
  const back = p.tile(1024, 0, 512, 960, () => {
    p.rect(0, 0, 512, 960, cobalt)
    logo(p, en)
    p.oval(256, 358, 125, 125, paper)
    p.path('M162 395 L232 284 276 347 305 312 351 395Z', cobalt)
    p.path('M151 405 Q236 372 363 405 Q264 535 151 405Z', grass)
    p.type(en ? 'MEADOW' : '牧 野', 256, 576, 73, paper, 439, 900)
    p.type(en ? 'FRESH MILK' : '鲜牛奶', 256, 667, 70, paper, 420, 850)
    p.type(en ? 'KEEP AT   2–6 °C' : '冷藏保存   2–6 °C', 256, 784, 40, paper, 426)
    p.type('1 L', 256, 880, 57, paper, 130)
    laminate(p)
  })
  const roof = p.tile(0, 960, 512, 330, () => {
    p.rect(0, 0, 512, 330, p.gradient([navy, cobalt, '#2973cb'], 0, 330))
    p.type(en ? 'FRESH' : '牧野', 115, 145, 58, paper, 163, 800)
    p.type('1 L', 115, 218, 45, '#cfeeff', 172)
    p.rect(0, 310, 512, 9, '#94d8ff')
    p.fibres(512, 330)
  })
  const seam = p.tile(512, 960, 512, 80, () => {
    p.rect(0, 0, 512, 80, navy)
    for (let y = 8; y < 75; y += 7) p.rect(0, y, 512, 2, '#ffffff29')
    p.type(en ? 'CHILLED   2–6 °C' : '冷 藏   2–6 °C', 256, 39, 32, paper, 443, 750)
  })
  const fold = p.tile(1024, 960, 512, 330, () => {
    p.rect(0, 0, 512, 330, '#c8e8fa')
    p.path('M0 330 L256 0 512 330 256 193Z', '#78acd6')
    p.path('M0 330 L256 0 256 193Z', '#4d8ac4')
  })
  const lots = [true, false].map((early, i) =>
    p.tile(768 + i * 112, 1056, 108, 108, () => {
      p.rect(0, 0, 108, 108, early ? '#ffad43' : '#1268b7')
      p.type(early ? 'A' : 'B', 54, 56, 81, early ? '#522500' : paper, 93, 900)
    }),
  )
  return { front, side, back, roof, seam, fold, lots, map: p.texture() }
}

type Artwork = ReturnType<typeof artwork>

const half = 0.049,
  bevel = 0.0025,
  shoulder = 0.188,
  ridge = 0.234

/** The creased carton and its tamper ring are modelled in metres. */
function cartonBody(art: Artwork, detail: boolean) {
  const b = new Batch()
  const h = half,
    m = h - bevel,
    y = shoulder
  const panels = [art.front, art.side, art.back, art.side]
  for (let i = 0; i < 4; i++) {
    b.place(0, 0, 0, (i * Math.PI) / 2, () => {
      b.face(0, (y + 0.002) / 2, h, m * 2, y - 0.002, panels[i], white, detail ? 0.93 : 0.77, detail ? 1 : 0.88)
      b.quad([m, 0.002, h], [h, 0.002, m], [h, y, m], [m, y, h], paper, plain, 0.73, 1)
      b.quad([-m, 0, m], [m, 0, m], [m, 0.002, h], [-m, 0.002, h], i % 2 ? paper : navy)
      b.tri([m, 0, m], [h, 0.002, m], [m, 0.002, h], paper)
      if (i % 2 === 0) {
        const roof = i === 0 ? art.roof : art.back
        b.quad([-h, y, h], [h, y, h], [h, ridge, 0.0013], [-h, ridge, 0.0013], white, roof)
        b.quad([-h, ridge, 0.0013], [h, ridge, 0.0013], [h, 0.25, 0.0013], [-h, 0.25, 0.0013], white, art.seam)
        b.tri([m, y, h], [h, y, m], [h, y, h], paper)
      } else {
        // The gable folds inward under the heat-sealed fin.
        const pleat: [number, number, number] = [0, y + 0.019, h - 0.018]
        b.tri([-h, y, h], [h, y, h], pleat, white, art.fold)
        b.tri([h, y, h], [0, ridge, h], pleat, '#74a2d8')
        b.tri([0, ridge, h], [-h, y, h], pleat, '#538bc3')
        b.face(0, 0.242, h, 0.0026, 0.016, plain, navy)
      }
    })
  }
  b.quad([-m, 0, -m], [m, 0, -m], [m, 0, m], [-m, 0, m], paper, plain, 0.8)
  b.quad([-h, 0.25, 0.0013], [h, 0.25, 0.0013], [h, 0.25, -0.0013], [-h, 0.25, -0.0013], paper)

  // The centre of the cap lies on the plane of the sloped roof.
  b.place(
    0.014,
    0.211,
    0.0251,
    0,
    () => {
      const n = detail ? 32 : 12
      b.turned(
        n,
        [
          [-0.0002, 0.018, 0.018],
          [0.002, 0.017, 0.017],
          [0.003, 0.015, 0.015],
        ],
        '#d3e5eb',
        undefined,
        0,
        false,
      )
      b.turned(
        n,
        [
          [0.003, 0.014, 0.014],
          [0.005, 0.014, 0.014],
        ],
        '#bed1e4',
        undefined,
        0,
        false,
      )
      b.turned(
        n,
        [
          [0.005, 0.015, 0.015],
          [0.013, 0.015, 0.015],
          [0.014, 0.014, 0.014],
        ],
        paper,
      )
      if (detail) {
        for (let i = 0; i < 40; i++) {
          const a = (i * Math.PI) / 20
          b.place(Math.sin(a) * 0.015, 0.009, Math.cos(a) * 0.015, a, () => {
            b.box(0, 0, 0, 0.00065, 0.007, 0.00072, '#f4f6ed', plain, 0.78, 1, false)
          })
        }
        b.turned(
          32,
          [
            [0.014, 0.011, 0.011],
            [0.0143, 0.0105, 0.0105],
          ],
          '#eff3ed',
        )
      }
    },
    Math.atan2(ridge - y, h - 0.0013),
  )
  return b.geometry()
}

/** The leading carton needs space for the gripping hand to curl around
 * its right edge. Keep the eight lanes aligned with the metal runners. */
export function laneX(col: number) {
  return col * 0.11 + (col > 0 ? 0.041 : 0)
}

export function makeMilk(en: boolean) {
  const art = artwork(en)
  const material = new THREE.MeshStandardMaterial({
    map: art.map,
    vertexColors: true,
    roughness: 0.4,
    metalness: 0.015,
    emissive: '#ffffff',
    emissiveMap: art.map,
    emissiveIntensity: 0.075,
  })
  const carton = named('Meadow · 1 L')
  const hero = new THREE.Mesh(cartonBody(art, true), material)
  carton.add(hero)
  // The animated carton occupies the front centre. The remaining 23
  // positions are withdrawn right to left, a column at a time.
  const stock = new THREE.InstancedMesh(cartonBody(art, false), material, 23)
  stock.name = 'Meadow · variable stock'
  const matrix = new THREE.Matrix4()
  let index = 0
  for (let col = -3; col <= 4; col++) {
    for (let row = 2; row >= 0; row--) {
      if (col === 0 && row === 0) continue
      const offset = 0.003 * Math.sin(col * row + col * 4.3)
      matrix
        .makeRotationY(offset * 11)
        .setPosition(laneX(col), 1.05, 0.38 - row * 0.109 + offset - (col === 1 ? 0.035 : 0))
      stock.setMatrixAt(index++, matrix)
    }
  }
  stock.computeBoundingSphere()
  // Batch stickers use the same colours as receiving. Goods nearest
  // the shopper leave first. Unlabelled product is used for free exploration.
  const stickers = art.lots.map((uv) => {
    const b = new Batch()
    b.face(0.0364, 0.171, 0.0494, 0.016, 0.016, uv)
    const geometry = b.geometry()
    const tag = new THREE.Mesh(geometry, material)
    const row = new THREE.InstancedMesh(geometry, material, 23)
    tag.visible = false
    row.count = 0
    row.boundingSphere = stock.boundingSphere!.clone()
    carton.add(tag)
    stock.add(row)
    return { tag, row }
  })
  let lastA = -1,
    lastB = -1
  function setStock(fraction: number, early?: number, heroOnShelf = true) {
    stock.count = Math.round(THREE.MathUtils.clamp(fraction, 0, 1) * 23)
    const [a, b] = stickers
    a.tag.visible = early !== undefined && early > 0
    b.tag.visible = early !== undefined && early === 0
    const countA = early === undefined ? 0 : THREE.MathUtils.clamp(early - Number(heroOnShelf), 0, stock.count)
    const countB = early === undefined ? 0 : stock.count - countA
    if (lastA === countA && lastB === countB) return
    lastA = a.row.count = countA
    lastB = b.row.count = countB
    for (let i = 0; i < countA + countB; i++) {
      stock.getMatrixAt(i, matrix)
      if (i < countB) b.row.setMatrixAt(i, matrix)
      else a.row.setMatrixAt(i - countB, matrix)
    }
    a.row.instanceMatrix.needsUpdate = true
    b.row.instanceMatrix.needsUpdate = true
  }
  return { carton, stock, setStock }
}
