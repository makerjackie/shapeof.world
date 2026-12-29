import {
  PI, TAU, cos, sin, paint, brass, leaf, satin, nickel, iron, black,
  spline, skin, trace, wire, drum, ring, turn, screw, pack,
} from './tools.mjs'

// Inner and outer silhouettes, half depth and the fore/aft offset. The
// paired rails turn through the shoulder and *back down* the needle head.
// Neither junction is an intersection of tubes.
const sections = [
  [183,3, 312,3, 65,-7], [184,5, 311,5, 64,-7],
  [190,10, 306,10, 60,-7], [198,19, 301,20, 54,-7],
  [207,39, 296,40, 47,-7], [211,62, 293,65, 43,-7],
  [212,83, 291,93, 41,-7], [209,102, 290,125, 40,-7],
  [200,118, 290,155, 40,-6], [185,128, 287,176, 39,-5],
  [163,135, 279,190, 38,-4], [142,139, 260,200, 36,-4],
  [120,141.5, 231,204, 33,-4], [101,142.5, 197,204, 30,-4],
  [81,142, 163,202, 28,-4], [65,140, 133,199, 27,-4],
  [52,135, 104,197, 26.8,-4], [43,126, 77,196.5, 27,-4],
  [37,114, 51,198, 28.5,-4], [33,100, 30,201, 31,-4],
  [31,90, 10,202, 34,-4], [29,84, -6,199, 36,-4],
  [27,81, -17,190, 37,-4], [26,79.6, -23,175, 37,-4],
  [25,78.5, -26,150, 36,-4], [23,77.1, -26,126, 34,-4],
  [21,76, -23,103, 31,-4], [20,75.3, -21,87, 28,-4],
  [19,74.9, -19,78, 25,-4], [18,74.2, -18,74.5, 23,-4],
  [17,73.9, -17,74, 21,-4], [14,73.9, -14,74, 18,-4],
  [0,74, 0,74, 0,-4],
]
const power = a => Math.sign(a) * Math.abs(a) ** 0.92
function rail(t, a, coat = 0) {
  const [l, h, r, k, depth, center] = spline(sections, t)
  const f = (1 + power(cos(a))) / 2
  return [l + (r - l) * f, h + (k - h) * f, center + (depth + coat) * power(sin(a))]
}
skin(paint, 160, 72, (u, v) => rail(u * (sections.length - 1), v * TAU), true, true)

// Liner's brush follows the actual casting, including the change in curvature.
function stroke(f, r, n = 100, closed = false, finish = leaf) {
  wire(finish, trace(n, f, closed), r, 5, closed)
}
function line(t0, t1, a, b, radius, bend = 0) {
  stroke(u => rail(t0 + (t1-t0)*u, a + (b-a)*u + bend*sin(u*PI), 0.075), radius, Math.ceil((t1-t0)*8))
}
for (const [a, b] of [[0.90, 0.80], [2.25, 2.41]]) {
  line(2, 19, a, b, 0.586, (a - PI/2) * 0.13)
  line(2.25, 18.85, a + Math.sign(1.5-a)*0.089, b + Math.sign(1.5-b)*0.1, 0.274)
}
for (const [t, r] of [[1.9,0.58], [2.28,0.22], [19.12,0.48],[19.35,0.2],[27.5,0.47],[28.25,0.17]]) {
  stroke(u => rail(t, TAU*u, 0.12), r, 92, true)
}
// A gold shuttle, a loop and a pair of tapered flourishes. No lettering.
for (const sign of [1,-1]) {
  stroke(u => rail(12.1 + u*4.9, PI/2 + sign*0.26*sin(PI*u), 0.19), 0.408, 66)
  stroke(u => rail(12.75 + u*3.65, PI/2 + sign*0.193*sin(PI*u), 0.21), 0.267, 60)
  for (const side of [-1,1]) {
    stroke(t => rail(14.55 + side*(1.13 + 1.48*t), PI/2 + sign*(0.34 - 0.30*t + 0.035*sin(TAU*t)), 0.18), 0.32, 30)
  }
  for (let i=0; i<3; i++) {
    const p = rail(14.55 + sign * (2.54 + 0.135*i), PI/2, 0.15)
    drum(leaf, p, 'z', 0.44, 0.83 - i*0.16, 0.15, 10)
  }
}
for (const s of [-1,1]) stroke(u => rail(14.55 + s*0.78*cos(u*TAU), PI/2 + 0.094*sin(2*u*TAU), 0.23), 0.425, 60)
for (const a of [0]) stroke(u => rail(14.55 + 0.093*cos(u*TAU+a), PI/2 + 0.125*sin(u*TAU+a), 0.18), 0.19, 28, true)

// Bell-shaped foot with a stepped lip around the pillar.
const foot = [
  [-0.2,69,68], [0.2,70,69], [1.2,70.6,69.3], [3,70,69], [4.1,68,67.6],
  [4.5,66.4,66], [5.7,65,64.7], [6.2,64.7,64.2], [7.2,64.5,64], [9.1,62,62], [9.3,59,59],
]
skin(paint, foot.length-1, 92, (_, t, i) => {
  const [y,w,d] = foot[i]
  return [247.8+w*cos(t*TAU),y,-7+d*sin(t*TAU)]
}, true, true)
stroke(t => [247.8 + 65.3*cos(TAU*t),5.8,-7+64.8*sin(TAU*t)], 0.44, 100, true)
for (const x of [193,303]) for (const z of [-47,33]) screw([x,3.7,z], 'y', 3, x+z)

// Machined end of the upper bearing.
turn(paint, [0,168,0], 'x', [[254,31],[279,31],[283,28.8],[284.5,27],[286,26.3],[287,27.3],[290,27.3],[291,26.5],[292,22],[292.6,19],[292.6,0]], 64)
ring(brass,[289,168,0],'x',27.35,0.56)
drum(iron,[297,168,0],'x',13,15,1.5)
drum(nickel,[301,168,0],'x',7,12,0.6)

// Matching cast lip at the head, retaining collar and the two bushings.
const head = [[73.6,18.5,22.4],[73.2,19,23.4],[71.1,19,23.4],[69.6,18,22],[69.4,14,17],[69.4,0,0]]
skin(paint, head.length-1, 60, (_, t, i) => {
  const [y,w,d] = head[i]
  return [w*cos(t*TAU), y, -4+d*sin(t*TAU)]
})
stroke(t => [19.1*cos(t*TAU),72,-4+23.52*sin(t*TAU)], 0.43, 72, true, brass)
for (const z of [0,-14.5]) {
  drum(iron,[0,68.8,z],'y',2.2,7.5,0.42)
  drum(satin,[0,65.6,z],'y',6,6.3,0.65)
  ring(nickel,[0,64.1,z],'y',6.2,0.32)
  drum(black,[0,62.45,z],'y',0.43,4.72,0.12)
}
// Pressure screw and two oilers on the crown.
drum(paint, [2,199,-13], 'y', 10, 11, 1.2)
drum(brass, [2,205,-13], 'y', 3, 10.5)
drum(iron, [2,209,-13], 'y', 9, 7.8)
drum(nickel, [2,214,-13], 'y', 7.5, 10.6, 1, 86, 0.52)
drum(iron, [2,218,-13], 'y', 1.6, 6.9)
screw([2,218.7,-13], 'y', 5.7, 0.74)
for(const [x,y] of [[67,196.5],[247,202.2]]) {
  drum(iron,[x,y,-4], 'y', 3.4, 6.1)
  screw([x,y+1.76,-4], 'y', 4.9, x*0.16, brass)
}

await pack('arm')
