import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, Vector3 } from 'three'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import { Fibres, material, random, type Uniforms } from './surface'
import url from './art/pinna.bin?url'

/** Inverse of scripts/ear/pinna.mjs. One mesh all the way from the cheek to the meatus. */
async function pinna() {
  const source = await (await fetch(url)).arrayBuffer()
  const bytes = new Uint8Array(source)
  const packed =
    bytes[0] === 31 && bytes[1] === 139
      ? await new Response(new Blob([source]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
      : source
  const [count, size, length] = new Uint32Array(packed, 0, 3)
  const raw = new Uint8Array(count * 12),
    mm = new Int16Array(raw.buffer),
    indices = new Uint32Array(size)
  await MeshoptDecoder.ready
  MeshoptDecoder.decodeVertexBuffer(raw, count, 12, new Uint8Array(packed, 12, length))
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(indices.buffer), size, 4, new Uint8Array(packed, 12 + length))
  const xyz = new Float32Array(3 * count),
    light = new Uint8Array(3 * count)
  for (let i = 0; i < count; i++)
    for (let k = 0; k < 3; k++) {
      xyz[3 * i + k] = mm[6 * i + k] / 128
      light[3 * i + k] = raw[12 * i + 8 + k]
    }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(xyz, 3))
  g.setAttribute('illumination', new BufferAttribute(light, 3, true))
  g.setIndex(new BufferAttribute(indices, 1))
  g.computeVertexNormals()
  return g
}

const skinVertex = /* glsl */ `
attribute vec3 illumination;
varying vec3 vP,vN,vLight;
void main() {
  vP=position;
  vN=normal;
  vLight=illumination;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`

