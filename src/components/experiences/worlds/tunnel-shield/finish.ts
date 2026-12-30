import * as T from 'three'
import { TROUGH } from './model'

export const section = `
float settled(float x) {
  float d = abs(x) / ${TROUGH.toFixed(4)};
  float t = 1.0 / (1.0 + 0.2316419*d);
  float q = .39894228*exp(-.5*d*d)*t*(.31938153+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
  return x < 0.0 ? 1.0-q : q;
}
`
export const vertex = `
attribute vec4 finish;
attribute float kind;
uniform float displaced, roadHeight, advancing,retract,stride;
uniform mat4 piston;
uniform vec2 table;
varying vec3 vLocal, vWorld, vNormal;
varying vec4 vColor;
varying float vKind, vShift;
${section}
void main(){
  mat4 transform=modelMatrix;
  #ifdef USE_INSTANCING
    transform=modelMatrix*instanceMatrix;
  #endif
  vec3 local=position;
  #ifdef JACK
   // Only the exposed shaft spans the two frames. Its rear vertices and the
   // shoe remain on the wall while the cylinder moves with the shield.
   if(local.x> -6.39)transform=modelMatrix*piston*instanceMatrix;
   else if(instanceMatrix[2].z<-.522) {
     // Only the jacks beside the next segment pull in. Adjacent shoes
     // maintain reaction on the previous ring while the seat is opened.
     local.x+=stride*retract;
   }
  #endif
  vec3 p=(transform*vec4(local,1.)).xyz;
  vLocal=position; vKind=kind; vShift=0.; vColor=finish;
  vNormal=normalize(mat3(transform)*normal);
  #ifdef CITY
    vWorld=p;
    // The bowl tilts with the pavement. The liquid keeps a level surface.
    float shift=displaced*settled(p.x);
    float tilt=displaced*.39894228*exp(-.5*pow(abs(table.x)/${TROUGH.toFixed(4)},2.))/${TROUGH.toFixed(4)};
    if (length(p.xz-table)<.096 && (kind==7. || kind==8.)) {
      float height=p.y-roadHeight-.75;
      float level=displaced*settled(table.x);
      p.x-=tilt*height;
      if(kind==8.) {
        // The contact circle also follows the taper of the inside wall.
        p.xz+=(vWorld.xz-table)*(shift-level)*3.23;
        shift=level;
      } else vNormal.xy=mat2(1.,tilt,-tilt,1.)*vNormal.xy;
    }
    vShift=shift;
    p.y-=shift;
  #elif defined(SOIL)
    vWorld=p;
    p.y-=displaced*settled(p.x)*smoothstep(2.85,roadHeight-.17,p.y);
    float run=smoothstep(-.02,.95,displaced)*exp(-.6*pow(abs(p.x-2.45),2.0))*exp(-.14*p.y*p.y);
    float press=smoothstep(.01,1.,-displaced)*exp(-.426*pow(abs(p.x-1.73),2.0))*exp(-.229*p.y*p.y);
    p.x+=.23*press-.391*run; p.y+=.124*press-.518*run;
  #else
    vWorld=p;
  #endif
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`

export const common = `
uniform sampler2D grain;
uniform float displaced, seconds, roadHeight, arrival, cutterAngle, ripple, inspection, advancing, stride, closeUp;
uniform mat4 machineFrame;
uniform vec3 follow;
varying vec3 vLocal, vWorld, vNormal;
varying vec4 vColor;
varying float vKind, vShift;
float sat(float a){ return clamp(a,0.,1.); }
float bump(vec2 s){ return texture2D(grain,s).g-.5; }
float rand(vec2 s){ return texture2D(grain,s).r-.5; }
float sq(float v){return v*v;}
float dot2(vec2 p){ return dot(p,p); }
float spot(vec2 p,vec2 extent){return exp(-dot2(p/extent));}
vec3 bent(vec3 n,vec2 xy,float strength){
  vec3 p=vec3(xy,xy.x*.38-xy.y*.62);
  return normalize(n+strength*(p-n*dot(n,p)));
}
vec3 printColor(vec3 col) {
  // Hold the shadows, roll only the top of the light response toward white.
  vec3 c = max(vec3(0.), col-.016);
  vec3 over = max(c-.765,vec3(0.));
  return min(c,vec3(.765))+.235*over/(over+.235);
}
`

