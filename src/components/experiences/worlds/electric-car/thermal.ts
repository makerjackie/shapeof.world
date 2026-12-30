import { Color, MeshStandardMaterial, type Material } from 'three'

/** False-colour overlay for lumped temperatures. These are component means,
 * not an infrared image, an incandescent disc or a finite-element solution. */
export const THERMAL_STOPS = [
  [23,'#145b87'], [32,'#91adbf'], [43,'#e5bc71'], [57,'#ed772a'], [73,'#b53318'],
] as const
const palette=THERMAL_STOPS.map(([,tone])=>new Color(tone))
export const heatPosition=(celsius:number)=>Math.max(0,Math.min(1,(celsius-23)/50))
export function temperatureColor(celsius:number,out=new Color()) {
  let i=1
  while(i<THERMAL_STOPS.length-1&&THERMAL_STOPS[i][0]<celsius)i++
  const a=THERMAL_STOPS[i-1][0],b=THERMAL_STOPS[i][0]
  return out.copy(palette[i-1]).lerp(palette[i],Math.max(0,Math.min(1,(celsius-a)/(b-a))))
}

/** Keep machining marks, vertex occlusion and the studio highlights. Only
 * dedicated materials enter this pass, so a cooler housing or a caliper
 * cannot inherit the temperature of a hotter neighbour. */
export function thermalPaint(...materials:Material[]) {
  const originals=materials.filter((m):m is MeshStandardMaterial=>m instanceof MeshStandardMaterial)
    .map(m=>({m,base:m.color.clone(),emission:m.emissive.clone(),metal:m.metalness}))
  let last=0,previous=0
  const tone=new Color()
  return (temperature:number,strength:number)=>{
    if(strength===previous&&(strength===0||temperature===last))return
    last=temperature
    previous=strength
    temperatureColor(temperature,tone)
    for(const {m,base,emission,metal} of originals) {
      m.color.copy(base).lerp(tone,strength*.92)
      m.emissive.copy(tone).multiplyScalar(.048*strength).add(emission)
      m.metalness=metal*(1-.44*strength)
    }
  }
}
