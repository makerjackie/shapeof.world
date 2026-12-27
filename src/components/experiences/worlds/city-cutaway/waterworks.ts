import * as T from 'three'
import { shadows } from './east-tools'
import { mark, trace } from './flow'
import { ids } from './story'
import { group, sign, Workshop } from './workshop'
import { ageConcrete } from './waterworks-finish'
import { drinking, sanitary, viaduct } from './waterworks-plant'
import { reservoir } from './waterworks-shore'
import { WetWorks } from './waterworks-water'

/** The two plants share a display plinth only. Their pipes, tanks, water
 * surfaces, highlights and hit targets are physically separate. */
export function buildWaterworks(parent:T.Group,mobile:boolean) {
  const site=group(parent,'Western catchment and treatment works')
  const upper=group(site,'Raw intake, filtration and distribution')
  const lower=group(site,'Sanitary inlet and aeration')
  const clean=new WetWorks(), waste=new WetWorks()
  const c=new Workshop(), s=new Workshop()

  viaduct(c,-119.964,-60.028,-35.912,9.44,-5.139,-6.899)
  viaduct(c,-119.907,-98.829,-35.861,4.951,2.14)
  c.box(-89.997,-6.887,9.393,59.882,.056,.247,0x72919f,'steel')
  reservoir(upper,c,clean,mobile)
  const supply=drinking(upper,c,clean,mobile)
  const sewer=sanitary(lower,s,waste,mobile)
  c.finish(upper)
  s.finish(lower)
  ageConcrete(site)
  // The three apron elevations need separate contact planes.
  shadows(upper, [
    [-90.39,-30.48,16.4,10.16],[-78.98,-31.5,8.44,8.36],[-92.55,-21.27,10.77,6.79],
    [-92,-12.8,10.6,10.6],[-83.317,-12.8,7.74,10.54],[-77.321,-12.8,5.14,10.51],
    [-80.38,-21.31,3.12,3.402],[-77.54,-21.31,3.12,3.402],
  ],5.241)
  shadows(upper, [
    [-92.571,-2.024,12.1,10.459],[-84.639,-3.732,4.23,6.85],[-80.48,-3.732,4.23,6.85],
  ],1.323)
  shadows(lower, [
    [-64.29,1.63,5.17,6.474],[-63.86,-4.063,5.947,5.887],[-70.803,-1.645,10.2,11.357],
    [-65.222,-10.772,9.91,10],[-67.32,-20.19,14.21,9.538],[-65.52,-30.22,10.52,10.311],
    [-71.38,-31.1,6.12,4.07],
  ],-2.831)
  const ripples=clean.finish(upper)
  const froth=waste.finish(lower)
  sign(upper,[-92.51,4.328,1.867],5.874,.711,'净水厂  ·  WATERWORKS','#134e71','#caedff')
  sign(lower,[-67.351,.363,-16.48],7.524,.766,'污水厂  ·  WASTEWATER','#613f32','#ffe1ae')

  // Continue the same blue and amber indicators used in the street section.
  const waterToStreet=trace(upper,'Clear water to street',[
    [-84.62,3.114,-.047],[-78.547,3.114,-.047],[-78.547,3.114,5.839],[-78.547,.25,5.839],
    [-78.547,.25,7.157],[-60,.25,7.157],
  ],.091,0x50ceff,['tap','source'],3)
  const returnFromStreet=trace(lower,'Incoming sanitary flow',[
    [-60,-3.641,7.84],[-64.86,-3.641,7.84],[-64.86,-3.641,4.96],
  ],.091,0xffb183,['sewer','tap'],2)
  mark(upper,'source')
  mark(lower,'sewer')
  return {
    update(t:number,active:string) {
      supply(t)
      sewer(t)
      ripples(t)
      froth(t)
      const stop = ids.find(id => id === active) ?? 'slice'
      waterToStreet(t,stop)
      returnFromStreet(t,stop)
    },
  }
}
