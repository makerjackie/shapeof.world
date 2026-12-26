import { randomStream } from './merchandise-geometry'
import { Print, barcode } from './merchandise-print'

const cream = '#fff7db'
const pine = '#135749'
const gold = '#ffcb4c'
const ink = '#143634'
const red = '#df4625'
const title = [
  ['早餐谷物', 'BREAKFAST'],
  ['果汁', 'JUICES'],
  ['休闲零食', 'SNACKS'],
  ['气泡饮料', 'SPARKLING'],
  ['米面杂粮', 'PANTRY'],
  ['调味品', 'SAUCES'],
  ['洗护用品', 'HOME CARE'],
  ['咖啡与茶', 'COFFEE & TEA'],
  ['酸奶', 'YOGURT'],
  ['乳饮料', 'DAIRY DRINKS'],
]
const packs = [
  ['麦片', 'OATS'],
  ['果汁', 'PRESS'],
  ['脆片', 'CRISP'],
  ['气泡', 'POP'],
  ['意面', 'PASTA'],
  ['酱料', 'SAUCE'],
  ['柔净', 'SOFT'],
  ['咖啡', 'BEAN'],
  ['酸奶', 'YOGURT'],
  ['乳饮', 'SIP'],
]
// The colour, name, design and pack height change as a family, so the
// facings read as separate products rather than a row of random tints.
const flavors = [
  ['麦片 谷脆 坚果 燕麦 果干 可可', 'OATS GRAIN NUTS RYE BERRY COCOA'],
  ['香橙 青柠 苹果 蜜桃 香梨 葡萄', 'ORANGE LIME APPLE PEACH PEAR GRAPE'],
  ['脆片 海苔 烧烤 芝士 海盐 香辣', 'CRISP KELP BBQ CHEESE SALT SPICY'],
  ['气泡 苏打 橙汽 青柠 葡萄 草莓', 'POP SODA FIZZ LIME GRAPE BERRY'],
  ['意面 直面 菠菜 贝壳 麦香 番茄', 'PASTA LONG VERDE SHELL WHEAT ROSSO'],
  ['烤酱 香草 番茄 酱油 芥末 黑醋', 'BBQ HERB TOMATO SOY MUSTARD BALSAMIC'],
  ['柔净 海风 花香 清泉 薰衣 香草', 'SOFT WAVE ROSE AQUA LILAC HERB'],
  ['咖啡 醇香 绿茶 红茶 深烘 拿铁', 'BEAN GOLD SENCHA TEA DARK LATTE'],
  ['草莓 樱桃 蓝莓 原味 芒果 蜜桃', 'BERRY CHERRY BLUE PLAIN MANGO PEACH'],
  ['原味 草莓 蜜橘 蓝莓 香草 玫瑰', 'PLAIN BERRY CITRUS BLUE VANILLA ROSE'],
]
const produce = [
  ['苹果', 'Apple'],
  ['香橙', 'Orange'],
  ['青苹果', 'Green apple'],
  ['柠檬', 'Lemon'],
  ['蜜梨', 'Pear'],
  ['牛油果', 'Avocado'],
  ['番茄', 'Tomato'],
  ['胡萝卜', 'Carrot'],
  ['生菜', 'Lettuce'],
  ['彩椒', 'Pepper'],
  ['茄子', 'Eggplant'],
  ['西兰花', 'Broccoli'],
  ['西瓜', 'Melon'],
  ['香蕉', 'Banana'],
  ['葡萄', 'Grape'],
  ['芒果', 'Mango'],
  ['火龙果', 'Dragon fruit'],
  ['蜜瓜', 'Honeydew'],
  ['紫甘蓝', 'Red cabbage'],
  ['玉米', 'Corn'],
  ['黄瓜', 'Cucumber'],
  ['红薯', 'Sweet potato'],
  ['南瓜', 'Squash'],
  ['洋葱', 'Onion'],
]
const bread = [
  ['法棍', 'Baguette'],
  ['酸种面包', 'Sourdough'],
  ['牛角包', 'Croissant'],
  ['甜甜圈', 'Ring'],
  ['小餐包', 'Roll'],
  ['麦穗包', 'Wheat'],
  ['葡萄干面包', 'Raisin'],
  ['可可圈', 'Cocoa'],
]
const colors = [
  ['#d93d29', '#f39c1f', '#3d9085', '#3076bc', '#a0445d', '#a5653c'],
  ['#ff9b13', '#69a636', '#d74437', '#db6176', '#e9ac29', '#bd5365'],
  ['#d63c26', '#218560', '#ed8d1b', '#f5b325', '#42569d', '#a63657'],
  ['#c92a33', '#3291bd', '#f38628', '#158575', '#7344a1', '#d73963'],
  ['#28467e', '#bb4537', '#137964', '#345f9a', '#c77935', '#a83641'],
  ['#902e18', '#407b42', '#d73b24', '#75351e', '#c48023', '#384945'],
  ['#11a196', '#548ad3', '#df6584', '#40b3d7', '#7d75b1', '#50a559'],
  ['#703423', '#aa6230', '#05624d', '#bf3722', '#29395b', '#986a43'],
  ['#e96677', '#c34345', '#7a67b5', '#3ba990', '#df9b23', '#ce5976'],
  ['#4bb194', '#c5586a', '#e69335', '#8072c0', '#3e8476', '#b04d68'],
]

