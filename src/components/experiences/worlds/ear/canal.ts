import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, Points, Vector3 } from 'three'
import { AIR_SLOW, CANAL, DRUM, SHORTEN, SPEED_MM_S, TAU, ease, mix } from './model'
import { Fibres, grid, material, random, type Uniforms } from './surface'
import { threads } from './outer'

// The anterior/inferior quadrant of a right eardrum is further from the viewer.
const centre = new Vector3(1.25, -1.2, -CANAL)
const xAxis = new Vector3(Math.cos(0.29), 0, -Math.sin(0.29))
const yAxis = new Vector3(Math.sin(0.29) * Math.sin(0.52), Math.cos(0.52), Math.cos(0.29) * Math.sin(0.52))
const normal = new Vector3().crossVectors(xAxis, yAxis)
const radius = DRUM / 2
const ring = (t: number) => {
  const r = 1 + 0.036 * Math.cos(3 * t - 0.5) - 0.02 * Math.sin(2 * t)
  return [r * 0.912 * Math.cos(t), r * Math.sin(t)] as const
}
function drumPoint(x: number, y: number, z: number) {
  return centre.clone().addScaledVector(xAxis, x).addScaledVector(yAxis, y).addScaledVector(normal, z)
}
/** Both surfaces share exactly the same slightly irregular annulus. */
function wall(s: number, angle: number) {
  const z = mix(2.6, CANAL, s),
    swell = ease(s * 5)
  const bend = Math.sin(s * Math.PI * 1.19)
  const end = ease((s - 0.61) / 0.39),
    a = Math.cos(angle),
    b = Math.sin(angle)
  const rough =
    0.16 * Math.cos(3 * angle + s * 9) + 0.105 * Math.cos(5 * angle - 8 * s) + 0.125 * Math.cos(1.27 * z + 2.13 * a)
  const bulge = 0.62 * Math.exp(-((s - 0.54) ** 2) / 0.011)
  const relief =
    0.093 * Math.sin(26 * s - 2 * angle + bend) + 0.054 * Math.cos(44 * s + 6 * angle - 2 * Math.cos(24 * s))
  const r = swell * (0.41 * bend + rough + relief - bulge)
  const v = new Vector3((3.44 + r) * a - 1.39 * bend * swell, (4.202 + r) * b + (0.88 * bend - s * 0.46) * swell, -z)
  const [x, y] = ring(angle)
  return v.lerp(drumPoint(x * radius, y * radius, 0).add(new Vector3(0, 0, CANAL - z)), end)
}

const wallVertex = /* glsl */ `
varying vec3 vP,vN;
varying float depth;
void main(){
  vP=position;
  vN=normal;
  depth=uv.x;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`

