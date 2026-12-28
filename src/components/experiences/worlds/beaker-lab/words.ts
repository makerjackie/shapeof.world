import type { LabFrame, Track } from './frame'
import type { Message, View } from './runner'
import { scarcePartner } from './bench'
import { microPhase } from './micro'
import type { Analysis } from './model'

export { formulas } from './names'
export const ionName: Record<Track, string> = {
  Ca: 'Ca²⁺', CO3: 'CO₃²⁻', C: 'C', Na: 'Na⁺', Cl: 'Cl⁻', H: 'H₃O⁺', OH: 'OH⁻',
}
export const messageText: Record<Message, string> = {
  unmodeled: '这两样这里没有模拟，杯里没变化。',
  full: '杯子快满了，倒不下了。',
  frozen: '这杯是留样，不能再倒。',
  invalid: '这次没有倒进去。',
  undone: '退回一步',
  reset: '换了一杯新的',
  stirred: '搅一搅，沉淀没变多',
  clear: '水面高了一点，没有别的变化',
  paused: '停住了',
  saved: '留了一份样',
  divided: '分成了两杯',
  changed: '换了起始用量',
}

/** One title and one sentence for whatever is in the beaker right now. */
export function describe(ui: View, frame: LabFrame): [string, string] {
  const a = ui.reading, b = ui.bench
  if (ui.lens.open) return micro(ui, frame)
  if (ui.cup === 'B' && b.comparison === 'snapshot') return ['留下来的那杯', '它停在留样那一刻，拿来跟现在比。']
  const changes = b[ui.cup]!.changes, last = changes.at(-1)
  switch (ui.stop) {
    case 'snow': {
      if (!(a.solid > 0)) {
        if (a.carbonate > 0) return ['两样都在，还没下雪', '太稀了，还没到饱和。再倒一点。']
        if (ui.busy) return ['碳酸钠倒进去了', '盯住水面下，白色从那儿冒出来。']
        return b.log.length ? ['还是清清的', '倒点碳酸钠进去试试。'] : ['烧杯里下雪了', '一只烧杯，倒进去，看它变。']
      }
      if (scarcePartner(last) && !ui.busy) return ['倒了也不下雪了', '有一样快用完了，剩下的凑不成对。']
      const { stirAge, impacts } = frame.active
      if (stirAge < 3) return ['雪又飘起来了', '只是搅起来，一点也没变多。']
      if (ui.busy || impacts.some(e => e.solid > 0 && e.age < 4.9)) return ['下雪了', '钙离子碰上碳酸根，结成碳酸钙。它几乎不溶于水。']
      if (stirAge < 10 || impacts.some(e => e.solid > 0 && e.age < 15)) return ['雪慢慢往下落', '白的是碳酸钙小颗粒，和大理石是同一种东西。']
      return ['杯底积了一层雪', '在杯里划一下，它又会飘起来。']
    }
    case 'limit':
    case 'supply': {
      const refilled = changes.some((e, i) => e.reagent === 'calcium' && e.solid > 1e-7 && changes.slice(0, i).some(d => d.reagent === 'carbonate'))
      if (refilled) return ui.busy ? ['补上钙，雪又来了', '水里剩下的碳酸根，马上有了伴。'] : ['原来缺的是钙', '两样得凑成对。缺了一样，雪就停。']
      if (a.carbonate > a.calcium) return ['雪停了，缺谁？', '碳酸钠还在倒，雪却不添了。换另一瓶试试。']
      return ['雪会一直下吗？', '接着倒碳酸钠，看每一份添多少雪。']
    }
    case 'gas':
      if (!(a.generated > 0)) return ['小苏打水，倒点醋', '杯里看着和清水一样，其实溶了小苏打。']
      if (ui.busy || a.gas > a.generated * .3) return ['气泡冲上来了', '醋酸碰上小苏打，放出二氧化碳。']
      return ['气泡跑到空气里了', '二氧化碳飘走，整杯也跟着轻了一点点。']
    case 'balance':
      return ['气泡有分量吗？', '有。飘走的二氧化碳和留下的加起来，一点没少。']
    case 'ph':
      if (!ui.indicator) return ['没放紫甘蓝水', '光看颜色，分不出是酸还是碱。']
      if (!(a.added.base > 0)) return ['一杯紫甘蓝水', '加了点醋，所以是粉红的。倒点碱进去。']
      return a.ph! < 6 ? ['粉红变紫了', '碱在抵消酸，酸还没用完。'] : a.ph! < 9 ? ['翻到蓝了', '酸刚好用完，再来一点就过头。'] :
        ['一路翻到绿', '碱多出来了。粉、紫、蓝、绿，都是同一杯菜汁。']
    case 'back':
      return a.added.acid > 0 ? a.ph! < 7 ? ['颜色又翻回来了', '酸多偏红，碱多偏绿。可以来回翻。'] : ['正在往回走', '酸在抵消刚才的碱。']
        : ['还能翻回来吗？', '换一瓶，倒点醋酸。']
    case 'dilute':
      return a.added.water > 0 ? ['兑了水，颜色几乎没动', '酸碱被冲淡了，还是差不多的颜色。'] : ['只兑清水呢？', '倒点清水，看颜色变不变。']
    case 'blank':
      return a.added.water > 0 || a.added.salt > 0 ? ['什么也没发生', '盐早就散在水里了，加水只会变淡。'] : ['换成盐水呢？', '倒点清水，看会不会也下雪。']
    default: return ['烧杯里下雪了', '一只烧杯，倒进去，看它变。']
  }
}