function illustration(p: Print, category: number, flavor: number, color: string) {
  const c = p.ctx
  const rng = randomStream(643 + flavor)
  c.save()
  c.translate(100, 137)
  switch (category) {
    case 0:
      p.oval(0, 4, 67, 26, '#e6b66a')
      p.oval(0, -2, 64, 20, '#f4ebc4')
      for (let i = 0; i < 24; i++)
        p.oval(-50 + rng() * 100, -16 + rng() * 24, 8, 5, i % 4 ? '#e5a02a' : '#a44424', rng() * 4)
      p.path('M-67 2 Q-48 74 37 46 Q55 36 67 2 Q0 27 -67 2Z', cream)
      p.path('M-66 5 Q-54 42 -17 48 Q-45 35 -43 12 Z', '#cfdbd7')
      break
    case 1:
      p.oval(0, 4, 49, 49, cream)
      for (let i = 0; i < 8; i++) {
        c.rotate(Math.PI / 4)
        p.path('M0 5 L13 38 Q0 46 -13 38Z', flavor % 2 ? '#ff9f2b' : '#ffbd29')
      }
      p.oval(29, -32, 26, 8, '#27813d', -0.45)
      break
    case 2:
      for (let i = -1; i <= 1; i++) {
        p.oval(i * 34, i * 14 + 5, 31, 24, '#bd6018', -0.61)
        p.oval(i * 34, i * 14, 31, 24, '#ffce53', -0.61)
        p.oval(i * 34 - 8, i * 14 - 9, 18, 7, cream, -0.55)
      }
      break
    case 3:
      if (flavor < 2) {
        p.path('M-104 3 Q-69 -53 -4 -8 T106 -31 V7 Q81 69 5 31 T-104 48Z', cream)
        p.type('SPARKLING', 0, 8, 16, color, 118, 800)
      } else if (flavor < 4) {
        p.oval(0, 8, 38, 38, cream)
        for (let i = 0; i < 8; i++) {
          c.rotate(Math.PI / 4)
          p.path('M0 3 L12 30 Q0 41 -12 30Z', flavor === 2 ? '#ffa52b' : '#9bb94b')
        }
      } else {
        for (let i = -1; i <= 1; i++) p.oval(i * 24, i === 0 ? 19 : 0, 20, 20, flavor === 4 ? '#dca1dd' : '#ff977d')
        p.oval(5, -20, 26, 8, '#66b96a', -0.62)
      }
      for (let i = 0; i < 9; i++) p.oval(rng() * 165 - 82, rng() * 62 - 43, 4, 5, i % 2 ? gold : '#fff')
      break
    case 4:
      p.oval(0, 1, 56, 43, cream)
      for (let i = 0; i < 14; i++)
        p.oval(rng() * 64 - 32, rng() * 44 - 19, 19, 6, i % 2 ? '#ffca50' : '#e79f2b', rng() * 4)
      p.oval(26, -20, 14, 12, red)
      p.oval(16, -29, 10, 4, '#2b7d47', 0.7)
      break
    case 5:
      p.oval(-19, 10, 30, 25, '#c72414')
      p.oval(13, 0, 33, 30, '#fa4931')
      p.oval(8, -13, 11, 6, '#ffa071', -0.82)
      p.oval(3, -31, 22, 8, '#248444', -0.6)
      break
    case 6:
      p.path('M0 -45 Q-68 31 0 47 Q70 30 0 -45Z', '#e6ffff')
      for (let i = 0; i < 6; i++) {
        const r = 3 + rng() * 8
        p.oval(-44 + rng() * 88, -35 + rng() * 63, r, r, i % 2 ? '#b9e6ee' : '#fff')
      }
      break
    case 7:
      p.oval(2, 31, 65, 13, '#dec199')
      p.line('M36 -18 C88 -15 53 23 37 15', cream, 12)
      p.path('M-43 -24 L-27 28 Q0 42 26 27 L45 -24Z', cream)
      p.oval(0, -24, 44, 13, '#fafafa')
      p.oval(0, -22, 38, 9, '#5b3825')
      p.line('M-18 -39 Q-31 -53 -14 -57 M11 -40 Q2 -54 17 -59', cream, 4)
      break
    default:
      p.path('M-74 28 Q-35 12 -21 -18 Q0 -45 18 -17 Q43 8 74 28Z', cream)
      p.oval(0, 22, 67, 17, cream)
      for (let i = 0; i < 4; i++) p.oval(i * 17 - 31, 20 - Math.sin(i * 1.1) * 12, 13, 13, i % 2 ? color : '#db5759')
      p.oval(31, -6, 22, 8, '#458943', -0.43)
  }
  c.restore()
}

