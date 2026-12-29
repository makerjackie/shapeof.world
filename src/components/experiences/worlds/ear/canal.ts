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
    0.139 * Math.cos(3 * angle + s * 5.3) + 0.061 * Math.cos(5 * angle - 4 * s) + 0.066 * Math.cos(0.63 * z + 2.13 * a)
  // A broad asymmetric narrowing, with folds that turn and die away
  // on one side. Never use the sound pressure to shade the whole wall.
  const waist = s - 0.52 - 0.058 * Math.cos(angle + 1.14) - 0.027 * Math.sin(3 * angle)
  const bulge = (0.36 + 0.147 * Math.cos(2 * angle - 1.28)) * Math.exp(-(waist * waist) / 0.017)
  const relief =
    (0.99 - 0.79 * s) *
    (0.078 * Math.sin(13 * s - 2 * angle + bend) +
      0.044 * Math.cos(27 * s + 6 * angle - 2 * Math.cos(19 * s)) +
      0.028 * Math.sin(47 * s + 6 * a + 8 * b + Math.sin(angle * 3 + 7 * s)))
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
uniform float descent,nearDrum,dusk;
varying vec3 vP,vN;
varying float depth;
void main(){
  vec3 p=vP,n=normalize(vN),view=normalize(cameraPosition-p);
  vec2 u=vec2(p.x-p.y*.72,p.z+.19*p.y),v=vec2(p.y+p.x*.57,p.z-.18*p.x);
  float seam=smoothstep(.13,.74,abs(n.y+.72*n.x));
  vec4 flesh=mix(field(v*.64),field(u*.64),seam);
  vec4 grainA=mix(field(3.93*v+flesh.gr),field(3.93*u+flesh.gr),seam);
  vec4 grainB=mix(field(17.*v+grainA.rb),field(17.*u+grainA.rb),seam);
  float inner=smoothstep(.17,.64,depth);
  float crease=smoothstep(.821,.984,grainA.b);
  float pores=smoothstep(.75,.98,grainB.a);
  float strand=bell(44.*(flesh.b-.29+.077*grainA.g))*smoothstep(.47,.84,flesh.a);
  float height=.052*flesh.r+.014*grainA.g+.0039*grainB.b-.005*crease-.002*pores;
  height+=(1.-nearDrum)*(.037*flesh.g+.019*grainA.a-.0035*pores);
  // Tacky amber flecks cling to the lateral cartilaginous wall.
  float blob=length((p-vec3(2.63,-1.73,-6.94))*vec3(1.,1.7,1.18));
  blob=min(blob,length((p-vec3(2.13,-2.45,-7.53))*vec3(1.7,2.1,2.23)));
  blob=min(blob,length((p-vec3(1.92,3.55,-5.86))*vec3(1.16,1.67,1.92)));
  float wax=1.-smoothstep(.36,.75,blob+.25*flesh.a+.16*grainA.r+.085*grainB.b);
  vec3 wet=bump(p,n,height*(1.-.612*inner)+wax*(.067+.03*grainA.a+.007*grainB.g));
  vec3 lamp=vec3(-1.31,2.42,2.33-depth*18.9*nearDrum);
  vec3 l=normalize(lamp-p);
  float incidence=max(0.,.14+dot(n,l));
  float key=(.16+.77*incidence)*exp(-depth*(3.92-2.22*nearDrum));
  key*=.95+.39*dot(wet-n,l)+.095*grainA.b;
  float aperture=smoothstep(.718,1.,depth);
  float edge=smoothstep(.893,1.,depth);
  float bottom=clamp(.49+.43*n.y+.17*n.x,0.,1.);
  key+=aperture*(.074+.37*nearDrum)*(.24+.51*bottom+.21*edge);
  float quiet=.872+.148*flesh.a+.089*grainA.g-.06*crease;
  vec3 wall=mix(vec3(.98,.63,.55),vec3(1.,.826,.752),.72*flesh.r+.21*inner);
  vec3 col=vec3(.137,.063,.065)+wall*sqrt(max(.0,key))*1.24;
  col*=quiet;
  col*=1.-strand*vec3(.029,.142,.126);
  col=mix(col,vec3(.76,.344,.062)*(.79+.53*grainA.a),wax*.92);
  vec3 h=normalize(l+view);
  float gloss=max(0.,dot(wet,h));
  float rough=mix(48.,166.,grainA.a);
  float spot=pow(gloss,rough);
  vec3 reflected=reflect(-view,wet);
  float glint=pow(max(0.,dot(reflected,normalize(vec3(-.41,-.37,.74)))),54.);
  float sheen=pow(clamp(dot(wet,view),0.,1.),mix(19.,105.,grainA.b));
  float oil=.21+.63*grainB.a+.41*grainA.g;
  // Reflection of the far side of the moist canal and the small, bright membrane.
  vec3 pool=normalize(vec3(1.25,-1.2,-25.)-p);
  float look=clamp(dot(reflected,pool),0.,1.);
  float bead=pow(look,82.)*(.15+.97*grainB.r)*(.57+.87*grainA.a);
  float line=pow(clamp(dot(reflected,normalize(vec3(-.46,.41,-.826))),0.,1.),91.);
  float drops=pow(clamp(dot(reflected,normalize(vec3(-.746,-.13,-.643))),0.,1.),191.);
  float sheen2=.17*pow(look,13.)+.46*bead+.52*line+.62*drops;
  col+=vec3(1.,.937,.873)*oil*sheen2*(.522+.41*nearDrum);

  col+=vec3(1.,.94,.866)*(spot*key*2.14+sheen*(.17+key)+glint*(.26+key))*oil;
  col+=vec3(.193,.118,.093)*pow(1.-abs(dot(wet,view)),2.)*key;
  col+=vec3(1.,.932,.76)*wax*(.197*crease+.32*pores);
  col*=.46+.53*smoothstep(-3.7,3.8,p.x+3.3*nearDrum);
  // Keep the entrance warm and the small, distant drum cool.
  // The pressure wave is visible in the moving air tracers alone.
  vec3 rested=col*vec3(.849,.924,.952);
  rested=rested/(1.+.19*max(vec3(0.),rested-.49));
  col=mix(rested,col,nearDrum);
  col*=1.-.271*bell((depth-.972)/.027);
  col+=vec3(.175,.161,.142)*smoothstep(.978,1.,depth)*(.36+.68*grainA.r);
  col*=mix(.089,1.,smoothstep(.43,1.,descent));
  gl_FragColor=vec4(col*(1.-dusk),1.);
}
`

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
  vec2 q=vUv.xy;
  float r=vUv.z;
  vec3 view=normalize(cameraPosition-vP),n=normalize(vSmooth);
  vec4 clouds=field(q*3.5);
  vec4 veil=field(q*9.+clouds.rg*.32);
  vec4 soft=field(q*19.+veil.xy*.42);
  vec4 fine=field(q*62.);
  vec3 wet=bump(vP,n,.019*clouds.a+.006*veil.r+.0016*soft.b+.00084*fine.b);
  // A pale, milky film over the darker middle ear. The diffuse transmission
  // changes with thickness. The annulus fades at the superior notch.
  float rim=smoothstep(.734,1.,r);
  float limbus=bell((r-.963+.019*(veil.a-.54)+.021*(clouds.g-.5))/.044);
  limbus*=1.-.67*smoothstep(.69,.98,q.y);
  vec2 h=vec2(.425,.905);
  float along=clamp(dot(q,h),0.,.784);
  vec2 delta=q-h*along;
  delta.x+=.03*sin(3.85*along);
  float dist=length(delta);
  float handle=1.-smoothstep(0.,.23,portal);
  float process=bell(length((q-vec2(.32,.695))*vec2(10.,13.)));
  float ligament=bell(dist/(.084+.026*along))*handle;
  float penumbra=bell(length((delta-vec2(-.054,.044))*vec2(5.,4.2)))*handle;
  float warm=clamp(.42+.29*q.y-.32*q.x+.23*clouds.g+.18*(veil.g-.5),0.,1.);
  vec3 pearly=mix(vec3(.57,.629,.693),vec3(.839,.764,.715),warm);
  pearly*=.896+.11*veil.a+.059*soft.a+.04*fine.b;
  pearly+=vec3(.082,.047,.036)*rim;
  pearly=mix(pearly,vec3(.84,.735,.654)*(.76+.21*veil.r+.15*soft.a),limbus*.67);
  pearly*=1.-.19*penumbra;
  pearly+=vec3(.379,.316,.241)*(ligament*.93+process*handle);
  // Few superior branches beside the long handle, no radial embossing.
  float s=q.x-.47*q.y+.101+.017*sin(12.*q.y)+.006*sin(29.*q.y+1.);
  float branch=bell(s*199.)*smoothstep(.12,.86,q.y);
  branch+=bell((s+.55*max(0.,q.y-.59)+.016*sin(q.y*23.))*256.)*smoothstep(.56,.77,q.y);
  float twig=bell((r-.943+.033*sin(11.*q.y)+.043*clouds.r+.019*veil.a)*273.);
  branch+=.32*twig*smoothstep(.28,.67,q.y-.78*q.x)*smoothstep(.33,.68,clouds.r);
  pearly*=1.-vec3(.14,.57,.51)*branch;
  float facing=clamp(dot(wet,view),0.,1.);
  float sheen=clamp(dot(wet,normalize(view+vec3(.16,-.38,.69))),0.,1.);
  // Otoscope reflection in the anterior-inferior quadrant. Moving the umbo
  // changes both the local normal and where the cone catches the light.
  vec2 ray=normalize(vec2(.66-.087*excursion,-.78));
  float d=dot(q,ray),crossRay=dot(q,vec2(-ray.y,ray.x));
  float fleck=(veil.b-.5)*.015+(soft.r-.5)*.009+(fine.r-.5)*.003;
  float extent=.544+.13*excursion;
  float width=.014+.143*max(0.,d);
  float cone=bell((crossRay+fleck)/width)*smoothstep(.006,.126,d)*(1.-smoothstep(extent-.075,extent+.058,d));
  float focus=bell((d-.368-.24*excursion)/.13)*bell((crossRay+fleck+.02)/.032);
  float flash=pow(max(0.,dot(wet,normalize(view+vec3(-.14,-.3,.73)))),44.);
  vec3 spec=vec3(1.,.966,.886)*((.89+flash*.53+.34*excursion)*cone*(.71+.39*soft.a)+focus*.81);
  spec+=vec3(.825,.875,1.)*(.063*pow(sheen,15.)+.072*pow(sheen,68.));
  spec+=vec3(1.,.949,.861)*(.075*pow(facing,16.)+.10*limbus*pow(soft.g,3.)+.19*process*handle);
  spec+=vec3(.18,.126,.109)*pow(1.-facing,2.);
  float sparkle=pow(max(0.,dot(wet,normalize(view+vec3(.39,-.48,.8)))),227.);
  spec+=vec3(.914,.942,1.)*sparkle*.39*pow(soft.a,2.)*rim;
  float closeup=smoothstep(.56,1.,descent)*(.42+.58*nearDrum);
  float opacity=.356+.212*rim+.285*limbus+.126*clouds.b+.086*veil.b+.37*cone+.16*ligament;
  gl_FragColor=vec4((pearly+spec)*closeup,(1.-portal)*min(.994,opacity));
}
`

