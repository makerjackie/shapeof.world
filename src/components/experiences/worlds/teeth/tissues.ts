import * as T from 'three'
import { DX, NX, NY, NZ, SECTION_FIT, X0, Y0, Z0 } from './anatomy'
import { FLOOR } from './model'
import { patinaTexture, volumeTexture } from './surface'

export function tissueUniforms(data: Uint8Array) {
  return {
    volume: { value: volumeTexture(data) },
    grain: { value: patinaTexture() },
    origin: { value: new T.Vector3(X0 - DX * 0.5, Y0 - DX * 0.5, Z0 - DX * 0.5) },
    span: { value: new T.Vector3(NX * DX, NY * DX, NZ * DX) },
    uPath: { value: 0 },
    uElapsed: { value: 0 },
    uCut: { value: 0 },
    uGhost: { value: 0 },
    uPhase: { value: 0 },
    uDamage: { value: 0 },
    uLesion: { value: new T.Vector4() },
    uAccess: { value: 0 },
    uFill: { value: 0 },
    uCure: { value: 0 },
    uCore: { value: 0 },
    uEdges: { value: new T.Vector3(2.83, -14.2, FLOOR) },
    uTrim: { value: 0 },
    uHover: { value: 0 },
    uBone: { value: 0 },
    uBite: { value: 0 },
  }
}
export type TissueUniforms = ReturnType<typeof tissueUniforms>

/** The slightly curved section. Restorations that are cut with the tooth share it. */
export const cutLine = `
  float cutAt(vec2 p) {
    float m = sat((-p.y - .9) / 13.1);
    float d = sat((-p.y - .9) / 12.14);
    float plane = mix(1.30 - 1.02*m + .08*sin(m * 5.), -.16 + .21*d, smoothstep(-2.16,.58,p.x));
    return (1. - uCut)*5.65 + mix(plane, .02, smoothstep(-1.4, 3.7, p.y));
  }
`

const common = `
  uniform float uCut, uGhost, uPhase, uDamage, uAccess, uTrim, uHover, uBone, uBite;
  uniform vec4 uLesion;
  uniform vec3 uEdges;
  uniform float uCore, uPath, uElapsed, uFill, uCure;
  const float chamberFloor = ${FLOOR.toFixed(3)};
  uniform highp sampler3D volume;
  uniform sampler2D grain;
  uniform vec3 origin, span;
  varying vec3 vPos, vNormal0, vView;
  float sat(float v) {return clamp(v, 0., 1.);}
  float sq(float x) {return x*x;}
  float bell(float x) {return exp(-x*x);}
  ${cutLine}
  vec4 tissue(vec3 p) {
    vec4 c = texture(volume, (p-origin)/span);
    return vec4((c.rgb*255. - 128.)/56., c.a);
  }
`
export const vertex =
  common +
  `
  void main() {
    vPos = position;
    vNormal0 = normal;
    vec4 world = modelMatrix * vec4(vPos,1.);
    #ifdef CUT
      vPos = world.xyz;
    #endif
    vView = cameraPosition - world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`

