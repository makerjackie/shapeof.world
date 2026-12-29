import {
  PI, TAU, cos, sin, box, skin, wire, trace, drum, screw, turn, ring, pack,
  paint, iron, leaf, brass, nickel, satin, maple, scarlet, black,
} from './tools.mjs'

// Stitch regulator on the pillar. A divided sector, a sliding thumb nut
// and a pair of slotted retaining screws. The scale is scribed into brass.
const cx = 251, cy = 78
drum(paint,[cx,cy,31.5],'z',12,26.2,2.4,72)
drum(brass,[cx,cy,37.2],'z',2.3,24.2,0.64,68)
ring(nickel,[cx,cy,38.6],'z',23.9,0.49,68)
drum(iron,[cx,cy,38.5],'z',0.8,22.2,0.3,68)
ring(leaf,[cx,cy,39],'z',20.91,0.26,68)
ring(brass,[cx,cy,39],'z',11.9,0.44,48)
for(let i=-12; i<=12; i++){
  const a=PI/2 + i*0.165, r=i%3 ? 18.95:17.3
  wire(leaf, [[cx+r*cos(a),cy+r*sin(a),39.2],[cx+20*cos(a),cy+20*sin(a),39.2]],i%3?0.21:0.51,5)
}
for(const sign of [-1,1]) screw([cx+sign*11,cy-14,39.2],'z',2.26,0.17+sign)
drum(nickel,[cx,cy,41.2],'z',4.5,10.5,0.93)
drum(satin,[cx,cy,46],'z',5.68,8.2,0.75,64,0.49)
drum(iron,[cx,cy,49.2],'z',1.2,6.8,0.29)
screw([cx,cy,49.8],'z',4.4,-0.72)
box(nickel,[cx+5.8,cy+8,41],[2.4,15.8,1.3],0.62,-0.62)

// Oiler, winding spindle, rubber friction ring and polished fork.
screw([241,142,33.6], 'z', 4.6, PI*0.28)
drum(iron,[275,144,26],'z',9,9.3,1.1)
drum(satin,[275,144,33],'z',7,7.4,0.56)
box(iron,[282,145,38],[24,10.4,8],2.9,0.1)
screw([276,145,42.7],'z',4.32,-0.62)
turn(nickel,[0,146,41],'x',[[282,0],[282,6.4],[289,6.4],[290,7.1],[293,7.1],[294,5.8],[299,5.8],[300,6.8],[305,6.8],[305,0]],36)
drum(black,[299,146,41],'x',8.4,14.5,1.65)
drum(brass,[304,146,41],'x',2,10.2,0.52)
screw([305.4,146,41],'x',5.4,0.7)
drum(nickel,[269,146,41],'x',27,2.49,0.64,20)
ring(brass,[275,146,41],'x',2.64,0.71,20)
wire(nickel, [[286,127,27],[280,125,39],[269,127,43],[260,138,46],[261,139,51]],1.48,8,false,6)

// Two polished tension discs with a visible spiral and fluted setting nut.
const T = [33,124,0]
turn(paint,T,'z',[[13,0],[13,17],[25,17],[29,16],[31,14],[31,0]])
drum(iron,[33,124,32],'z',4.2,14.8,0.9)
ring(brass,[33,124,33.8],'z',14.46,0.96)
turn(nickel,T,'z',[[33,0],[33,11],[34,12.7],[35,13.3],[35.6,13.4],[37.8,8.8],[37.8,0]])
turn(nickel,T,'z',[[38.25,0],[38.25,8.8],[40.45,13.4],[41,13.3],[42,12.7],[42,9],[43,6.15],[43,0]])
drum(iron,[33,124,46],'z',11,5.3)
wire(nickel,trace(108,t=>[33+7*cos(TAU*4*t),124+7*sin(TAU*4*t),43+t*9]),0.87,7)
drum(brass,[33,124,54],'z',4.9,9.5,0.71,76,0.78)
drum(nickel,[33,124,56.8],'z',2.1,7.8,0.67)
screw([33,124,57.9],'z',4.62,0.32)
wire(satin,[[21,129,33],[18,126,36.4],[17,119,38.7],[18,115,38],[21.5,116,38],[20.48,118,38]],0.89,7,false,6)
for(const [x,y] of [[25,104],[31,149],[-7,94]]) screw([x,y,x===-7?29:28],'z',3.21,0.28*x)

