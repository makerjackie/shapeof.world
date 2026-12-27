import type { LabFrame, Reagent, Track } from './frame'
import type { Message, View } from './runner'
import { scarcePartner } from './bench'
import { microPhase } from './micro'
import type { Analysis } from './model'

export const names: Record<Reagent, string> = {
  calcium: '氯化钙', carbonate: '碳酸钠', bicarbonate: '碳酸氢钠', acid: '醋酸',
  base: '氢氧化钠', salt: '氯化钠', water: '清水',
}
export const formulas: Record<Reagent, string> = {
  calcium: 'CaCl₂', carbonate: 'Na₂CO₃', bicarbonate: 'NaHCO₃', acid: 'CH₃COOH',
  base: 'NaOH', salt: 'NaCl', water: 'H₂O',
}
export const ionName: Record<Track, string> = {
  Ca: 'Ca²⁺', CO3: 'CO₃²⁻', C: 'C', Na: 'Na⁺', Cl: 'Cl⁻', H: 'H₃O⁺', OH: 'OH⁻',
}
export const messageText: Record<Message, string> = {
  unmodeled: '未模拟这种组合，杯中没有变化。',
  full: '余量不够，这次没有加。可分杯或撤销。',
  frozen: '对照快照已冻结。切回 A 杯继续。',
  invalid: '这次没有加料。',
  undone: '已回到上次操作前',
  reset: '已换回初始溶液',
  stirred: '轻搅只改变混合速度',
  clear: '液面升高，没有明显反应',
  paused: '时间已暂停',
  saved: '已留下对照快照',
  divided: '已把物料均分给两杯',
  changed: '按原来的加料顺序重新计算了 A 杯',
}

