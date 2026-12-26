/** The car: a metallic surface, a thermal cutaway, and inside it the seats, the motors, the cables and the pack of 4,224 cells. */
import * as T from 'three'
import { AXLES, bodyGeometry, skinTables } from './body'
import { dice, LIGHT, lightUniforms, NOISE, Pile, softBox, solidMaterial, tube } from './light'
import { CELLS } from './model'

/* ---------- The skin ---------- */
const SKIN = /* glsl */`
varying vec3 vPos, vLocal, vNormal2; varying float vAcross; uniform float uFrost, uGhost, uScan;
const float W1 = ${AXLES.front.toFixed(3)}, W2 = ${AXLES.rear.toFixed(3)};
float band(float d, float w) { float f = fwidth(d) + 1e-5, t = max(w, f * .75); return (1. - smoothstep(t - f * .5, t + f * .75, abs(d))) * min(1., (w + f * .3) / t); }
float inside(float d) { float f = fwidth(d) + 1e-5; return smoothstep(-f, f, d); }
/** Frost flowers: long feathers that branch, drawn from bent noise. */
float feather(vec2 p) { float s = 0., a = .6; for (int k = 0; k < 4; k++) { vec2 b = p + 1.4 * vec2(soft(p * 1.3 + 3.), soft(p * 1.3 + 9.)); s += a * (1. - abs(soft(b * vec2(1.2, 5.5)) * 2. - 1.)); p = mat2(.8, .6, -.6, .8) * p * 1.9 + 5.; a *= .55; } return s; }
void main() {
  vec3 p = vLocal; float z = abs(p.z), a = vAcross;
  // The wheel openings are cut out; there is no skin under the floor.
  if (z > .5) { float r1 = length(vec2(p.x - W1, p.y - .35)), r2 = length(vec2(p.x - W2, p.y - .35)); if (min(r1, r2) < ${AXLES.arch.toFixed(3)}) discard; }
  if (a > 11.28 && abs(p.x) < 1.91) discard;
  vec3 v = normalize(uEye - vPos), n = normalize(vNormal2); bool back = dot(n, v) < 0.; if (back) n = -n;
  // Which part of the body this is.
  float slant = (5.6 - a) * .1, side = min(min(a - 3.32, 5.62 - a), min((.94 - slant * 1.6 - p.x) * 6., (p.x + 1.62 - (5.6 - a) * .2) * 6.));
  float screen = min(2.62 - a, min((1.06 - z * z * .16 - p.x) * 5., (p.x - .07 + z * z * .1) * 5.)), roof = min(2.5 - a, min((-.03 + z * z * .1 - p.x) * 5., (p.x + 1.02) * 5.)), rear = min(2.5 - a, min((-1.12 - p.x) * 5., (p.x + 2.) * 5.));
  float open = max(max(side, screen), max(roof, rear)), pane = inside(open), trim = inside(open + .16) * (1. - pane), post = inside(side) * band(p.x + .38, .028);
  float door = a > 5.6 && a < 10. ? max(band(p.x - .82 - (a - 6.) * .012, .003), max(band(p.x + .36, .003), a < 8.4 ? band(p.x + 1.18 - (a - 6.) * .05, .003) : 0.)) : 0.;
  door = max(door, a > 5.6 ? band(a - 9.95, .02) * step(-1.05, p.x) * step(p.x, 1.1) : 0.); float hood = a < 5.4 && p.x > 1.02 && p.x < 2.16 ? band(a - 5.02, .012) : 0.; hood = max(hood, a < 5.02 ? max(band(p.x - 1.12 + z * z * .16, .003), band(p.x - 2.1 + z * z * .2, .003)) : 0.);
  float nv = clamp(dot(n, v), 0., 1.), fresnel = pow(1. - nv, 4.);
  vec3 r = reflect(-v, n);
  // A narrow line of trees breaks up the reflection of the sky on the clear coat.
  float azimuth = r.z + r.x * .83;
  float wood = .045 + cloud(vec2(azimuth * 20., 3.)) * .081;
  float farTrees = smoothstep(-.01,.012,r.y) * (1. - smoothstep(wood - .015, wood + .015, r.y));
  float softbox = smoothstep(.047, .18, r.y) * (1. - smoothstep(.21,.59,r.y));
  vec3 ground = mix(vec3(.014,.011,.009), vec3(.13,.176,.214), uSnow);
  ground *= .14 + .44 * smoothstep(.01,.45,-r.y);
  vec3 mirror = mix(ground, sky(r), smoothstep(-.026,.022,r.y));
  mirror += vec3(.47,.61,.78) * softbox * (.32 + .48 * smoothstep(-.25,.95,r.z));
  mirror *= 1. - .78 * farTrees;
  mirror += moonColour() * pow(clamp(dot(r, MOON), 0., 1.), 90.) * 5.;
  mirror += vec3(1.,.49,.23) * pow(max(0.,dot(r,normalize(vec3(-.52,.23,-1.)))),48.) * .61;
  // Opaque graphite-blue metal, black seals and polarised glass.
  vec3 base = mix(vec3(.08,.136,.188),vec3(.188,.27,.348),smoothstep(.32,.78,p.y));
  float flake = hash3(floor(p * 245.)) - .5;
  base *= 1. + .18 * flake;
  vec3 paint = lit(vPos, n, v, base, .28, .58, 1.) + mirror * (.43 + .47 * fresnel);
  float mould = band(a - 6.63,.044) * smoothstep(2.25,1.5,abs(p.x));
  paint *= mix(1.,1.33,mould);
  float line = max(door,hood);
  paint *= .58 + .42 * smoothstep(.27,.85,p.y);
  paint = mix(paint,vec3(.002,.003,.006), line * .91);
  float shine = (.25 + .55 * fresnel);
  vec3 window = vec3(.001,.009,.013) + mirror * shine * vec3(.72,.9,.98);
  float seals = max(trim,post);
  vec3 c = mix(paint,window,pane);
  c = mix(c, vec3(.003,.004,.009) + mirror * .15, seals);
  c += band(open + .20,.018) * vec3(.16,.19,.24) * .8;
  float sill = smoothstep(9.7,10.3,a);
  c = mix(c,vec3(.003,.006,.009) + mirror * .08,sill);
  float cover = mix(1.,.77+.2*fresnel,pane * (1.-seals));
  float insideView = max(uScan, back ? .67 : .0);
  c = mix(c, mirror * (.057 + .38*fresnel) + vec3(.05,.103,.18) * (.1 + .44 * line) + vec3(.037,.052,.08) * seals,insideView);
  cover = mix(cover, (.09 + .27 * fresnel) * (1. - pane * .75) + .37 * seals,insideView);
  if (!back) {
    // Matrix lenses recessed into a smoked lamp housing. Black air intake and a thin lower lip.
    float nose = smoothstep(1.92,2.08,p.x) * (1. - smoothstep(.85,.91,z));
    float ly = p.y - .65 + z * z * .017;
    float housing = nose * smoothstep(.47,.58,z) * (1. - smoothstep(.045,.057,abs(ly)));
    float diagonal = smoothstep(.48,.59,z) * .034;
    float grille = nose * (1. - smoothstep(.065,.077,abs(p.y-.355-diagonal))) * (1. - smoothstep(.62,.71,z));
    float vent = smoothstep(1.86,2.1,p.x) * (1. - smoothstep(.061,.078,abs(z - .756 + .17 * (p.y - .5)))) * (1. - smoothstep(.11,.136,abs(p.y - .45)));
    float ribs = .35 + .65*smoothstep(.21,.62,fract(p.y*64.));
    float lip = nose * band(p.y - .244 - diagonal,.015);
    vec3 trimColour = vec3(.003,.004,.008) + mirror * .065;
    c = mix(c,trimColour * ribs,max(vent,grille) * (1.-uScan));
    c += vec3(.052,.065,.076) * lip * (1.-uScan);
    // The middle panel sits just behind the lens and ahead of the lower cooling intake.
    float radar = nose * (1. - smoothstep(.094,.103,abs(z))) * (1. - smoothstep(.03,.04,abs(p.y-.389)));
    float sensor = length(vec2(z-.43,p.y-.535));
    float reflection = band(ly+.072 + .015*(.6-z),.005)*smoothstep(.29,.63,z)*nose;
    c += (1.-uScan) * (reflection * mirror*.15 + radar*vec3(.005,.009,.012));
    c = mix(c,trimColour,(1.-uScan)*band(sensor-.011,.003)*nose);
    c = mix(c,trimColour, housing);
    float drl = band(ly - .039,.007) * nose;
    float lamps = band(ly + .008,.016) * housing;
    float lens = (1. - smoothstep(.32,.42,abs(fract(z*15.8)-.5))) * lamps;
    float power = mix(.06,1.,uBeam);
    c += vec3(.84,.94,1.) * (drl * 2.14 + lamps * .46 + lens * 6.3) * power;
    c += vec3(.48,.65,.9) * band(ly + .038,.003) * housing * power;
    c += vec3(.65,.84,1.) * exp(-abs(ly + .008) * 22.) * housing * .46 * uBeam;
    c += vec3(1.,.23,.055) * band(z-.836,.007) * housing * 2.9;
    cover = max(cover,max(drl,housing));
    float tail = (1.-smoothstep(-2.12,-1.91,p.x)) * (1.-smoothstep(.83,.91,z));
    float yTail = p.y - .854 - .037 * z;
    c = mix(c, vec3(.045,.002,.003),tail * (1. - smoothstep(.037,.05,abs(yTail))));
    c += vec3(1.,.019,.006) * (band(yTail,.011) * 4. + band(yTail+.027,.004) * smoothstep(.46,.76,z) * 2.7) * power * tail;
    cover = max(cover,tail * band(yTail,.04));
    // Ice grows in from the seals. The crystals stay fixed on the glass when the view rotates.
    float frost = uFrost * pane * (1. - uScan);
    if (frost > .01) {
      vec2 q = side > 0. ? p.xy * 6. : p.zx * 6.;
      float rim = exp(-max(open,0.) * 1.45);
      float crystals = feather(q) * .82 + rim * .48 + .08*soft(q*15.);
      float grown = smoothstep(1.12 - frost*.81,1.31 - frost*.63,crystals);
      vec3 m = normalize(n + (feather(q * 1.6)-.5) * .26);
      vec3 frostTint = lit(vPos,m,v,vec3(.55,.73,.83),.57,0.,1.);
      c = mix(c,frostTint,grown * .76 * frost);
      cover = max(cover,grown * .95);
    }
    // Powder catches on horizontal surfaces first and thins out at panel edges.
    float heap = cloud(p.xz * 3.3)*.71 + cloud(p.xz*17.)*.29;
    float edge = n.y - mix(1.29, .86, uFrost) - (heap - .47) * .51 - pane * (screen > 0. ? .215 : rear > 0. ? .13 : .02);
    float lay = smoothstep(-.015,.024 + fwidth(edge),edge) * (1.-uScan);
    if (lay > .002) {
      vec2 st = p.xz * 13.;
      vec3 m = normalize(n + vec3(soft(st+.1)-soft(st),0.,soft(st+5.)-soft(st+5.1)) * .59);
      vec3 w = lit(vPos,m,v,vec3(.81,.88,.96),.84,0.,1.) + moonColour() * pow(clamp(dot(m, normalize(MOON + v)),0.,1.),7.) * .22;
      w *= (.78 + .22 * smoothstep(.0,.064,edge)) * (1. + .13*flake);
      c = mix(c,w,lay);
      cover = max(cover,lay);
    }
  }
  float amount = (back ? .36 : 1.) * uGhost;
  c = mix(c, fogged(c,vPos),.5);
  gl_FragColor = vec4(c*amount,clamp(cover,0.,1.)*amount);
}`
const VERTEX = /* glsl */`attribute float aAcross; varying vec3 vPos, vLocal, vNormal2; varying float vAcross;
void main() { vec4 p = modelMatrix * vec4(position, 1.); vLocal = position; vPos = p.xyz; vNormal2 = normalize(mat3(modelMatrix) * normal); vAcross = aAcross; gl_Position = projectionMatrix * viewMatrix * p; }`

