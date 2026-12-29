import * as T from 'three'
import { box, turn } from './fixtures'
import { finish } from './hardware'

// The shade centres are also the origins of the three local light fields.
// All of these pieces are batched with the cabinet, behind the door leaves.
const lights = [
  [3.27, 10.65, -8.83],
  [4.56, 14.83, -8.93],
  [5.24, 11.54, -7.19],
]

export function interior(centre: number, home: number) {
  const [dx, y, z] = lights[home],
    x = centre + dx
  const parts: T.BufferGeometry[] = []
  const trim = (w: number, h: number, d: number, centreX: number, centreY: number, centreZ: number, material = 30) =>
    parts.push(box(w, h, d, Math.min(0.068, h / 3), material, 4.8 + home, 1).translate(centreX, centreY, centreZ))

  // Dado, a low windowsill-height table and a dark skirting board.
  trim(14.04, 0.23, 0.42, centre, 5.34, -12.09, 31)
  trim(14.04, 0.68, 0.31, centre, -0.84, -12.19)
  const top = home === 1 ? 4.55 : 5.74
  trim(9.72, 0.36, 4.82, centre + 1.45, top - 0.18, -9.79, 31)
  trim(9.41, 1.04, 4.48, centre + 1.45, top - 0.86, -9.89)
  for (const side of [-1, 1]) trim(0.46, top - 0.11, 0.5, centre + 1.45 + side * 4.25, (top - 2.27) / 2, -7.99, 32)

  if (home === 0) {
    // Pleated table lamp and a print hung beside it.
    parts.push(
      turn(
        [
          [0, 0],
          [1.12, 0],
          [1.22, 0.11],
          [1.08, 0.28],
          [0.71, 0.37],
          [0.21, 0.68],
          [0.142, 1.06],
          [0.142, 3.92],
          [0, 3.92],
        ],
        40,
        30,
      ).translate(x, top, z),
      turn(
        [
          [0, -1.19],
          [1.81, -1.19],
          [1.87, -1.14],
          [1.17, 1.23],
          [1.1, 1.25],
          [0, 1.25],
        ],
        41,
        48,
      ).translate(x, y, z),
    )
    trim(4.75, 5.14, 0.26, centre - 0.89, 14.72, -12.18)
    trim(4.04, 4.43, 0.09, centre - 0.89, 14.72, -12.02, 44)
    trim(3.19, 3.66, 0.07, centre - 0.89, 14.72, -11.95, 42)
  } else if (home === 1) {
    // Opal pendant, ceramic pot and leaves at different depths.
    parts.push(
      turn(
        [
          [0, 1.27],
          [0.45, 1.27],
          [0.31, 1.82],
          [0.086, 1.86],
          [0.086, 23.4 - y],
          [0, 23.4 - y],
        ],
        40,
        20,
      ).translate(x, y, z),
      finish(new T.SphereGeometry(1.42, 32, 22), 41).translate(x, y, z),
      turn(
        [
          [0, 0],
          [0.74, 0],
          [0.87, 0.13],
          [1.145, 1.58],
          [1.151, 1.75],
          [0.962, 1.75],
          [0, 1.65],
        ],
        43,
        28,
      ).translate(x, top, z),
    )
    for (let i = 0; i < 11; i++) {
      const a = i * 2.42,
        b = 0.46 + i * 0.118,
        len = 2.62 - 0.103 * i
      const leaf = finish(new T.SphereGeometry(1, 12, 8), 42).scale(0.44, len, 0.096)
      leaf
        .translate(0, len * 0.85, 0)
        .rotateZ(b)
        .rotateY(a)
        .translate(x, top + 1.58, z)
      parts.push(leaf)
    }
  } else {
    // A copper pendant above a small, uneven stack of books.
    parts.push(
      turn(
        [
          [0, -0.68],
          [1.61, -0.68],
          [1.65, -0.54],
          [0.62, 0.98],
          [0.32, 1.28],
          [0.083, 1.44],
          [0.083, 23.4 - y],
          [0, 23.4 - y],
        ],
        40,
        38,
      ).translate(x, y, z),
      finish(new T.SphereGeometry(1.121, 32, 20), 41)
        .scale(1, 0.926, 1)
        .translate(x, y - 0.976, z),
    )
    for (const [i, w] of [3.76, 3.31, 3.61].entries()) {
      const centreX = x - 0.64 + 0.2 * i,
        centreY = top + 0.606 * i
      trim(w, 0.58, 2.89, centreX, centreY + 0.29, z - 1.511, i === 1 ? 42 : 30)
      trim(w - 0.24, 0.344, 0.078, centreX, centreY + 0.293, z - 0.06, 44)
    }
  }
  return parts
}

export const homeLight = /* glsl */ `
uniform vec3 uHome;
vec3 insideLight(vec3 previous,vec3 n,float kind){
  // Only the reveal, room, and threshold catch the warm spill.
  if(vP.z> -2.62||vP.y< -1.31||vP.y>23.32)return previous;
  int i=int(clamp(floor((vP.x+21.)/18.),0.,2.));
  vec3 p=vP-vec3(18.*float(i)-12.,0.,0.);
  float amount=uHome[i];
  if(abs(p.x)>7.29||amount<=0.)return previous;
  vec3 lights[3]=vec3[3](${lights.map(v => 'vec3(' + v.join(',') + ')').join(',')});
  vec3 d=lights[i]-p;
  float distance2=dot(d,d);
  vec3 hue=i==0?vec3(1.,.488,.198):(i==1?vec3(1.,.622,.304):vec3(1.,.407,.123));
  float grain=noiseAt(p.xy*vec2(7.,4.))-.5;
  float strength=(.16+max(dot(n,normalize(d)),0.))/(1.+distance2*.095);
  float pool=.064+.41*exp(-sq((d.y-5.)*.119)-sq(d.x*.214));
  float bounce=exp(-sq((p.z+5.2)*.149)-sq((p.y+1.)*.176)-sq((p.x-4.)*.24));
  float light=strength+pool*.224+bounce*.33;
  vec3 base=previous;
  if(kind==33.){
    // Plaster, darkened at the jambs and behind the table.
    float wall=smoothstep(5.25,5.57,p.y)*(.53+.47*smoothstep(0.,2.,7.-abs(p.x)));
    base+=amount*hue*light*vec3(.893,.724,.548)*wall*(.91+.21*grain);
  } else if(kind==41.){
    float textile=i==0?.9+.09*cos(36.*atan(d.x,d.z)):1.;
    float centre=i==0?1.-smoothstep(.9,1.2,abs(d.y)):sat(n.z*.55+.49);
    base=amount*hue*mix(vec3(.55,.34,.23),vec3(2.7,2.19,1.64),centre)*textile;
  } else if(kind>=40.){
    vec3 surface=kind==42.?vec3(.105,.19,.042):(kind==43.?vec3(.59,.32,.212):vec3(.802,.69,.52));
    if(kind==40.)surface=vec3(.531,.262,.141)*(.74+pow(abs(n.z),6.)+2.24*pow(sat(-.67*n.x+.74*n.z),18.));
    base=surface*hue*(.031+1.28*light)*amount;
  } else {
    base+=amount*hue*light*(.266+2.3*previous);
  }
  float feet=exp(-sq((abs(p.x-1.45)-4.25)*1.72)-sq((p.z+7.99)*1.22));
  float under=exp(-sq((p.z+10.)*.475)-sq((p.x-1.45)*.141));
  base*=1.-(.57*feet+.54*under)*(1.-smoothstep(-1.19,-.76,p.y));
  return base;
}
`