function micro(ui: View, frame: LabFrame): [string, string] {
  const a = ui.reading, mode = ui.bench.mode, track = ui.lens.track
  const phase = microPhase(frame.active, ui.lens.progress)
  if (mode === 'blank') return ['盐散在水里', '水分子围住钠离子和氯离子，各走各的。']
  if (track === 'Na' || track === 'Cl') return ['它没去凑热闹', track === 'Cl' ? '氯离子一直留在水里，没进晶体。' : '钠离子一直留在水里，没进晶体。']
  if (mode === 'ph') return ['水里的两种离子', '酸里 H₃O⁺ 多，碱里 OH⁻ 多。']
  if (mode === 'gas') {
    if (a.generated === 0) return ['碳还在小苏打里', '金环圈住的是一个碳原子。倒点醋再来看。']
    if (phase === 'bicarbonate') return ['跟住一个碳', '金环圈住它。它原来在小苏打里。']
    if (phase === 'co2') return ['它成了二氧化碳', '一个碳，左右各一个氧，排成一条线。']
    return ['它跟着气泡走了', '这个碳原来在小苏打里，现在到了空气里。']
  }
  if (phase === 'solid' && track === 'CO3') return ['碳酸根也进了晶体', '一个碳带着三个氧，和钙离子一层层叠起来。']
  if (phase === 'solid') return ['它成了雪的一部分', '钙和碳酸根一个挨一个，叠成碳酸钙晶体。']
  if (phase === 'approach') return ['遇上了，拉住了', '钙带正电，碳酸根带负电，互相吸引。']
  return [track === 'CO3' ? '跟住一个碳酸根' : '跟住一个钙离子', a.solid > 0 ? '金环圈住它。看它怎么变成雪。' : '它还在水里，没结成固体。']
}

/** Two or three figures are enough for the eye. */
export const short = (n: number) => n === 0 ? '0' : Number(n.toPrecision(n < 1 ? 1 : 2)).toString()
export const mass = (mg: number) => mg > 0 && mg < .1 ? '<0.1 mg' : (mg < 10 ? mg.toFixed(1) : Math.round(mg)) + ' mg'
export function quantity(ui: View, a: Analysis): [name: string, value: string] {
  switch (ui.bench.mode) {
    case 'snow': return ['碳酸钙', mass(a.solidMg)]
    case 'gas': return ['飘走的二氧化碳', mass(a.escapedMg)]
    case 'ph': return ['pH', a.ph!.toFixed(1)]
    case 'blank': return ['盐水', Math.round(a.volume) + ' mL']
  }
}
