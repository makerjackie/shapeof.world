import * as T from 'three'
import { turn, type Screen } from './shot'
import { TURN } from './cut'
import { common, vertex, type Uniforms } from './finish'
import { repeat, type MeshSource } from './load'
import { mix, part, sequence, bounds, centerAngle, shoe } from './drive'
import { shield } from './model'

export const liningMeshes = ['standard', 'left', 'right', 'key', 'outer', 'tail', 'turntable', 'grip', 'boom', 'tunnel']

const fragment =
  common +
  `
uniform mat4 liningFrame;
uniform float angle,span,grout,fit,locked,advance;
uniform vec3 block;
void main(){
  vec3 s=(liningFrame*vec4(vWorld,1.)).xyz;
  vec3 V=normalize(cameraPosition-vWorld);
  vec3 n=normalize(mat3(liningFrame)*vNormal);
  vec3 eye=normalize(mat3(liningFrame)*V);
  float radius=length(s.yz), az=atan(s.z,s.y);
  float dist=acos(clamp(cos(az-angle),-1.,1.));
  float focus=1.-smoothstep(span-.017,span+.019,dist);
  #ifdef REMOVE
    // As the shield advances, slice away what has passed the cut plane.
    if(s.x>2.837-3.784*advance)discard;
  #endif
  vec2 uv=abs(n.x)>.79 ? vLocal.zy : abs(n.z)>.61?vLocal.xy:vLocal.xz;
  vec4 fine=texture2D(grain,uv*.78);
  vec4 grit=texture2D(grain,uv*.217+fine.ba*.008);
  float cloud=grit.g-.5, fleck=grit.r-.5, dust=fine.r-.5;
  float occl=.173+.847*vColor.a;
  vec3 base=vColor.rgb;
  int k=int(vKind+.5);
  float metal=k==1?.786:k==2?.246:.025;
  float wet=0.;
  #ifdef MORTAR
    float front=acos(clamp(-s.y/radius,-1.,1.))/3.14159;
    float h=grout*1.092-front-.052*(fine.g-.5)-.051*cloud-.017*fleck-.008*sin(36.*az);
    h-=.029*sq((radius-3.304)*4.55);
    if(h<0.)discard;
    base=vec3(.61,.632,.589)*(.96+cloud*.37+.241*dust+.197*fleck);
    base+=vec3(.36,.263,.141)*(1.-smoothstep(.0,.062,h));
    wet=.79;
    n=bent(n,grit.ba+fine.ba-1.,1.17);
  #else
    if(k==4){gl_FragColor=vec4(1.,.912,.681,1.);return;}
    if(k==3){
      float lines=rand(vec2(uv.y*.073,.274));
      float pores=1.-smoothstep(.054,.133,grit.r+.216*cloud+.2*fine.g);
      base*=.927+.23*cloud+.249*fleck+.129*dust+.113*lines-.273*pores;
      n=bent(n,fine.ba-.5,.433);
    }else if(k==5){
      base*=.714+1.273*cloud+.69*fleck+.515*dust;
      n=bent(n,grit.ba+fine.ba-1.,1.783);
      wet=.21;
    }else if(k==1||k==2){
      float rust=smoothstep(.51,.89,cloud+fine.g+.21*dust);
      base*=.949+.268*fleck+.217*dust;
      base=mix(base,vec3(.286,.175,.102),rust*.54);
      n=bent(n,fine.ba-.5,.257);
    }
  #endif
  vec3 D=vec3(3.74,3.6,.848)-s;
  vec3 L=normalize(D);
  float ndl=max(0.,dot(n,L));
  float edge=pow(1.-sat(dot(n,eye)),3.);
  float spot=exp(-sq((radius-3.1)*.742))*(.46+.54*cos(8.*az));
  vec3 light=vec3(.17,.216,.259)*(.794+.32*n.y);
  light+=vec3(1.,.739,.472)*(.36+2.03*ndl)*36./(18.+dot(D,D));
  light+=vec3(.918,.646,.393)*max(0.,spot)*(.154+.37*ndl);
  light+=vec3(.519,.336,.215)*max(0.,-dot(n,normalize(vec3(-.26,.7,.8))));
  float fade=exp(-.176*max(0.,-s.x-.42));
  if(s.x<-.61) {
    float seam=fract((-s.x-.606)/1.2);
    fade*=.56+.44*smoothstep(.012,.065,min(seam,1.-seam));
    light*=.749;
    light+=vec3(.875,.552,.249)*exp(-sq((s.y-1.739)/.72))*step(.57,fract(s.x/3.6));
  }
  vec3 R=reflect(-eye,n);
  float streak=exp(-sq((R.y-.613)/.089))+.78*exp(-sq((R.x-.391)/.073));
  float hot=pow(sat(dot(n,normalize(L+eye))),41.);
  vec3 spec=vec3(.93,.939,.954)*(streak*.34+hot*.93+.013+.39*edge)*(metal+.073+wet);

  vec3 col=(base*base*light+spec)*fade*occl*occl;
  if(radius>3.536)col*=.151+.709*exp(-sq((radius-3.537)*.844));
  if(s.x<-.587&&radius>2.684) col*=.177+.496*(1.-locked);
  float shade=exp(-dot2((s.yz-block.yz)*vec2(.68,.83)));
  if(s.x<block.x-.36)col*=1.-.77*shade;
  // Work light grazes the receiving face, out of the way of the fingers.
  float receiver=step(2.728,radius)*(1.-smoothstep(3.026,3.168,radius));
  float shoot=exp(-sq((s.x+.6)*2.763));
  float seat=focus*receiver*shoot*(1.-locked);
  col+=seat*vec3(.742,.325,.058)*(.914+.239*cloud)*(1.-fit);
  // Raking light catches the seat on both sides of the block.
  col+=focus*vec3(.648,.241,.029)*exp(-sq((radius-3.183)*16.41))*(1.-locked);
  if(s.x<-.651&&radius>2.784)col*=.374;
  #ifdef HELD
    col=col*vec3(1.22,.957,.562)+base*vec3(.269,.121,.027);
    col+=vec3(.147,.079,.018)*edge;
  #endif
  #ifdef MORTAR
    float meniscus=1.-smoothstep(.006,.034,h);
    float ripple=smoothstep(.241,.329,grit.g-.5+dust*.163);
    float bank=(radius-3.098)/.427;
    col=base*base*vec3(.84,.927,.957)*(.561+.58*sin(3.14159*bank));
    col+=vec3(.247,.213,.164)*ripple+vec3(.464,.269,.073)*meniscus;
    col+=vec3(.391,.406,.386)*pow(sat(dot(n,normalize(L+eye))),18.);
    col*=.564+.456*smoothstep(.02,.24,min(bank,1.-bank));
  #endif
  gl_FragColor=vec4(printColor(sqrt(max(col,vec3(0.)))),1.);
}`