function membrane(uniforms: Uniforms) {
  const group = new Group()
  const sheet = { ...uniforms, axis: { value: normal }, localX: { value: xAxis }, localY: { value: yAxis } }
  const local: number[] = []
  const recess = (r: number) =>
    -1.5 * (1 - ((r * r + 0.005) ** 0.475 - 0.005 ** 0.475) / (1.005 ** 0.475 - 0.005 ** 0.475))
  const surface = grid(
    100,
    144,
    (r, s) => {
      const [x, y] = ring(TAU * s),
        u = x * r,
        v = y * r
      local.push(u, v, r)
      const deep = recess(r)
      const fold = 0.11 * Math.exp(-((u - 0.47 * v) ** 2) / 0.011) * ease(v * 4) * ease((1 - r) * 8)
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
        r = 0.031 + 0.86 * s
      const wide =
        (0.211 -
          0.103 * s +
          0.209 * Math.exp(-((s - 0.855) ** 2) / 0.009) +
          0.073 * Math.exp(-((s - 0.062) ** 2) / 0.004)) *
        Math.sqrt(Math.min(1, s * 6) * Math.min(1, (1 - s) * 8))
      const offset = wide * Math.cos(a)
      const x = 1.72 * s - 0.13 * Math.sin(s * Math.PI) + offset * 0.91
      const y = 3.67 * s - offset * 0.43
      const z = recess(r) - wide * Math.sin(a) - 0.262 - 0.29 * s ** 5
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
    varying vec3 vP,vUv,vSmooth;
    uniform float nearDrum,descent,portal;
    void main(){
      vec3 n=normalize(vSmooth);
      float wet=field(vUv.xy*21.).g;
      float lit=clamp(.54+.39*dot(n,normalize(vec3(-.65,.37,.42))),0.,1.);
      vec3 ivory=mix(vec3(.517,.367,.291),vec3(1.,.93,.78),lit);
      ivory*=.81+.17*smoothstep(.09,.8,vUv.z);
      float side=abs(dot(normalize(cameraPosition-vP),n));
      float alpha=.62*smoothstep(0.,.75,side)*smoothstep(.022,.122,vUv.z);
      gl_FragColor=vec4(ivory*(.95+.1*wet)*(.42+.58*nearDrum)*descent,alpha*(1.-smoothstep(0.,.23,portal)));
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
      vec4 tissue=field(q*.67);
      vec4 fold=field(q*1.39+tissue.xy*.34);
      // Diffuse back-light is occluded by the neck of the malleus and
      // the more distant incus. Its long process lies posterior to the handle.
      float lamp=bell(length((q-vec2(-.77,1.78))*vec2(.27,.25)));
      vec3 inner=mix(vec3(.142,.117,.13),vec3(1.16,.862,.651),lamp);
      inner+=vec3(.23,.18,.166)*bell(length((q-vec2(-.97,-2.07))/1.95));
      inner*=.75+.29*tissue.g+.1*fold.a;
      vec2 base=vec2(-.67,3.93),arm=vec2(-1.35,-2.61);
      vec2 offset=q-base-arm*clamp(dot(q-base,arm)/dot(arm,arm),0.,1.);
      float neck=bell(length((q-vec2(.97,3.76))*vec2(.9,.55)));
      float incus=bell(length((q-vec2(-1.03,3.76))*vec2(.733,.85)));
      float depth=bell(length(offset)/(.337+.115*smoothstep(1.,3.,q.y)));
      inner*=1.-.61*incus-.54*neck-.44*depth;
      inner+=vec3(.183,.139,.084)*depth*(1.-smoothstep(1.,3.2,q.y));
      gl_FragColor=vec4(inner*(.42+.58*nearDrum)*descent,1.-smoothstep(.23,1.,portal));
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
      amount=(.024+1.43*pow(density,5.)*level)*smoothstep(1.65,6.,distanceToEye)
        *(.17+.75*randoms.y)*smoothstep(.35,1.,descent)*(1.-smoothstep(.05,.74,nearDrum));
    }`,
    /* glsl */ `
    varying float amount;
    void main(){
      float r=length(gl_PointCoord-.5);
      gl_FragColor=vec4(1.,.687,.264,amount*(.82*bell(r*5.)+.18*bell(r*2.8)));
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
  for (let i = 0; i < 31; i++) {
    const a = dice() * TAU,
      p = wall(dice() * 0.257, a)
    const l = 0.39 + dice() ** 1.6 * 0.92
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
      0.004 + 0.009 * dice(),
      dice() > 0.85 ? [0.96, 0.81, 0.66] : [0.22, 0.122, 0.087],
      0.37 + 0.36 * dice(),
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