// Broad, cool reflections on rolled steel, and small warm work lamps inside the skin.
const machinery = `
vec3 lampLight(vec3 n,vec3 toLamp,float r) {
  float w=dot(toLamp,toLamp);
  float ndl=.15+.85*max(0.,dot(n,normalize(toLamp)));
  return vec3(1.,.775,.487)*ndl*r/(.53+w);
}
void main(){
  int kind=int(vKind+.5);
  vec3 p=vWorld, V=normalize(cameraPosition-p), n=normalize(vNormal);
  vec3 s=(machineFrame*vec4(p,1.)).xyz;
  vec3 ns=mat3(machineFrame)*n;
  #ifndef PIT
    // Bring the section plane across the bulkhead, then along the conveyor.
    if (inspection>.001 && kind!=17) {
      float cut=mix(3.58,.171,inspection);
      if(s.x> -1.92 && s.x<-.314 && s.z>cut && s.y<1.55)discard;
      if(s.x< -1.897 && s.x> -9.113 && s.z>cut+.428 && length(s.yz)<2.94) discard;
      if(s.x< -9.11 && s.x> -20.99 && s.z>cut+.222 && s.y<1.55 && s.y>.397) discard;
      if(s.x< -8.881&&s.x> -9.91&&s.y>.537&&s.y<1.437&&s.z>cut+.078)discard;
      if(kind!=5&&s.x> -1.721&&s.x< -1.077&&s.y< -1.65&&s.z>cut)discard;
    }
  #endif
  vec2 uv=vLocal.xy+vec2(.38,.23)*vLocal.z;
  vec2 plane=abs(ns.x)>.72 ? vLocal.zy : (abs(ns.z)>.46 ? vLocal.xy : vLocal.xz);
  vec4 a=texture2D(grain,uv*.39), b=texture2D(grain,uv*1.44);
  float fleck=a.r-.5, clouds=a.g-.5, fine=b.r-.5;
  float rough=.63, metal=.03;
  float ao=.21+.79*smoothstep(.025,1.05,vColor.a);
  vec3 base=vColor.rgb;
  float wearing=smoothstep(.42,.57,.5+clouds+.40*(b.g-.5)+.35*fleck);
  if(kind==4) {
    float power=1.-.814*smoothstep(9.75,18.54,-s.x)*(1.-inspection);
    gl_FragColor=vec4(vec3(1.,.96,.78)*power,1.);return;
  }
  if(kind==2 || kind==1) {
    float scratches=bump(plane*vec2(.32,9.6));
    float chip=smoothstep(.68,.78,.03+.25*(1.-ao)+clouds+b.g*.52+.26*fleck+.21*scratches);
    float stain=smoothstep(.32,.79,clouds*.84+b.g*.56+.21*fleck+.4*(1.-ao));
    if(kind==2) {
      base*=.965+.124*clouds+.092*fleck;
      base=mix(base,vec3(.277,.202,.155),.63*stain);
      base=mix(base,vec3(.382,.344,.3),chip);
      rough=.44+.18*clouds+.11*fine+.12*stain; metal=.12+.65*chip;
      n=bent(n,b.ba-.5,.13+stain*.36);
    } else {
      rough=.325+.24*clouds+.12*fine+.096*scratches;
      metal=.87;
      base*=.953+clouds*.163+fleck*.154+scratches*.19;
      n=bent(n,b.ba-.5,.25);
    }
    if(s.x>-.45) {
      // Circumferential scoring from the cut and patches of packed earth.
      float scar=rand(vec2(length(vLocal.yz)*.41,.15));
      float mud=smoothstep(.177,.582,b.g*.39+1.31*clouds+.53*fleck+.29*(1.-ao)+.15*scar);
      float scuff=smoothstep(.437,.66,clouds*.31+b.g+.26*fleck);
      base*=.88+.23*scuff;
      base*=1.+.15*scar;
      base=mix(base,vec3(.243,.132,.064)*(.93+.571*fleck),mud*.852);
      rough+=.315*mud;
      metal*=1.-.77*mud;
      n=bent(n,a.ba-.5,1.32*mud);
    }
  } else if(kind==3) {
    float form=rand(vec2(vLocal.x*.58,.2));
    base*=.92+clouds*.19+fleck*.22+fine*.192+form*.133;
    n=bent(n,b.ba-.5,.3);
  } else if(kind==5) {
    base*=.94+1.41*clouds+.71*fleck+.552*fine;
    ao=.74+.256*ao;
    n=bent(n,(a.ba+b.ba-1.),1.93);
    rough=.32+.14*wearing;
  }
  vec3 L=normalize(vec3(.45,.83,.34));
  float direct=max(0.,dot(n,L));
  float face=smoothstep(-2.45,.88,s.x);
  float sky=clamp(.26+.47*n.y+.4*n.z,0.,1.);
  float shadow=mix(.55,1.0,smoothstep(-12.,-7.2,s.x));
  vec3 light=(vec3(.046,.052,.066)+vec3(.148,.189,.241)*sky);
  light+=vec3(1.,.95,.82)*direct*(.38+.47*face);
  light+=lampLight(ns,vec3(-4.49,1.92,1.54)-s,3.45);
  light+=lampLight(ns,vec3(-2.11,-2.042,1.88)-s,2.87);
  light+=lampLight(ns,vec3(-7.51,1.99,1.54)-s,2.72);
  light+=lampLight(ns,vec3(-2.04,1.995,1.974)-s,1.91);
  vec3 strip=vec3(mod(s.x+10.362+1.698,3.396)-1.698,s.y-1.58,s.z-1.14);
  light+=lampLight(ns,-strip,smoothstep(8.,10.,-s.x)*2.45);
  light+=vec3(.825,.535,.338)*max(0.,dot(n,normalize(vec3(.88,-.43,.4))))*face;
  light+=vec3(1.92,1.45,.966)*max(0.,dot(n,normalize(vec3(1.,1.,-.41))))*arrival;
  vec3 R=reflect(-V,n);
  float blur=clamp(rough,.12,.85);
  float skybox=smoothstep(-.19,.31,R.y)*.22+.04;
  float streak=exp(-sq((R.y-.47)/(blur*.48+.024)))+.71*exp(-sq((R.y+.71)/(blur*.26+.023)));
  float reflected=exp(-sq((R.x+.34)/(.029+.23*blur)))*smoothstep(-.4,.57,R.z);
  float hotspot=pow(max(0.,dot(n,normalize(L+V))),3.+5.7/(blur*blur));
  float edge=pow(max(0.,1.-sat(dot(n,V))),4.);
  vec3 spec=(vec3(.8,.902,1.)*(.73*streak+.74*reflected+skybox) + vec3(1.,.95,.83)*hotspot*1.95);
  spec*=mix(.032,.73,metal)*(1.17-blur)+edge*.11;
  float fade=mix(shadow*(1.-smoothstep(8.,20.5,-s.x)*.975),1.,inspection);
  float radius=length(s.yz);
  float body=smoothstep(.01,1.05,-s.x);
  if (s.x<-.45 && radius>3.02 && kind!=5 && kind!=3) {
    float drag=rand(vec2(vLocal.y*2.,.42));
    float rust=smoothstep(.425,.82,b.g*.381+clouds*1.93+.294*fleck+.25*drag);
    base=mix(base,vec3(.247,.136,.077),rust*.874);
    base*=.94+.19*drag;
    spec*=.52-.47*rust;
  }
  float tunnelInside=smoothstep(2.89,3.07,radius)*smoothstep(7.9,9.15,-s.x);
  if(kind==3 && s.x < -6.91) {
    float joint=abs(fract((-s.x-6.91)/1.2+.5)-.5);
    float seam=smoothstep(.004,.047,joint);
    base*=.46+.58*seam;
    light+=vec3(.362,.288,.22)*(.62+.38*n.y);
    ao=.318+.682*ao;
    spec*=.244;
  }
  float dark=1.-body*(.414+.152*sat(1.-ns.z))*(1.-smoothstep(1.8,2.72,s.z));
  float rear=smoothstep(11.4,21.,-s.x);
  float fog=exp(-abs(s.y-1.64))*.022*(1.-rear);
  light*=dark*(1.-.27*tunnelInside);
  spec*=.73*dark;
  if(kind==5) {
    // Light reaching the packed face through a moving spoke pattern.
    if(s.x>-.55) {
      vec2 hit=s.yz+vec2(.173,-.073);
      float a=atan(hit.y,hit.x)-cutterAngle;
      float opening=smoothstep(.272,.528,abs(sin(a*3.))*length(hit)*.333);
      float rim=smoothstep(.9,1.32,radius)*(1.-smoothstep(2.62,2.89,radius));
      light*=.137+.476*opening*rim;
      light*=1.-arrival*.76;
      spec*=.34;
      base*=.896+fleck*.571;
      ao*=.812+.142*clouds;
    } else if(s.x>-1.7) {
      float contact=smoothstep(-1.644,-1.329,s.x)*(1.-smoothstep(-.86,-.41,s.x));
      light*=(.52+1.154*contact)*(1.-.323*displaced);
    }
  }
  // Grazing light catches the exposed turns of the screw.
  float screwDist=abs(s.y+2.18+.416*(s.x+1.257));
  float helix=(1.-smoothstep(.428,.783,screwDist))*(1.-smoothstep(.51,.83,abs(s.z-.175)));
  helix*=smoothstep(-9.46,-8.96,s.x)*(1.-smoothstep(-2.443,-1.54,s.x));
  light+=vec3(.94,.536,.186)*helix*(.49+.51*max(0.,ns.z));
  spec+=vec3(.095,.074,.043)*metal*helix;
  if(s.x>-.45) {
    float falloff=smoothstep(-1.5,2.75,s.y-s.z*.33);
    light*=.59+.69*falloff;
    spec*=.72+.393*falloff;
  }
  if(closeUp>.001&&s.x>-.497){
    float grit=smoothstep(-.61,.094,s.x)*closeUp;
    light+=vec3(.64,.43,.282)*grit*sat(dot(ns,normalize(vec3(.43,.64,.42))));
    if(kind==5) {
      float cut=(1.-smoothstep(.372,.686,s.x))*smoothstep(-.52,-.341,s.x);
      light+=vec3(1.842,.967,.36)*cut*(.522+.478*ns.y);
      light*=.83+.17*sat(.67+ns.z);
    }
    spec+=vec3(.05,.04,.03)*grit*metal;
  }
  if(kind==17){
    base=vec3(.74,.438,.171)*(.902+.31*fleck+.644*clouds+.363*fine);
    base=mix(base,vec3(.384,.182,.067),smoothstep(.53,.683,clouds+b.g+.25*fleck));
    n=bent(n,(a.ba+b.ba-1.),1.8);
    light=vec3(.679,.463,.303)+vec3(1.37,1.25,.94)*sat(dot(ns,vec3(.241,.772,.668)));
    spec*=.112;
    ao=.84+.16*vColor.a;
    fade=1.;
  }
  if(inspection>.0){
    vec3 d=s-follow;
    vec3 lamp=follow+vec3(.589,1.02,1.443);
    light+=inspection*(lampLight(ns,lamp-s,2.64)+vec3(.183,.207,.24)*(.43+.56*n.y));
    if((kind==5||kind==17)&&s.x< -9.38){
      // Damp, broken faces catch a narrow reflection of the work strip.
      vec3 eye=mat3(machineFrame)*V;
      vec3 bulb=s.x< -19.?vec3(-21.12,1.572,-.781):lamp;
      vec3 halfV=normalize(eye+normalize(bulb-s));
      // Sample three perpendicular planes in the rock's own coordinates.
      // A thin flake can face any way as it comes off the belt.
      #ifdef USE_INSTANCING
        vec3 q=vLocal*.29;
      #else
        vec3 q=vLocal*(kind==17?.377:2.414);
      #endif
      vec4 xy=texture2D(grain,q.xy),yz=texture2D(grain,q.yz),zx=texture2D(grain,q.zx);
      vec3 grainN=vec3(xy.b+zx.a,xy.a+yz.b,yz.a+zx.b)-1.;
      float gloss=sat(dot(normalize(ns+.518*grainN),halfV));
      float noise=xy.g+yz.g+zx.g-1.5;
      float wet=smoothstep(-.19,.147,noise+.17*fine);
      if(kind==5){
        base=mix(base,vColor.rgb*(.952+.83*noise+.621*(xy.r+yz.r+zx.r-1.5)),.637)*(.986-.179*wet);
        ao*=.427+.642*sqrt(vColor.a);
        spec*=.62;
      }
      if(kind==17)base*=.962-.119*wet+.29*noise;
      spec+=vec3(.913,.809,.661)*(.018*pow(gloss,12.)+.317*pow(gloss,58.))*(.216+wet);
    }
    if(kind!=17)light*=1.-inspection*.659*exp(-dot2((d.xy+vec2(0.,.137))/.227))*(1.-smoothstep(.01,.28,d.z));
    float beads=fract((s.x+seconds*3.25)*3.);
    if(s.x< -10.1&&s.x> -20.44 && s.y>.422&&s.y<.483&&kind!=5&&kind!=17)
      light+=vec3(.714,.511,.382)*smoothstep(.86,.946,beads)*inspection;
  }
  if(advancing>.0) {
    float rod=smoothstep(-6.999,-6.859,s.x)*(1.-smoothstep(-5.1,-4.997,s.x));
    #ifdef JACK
      float chrome=step(-6.61,s.x)*(1.-step(-5.229,s.x));
      light=mix(light,light*.367+vec3(.177,.193,.226)+vec3(.542,.418,.277)*rod,advancing);
      float band=exp(-sq((ns.y-.54)*7.))+.53*exp(-sq((ns.y+.714)*9.));
      spec+=vec3(.534,.571,.64)*chrome*band*advancing;
      base=mix(base,base*vec3(.786,.828,.866),advancing*chrome);
      base=mix(base,vec3(.905,.63,.233),advancing*.753*(1.-chrome)*step(s.x,-5.16));
    #endif
    if(kind==3)light+=vec3(.583,.498,.384)*advancing;
    light+=lampLight(ns,vec3(-5.,.3,3.57)-s,2.46)*advancing;
    float contact=exp(-sq((s.x+6.858)*4.648));
    light+=vec3(1.35,.715,.194)*contact*advancing;
    float strokeEnd=-6.917+stride;
    float gap=smoothstep(-6.862,-6.813,s.x)*(1.-smoothstep(strokeEnd-.047,strokeEnd,s.x));
    if(length(s.yz)>3.024&&length(s.yz)<3.15&&abs(s.y)>2.623) {
      light*=1.-advancing*gap*.813;
      spec*=1.-advancing*gap*.78;
    }
  }
  #ifdef PIT
    fade=.59+.33*smoothstep(-1.01,3.3,p.y);
    float streaks=bump(vLocal.zy*vec2(.69,.083));
    float water=smoothstep(-.06,.631,streaks+.17*fleck+.476*clouds+.21);
    float seam=abs(fract(vLocal.z*.47)-.5);
    float grunge=.96+.29*clouds+.24*fleck+.18*fine-.45*water;
    grunge*=.82+.18*smoothstep(.001,.027,seam);
    base*=grunge;
    light=vec3(.22,.232,.257)+vec3(1.096,.839,.656)*(.044+.956*direct);
    float block=1.-smoothstep(3.07,4.157,length(s.yz+vec2(.328,.193)));
    fade*=1.-.86*block*smoothstep(.317,1.11,-s.x);
    if(s.y< -3.83) fade*=.36+.317*smoothstep(0.,5.3,s.x);
    if(abs(s.z)>4.) light*=.88;
    if(kind==3) spec*=.09;
    if(kind==5) {
      float key=.116+max(0.,dot(n,normalize(vec3(.49,.74,-.27))));
      light=vec3(.988,.724,.436)*key;
      spec*=.46;
      fade=.44+.56*smoothstep(-.66,.54,s.x);
    }
    float flood=exp(-sq((abs(s.z)-3.86)/1.611)-sq((s.y+1.372)/1.523));
    light+=vec3(.76,.46,.24)*flood;
    if(s.y < -3.995 && kind==3 && ns.y>.8) {
      vec2 xy=s.xz;
      float puddle=smoothstep(-.17,.086,bump(xy*.053)+bump(xy*.617)*.097);
      float ripple=bump(xy*vec2(.413,.097));
      float streakLight=exp(-sq((abs(s.z)-3.73+.32*ripple)/.668));
      base=vec3(.243,.212,.181)*(.93+.38*rand(xy*.271)+.48*ripple);
      spec+=vec3(.981,.791,.46)*puddle*(.053+.727*streakLight);
      ao=.86;
      fade=.369+.369*smoothstep(.3,8.3,s.x);
    }
    fog=0.;
  #endif
  vec3 color=sqrt(max(vec3(0.),(base*base*light+spec)*ao*ao*fade))+vec3(fog,.78*fog,.56*fog);
  if(arrival>0.){
    float beam=smoothstep(-.041,.217,s.y+s.z*.61+.36)*exp(-sq((s.z-1.7-s.y*.42)/2.54));
    color+=vec3(.159,.098,.049)*beam*arrival;
    color*=1.-.239*arrival*(1.-smoothstep(-3.81,.12,s.y));
  }
  gl_FragColor=vec4(printColor(color),1.);
}`