// Analytic diffusers leave soft rectangular catchlights even on a close-up.
// Colours below are display-referred, like a photographic print on a light box.
export const studio = `
  float panel(vec3 r, vec3 dir, vec2 size, float blur) {
    vec3 h = normalize(cross(dir, vec3(0.,1.,0.))), v = normalize(cross(h,dir));
    vec2 d = abs(vec2(dot(h,r), dot(v,r))) - size;
    return smoothstep(.52, .93, dot(dir, r)) * (1. - smoothstep(-blur,blur,max(d.x,d.y)));
  }
  vec3 lightbox(vec3 n, vec3 v, vec3 pigment, float polish, float ao) {
    float f = 1.-sat(dot(v,n));
    vec3 r = reflect(-v,n);
    vec3 key = normalize(vec3(-.84,1.22,.86)), edge = normalize(vec3(.84,.58,-1.02));
    float l = sat(.49+.51*dot(n,key));
    float l2 = sat(.35+.65*dot(n,edge));
    float lit = .312+.54*l*l+.071*max(0., n.y);
    vec3 color = pigment * (lit*vec3(1.015,1.,.992) + vec3(.159,.219,.288)*l2*l2);
    color += vec3(.074,.086,.122)*sat(dot(n,normalize(vec3(.73,-.08,1.))));
    color += vec3(.086,.052,.033)*sat(-n.y)*(1.-l);
    color += vec3(.01,.021,.046)*(1.-l);
    color *= ao;
    float fres = .05 + .76 * f*f*f;
    color += (vec3(.44,.70,.81)*(.3+.7*max(n.x,0.)) + vec3(.46,.25,.117)*max(-n.x,0.))*fres*(.32+.68*polish)*ao;
    float blur = mix(.27,.045,polish);
    float a = panel(r,key,vec2(.47,.16),blur);
    float b = panel(r,normalize(vec3(1.,.41,.34)),vec2(.09,.52),blur);
    float c = panel(r,normalize(vec3(-.94,.04,-.56)),vec2(.125,.47),blur);
    float soft = .1*pow(max(dot(r,key),0.),5.) + .17*pow(max(dot(r,edge),0.),6.);
    color += (vec3(1.,.98,.93)*(.26*a+.31*c) + vec3(.69,.89,1.)*.22*b + soft)
      * (.18+.82*polish) * (.71+.61*f) * ao;
    vec3 over=max(vec3(0.),color-.828);
    return min(color,vec3(.828)) + .172*(1.-exp(-over*5.81));
  }
  // Light for setting the filling enters from above and spreads through the crown.
  vec3 curing(vec3 color, vec3 p, float amount) {
    vec3 q=(p-vec3(-.46,6.3,.1))*vec3(.86,1.,.86);
    float reach=amount*exp(-.082*dot(q,q));
    return mix(color, color*vec3(.22,.52,1.02)+vec3(.02,.17,.46)*reach, min(1.,1.25*reach));
  }
  vec3 highlight(vec3 color, float id) {
    return mix(color,vec3(1.,.81,.46),.20*(1.-step(.3,abs(uHover-id))));
  }
  vec3 speckle(vec3 p, float scale) {
    return texture2D(grain, vec2(p.x+.41*p.z,p.y+.34*p.z)*scale).rgb-.5;
  }
  float fineLines(float x) {
    float damp = 1.-smoothstep(.9,3.,fwidth(x));
    return sin(x)*damp;
  }
`

// A narrower enamel entrance and a wider affected area below the junction.
// The advancing front (stain) and the missing surface (hole) are distinct.
const lesion = `
  // Mirrors pitCenter and pitRadius in model.ts. Only pathological cavities
  // have variable walls. The restorations use the prepared profile.
  vec2 pitCoords(vec3 p) {
    float d=5.38-p.y;
    float t=uAccess<.5?smoothstep(-.3,2.9,d):0.;
    return (p.xz-vec2(-.46,.1)-t*vec2(.26+.058*sin(d*4.1),-.14))*vec2(.9,1.11);
  }
  float radiusAt(float a,float d,float depth) {
    float r = uAccess < .5 ? .54+.591*smoothstep(.29,1.5,d) : uAccess < 1.5 ? 1.22-.052*d : 1.38-.045*d;
    if(uAccess < .5) {
      float uneven=1.+.093*sin(3.*a+1.16*d)+.063*sin(7.*a-1.74*d)+.03*cos(11.*a+4.41*d);
      r *= uneven*(.12+.89*uLesion.y)*min(1.,uLesion.w*.82);
    }
    return r*sqrt(max(.00001,1.-sq(max(0.,d-depth*.68)/(.32*depth))));
  }
  float depthLimit() {
    return uAccess < .5 ? uLesion.z*.73 : uAccess < 1.5 ? 2.9 : 5.48;
  }
  bool inPit(vec3 p) {
    float d = 5.38-p.y, depth=depthLimit();
    if (uAccess<.5 && uDamage<.33) return false;
    if(d>=depth)return false;
    vec2 uv=pitCoords(p);
    return length(uv)<radiusAt(atan(uv.x,uv.y+.000001),d,depth);
  }
  float pitEdge(vec3 p) {
    float d = 5.38-p.y, depth=depthLimit();
    vec2 uv=pitCoords(p);
    return min(radiusAt(atan(uv.x,uv.y+.000001),d,depth)-length(uv), .7*(depth-d));
  }
  vec3 damage(vec3 p, vec3 color, vec3 grains) {
    if(uDamage<.02 || uAccess>.5 || p.y<.16) return color;
    float d = 5.38-p.y;
    vec2 uv=pitCoords(p);
    float r=length(uv);
    float halo = uLesion.w*(.49+.58*smoothstep(.27,1.16,d));
    float variation = sin(uv.x*2.82-d*2.24)*.068 + sin(uv.y*5.6+uv.x*4.7+d*3.9)*.048;
    // Local changes follow the enamel–dentin boundary and then fan inward.
    // At the surface, a chalky rim extends beyond the small breach.
    // Avoid a round stamp by letting opacity follow the local fissures.
    float superficial = exp(-.76*max(0.,d))*uLesion.x;
    float along = 1.+.25*sin(uv.x*11.+uv.y*4.3)+.12*cos(uv.y*18.-uv.x*6.);
    float radial=r/max(.06,halo+.203*superficial*along);
    float front=length(vec2(radial,max(0.,d)/uLesion.z)) + variation + .08*uv.x;
    float micro = dot(grains,vec3(.077,.055,.041))+.016*sin(p.x*42.+p.y*16.3)+.069*speckle(p,.026).y;
    float loss = (1.-smoothstep(.81,1.115,front+micro))*uLesion.x;
    float flecks=speckle(p,.69).x;
    vec3 chalk=vec3(.97,.976,.96)+.036*grains.r+.054*flecks;
    chalk-=vec3(.12,.087,.057)*smoothstep(.47,1.1,front+micro)*(.68+.44*flecks);
    vec3 umber = mix(vec3(.327,.156,.063),vec3(.697,.418,.21),sat(.85*front+.4*grains.x));
    color = mix(color,vec3(.84,.59,.28),smoothstep(.28,.61,uDamage)*.61*(1.-smoothstep(.96,1.27,front+micro)));
    return mix(color,mix(chalk,umber,smoothstep(.27,.52,uDamage)),loss*.98);
  }
`

