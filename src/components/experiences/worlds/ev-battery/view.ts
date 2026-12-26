/** Camera offsets are normalised to the viewport, with positive y pointing upward. */
import type { ModeId } from './lab'

export type Rig = { tx: number; ty: number; tz: number; yaw: number; pitch: number; away: number; fov: number; x: number; y: number }
const fit = (width:number, fov:number, aspect:number) => width / (2 * Math.tan(fov * Math.PI / 360) * aspect)

export function rig(mode:ModeId, portrait:boolean, aspect:number, opening:boolean, bare:boolean, short:boolean):Rig {
  const side = (offset:number) => bare || portrait ? 0 : offset
  const top = (offset:number) => bare ? 0 : offset
  if (mode === 'miles') {
    const away = bare ? 57 : portrait ? 107 : short ? 99 : 71
    return {
      tx:-3.1, ty:0, tz:2.6, yaw:-Math.PI/2, pitch:portrait ? .78 : .708,
      away:Math.max(away,fit(26,30,aspect)), fov:30, x:side(short ? .407 : .32), y:top(portrait ? -.177 : short ? .125 : .061),
    }
  }
  if (mode === 'inside') return {
    tx:0, ty:9, tz:-5, yaw:portrait ? -.29 : -.4, pitch:.19,
    away:Math.max(bare ? 188 : short ? 350 : 259,fit(156,30,aspect)), fov:30, x:side(short ? .41 : .29), y:top(portrait ? -.223 : short ? .117 : .096),
  }
  if (mode === 'charge') return {
    tx:portrait ? -.9 : -1.5, ty:8, tz:-4, yaw:-.28, pitch:.189,
    away:Math.max(short ? 305 : 225,fit(portrait ? 131 : 121,30,aspect)), fov:30, x:side(short ? .43 : .33), y:top(portrait ? -.163 : short ? .135 : .062),
  }
  if (mode === 'heat') return {
    tx:.33, ty:.67, tz:-.07, yaw:-1.043, pitch:.41,
    away:Math.max(bare ? 8.7 : short ? 11.94 : 9.66,fit(portrait ? 5.37 : 7.94,30,aspect)), fov:30,
    x:side(.368), y:top(portrait ? -.181 : short ? .137 : .031),
  }
  const fov = portrait ? 34 : 30
  const away = portrait ? Math.max(10.4, fit(bare ? 4.87 : 5.08, fov, aspect))
    : Math.max(bare ? 7.89 : short ? 10.35 : opening ? 9.32 : 9.16, fit(bare ? 5.13 : 7.82, fov, aspect))
  return { tx:.1, ty:.7, tz:0, yaw:portrait ? -.933 : -.856, pitch:.159, away, fov,
    x:side(short ? .391 : .346), y:bare ? -.111 : portrait ? -.218 : short ? .138 : -.061 }
}