const neighbourhood = `
uniform sampler2D townShade, closeShade, porcelain;
uniform mat4 townLight, closeLight;
uniform vec3 sun;
uniform vec2 table;
// Receiver-plane depth correction keeps the table free of parallel self-shadow
// lines even where the sun just skims a glazed rim.
float pcf(sampler2D depths,vec3 p,float dx,float bias) {
  vec3 u=dFdx(p),v=dFdy(p);
  float det=u.x*v.y-u.y*v.x;
  vec2 slope=abs(det)>1e-17?clamp(vec2(u.z*v.y-u.y*v.z,u.x*v.z-u.z*v.x)/det,-2.,2.):vec2(0.);
  float w=0.;
  for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) {
    vec2 at=(floor(p.xy/dx+vec2(float(x),float(y)))+.5)*dx;
    float z=texture2D(depths,at).r;
    w+=smoothstep(-bias*.5,bias*.5,z-p.z-dot(slope,at-p.xy)+bias);
  }
  return w/9.;
}
float shadows(vec3 normal) {
  vec3 t=(townLight*vec4(vWorld+normal*.008,1.)).xyz*.5+.5;
  vec3 f=(closeLight*vec4(vWorld+normal*.00023,1.)).xyz*.5+.5;
  float shade=max(abs(t.x-.5),abs(t.y-.5))<.5 ? pcf(townShade,t,1./2048.,.00019) : 1.;
  float dist=max(abs(f.x-.5),abs(f.y-.5));
  if(dist>.49 || f.z<=0. || f.z>=1.) return shade;
  float close=pcf(closeShade,f,1./1024.,.000162);
  return mix(close,shade,smoothstep(.45,.49,dist));
}
float lines(float x,float width){
  float s=abs(fract(x+.5)-.5);
  return 1.-smoothstep(width,width+max(fwidth(x),.001),s);
}
vec3 reflection(vec3 r) {
  float sky=smoothstep(.08,.74,r.y);
  float roof=smoothstep(.38,.443,r.y+.22*sin(r.x*4.)+.083*bump(r.xy));
  vec3 env=mix(vec3(.078,.036,.022),vec3(.47,.32,.19),sky);
  env=mix(env,vec3(1.,.859,.654),roof*.88);
  float tree=smoothstep(.01,.129,bump(r.xy*.65)+.099*rand(r.xy*.32)+r.x*.31);
  return mix(env,env*vec3(.31,.36,.33),tree*.76);
}
void main(){
  int kind=int(vKind+.5);
  vec3 p=vWorld, n=normalize(vNormal);
  vec3 V=normalize(cameraPosition-p+vec3(0.,vShift,0.));
  vec3 pos=vLocal;
  vec2 q=p.xz-table;
  vec2 uv = abs(n.y)>.7 ? pos.xz : abs(n.z)>.6 ? pos.xy : pos.zy;
  vec4 m=texture2D(grain,uv*.73);
  vec3 base=vColor.rgb;
  float ao=.24+.76*vColor.a;
  float cloud=m.g-.5,grainy=m.r-.5;
  float gloss=.037,rough=.59;
  float direct=shadows(n);
  float ndl=max(0.,dot(n,sun));
  if(kind==4){gl_FragColor=vec4(1.,.89,.62,1.);return;}
  if(kind==6){
    // Curved latewood lines, torn fibres, end grain and thin varnish.
    bool top=abs(n.y)>.68;
    float plank=floor(pos.z/.121);
    float dip=bump(pos.xz*vec2(.44,2.04));
    float radial=length(vec2(pos.z+.014*sin(pos.x*7.+plank*3.)+.015*dip,.053+.09*cos(plank*21.)+.02*pos.x));
    if(abs(n.x)>.82) radial=length(pos.zy-vec2(.034+.121*plank,-.058));
    float late=radial*232.+2.14*dip;
    float fiber=bump(vec2(pos.x*.942,radial*59.624));
    float line=lines(late,.049)*.173;
    float rub=rand(uv*5.)*.124;
    base*=.99-line+.366*dip+fiber*.51+grainy*.115+rub;
    base*=vec3(.97,1.133,1.342);
    if(top) {
      ao*=1.-.8*spot(q,vec2(.049))-.17*spot(q,vec2(.116,.084));
      ao*=1.-.78*spot(q-vec2(.207,-.121),vec2(.082));
      ao*=1.-.78*spot(q-vec2(-.442,-.185),vec2(.157));
    }
    gloss=.066; rough=.29+.12*dip+.18*fiber;
    n=bent(n,vec2(.06*fiber,fiber*.17),1.);
  } else if(kind==7){
    gloss=.43; rough=.172;
    float angle=atan(pos.z,pos.x), h=pos.y;
    if(h>.012 && h<.073 && dot(n.xz,pos.xz)>0. && length(pos.xz)<.098 && base.b>.339) {
      vec2 slope=normalize(pos.xz);
      float gradient=.208+.265*exp(-max(h-.042,0.)*66.)+1.328*exp(-(h-.016)*141.);
      n=normalize(vec3(slope.x,-gradient,slope.y));
      if(h>.015 && h<.063 && base.r>.65) {
        vec2 st=vec2(angle*.477465+.351,(h-.015)/.048);
        float wash=texture2D(porcelain,st+vec2(.0008,.0034)*bump(pos.xz*21.)).r;
        float ink=smoothstep(.015,.021,h)*(1.-smoothstep(.058,.062,h))*sat(wash*(.988+.17*rand(uv*7.)+.083*bump(uv*21.)));
        base=mix(base,vec3(.055,.176,.319),ink);
      }
    }
    ndl=max(0.,dot(n,sun));
  } else if(kind==8){
    vec2 origin=pos.xz-vec2(.015,-.007);
    float d=length(origin), phase=fract(seconds*.361+.11);
    float ring=phase*.124-d;
    float wave=cos(ring*532.)*exp(-sq(ring/.024))*smoothstep(0.,.12,phase)*(1.-smoothstep(.766,1.,phase));
    wave+=.143*sin(d*345.-seconds*2.6);
    if (ripple>=0.) {
      float r=ripple*.096-d;
      wave=sin(r*521.)*exp(-sq(r/.006))*smoothstep(.01,.12,ripple)*(1.-smoothstep(.7,1.03,ripple));
    }
    vec2 outward=normalize(origin+vec2(.00001));
    float edge=smoothstep(.022,.086,length(pos.xz));
    float film=bump(pos.xz*vec2(7.,1.9)+.117*bump(pos.xz*1.37));
    float crease=sin(film*11.+pos.x*230.+pos.z*92.);
    vec2 fine=texture2D(grain, pos.xz*3.2+film*.086).ba-.5;
    vec2 slope=outward*wave*.061+edge*(.092*fine+.026*crease);
    n=normalize(n+vec3(slope.x,0.,slope.y));
    ndl=max(0.,dot(n,sun));
    base*=.886+.087*film+.029*wave+.014*crease;
    ao*=.99-.172*smoothstep(.068,.088,d);
    gloss=.33; rough=.192;
  } else if(kind==16){
    float crumb=rand(uv*2.33)+bump(uv*12.7);
    base*=.982+.219*crumb;
    ao=.71+.279*ao;
    ndl=0.;
    gloss=.009;
  } else if(kind==9){
    vec2 crustAt=pos.xz+pos.y*vec2(.31,.92);
    vec4 crust=texture2D(grain,crustAt*8.7);
    float fleck=bump(crustAt*vec2(19.,14.));
    float pocket=smoothstep(.788,.902,crust.g+fleck*.22);
    base*=.873+.397*(crust.g-.5)+.212*fleck+.122*rand(crustAt*4.11);
    float pits=smoothstep(.658,.79,bump(crustAt*5.)+.741*fleck+.34);
    base+=vec3(.117,.079,.052)*pocket;
    base*=1.-.207*pits;
    base+=vec3(.014,.027,.016)*fleck;
    n=bent(n,crust.ba-.5,.751+pocket*.81+1.51*pits);
    gloss=.035+smoothstep(.091,.384,fleck)*.148; rough=.303;
    ndl=max(0.,dot(n,sun));
  } else if(kind==10){
    float grid=lines(pos.x*28.+pos.z*6.,.021)+lines(pos.z*28.-pos.x*6.,.021);
    base*=.92+grainy*.1;
    if(base.r>.8&&length(pos)<.75) base=mix(base,vec3(.294,.289,.212),sat(grid*.54));
  } else if(kind==11) {
    vec2 wall=uv+vec2(cloud*.037,cloud*.018);
    float y=wall.y/.107,x=wall.x/.294+mod(floor(y),2.)*.5;
    float grout=max(lines(x,.017),lines(y,.036));
    float fired=rand((floor(vec2(x,y))+.5)/512.);
    base*=.97+fired*.231+cloud*.244+grainy*.16;
    base=mix(base,vec3(.69,.577,.446),grout*.62);
    n=bent(n,vec2(fired*.26,grout*-.32)+.48*(m.ba-.5),.84);
  } else if(kind==12){
    float reflected=smoothstep(.22,.35,uv.y*.09+.168*cloud+.103*sin(p.x*.61));
    base=mix(base,vec3(.655,.66,.624),reflected*.57);
    gloss=.43;
  } else if(kind==13){
    ndl=.26+.86*abs(dot(n,sun));
    direct=.18+.82*direct;
    base*=1.103+.19*cloud;
    base+=vec3(.129,.092,.015)*smoothstep(2.66,5.,p.y-roadHeight)*direct;
    ao*=.5+.64*smoothstep(2.24,5.4,p.y-roadHeight);
  } else if(kind==14){
    base*=.84+.763*bump(uv*vec2(6.,.5))+.21*grainy;
  } else {
    base*=.937+.24*cloud+.231*grainy;
    gloss=kind==1?.42:.031;
  }
  vec3 r=reflect(-V,n);
  float reflected=pow(1.-sat(dot(n,V)),4.);
  float spec=pow(max(0.,dot(n,normalize(sun+V))),6.+8./(rough*rough));
  vec3 lit=vec3(.277,.34,.432)*(.749+.439*n.y)+vec3(.109,.077,.04)*(1.-n.y);
  lit+=vec3(2.399,1.729,1.07)*ndl*direct;
  if(kind==16)lit+=vec3(.715,.548,.367);
  if(kind==7 || kind==8) lit+=vec3(.247,.168,.104);
  if (pos.y>0.&&p.y>roadHeight+.09) {
    vec3 toLight=p-vec3(table.x-1.56,roadHeight+1.91,-1.365);
    float nearStall=exp(-dot(toLight*vec3(.48,.96,.73),toLight*vec3(.48,.96,.73)));
    lit+=vec3(.66,.291,.096)*nearStall;
  }
  // Sunrise reaches the upper storeys first. A few rooms still have their lights on.
  float upper=smoothstep(1.65,3.64,p.y-roadHeight+.117*mod(p.x+5.,6.));
  if(p.z< -3.24) {
    lit+=vec3(1.37,.864,.454)*upper*(.271+.74*direct);
    lit+=vec3(.174,.225,.301)*(.4+.6*upper);
    ao=mix(ao,.562+.448*ao,upper);
    if(kind==12 && vColor.r>.659) {
      float curtain=.68+.28*smoothstep(.14,.74,fract(1.63*pos.x));
      gl_FragColor=vec4(vec3(1.,.711,.412)*curtain+vec3(.086,.067,.052),1.);
      return;
    }
  }
  if(kind==10&&p.y>roadHeight+1.94){
    vec2 footprint=q+vec2(.134,.959);
    float sleeping=dot2(footprint*vec2(2.923,3.317));
    float flattened=dot2((footprint+vec2(.05,-.063))*vec2(3.46,4.14));
    ao*=.216+.784*smoothstep(.537,1.457,sleeping);
    ao*=1.-.386*exp(-flattened);
  }
  vec3 col=base*base*lit;
  col+=vec3(1.32,.846,.511)*spec*gloss*direct*3.6;
  if(gloss>.1) col+=reflection(r)*gloss*(.085+reflected*.64);
  if(kind==8){
    float envline=smoothstep(.44,.47,r.x)*(1.-smoothstep(.71,.724,r.x));
    float bar=smoothstep(.099,.116,r.y)*(1.-smoothstep(.373,.396,r.y));
    col+=vec3(1.,.931,.799)*(.56*envline*bar+.116*bar);
    col+=vec3(.89,.863,.78)*(.242*envline+.067)*smoothstep(.25,.43,r.y);
    col*=vec3(.91,.881,.81)*(.91+.09*smoothstep(-.25,.41,r.x));
  }
  if(kind==7){
    float highlight=exp(-sq((r.x+.73)/.096))*smoothstep(.12,.88,r.y);
    col+=vec3(.83,.92,1.)*(.67*highlight+.19*reflected);
    col+=vec3(1.,.92,.87)*exp(-sq((r.x-.94)/.043))*exp(-sq((r.y+.43)/.183))*.47;
    col*=.83+.17*n.y;
  }
  col=sqrt(max(vec3(0.),col))*ao;
  if(p.z < -.92 || p.y > roadHeight+1.08) {
    float rim=exp(-sq((p.x-.563-.29*(p.y-roadHeight))/2.769));
    col*=vec3(1.13,1.11,1.067);
    col+=vec3(.33,.205,.097)*rim*(.31+.653*smoothstep(.14,3.36,p.y-roadHeight));
  }
  float haze=1.-exp(-max(0.,-p.z-1.2)*.029);
  col=mix(printColor(col),vec3(1.,.838,.631),haze*.95);
  gl_FragColor=vec4(col,1.);
}`

