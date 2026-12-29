import * as T from 'three'
import { CUP_AIM } from './cup'
import { ease, jellyApproach, MAX_DEPTH, SOURCE_X, SOURCE_Y, SOURCE_Z, STOPS } from './model'
import type { Uniforms } from './water'

const mix = T.MathUtils.lerp
const pulse = (a: number,b: number,c: number,d: number,z: number) => ease(a,b,z)*(1-ease(c,d,z))
export const fallLevel = (z: number) => -1.08 + (z-STOPS.plain)*.0092
export const shelfAt = (z: number) => pulse(2670,3680,4100,4980,z)
export const slip = (z:number) => 23*ease(4080,5140,z)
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
  rising: boolean, lookUp: number, impact: number,
) {
  const aspect = w/h, tall = aspect < .95 || (w <= 720 && h > 510), low = h <= 510
  const close = pulse(.29,17,45,230,z)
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
  const cup = rising ? 0 : pulse(27,67,650,804,z)
  // Centre on the tie point and half of the original cup. Keep the framing
  // fixed while it shrinks. Never zoom to compensate for the change in scale.
  const catchUp = 1-Math.pow(1-cup,4.25)
  const cupRange = range*Math.pow((tall ? .436 : .338)/range,cup)
  frame(catchUp,CUP_AIM.x,CUP_AIM.y,CUP_AIM.z,tall ? 87 : 65,.498,cupRange,tall ? .564 : .617,tall ? .581 : .527)
  range = cupRange
  const shelf = shelfAt(z), rocks = trenchAt(z)
  const empty = pulse(1180,2420,5600,7040,z)
  frame(empty,-4.12,1.65,.21,83,.12,tall ? 17.97 : 13.77,tall ? .58 : .638,tall ? .574 : .464)
  const pass = pulse(4520,5510,5630,7880,z)
  frame(pass,-4.87,1.18,.39,99,.624,tall ? 16.87 : 15.62,tall ? .548 : .609,tall ? .585 : .462)
  // Keep the red case below the frame in landscape, even near the wide
  // end of the light sweep. Keep the jaw above the common controls.
  const wide = ease(1.775,2.16,aspect)
  const distance = mix(13.03,12.5,ease(1.6,1.775,aspect))-.42*wide
  frame(shelf,-11.57-.06*slip(z), -.26+(fallLevel(z)+1.08)*.86,1.12,
    tall ? 117 : 151, tall ? .91 : .72,tall ? 22.4 : distance,
    tall ? .519 : .617+.052*wide, tall ? .526 : (low ? .444 : .48)-.023*wide)
  // Pass through the pool of light before the carcass comes into view,
  // then follow the cloud beyond the lip of the plain.
  const approach = pulse(2430,3060,3130,3510,z)
  const leaving = pulse(4190,4490,4550,5250,z)
  const flurry = approach+leaving
  frame(approach,-9.91,-.014,.94,72,.161,tall ? 9.42 : 7.79,tall ? .495 : .542,tall ? .594 : .554)
  frame(leaving,-8.99,1.411,1.18,107,.238,tall ? 10.39 : 8.34,tall ? .497 : .56,tall ? .591 : .49)
  const walls = ease(5410,7420,z)
  frame(walls,-2.55,1.79,0,mix(162,181,ease(7020,10100,z)),1.23+2.91*rocks,tall ? 34.2 : low ? 26.76 : 25.33,
    tall ? .499 : .605,tall ? .484 : low ? .399 : .401)
  const floor = ease(9720,10899,z)
  frame(floor,-4.41,1.08,.31,tall ? 46.5 : 69,.321,
    tall ? 24.4 : low ? 15.62 : 15.72,tall ? .526 : .592,tall ? .557 : low ? .481 : .546)
  const touchdown = impact < 0 ? 0 : Math.exp(-6*impact)*Math.sin(impact*10.5)
  aim.y += .165*touchdown
  // In the height comparison the eye pulls back, looking up from the skids.
  const retreat = ease(0,.64,lookUp)
  frame(retreat,-4.42,4.15,.34,66,-.008,tall ? 131 : 119,tall ? .5 : .62,tall ? .762 : low ? .764 : .811)
  camera.far = 75+retreat*132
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
  return { tall, low, cup, jelly, shelf, flurry, rocks, floor, range }
}