const wallFragment = /* glsl */ `
uniform float descent, nearDrum, phaseAir, hz,level;
varying vec3 vP,vN;
varying float depth;
void main(){
  vec3 p=vP, n=normalize(vN), view=normalize(cameraPosition-p);
  vec2 u=vec2(p.x-p.y*.72,p.z+.19*p.y);
  vec2 v=vec2(p.y+p.x*.57,p.z-.18*p.x);
  float seam=smoothstep(.13,.74,abs(n.y+.72*n.x));
  vec4 undertone=mix(field(v*.65),field(u*.65),seam);
  vec4 grainA=mix(field(4.*v+undertone.gr),field(4.*u+undertone.gr),seam);
  vec4 grainB=mix(field(17.*v+grainA.rb),field(17.*u+grainA.rb),seam);
  float fibre=field(vec2(u.x*9.+undertone.b*3.,p.z*1.69)).b;
  float crease=smoothstep(.84,.98,grainA.b)*.36+smoothstep(.82,1.,grainB.a)*.4;
  float wrinkle=field(vec2(u.x*1.3,p.z*5.+2.3*undertone.a)).g;
  float vein=bell(32.*(undertone.b-.25+.093*grainA.g))*smoothstep(.35,.82,undertone.a);
  vec3 wet=bump(p,n,.073*undertone.r+.021*grainA.g+.006*grainB.b-.012*crease+.007*fibre+.017*wrinkle);
  // The cone of warm light comes from the canal mouth. Behind the membrane a
  // much smaller field illuminates the annulus and passes through the film.
  vec3 lamp=vec3(-1.15,2.2,3.7-depth*17.*nearDrum);
  vec3 l=normalize(lamp-p);
  float incoming=max(0.,.09+dot(n,l));
  float spot=pow(max(dot(wet,normalize(l+view)),0.),mix(36.,118.,grainA.a));
  float uneven=1.-.35*bell((depth-.545)*12.);
  float key=(.12+.91*incoming)*exp(-depth*(2.47-1.05*nearDrum))*uneven;
  key*=.82+.45*dot(wet-n,l)+.23*wrinkle;
  float quiet=.62+.46*undertone.g+.21*grainA.g-.21*crease;
  vec3 tissue=mix(vec3(.58,.241,.116),vec3(.96,.618,.33),smoothstep(.04,1.,key));
  vec3 amber=mix(vec3(.134,.06,.044),tissue,sqrt(clamp(key,0.,1.)));
  float rim=smoothstep(.72,1.,depth);
  float edge=smoothstep(.94,1.,depth);
  vec3 col=amber*quiet+vec3(.1,.043,.023)*(undertone.r+grainA.b-.85);
  col+=vec3(.32,.213,.125)*rim*(.24+.45*max(0.,n.y)+.29*edge);
  col*=1.-vein*vec3(.08,.29,.24);
  float sheen=pow(clamp(dot(wet,view),0.,1.),mix(17.,76.,grainA.b));
  col+=vec3(1.,.84,.68)*(min(.91,spot*key*3.7)+sheen*(.36+key))*(.31+grainB.a);
  col+=vec3(.62,.39,.21)*pow(max(0.,dot(wet,normalize(view+vec3(-.29,-.5,.91)))),74.)*.79;
  col+=vec3(.16,.073,.025)*pow(1.-abs(dot(wet,view)),2.)*key*grainB.b;
  // The angle of the speculum lamp leaves the near side of the bend in shade.
  col*=.54+.43*smoothstep(-3.7,3.8,p.x+3.3*nearDrum);
  float pressure=cos(phaseAir+p.z*${(TAU * SHORTEN) / SPEED_MM_S}*hz);
  float band=(1.-nearDrum)*smoothstep(.49,1.,descent)*smoothstep(.67,1.,pressure);
  col+=vec3(.215,.103,.022)*band*(.46+.72*undertone.r)*level;
  col*=1.-.28*smoothstep(.961,1.,depth);
  col+=vec3(.22,.17,.125)*smoothstep(.984,1.,depth)*(.55+.45*grainA.r);
  col*=mix(.085,1.,smoothstep(.5,1.,descent));
  gl_FragColor=vec4(col,1.);
}`

/** Material coordinates are in the plane of the drum; the centre recedes 1.5 mm.
 * The attached distal tip of the malleus follows it. */
const drumVertex = /* glsl */ `
uniform vec3 axis,localX,localY;
uniform float excursion;
attribute vec3 local;
varying vec3 vP, vUv,vSmooth;
void main() {
  vP=position+axis*excursion*(1.-pow(clamp(local.z,0.,1.),1.42));
  vUv=local;
  vec3 radial=localX*local.x+localY*local.y;
  float slope=1.42*excursion*pow(max(.001,local.z),.42)/${radius};
  vSmooth=normal+radial*(slope*dot(normal,axis)/max(.001,length(radial)));
  gl_Position=projectionMatrix*modelViewMatrix*vec4(vP,1.);
}`

