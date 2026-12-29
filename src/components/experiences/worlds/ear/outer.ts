import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, Vector3 } from 'three'
import { scan } from './scan'
import { Fibres, material, random, type Uniforms } from './surface'
import url from './art/pinna.bin?url'

const skinVertex = /* glsl */ `
attribute vec4 illumination;
varying vec3 vP,vN; varying vec4 vLight;
void main() {
  vP=position;
  vN=normal;
  vLight=illumination;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`

const skinFragment = /* glsl */ `
varying vec3 vP,vN;
varying vec4 vLight;
uniform float arrival,dusk;
void main(){
  vec3 p=vP,n=normalize(vN),view=normalize(cameraPosition-p);
  vec2 u=p.xy+vec2(.43,-.46)*p.z, other=p.xz+vec2(-.41,.72)*p.y;
  float axis=smoothstep(.09,.57,abs(dot(n,normalize(vec3(-.43,.46,1.)))));
  vec4 tissue=mix(field(.31*other),field(.28*u),axis);
  vec4 grain1=mix(field(1.84*other),field(u*1.65),axis);
  vec4 skin1=mix(field(other*5.2+grain1.ga),field(u*5.4+grain1.gr),axis);
  vec4 skin2=mix(field(other*13.),field(u*13.),axis);
  float pores=smoothstep(.7,1.,skin1.r);
  float detail=smoothstep(0.,1.,.161/(length(fwidth(u))+.003));
  // A second scale of very shallow creases breaks up smooth highlights on the folds.
  float groove=bell((.69*grain1.r+.31*tissue.r-.487)*18.)*(.27+.73*grain1.a);
  float height=.014*grain1.b+.012*skin1.g-.029*pores+.0052*skin2.r-.012*groove;
  vec3 ns=bump(p,n,height*detail);
  vec4 illum=clamp(vLight,0.,1.);
  float ao=illum.x,key=illum.y,fill=illum.z,through=illum.w;
  vec3 lamp=normalize(vec3(1.,.72,-.32));
  vec3 soft=normalize(vec3(-.24,.29,1.));
  float fres=pow(clamp(1.-dot(n,view),0.,1.),3.);
  float pigmentation=(tissue.r-.5)*.049+(grain1.g-.5)*.048+(skin1.b-.5)*.053;
  float pit=1.-pores*.147*detail-.041*groove;
  vec3 tone=mix(vec3(1.,.786,.646),vec3(.954,.697,.577),tissue.a*.32+.46*smoothstep(9.,21.,p.z));
  tone*=pit*(1.+pigmentation);
  float freckle=smoothstep(.74,.986,.45*grain1.g+.55*skin1.a);
  tone*=1.-vec3(.103,.146,.138)*freckle;
  float spot=smoothstep(.853,.942,.67*field(u*1.36).b+.33*tissue.a);
  tone*=1.-vec3(.111,.163,.178)*spot;
  float blush=smoothstep(.34,.9,.53*field(u*.17).b+.47*tissue.g);
  tone*=1.-vec3(.0,.028,.024)*blush;
  float exposure=1.-.21*(1.-arrival)*smoothstep(-30.,25.,p.y-.54*p.x);
  float shadow=mix(.17,1.,smoothstep(-32.,-11.,p.x-.26*p.y+1.13*(p.z-9.)));
  float scatter=shadow*(.064*ao+.415*fill);
  float light=max(.01,scatter+1.19*key*exposure+.24*dot(ns-n,soft*fill+lamp*key));
  vec3 skin=tone*sqrt(light)*pow(vec3(ao),vec3(.876,1.086,1.24));
  skin+=vec3(.063,.024,.012)*(1.-key)*ao;
  // Visible through the free helix. Exit thickness and window visibility are baked per vertex.
  skin+=vec3(1.,.181,.105)*(1.-exp(-through*(1.82+3.71*fres+1.67*smoothstep(16.,24.,p.z))))*exposure;
  float gloss=max(0.,dot(ns,normalize(view+lamp)));
  float oil=(.37+.81*skin1.g)*(.44+1.05*skin2.g)*(.62+.73*grain1.r);
  vec3 high=vec3(1.,.944,.866)*oil*(.064*pow(gloss,11.)+.53*pow(gloss,43.+47.*tissue.g));
  skin+=high*min(1.,key*3.)+.088*vec3(1.,.8,.6)*fres*ao;
  skin+=vec3(1.,.97,.96)*fill*.187*oil*pow(max(0.,dot(ns,normalize(view+soft))),21.);
  float gate=1.-smoothstep(-2.65,.85,p.z+max(0.,length(p.xy)-5.)*5.);
  skin=mix(skin,vec3(.094,.049,.038)*(.67+.51*tissue.r),gate);
  // A short swept-back hairline hugs the skull, behind the free fold.
  float x=p.x,y=p.y;
  float rear=1.-smoothstep(-10.,3.,x);
  skin*=1.-.43*rear*(1.-smoothstep(3.,11.,p.z))*smoothstep(-43.,-8.,y);
  skin*=.92+.14*smoothstep(-7.,38.,y+.27*x);

  float border=-28.+.37*(y-23.)+35.*smoothstep(14.,46.,y)+.7*tissue.g;
  float line=x-border;
  float direction=x-.27*y-.009*y*y+1.6*sin(.081*y+x*.06);
  direction+=.69*sin(.38*direction+.031*y)+.21*cos(direction*.97-y*.061);
  vec4 wisps=field(vec2(direction*4.,y*.055));
  vec4 locks=field(vec2(direction*.64,y*.039));
  float hair=(1.-smoothstep(-3.,3.,line+2.7*wisps.g+3.8*locks.g))*(1.-smoothstep(14.8,16.7,p.z));
  float shaft=pow(.23*locks.r+.77*wisps.g,2.6)*(.79+.28*locks.b);
  float sheen=bell((y-24.+.76*x+5.*locks.a)/8.);
  vec3 brown=vec3(.062,.038,.032)+vec3(.28,.194,.137)*shaft*mix(.5,1.22,locks.a)*(1.+sheen*.8);
  skin=mix(skin,brown,hair);
  skin*=1.-.73*smoothstep(21.,59.,-x);
  skin=mix(skin,vec3(15.,9.,8.)/255.,smoothstep(49.,78.,length(p.xy)));
  // The grazing light at the end follows the actual free edge of
  // the scan. Let the cheek, hair and most of the concha fall away.
  float edgeLight=pow(1.-clamp(dot(n,view),0.,1.),2.46);
  float freeEdge=smoothstep(4.3,14.,p.z)*(1.-smoothstep(-4.,11.,x));
  float facing=clamp(.47+.52*dot(n,normalize(vec3(-.76,.74,-.28))),0.,1.);
  float lobe=(1.-smoothstep(-24.,-12.,p.y))*max(-n.y,0.);
  float halo=(.023+1.4*edgeLight)*(.384+.616*facing)*(.38+.73*ao);
  vec3 last=vec3(1.,.646,.358)*freeEdge*(halo+.634*through+.19*lobe);
  last+=vec3(.48,.162,.057)*freeEdge*(key+.126*facing*facing);
  last+=vec3(.61,.194,.057)*smoothstep(5.,14.,p.z)*(.79*edgeLight+.055*key)
       *smoothstep(-16.,-4.,p.x)*(1.-smoothstep(.0,10.,p.x));
  last*=(1.-smoothstep(36.,40.,p.y))*(1.-hair);
  gl_FragColor=vec4(mix(max(skin,vec3(.024,.012,.012)),last,dusk),1.);
}
`