function drawPack(p: Print, en: boolean, category: number, flavor: number) {
  const shade = colors[category][flavor]
  const label = flavors[category][en ? 1 : 0].split(' ')[flavor]
  p.rect(0, 0, 200, 216, shade)
  p.path('M-5 6 L203 157 V217 H0Z', '#12193319')
  switch (category) {
    case 0:
    case 4:
    case 7:
      if (flavor % 3 === 0) {
        p.rect(9, 9, 182, 197, cream)
        p.rect(15, 15, 170, 185, shade)
      } else if (flavor % 3 === 1) {
        p.rect(0, 73, 200, 137, '#fbdba3')
        p.rect(0, 74, 200, 12, gold)
        p.path('M0 205 L0 109 Q101 178 200 109 L200 205Z', '#efad53')
      } else {
        p.oval(100, 57, 89, 42, cream)
      }
      p.type(label, 100, flavor % 3 === 1 ? 42 : 55, en ? 46 : 49, flavor % 3 === 2 ? shade : cream, 151, 900)
      p.rect(46, 87, 108, 3, gold)
      break
    case 1:
    case 8:
    case 9:
      p.path('M0 0 H200 V70 Q99 132 0 70Z', '#fffdf2')
      p.type(label, 100, 38, 44, shade, 164, 900)
      p.type(packs[category][en ? 1 : 0], 100, 74, 21, ink, 143, 750)
      if (flavor % 2) p.line('M9 115 Q124 149 193 102', '#ffffff92', 5)
      break
    case 2:
      if (flavor % 3 === 0) p.oval(100, 60, 94, 44, cream, -0.1)
      if (flavor % 3 === 1) p.path('M0 32 L200 11 V95 L0 103Z', cream)
      if (flavor % 3 === 2) {
        for (let i = 0; i < 12; i++) {
          p.ctx.save()
          p.ctx.translate(100, 125)
          p.ctx.rotate((i * Math.PI) / 6)
          p.path('M0 0 L-15 -180 L21 -180Z', '#ffda5b50')
          p.ctx.restore()
        }
      }
      p.type(label, 100, 61, 54, flavor % 3 === 2 ? cream : shade, 163, 900)
      for (let y = 2; y < 15; y += 4) {
        p.rect(0, y, 200, 2, '#fff2d643')
        p.rect(0, 216 - y, 200, 2, '#fff2d643')
      }
      break
    case 5:
      p.oval(100, 106, 93, 102, cream)
      p.type(label, 100, 67, 42, shade, 142, 850)
      break
    case 6:
      p.oval(100, 63, 92, 43, cream)
      p.type(label, 100, 65, 50, shade, 159)
      break
    default:
      p.ctx.save()
      p.ctx.translate(100, 62)
      p.ctx.rotate(flavor % 2 === 1 ? 0.08 : -0.19)
      if (flavor % 2 === 1) p.oval(0, 0, 94, 47, cream)
      p.type(label, 0, 0, 65, flavor % 2 === 1 ? shade : cream, 158, 900)
      p.ctx.restore()
  }
  illustration(p, category, flavor, shade)
  p.rect(0, 201, 200, 7, flavor % 2 ? cream : gold)
  p.rect(0, 0, 200, 216, p.gradient(['#13203917', '#fdfffe0a', '#ffffff17', '#071a382d'], 200, 0))
}