const skin = `
  void main() {
    vec3 p = vPos;
    #ifdef CERAMIC
      if(p.y < .32) discard;
    #else
      if((uGhost<.015 && p.z>cutAt(p.xy)) || (uTrim>.5 && p.y>.32) || inPit(p)) discard;
    #endif
    vec4 sample0 = tissue(p);
    vec3 v=normalize(vView), n=normalize(vNormal0);
    vec3 broad=speckle(p,.019), grain0=speckle(p,.126), micro=speckle(p,.62);
    float y=p.y+.13*cos(.69*p.x)+.06*sin(.75*p.z);
    float enamel=smoothstep(-.114,.136,y+.14*cos(p.z*.58)-.21*cos(p.x*.61));
    float flute = fineLines(y*54.+1.84*sin(p.z*2.6+p.x*.4)+.84*sin(p.x*4.))*bell((y-1.73)*.58);
    vec3 perturb = broad*.036+grain0*.021+micro*.015;
    n=normalize(n+perturb*(1.47-.81*enamel)+vec3(.0,.012*flute,.0));
    float warm = bell((y-.48)*.61);
    float wet = smoothstep(.14,4.9,y);
    float pit = sample0.a*smoothstep(3.26,5.1,p.y);
    float bands = fineLines(p.x*29.5+.53*p.y+.27*p.z+2.*sin(p.y*.68+p.x*1.2)+5.*broad.y);
    vec3 pearl = mix(vec3(.88,.799,.634), vec3(.942,.938,.895),.33+.63*wet);
    pearl += vec3(-.025,.01,.037)*pow(1.-sat(dot(n,v)),2.)+.034*broad.x+.013*grain0.y+.007*flute;
    pearl -= vec3(.073,.105,.112)*warm;
    vec3 cement = mix(vec3(.861,.754,.625),vec3(.68,.519,.404),.48*smoothstep(1.,14.,-y));
    cement += .055*broad.z+.025*grain0.x+.025*micro.y+.012*bands;
    cement += vec3(.022,.018,.016)*fineLines(p.z*45.+p.y*2.6+4.*sin(p.z*1.2+p.x)+2.*grain0.b)*.6;
    float fork = bell((y+3.56)*.39)*bell(p.x*.69);
    vec3 pigment=mix(cement,pearl,enamel);
    pigment=mix(pigment,vec3(.58,.395,.217),pit*.64);
    float polish = mix(.23,.91,enamel) - .18*pit;
    float ao = (1.-.48*fork)*(1.-.206*pit)*(1.-.088*warm);
    float margin=.55+2.1*pow(sin(min(1.,abs(p.x)/5.5)*1.57),6.);
    ao*=mix(1.,.51+.49*smoothstep(-.2,.85,p.y-margin),uBone);
    ao*=1.-.21*uBite*(1.-smoothstep(.18,1.86,abs(p.y-7.36)));
    #ifdef CERAMIC
      pigment = mix(vec3(.622,.753,.792),vec3(.94,.973,.982),.3+.7*wet)-pit*.091;
      polish=.965; ao=1.-.19*pit;
    #endif
    vec3 color = lightbox(n,v,pigment,polish,ao);
    #ifndef CERAMIC
      // In the cavity close-up a cool rim and a narrow specular reflection
      // keep the glazed surface readable on a phone. No extra render pass.
      if(uDamage>.32 && uAccess<.5) {
        float graz = 1.-sat(dot(v,n));
        float sheen = panel(reflect(-v,n),normalize(vec3(.74,.62,.48)),vec2(.09,.38),.085);
        color += enamel*ao*(vec3(.014,.051,.079)*graz*graz + vec3(.065,.074,.083)*sheen);
      }
      color = damage(p,color,grain0);
      // Follow one continuous branch of the fissure. A travelling glint
      // moves from the cheek to the pit and takes the reverse path in the bite.
      if(abs(uPath)>.001 && p.y>4.46 && p.z>-.26 && abs(p.x+.5)<.8){
        float x=mix(-.46,-.36,sat((p.z-.1)/1.31));
        x=mix(x,-.63,sat((p.z-1.41)/.74));
        x=mix(x,-.52,sat((p.z-2.15)/2.8));
        x-=.035*sin(8.4*p.z+x)+.014*sin(17.*p.z);
        float t=sat((p.z-.1)/4.85);
        float travel=uPath>0.?1.-t:t;
        float phase=mod(uElapsed+1.21,5.8);
        float mark=bell((travel-sat((phase-1.)/2.36))*6.)*(1.-smoothstep(3.3,4.8,phase));
        float groove=bell((p.x-x)*9.)*smoothstep(-.21,.1,p.z)*smoothstep(4.46,5.69,p.y);
        float a=groove*(.19+.76*mark)*abs(uPath);
        color=mix(color,vec3(1.,.73,.28),a)+vec3(.19,.143,.049)*a;
      }
      color = highlight(color,enamel>.5?1.:5.);
      color = curing(color,p,uCure);
      color += uBite*vec3(.041,.067,.067)*smoothstep(1.6,6.8,p.y);
    #else
      color = highlight(color,12.);
    #endif
    float f=1.-sat(dot(n,v));
    float alpha=mix(1.,.119+.45*f*f,uGhost);
    #ifndef CERAMIC
      if(p.z>cutAt(p.xy)) alpha*=smoothstep(.02,.96,uGhost)*(.26+.74*uGhost);
    #endif
    gl_FragColor=vec4(color,alpha);
  }
`