// The guide eyes correspond to M, N and FACE in the thread model.
for(const [x,y,z] of [[-2.7,160.4,36.4],[24.4,154.8,40.5],[-7.3,83,34]]) {
  drum(iron,[x,y,z-7],'z',10,2.64,0.4,18)
  wire(nickel,[[x,y-1.8,z-5],[x,y-1,z-3.4],[x,y,z-2.4]],0.96,6)
  ring(nickel,[x,y,z],'y',2.1,0.69,28,6)
}
// Take-up slot set into a raised moulding following the head.
const cheek = [[155,31.7,0.3],[156,31.55,2.75],[159,31.05,4.35],[168,29.35,4.42],
  [180,25.6,4.4],[190,21.18,4.42],[197,15.6,4.35],[201,5.5,4.15],[202.5,-0.2,3],[202.5,-2,0.2]]
skin(black,cheek.length-1,1,(_,v,i)=>[7.3+(v-0.5)*2*cheek[i][2],cheek[i][0],cheek[i][1]+1],false)
for(const k of [-1,1]) wire(nickel,cheek.map(([y,z,w])=>[7.3+w*k,y,z+1]),0.64,6,false,4)

// The face cover has a stepped rim, three relief flutes, oil opening and screws.
for(const [t,fin,r] of [[0,iron,1.6],[2,nickel,0.87],[4,brass,0.36]]) {
  wire(fin,[[-18+t,92,18],[-20+t,106,22],[-21+t,134,25],[-20+t,163,22],[-17+t,185,14],[-10+t,197,6]],r,7,false,8)
}
for(let i=0;i<3;i++) wire(leaf,[[-5+i*3,100,30],[-6+i*3,112,31.6],[-5+i*3,128,33.1],[-4+i*3,138,33]],0.27,5,false,7)
screw([-9,143.6,32.1],'z',3.44,0.27)
screw([-9,99,29.19],'z',2.98,0.78)

// Maple-ended spool. A threaded pin stays visible above the second flange.
const S = [197,0,-4]
drum(paint,[197,204.5,-4],'y',4.8,17,0.9)
drum(brass,[197,207.15,-4],'y',1.3,15.5)
drum(iron,[197,208.5,-4],'y',1.7,19,0.71)
drum(nickel,[197,238,-4],'y',65,2.5,0.71,24)
for (const y of [211.7,259.3]){
  drum(maple,[197,y,-4],'y',4.75,21.45,0.94,76)
  ring(brass,[197,y,-4],'y',21.5,0.19,72,6)
}
turn(scarlet,S,'y',[[213.98,0],[213.98,18.7],[214.6,19],[218,18.4],[224,18.73],[246,18.53],[255,19.05],[256.95,18.84],[256.95,0]], 80)
drum(brass,[197,261.91,-4],'y',1.44,6.14,0.33)
for(const r of [13.3,16.6,18]) ring(iron,[197,261.75,-4],'y',r,0.22,48,5)
// Loose end crosses to a small shepherd's-crook guide.
drum(brass,[35.2,199.5,0],'y',6.4,4.5,0.6,20)
wire(nickel,[[35.2,201,0],[35.2,207,1],[35.2,212,6],[35.2,214,13],[35.2,214,20]],1.23,8,false,5)
ring(nickel,[35.2,214,23.6],'x',3.53,0.93,30,7)
drum(iron,[54,149,21],'z',5.1,4.4)
drum(nickel,[54,149,25],'z',7.1,3.8)
wire(nickel,[[54,149,28],[54,149,33],[54,148,36],[55,147.2,38]],0.91,6,false,5)
ring(nickel,[54.8,149,38],'y',2.4,0.86,28,6)
await pack('fittings')
