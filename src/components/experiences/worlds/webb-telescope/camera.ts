import type * as T from 'three'
import { DEG, ease, EVENTS, lerp } from './model'
import { distances, portrait } from './framing'
import { splitDirection } from './fairing'

export type View = { close: number; release: number; time: number; heat?: number; layers?: number; wings?: number; pullback?: number }

// An orbit measured in deployment distance. Reversing the mechanism retraces
// exactly the same camera path. Each end is a stationary composition.
type Shot = [yaw: number, altitude: number, roll: number, height: number, y: number, z: number, x: number, width: number]
function cross(a: Shot, b: Shot, t: number): Shot {
  return a.map((v,i) => lerp(v,b[i],t)) as Shot
}

// Envelope of the moving parts in the camera plane (metres). Follow
// the off-centre mass as each pallet and boom moves, with a little room
// for the silhouette and the different safe areas on shorter phones.
const portraitTrack = [
  // time, width, height, x, y
  [0,    5.66, 11.19, -1,   .26],
  [.061, 10.2, 11.16,  .86, .52],
  [.113, 10.3, 11.23,  .93, .55],
  [.148, 10.51,12.08, 1.02, .15],
  [.213, 16.76,12.16,-1.62,-.16],
  [.261, 16.75,12.16,-1.59,-.21],
  [.31,  17.57,12.01, -.6, -.55],
  [.392, 16.67,12.98, -.6,  .01],
  [.455, 14.2, 13.6,  -.67, .15],
  [.507, 11.42,14.34, -.61, .1],
  [.552, 11.53,14.52,-1.4,  .12],
  [.583, 11.85,14.12,-1.36, .38],
  [.632, 14.76,13.42,  .21, .87],
  [.71,  14.52,13.46,  .33, .34],
  [.779, 14.71,12.83,  .18,-.35],
] as const
function phoneTrack(time: number, w: number, h: number) {
  let i = 1
  while (i < portraitTrack.length - 1 && time > portraitTrack[i][0]) i++
  const a = portraitTrack[i - 1], b = portraitTrack[i]
  const k = ease(a[0], b[0], time)
  const compact = w <= 720 && h <= 815
  // On the shortest phones the day shares the playback row.
  const mini = compact && h < 640
  const reserved = mini ? 205 : compact ? 251 : 322
  const available = Math.min(.608, 1 - reserved / h)
  const size = Math.max(lerp(a[1],b[1],k)*h/w,lerp(a[2],b[2],k)/available)
  const centre = .5 - (mini ? 22 : compact ? 20 : 5) / h
  return { size, x: lerp(a[3],b[3],k)*h/(w*size), y: centre + lerp(a[4],b[4],k)/size }
}