function price(p: Print, what: string, cost: string, w: number, h: number, hot = false) {
  p.rect(0, 0, w, h, hot ? '#ffe17a' : '#fffef0')
  p.rect(0, 0, w, 6, hot ? red : pine)
  p.type(what, 8, h * 0.57, h * 0.46, ink, w * 0.46, 750, 'left')
  p.type('¥' + cost, w - 8, h * 0.56, h * 0.61, hot ? red : ink, w * 0.44, 850, 'right')
}

function banner(p: Print, caption: string, tone: string, width: number, height: number) {
  p.rect(0, 0, width, height, tone)
  p.rect(0, height - 6, width, 6, gold)
  p.type(caption, width / 2, height * 0.475, height * 0.64, cream, width * 0.8, 850)
}

export function makeAtlas(en: boolean) {
  const p = new Print(2048),
    lang = en ? 1 : 0
  const label = colors.map((row, c) =>
    row.map((color, f) => ({
      tint: color,
      uv: p.tile(c * 200, f * 216, 200, 216, () => drawPack(p, en, c, f)),
    })),
  )
  const header = title.map((name, i) =>
    p.tile((i % 5) * 400, 1296 + Math.floor(i / 5) * 64, 400, 64, () => {
      banner(p, name[lang], i % 3 === 2 ? '#a83e23' : pine, 400, 64)
      p.oval(31, 29, 19, 19, cream)
      p.oval(24, 27, 4, 9, pine, -0.48)
      p.oval(36, 25, 5, 10, pine, 0.62)
      p.line('M22 39 Q31 35 36 25', pine, 2)
    }),
  )
  const tags = packs.map((name, i) =>
    [0, 1].map((j) =>
      p.tile(i * 200, 1424 + j * 56, 200, 56, () => {
        price(p, name[lang], 3 + ((7 * i + 3 * j) % 16) + '.90', 200, 56, !!j)
      }),
    ),
  )
  const fruitTags = produce.map((name, i) =>
    p.tile((i % 8) * 256, 1536 + Math.floor(i / 8) * 64, 256, 64, () => {
      price(p, name[lang], 4 + ((i * 5) % 14) + '.80', 256, 64, i % 4 === 1)
    }),
  )
  const fridge = p.tile(0, 1728, 1024, 88, () => {
    banner(p, en ? 'FRESH  DAIRY' : '鲜 奶   ·   低 温 乳 品', '#135479', 1024, 88)
    p.line('M113 13 V67 M91 27 L135 54 M91 54 L135 27', '#cffaff', 6)
    p.line('M911 13 V67 M889 27 L933 54 M889 54 L933 27', '#cffaff', 6)
  })
  const bakery = p.tile(1024, 1728, 670, 88, () => banner(p, en ? 'DAILY BAKERY' : '每 日 烘 焙', '#9c4629', 670, 88))
  const gauge = p.tile(1694, 1728, 310, 88, () => {
    p.rect(0, 0, 310, 88, '#11292c')
    p.type('4.0 °C', 182, 44, 75, '#6bffc8', 213)
    p.oval(35, 44, 11, 11, '#55f7ac')
  })
  const milk = p.tile(0, 1816, 440, 104, () => {
    p.rect(0, 0, 440, 104, '#fff1bc')
    p.rect(0, 0, 440, 6, '#ff994d')
    p.type(en ? 'MEADOW  MILK' : '牧野鲜牛奶', 18, 38, 33, ink, 191, 850, 'left')
    barcode(p, 25, 64, 124, 23)
    p.type('1 L', 179, 76, 22, ink, 40)
    p.type('¥', 253, 66, 47, red, 42)
    p.type('9', 312, 57, 103, red, 72, 900)
    p.type('.80', 384, 45, 56, red, 94, 900)
    p.rect(355, 76, 66, 7, red)
  })
  const breadTags = bread.map((name, i) =>
    p.tile(440 + i * 192, 1816, 192, 94, () => {
      p.rect(0, 0, 192, 94, '#173b35')
      p.type(name[lang], 96, 25, 32, cream, 170)
      p.type('¥' + (5 + i) + '.90', 96, 67, 44, gold, 171)
    }),
  )
  const wood = p.tile(0, 1920, 1024, 128, () => {
    const rng = randomStream(375)
    p.rect(0, 0, 1024, 128, '#dba36a')
    for (let i = 0; i < 85; i++) {
      const y = rng() * 138
      p.line(
        'M-5 ' + y + ' Q' + rng() * 990 + ' ' + (y - 20 * rng()) + ' 1030 ' + (y + 10 * rng()),
        i % 2 ? '#fff9bc22' : '#5826092a',
        rng() * 3,
      )
    }
  })
  const rear = p.tile(1024, 1920, 308, 128, () => {
    p.rect(0, 0, 308, 128, p.gradient(['#d5edfb', '#839dac', '#536b81'], 0, 128))
    for (let y = 6; y < 127; y += 12) for (let x = 6; x < 307; x += 12) p.oval(x, y, 2.25, 2.25, '#385063')
  })
  const parchment = p.tile(1336, 1920, 180, 128, () => {
    const r = randomStream(792)
    p.rect(0, 0, 180, 128, '#efcc94')
    for (let i = 0; i < 520; i++)
      p.oval(180 * r(), 128 * r(), r() * 1.4, 0.7, r() < 0.6 ? '#ffd29b' : '#c9894959', r() * 3)
    for (let i = 0; i < 5; i++) {
      for (let j = 0; j < 4; j++) {
        const x = 36 * i + 17,
          y = 32 * j + 16
        p.line('M' + (x - 6) + ' ' + (y + 6) + 'l12 -12', '#ae7a3e73', 0.8)
        for (let k = 0; k < 3; k++) {
          p.oval(x - 5 + k * 3, y + 1 - k * 3, 0.86, 2.5, '#9c602a59', -0.28)
          p.oval(x - 1 + k * 3, y + 5 - k * 3, 2.5, 0.86, '#9c602a59', 0.28)
        }
      }
    }
  })
  const lid = p.tile(1520, 1920, 128, 128, () => {
    p.rect(0, 0, 128, 128, '#7f9397')
    p.oval(64, 64, 60, 60, '#d9e0df')
    p.oval(64, 64, 54, 54, '#788999')
    p.oval(64, 64, 50, 50, '#bacbcc')
    p.oval(64, 39, 26, 18, '#5a707d')
    p.oval(64, 70, 17, 30, '#e5edef')
    p.oval(64, 78, 10, 13, '#889898')
    p.oval(64, 58, 5, 5, '#7d8a93')
  })
  const cup = p.tile(1648, 1920, 128, 128, () => {
    p.rect(0, 0, 128, 128, '#bfd6db')
    p.oval(64, 64, 53, 53, '#fffef4')
    p.oval(51, 66, 16, 17, '#da5256')
    p.oval(79, 70, 13, 13, '#6a599c')
    p.oval(69, 44, 21, 8, '#46813c', -0.7)
    p.line('M27 90 Q67 122 102 90', pine, 4)
  })
  const liner = p.tile(1776, 1920, 178, 128, () => {
    const r = randomStream(1963)
    p.rect(0, 0, 178, 128, '#b48653')
    for (let i = 0; i < 177; i++) p.oval(178 * r(), 128 * r(), 10, 1, r() < 0.5 ? '#73533a' : '#d6ac74', r() * Math.PI)
  })
  return {
    label,
    header,
    tags,
    fruitTags,
    breadTags,
    fridge,
    bakery,
    gauge,
    milk,
    wood,
    rear,
    lid,
    cup,
    liner,
    parchment,
    map: p.texture(),
  }
}

export type Atlas = ReturnType<typeof makeAtlas>