export function threads(f: Fibres, uniforms: Uniforms) {
  return new Mesh(
    f.geometry(),
    material(
      uniforms,
      /* glsl */ `
    attribute vec4 tangentWidth, tint;
    varying vec4 vTint;
    void main() {
      vec3 across=normalize(cross(cameraPosition-position,tangentWidth.xyz));
      vTint=tint;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position+across*tangentWidth.w,1.);
    }`,
      /* glsl */ `
    varying vec4 vTint;
    uniform float dusk;
    void main(){ gl_FragColor=vec4(vTint.rgb,vTint.a*(1.-dusk)); }`,
      { transparent: true, side: DoubleSide, depthWrite: false, forceSinglePass: true },
    ),
  )
}

function hair(ear: BufferGeometry, uniforms: Uniforms) {
  const f = new Fibres(),
    dice = random(189)
  // Vellus hairs growing from the actual mesh. Each is slightly bent.
  for (let j = 0; j < ear.attributes.position.count; j++) {
    const p = new Vector3().fromBufferAttribute(ear.attributes.position, j)
    if (p.z < 10 || dice() > 0.42) continue
    const n = new Vector3().fromBufferAttribute(ear.attributes.normal, j)
    if (Math.abs(n.z - 0.21 * n.x) > 0.33) continue
    const l = 0.22 + dice() ** 3 * 0.65
    const tip = p.clone().addScaledVector(n, l * 0.55)
    tip.x -= 0.3 * l
    tip.y -= l * 0.72
    const tint = ear.attributes.illumination.getY(j) + ear.attributes.illumination.getZ(j)
    f.add(
      [
        p,
        p
          .clone()
          .lerp(tip, 0.5)
          .addScaledVector(n, l * 0.19),
        tip,
      ],
      0.024,
      [0.98, 0.8, 0.61],
      (0.22 + tint) * 0.73,
    )
  }

  // A handful of separate wisps over the temple. Each follows the head, then lifts off at the tip.
  for (let lock = 0; lock < 11; lock++) {
    const x0 = 17 + 2.45 * lock,
      extent = 22 + dice() * 11,
      lean = 0.78 + dice() * 0.66
    for (let i = 0; i < 21; i++) {
      const x = x0 + 2.6 * dice(),
        l = extent + 11 * (dice() - 0.5),
        bend = 2.44 * dice(),
        lift = dice() * 1.5
      const points = Array.from({ length: 19 }, (_, j) => {
        const t = j / 18,
          y = 58 - l * t
        const u = x - lean * l * t - (6.64 + bend) * Math.sin(2.74 * t) + 0.28 * Math.sin(7 * t + lock)
        return new Vector3(u, y, 15 + lift - 0.0019 * (u + 10) ** 2 - 0.016 * Math.max(0, 44 - y) ** 2)
      })
      const b = dice() ** 3
      f.add(
        points,
        0.027 + 0.036 * dice(),
        [0.071 + 0.245 * b, 0.041 + 0.168 * b, 0.024 + 0.128 * b],
        0.53 + 0.38 * dice(),
      )
    }
  }
  return threads(f, uniforms)
}

export async function makeOuter(uniforms: Uniforms) {
  const [ear] = await scan(url, 128),
    group = new Group()
  group.add(new Mesh(ear, material(uniforms, skinVertex, skinFragment)), hair(ear, uniforms))
  return group
}