const earth = `
uniform vec2 planeEye;
// The texture lives in section coordinates so its grains move with the cut.
vec3 hash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1335,.1147,.1573));
  q+=dot(q,q.yzx+31.12);
  return fract((q.xxy+q.yzz)*q.zyx);
}
// River gravel in a matrix of smaller grains. Height and split faces determine
// the half-shadow, rather than photographing a layer and stretching it.
vec3 pebbles(vec2 p,vec3 brown,float density,float wet){
  vec2 g=floor(p), f=fract(p);
  vec3 c=brown;
  for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) {
    vec2 off=vec2(float(i),float(j));
    vec3 h=hash(g+off);
    if(h.z<=1.03-density) continue;
    vec2 z=f-off-.19-.62*h.xy;
    z.x+=z.y*(h.x-.5)*.73;
    z.y*=1.+.89*h.y;
    float r=.034+.451*h.z*h.z;
    // The warp below is at least .787. Beyond sqrt(3.5) radii even the
    // outermost shadow (d = 1.47) cannot reach this sample.
    if(dot(z,z)>3.5*r*r) continue;
    float d=length(z)/r*(.93+.086*sin((z.x+z.y)*12.+h.x*10.)+.057*cos((z.x-z.y)*16.+h.y*10.));
    float vis=smoothstep(1.03-density,1.12-density,h.z);
    c*=1.-vis*.35*(1.-smoothstep(.71,1.47,d));
    if (d<1.02) {
      float l=clamp((z.y-z.x*.61)/r,-1.,1.);
      vec3 rock=mix(vec3(.25,.18,.129),vec3(.647,.554,.437),h.x);
      rock=mix(rock,vec3(.254,.245,.221),smoothstep(.64,.93,h.y));
      rock*=.798+.56*l-.191*d*d;
      rock=mix(rock,brown,.334);
      rock+=vec3(.376,.373,.347)*wet*smoothstep(.61,.88,l)*smoothstep(.38,1.,h.x);
      c=mix(c,rock,vis*(1.-smoothstep(.81,1.025,d)));
    }
  }
  return c;
}
void main(){
  // The shoulder behind the shell recedes many metres in little screen space.
  // Lay the grain out on the vertical plane of the section, then sample it in
  // the undeformed pose. A change in ground level still carries the grains.
  vec2 origin=vec2(0.,planeEye.x);
  vec2 p=origin+(vWorld.xy-origin)*(planeEye.y-.89)/(planeEye.y-vWorld.z);
  p=mix(vWorld.xy,p,smoothstep(3.1,8.7,-vWorld.x));
  vec2 plan=(machineFrame*vec4(vWorld,1.)).xy;
  p=mix(p,plan,advancing);
  float height=mix(roadHeight-.207-p.y,4.4-p.y,advancing);
  vec2 u=vec2(p.x,height);
  vec4 rough=texture2D(grain,u*.071);
  vec4 near=texture2D(grain,u*.41+rough.ba*.042);
  float clod=rough.g-.5, fine=near.r-.5;
  float flow=.413*sin(p.x*.633+.61)+.22*sin(p.x*1.177)+.34*clod;
  float f=height+flow*.323+clod*.461+(near.g-.5)*.189;
  vec2 layer=vec2(p.x*.037+clod*.028,f*.347);
  float veins=bump(layer), grit=bump(u*.93+rough.zy*.26);
  float crack=bump(layer*vec2(.42,.66))*1.7+veins*.719+.109*fine;
  float dust=rand(u*.137);
  float clay=smoothstep(.414,.56,f+veins*.107);
  float sandy=smoothstep(1.239,1.416,f+veins*.615+flow*.426);
  float wet=1.-smoothstep(-2.6,-1.71,p.y-clod*.67+veins*.5+flow*.756);
  float band=1.-smoothstep(2.097,2.386,f+veins*.218+flow*.614);
  vec3 base=mix(vec3(.322,.252,.188),vec3(.62,.345,.203),clay);
  base=mix(base,vec3(.749,.522,.333),sandy);
  base=mix(vec3(.432,.295,.217),base,band);
  float ochre=smoothstep(.04,.39,veins+.28*flow+clod+.25*bump(layer*1.91));
  base=mix(base,vec3(.761,.522,.331),.49*ochre);
  float chalk=smoothstep(.224,.43,crack+.09*grit);
  base+=vec3(.145,.117,.087)*chalk;
  base=mix(base,vec3(.266,.231,.204),wet*.921);
  float loam=.97+veins*.81+clod*.77+.39*(near.g-.5)+grit*.36;
  float bedding=(bump(layer*vec2(1.3,2.3)+vec2(grit*.036,0.)));
  base*=clamp(loam+.68*bedding,.42,1.42);
  float pore=1.-smoothstep(-.47,-.284,near.g-.56+fine*.38);
  base*=1.-.506*pore;
  vec2 cell=p+vec2(clod*.151,veins*.056)+.65*(near.ba-.5)*.183;
  base=pebbles(cell*vec2(2.6,3.7),base,.047+.343*(1.-clay)+.937*wet,.88*wet);
  base=pebbles(cell*vec2(11.,13.),base,.093+clod*.58+.75*wet+.642*(1.-clay),wet);
  base*=.963+dust*.644+fine*.398;
  float d=length(vec2(max(p.x-.19,0.)*1.61,p.y))-3.13;
  float contact=.35+.72*smoothstep(-.11,.52,d+clod*.163+fine*.09);
  float local=.327+.601*exp(-dot2((p-vec2(-.67,.64))/vec2(7.473,7.341)));
  local+=.273*exp(-dot2((p-vec2(-9.,2.75))/vec2(6.38,5.45)));
  float sheen=smoothstep(.193,.298,near.a-.5+fine*.133+clod*.126);
  vec3 color=base*(.89+.91*(near.a-rough.b))+vec3(.427,.414,.399)*sheen*(.32+.77*wet);
  color*=contact*local*(.62+.43*smoothstep(.024,.344,height));
  float lightLeak=exp(-sq((p.x+2.964)*.37)-sq((p.y+3.277)*2.066));
  color+=vec3(.29,.154,.078)*(.261+sheen*2.)*lightLeak*wet;
  color+=vec3(.125,.132,.137)*wet*max(0.,grit+.2*dust)*local;
  gl_FragColor=vec4(printColor(color),1.);
}`

export type Uniforms = Record<string, T.IUniform>
export function finish(uniforms: Uniforms, zone: 'CITY' | 'SOIL' | 'MACHINE' | 'JACK' | 'PIT') {
  return new T.ShaderMaterial({
    uniforms,
    defines: { [zone]: 1 },
    vertexShader: vertex,
    fragmentShader: common + (zone === 'CITY' ? neighbourhood : zone === 'SOIL' ? earth : machinery),
    side: zone === 'MACHINE' || zone === 'JACK' ? T.FrontSide : T.DoubleSide,
  })
}
