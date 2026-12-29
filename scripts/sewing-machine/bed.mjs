import {
  PI, cos, sin, box, board, rounded, wire, drum, screw, turn, ring, pack,
  paint, iron, leaf, brass, nickel, satin, walnut, black,
} from './tools.mjs'

// Inset bed, French-polished walnut case. The brass lines lie on the
// upper surface, cut back around each of the four corner rosettes.
const O = [117,0,-10]
board(walnut, O, 456, 233, 29, [
  [-58.9,7],[-58.5,3.8],[-58,2.1],[-56.7,0.6],[-55,0],[-52.8,0],[-51.2,0.9],
  [-50.1,2.1],[-48.7,4.8],[-47.4,5],[-46.6,4.6],[-45.5,4.6],[-44,5.6],[-42.9,6.7],
  [-26.7,6.7],[-25.4,6.4],[-24,5],[-23.5,4.8],[-21,3.2],[-20,2.1],[-19.6,1.45],
  [-18.5,1.3],[-17.8,1.5],[-17.2,1.8],[-16.4,1.3],[-15.9,1.1],[-14.5,1.1],
  [-13.6,1.3],[-12.2,2.3],[-11.4,3.7],[-11,5],[-11,9],
])
for(const [y,w,d,r,n] of [[-45.3,447,224,24,0.5],[-24.8,445,221,23,0.4],[-17,453,230,27,0.38]]) {
  wire(n === 0.5 ? iron : brass, rounded(w,d,r).map(([x,z]) => [x+117,y,z-10]), n, 5, true)
}
board(paint, O, 427, 206, 23, [
  [-11.1,2],[-10.6,0.75],[-10.2,0.3],[-9.4,0],[-8.6,0.22],[-8.3,0.7],[-7.9,1.2],
  [-7.4,1.34],[-3,1.34],[-1.75,1.67],[-0.65,2.4],[-0.1,3.8],[0,5.4],[0,8],
])
for (const [s,r] of [[7.55,0.6],[10.2,0.24],[15,0.35]]) {
  wire(leaf, rounded(427-2*s,206-2*s,24-s,16).map(([x,z]) => [117+x,0.07,z-10]), r, 6, true, 3)
}
for(const i of [-1,1]) for(const j of [-1,1]) {
  const x = 117 + 188*i, z = -10 + 77*j
  for(const [r, w] of [[8.4,0.41],[6.7,0.17]]) ring(leaf,[x,0.075,z],'y',r,w,32,5)
  for(let k=0; k<8; k++) {
    const a = k*PI/4
    wire(leaf, [[x+1.8*cos(a),0.09,z+1.8*sin(a)], [x+4.9*cos(a+0.18),0.09,z+4.9*sin(a+0.18)]],0.58,5)
  }
  drum(leaf,[x,0.14,z],'y',0.22,1.2,0.1,12)
  for(const t of [-1,1]) wire(leaf, [[x-i*7,0.15,z-j*8],[x-i*12,0.15,z-j*13],[x-i*25,0.15,z-j*(9+2*t)],[x-i*42,0.15,z-j*9]], 0.26, 5, false, 8)
}
for(const z of [-75,56]) {
  screw([114,0.15,z],'y',4,-0.38+z*0.02,iron)
  screw([302,0.15,z],'y',3.3,0.88+z,nickel)
}
// Brass catch let into the centre of the front moulding.
box(iron,[139,-34.8,99.65],[49,17.5,1],0.55)
box(brass,[139,-34.8,100.7],[46.8,16.5,1.4],0.66)
for(const x of [122.4,155.6]) screw([x,-34.8,101.6],'z',2.25,x)
turn(brass,[139,-34.6,101.4],'z',[[0,7],[1.3,7],[2,6],[2,5.5],[2.5,5],[2.8,0]],32)
drum(black,[139,-33,104.3],'z',0.28,2.08,0.12,18)
box(black,[139,-36.2,104.4],[2.3,4.3,0.28],0.12)

// The right-hand slide plate and the needle plate with an engraved seam gauge.
box(iron,[21,0.08,-3],[75,0.48,62],0.23)
box(satin,[21,0.32,-3],[73,0.64,60],0.31)
for(const z of [-25,18]) screw([49,0.73,z],'y',3.2,z,satin)
for(let i=0; i<6; i++) {
  const x = 18+i*4.4
  box(iron,[x,0.67,-4],[0.34,0.11,i%2?34:44],0.05)
}
box(iron,[-53,0.07,-3],[73,0.48,62],0.22)
box(satin,[-53,0.3,-3],[71.8,0.52,60.5],0.25)
// Drop-feed slots. The cloth covers the centre in the whole-machine view.
for(const x of [-6,6]) box(black,[x,0.67,-1.5],[4.6,0.14,23],0.06)
await pack('bed')
