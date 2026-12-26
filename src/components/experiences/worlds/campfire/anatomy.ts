import type { FieldId, Vec3 } from './fields'
export type AnatomyId = 'wood' | 'coal' | 'root' | 'yellow' | 'tip' | 'smoke' | 'spark' | 'plume'
export type AnatomyStation = { id: AnatomyId; title: string; body: string; field: FieldId; position: Vec3; camera: { yaw: number; pitch: number; dist: number; ty: number }; horizontal?: boolean }
export const ANATOMY: AnatomyStation[] = [
  { id:'wood',title:'木柴',body:'木头先失水，受热后分解出可燃气。眼前的火焰主要烧这些气体。',field:'fuel',position:[-.15,.108,.16],camera:{yaw:.6,pitch:.15,dist:1.7,ty:.25}},
  { id:'coal',title:'炭',body:'氧与炭反应，让裂缝、余烬发红。这里读炭床上方气温。',field:'heat',position:[.04,.074,.063],camera:{yaw:-.5,pitch:.55,dist:1.6,ty:.12}},
  { id:'root',title:'蓝色火根',body:'气体刚离开木头时，烟炱还很少。火根微弱的蓝光来自化学反应。',field:'age',position:[.09,.12,.05],camera:{yaw:.78,pitch:.16,dist:1.7,ty:.23}},
  { id:'yellow',title:'黄色火焰',body:'炽热的烟炱发出黄光。沿着视线看过去，发光的颗粒越多，看起来就越亮。',field:'soot',position:[.06,.45,0],camera:{yaw:.78,pitch:.12,dist:2.1,ty:.45}},
  { id:'tip',title:'火尖',body:'上升的火舌会收细、断开。烟炱烧掉或冷却后，可见的光就弱下来了。',field:'soot',position:[0,.95,0],camera:{yaw:.3,pitch:.18,dist:2.5,ty:.9}},
  { id:'smoke',title:'烟',body:'烟含未烧完的颗粒和凝结物；热气还含不可见气体，模型未分别求其浓度。',field:'soot',position:[.13,1.3,-.06],camera:{yaw:-.45,pitch:.15,dist:2.8,ty:1}},
  { id:'spark',title:'火星',body:'小炭粒随气流飞起，继续氧化直到熄灭。读数来自当前存活火星。',field:'speed',position:[.2,.75,.08],camera:{yaw:-.6,pitch:.18,dist:2.9,ty:.65}},
  { id:'plume',title:'热羽流与卷吸',body:'热气上升，周围空气补入。横切时朝火心的箭头显示卷吸。',field:'speed',position:[.3,.3,0],camera:{yaw:.78,pitch:.85,dist:2.5,ty:.35},horizontal:true},
]
export type LabelPoint = { id: string; x: number; y: number }
function limits(height: number) {
  const small = height < 430
  const top = Math.min(small ? 50 : height < 635 ? 118 : 178, Math.max(4, height - 253))
  const bottom = Math.max(top + 44, height - (small ? 74 : 105))
  return { top, bottom }
}
/** Clamp a projected anchor, retaining the direction of the real point. */
export function containAnchor(point: LabelPoint, width: number, height: number) {
  const { top, bottom } = limits(height)
  const x = Math.max(12, Math.min(width-12,point.x)), y = Math.max(top, Math.min(bottom,point.y))
  return { ...point, x, y, offscreen: x !== point.x || y !== point.y,
    angle: Math.atan2(point.y-y, point.x-x)*180/Math.PI }
}

// A fixed order avoids jumping controls as the flame crosses the axis.
// On a small phone held sideways, four controls fit in each outer rail.
const LEFT = ['smoke', 'yellow', 'root', 'wood']
const RIGHT = ['tip', 'spark', 'plume', 'coal']
export function layoutLabels<P extends LabelPoint>(points: P[], width: number, height: number) {
  const { top, bottom } = limits(height)
  const labelWidth = Math.min(width < 721 ? 128 : 156, Math.floor((width - 18) * .5))
  const margin = width > 920 ? Math.max(24, width/2 - 379) : 8
  const named = points.every(p => LEFT.includes(p.id) || RIGHT.includes(p.id))
  const columns = named
    ? [LEFT, RIGHT].map(ids => ids.flatMap(id => points.filter(p => p.id === id)))
    : [points.slice(0,4), points.slice(4)].map(col => col.sort((a,b) => a.y-b.y))
  return columns.flatMap((column, side) => {
    const gap = Math.max(44, Math.min(59, (bottom-top-44)/3))
    const last = Math.max(top, bottom-44)
    let previous = top-gap
    return column.map((point, i) => {
      const ceiling = last - (column.length-i-1)*gap
      const y = Math.max(previous+gap, Math.min(ceiling,point.y-22))
      previous = y
      return { ...point, left: side ? width-labelWidth-margin : margin, top: y, width: labelWidth }
    })
  })
}
