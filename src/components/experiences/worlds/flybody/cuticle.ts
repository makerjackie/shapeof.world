import * as T from 'three'
import { EYE_UV } from './eye'
import { type Light, surface } from './light'

// detail.x is baked sky visibility. y selects a surface and z describes its pigmentation.
export const Kind = {
	trunk: 0,
	hair: 1,
	eye: 2,
	head: 3,
	ocelli: 4,
	abdomen: 5,
	belly: 6,
	leg: 7,
	mouth: 8,
	antenna: 9,
	vein: 10,
	foot: 11,
	haltere: 12,
} as const

const SHELL = /* glsl */ `
// Equal-area azimuthal projection over each curved cornea. Each hexagon carries
// its own convex specular lobe. The larger highlight is shared across the eye.
vec3 cornea(vec3 n,vec3 v,vec3 h,float ao){
  ${EYE_UV}
  vec2 stepSize = vec2(1.,1.732051);
  vec2 a = mod(uv+.5*stepSize,stepSize)-.5*stepSize;
  vec2 b = mod(uv,stepSize)-.5*stepSize;
  vec2 cell = dot(a,a)<dot(b,b) ? a : b;
  float hex = max(abs(cell.x),dot(abs(cell),vec2(.5,.866025)))*2.;
  float f = min(.4, .8*max(length(dFdx(uv)),length(dFdy(uv))));
  float rim = smoothstep(.87-f,1.+f,hex);
  float fleck = hash(floor((uv-cell)*3.+.5));
  float clarity = 1.-smoothstep(.22,.6,f);
  float fall = sat((vLocal.y+.3)*1.9+(.84+vLocal.x)*-.7);
  vec3 base = mix(vec3(.092,.0015,.004),vec3(.85,.026,.011),fall);
  float slope = dot(n,uLight);
  vec3 tangent = normalize(dFdx(vP)*dFdy(uv.y) - dFdy(vP)*dFdx(uv.y));
  vec3 bitangent = normalize(dFdy(vP)*dFdx(uv.x) - dFdx(vP)*dFdy(uv.x));
  vec3 lensN = normalize(n+(cell.x*tangent+cell.y*bitangent)*.72);
  float diffuse = .39+.36*sat(n.y+.24)+.59*sat(slope+.23);
  vec3 dye = base*diffuse*(1.+clarity*((fleck-.5)*.29-.42*rim));
  float sparkle = glint(lensN,h,213.);
  float glancing = pow5(1.-sat(dot(n,v)));
  float broad = glint(n,h,21.);
  vec3 lights = SUN*(.121*broad+sparkle*2.16*clarity+windowPane(reflect(-v,lensN),.093)*.61);
  lights += vec3(.5,.62,.74)*(.2*glancing + .315*glint(lensN,normalize(v+vec3(-.3,.45,.9)),95.));
  float closeUp=1.-smoothstep(.014,.067,f);
  if(closeUp>.001){
    vec2 q=cell+vec2(.163,-.19)+.56*n.xy;
    float pore=texture2D(uMap,uv*.27).x-.5;
    q+=.004*pore;
    vec2 pane=abs(vec2(q.x-.175*q.y,q.y+.24*q.x))*(1.+2.6*dot(q,q));
    float refl=(1.-smoothstep(.05,.114,max(pane.x,pane.y*.75)))*(.51+.49*smoothstep(.004,.024,min(pane.x,pane.y)));
    refl*=.52+.36*sat(1.-length(q)*5.)+.16*fleck;
    float dome=1.-smoothstep(.026,.47,length(q));
    float fringe=smoothstep(.45,.99,hex);
    dye*=mix(1.,(.61+dome*.78+.072*pore)*(1.-fringe*.38+.12*(fleck-.5)),closeUp);
    lights=mix(lights,lights*.69+SUN*(.39*refl+.064*dome+.073*fringe*sat(-cell.y*2.)),closeUp);
  }
  return dye*(.33+.72*ao) + lights*ao;
}
// The front of the head thins into a translucent amber contour while the
// camera moves in. Use continuous coverage so fine hair does not sparkle.
vec3 transmitted(vec3 color, float facing, int kind) {
  if(uFade<=0.)return color;
  vec3 dark=tissue(gl_FragCoord.xy/uFraming.xy);
  float face=kind==2 || kind==3 || kind==4 ? 1. : 0.;
  float edge=pow(1.-sat(facing),2.26);
  float veil=smoothstep(.16,.64,uFade)*(1.-smoothstep(.68,1.,uFade));
  float thin=smoothstep(.0,.65+.24*face,uFade);
  float outline=(1.-face)*edge*(1.-smoothstep(.54,.96,uFade))*smoothstep(.08,.39,uFade);
  if(kind==7||kind==11)thin*=.83+.17*smoothstep(.5,1.,uFade);
  dark+=outline*vec3(.39,.22,.11);
  return mix(color,dark,thin)+vec3(.59,.281,.115)*edge*veil*face;
}
void main(){
  vec3 N = normalize(vNormal);
  vec3 V = normalize(cameraPosition-vP), H = normalize(V+uLight);
  float ao = clamp(vDetail.x,0.,1.);
  int kind = int(vDetail.y+.5);
  float pigment = vDetail.z;
  vec3 p = vLocal;
  float hand = 1.-.73*shadeOfHand(vP);
  if(kind==2){
    gl_FragColor = vec4(transmitted(expose(cornea(N,V,H,ao)*hand),dot(N,V),kind),1.); return;
  }
  vec2 uv = p.xy + p.z*vec2(.46,.89);
  vec3 fine = random3(uv*151.);
  vec3 pores = random3(uv*53.);
  float mottle = noise(uv*16.)*.53+pores.x*.3+fine.y*.17;
  float rough = .52;
  float shine = .258;
  vec3 color;
  if(kind==1){
    color=mix(vec3(.015,.007,.003),vec3(.131,.061,.028),pigment);
    shine=.29; rough=.37;
  }else if(kind==5){
    // Posterior margins of the tergites, tapering off towards the ventral surface.
    float stripe = smoothstep(.56,.64,pigment+(pores.g-.5)*.063);
    color = mix(vec3(.74,.324,.077),vec3(.045,.014,.005),stripe);
    shine=.51; rough=.45;
  }else if(kind==6){
    color=vec3(.905,.53,.196); rough=.62;
  }else if(kind==4){
    color=vec3(.095,.018,.005); shine=1.1; rough=.3;
  }else if(kind==7||kind==11){
    color=mix(vec3(.73,.346,.074),vec3(.157,.058,.023),pigment);
    shine=.29; rough=.45;
  }else if(kind==8){
    color=vec3(.59,.302,.094); shine=.28;
  }else if(kind==9){
    color=vec3(.48,.175,.033); rough=.58;
  }else if(kind==10){
    color=vec3(.215,.092,.016); rough=.33; shine=.61;
  }else if(kind==12){
    color=vec3(.98,.674,.32); rough=.49;
  }else if(kind==3){
    color=mix(vec3(.46,.15,.028),vec3(.89,.52,.163),sat(.54-p.y*1.65));
  }else{
    float lines=1.-smoothstep(.010,.036,abs(abs(p.z)-.088)-.04*(mottle-.4));
    float back = smoothstep(-.14,.29,p.y);
    color=mix(vec3(.675,.258,.055),vec3(.218,.092,.027),sat(back*.75+.2*lines));
    color*=1.-.19*back*lines;
    rough=.61;
  }
  float dark = kind==1 ? .012 : .092;
  N=normalize(N+(fine-.5)*dark+(pores-.5)*.09);
  float nl = dot(N,uLight);
  float spec = glint(N,H,3.6/(rough*rough*rough*rough));
  float fresnel = pow5(1.-sat(dot(V,N)));
  float translucence = (kind==7 || kind==11 || kind==8 || kind==10 || kind==12) ? .37 : .15;
  vec3 wrap = vec3(.82,.60,.48)*(.207+.15*N.y) + vec3(.29,.147,.051)*sat(-N.y);
  vec3 direct = SUN*(1.08*sat(nl+.17)+translucence*sat(-nl)*.63);
  vec3 chitin = color * (.68+.59*mottle) * (wrap + direct*hand) * (.10+.9*ao);
  vec3 gloss = SUN * (.108*glint(N,H,11.)+shine*spec+.124*windowPane(reflect(-V,N),.28));
  gloss += SUN*fresnel*(.145+.74*sat(nl+.46));
  if(kind==1) gloss*=.37;
  vec3 outLight = chitin + gloss*ao*hand*(.61+.37*fine.r);
  gl_FragColor=vec4(transmitted(expose(outLight*mix(.56,1.,hand)),dot(N,V),kind),1.);
}
`