const crossSection = `
  void main() {
    vec3 p = vPos;
    vec4 value=tissue(p);
    // A fraction of a voxel overlaps the smoothed shell at grazing angles.
    float overlap = ${SECTION_FIT.rim} + ${SECTION_FIT.groove} * smoothstep(${SECTION_FIT.start},${SECTION_FIT.end},value.a);
    bool filled=inPit(p);
    if (value.r>overlap || (filled && uFill<.5)) discard;
    vec3 v=normalize(vView);
    vec3 normal=normalize(cross(dFdx(p),dFdy(p)));
    vec3 fine=speckle(p,.21), coarse=speckle(p,.034), dots=speckle(p,.86);
    float s = smoothstep(-1.18,2.83,p.y);
    vec4 c=tissue(p+vec3(.08,0.,0.))-tissue(p-vec3(.08,0.,0.));
    vec4 d=tissue(p+vec3(0.,.08,0.))-tissue(p-vec3(0.,.08,0.));
    vec2 outDir=normalize(vec2(c.x,d.x)+.0001);
    float thickness=-value.r;
    float enamel=smoothstep(-.028,.018,value.g);
    float outer=smoothstep(-.03,.018,value.r+.076);
    float neck=smoothstep(-.04,.31,p.y);
    float angle=atan(p.x,p.y+2.76);
    float grain0 = (fine.x*.041+coarse.y*.065+dots.z*.031);
    float key = sat(normal.z*.7+normal.y*.52-normal.x*.55);
    vec3 ivory=mix(vec3(.742,.632,.482),vec3(.927,.842,.672),.43+.57*key);
    float waves=fineLines(14.1*value.g+.85*coarse.x+3.*p.x+.5*sin(p.y*5.2));
    float tubules = fineLines(407.*angle+2.5*sin(p.y*1.69)+1.08*sin(p.x*5.)+3.*coarse.x);
    float lateral = fineLines(68.*p.y + 3.8*p.x + sin(1.24*p.x)*2.7 + coarse.z*2.);
    float striae = mix(lateral,tubules,s);
    float nearPulp = bell((value.b-.017)*1.45);
    ivory += grain0+.008*waves+.017*striae;
    ivory *= vec3(1.,.981,.952)-vec3(.112,.206,.196)*nearPulp;
    // Denser towards the crown, a little darker and warmer down the root.
    ivory *= mix(vec3(.80,.755,.70),vec3(1.),smoothstep(-13.6,1.6,p.y));
    ivory += .054*bell((value.g+.17)*6.);
    // The enamel rods fan out towards the curved free edge.
    float rod=fineLines((p.x*outDir.y-p.y*outDir.x)*18.+4.*coarse.y);
    vec3 rim=mix(vec3(.732,.81,.859),vec3(.963,.965,.927),smoothstep(.0,.34,thickness));
    rim+=grain0+.029*rod+.021*fineLines(thickness*26.+coarse.r);
    rim -= vec3(.147,.161,.174)*bell(value.g*13.);
    if(uDamage>.32 && uAccess<.5) {
      // A translucent-looking enamel margin frames warmer exposed dentin.
      // Keep the actual tissue boundary and the loss field unchanged.
      rim += vec3(-.055,.013,.054)*bell((thickness-.19)*3.8);
      ivory *= vec3(1.,.948,.887);
    }
    rim = mix(vec3(.81,.685,.53)+grain0,rim,neck);
    vec3 color=mix(ivory,rim,enamel);
    color*=1.-.079*bell(value.g*19.)-.078*outer;
    color+=.05*sat(normal.y+.25)*bell(thickness*6.);
    color*=.89+.114*key;
    color=damage(p,color,fine);
    if(filled) {
      // Tooth-coloured composite in layers: a denser body, a clearer top.
      float skin0=smoothstep(4.05,4.62,p.y+.13*sin(p.x*3.1)+.06*coarse.x);
      vec3 paste=mix(vec3(.885,.79,.632),vec3(.918,.892,.822),skin0)+.5*grain0;
      paste*=1.-.045*bell((p.y-3.38+.16*p.x)*22.)-.04*bell((p.y-4.3-.12*p.x)*22.);
      float seam=1.-smoothstep(.014,.062,pitEdge(p));
      color=mix(paste,vec3(.60,.56,.50),.6*seam)*(.9+.11*key);
    }
    // A polished cut under one broad lamp, so the face is not a flat print.
    vec3 polished=normalize(normal+.05*fine+.05*coarse+vec3(.0,.012*striae,.0));
    vec3 mirror=reflect(-v,polished);
    float lamp=pow(sat(dot(mirror,normalize(vec3(-.34,.66,.67)))),7.);
    color+=lamp*mix(vec3(.102,.094,.078),vec3(.132,.141,.147),enamel);
    color*=1.-.17*sat(dot(p.xy-vec2(-1.,2.4),vec2(.62,-.5))*.075);
    float wall=smoothstep(-.073,-.003,value.b);
    if(wall<1.) {
      float halo=smoothstep(-.56,.0,value.b);
      // Soft tissue sits lower than the cut dentin: it takes a shadow under the
      // lit rim, a wet glint at the far side and a loose, uneven colour inside.
      vec4 e=tissue(p+vec3(.09,0.,0.))-tissue(p-vec3(.09,0.,0.));
      vec4 g=tissue(p+vec3(0.,.09,0.))-tissue(p-vec3(0.,.09,0.));
      vec2 lip=normalize(vec2(e.b,g.b)+.0001);
      float shade=dot(lip,normalize(vec2(-.55,.83)));
      float mottle=.5+.5*sin(3.1*p.x+2.3*sin(1.7*p.y+4.*coarse.y)+6.*coarse.z);
      vec3 bed=mix(vec3(.80,.262,.228),vec3(.46,.066,.082),.24+.26*mottle+coarse.r*.3+.34*halo);
      bed+=1.25*grain0+.05*dots.y;
      bed*=1.-.46*smoothstep(-.42,-.02,value.b)*sat(.35+shade);
      bed+=vec3(.30,.15,.13)*bell((value.b+.10)*13.)*sat(-shade-.1);
      bed+=vec3(.16,.085,.075)*pow(sat(dot(mirror,normalize(vec3(-.3,.6,.72)))),24.)*(.6+2.*fine.y);
      float clean = smoothstep(uEdges.x-.054,uEdges.x+.054,p.y);
      float seal = 1.-smoothstep(uEdges.y-.042,uEdges.y+.042,p.y);
      float core = smoothstep(chamberFloor-.04,chamberFloor+.04,p.y)*(1.-smoothstep(uEdges.z-.03,uEdges.z+.03,p.y))*step(.001,uCore);
      bed=mix(bed,vec3(.32,.18,.113)*(1.-.47*halo)+grain0,clean);
      bed=mix(bed,vec3(.981,.584,.243)*(1.-.29*halo)+grain0,seal);
      bed=mix(bed,vec3(.905,.893,.842)*(1.-.2*halo)+.6*grain0,core);
      bed=highlight(bed,core>.5?9.:seal>.5?10.:3.);
      color=mix(bed,color,wall);
    }
    if(wall>.5)color=highlight(color,filled?9.:enamel>.5 ? (neck>.5?1.:5.) : 2.);
    color=curing(color,p,uCure);
    gl_FragColor=vec4(color,1.-uGhost);
  }
`

