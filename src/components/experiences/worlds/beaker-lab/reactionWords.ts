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
    title:'石灰水的两次变化', details:'同一读数，可能在峰顶两侧。', stages:[
      '石灰水会一直变白吗？',
      '白色碳酸钙出现了。',
      '白色最多了。留样，再通气。',
      '继续通气，沉淀反而溶解。',
      '水清了，钙离子还在。',
    ],
  },
  copper: {
    label:'氢氧化铜沉淀', molecular:'CuSO₄ + 2NaOH → Cu(OH)₂↓ + Na₂SO₄',
    family:'solid', color:'#4abaff', start:'CuSO₄', add:'NaOH', output:'Cu(OH)₂', equation:'Cu²⁺ + 2OH⁻ → Cu(OH)₂↓',
    title:'蓝色的絮云', details:'忽略过量碱的配合作用。', stages:[
      '加碱后，蓝色去哪了？',
      '每个铜离子拉住两个氢氧根。',
      '铜离子耗尽，蓝色沉淀不再增加。',
    ],
  },
  iron: {
    label:'氢氧化铁沉淀', molecular:'FeCl₃ + 3NaOH → Fe(OH)₃↓ + 3NaCl',
    family:'solid', color:'#cc7249', start:'FeCl₃', add:'NaOH', output:'Fe(OH)₃', equation:'Fe³⁺ + 3OH⁻ → Fe(OH)₃↓',
    title:'红褐色的絮团', details:'水合沉淀简写为 Fe(OH)₃。', stages:[
      '等量的碱能沉淀多少铁？',
      '每个三价铁离子结合三个氢氧根。',
      '三价铁已耗尽。比铜多用几份碱？',
    ],
  },
  silver: {
    label:'氯化银沉淀', molecular:'AgNO₃ + NaCl → AgCl↓ + NaNO₃',
    family:'solid', color:'#fff8dd', start:'AgNO₃', add:'NaCl', output:'AgCl', equation:'Ag⁺ + Cl⁻ → AgCl↓',
    title:'盐水里的白雪', details:'忽略光分解和配合物。', stages:[
      '这次的白色也是碳酸钙吗？',
      '银离子与氯离子一对一结合。',
      '银离子耗尽。白色也可能是氯化银。',
    ],
  },
  neutral: {
    label:'酸碱中和', molecular:'HCl + NaOH → NaCl + H₂O',
    family:'change', color:'#52d685', start:'HCl', add:'NaOH', output:'pH', equation:'H₃O⁺ + OH⁻ → 2H₂O',
    title:'绿色只停一瞬', details:'25 °C 理想强酸强碱。溴麝香草酚蓝仅示色。', stages:[
      '哪一份碱会让盐酸里的指示剂变绿？',
      '酸仍过量，指示色偏黄。',
      '恰好中和。再加一份呢？',
      '碱过量了，指示色偏蓝。',
    ],
  },
  plate: {
    label:'铁置换铜', molecular:'Fe + CuSO₄ → FeSO₄ + Cu',
    family:'change', color:'#dc8654', start:'Fe', add:'CuSO₄', output:'Cu', equation:'Fe + Cu²⁺ → Fe²⁺ + Cu',
    title:'铁片上长出铜', details:'只计活性表层，覆盖面积为示意。', stages:[
      '铁片上的红色从哪儿来？',
      '铁原子给出两个电子，铜离子接手。',
      '表层铁耗尽。再加的铜离子留在水里。',
    ],
  },
  chalk: {
    label:'石灰石与酸', molecular:'CaCO₃ + 2HCl → CaCl₂ + CO₂↑ + H₂O',
    family:'gas', color:'#f8e8b0', start:'CaCO₃', add:'HCl', output:'CO₂', equation:'CaCO₃ + 2H₃O⁺ → Ca²⁺ + CO₂↑ + 3H₂O',
    title:'石头冒泡了', details:'假设纯碳酸钙完全放气。', stages:[
      '气泡里的碳原来藏在哪儿？',
      '石灰石变小，碳进入气泡。',
      '碳酸钙耗尽，加酸也不再产气。',
    ],
  },
  oxygen: {
    label:'过氧化氢分解', molecular:'2H₂O₂ → 2H₂O + O₂↑',
    family:'gas', color:'#94defb', start:'MnO₂', add:'H₂O₂', output:'O₂', equation:'2H₂O₂ → 2H₂O + O₂↑',
    title:'不变的黑颗粒', details:'二氧化锰催化，按完全分解计。', stages:[
      '黑色颗粒也会变成气体吗？',
      '氧气冒出，催化剂总量不变。',
      '两份过氧化氢生成一份氧气。',
    ],
  },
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
export function reading(r: Reaction) {
  return r.ph == null ? book[r.id].output + ' · ' + amount(r).toFixed(3) + ' mmol' : 'pH ' + r.ph.toFixed(2)
}