const filmFragment = /* glsl */ `
varying vec3 vP,vUv,vSmooth;
uniform float descent,nearDrum,excursion,portal;
void main(){
  vec2 q = vUv.xy;
  float r = vUv.z, a=atan(q.y,q.x);
  vec3 view=normalize(cameraPosition-vP);
  vec3 n=normalize(vSmooth);
  vec4 threads=field(q*16.);
  vec4 clouds=field(q*3.8+.36*threads.xy);
  vec4 grit=field(q*84.+clouds.xy);
  float angular=dot(q,vec2(.85,-.44));
  // Spokes and the deeper circumferential collagen layer.
  float radial=field(vec2(a*91.+clouds.r*1.75,r*7.)).a;
  float circular=field(vec2(a*2.,r*105.+threads.b)).g;
  float silk=mix(radial,circular,.82*smoothstep(.37,.98,r));
  vec3 wet=bump(vP,n,.026*clouds.a+.008*threads.g+.0022*silk+.0015*grit.r);
  float fine=(silk-.5)*smoothstep(.01,.18,r);
  float rim=smoothstep(.69,.993,r+.014*clouds.r);
  // A soft penumbra from the handle just behind the film in addition to its real silhouette.
  vec2 h=vec2(.425,.905);
  float along=dot(q,h);
  float dist=length(q-h*clamp(along,0.,.815));
  // Let the handle and its shadow disappear before the distant cochlea
  // comes into view. They are separated by the middle ear.
  float handle=1.-smoothstep(0.,.23,portal);
  float manubrium=exp(-sq(dist/.115))*handle;
  float penumbra=bell((dist-.025)/.215)*handle;
  float warming=clamp(.32-.39*q.x+.53*q.y+(clouds.r-.5)*.56,0.,1.);
  vec3 mother=mix(vec3(.344,.444,.485),vec3(.946,.806,.644),warming);
  mother*=.68+.26*clouds.a+.14*threads.r+.087*grit.g+.11*fine;
  float umbo=bell(r/.11);
  float ring=bell((r-.939+threads.a*.005+clouds.b*.015)/(.022+.013*clouds.a));
  float margin=bell((r-.979)/.048);
  float ripple=bell((r-.906+.014*clouds.g-.009*sin(a*7.))/.016);
  float wrinkle=field(vec2(a*18.,r*71.+clouds.r)).b;
  mother*=1.-.26*rim-.31*penumbra-.37*umbo;
  mother+=vec3(.486,.391,.293)*(ring*(.38+.72*wrinkle)+ripple*.21+manubrium*.44);
  mother=mix(mother,vec3(.569,.297,.164)*(.55+.97*threads.a),margin*.68);
  float tiny=bell((r-.89+.031*sin(a*9.+.9*clouds.a)+.014*threads.r)*154.);
  mother*=1.-vec3(.14,.35,.29)*tiny*smoothstep(.14,.83,clouds.r);
  // A thin amber vessel branches near the superior attachment.
  float arc=angular+.109+.045*sin(q.y*7.)+.013*sin(29.*q.y);
  float vein=bell(arc*145.)*smoothstep(.27,.86,q.y);
  vein+=bell((arc+.35*max(0.,q.y-.51))*220.)*smoothstep(.54,.82,q.y);
  mother*=1.-vein*vec3(.15,.42,.33);
  float facing=clamp(dot(wet,view),0.,1.);
  float gloss=clamp(dot(wet,normalize(view+vec3(-.17,.32,.93))),0.,1.);
  float slope=a+1.068+.184*excursion+.034*threads.r+.052*clouds.b;
  float cone=bell(slope/(.094+.095*clouds.r))*smoothstep(.025,.19,r)*(1.-smoothstep(.44,.76,r));
  float focus=bell((slope+.018)*16.)*bell(8.*(r-.399-.27*excursion));
  float sheen=clamp(dot(wet,normalize(view+vec3(.16,-.38,.69))),0.,1.);
  vec3 reflection=vec3(1.,.91,.745)*(pow(gloss,74.)*.37+pow(gloss,320.)*.61);
  reflection+=vec3(1.,.939,.816)*(cone*(.44+.24*grit.a)+.8*focus);
  reflection+=vec3(.824,.831,.87)*(.146*pow(sheen,38.)+.224*pow(sheen,178.));
  reflection+=vec3(.47,.438,.383)*pow(max(0.,dot(wet,view)),45.)*(.23+.77*threads.g);
  reflection+=vec3(1.,.92,.81)*.34*ring*pow(wrinkle,3.);
  reflection+=vec3(.4,.33,.295)*pow(1.-facing,2.);
  float closeup=smoothstep(.62,1.,descent)*(.57+.43*nearDrum);
  float opacity=.41+.33*rim+.13*clouds.g+.078*threads.b+.12*cone+.11*penumbra;
  gl_FragColor=vec4((mother+reflection)*closeup,(1.-portal)*min(.98,opacity));
}`