const MEMBRANE = /* glsl */ `
void main(){
  vec3 V=normalize(cameraPosition-vP);
  vec2 q=vLocal.zx;
  vec3 dust=random3(q*139.);
  float ridge=sin(q.x*24.+q.y*11.+.74*sin(q.y*24.));
  float fold=sin(q.y*13.+1.4*sin(2.8*q.x)+q.x*2.);
  vec3 n = normalize(vNormal+.035*(dust-.5)+vec3(.021*ridge,0.,.054*fold));
  if(dot(V,n)<0.) n=-n;
  // Interference, one phase inversion. Approximate visible samples in nm.
  float nv=abs(dot(n,V));
  float film=418.+64.*sin(q.x*3.65-q.y*5.3)+36.*fold+12.*ridge+16.*noise(q*6.)+6.*dust.r;
  float ct=sqrt(1.-(1.-nv*nv)/(1.56*1.56));
  vec3 spectra=.5-.5*cos((12.56637*1.56*film*ct)/vec3(647.,539.,449.));
  float edge=pow(1.-nv,3.);
  float reflection=windowPane(reflect(-V,n),.24);
  vec3 color=mix(vec3(.618,.565,.492),vec3(.21)+.78*spectra,.40);
  color += SUN*(.32*edge+.49*reflection)+.14*(dust-.5);
  float opacity=clamp(.214+.19*edge+.034*ridge+.21*reflection+.031*fold+.1*(dust.g-.5),.14,.78);
  gl_FragColor=vec4(color*(1.-.62*shadeOfHand(vP)),opacity*(1.-uFade));
}
`

export function insectMaterials(light: Light) {
	return {
		shell: surface(light, SHELL),
		membrane: surface(light, MEMBRANE, {
			side: T.DoubleSide,
			transparent: true,
			forceSinglePass: true,
			// Alpha records how much light is transmitted, for the lens pass.
			depthWrite: true,
			blending: T.CustomBlending,
			blendSrc: T.SrcAlphaFactor,
			blendDst: T.OneMinusSrcAlphaFactor,
			blendSrcAlpha: T.ZeroFactor,
			blendDstAlpha: T.OneMinusSrcAlphaFactor,
		}),
	}
}
