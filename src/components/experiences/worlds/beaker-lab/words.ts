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
    if (b.mode === 'blank') return ['散在水里的盐', '水分子围住钠离子和氯离子。稀释让离子相距更远。']
    if (track === 'Na' || track === 'Cl') return [track === 'Cl' ? '跟住氯离子' : '跟住钠离子', '它留在水里。拖动回放，比较离子的去向。']
    if (b.mode === 'ph') return ['水里的两种离子', '两种离子各画一个，实际比例看读数。']
    if (b.mode === 'gas') {
      if (a.generated === 0) return ['碳还在碳酸氢根里', '金环标出一个碳。回杯中加醋酸，看看它去哪了。']
      if (phase === 'bicarbonate') return ['跟住一个碳原子', '金环标出碳酸氢根里的碳。醋酸的两个碳另有去向。']
      if (phase === 'co2') return ['它成了二氧化碳', '这个碳和两个氧排成直线。二氧化碳先留在杯里。']
      return ['碳越过了液面', '这个碳随二氧化碳逸出，醋酸的碳仍在水里。']
    }
    if (phase === 'solid' && track === 'CO3') return ['碳酸根也留在晶体里', '碳酸根带着一个碳和三个氧，一起进入晶格。']
    if (phase === 'solid') return ['它成了晶体的一部分', '钙离子进入碳酸钙晶格。点旁边的钠离子看看。']
    if (phase === 'approach') return ['相遇，排成晶格', '钙离子靠近碳酸根。大量离子聚成可见的白粒。']
    return [track === 'CO3' ? '跟住一个碳酸根' : '跟住一个钙离子', a.solid > 0 ? '金环追踪离子。拖动回看白云形成的过程。' : '离子仍在水里，还没有固体。']
  }
  if (ui.cup === 'B' && b.comparison === 'snapshot') return ['对照快照', '留样已冻结。切回 A 杯继续。']
  switch (ui.stop) {
    case 'snow':
      if (a.solid > 0) {
        const changes = b[ui.cup]!.changes, last = changes.at(-1)
        const partner = scarcePartner(last)
        if (partner === 'calcium') return ['白色几乎不再增加', '钙离子快用完了。再加碳酸钠，固体也只增加一点。']
        if (partner === 'carbonate') return ['白色几乎不再增加', '碳酸根快用完了，加钙也难再结出固体。']
        const { stirAge, impacts } = frame.active
        const fresh = impacts.some(e => e.solid > 0 && e.age < 4.9)
        if (fresh && last && last.solid > 1e-7 && scarcePartner(changes.at(-2)) === last.reagent)
          return last.reagent === 'calcium'
            ? ['白云又长出来了', '补入的钙离子与剩下的碳酸根结成固体。']
            : ['白云又长出来了', '新加的碳酸根与剩余钙离子结成固体。']
        if (fresh) return ['白云从落点散开', '氯化钙和碳酸钠生成白色碳酸钙。点进白云看看。']
        if (stirAge < 3) return ['白色颗粒又飘起来了', '轻搅让颗粒浮起。看杯下，固体质量没变。']
        if (stirAge < 10 || impacts.some(e => e.solid > 0 && e.age < 15))
          return ['白色颗粒慢慢下沉', '上层渐清，白色颗粒沉到杯底。']
        return ['杯底积了一层白雪', '划一下让颗粒浮起。沉淀质量变了吗？']
      }
      if (a.carbonate > 0) return ['两种离子都在，怎么没下雪？', '尚未饱和，钙离子和碳酸根仍在水里。再试一滴。']
      if (a.volume > 60 || b.log.length) return ['杯中依然清澈', '试试让氯化钙和碳酸钠溶液相遇。']
      if (ui.busy) return ['第一滴正在落下', '留意液面下方，白色会先在哪里出现？']
      return ['烧杯里下雪了', '两杯透明的液体，白色的东西从哪儿来？']
    case 'limit':
      if (a.carbonate > a.calcium + .005) return ['白色几乎不再增加', '钙离子快用完了。再加碳酸钠，固体也只增加一点。']
      return ['再加，还会变白吗？', '先留样，再滴加碳酸钠。每滴新增多少固体？']
    case 'supply':
      return a.added.calcium > 0 && ui.bench[ui.cup]!.changes.some(e => e.reagent === 'calcium' && e.solid > 1e-7) ? ['白云又长出来了', '补入的钙离子与剩下的碳酸根结成固体。'] :
        ['缺的究竟是哪一种？', '换成氯化钙，补一点钙离子。']
    case 'gas':
      return a.generated > 0 ? ['气泡去了哪里？', '醋酸与碳酸氢根生成二氧化碳。点进杯中追踪碳。'] :
        ['这一次，冒出了什么？', '杯里有碳酸氢钠。加醋酸，观察液面上下。']
    case 'balance':
      return ui.inclusive ? ['把杯外也算进来', '杯中质量加逸出量，正好等于初始质量加全部加料。'] :
        ['天平为什么变轻了？', '烧杯敞口，逸出的二氧化碳离开了秤。']
    case 'ph':
      if (!ui.indicator) return ['颜色消失，酸碱性还在', '关掉甲基红显示，溶液的 pH 不变。']
      if (a.ph! >= 6) return ['同一种黄，多个 pH', '甲基红在 pH 4.4 至 6.0 由红转黄。微酸也能显黄。']
      if (a.ph! >= 4.4) return ['从红到黄，经过橙色', '正在甲基红变色区。再加碱，看 pH。']
      if (a.added.water > 0 && !a.added.acid && !a.added.base) return ['稀释了，还是红色', '加水使 pH 升高，仍低于甲基红变色范围。']
      if (a.added.base > 0) return ['还是红色，pH 变了', '甲基红要到 pH 4.4 左右才开始明显变色。']
      return ['颜色能告诉你多少？', '甲基红让醋酸显红。逐滴加碱，观察颜色和 pH。']
    case 'dilute':
      if (!ui.indicator) return ['隐藏颜色，看 pH', '比较稀释前后。开关甲基红不改变 pH。']
      return a.added.water > 0 ? ['颜色可以几乎不变', '加水改变浓度和 pH。指示色只能提示范围。'] :
        ['只加水，颜色会变吗？', '先留样，再加水。比较两杯的 pH。']
    case 'blank':
      if (a.added.salt > 0) return ['盐都留在水里', '钠离子和氯离子仍分散。加盐水和加清水，浓度有何不同？']
      return a.added.water > 0 ? ['盐还在，浓度变小了', '加水没产生固体或气体。点进杯中找离子。'] :
        ['这次也会下雪吗？', '给盐水加清水。水位升高，会出现白云吗？']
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