function membrane(uniforms: Uniforms) {
  const group = new Group()
  const sheet = { ...uniforms, axis: { value: normal }, localX: { value: xAxis }, localY: { value: yAxis } }
  const local: number[] = []
  const surface = grid(
    100,
    144,
    (r, s) => {
      const [x, y] = ring(TAU * s),
        u = x * r,
        v = y * r
      local.push(u, v, r)
      const deep = -1.5 * (1 - r ** 0.91)
      const fold = 0.15 * Math.exp(-((u - 0.47 * v) ** 2) / 0.011) * ease(v * 4) * ease((1 - r) * 8)
      return drumPoint(radius * u, radius * v, deep + fold + 0.055 * Math.sin(s * TAU * 3) * r * (1 - r))
    },
    true,
  )
  surface.setAttribute('local', new BufferAttribute(new Float32Array(local), 3))
  const skin = new Mesh(surface, material(sheet, drumVertex, filmFragment, { transparent: true, depthWrite: false }))
  skin.renderOrder = 1
  group.add(skin)
  // Malleus: a slightly arched, tapered manubrium with an expanded tip and lateral process.
  const boneCoords: number[] = []
  const handle = grid(
    60,
    32,
    (s, t) => {
      const a = TAU * t,
        r = 0.91 * s
      const wide =
        (0.247 -
          0.103 * s +
          0.209 * Math.exp(-((s - 0.855) ** 2) / 0.009) +
          0.094 * Math.exp(-((s - 0.062) ** 2) / 0.004)) *
        Math.sqrt(ease(s * 8) * ease((1 - s) * 10))
      const offset = wide * Math.cos(a)
      const x = 1.72 * s - 0.13 * Math.sin(s * Math.PI) + offset * 0.91
      const y = 3.67 * s - offset * 0.43
      const z = -1.5 * (1 - r ** 0.91) - wide * (1.26 + Math.sin(a)) - 0.043
      boneCoords.push(x, y, r)
      return drumPoint(x, y, z)
    },
    true,
  )
  handle.setAttribute('local', new BufferAttribute(new Float32Array(boneCoords), 3))
  group.add(
    new Mesh(
      handle,
      material(
        sheet,
        drumVertex,
        /* glsl */ `
    varying vec3 vP,vUv;
    uniform float nearDrum,descent,portal;
    void main(){
      vec3 n=normalize(cross(dFdx(vP),dFdy(vP)));
      float wet=field(vUv.xy*29.).g;
      vec3 ivory=mix(vec3(.126,.048,.023),vec3(.864,.695,.483),.3+.62*dot(n,normalize(vec3(-.65,.37,.42))));
      ivory*=.65+.36*smoothstep(.09,.89,vUv.z);
      gl_FragColor=vec4(ivory*(.93+.13*wet)*(.54+.46*nearDrum)*descent,1.-smoothstep(0.,.23,portal));
    }`,
        { side: DoubleSide, transparent: true },
      ),
    ),
  )
  const back = grid(12, 60, (t, s) => drumPoint(10 * t * Math.cos(s * TAU), 10 * t * Math.sin(s * TAU), -3.5), true)
  group.add(
    new Mesh(
      back,
      material(
        sheet,
        wallVertex,
        /* glsl */ `
    varying vec3 vP;
    uniform float descent, nearDrum, portal;
    void main(){
      vec2 q=vP.xy-vec2(1.25,-1.2);
      vec4 folds=field(q*.71);
      float s=bell(length((q-vec2(2.25,-1.54))/2.63));
      vec3 inner=mix(vec3(.051,.039,.034),vec3(1.26,.675,.237),s);
      inner+=vec3(.313,.255,.232)*bell(length((q+vec2(1.75,-1.3))/1.52));
      inner*=.74+.55*folds.g;
      inner+=.117*folds.r;
      gl_FragColor=vec4(inner*(.54+.46*nearDrum)*descent,1.-smoothstep(.23,1.,portal));
    }`,
        { transparent: true },
      ),
    ),
  )
  return group
}