/* ---------- The cells ---------- */
export const GRID = { along: 66, across: 64, dx: 0.0278, dz: 0.0203, gap: 0.024, y: 0.235, x: 0.04 }
/** Middle of cell k in the car. */
export function cellAt(k: number): [number, number, number] {
  const j = k % GRID.across, i = (k - j) / GRID.across, group = Math.floor(j / 16)
  return [GRID.x + (i - (GRID.along - 1) / 2 + (j % 2 ? 0.25 : -0.25)) * GRID.dx, GRID.y, (j - (GRID.across - 1) / 2) * GRID.dz + (group - 1.5) * GRID.gap]
}
function cells(light: boolean) {
  const base = new T.CylinderGeometry(0.0105, 0.0105, 0.07, light ? 10 : 14, 1, false), g = new T.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.getAttribute('position')); g.setAttribute('normal', base.getAttribute('normal'))
  const at = new Float32Array(CELLS * 4), roll = dice(5); for (let k = 0; k < CELLS; k++) at.set([...cellAt(k), roll()], k * 4)
  g.setAttribute('aAt', new T.InstancedBufferAttribute(at, 4)); g.instanceCount = CELLS; g.boundingSphere = new T.Sphere(new T.Vector3(), 3); return g
}
const CELL_VERTEX = /* glsl */`attribute vec4 aAt; varying vec3 vPos, vNormal2, vIn; varying vec4 vAt;
void main() { vec4 p = modelMatrix * vec4(position + aAt.xyz, 1.); vPos = p.xyz; vIn = position; vNormal2 = normalize(mat3(modelMatrix) * normal); vAt = aAt; gl_Position = projectionMatrix * viewMatrix * p; }`
/** Colour of a cell at a temperature: the outer ones lose heat first. */
const CELL_FRAGMENT = /* glsl */`${NOISE}${LIGHT}
varying vec3 vPos, vNormal2, vIn; varying vec4 vAt; uniform float uPulse, uHide, uEmber;
void main() {
  if (abs(vAt.w - uHide) < 1e-6) discard;
  vec3 n = normalize(vNormal2), v = normalize(uEye - vPos); float r = length(vIn.xz) / .0105, top = step(.9, n.y);
  vec2 q = abs(vec2((vAt.x - ${GRID.x.toFixed(3)}) / .93, vAt.z / .69)); float rim = max(q.x, q.y), beat = .5 + .5 * sin(uTime * 1.3 - length(q) * 4. + vAt.w * 1.2), flow2 = soft(vAt.xz * 5. + uTime * .16);
  float heat = clamp(uPack + (.47 - pow(rim,3.)) * .17 - .06 * (1. - flow2) + .057 * beat, .01, 1.);
  vec3 ember = mix(vec3(.025,.32,.94),vec3(.085,.72,.97),smoothstep(.0,.47,heat));
  ember = mix(ember,vec3(1.,.36,.044),smoothstep(.5,.91,heat));
  vec3 r2 = reflect(-v, n), c = vec3(.42, .46, .52) * (1. - .55 * top * smoothstep(.09, .03, abs(r - .64)) + .5 * top * smoothstep(.4, .34, r)) * (sky(vec3(r2.x, abs(r2.y) + .15, r2.z)) * 1.1 + moonColour() * pow(clamp(dot(n, normalize(MOON + v)), 0., 1.), 24.) * .9 + .02) * mix(.35, 1., top);
  float px = fwidth(r), ring = top * (smoothstep(.8 - px, 1., r) * .85 + .035), wall = (1. - top) * (1.5 - 1.1 * smoothstep(-.035, .035, vIn.y)); ring = mix(ring, .42 * top, smoothstep(.2, .7, px));
  c += ember * (ring * 1.3 + wall * 1.6) * (.49 + heat * .51) * uEmber * (1. + uPulse * beat);
  gl_FragColor = vec4(c, 1.);
}`

