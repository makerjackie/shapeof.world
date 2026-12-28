/** Place annotations against the measured UI, including the layout during a rotation. */
export type Spot = [x:number, y:number, visible:boolean, clearance?:number]
type Rect = { left:number; top:number; right:number; bottom:number }

function overlap(a:Rect, b:Rect, space = 5) {
  return a.left < b.right+space && a.right > b.left-space && a.top < b.bottom+space && a.bottom > b.top-space
}

const candidates = [
  [0,-1],[0,1],[1,0],[-1,0],[1,-1],[-1,-1],[1,1],[-1,1],
] as const

/** Position the leader and text together. A marker never becomes clickable under a control. */
export function placeLabels(box:HTMLElement, spots:Spot[]) {
  if (box.childElementCount !== spots.length) return
  const bounds = box.getBoundingClientRect(), parent = box.parentElement!
  const { width, height } = bounds
  const compact = height < 510 || width < 721
  const blockers:Rect[] = []
  const block = (node:Element) => {
    const b = node.getBoundingClientRect()
    if (b.width < 1 || b.height < 1) return
    blockers.push({ left:b.left-bounds.left, top:b.top-bounds.top, right:b.right-bounds.left, bottom:b.bottom-bounds.top })
  }
  parent.querySelectorAll('.wk-title, .wk-card, .wk-transport, .wk-hint, .wk-tools, .wk-steps').forEach(block)
  parent.closest('.experience-page')?.querySelectorAll('.experience-header, .follow-stay--chip').forEach(block)
  const taken = [...blockers]
  const items = Array.from(box.children) as HTMLElement[]
  const metrics = items.map(e=>({ w:e.offsetWidth/2, h:e.offsetHeight/2 }))
  // Place the moving car first. Other labels stay anchored near their own section of the road.
  const order = items.map((_,i)=>i)
  if (box.dataset.set === 'road' || box.dataset.set === 'regen') order.unshift(order.pop()!)
  const margin = compact ? 7 : 13
  const cut = box.dataset.set === 'cut'
  const smallGaps = compact ? [11,26,42] : [17,35,58]
  const cutGaps = [Math.min(84,height*.091),...smallGaps]
  for (const index of order) {
    const item = items[index], [px,py,visible,clearance] = spots[index]
    let shown = false
    if (visible && Number.isFinite(px+py) && px >= margin && py > 49 && px < width-margin && py < height-margin) {
      const { w,h } = metrics[index]
      const available = (r:Rect) => !taken.some(b=>overlap(r,b))
      // Keep the narrow exposed cylinder clear. The cap leads to the right, winding to the left.
      const directions = clearance ? [candidates[0],candidates[1],candidates[2],candidates[3]] :
        cut ? [candidates[index === 0 ? 2 : 3], ...candidates] : candidates
      // Keep the brake disc itself clear at every zoom level.
      const gaps = clearance ? [clearance+4,clearance+14] : cut ? cutGaps : smallGaps
      for (const gap of gaps) {
        for (const [dx,dy] of directions) {
          const x = Math.max(w+margin, Math.min(width-w-margin, px+dx*(w+gap*(clearance ? 1 : .85))))
          const y = py+dy*(h+gap)
          if (y-h < 55 || y+h > height-margin || w*2+2*margin > width) continue
          const text = { left:x-w, right:x+w, top:y-h, bottom:y+h }
          if (!available(text)) continue
          const vx = px-x, vy = py-y, length = Math.hypot(vx,vy)
          const edge = Math.min(w/(Math.abs(vx)||1e-6),h/(Math.abs(vy)||1e-6))
          if (edge >= .99 || length > (compact ? 105 : 145)) continue
          const x0 = x+vx*edge, y0 = y+vy*edge
          const line = { left:Math.min(x0,px)-2, top:Math.min(y0,py)-2, right:Math.max(x0,px)+2, bottom:Math.max(y0,py)+2 }
          if (!available(line)) continue
          taken.push(text,line)
          item.style.left = x+'px'
          item.style.top = y+'px'
          item.style.setProperty('--ev-lead',length*(1-edge)+'px')
          item.style.setProperty('--ev-angle',Math.atan2(vy,vx)+'rad')
          item.style.setProperty('--ev-tip-x',vx+'px')
          item.style.setProperty('--ev-tip-y',vy+'px')
          shown = true
          break
        }
        if (shown) break
      }
    }
    if (item.dataset.off !== String(!shown)) item.dataset.off = String(!shown)
  }
}