const skinFragment = /* glsl */ `
varying vec3 vP,vN,vLight;
uniform float arrival;
void main(){
  vec3 p=vP, n=normalize(vN), view=normalize(cameraPosition-p);
  vec2 u=p.xy+vec2(.43,-.46)*p.z;
  vec2 other=p.xz+vec2(-.41,.72)*p.y;
  float axis=smoothstep(.08,.65,abs(dot(n,normalize(vec3(-.43,.46,1.)))));
  vec4 tissue=mix(field(.313*other),field(u*.34),axis);
  vec4 mottle=field(u*1.35+2.*tissue.rg);
  vec4 fine=mix(field(4.7*other),field(5.1*u+mottle.rg*.8),axis);
  vec4 micro=mix(field(12.*other),field(12.*u),axis);
  float pores=smoothstep(.69,.98,fine.r);
  float detail=smoothstep(.0,1.,.09/(length(fwidth(u))+.002));
  float lines=field(vec2(7.1*u.x+1.88*mottle.a,2.03*u.y)).a;
  float height=.016*mottle.b+.016*fine.g-.019*pores+.008*micro.r-.004*lines;
  vec3 ns=bump(p,n,height*detail);
  vec3 illum=clamp(vLight,0.,1.);
  float ao=illum.x, key=illum.y, edge=illum.z;
  vec3 lamp=normalize(vec3(.69,.76,.32)+vec3(.054,-.123,.18)*(1.-arrival));
  float wrap=pow(clamp(.54+.46*dot(n,lamp),0.,1.),2.);
  float fres=pow(clamp(1.-dot(n,view),0.,1.),3.);

  float pigmentation=(tissue.r-.5)*.12+(mottle.g-.5)*.08+(fine.b-.5)*.056;
  float scarlet=.25*mottle.r+.55*tissue.g+.20*fine.a;
  vec3 tone=mix(vec3(.974,.751,.56),vec3(.93,.495,.376),scarlet);
  float pit=1.-pores*.12*detail;
  float speck=pow(smoothstep(.76,.975,mottle.g*.41+fine.a*.59),2.);
  tone*=pit*(1.+pigmentation)*(1.-vec3(.25,.35,.29)*speck);
  float vessel=bell(46.*(.39-field(u*.5+mottle.gr*.09).a));
  tone*=1.-vec3(.014,.057,.048)*vessel*smoothstep(12.,20.,p.z);
  float exposure=1.-(1.-arrival)*.17*smoothstep(-30.,25.,p.y-.54*p.x);
  float light=clamp(.024+1.05*key*exposure+.09*wrap+.19*dot(ns-n,lamp),.006,1.2);
  vec3 skin=tone*sqrt(light)*pow(vec3(ao),vec3(1.32,1.57,1.84));
  skin+=vec3(.105,.052,.04)*ao*(1.-key);
  // The reddest light emerges through the back of the thin curl.
  float rim=smoothstep(7.,20.,p.z)*smoothstep(-5.,21.,p.y);
  skin+=vec3(.27,.049,.027)*rim*ao*(1.-key);
  skin+=vec3(.61,.38,.22)*sqrt(edge)*(.65+.5*detail*fine.g);
  float gloss=max(0.,dot(ns,normalize(view+lamp)));
  float oil=mix(.65,1.35,micro.g)*(.65+.7*fine.b);
  vec3 high=vec3(1.,.91,.83)*oil*(.058*pow(gloss,9.)+.185*pow(gloss,43.));
  skin+=high*min(1.,key*3.)+.22*vec3(1.,.77,.57)*fres*ao;
  skin*=mix(.29,1.,smoothstep(.5,8.,p.z)+.3*smoothstep(7.,18.,p.x));
  float gate=1.-smoothstep(-2.65,-.5,p.z+max(0.,length(p.xy)-5.)*5.);
  skin=mix(skin,vec3(.066,.029,.017)*(.56+.53*tissue.r),gate);
  // Behind the ear, soft hair and defocused strands catch the window.
  float hairline=-14.5+.6*p.y+13.*smoothstep(-6.,23.,p.y)+1.9*tissue.x;
  float hair=(1.-smoothstep(hairline-3.,hairline+1.,p.x))*(1.-smoothstep(1.2,4.3,p.z));
  float direction=p.x-p.y*.45-.002*p.y*p.y+1.7*sin(.088*p.y+p.x*.09);
  float strands=.22*field(vec2(direction,p.y*.15)).a+.78*field(vec2(direction*.28,p.y*.032)).b;
  skin=mix(skin,mix(vec3(.052,.028,.021),vec3(.136,.092,.063),strands*strands),hair);
  skin*=1.-.38*smoothstep(19.,64.,-p.x);
  skin=mix(skin,vec3(15.,9.,8.)/255.,smoothstep(61.,105.,length(p.xy)));
  gl_FragColor=vec4(max(skin,vec3(.024,.012,.012)),1.);
}`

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
    void main(){ gl_FragColor=vTint; }`,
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
    if (p.z < 2 || dice() > 0.33) continue
    const n = new Vector3().fromBufferAttribute(ear.attributes.normal, j)
    if (n.z < -0.4) continue
    const l = 0.2 + dice() ** 3 * 0.82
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
      0.026,
      [0.98, 0.8, 0.61],
      tint * 0.59,
    )
  }
  for (let i = 0; i < 1260; i++) {
    const x = -3 - dice() * 59,
      extent = 18 + 85 * dice(),
      wave = 1.5 + 4.8 * dice(),
      lean = 0.3 + 0.41 * dice()
    const phase = dice() * 6.28
    const points = []
    for (let j = 0; j <= 14; j++) {
      const s = j / 14,
        y = 90 - extent * 1.45 * s
      points.push(
        new Vector3(
          x + lean * y + 0.005 * y * y + wave * Math.sin(s * 7 + phase),
          y,
          1.8 + 2.3 * dice() * 0.03 - x * x * 0.002,
        ),
      )
    }
    if (points.some((p) => p.y < 15 && p.x > -9)) continue
    const b = dice() ** 3
    f.add(
      points,
      0.021 + 0.041 * dice(),
      [0.072 + 0.21 * b, 0.042 + 0.138 * b, 0.023 + 0.092 * b],
      0.21 + 0.37 * dice(),
    )
  }
  return threads(f, uniforms)
}

export async function makeOuter(uniforms: Uniforms) {
  const ear = await pinna(),
    group = new Group()
  group.add(new Mesh(ear, material(uniforms, skinVertex, skinFragment)), hair(ear, uniforms))
  return group
}