const pulp = `
  void main(){
    vec3 p=vPos, v=normalize(vView), n=normalize(vNormal0);
    float plane = cutAt(p.xy);
    if (uGhost<.008 && p.z>plane+.17) discard;
    bool filled=p.y<uEdges.y;
    bool core=uAccess>1.5 && uCore>.001 && p.y>=chamberFloor && p.y<uEdges.z;
    if (p.y>uEdges.x && !filled && !core) discard;
    vec3 grain0=speckle(p,.157);
    float pulse=.5+.5*sin(uPhase*3.7-.67*p.y);
    vec3 color = mix(vec3(.628,.116,.115),vec3(.942,.359,.277),.61+.19*pulse+grain0.z*.31);
    if(filled) color=vec3(.997,.566,.209)+grain0.x*.053;
    if(core) color=vec3(.905,.893,.842)+grain0.x*.05;

    color = lightbox(n,v,color,filled?.51:.81, .93);
    // The same anatomical division is used for ray picking in channelAt().
    float branch = p.x>0.?17.:(p.z>-.04?15.:16.);
    float inside = 1.-smoothstep(chamberFloor-.26,chamberFloor+.04,p.y);
    if(uHover>14.5 && !core){
      float selected=1.-step(.3,abs(uHover-branch));
      color *= mix(1.,.72,(1.-selected)*inside);
      color = mix(color,vec3(1.,.72,.25),.68*selected*inside);
    }
    color = highlight(color,core?9.:filled?10.:3.);
    gl_FragColor=vec4(color,smoothstep(.005,.56,uGhost));
  }
`