export function frame(camera: T.PerspectiveCamera, state: View, w: number, h: number) {
  const { close, release, time } = state
  const aspect = w / h
  // Match the two arrangements of the shared controls.
  const phone = +portrait(w,h)
  const { heat=0, wings=0, pullback=0 } = state
  const short = 1 - ease(420,835,h)
  const narrow = 1 - ease(1.02,1.52,aspect)
  const stowed: Shot = [splitDirection/DEG-3, -6, 17-14*phone, 14.57, 3.75, 0, .667 + .037*narrow, phone ? 12.32 : 18.64]
  const closed: Shot = [-49, 5, 20-12*phone, 22.64, 5.81, 0, .66, 8.71]
  const boost = (1 - phone) * (1 - short*.62) * (1 - narrow*.72)
  const solar: Shot = [-63, -10-17*boost, 11-7*phone+3*boost, 15.52/(1+.2*boost), 3.32-.32*boost, -1.1, .612, 9.87]
  const radio: Shot = [-58, -18-5.5*boost, 7-5*phone+4*boost, 15.96/(1+.2*boost), 3.05+.19*boost, -1.82, .605, 10.76]
  const trays: Shot = [-50, 6, 4-4*phone, 17.05, 3.42, -.21, .557, 19.64]
  const flap: Shot = [-41, 10, 1, 17.6, 3.65, -.41, .561, 19.7]
  const pull: Shot = [-18, 23, -3, 19.01, 2.47, .25, .622, 15.8]
  const gap: Shot = [-27, -7, -3, 17.26, 3.12, .56, .604, 16.65]
  const secondary: Shot = [-38, 10, 2, 18.92, 4.65, 1.19, .59, 17.38]
  const whole: Shot = [-9, 9.6, -1, 14.56, 2.87, .82, .627, 14.9]

  let shot = cross(stowed, closed, ease(0,1,close))
  shot = cross(shot,solar,ease(.045,1,release))
  shot = cross(shot,radio,ease(0,.085,time))
  shot = cross(shot,trays,ease(.09,.204,time))
  shot = cross(shot,flap,ease(.211,.375,time))
  shot = cross(shot,pull,ease(.369,.565,time))
  shot = cross(shot,gap,ease(.548,.709,time))
  shot = cross(shot,secondary,ease(.704,.805,time))
  shot = cross(shot,whole,ease(.811,.995,time))
  const layers = state.layers ?? 0
  const inspect = ease(.013, .42, layers)
  const stack: Shot = [-19, lerp(-5.7,-3.5,ease(.2,1,layers)), -3.4, 13.48, .77+1.23*ease(.14,1,layers), .4, .615, 16.04]
  const shade: Shot = [-17, -5.9, -2, 18.11, 3.84-2.23*phone, .4, .623, 15.56]
  // Come straight from the incoming thermal angle, without swinging back
  // through the deployment camera behind the rising secondary support.
  const bridge = wings > 0 && wings < 1 && time <= EVENTS[15][2]
  const thermal = bridge ? 1 : heat
  shot = cross(shot,cross(shade,stack,inspect),thermal)
  const turn = ease(EVENTS[15][2],1,time)
  const joining: Shot = [22-(36+4*phone)*turn, 5+5*turn, -2, 10.48+.49*short, 4.85, .58, .646, 8.3]
  shot = cross(shot,cross(joining,whole,ease(.914,1,time)*(1-phone)),wings)
  if (bridge) {
    // The upper elbow rises above the primary before it swings forward.
    // Follow it up from the cutaway, then settle on the folded wings.
    const rise = ease(.0,.173,wings) * (1-ease(.64,.975,wings))
    shot[3] = lerp(shot[3],19.25,rise)
    shot[4] = lerp(shot[4],4.96,rise)
    shot[7] = lerp(shot[7],15.84,rise)
  }
  const [az, alt, roll, height, y, z, x, width] = shot
  const fov = lerp(29 - 6*phone - (10-4*phone)*ease(.809,1,time),10,thermal*(1-wings))
  const inFlight = ease(.02,1,release)
  const squat = 1 - ease(620,817,h)
  const tall = lerp(31.84+4.18*squat, height*(1.52+.21*squat), inFlight)
  // The top bar and transport have fixed touch targets in short portrait views.
  const clearance = 1 + Math.max(0,580-h)/300
  const normal = Math.max(tall,width*1.043/aspect)*clearance
  const track = phoneTrack(time,w,h)
  const follow = inFlight * (1 - ease(.779,.866,time)) * (1 - thermal) * (1 - wings)
  // Clear the shared sound and sources buttons as the arm crosses the
  // top of a short landscape view, with space below for the step bar.
  const header = (1 - phone) * wings * (1 - ease(420,600,h))
  const nominal = phone ? lerp(normal,track.size,follow)
    : Math.max(height,width*1.19/aspect) * (1+(.093 + .014*inFlight)*short+.072*header)
  const orbit = distances(w,h,pullback)
  const size = lerp(nominal,14.35*h/orbit.span,pullback)
  const distance = size / (2*Math.tan(fov * DEG / 2))
  const R = distance*Math.cos(alt*DEG)
  camera.position.set(R*Math.sin(az*DEG), y+distance*Math.sin(alt*DEG), z+R*Math.cos(az*DEG))
  camera.lookAt(0,y,z)
  camera.rotateZ(roll*DEG)
  camera.fov = fov
  const horizontal = phone ? .5+follow*track.x : lerp(x,.5,narrow*.45*inFlight)
  const aim = lerp(.511-.02*squat,track.y,follow)
  const vertical = phone ? lerp(.661-.058*ease(0,1,close)+squat*.022,aim,inFlight)
    : .468 - .014*short + .038*header
  const x0 = lerp(horizontal*w,orbit.webb.x,pullback)
  const centreY = vertical + phone*(.048*wings + thermal*(1-wings)*(.03+.043*squat))
  const y0 = lerp(centreY*h,orbit.webb.y,pullback)
  camera.far = Math.max(240, distance+50)
  camera.setViewOffset(w,h,.5*w-x0,.5*h-y0,w,h)
  camera.updateMatrixWorld()
}