/* ---------- Everything else inside ---------- */
function innards(light: boolean) {
  const p = new Pile(), metal = { rough: 0.35, metal: 0.9 }, matt = { rough: 0.8 }, fine = light ? 12 : 18
  // Tray, rails and lids of the pack.
  p.add(new T.BoxGeometry(2.02, 0.018, 1.46), '#20262e', metal, [GRID.x, 0.185, 0]); for (const z of [-0.735, 0.735]) p.add(softBox(2.06, 0.105, 0.05, 0.12, 10), '#59636f', metal, [GRID.x, 0.235, z]); for (const x of [-1.0, 1.08]) p.add(softBox(0.05, 0.105, 1.5, 0.12, 10), '#59636f', metal, [x, 0.235, 0]); for (const z of [-0.349, 0, 0.349]) p.add(new T.BoxGeometry(1.98, 0.075, 0.009), '#7f8a97', metal, [GRID.x, 0.235, z])
  // Motors with their gears, and the orange cables that feed them.
  for (const [x, s] of [[-1.42, 1], [1.5, 0.84]] as const) {
    p.add(new T.CylinderGeometry(0.155 * s, 0.155 * s, 0.36, 40), '#8a95a2', metal, [x, 0.36, 0.1], [Math.PI / 2, 0, 0]); for (let k = 0; k < 9; k++) p.add(new T.CylinderGeometry(0.168 * s, 0.168 * s, 0.01, 40), '#a9b4c0', metal, [x, 0.36, -0.05 + k * 0.036], [Math.PI / 2, 0, 0])
    p.add(softBox(0.3 * s, 0.34 * s, 0.17, 0.4, fine), '#6d7885', metal, [x + 0.03, 0.36, -0.18]); p.both(() => new T.CylinderGeometry(0.024, 0.024, 0.5, 12), '#4a525c', metal, [x, 0.35, 0.47], [Math.PI / 2, 0, 0]); p.add(softBox(0.3, 0.1, 0.36, 0.3, fine), '#3b444f', metal, [x + 0.05, 0.56, 0.04])
  }
  const cable = { rough: 0.45, glow: 0.35 }; for (const z of [-0.05, 0.03]) { p.add(tube([[-1.0, 0.27, z], [-1.12, 0.33, z], [-1.2, 0.5, z + 0.03], [-1.36, 0.6, z + 0.04]], 0.013), '#ff6a12', cable); p.add(tube([[1.08, 0.27, z], [1.2, 0.34, z], [1.32, 0.52, z + 0.02], [1.48, 0.58, z + 0.03]], 0.013), '#ff6a12', cable) } p.add(tube([[-1.02, 0.28, -0.3], [-1.3, 0.62, -0.5], [-1.62, 0.8, -0.72], [-1.8, 0.84, -0.82]], 0.013), '#ff6a12', cable)
  // Subframes.
  for (const x of [-1.42, 1.5]) { p.both(() => softBox(0.62, 0.05, 0.05, 0.2, 8), '#39414b', metal, [x, 0.24, 0.42]); p.both(() => tube([[0, 0, 0], [0.01, 0.2, 0.02], [0, 0.42, 0]], 0.03, 12), '#3a434e', metal, [x, 0.36, 0.56]) } p.add(softBox(0.09, 0.12, 1.3, 0.3, 12), '#39414b', metal, [2.16, 0.42, 0]); p.add(softBox(0.09, 0.12, 1.26, 0.3, 12), '#39414b', metal, [-2.14, 0.46, 0])
  // Seats, dash and wheel.
  const cloth = { rough: 0.9 }, seat = (x: number, z: number, wide: number, tall: number) => { p.add(softBox(0.52, 0.17, wide, 0.45, fine), '#8c8078', cloth, [x, 0.52, z], [0, 0, 0.08]); p.add(softBox(0.16, tall, wide * 0.94, 0.45, fine), '#94887f', cloth, [x - 0.3, 0.52 + tall * 0.46, z], [0, 0, 0.24]) }
  for (const z of [-0.37, 0.37]) { seat(0.2, z, 0.5, 0.62); p.add(softBox(0.09, 0.17, 0.26, 0.5, fine), '#9a8e85', cloth, [-0.21, 1.17, z], [0, 0, 0.12]); p.add(softBox(0.46, 0.1, 0.4, 0.3, 10), '#2b3036', matt, [0.2, 0.4, z]) }
  seat(-0.72, 0, 1.26, 0.56); for (const z of [-0.36, 0.36]) p.add(softBox(0.08, 0.13, 0.24, 0.5, fine), '#9a8e85', cloth, [-1.13, 1.07, z], [0, 0, 0.16])
  p.add(softBox(0.36, 0.2, 1.42, 0.35, fine), '#3f454c', matt, [0.86, 0.79, 0]); p.add(softBox(0.018, 0.19, 0.34, 0.12, 8), '#6fa9c9', { rough: 0.2, glow: 0.55 }, [0.63, 0.92, 0], [0, 0, 0.2]); p.add(new T.TorusGeometry(0.17, 0.016, 10, 40), '#22272d', { rough: 0.5 }, [0.55, 0.86, -0.37], [0, Math.PI / 2, 0]); p.add(softBox(0.04, 0.05, 0.3, 0.4, 10), '#22272d', matt, [0.57, 0.86, -0.37]); p.add(tube([[0.57, 0.86, -0.37], [0.8, 0.76, -0.37]], 0.025, 6), '#22272d', matt)
  return p.geometry()
}
export function wheel(light: boolean) {
  const p = new Pile(), R = AXLES.radius, turns = light ? 44 : 72
  const round: [number,number,number] = [Math.PI / 2,0,0]
  const aluminium = { rough: .23, metal: .88 }, paint = { rough: .43, metal: .66 }
  const cylinder = (r: number, w: number, n = turns) => new T.CylinderGeometry(r,r,w,n)
  // Sagged shoulders and three continuous grooves in the contact surface.
  const tyre = [[.24,-.096],[.259,-.114],[.319,-.119],[R-.008,-.101],[R,-.08]]
  for (const z of [-.052,0,.052]) tyre.push([R,z-.006],[R-.007,z-.004],[R-.007,z+.004],[R,z+.006])
  tyre.push([R,.08],[R-.008,.101],[.319,.119],[.307,.12],[.303,.118],[.298,.118],[.296,.12],[.267,.117],[.24,.096])
  p.add(new T.LatheGeometry(tyre.map(([r,z]) => new T.Vector2(r,z)),turns), '#1d2024', { rough: .82 }, [0,0,0], round)
  p.add(new T.LatheGeometry([[.2,-.09],[.246,-.099],[.254,-.103],[.254,.1],[.246,.105],[.236,.086]].map(([r,z]) => new T.Vector2(r,z)),turns), '#56616d',paint,[0,0,0],round)
  p.add(new T.TorusGeometry(.249,.0045,6,turns),'#c2cbd1',aluminium,[0,0,.105])
  p.add(cylinder(.183,.018),'#636971',paint,[0,0,.03],round)
  p.add(cylinder(.099,.023),'#323842',paint,[0,0,.037],round)
  p.add(new T.TorusGeometry(.166,.0018,5,turns),'#ced0d2',aluminium,[0,0,.04])
  // Five pairs of machined, tapered spokes on a deep painted barrel.
  for (let k = 0; k < 5; k++) {
    const a = k * Math.PI * .4, turn = new T.Matrix4().makeRotationZ(a)
    const lug = new T.Matrix4().makeRotationZ(a + .62).multiply(new T.Matrix4().makeTranslation(.049,0,.112))
    p.add(cylinder(.009,.011,6).rotateX(Math.PI/2),'#141d24',paint,lug)
    p.add(cylinder(.006,.013,6).rotateX(Math.PI/2),'#bbc4cb',aluminium,lug)
    for (const side of [-1,1]) {
      const shape = new T.Shape()
      shape.moveTo(.04,0)
      shape.lineTo(.066,side*.027)
      shape.lineTo(.239,side*.081)
      shape.lineTo(.245,side*.047)
      shape.lineTo(.119,side*.012)
      shape.lineTo(.07,0)
      shape.closePath()
      const spoke = new T.ExtrudeGeometry(shape,{ depth:.024, bevelEnabled:true, bevelThickness:.002, bevelSize:.002, bevelSegments:1 })
      const transform = turn.clone().multiply(new T.Matrix4().makeTranslation(0,0,.082)).multiply(new T.Matrix4().makeRotationY(.032))
      p.add(spoke, side > 0 ? '#bdc9d4' : '#596675',aluminium,transform)
    }
  }
  p.add(cylinder(.065,.033,30),'#69747d',aluminium,[0,0,.094],round)
  p.add(cylinder(.032,.008,26),'#1f2a32',paint,[0,0,.11],round)
  p.add(new T.TorusGeometry(.032,.0024,5,26),'#e3e7eb',aluminium,[0,0,.114])
  return p.geometry()
}
/** Wheel liners, glass edges, mirrors and lower air splitters. */
function details() {
  const p = new Pile(), { out } = skinTables()
  const steel = { rough: .26, metal: .75 }, trim = { rough: .47, metal: .31 }
  for (const side of [1,-1]) {
    for (const x of [AXLES.front,AXLES.rear]) {
      const line: Array<[number, number, number]> = []
      for (let n = -2; n <= 28; n++) {
        const a = n*Math.PI/26, r = AXLES.arch + .006, px = x + Math.cos(a)*r, py = .35 + Math.sin(a)*r
        line.push([px,py,(Math.max(out(px,py),.858)+.001)*side])
      }
      p.add(tube(line,.009,64,6),'#48525c',trim)
      const liner = new T.BufferGeometry(), skirt:number[] = [], indices:number[] = []
      for (let n=0;n<=44;n++) {
        const a = (n/44)*(Math.PI+.88)-.44
        const px = x+Math.cos(a)*AXLES.arch, py = .35+Math.sin(a)*AXLES.arch
        const width = Math.max(.85,Math.min(.964,out(px,py)))
        skirt.push(px,py,(width-.009)*side, px,py,.567*side)
        const i = n*2
        if (n) indices.push(i-2,i-1,i, i+1,i,i-1)
      }
      liner.setAttribute('position',new T.Float32BufferAttribute(skirt,3))
      liner.setIndex(indices)
      liner.computeVertexNormals()
      p.add(liner,'#17191d',{rough:.9})
      // The return of the wheel arch closes the gap between the tyre and the suspension.
      // From a low grazing angle the bright pack and the road should never show through that gap.
      p.add(new T.CylinderGeometry(.386,.386,.012,48,1,false,-Math.PI/2-.42,Math.PI+.84),
        '#11151a',{rough:.93},[x,.348,.581*side],[-Math.PI/2,0,0])
      p.add(softBox(.077,.18,.054,.39,8),'#a95233',trim,[x-.136,.366,.833*side])
    }
    p.add(tube([[.76,.894,.86*side],[.714,.934,.941*side],[.691,.95,1.024*side]],.023,16,6),'#222a33',trim)
    p.add(softBox(.128,.107,.211,.64,10),'#3e5363',steel,[.681,.98,1.022*side],[0,-side*.34,-.09])
    p.add(softBox(.016,.074,.153,.48,9),'#98aabe',steel,[.629,.98,1.007*side],[0,-side*.34,0])
    p.add(tube([[.748,.974,1.01*side],[.741,.975,1.069*side],[.722,.975,1.119*side]],.004,9,5),'#f1e5db',{glow:.42})
    p.add(softBox(2.096,.083,.18,.29,10),'#151c25',trim,[.038,.199,.782*side])
    p.add(softBox(2.056,.054,.063,.22,8),'#202a36',trim,[.038,.224,.859*side])
    p.add(tube([[-.997,.252,.884*side],[-.25,.235,.895*side],[.57,.235,.898*side],[1.077,.255,.879*side]],.009,32,6),
      '#485769',{rough:.47,metal:.67})
    for (const [x,y] of [[-.12,.798],[-.981,.817]]) {
      const width = Math.max(.932,out(x,y))
      p.add(softBox(.166,.024,.017,.41,7),'#28303b',trim,[x,y,(width+.001)*side],[0,0,-.018])
      p.add(softBox(.132,.008,.008,.37,6),'#9da8b1',steel,[x,y+.006,(width+.009)*side],[0,0,-.018])
    }
  }
  return p.geometry()
}