export function describe(ui: View, frame: LabFrame): [string, string] {
  const a = ui.reading, b = ui.bench
  if (ui.lens.open) {
    const track = ui.lens.track
    const phase = microPhase(frame.active, ui.lens.progress)
    if (b.mode === 'blank') return ['散在水里的盐', '盐已经溶解。水分子围着分散的钠离子和氯离子，稀释后它们相隔更远。']
    if (track === 'Na' || track === 'Cl') return [track === 'Cl' ? '跟住氯离子' : '跟住钠离子', '它一直留在水中。拖动进度条，看它与反应物走向不同的地方。']
    if (b.mode === 'ph') return ['水里的两种离子', '两种离子都在。看读数比较水合氢离子和氢氧根的多少，画面只各取一个样本。']
    if (b.mode === 'gas') {
      if (a.generated === 0) return ['碳还在碳酸氢根里', '金环圈住其中一个碳。回到烧杯，加入醋酸，看看它去了哪里。']
      if (phase === 'bicarbonate') return ['跟住一个碳原子', '金环标出碳酸氢根里的碳。醋酸带来的两个碳走另一条路。']
      if (phase === 'co2') return ['它成了二氧化碳', '原来的碳和两个氧排成一条直线。生成的二氧化碳还会在杯里停留。']
      return ['碳越过了液面', '碳原子随二氧化碳离开敞口烧杯。醋酸中的碳仍留在水中。']
    }
    if (phase === 'solid' && track === 'CO3') return ['碳酸根也留在晶体里', '一个碳和三个氧构成的碳酸根，和钙离子一起排进晶格。']
    if (phase === 'solid') return ['它成了晶体的一部分', '钙离子被固定在碳酸钙晶格里。点一下旁边的钠离子，看它去了哪里。']
    if (phase === 'approach') return ['相遇，排成晶格', '钙离子靠近碳酸根。足够多的离子聚在一起，就能看见白色颗粒。']
    return [track === 'CO3' ? '跟住一个碳酸根' : '跟住一个钙离子', a.solid > 0 ? '金环追踪来自溶液的离子。拖动进度条，回看白云形成的过程。' : '现在它还散在水里，杯中没有形成固体。']
  }
  if (ui.cup === 'B' && b.comparison === 'snapshot') return ['对照快照', '这一杯停在留样时刻，只用于比较。切回 A 杯就能继续实验。']
  switch (ui.stop) {
    case 'snow':
      if (a.solid > 0) {
        const changes = b[ui.cup]!.changes, last = changes.at(-1)
        const partner = scarcePartner(last)
        if (partner === 'calcium') return ['白色几乎不再增加', '钙离子所剩很少。再加碳酸钠，能多结出的固体也很少。']
        if (partner === 'carbonate') return ['白色几乎不再增加', '水里的碳酸根所剩很少。继续加钙离子，能多结出的固体也很少。']
        const { stirAge, impacts } = frame.active
        const fresh = impacts.some(e => e.solid > 0 && e.age < 4.9)
        if (fresh && last && last.solid > 1e-7 && scarcePartner(changes.at(-2)) === last.reagent)
          return last.reagent === 'calcium'
            ? ['白云又长出来了', '补上缺少的钙离子，杯里剩下的碳酸根又能参与形成固体。']
            : ['白云又长出来了', '新加入的碳酸根和杯里剩下的钙离子结合，生成了更多固体。']
        if (fresh) return ['白云从落点散开', '氯化钙和碳酸钠相遇，生成白色的碳酸钙。点进白云看看。']
        if (stirAge < 3) return ['白色颗粒又飘起来了', '轻搅能让沉淀重新悬浮。看杯下的读数，固体质量没有增加。']
        if (stirAge < 10 || impacts.some(e => e.solid > 0 && e.age < 15))
          return ['白色颗粒慢慢下沉', '上面的液体渐渐变清。看杯底，白色的颗粒还在。']
        return ['杯底积了一层白雪', '在液体里划一下，让颗粒重新飘起来。再看沉淀质量有没有变化。']
      }
      if (a.carbonate > 0) return ['两种离子都在，怎么没下雪？', '溶液还没饱和，钙离子和碳酸根仍散在水里。再试一滴。']
      if (a.volume > 60 || b.log.length) return ['杯中依然清澈', '试试让氯化钙和碳酸钠溶液相遇。']
      if (ui.busy) return ['第一滴正在落下', '留意液面下方，白色会先在哪里出现？']
      return ['烧杯里下雪了', '两杯透明的液体，白色的东西从哪儿来？']
    case 'limit':
      if (a.carbonate > a.calcium + .005) return ['白色几乎不再增加', '钙离子所剩很少。再加碳酸钠，能多结出的固体也很少。']
      return ['再加，还会变白吗？', '先留一份对照，再连续滴加碳酸钠。看每次新增的固体有多少。']
    case 'supply':
      return a.added.calcium > 0 && ui.bench[ui.cup]!.changes.some(e => e.reagent === 'calcium' && e.solid > 1e-7) ? ['白云又长出来了', '补上缺少的钙离子，杯里剩下的碳酸根又能参与形成固体。'] :
        ['缺的究竟是哪一种？', '换成氯化钙溶液，给杯中补一些钙离子。']
    case 'gas':
      return a.generated > 0 ? ['气泡去了哪里？', '醋酸和碳酸氢根反应生成二氧化碳。点进杯中，跟住其中一个碳。'] :
        ['这一次，冒出了什么？', '杯里有碳酸氢钠。滴入醋酸，留意液面上下的变化。']
    case 'balance':
      return ui.inclusive ? ['把杯外也算进来', '杯中物质加上已逸出的二氧化碳，正好等于初始溶液和全部加料的质量。'] :
        ['天平为什么变轻了？', '这只烧杯是敞口的。只称杯中物质，逸出的二氧化碳就不在秤上了。']
    case 'ph':
      if (!ui.indicator) return ['颜色消失，酸碱性还在', '关掉甲基红显示，溶液的 pH 不变。']
      if (a.ph! >= 6) return ['同一种黄，多个 pH', '甲基红在 pH 4.4 到 6.0 之间由红转黄。黄色可以出现在微酸性和碱性溶液里。']
      if (a.ph! >= 4.4) return ['从红到黄，经过橙色', '现在正处在甲基红的变色范围。再加一点碱，看 pH 怎样变化。']
      if (a.added.water > 0 && !a.added.acid && !a.added.base) return ['稀释了，还是红色', '加水使醋酸溶液的 pH 升高了，但还没进入甲基红的变色范围。']
      if (a.added.base > 0) return ['还是红色，pH 变了', '甲基红要到 pH 4.4 左右才开始明显变色。']
      return ['颜色能告诉你多少？', '甲基红让醋酸溶液显出红色。逐滴加碱，留意颜色和 pH。']
    case 'dilute':
      if (!ui.indicator) return ['隐藏颜色，看 pH', '比较加水前后的读数。开关甲基红不会改变 pH。']
      return a.added.water > 0 ? ['颜色可以几乎不变', '加水改变了浓度和 pH。指示剂只能提示范围，读不出精确数值。'] :
        ['只加水，颜色会变吗？', '留一份原样，给另一杯加水。比较两杯的 pH。']
    case 'blank':
      if (a.added.salt > 0) return ['盐都留在水里', '杯里的钠离子和氯离子仍然分散。观察浓度怎样随盐水和清水的加入而改变。']
      return a.added.water > 0 ? ['盐还在，浓度变小了', '加水后没有生成沉淀或气体。点进杯中，看散在水里的离子。'] :
        ['这次也会下雪吗？', '给已经溶解的盐水加清水。液面升高，会出现白云吗？']
    default: return ['烧杯里下雪了', '两杯透明的液体，白色的东西从哪儿来？']
  }
}
export function acidity(ph: number) { return Math.abs(ph - 7) < .005 ? '近中性' : ph < 7 ? '酸性' : '碱性' }
export const format = (n: number, d = 2) => Number(n.toFixed(d)).toString()
export const solidMass = (mg: number) => mg > 0 && mg < .005 ? '<0.01 mg' : mg.toFixed(2) + ' mg'
export const gasAmount = (n: number) => n > 0 && n < .0005 ? '<0.001 mmol' : n.toFixed(3) + ' mmol'
export function quantity(ui: View, a: Analysis) {
  switch (ui.bench.mode) {
    case 'snow': return 'CaCO₃  ' + solidMass(a.solidMg)
    case 'gas': return 'CO₂  ' + gasAmount(a.gas)
    case 'ph': return 'pH  ' + a.ph!.toFixed(2)
    case 'blank': return 'NaCl  ' + (1000 * a.salt / a.volume).toFixed(2) + ' mmol/L'
  }
}
