/** Camera offsets are normalised to the viewport, with positive y pointing upward. */
import type { ModeId } from './lab'

export type Rig = { tx: number; ty: number; tz: number; yaw: number; pitch: number; away: number; fov: number; x: number; y: number }
const fit = (width:number, fov:number, aspect:number) => width / (2 * Math.tan(fov * Math.PI / 360) * aspect)

export type ProbeRoom = { right:number; top:number; bottom:number; rail:number }

/** At the home angle, the projected wheel and electrodes occupy roughly
 * 112 × 94 scene units. Preserve the original camera wherever they fit.
 * The visitor's zoom is applied after this calculation. */
export function fitProbe(camera:Rig,width:number,height:number,room:ProbeRoom) {
  const upright = width<=height
  const side = upright ? 0 : room.right+9
  const right = width-9
  const top = upright ? room.bottom+9 : Math.max(48,room.top-8)
  const bottom = room.rail-(upright ? 9 : 4)
  const horizontally = !upright && right-side>80
  const vertically = (upright || height<360) && bottom-top>80
  const away = Math.max(camera.away,
    horizontally ? fit(112,camera.fov,(right-side)/height) : 0,
    vertically ? fit(upright ? 94 : 89,camera.fov,(bottom-top)/height) : 0)
  const scale = fit(1,camera.fov,1)*height/away
  const adjust = (first:number, last:number, radius:number, wanted:number) =>
    Math.max(first+radius,Math.min(last-radius,wanted))
  const x = horizontally ? adjust(side,right,56*scale,width*(1+camera.x)/2)*2/width-1 : camera.x
  const y = vertically ? 1-adjust(top,bottom,(upright ? 47 : 44.5)*scale,height*(1-camera.y)/2)*2/height : camera.y
  return { ...camera,away,x,y }
}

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