function groutBand() {
  const geo = new T.RingGeometry(3.099, 3.523, 208, 9).rotateY(Math.PI / 2)
  const n = geo.attributes.position.count
  geo.setAttribute('finish', new T.BufferAttribute(new Uint8Array(n * 4).fill(255), 4, true))
  geo.setAttribute('kind', new T.BufferAttribute(new Uint8Array(n).fill(5), 1))
  return geo
}
const center = shoe + shield.width * 0.5
const radial = (x: number, r: number, phi: number) => new T.Vector3(x, r * Math.cos(phi), r * Math.sin(phi))
function station(index: number, u: number) {
  const a = centerAngle(index)
  if (index === 0) return { x: 1.896 * (1 - u), angle: a, r: 0 }
  const angle = a + (index === 3 ? -0.26 : index < 3 ? 0.351 : -0.351) * (1 - part(u, 0, 0.767))
  const r = -1.152 * (1 - u * 0.63 - 0.37 * part(u, 0.123, 1))
  const x = (1 - part(u, 0.373, 0.992)) * 0.977
  return { x, angle, r }
}

export class Lining {
  group = new T.Group()
  private carrier = new T.Group()
  private arm = new T.Group()
  private grip: T.Mesh
  private pieces: T.Mesh[]
  private steel: T.Material
  private held: T.Material
  private grout: T.Mesh
  private tail: T.Mesh
  private bolts: T.InstancedMesh
  private current = 3
  private u: Uniforms
  constructor(mesh: MeshSource, shared: Uniforms) {
    const u = (this.u = {
      ...shared,
      liningFrame: { value: new T.Matrix4() },
      angle: { value: 0 },
      span: { value: 0 },
      fit: { value: 0 },
      locked: { value: 0 },
      advance: { value: 0 },
      grout: { value: 0 },
      block: { value: new T.Vector3() },
    })
    const mat = (defines = {}) =>
      new T.ShaderMaterial({ uniforms: u, defines, vertexShader: vertex, fragmentShader: fragment, side: T.DoubleSide })
    this.group.rotation.y = TURN
    this.group.position.copy(turn(center, 0, 0))
    this.group.updateMatrixWorld()
    u.liningFrame.value.copy(this.group.matrixWorld).invert()
    const m = (this.steel = mat())
    this.held = mat({ HELD: 1 })
    const parts = ['key', 'right', 'standard', 'standard', 'standard', 'left']
    this.pieces = parts.map((k) => mesh(k, m))
    // Prepare the lit moving segment as well as the completed wall.
    this.pieces[sequence[0]].material = this.held
    const tunnel = repeat(
      mesh('tunnel', m).geometry,
      m,
      Array.from({ length: 14 }, (_, i) =>
        new T.Matrix4().makeRotationX(i % 2 ? 0 : Math.PI / 8).setPosition(-0.6 - i * 1.2, 0, 0),
      ),
    )
    this.grout = new T.Mesh(groutBand(), mat({ MORTAR: 1 }))
    this.grout.position.x = 0.597
    const moving = mat({ REMOVE: 1 })
    this.tail = mesh('tail', moving)
    this.grip = mesh('grip', moving)
    const housing = mesh('turntable', moving)
    housing.position.x = -0.338
    this.arm.add(mesh('boom', moving), this.grip)
    this.carrier.add(this.arm, housing)
    const boltGeo = new T.CylinderGeometry(0.039, 0.039, 0.082, 6).rotateZ(Math.PI / 2)
    const count = boltGeo.attributes.position.count
    boltGeo.setAttribute('kind', new T.BufferAttribute(new Uint8Array(count).fill(1), 1))
    boltGeo.setAttribute('finish', new T.BufferAttribute(new Uint8Array(count * 4).fill(217), 4, true))
    this.bolts = new T.InstancedMesh(boltGeo, m, 16)
    let id = 0
    for (let i = 0; i < 6; i++) {
      const { start, end } = bounds(i, 0.597)
      const n = i === 0 ? 1 : 3
      for (let k = 0; k < n; k++) {
        const a = start + ((end - start) * (k + 0.5)) / n
        this.bolts.setMatrixAt(id++, new T.Matrix4().makeTranslation(0, 2.899 * Math.cos(a), 2.899 * Math.sin(a)))
      }
    }
    this.group.add(mesh('outer', m), this.tail, tunnel, ...this.pieces, this.carrier, this.grout, this.bolts)
  }
  anchors(screen: Screen) {
    const at = (u: number) => {
      const { x, angle, r } = station(this.current, u)
      return screen(this.group.localToWorld(radial(x + 0.586, 2.909 + r, angle)))
    }
    return [at(0), at(1)] as const
  }
  update(t: number, pickup: number) {
    const step = Math.min(5, Math.floor(t)),
      closed = t >= 6
    const fraction = Math.min(1, t - step),
      active = (this.current = sequence[step])
    const local = station(active, fraction)
    const { angle, x, r } = local
    const swing = part(pickup, 0.157, 0.82)
    const last = centerAngle(sequence[Math.max(0, step - 1)])
    const arc = Math.atan2(Math.sin(angle - last), Math.cos(angle - last))
    const reach = part(pickup, 0.029, 0.85)
    const lift = active === 0 ? -0.984 * (1 - part(pickup, 0.714, 1)) : 0
    this.u.angle.value = centerAngle(active)
    this.u.span.value = (bounds(active).end - bounds(active).start) * 0.5
    this.u.fit.value = fraction
    this.u.advance.value = part(t, 6.064, 6.278)
    this.u.grout.value = part(t, 6.227, 6.987)
    this.u.locked.value = closed ? 1 : 0
    this.u.block.value.copy(radial(x, 2.93 + r, angle))
    sequence.forEach((index, slot) => {
      const piece = this.pieces[index]
      const moving = slot === step && !closed
      piece.visible = slot <= step
      piece.rotation.x = moving ? angle : centerAngle(index)
      piece.position.copy(moving ? radial(x - 6.438 * (1 - reach), r + lift, angle) : new T.Vector3())
      piece.material = moving ? this.held : this.steel
    })
    this.carrier.position.x = x * reach - 0.081 + 0.91 * part(t, 6.047, 6.326)
    this.tail.position.x = 1.2 * this.u.advance.value
    this.tail.visible = this.carrier.visible = t < 6.278
    this.arm.rotation.x = last + arc * swing
    const take = mix(-1.117, r + lift, part(pickup, 0.764, 1))
    this.grip.position.y = 2.736 + take * part(pickup, 0, 0.369) - 0.49 * part(t, 6, 6.163)
    this.grout.visible = t > 6.227
    this.bolts.visible = closed
    this.bolts.position.x = 0.721 - 0.092 * part(t, 6, 6.098)
  }
}
