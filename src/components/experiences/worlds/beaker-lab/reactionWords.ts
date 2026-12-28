import type { Reaction, ReactionId } from './chemistry/atlas'

export type Family = 'solid' | 'change' | 'gas'
interface Page {
  family: Family; color: string; start: string; add: string; output: string; equation: string
  label: string; molecular: string; title: string; details: string; stages: string[]
}
export const book: Record<ReactionId,Page> = {
  lime: {
    label:'石灰水通气', molecular:'Ca(OH)₂ + CO₂ → CaCO₃↓ + H₂O',
    family:'solid', color:'#eaf9f4', start:'Ca(OH)₂', add:'CO₂', output:'CaCO₃', equation:'Ca²⁺ + 2OH⁻ + CO₂ → CaCO₃↓ + H₂O',
    title:'石灰水的两次变化', details:'先变白，后来又变清。白的是碳酸钙，变清是它化成了能溶于水的碳酸氢钙。', stages:[
      '往石灰水里通二氧化碳，会怎样？',
      '变白了，水里结出了碳酸钙。',
      '这会儿最白。再通一会儿呢？',
      '接着通气，白色反而在化开。',
      '又清了，钙离子还在水里。',
    ],
  },
  copper: {
    label:'氢氧化铜沉淀', molecular:'CuSO₄ + 2NaOH → Cu(OH)₂↓ + Na₂SO₄',
    family:'solid', color:'#4abaff', start:'CuSO₄', add:'NaOH', output:'Cu(OH)₂', equation:'Cu²⁺ + 2OH⁻ → Cu(OH)₂↓',
    title:'蓝色的絮云', details:'蓝色的絮团是氢氧化铜。碱倒得太多时会溶掉一点，这里没有算。', stages:[
      '硫酸铜溶液里倒点碱，蓝色去哪儿？',
      '每个铜离子拉住两个氢氧根。',
      '铜离子用完了，絮团不再变多。',
    ],
  },
  iron: {
    label:'氢氧化铁沉淀', molecular:'FeCl₃ + 3NaOH → Fe(OH)₃↓ + 3NaCl',
    family:'solid', color:'#cc7249', start:'FeCl₃', add:'NaOH', output:'Fe(OH)₃', equation:'Fe³⁺ + 3OH⁻ → Fe(OH)₃↓',
    title:'红褐色的絮团', details:'写成 Fe(OH)₃ 是简写，真的絮团里还裹着不少水。', stages:[
      '氯化铁溶液里倒点碱，看它结成什么。',
      '每个铁离子要拉住三个氢氧根。',
      '铁离子用完了。每个铁离子比铜离子多要一个氢氧根。',
    ],
  },
  silver: {
    label:'氯化银沉淀', molecular:'AgNO₃ + NaCl → AgCl↓ + NaNO₃',
    family:'solid', color:'#fff8dd', start:'AgNO₃', add:'NaCl', output:'AgCl', equation:'Ag⁺ + Cl⁻ → AgCl↓',
    title:'盐水里的白雪', details:'氯化银见光会慢慢变灰，这里没有画。', stages:[
      '这回的白色，也是碳酸钙吗？',
      '不是。银离子碰上氯离子，结成氯化银。',
      '银离子用完了。光看是白的，分不出是谁。',
    ],
  },
  neutral: {
    label:'酸碱中和', molecular:'HCl + NaOH → NaCl + H₂O',
    family:'change', color:'#52d685', start:'HCl', add:'NaOH', output:'pH', equation:'H₃O⁺ + OH⁻ → 2H₂O',
    title:'绿色只停一瞬', details:'变色的是溴麝香草酚蓝。酸里黄，正好中和时绿，碱里蓝。', stages:[
      '盐酸里一份份倒碱，哪一份会变绿？',
      '酸还多着，颜色偏黄。',
      '绿了，酸和碱正好抵消。再倒一份呢？',
      '碱多了，一下子变蓝。',
    ],
  },
  plate: {
    label:'铁置换铜', molecular:'Fe + CuSO₄ → FeSO₄ + Cu',
    family:'change', color:'#dc8654', start:'Fe', add:'CuSO₄', output:'Cu', equation:'Fe + Cu²⁺ → Fe²⁺ + Cu',
    title:'铁片上长出铜', details:'铁比铜活泼，把水里的铜换了出来。盖住多大一片是示意。', stages:[
      '铁片泡进硫酸铜，会长出什么？',
      '铁交出两个电子，铜离子接住，变成铜。',
      '表面的铁换完了，多出来的铜离子留在水里。',
    ],
  },
  chalk: {
    label:'石灰石与酸', molecular:'CaCO₃ + 2HCl → CaCl₂ + CO₂↑ + H₂O',
    family:'gas', color:'#f8e8b0', start:'CaCO₃', add:'HCl', output:'CO₂', equation:'CaCO₃ + 2H₃O⁺ → Ca²⁺ + CO₂↑ + 3H₂O',
    title:'石头冒泡了', details:'冒出来的是二氧化碳。这里当石头全是碳酸钙来算。', stages:[
      '石灰石里倒点稀盐酸，听见了吗？',
      '石头在变小，它的碳跟着气泡跑了。',
      '石头化完了，再倒酸也不冒泡。',
    ],
  },
  oxygen: {
    label:'过氧化氢分解', molecular:'2H₂O₂ → 2H₂O + O₂↑',
    family:'gas', color:'#94defb', start:'MnO₂', add:'H₂O₂', output:'O₂', equation:'2H₂O₂ → 2H₂O + O₂↑',
    title:'不变的黑颗粒', details:'二氧化锰是催化剂，只帮忙加快，自己一点不少。', stages:[
      '黑色颗粒会变成气体吗？',
      '冒出来的是氧气，黑颗粒一点没少。',
      '两份双氧水，放出一份氧气。',
    ],
  },
}

/** The bottle that is poured from. */
export const addNames: Record<ReactionId, { zh: string; en: string }> = {
  lime: { zh: '二氧化碳', en: 'Carbon dioxide' },
  copper: { zh: '氢氧化钠', en: 'Sodium hydroxide' },
  iron: { zh: '氢氧化钠', en: 'Sodium hydroxide' },
  silver: { zh: '食盐水', en: 'Salt water' },
  neutral: { zh: '氢氧化钠', en: 'Sodium hydroxide' },
  plate: { zh: '硫酸铜', en: 'Copper sulfate' },
  chalk: { zh: '稀盐酸', en: 'Hydrochloric acid' },
  oxygen: { zh: '双氧水', en: 'Hydrogen peroxide' },
}

export function mixture(id: ReactionId) {
  const r = book[id]
  return id==='oxygen' ? 'H₂O₂ · MnO₂' : r.start + ' + ' + r.add
}
export const clearing = 'CaCO₃ + CO₂ + H₂O → Ca²⁺ + 2HCO₃⁻'
export function story(r: Reaction) {
  const hints = book[r.id].stages
  const index = !r.doses ? 0 : r.id==='lime' && r.secondary ? r.solid ? 3 : 4 :
    r.id==='neutral' && r.excess ? 3 : r.id==='oxygen' ? r.doses<8 ? 1 : 2 : r.left ? 1 : 2
  return hints[index]
}
export const amount = (r: Reaction) => r.ph ?? (r.gas || r.solid)
export function reading(r: Reaction): [name: string, value: string] {
  return r.ph == null ? [book[r.id].output, Number(amount(r).toPrecision(2)) + ' mmol'] : ['pH', r.ph.toFixed(1)]
}