export class Car {
  readonly group = new T.Group()
  readonly wheels: T.Mesh[] = []
  readonly far: T.ShaderMaterial
  readonly near: T.ShaderMaterial
  readonly skinMesh: T.Mesh
  readonly cells: T.Mesh
  readonly uniforms = { uFrost: { value: 0 }, uScan: { value: 0 }, uGhost: { value: 1 }, uPulse: { value: 0 }, uHide: { value: -1 }, uEmber: { value: 1 }, uCabin: { value: 1 }, uGlowCabin: { value: 1 } }
  /** Everything above this height inside the car is taken away, seats first. */
  readonly peel = { value: 9 }
  private solid = solidMaterial('uniform float uPeel; --- if (vLocal2.y > uPeel) discard;', { uPeel: this.peel })
  private spin = 0
  constructor(light: boolean) {
    const u = this.uniforms, look = (side: T.Side): T.ShaderMaterialParameters => ({ uniforms: { ...lightUniforms(), uFrost: u.uFrost, uGhost: u.uGhost, uScan: u.uScan }, vertexShader: VERTEX, fragmentShader: `${NOISE}${LIGHT}${SKIN}`, side, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor })
    this.far = new T.ShaderMaterial(look(T.BackSide)); this.near = new T.ShaderMaterial(look(T.FrontSide))
    const body = bodyGeometry(light ? 110 : 170, light ? 60 : 96), behind = new T.Mesh(body, this.far); this.skinMesh = new T.Mesh(body, this.near); behind.renderOrder = 5; this.skinMesh.renderOrder = 7
    this.cells = new T.Mesh(cells(light), new T.ShaderMaterial({ uniforms: { ...lightUniforms(), uPulse: u.uPulse, uHide: u.uHide, uEmber: u.uEmber }, vertexShader: CELL_VERTEX, fragmentShader: CELL_FRAGMENT }))
    this.group.add(new T.Mesh(innards(light), this.solid), new T.Mesh(details(), this.solid), this.cells, behind, this.skinMesh)
    const w = wheel(light); for (const x of [AXLES.front, AXLES.rear]) for (const side of [-1, 1]) { const m = new T.Mesh(w, this.solid); m.position.set(x, AXLES.height, AXLES.out * side); m.scale.z = side; this.wheels.push(m); this.group.add(m) }
    // Warm air in the cabin: brightest where the eye looks through the most of it.
    const air = new T.Mesh(softBox(2.3, 0.86, 1.36, 0.7, 24), new T.ShaderMaterial({ uniforms: { ...lightUniforms(), uGlowCabin: u.uGlowCabin, uCabin: u.uCabin }, vertexShader: 'varying vec3 vPos, vNormal2; void main() { vec4 p = modelMatrix * vec4(position, 1.); vPos = p.xyz; vNormal2 = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `${NOISE}${LIGHT} varying vec3 vPos, vNormal2; uniform float uGlowCabin, uCabin; void main() { float k = clamp(dot(normalize(vNormal2), normalize(uEye - vPos)), 0., 1.), w = soft3(vPos * vec3(3., 2.4, 3.) - vec3(uTime * .1, uTime * .24, 0.)); gl_FragColor = vec4(mix(vec3(.022,.42,.91),vec3(1.,.37,.068),smoothstep(.34,.88,uCabin)) * pow(k, 2.4) * (.55 + .7 * w) * .2 * uGlowCabin, 0.); }`,
      transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor })); air.position.set(-0.22, 0.9, 0); air.renderOrder = 6; this.group.add(air)
  }
  roll(metres: number) { this.spin -= metres / AXLES.radius; for (const w of this.wheels) w.rotation.z = this.spin * 1 }
  dispose() { this.group.traverse(o => { if (o instanceof T.Mesh) { o.geometry.dispose(); (o.material as T.Material).dispose() } }) }
}
