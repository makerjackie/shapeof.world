/** Rack in metres. Extents and inventory are documented. Local spacing,
 * suspension, heights between beams and sizes except the largest bell and M3-8 are estimates
 * from the overall plate. See SOURCES. The origin lies on the long beam. */
export const RACK = {
  length:7.48, depth:3.35, height:2.73,
  left:-3.37, right:3.37, end:2.94,
  bass:1.276, middle:2.115, top:2.6475,
  first:[.54,2.35], second:[-2.48,-.86], third:[.74,2.53],
} as const
export const GROUPS = [
  // first row in the survey, type, short arm, interval on the beam, body heights
  [1, 'niu',true, .606,2.284,[.16,.177,.195,.211,.233,.25]],
  [7, 'niu',false,-2.422,-.923,[.17,.191,.206,.224,.241,.263]],
  [13,'niu',false,.806,2.458,[.148,.162,.176,.19,.219,.235,.257]],
  [20,'short',true,.293,2.773,[.139,.157,.176,.192,.215,.231,.242,.272,.289,.311,.34]],
  [31,'plain',false,-3.179,-.186,[.16,.18,.198,.22,.235,.25,.274,.303,.321,.336,.353,.373]],
  [43,'long',false,-.127,3.184,[.221,.24,.26,.289,.325,.349,.381,.43,.456,.481]],
  [53,'large',true,.452,2.721,[.878,.843,.711]],
  [56,'large',false,-3.103,3.105,[.48,.515,.554,.598,.634,.883,.696,.735,.808,.849]],
] as const

export type Style = typeof GROUPS[number][1] | 'bo'
export type Seat = {
  row: number
  style: Style
  h: number
  lean: number
  cross: boolean
  at: number
  x: number
  y: number
  z: number
  beam: number
  jaw: number
}

function hang([first,type,cross,start,end,heights]: typeof GROUPS[number]): Seat[] {
  const beam = first<20 ? RACK.top : first<53 ? RACK.middle : RACK.bass
  const widths = heights.map((h,i)=>h*(first+i===61 ? .756 : type==='plain' ? .8 : .853))
  const gap = (end-start-widths.reduce((a,b)=>a+b,0))/(heights.length-1)
  let cursor = cross ? end : start
  return heights.map((h,i)=>{
    const sign = cross ? -1 : 1
    const at = cursor+sign*widths[i]/2
    cursor += sign*(widths[i]+gap)
    const row = first+i
    const style = row===61 ? 'bo' : type
    const lean = style==='niu' || style==='bo' ? 0
      : first===53 ? -.51 : first===56 ? -.342 : -Math.atan2(.28,.96)
    const hook = lean ? 1.121 : style==='bo' ? 1.15 : 1.163
    const forward = lean ? .161 : 0
    const neck = lean ? -.146 : 0
    // Back of the handle runs behind the beam. Close the short distance
    // between each eye and its suspension with a fitted bronze link.
    const offset = (neck-Math.sin(lean)*hook-Math.cos(lean)*forward)*h
    const jaw = beam-(first<20?.069:first<53?.155:.132)
    return {
      row,style,lean,h,cross,at,beam,jaw,
      x:cross ? RACK.left+offset : at,
      y:jaw-h*(Math.cos(lean)*hook-Math.sin(lean)*forward),
      z:cross ? at : offset,
    }
  })
}

export const SEATS = GROUPS.flatMap(hang)
export const ANCHOR = SEATS[49]
export const MOULD_BELL = SEATS[42]

// Original staging, not an archaeological reconstruction of the building.
// Foot position (x,y,z), height multiplier.
export const LAMPS = [
  [-3.931,0,3.575,1.03],[-4.14,0,3.24,1.94],
  [4.207,0,.176,1.81],[4.116,0,.792,1.06],
  [-4.52,.14,-1.9,1.35],[-1.64,.54,-2.57,1.05],
  [1.69,.54,-2.6,.99],[2.1,.54,-2.7,.7],
  [-4.88,.54,.19,.96],[4.49,.14,-2.18,1.26],
] as const