function air(uniforms: Uniforms) {
  const dice = random(13),
    xyz = [],
    specks = []
  for (let i = 0; i < 16700; i++) {
    const mm = 2.7 + dice() * 19.9,
      a = dice() * TAU
    const r = dice() < 0.78 ? 0.805 + 0.11 * (dice() + dice() - 1) : 0.89 * Math.sqrt(dice())
    const p = wall((mm - 2.6) / (CANAL - 2.6), a)
    const opposite = wall((mm - 2.6) / (CANAL - 2.6), a + Math.PI)
    p.lerp(opposite, 0.5 - 0.452 * r)
    xyz.push(p.x, p.y, -mm)
    specks.push(dice(), dice(), dice())
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(xyz), 3))
  g.setAttribute('randoms', new BufferAttribute(new Float32Array(specks), 3))
  const m = material(
    uniforms,
    /* glsl */ `
    attribute vec3 randoms;
    uniform float phaseAir,hz,descent,nearDrum,screen,level;
    varying float amount;
    void main(){
      vec3 p=position;
      float k=${(TAU * SHORTEN) / SPEED_MM_S}*hz;
      float phase=phaseAir+p.z*k;
      float density=clamp(.5+.5*cos(phase),0.,1.);
      // The markers move back and forth locally. The compressed layers move forward.
      p.z-=level*.965*sin(phase)/k;
      vec4 mv=modelViewMatrix*vec4(p,1.);
      float distanceToEye=-mv.z;
      gl_Position=projectionMatrix*mv;
      gl_PointSize=clamp(screen*(.012+.045*randoms.x)/distanceToEye,1.2,18.);
      amount=(.026+1.12*pow(density,5.)*level)*smoothstep(1.65,6.,distanceToEye)
        *(.17+.75*randoms.y)*smoothstep(.35,1.,descent)*(1.-smoothstep(.05,.74,nearDrum));
    }`,
    /* glsl */ `
    varying float amount;
    void main(){
      float r=length(gl_PointCoord-.5);
      gl_FragColor=vec4(1.,.687,.264,amount*(.73*bell(r*5.)+.17*bell(r*2.8)));
    }`,
    { transparent: true, depthWrite: false, blending: AdditiveBlending },
  )
  const points = new Points(g, m)
  points.renderOrder = 3
  return points
}

/** The lateral third alone has hairs. */
function guardHairs(uniforms: Uniforms) {
  const dice = random(9361),
    f = new Fibres()
  for (let i = 0; i < 119; i++) {
    const a = dice() * TAU,
      p = wall(dice() * 0.257, a)
    const l = 0.135 + dice() ** 1.6 * 0.85
    const across = (dice() - 0.5) * 1.3
    const x = -Math.cos(a),
      y = -Math.sin(a)
    const points = Array.from({ length: 7 }, (_, i) => {
      const t = i / 6
      return p
        .clone()
        .add(
          new Vector3(l * (x * t + y * t * t * across), l * (y * t - x * t * t * across), l * (0.4 * t + 0.9 * t * t)),
        )
    })
    f.add(
      points,
      0.003 + 0.011 * dice(),
      dice() > 0.62 ? [0.96, 0.644, 0.36] : [0.19, 0.088, 0.034],
      0.18 + 0.43 * dice(),
    )
  }
  return threads(f, uniforms)
}

export function makeCanal(uniforms: Uniforms) {
  const group = new Group()
  const tube = grid(142, 144, (s, t) => wall(s, -TAU * t), true)
  // Copy the quantised first ring exactly. Angular order runs the other way
  // on the pinna, whose outward-facing normal continues into the canal.
  const join = (pinna: BufferGeometry) => {
    const ring = tube.getAttribute('position')
    const source = pinna.getAttribute('position')
    for (let j = 0; j < 144; j++) {
      const i = (144 - j) % 144
      ring.setXYZ(j, source.getX(i), source.getY(i), source.getZ(i))
    }
    ring.needsUpdate = true
    tube.computeVertexNormals()
  }
  const dust = air(uniforms),
    hairs = guardHairs(uniforms)
  group.add(new Mesh(tube, material(uniforms, wallVertex, wallFragment)), membrane(uniforms), hairs, dust)
  return { group, dust, hairs, join }
}

export const airSpeed = TAU / AIR_SLOW
