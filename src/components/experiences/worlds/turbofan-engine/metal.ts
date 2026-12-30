import * as T from 'three'
import { AXIS } from './airway'
import { exposure, turnsPerExposure } from './exposure'
import { Finish } from './geometry'
import { shared, sweep, type Lighting } from './light'

const vertex = /* glsl */ `
  attribute vec4 paint;
  attribute vec3 props;
  uniform bool mirror;
  varying vec3 wp, norm, local, surf;
  varying vec4 tint;
  varying vec2 st;
  void main() {
    mat4 m=modelMatrix;
    #ifdef USE_INSTANCING
      m=m*instanceMatrix;
    #endif
    local=position;
    wp=(m*vec4(position,1.)).xyz;
    norm=normalize(mat3(m)*normal);
    tint=paint;
    surf=props;
    #ifdef USE_INSTANCING
      float variant=sin(1.326*float(gl_InstanceID)+.51);
      tint.a+=variant*.018;
      surf.z*=1.+.065*variant;
    #endif
    st=uv;
    vec3 p=wp;
    if(mirror)p.y=${-2 * AXIS}-p.y;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }
`

const fragment =
	shared +
	exposure +
	/* glsl */ `
  varying vec3 wp, norm, local, surf;
  varying vec4 tint;
  varying vec2 st;
  // A tapered, hand-painted witness spiral on the rotating spinner.
  float spiral(vec2 p){
    float r=length(p);
    float angle=atan(p.y,p.x);
    float f=fract((angle+1.4)/TAU - r*4.4+.5)-.5;
    float strip=abs(f)*min(.227,TAU*r);
    float width=.038-.021*r/.281;
    float aa=max(.001,.58*fwidth(r));
    float a=1.-smoothstep(width-aa,width+aa,strip);
    if(air>.02){
      float halfWidth=clamp(width/max(.001,min(.227,TAU*r)),0.,.5);
      float avg=swept(f+halfWidth,vec3(halfWidth*2.),air*${turnsPerExposure}).x;
      a=mix(a,avg,smoothstep(.02,.081,air));
    }
    float end=length(p-vec2(cos(.27*4.4*TAU-1.4),sin(.27*4.4*TAU-1.4))*.27);
    return max(max(a*(1.-smoothstep(.266,.274,r)),1.-smoothstep(.032-aa,.032+aa,r)),(1.-smoothstep(.016-aa,.016+aa,end))*(1.-smoothstep(.02,.081,air)));
  }
  float fasteners(vec2 p, float period, float size) {
    float visible=1.-smoothstep(size*1.4,size*4.,fwidth(p.y));
    vec2 d=vec2(p.x,mod(p.y+period*.5,period)-period*.5);
    float r=length(d);
    return (1.-smoothstep(size*.41,size*1.17,r))*(.6+.4*d.y/size)*visible;
  }
  float perforation(vec2 p, float r) {
    float vis=1.-smoothstep(.42,.95,max(fwidth(p.x),fwidth(p.y)));
    p.x+=mod(floor(p.y),2.)*.5;
    return (1.-smoothstep(r-.06,r+.065,length(fract(p)-.5)))*vis;
  }
  void main(){
    ${sweep}
    // Leave the turned hubs and the split casing in register.
    if(focus-fire-blade>.226&&wp.x>1.23&&wp.x<3.40&&length(wp.yz)<.778)discard;
    if(wake<=0.&&fire+blade>.065&&wp.x>3.30&&wp.z>-.5&&wp.x+wp.z+wp.y*.23<3.3+(fire+blade)*16.)discard;
    vec3 N=normalize(norm), eye=cameraPosition;
    if(mirror)eye.y=-2.*axisY-eye.y;
    vec3 V=normalize(eye-wp);
    if(dot(N,V)<0.)N=-N;
    vec3 albedo=tint.rgb;
    float rough=tint.a, metal=surf.x, occ=surf.z;
    int id=int(surf.y+.5);
    float r=length(wp.yz), ang=atan(wp.z,wp.y), x=wp.x;
    vec2 coords=vec2(x+wp.z*.35,wp.y+wp.z*.44);
    vec3 mill=noise3(coords*vec2(13.,312.));
    vec3 detail=noise3(coords*88.);
    vec3 smudge=noise3(coords*6.6);
    float key=1.,edge=0.;
    vec3 self=vec3(0.);
    #ifdef OPENING
      if(id==${Finish.carbon}){
        // The titanium erosion shield follows the *curved* leading edge,
        // with a fine bright bevel before the dark woven body.
        float u=st.x, s=st.y;
        float seam=.058+.024*s+.012*bell((s-.086)/.22);
        float aa=max(.002,fwidth(u)*.59);
        float cap=1.-smoothstep(seam-aa,seam+aa,u);
        float hair=line(u-seam-.005,.0024);
        vec2 weave=vec2(u*.54+s*.94,s*1.13-u*.41)*102.;
        float vis=1.-smoothstep(.44,1.3,fwidth(weave.y));
        float cloth=sin(weave.x*PI)*sin(weave.y*PI)*vis;
        float wear=noise(vec2(s*144.,u*17.))*.054;
        float gloss=noise(vec2(s*9.,u*48.))*.049+.43*(rough-.35);
        float polish=noise(vec2(s*56.,u*8.));
        albedo=mix(albedo*(1.+.11*cloth+wear+gloss),vec3(.39,.409,.414)*(1.+.20*polish),cap);
        albedo*=1.-.62*hair;
        metal=mix(.37,.9,cap);
        rough=mix(.40+gloss,.317+wear,cap);
        edge=cap;
        occ*=mix(.11,.91,smoothstep(.015,.48,s))*(1.-.72*smoothstep(.89,1.,s));
        occ*=1.-.93*smoothstep(.068,.808,u);
        key*=(1.-smoothstep(.05,.56,u))*(.38+cap*.21);
        float arc=bell((u-.044)/.025);
        self+=vec3(.041,.045,.052)*cap*(.19+arc)*(1.+.09*polish+.57*sat(-wp.z+.14));
        self+=vec3(.012,.012,.013)*bell((u-.142)/.236)*(1.+.093*cloth+.154*polish);
        self+=vec3(.013,.016,.018)*bell((u-.24)/.178)*(.20+.73*sat(-wp.y*.75+.53));
        self*=smoothstep(0.,.08,s);
        N=normalize(N+vec3(mill.x,mill.y,detail.z)*(.006+.011*cap));
      } else if(id==${Finish.spinner}){
        float mark=spiral(local.yz);
        albedo=mix(albedo,vec3(.76,.75,.68),mark*(1.-.52*smoothstep(.1,.82,air)));
        metal*=1.-mark;
        rough=.322+.036*smudge.x;
        key*=.65;
        occ*=1.-.54*smoothstep(.33,.44,r);
      } else if(id==${Finish.paint}) {
        float panel=abs(sin(ang*2.+.16))*r;
        float bead=line(panel,.0032);
        float join=min(min(abs(x+.407),abs(x-.68)),min(abs(x-1.894),abs(x-3.147)));
        float screw=fasteners(vec2(join-.032,ang*1.86),.098,.0084);
        float trace=line(join,.0028);
        vec2 door=abs(vec2(x-1.45,(abs(ang)-1.68)*r))-vec2(.17,.135);
        float box=length(max(door,0.))+min(max(door.x,door.y),0.)-.028;
        albedo*=1.-.45*bead-.62*trace-.71*screw-.54*line(box,.003);
        rough+=.068*noise(coords*1.89)+detail.r*.038+.039*bead;
        float grime=bell(join/.049)*(.49+.34*smudge.g);
        occ*=(1.-.23*grime)*(1.+.029*smudge.b+.03*detail.b);
        key*=.89;
        N=normalize(N+mill*.004+detail*.005+smudge*.003);
      } else if(id==${Finish.lip}) {
        // Unroll the curved lip for circumferential brush marks.
        vec2 drum=vec2(ang*1.73,atan(r-1.724,x+.537)*.156);
        float turn=noise(drum*vec2(5.,234.));
        float oil=noise(drum*vec2(2.7,39.));
        float joint=line(r*sin(ang*2.+.146),.004);
        float joint2=line(x+.483,.0028);
        float screw=fasteners(vec2(x+.449,ang*1.73),.068,.0082);
        float alloy=1.+.28*turn+.117*oil+.045*detail.r-.68*joint-.51*joint2-.69*screw;
        albedo*=alloy;
        vec3 tangent=vec3(0.,cos(ang),sin(ang));
        vec3 brush=tangent*N.x-vec3(dot(N,tangent),0.,0.);
        N=normalize(N+brush*(turn*.043+.012*oil)+detail*.006);
        rough+=.066*oil+.088*turn+.022*detail.z;
        key*=.69;
        occ*=1.-.27*bell((r-1.694)/.046);
        if(x>1.)occ*=.56;
      } else if(id==${Finish.liner}) {
        vec2 lining=vec2(x,ang*r);
        float holes=perforation(lining*98.,.291);
        float panel=line(sin(ang*8.),.014);
        float bolts=fasteners(vec2(x+.361,ang*r),.091,.009);
        float ring=line(x+.309,.003);
        occ*=1.-.45*holes-.38*panel-.73*bolts-.32*ring;
        occ*=mix(.53,.94,smoothstep(.25,1.,-x+.52));
        albedo*=.97+.14*detail.g;
        key*=.45;
        rough+=.042*smudge.b;
        occ*=1.-.75*smoothstep(-.36,1.25,x);
      } else if(id==${Finish.nickel}) {
        float oxide=sin(x*19.+smudge.g*.92+ang*1.2);
        vec3 patina=mix(vec3(.54,.675,.89),vec3(1.22,.83,.56),smoothstep(-.92,.73,oxide));
        albedo*=mix(vec3(1.),patina,.67)*(.97+.1*mill.y);
        rough+=.066*smudge.x+.05*oxide;
        if(x>4.08){
          // Exhaust plug and hot duct are dull from use. The colour of
          // the metal changes most at its joins and fades towards the tip.
          float plug=1.-smoothstep(.49,.68,r);
          float soot=bell((x-5.47)/.66);
          float weld=line(x-6.15,.0035)+line(x-6.78,.003);
          float radialJoint=line(sin(ang*9.)*r,.0027)*(1.-plug);
          float rivet=fasteners(vec2(x-6.102,ang*.445),.082,.0068);
          float weldBurn=bell((x-5.62)/.068)+bell((x-6.126)/.039);
          vec3 silver=vec3(.221,.239,.254)*(.95+.22*mill.r+.18*smudge.z);
          silver*=mix(vec3(1.),vec3(.54,.53,.79),soot*.59+weldBurn*.35);
          silver*=1.-.36*weld-.41*radialJoint-.82*rivet;
          albedo=mix(albedo,silver,.71+.27*plug);
          rough=.463+.08*smudge.x+.044*detail.y-.148*weld;
          key*=.61;
          occ*=.86-.32*soot;
        }
      } else if(id==${Finish.compressor}||id==${Finish.turbine}||id==${Finish.hotBlade}||id==${Finish.strut}) {
        float s=st.y;
        occ*=(.4+.6*sqrt(max(0.,4.*s*(1.-s))))*(1.-.59*smoothstep(.14,1.,st.x));
        if(id==${Finish.hotBlade}){
          float holes=perforation(vec2(st.x*7.,s*24.),.22);
          albedo*=1.-.78*holes*(1.-smoothstep(.35,.43,st.x));
        }
        if(id==${Finish.strut})occ*=.33;
      }
    #endif
    #ifdef SECTION
      if(id==${Finish.cut}){
        albedo*=1.+.11*smudge.b+.093*detail.r;
        N=normalize(N+vec3(detail.xy*.088,0.));
        self=albedo*.31;
        occ*=.86+.21*smudge.z+.16*detail.r;
      } else if(id==${Finish.turned}){
        float sheen=smoothstep(.55,1.,sin(abs(wp.y)*143.+.6));
        albedo*=vec3(.91,.98,1.03);
        self+=vec3(.24,.24,.227)*sheen;
      } else {
        float marks=noise(vec2(x*17.,r*211.));
        float recess=smoothstep(.0,.017,wp.z);
        occ*=(.58+.36*recess+.13*smudge.z+.22*marks)*(.84+.16*sat(2.4*abs(wp.y)));
        float h=bell((r-.247)/.016)+.44*bell((r-.306)/.072);
        self+=albedo*h*.26;
        N=normalize(N+vec3(marks*.095,mill.y*.15,0.));
      }
      rough+=.108*mill.x;
    #endif
    #ifdef FIXTURE
      if(wp.y< -axisY-.002)discard;
      float floorAO=.18+.77*smoothstep(.005,.51,wp.y+axisY);
      key*=.46;
      occ*=floorAO;
      float flakes=smoothstep(.22,.44,smudge.b*.26+detail.r);
      float chipped=step(.387,detail.r+smudge.x*.38)*step(.28,abs(N.z*N.y)+abs(N.y*N.x)+abs(N.z*N.x));
      albedo*=1.+.093*detail.r+.079*smudge.b-.235*flakes-.58*chipped;
      rough+=.133*mill.z+.062*detail.g;
    #endif
    // A single sunlight direction and a hemisphere of reflected skylight.
    // Suppress glints smaller than a pixel on polished round stock.
    float variance=min(.21,dot(fwidth(N),fwidth(N))*.22);
    rough=clamp(sqrt(rough*rough+variance)+.043*detail.x,.12,.94);
    float ndv=sat(dot(N,V)),ndl=sat(dot(N,sun)), glancing=pow(1.-ndv,5.);
    vec3 R=reflect(-V,N);
    vec3 f0=mix(vec3(.04),albedo,metal);
    vec3 fresnel=f0+(max(vec3(1.-rough),f0)-f0)*glancing;
    float mip=clamp(log2(1.+rough*rough*250.),0.,8.);
    vec3 refl=mix(probe(R,mip),probe(R,max(1.,mip-2.25)),.26);
    vec3 indirect=mix(vec3(.22,.179,.135),vec3(.38,.43,.51),N.y*.5+.5);
    indirect*=.74+.22*sat(N.z)+.19*sat(-N.x);
    float visible=door(wp)*sunlight(wp,N,1.05);
    #if defined(OPENING) || defined(SECTION)
      float exposed=smoothstep(0.,1.,-dist)*smoothstep(-.76,.04,wp.z);
      float recessed=smoothstep(.88,1.39,x)*(1.-smoothstep(.79,1.31,r))*(1.-smoothstep(5.39,5.99,x));
      visible=mix(visible,.68,max(exposed*recessed,exposed*.35));
      occ*=1.-.73*recessed*(1.-exposed);
      indirect+=vec3(.18,.16,.13)*exposed;
    #endif
    vec3 h=normalize(sun+V);
    float ndh=sat(dot(h,N));
    float a2=max(.0015,sq(sq(rough)));
    float lobe=a2 / (sq(ndh*ndh*(a2-1.)+1.));
    float k=sq(rough+1.)/8.;
    float masking=(ndv*(1.-k)+k)*(ndl*(1.-k)+k);
    vec3 spec=f0+(1.-f0)*pow(1.-sat(dot(h,V)),5.);
    vec3 direct=keyColor*visible*key*ndl*(albedo*(1.-metal)+min(vec3(10.),spec*lobe/(4.*masking)));
    vec3 ambient=albedo*indirect*(1.-metal*.65)+refl*fresnel*(1.-.42*rough);
    if(id==${Finish.carbon}){ambient*=.32+.39*edge;}
    vec3 result=(direct+ambient+self)*occ;
    #if defined(OPENING) || defined(SECTION)
      result+=vec3(1.14,.63,.21)*(bell(dist/.105)*.69+bell(dist/.51)*.132);
    #endif
    #ifdef OPENING
      if(id==${Finish.compressor}||id==${Finish.turbine}||id==${Finish.hotBlade}){
        float front=clamp(wp.z*1.8,0.,1.);
        float bands=smoothstep(.53,.97,st.x);
        result*=(.33+.47*front)*(1.-.79*bands);
        result+=vec3(.116,.112,.101)*front*bell((st.x-.21)/.06);
      }
      if(id==${Finish.carbon}){
        result*=1.+.33*(1.-edge);
        // At speed the titanium strips trace arcs during a single exposure.
        if(air>.001){
          float a=smoothstep(.002,.13,air);
          float n=noise(vec2(r*183.,.5))*.23+noise(vec2(r*43.,.7))*.2;
          float radial=.26+.42*bell((r-1.04)/.43)+.13*sin(14.*r)+n;
          vec3 blurred=vec3(.072,.075,.081)*radial*(.82+.4*sat(.74*wp.y-wp.z));
          result=mix(result,blurred,a);
        }
      }
    #endif
    #if defined(OPENING) || defined(SECTION)
      float path=smoothstep(3.,7.4,cut)*smoothstep(.13,.34,wp.y);
      result*=1.-path*(1.-smoothstep(.71,.91,r))*.69;
    #endif
    if(wake>.01&&wp.x<4.17)result*=1.-.66*wake;
      if(focus>.001){
        float outOfFocus=smoothstep(.031,.633,focus);
        result*=mix(1.,.048,outOfFocus);
        float dissolve=smoothstep(.37,.86,fire+blade);
        result=mix(result,vec3(.008,.004,.0026),dissolve);
      }
      gl_FragColor=vec4(film(result)+grain(),1.);
  }
`

export function metal(uniforms: Lighting, kind: 'OPENING' | 'SECTION' | 'FIXTURE') {
	return new T.ShaderMaterial({
		uniforms,
		defines: { [kind]: 1 },
		vertexShader: vertex,
		fragmentShader: fragment,
		side: T.DoubleSide,
	})
}
