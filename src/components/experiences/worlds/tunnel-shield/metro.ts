import * as T from 'three'
import { common, vertex, type Uniforms } from './finish'
import { part } from './drive'
import { TURN } from './cut'
import { repeat, type MeshSource } from './load'

export const railMeshes = ['cab', 'coach', 'railBay', 'track']
const fragment =
  common +
  `
uniform float lights,front,build;
void main(){
  vec3 s=(machineFrame*vec4(vWorld,1.)).xyz;
  vec3 N=normalize(mat3(machineFrame)*vNormal);
  vec3 V=normalize(mat3(machineFrame)*(cameraPosition-vWorld));
  int k=int(vKind+.5);
  float d=max(.0,-s.x);
  float bay=floor(d/3.6);
  float on=smoothstep(bay-.91,bay+.09, lights);
  float x=mod(s.x,3.6)-1.738;
  float l=abs(s.z);
  vec2 coord=abs(N.y)>.6?vLocal.xz:(abs(N.z)>.7?vLocal.xy:vLocal.zy);
  vec4 m=texture2D(grain,coord*.303);
  vec4 fine=texture2D(grain,coord*1.137);
  float tint=m.g-.5,dust=m.r-.5,stain=fine.g-.5;
  float shade=.245+.755*vColor.a;
  vec3 base=vColor.rgb;
  float metal=k==1?.685:k==3?.025:.268;
  vec3 n=bent(N,m.ba-.5,k==3?.46:.006);
  vec3 r=reflect(-V,n);
  float edge=pow(max(0.,1.-abs(dot(n,V))),3.);
  float farFade=exp(-max(0.,d-2.)*.024);
  vec3 tone=vec3(1.,.832,.617);
  vec3 lamp=vec3(.677,.799,.843);
  float lightOn=mix(.005,1.,on);
  float band=cos(x*.86)*.5+.5;
  vec3 L=normalize(vec3(-x,1.562-s.y,sign(s.z)*2.09-s.z));
  float fall=sat(dot(n,L));
  float distanceToLamp=length(vec3(x,1.56-s.y,1.953-l));
  float over=1./(.446+distanceToLamp*distanceToLamp);
  float spec=pow(sat(dot(n,normalize(V+L))),64.);
  float ahead=s.x-front;
  vec3 outCol;
  #ifdef CAR
    if(k==4) {
      outCol=vColor.rgb*(1.-.22*smoothstep(20.,52.,d));
    }else {
      float station=exp(-sq((x+.027)/.924));
      vec3 light=vec3(.194,.205,.232)*(.742+.281*N.y)+tone*(.137+.18*station);
      light+=lamp*(.164+.615*fall)*over;
      float reflected=exp(-sq((r.y-.536)/.102))+.689*exp(-sq((r.y+.41)/.056));
      float polish=smoothstep(.73,.99,cos(x*1.741+r.x*.813));
      float grazing=smoothstep(1.156,1.401,l)*smoothstep(.52,.99,abs(n.z));
      vec3 glint=lamp*(.251+.563*polish)*(.429*edge+.617*reflected)+spec*lamp*.71;
      base*=.981+.053*tint+.025*dust;
      if(k==12){
        float pane=smoothstep(.7,.997,cos((s.z+r.x*.34)*6.58));
        float tunnel=pow(.5+.5*cos(10.73*atan(r.z,r.y)+.628*r.y),5.);
        glint+=lamp*tunnel*exp(-sq((s.y-.967)/.421))*.367;
        base*=vec3(.715,.901,.991);
        if(l>1.45) {
          // Inset door glass reflects the same row of service lights as
          // the larger side windows. A lit interior remains visible below.
          float image=s.y+r.y*(.657/max(.09,abs(r.z)));
          float glow=exp(-sq((image-1.52)/.113));
          glint+=lamp*(.199+.337*polish)*glow;
          base+=vec3(.292,.232,.149)*smoothstep(.21,.734,s.y)*(.384+.616*pane);
        }
        light*=.913;
        glint=glint*(.51+.091*pane)+lamp*(.043+.126*pane)*(.44+.69*station);
      }
      outCol=sqrt(max(vec3(0.),base*base*light*shade*shade+glint*(.195+metal)));
      // Broken reflections of the passing bay lights on curved enamel
      // and the rubber-mounted door windows.
      float paneGlint=exp(-sq((s.y-.974+.177*sin(1.747*s.x+front*.253))/.066));
      float floorStripe=exp(-sq((s.y+.616-.077*sin(s.x*1.27))/.067));
      float vertical=exp(-sq((x+.648+.25*s.y)/.248));
      outCol+=grazing*lamp*(.267*paneGlint+.164*floorStripe+.135*vertical)*(.341+.659*polish);
      outCol*=.348+.765*smoothstep(-1.531,.091,s.y);
      outCol+=vec3(.986,.576,.209)*exp(-sq((s.y-1.014)/.231))*.076;
      outCol+=vec3(.43,.399,.346)*exp(-sq((s.y+.32)/.29)-sq((l-.99)/.34))*step(-.29,ahead);
    }
    outCol*=.63+.37*farFade;
  #else
    #ifdef TRACK
      if(d>build)discard;
    #endif
    if(k==4){
      outCol=vec3(1.,.923,.841)*on;
    } else {
      if(k==3){
        float form=rand(vec2(s.x*.091,.46));
        float wets=smoothstep(.155,.346,tint+.42*stain+.081*dust);
        float leak=smoothstep(.063,.137,texture2D(grain,coord*vec2(.531,.049)).g-.53+.126*tint);
        base*=.832+.35*tint+.214*dust+.132*(fine.r-.5)+form*.089-.251*wets-.174*leak;
        base*=vec3(.978,1.,1.02);
        float joint=abs(fract(s.x/1.2+.5)-.5);
        base*=.565+.451*smoothstep(.0,.044,joint);
      }
      vec3 ambient=vec3(.038,.045,.061)*(.81+.156*n.y);
      vec3 light=ambient+mix(lamp,tone,.38)*lightOn*(.091+.61*fall+1.02*over)*(.48+.51*band);
      float beam=exp(-sq((ahead-5.7)/8.69))*smoothstep(.0,3.,ahead);
      light*=1.-.534*smoothstep(-.721,1.794,-ahead)*step(-48.973,ahead)*sat(-n.y+.392);
      light+=vec3(1.,.953,.77)*beam*(.86+.71*sat(-n.x))*(1.-.678*smoothstep(-.168,.871,s.y));
      light+=tone*.299*max(0.,sin(d*.174+1.87))*on*sat(abs(n.z));
      float shaft=exp(-sq((s.y-1.578)/.353)-sq((l-2.142)/.442));
      vec3 highlights=lamp*(spec+.24*edge*over+.073*band)*metal*on;
      if(s.y< -1.62&&s.y> -1.826)highlights+=lamp*metal*(.24+.893*beam)*(.193+.786*band);
      outCol=sqrt(max(vec3(.0001),base*base*light*shade*shade+highlights));
      outCol+=tone*shaft*on*(.123+.295*band);
      if(s.y>1.85)outCol*=.588+.417*band;
    }
    outCol*=farFade;
    outCol+=lamp*.064*(1.-farFade)*on;
  #endif
  gl_FragColor=vec4(printColor(outCol),1.);
}`

