import * as T from 'three'
import { CUP_AIM } from './cup'
import { CLEFT_ANGLE, CLEFT_X, cupCloseUp, ease, jellyApproach, MAX_DEPTH, pairedView, SOURCE_X, SOURCE_Y, SOURCE_Z, STOPS } from './model'
import type { Uniforms } from './water'

const mix = T.MathUtils.lerp
const pulse = (a: number,b: number,c: number,d: number,z: number) => ease(a,b,z)*(1-ease(c,d,z))
export const fallLevel = (z: number) => -1.08 + (z-STOPS.plain)*.0092
export const shelfAt = (z: number) => pulse(3000,3550,4060,4360,z)
export const slip = (z:number) => 32*ease(4100,4590,z)
export const trenchAt = (z: number) => pulse(5630,7650,9850,10862,z)
// The track is compressed in time and horizontal distance. True metre spacing
// returns near the bottom, where the skids settle onto a fixed sediment bed.
export const clearance = (z: number) => {
  const gap = MAX_DEPTH-z
  return gap < 3 ? gap : 3+9*Math.log1p((gap-3)/9)
}

export type Frame = ReturnType<typeof placeCamera>

/** All sights share one lens, in hull coordinates (Y upwards). Keep the
 * working distance positive by interpolating its logarithm on macro passes. */
