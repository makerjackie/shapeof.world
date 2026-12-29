/** Qualitative optical illustration inherited from fire-gravity, not reacting-flow measurements. */
export function flameShape(gravity: number) {
  const g = Number.isFinite(gravity) ? Math.max(0, Math.min(1, gravity)) : 1
  const buoyancy = Math.sqrt(g)
  return { gravity: g, height: .78 + .92 * buoyancy, radius: .60 - .29 * buoyancy }
}
export function relax(current: number, target: number, dt: number) { return current + (target-current)*(1-Math.exp(-Math.max(0,dt)*3)) }
export const FRAME = { scale:3.5, offset:.6 }
export const CANDLE_REGIONS = [
  { id:'whole',label:'全貌',title:'一支蜡烛，也是一团火',body:'蜡先化成油，再变成气，火苗烧的还是气。点一层，看看里面。',focus:0,x:0,y:.8 },
  { id:'core',label:'焰心',title:'暗处，蜡正在变成气',body:'液态的蜡沿烛芯爬上来，变成蒸气。这里燃料多，空气少，所以又暗又不算太热。',focus:1,x:.04,y:.35 },
  { id:'luminous',label:'内焰',title:'黄色来自发光的碳粒',body:'蜡蒸气受热，生出细小的碳粒，烧得发黄光。最亮的地方不一定最热。',focus:2,x:.12,y:.92 },
  { id:'outer',label:'外焰',title:'最外面一层，空气进来了',body:'燃料在这里遇到充足的氧，烧得更干净。它常比黄色的地方更热，却没那么亮。',focus:3,x:.21,y:.72 },
] as const
export type CandleRegion = typeof CANDLE_REGIONS[number]['id']
