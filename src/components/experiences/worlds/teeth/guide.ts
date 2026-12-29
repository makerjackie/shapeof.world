import { CLEAN_END, EXTRAS, PLACED, SEAL_END, SEATED, decayStage, type Shot, type Visit } from './model'
import { scenes } from './story'

const pathology = [
  '表面完整。窝沟里的细菌能利用食物中的糖产酸。',
  '细菌利用糖产酸，牙釉质流失矿物质。白斑出现了，表面还没破。',
  '表面破了一个洞。已经缺掉的部分长不回来了。',
  '表面只破了一个小口，下面的牙本质已经向两边蛀开了。',
  '病变越来越靠近牙髓，可能引起炎症。牙髓状况要由牙医检查判断。',
]
const stages = ['完好', '白斑', '成洞', '进入牙本质', '靠近牙髓']

export const demos: Partial<Record<Shot, number>> = {
  predict: 1.48,
  canals: 3.35,
  mineral: 4.75,
  cavity: 3.95,
  filling: 3.6,
  endo: 4.8,
  cap: 3.12,
  implant: 5.8,
  arches: 4.4,
  contact: 2.67,
}
// Only the estimate waits on the main line. Side trips keep their own
// first-press demonstrations so old links remain interactive.
export const waitsForDemo = (id: Shot) => !!demos[id] && (id === 'predict' || EXTRAS.includes(id))
export const repeatable: Partial<Record<Shot, number>> = { ...demos, slice: 3.48 }
export const canClose = (shot: Shot) => ['slice', 'pulp', 'cavity', 'filling', 'endo', 'mineral', 'socket'].includes(shot)

/** Restore the section for guided treatments. Scrubbing by hand can
 * still show any stage from the outside, including just the small entry. */
export function guidedVisit(v: Visit): Visit {
  if (v.shot === 'mineral') return { ...v, protect: true }
  return v.shot === 'endo' || v.shot === 'filling' || v.shot === 'cavity' ? { ...v, section: true, through: false } : v
}
export function explain(v: Visit) {
  const { shot, value: t } = v
  if (!v.section && canClose(shot) && shot !== 'cavity' && shot !== 'mineral')
    return '牙釉质包住牙冠，牙骨质包住牙根。打开剖面，再看里面的结构。'
  if (shot === 'canals' && t > 0.57) return '这颗牙有三条。靠近门牙的那根里有两条，一条朝脸颊，一条朝舌头。另一根里有一条。'
  if (shot === 'mineral' && v.protect) return '青色小点向里走。表面还没破，唾液和氟化物能帮助牙釉质补回矿物质。'
  if (shot === 'cavity') return pathology[decayStage(t)]
  if (shot === 'predict' && v.done) return '上下拖动切面，看看洞壁在哪里向外张开。'
  if (shot === 'predict' && v.guess !== null) return '虚线是你猜的洞宽，量在洞口下方 1.5 毫米处。向下拖，剖开看看。'
  if (shot === 'filling' && t >= SEATED.filling) return '补完几乎看不出来，只剩一圈细缝。往下看，这个例子里的牙髓和牙根都保留着。'
  if (shot === 'filling' && t > PLACED + 0.1) return '软软的材料填好以后，用蓝光一照，它就变硬了。'
  if (shot === 'endo' && v.through) return '转到侧面，第三条也露出来了。橙色标出根管里的材料，乳白色标出髓室和开口处的修复。'
  if (shot === 'endo' && t >= 0.999) return '三条根管都填好了，剖面里只看得见两条。上面的开口也补好了。'
  if (shot === 'endo' && t >= SEAL_END) return '根管已充填。现在用牙色材料修复髓室和上方的开口。'
  if (shot === 'endo' && t >= CLEAN_END) return '清洁、消毒后，牙医用橙色所示的材料填实根管。'
  if (shot === 'endo' && t > 0.04) return '再看一个牙髓严重发炎的例子。牙医正清除病变的牙髓，留意两边的牙根。'
  if (shot === 'cap' && t >= SEATED.cap) return '冠盖住了修整后的牙体。向回拖，把它取下，看看哪些地方仍是自己的牙。'
  if (shot === 'implant' && t >= SEATED.implant) return '这里靠种植体支撑人工冠。向回拖，可依次看清人工冠、基台和种植体。'
  if (shot === 'arches' && t >= 0.982) return '上牙略盖住下牙，后牙的牙尖彼此错开。拖动滑杆，慢慢重看。'
  return scenes[shot].body
}

/** The heading. A question gives way to its answer once the picture has shown it. */
export function heading(v: Visit) {
  const { shot, value: t } = v
  if (shot === 'endo' && t >= 0.999) return '这颗牙的根保住了'
  if (shot === 'canals' && t > 0.57) return '三条，有一根里藏着两条'
  if (shot === 'mineral' && v.protect && t > 0.67) return '趁没破，还能补回一些'
  if (shot === 'cavity' && decayStage(t) === 3) return '洞口不大，里面已经蛀开'
  if (shot === 'cavity' && decayStage(t) > 3) return '再往里，就是牙髓'
  if (shot === 'filling' && t >= SEATED.filling) return '补上了，只剩一圈细缝'
  if (shot === 'implant' && t >= SEATED.implant) return '骨里的种植体，当了牙根'
  return scenes[shot].title
}

export function track(v: Visit) {
  const t = v.value
  switch (v.shot) {
    case 'predict':
    case 'slice':
      return { label: '剖切深度', start: '外表', end: '正中', readout: Math.round(t * 100) + '%' }
    case 'canals':
      return { label: '根管透视', start: '剖面', end: '透视', readout: Math.round(t * 100) + '%' }
    case 'mineral':
      return { label: '早期变化', start: '白斑', end: v.protect ? '再矿化' : '产酸' }
    case 'cavity':
      return { label: '蛀牙的进程', start: '浅', end: '', readout: stages[decayStage(t)], note: '示意进程，回拖可重看' }
    case 'filling':
      return { label: '装回填料', start: '分离', end: '就位' }
    case 'endo':
      return {
        label: '清理与封闭',
        start: '治疗前',
        end: '',
        readout: t < CLEAN_END ? '清洁消毒' : t < SEAL_END ? '充填根管' : '修复开口',
      }
    case 'cap':
      return { label: '修复冠拆装', start: '分离', end: '就位' }
    case 'implant':
      return { label: '种植组件拆装', start: '分离', end: '就位', note: '省略愈合过程' }
    case 'arches':
    case 'contact':
      return { label: '咬合程度', start: '张开', end: '合上' }
    default:
      return null
  }
}
