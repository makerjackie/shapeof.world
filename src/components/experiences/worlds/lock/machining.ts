import { PITCH, STATIONS } from './model'
import { RIM, SPOOL_BORE } from './mechanisms'

// The two macro sections see the same window and lamp as the original
// cylinder. Surface coordinates here belong to the machined part, not
// the bench, so neither the tool marks nor the dents slide under load.
export const machining = /* glsl */ `
const float bore=${SPOOL_BORE.toFixed(6)}, pitch=${PITCH.toFixed(6)};

// Integrate narrow cutter passes over their screen footprint. Avoid
// differentiating high-frequency heights in 2x2 pixel quads on flat faces.
float turns(float d, float freq) {
  float phase = d * freq;
  float aa = 1.-smoothstep(.78,3.25,fwidth(phase));
  float ridge = sin(phase)*aa;
  return ridge+.46*cos(2.*phase)*(1.-smoothstep(.72,2.88,2.*fwidth(phase)));
}
float satin(vec2 uv) {
  vec2 a=uv*vec2(.47,36.);
  return (texture2D(uGrain,a/512.).g-.5)*.53
      +(noiseAt(uv*vec2(.127,9.4))-.5)*.13
      +(noiseAt(uv*vec2(3.2,69.))-.5)*.51;
}
vec3 fastenerWear(vec2 p,vec2 uv) {
  float r=length(p);
  float dirt=clouds(uv*4.);
  float chip=smoothstep(.51,.89,noiseAt(uv*9.))*smoothstep(.47,.72,dirt);
  float ring=r-.652-.085*(noiseAt(uv*5.)-.5);
  float strike=chip*exp(-sq(ring*11.3));
  float scar=exp(-sq((ring-.053)*27.))*smoothstep(.58,.76,dirt);
  float brown=exp(-sq((r-.51)*3.47))*(.14+dirt*.93);
  return (vec3(1.)-vec3(.46,.595,.69)*brown)*(1.-strike*.74+scar*.91);
}
vec3 brass(vec2 uv,vec3 n,vec3 r,vec3 env,float sh,float kind) {
  float hair=satin(uv);
  float mottle=clouds(uv*1.21)-.5;
  vec2 scratches=texture2D(uGrain,uv/9.1+vec2(.312,.107)).ba;
  float scar=.39*(scratches.y-.95*scratches.x);
  vec3 alloy=vec3(.836,.487,.209);
  if(kind==13.)alloy=vec3(.806,.516,.259);
  float lid=smoothstep(.75,.994,n.z);
  // Side of the frosted window and a dark flag reflected in the face.
  // The angled bands travel with the rotation of the plug.
  vec3 card=vP+29.*r;
  float s=card.x-.44*card.y-17.;
  float g=.096+.472*exp(-sq((s-13.)*.155))+.128*exp(-sq((s+12.)*.26));
  g+=.33*exp(-sq((.31*card.x+card.y-11.)*.174));
  float slit=.43*card.x-card.y-13.;
  g+=.141*exp(-sq(slit*.66))+.229*exp(-sq((slit-2.78)*.29));
  g*=1.-.39*exp(-sq((slit+2.34)*.53));
  g*=.51+.49*smoothstep(-3.,5.6,card.y-.11*card.x);
  g*=1.+.43*hair+.28*mottle;
  g+=hair*.065+.17*scar;
  vec3 face=vec3(g)+.067*env+vec3(.029,.021,.014);
  vec3 bevel=env*(1.14+.42*hair)+vec3(.07,.057,.039)+
    vec3(1.6,1.35,1.02)*pow(max(0.,dot(n,normalize(vec3(-.58,1.,1.1)))),18.);
  vec3 col=alloy*mix(bevel,face,lid)*(.34+.66*sh);
  col+=vec3(.097,.09,.073)*g*g*(1.+hair);
  col+=vec3(.64,.46,.21)*exp(-sq((n.z-.875)*12.))*(.55+.45*sh);
  col+=vec3(.32,.278,.195)*max(0.,scar);
  return col;
}

void main(){
  if(uShadow>.5){gl_FragColor=vec4(1.);return;}
  float m=floor(vKind+.5);
  vec3 n=normalize(vN);
  vec3 view=normalize(cameraPosition-vec3(uShift,0.,0.)-vP);
  vec3 refl=reflect(-view,n);
  float sh=shade(vP,n,1.62);
  float lit=.47+.53*sh;
  vec3 env=room(refl,vP,.218);
  float edge=1.-sat(dot(n,view));
  vec3 col;
  bool row=uStage<4.5;
  vec2 bolt=abs(vRaw.xy)-(row?vec2(11.22,3.43):vec2(5.43,0.));
  if(m==1.||m==12.||m==13.){
    vec2 uv=vRaw.xy+vec2(0.,m*3.);
    col=brass(uv,n,refl,env,sh,m);
    col*=fastenerWear(bolt,uv);
    // Narrow roll-off across the milled edge of each block. The deep,
    // turned half-bores keep their own cutting direction.
    if(!row){
      vec2 lip=vec2(abs(vRaw.x)-bore, 2.8425-abs(vRaw.y));
      float edgeDist=min(min(lip.x,lip.y),6.834-abs(vRaw.x));
      float trim=exp(-sq((edgeDist-.054)*48.))*smoothstep(-.08,-.02,vRaw.z);
      trim*=.16+.77*pow(sat(.58+.35*cos(vRaw.x*.84+vRaw.y*.56)+.26*sh),3.);
      col+=vec3(.726,.508,.236)*trim*(.31+.69*sh);
      col*=.73+.27*smoothstep(.082,.224,edgeDist);
    }
    vec2 hole=vec2(vRaw.x-pitch*clamp(floor(vRaw.x/pitch+.5),-2.,2.),vRaw.y);
    float dist=row?length(hole):length(vRaw.xz);
    float wall=1.-smoothstep(bore+.008,bore+.092,dist);
    float depth=max(0.,-vRaw.z);
    float grooves=turns(row?vRaw.z:vRaw.y,row?38.:93.);
    if(dist<bore+.21){
      float glint=pow(sat(dot(n,normalize(vec3(-.72,.62,.31)))),7.)+
          .37*pow(sat(dot(n,normalize(vec3(.89,-.03,.44)))),10.);
      float radius=dist-bore;
      float backlight=row?.03: .175*exp(-sq((abs(n.x)-.642)*4.32));
      float daylight=mix(backlight,.194,exp(-depth*3.42))+.304*glint;
      vec3 wallCol=vec3(.812,.485,.19)*daylight*(.83+(row?.52:.276)*grooves+.41*glint)*lit;
      wallCol*=.22+.78*exp(-depth*(row?3.6:1.08));
      col=mix(col,wallCol,wall*(row?1.-smoothstep(.071,.48,n.z):smoothstep(.006,.037,depth)));
      col*=.73+.27*smoothstep(.0,.17,radius);
      col+=vec3(.63,.456,.247)*glint*exp(-sq((radius-.048)*24.));
    }
    if(!row) {
      float stop=m==13.?-1.:1.;
      vec2 d=vec2(vRaw.x-stop*bore,vRaw.y+stop*(2.92-${RIM.toFixed(4)}));
      col+=uBlock*vec3(1.64,.814,.199)*exp(-sq(d.x*9.74)-sq(d.y*2.94))*smoothstep(-.29,0.,vRaw.z);
    }
  } else if(m==3.) {
    // A turned, slightly burnished end, below the lip of the bore.
    vec2 q=vRaw.xy;
    float radius=length(q);
    vec2 dir=q/max(.001,radius);
    int i=int(clamp(floor((vP.x-${STATIONS[0].toFixed(5)})/pitch+.5),0.,4.));
    float on=uOn[i];
    float a=.62+.21*cos(4.13*float(i));
    float sweep=pow(abs(dot(dir,vec2(-cos(a),sin(a)))),10.);
    float grooves=turns(radius,141.);
    float hair=noiseAt(vec2(radius*24.2,q.y*1.2))-.5;
    vec2 nick=texture2D(uGrain,q/10.+float(i)*.13).ba;
    float cut=.157+.296*sweep+.021*grooves+.089*hair+.105*(nick.y-nick.x);
    cut+=.09*q.y-.044*q.x;
    vec3 cool=vec3(.57,.63,.721);
    vec3 finish=mix(env*1.36,vec3(cut)+env*.115,smoothstep(.74,.966,n.z));
    col=cool*finish*lit*(.047+.953*smoothstep(1.94,2.059,vRaw.z));
    float spot=exp(-sq(q.x*.92)-sq((q.y-1.45)*1.82));
    col+=on*vec3(.868,.489,.163)*(.067+.092*sweep+1.14*spot)*smoothstep(1.94,2.059,vRaw.z);
  } else if(m==9.||m==10.||m==11.) {
    bool steel=m!=9.;
    vec3 alloy=steel?vec3(.618,.664,.74):vec3(.852,.492,.183);
    float axial=abs(n.y);
    float line=turns(mix(vRaw.y,length(vRaw.xz),smoothstep(.3,.89,axial)),133.);
    float hair=satin(vRaw.xy);
    float highlight=exp(-sq((refl.x+.73+.155*refl.y)*6.9));
    float black=1.-.75*exp(-sq((refl.x-.67)*4.2));
    vec3 roomLight=env*black+vec3(1.45,1.42,1.38)*highlight;
    float ao=(.38+.62*smoothstep(-1.,.8,vP.z))*(.53+.47*sh);
    col=alloy*ao*(.064+roomLight*(1.+.62*hair+.076*line));
    col+=vec3(.083,.076,.066)*pow(edge,3.);
    if(m==10.) {
      vec2 d=vec2(vRaw.x-sign(vRaw.y)*1.46,abs(vRaw.y)-${RIM.toFixed(5)});
      col+=uBlock*vec3(1.38,.732,.192)*exp(-sq(d.x*6.25)-sq(d.y*2.71));
    }
  } else if(m==5.){
    col=vec3(.012,.008,.006)+.018*env;
  } else if(m==6.||m==4.) {
    float radius=length(bolt);
    float wear=turns(radius,207.);
    float crosslight=pow(abs(dot(bolt/max(.001,radius),vec2(-.87,.493))),5.);
    vec3 alloy=m==6.?vec3(.388,.403,.418):vec3(.925,.577,.227);
    float plane=smoothstep(.71,.98,n.z);
    col=alloy*lit*(mix(.018+1.28*env,vec3(.149+.5*crosslight+.031*wear+.184*bolt.y),plane));
  } else {
    bool dark=m==8.;
    vec3 alloy=dark?vec3(.196,.158,.128):vec3(.763,.466,.188);
    vec2 uv=abs(n.x)>.71?vRaw.zy:vRaw.xy;
    float hair=satin(uv);
    col=alloy*lit*(env+.049)*(.81+.46*hair+.24*clouds(uv));
    if(m==7.){
      vec2 q=vRaw.zy;
      float radius=length(q);
      vec2 direction=q/max(.004,radius);
      float arc=pow(abs(dot(direction,vec2(.52,.854))),11.);
      float wipe=exp(-sq(.34*q.x+.8*q.y-1.7));
      float cut=.40*arc+.28*wipe+.078*turns(radius,69.);
      vec2 scars=texture2D(uGrain,q/12.).ba;
      float rim=exp(-sq((radius-5.896)*14.));
      float line=exp(-sq((radius-6.028)*14.));
      float sheen=.092+.14*smoothstep(-2.,6.,q.y)+.37*cut+.093*hair;
      col=.72*col+vec3(.89,.503,.188)*lit*(sheen+.16*line+.24*(scars.y-scars.x));
      col*=1.-.693*rim;
      if(length(vRaw.yz)<5.31)col*=.023+.977*(1.-smoothstep(-14.24,-14.12,vRaw.x));
    }
    if(dark)col*=.23+.67*smoothstep(-6.,0.,vP.z);
  }
  writeFilm(col);
}
`