export function placeCamera(
  camera: T.PerspectiveCamera, u: Uniforms, w: number, h: number, z: number,
  rising: boolean, lookUp: number, impact: number, comparison = 0,
) {
  const aspect = w/h, tall = aspect < .95 || (w <= 720 && h > 510), low = h <= 510
  const close = rising ? 0 : pulse(.29,17,45,230,z)
  const submerged = ease(0,6,z)
  const bob = .038*Math.sin(1.2*u.uTime.value)*(1-submerged)
  const aim = new T.Vector3(-.34-(tall ? 2.987 : 2.58)*close, 2.05-(tall ? .536 : .399)*close+bob, 0)
  let angle = (tall ? 38 : 53)-close*(tall ? 11 : 5)
  let elevation = .177+.096*close+.025*submerged
  let cx = tall ? .54-.044*close*ease(635,800,h) : .657-.055*submerged-.065*close
  let cy = (tall ? .566+.028*close : low ? .482 : .52)+(low ? .017 : .037)*ease(0,1,z)*(1-submerged)-.004*close
  const proportion = tall ? .907 : low ? .536 : .565
  const width = ((tall ? 7.54 : 8.82)-(tall ? 3.44 : 2.06)*close)/(proportion*aspect)
  const height = tall ? 10.1 : (5.24-.561*close)/(low ? .596 : .648)
  const half = Math.tan(T.MathUtils.degToRad(camera.fov*.5))
  let range = Math.max(width,height)/(2*half)
  function frame(t: number, x: number,y: number,z: number, az: number, el: number, distance: number, left: number, top: number) {
    if (t <= 0) return
    aim.lerp(new T.Vector3(x,y,z),t)
    angle = mix(angle,az,t); elevation = mix(elevation,el,t)
    range = range*Math.pow(distance/range,t)
    cx = mix(cx,left,t); cy = mix(cy,top,t)
  }
  const deep = ease(96,771,z)
  // Look down across the instruments, then move round to the forward lamps.
  frame(deep,-2.46,1.88,.36,62,.29,tall ? 16.2 : 12.23,tall ? .55 : .636,tall ? .57 : .49)
  const jelly = rising ? 0 : jellyApproach(z)
  frame(jelly,SOURCE_X,SOURCE_Y,SOURCE_Z,13.25,-.257,tall ? 15.2 : 10.25,tall ? .374 : low ? .467 : .337,tall ? .374 : .335)
  const cup = rising ? 0 : cupCloseUp(z)
  // Centre on the tie point and half of the original cup. Keep the framing
  // fixed while it shrinks. Never zoom to compensate for the change in scale.
  const catchUp = 1-Math.pow(1-cup,4.25)
  const cupRange = range*Math.pow((tall ? .436 : .338)/range,cup)
  frame(catchUp,CUP_AIM.x,CUP_AIM.y,CUP_AIM.z,tall ? 87 : 65,.498,cupRange,tall ? .564 : .617,tall ? .581 : .527)
  range = cupRange
  // Only in the recovered close-up. Both cups stand on one plane at the
  // same distance. Frame the complete pair even on a narrow portrait phone.
  const pair=comparison*pairedView(cup)
  const pairRange=Math.max(tall ? .46 : low ? .384 : .352,.178/(.823*aspect*2*half))
  frame(pair,CUP_AIM.x,CUP_AIM.y,CUP_AIM.z,90,.284,pairRange,
    tall ? .5 : .615,tall ? .557 : low ? .479 : .526)
  const shelf=shelfAt(z), rocks=trenchAt(z)
  // Pull clear of the entire vehicle before following the flocs. Aim
  // through the lights, so the snowfall crosses a long, diagonal beam.
  const approach=pulse(1570,2110,3250,3540,z)
  const leaving=pulse(4100,4380,5500,6820,z)
  const flurry=approach+leaving
  const away=ease(1290,2090,z)
  const between=ease(1960,4610,z)
  const azimuth=mix(tall ? 33 : 47,tall ? 26 : 39,between)
  const compact=1-ease(1.07,1.65,aspect)
  const far=tall ? Math.max(31,20.8/aspect) : Math.max(low ? 24.6 : 24.2,30.1/aspect)
  frame(away,-2.76,1.05,.17,azimuth,-.128-.051*between,far,
    tall ? .542 : .638,tall ? .486 : low ? .427 : .421)
  // The whale remains framed from above when the work lights move.
  const wide = ease(1.775,2.16,aspect)
  const distance = mix(13.03,12.5,ease(1.6,1.775,aspect))-.42*wide
  const over=pulse(3190,3600,4000,4420,z)
  frame(over,-11.57-.06*slip(z), -.26+(fallLevel(z)+1.08)*.86,1.12,
    tall ? 117 : 151, tall ? .91 : .72,tall ? 22.4 : distance,
    tall ? .519 : .617+.052*wide, tall ? .526 : (low ? .444 : .48)-.023*wide)
  const pullback=4*over*(1-over)
  // Allow for the stern swinging right as the view arcs over the ledge,
  // including the last metre of the snow passage on square tablets.
  range*=1+pullback*(tall ? .923 : .429+.284*compact)
  const arc=tall ? Math.max(0,.55-aspect)*.54 : .055+.083*compact+(low ? .036 : 0)
  cx-=pullback*((tall ? .252 : .191)+arc*ease(.21,.49,over))
  cy+=pullback*(tall ? .016 : low ? .168 : .104)*(1-ease(3380,3620,z))
  elevation+=.394*pullback*ease(3990,4280,z)
  elevation+=.324*pulse(4190,4300,4350,4630,z)
  // A low tracking view into the cleft. Keep the keel in silhouette between
  // the two scarps. Move closer only after the light has left the walls.
  const journeyUp=rising ? ease(0,165,z) : 0
  frame(journeyUp,-1.12,1.61,0,tall ? 34 : 52,.116,tall ? Math.max(31.6,13.9/aspect) : Math.max(low ? 17.16 : 16.74,19.9/aspect),
    tall ? .52 : .586,tall ? .563 : low ? .465 : .514)
  const walls=ease(5020,6220,z)
  const through=ease(5940,10050,z)
  const size=tall ? Math.max(39,29.2/aspect) : low ? 27.9 : 29.4
  frame(walls,CLEFT_X,1.64,0,CLEFT_ANGLE+2.6*(through-.41),-.157,
    size*(1.055-.096*through),tall ? .5 : .574,tall ? .494 : low ? .437 : .479)
  const floor=ease(9880,10899,z)
  frame(floor,-1.39,1.285,.18,tall ? 34.5 : 61,.292,
    tall ? Math.max(24.2,14.25/aspect) : Math.max(low ? 17.78 : 17.55,22.75/aspect),
    tall ? .501 : .58,tall ? .566 : low ? .456 : .54)
  const touchdown = impact < 0 ? 0 : Math.exp(-6*impact)*Math.sin(impact*10.5)
  aim.y += .165*touchdown
  // In the height comparison the eye pulls back, looking up from the skids.
  const retreat = ease(0,.64,lookUp)
  frame(retreat,-4.42,4.15,.34,66,-.008,tall ? 131 : 119,tall ? .5 : .62,tall ? .762 : low ? .764 : .811)
  camera.far = Math.max(75,range+19)+retreat*97
  camera.aspect = aspect
  const d = T.MathUtils.degToRad(angle)
  const look = new T.Vector3(-Math.cos(d),elevation,Math.sin(d)).normalize()
  camera.position.copy(aim).addScaledVector(look,range)
  camera.lookAt(aim)
  camera.setViewOffset(w,h,(.5-cx)*w,(.5-cy)*h,w,h)
  camera.updateMatrixWorld()
  u.uRight.value.setFromMatrixColumn(camera.matrixWorld,0).multiplyScalar(2*half*aspect)
  u.uUp.value.setFromMatrixColumn(camera.matrixWorld,1).multiplyScalar(2*half)
  u.uRay.value.setFromMatrixColumn(camera.matrixWorld,2).negate()
    .addScaledVector(u.uRight.value,.5-cx).addScaledVector(u.uUp.value,cy-.5)
  u.uBalance.value = range-.1
  const waterline = tall ? .658-.024*(1-ease(620,820,h)) : low ? .828 : .798
  u.uLine.value = waterline+Math.min(1.35, z*.229)
  return { tall, low, cup, pair, jelly, shelf, flurry, rocks, floor, journeyUp, pullback, range }
}