const well = `
  void main(){
    vec3 p=vPos, v=normalize(vView), n=normalize(vNormal0);
    if (p.z>cutAt(p.xy)+.006 || tissue(p).r>-.014) discard;
    vec3 gr=speckle(p,.324), dots=speckle(p,.844);
    float floorShade=sat(.13+(5.38-p.y)/max(.06,depthLimit()));
    vec3 strata=speckle(p,.047);
    vec3 umber=mix(vec3(.611,.321,.172),vec3(.283,.129,.076),floorShade);
    umber+=.114*strata.r+.045*sin(p.y*5.4+strata.g*3.9);
    vec3 clean = mix(vec3(.885,.751,.549),vec3(.615,.397,.261),floorShade);
    vec3 color=mix(umber,clean,step(.5,uAccess))+.11*gr.r+.093*dots.y;
    if(uAccess<.5)n=normalize(n+.126*gr+.087*strata);
    gl_FragColor=vec4(lightbox(n,v,color,.14,.865)+.037*umber,1.);
  }
`

export function tissueMaterial(uniforms: TissueUniforms, kind: 'skin' | 'section' | 'pulp' | 'ceramic' | 'well') {
  const text = kind === 'pulp' ? pulp : kind === 'section' ? crossSection : kind === 'well' ? well : skin
  return new T.ShaderMaterial({
    uniforms,
    defines: kind === 'section' ? { CUT: 1 } : kind === 'ceramic' ? { CERAMIC: 1 } : {},
    vertexShader: vertex,
    fragmentShader: common + studio + lesion + text,
    side: kind === 'skin' || kind === 'pulp' ? T.FrontSide : T.DoubleSide,
  })
}