/** A repeated 3.6 m service bay. The long view uses a lower detail liner in
 * the distance but keeps the lamp and rail spacing constant. */
export class Metro {
  group = new T.Group()
  private train = new T.Group()
  private segments: T.InstancedMesh
  private bays: T.InstancedMesh
  private track: T.InstancedMesh
  private u: Uniforms
  constructor(mesh: MeshSource, shared: Uniforms) {
    const u = (this.u = { ...shared, lights: { value: -1 }, front: { value: -90 }, build: { value: -1 } })
    const mat = (defines = {}) =>
      new T.ShaderMaterial({ defines, uniforms: u, vertexShader: vertex, fragmentShader: fragment, side: T.DoubleSide })
    const shell = mat(),
      car = mat({ CAR: 1 }),
      rail = mat({ TRACK: 1 })
    this.group.rotation.y = TURN
    const repeats = Array.from({ length: 23 }, (_, i) => new T.Matrix4().makeTranslation(-3.6 * i, 0, 0))
    const rings = Array.from({ length: 32 }, (_, i) =>
      new T.Matrix4()
        .makeRotationX(i % 2 ? Math.PI * 0.125 : 0)
        .scale(new T.Vector3(i < 12 ? 1 : 3, 1, 1))
        .setPosition(-Math.min(i, 12) * 1.2 - 3.6 * Math.max(0, i - 12), 0, 0),
    )
    this.segments = repeat(mesh('tunnel', shell).geometry, shell, rings)
    this.bays = repeat(mesh('railBay', shell).geometry, shell, repeats)
    this.track = repeat(mesh('track', rail).geometry, rail, repeats)
    for (const batch of [this.segments, this.bays, this.track]) batch.frustumCulled = false
    this.group.add(this.segments, this.bays, this.track)
    const cab = mesh('cab', car)
    const rear = new T.Mesh(cab.geometry, car)
    rear.rotation.y = Math.PI
    rear.position.x = -49.118
    this.train.add(
      cab,
      rear,
      repeat(
        mesh('coach', car).geometry,
        car,
        Array.from({ length: 3 }, (_, i) => new T.Matrix4().makeTranslation(-15.263 * i, 0, 0)),
      ),
    )
    // Seen from the walkway, the real handrails and straps sit behind a
    // tinted pane. Sample bay lights from the reflected ray at the wall.
    const window = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: u,
      vertexShader: `varying vec3 ray,p;
        uniform mat4 machineFrame;
        void main(){
          vec4 world=modelMatrix*instanceMatrix*vec4(position,1.);
          p=(machineFrame*world).xyz;
          ray=mat3(machineFrame)*(world.xyz-cameraPosition);
          gl_Position=projectionMatrix*viewMatrix*world;
        }`,
      fragmentShader: `varying vec3 ray,p;
        void main(){
          vec3 d=normalize(ray);
          float angle=max(.045,-d.z);
          vec2 image=p.xy+d.xy*(.703/angle);
          float band=abs(mod(image.x,3.6)-1.738);
          float far=1.-smoothstep(12.,52.,-p.x);
          float fall=exp(-pow(abs(image.y-1.56)/.12,2.));
          float light=fall*(1.-smoothstep(.436,.819,band));
          float frame=exp(-pow(band/.114,2.));
          float graz=pow(1.-min(1.,angle),3.);
          vec3 tint=vec3(.057,.113,.134)+vec3(.151,.17,.192)*(.354+graz);
          tint+=vec3(.961,.934,.866)*(.053*frame+light+.187*fall)*far;
          gl_FragColor=vec4(tint,.32+.45*graz+.123*light);
        }`,
    })
    const panes = repeat(
      new T.PlaneGeometry(14.81, 1.16),
      window,
      Array.from({ length: 3 }, (_, i) => new T.Matrix4().makeTranslation(-9.315 - 15.263 * i, 0.598, 1.366)),
    )
    this.train.add(panes)
    const glow = new T.ShaderMaterial({
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      uniforms: u,
      vertexShader: `varying vec2 v;
        void main(){
          v=uv;
          vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);
          float k=clamp(-p.z*.108,1.47,3.18);
          gl_Position=projectionMatrix*(p+vec4(position.xy*k,0.,0.));
        }`,
      fragmentShader: `varying vec2 v;
        void main(){
          vec2 p=v-.5;
          float w=exp(-dot(p,p)*22.)*.484+exp(-dot(p,p)*316.)*.98;
          w+=exp(-p.x*p.x*12.-p.y*p.y*787.)*.229;
          w*=.933;
          gl_FragColor=vec4(1.,.871,.674,w);
        }`,
    })
    for (const z of [-0.963, 0.963]) {
      const g = new T.Mesh(new T.PlaneGeometry(1.759, 1.442), glow)
      g.position.set(0.657, -0.301, z)
      this.train.add(g)
    }
    this.group.add(this.train)
  }
  update(t: number) {
    // No need to draw distant rings before the lamps reach them or
    // after the camera has tilted up to the crown.
    const near = t < 5.881 || t > 13.119
    this.segments.count = near ? 16 : 32
    this.bays.count = near ? 8 : 23
    this.track.visible = !near && t >= 6.29
    this.u.lights.value = part(t, 5.129, 7.803) * 25
    this.u.build.value = -0.27 + part(t, 6.292, 8.01) * 86
    const x = (t - 10.961) * 23.32
    this.u.front.value = this.train.position.x = x
    this.train.visible = x > -81 && x < 50
  }
}
