/** The sky and the mirror use the same horizontal, off-centre projection. */
export const screenVertex = `
  varying vec2 st;
  void main(){st=uv;gl_Position=vec4(position.xy,1.,1.);}
`

export const weather = `
  uniform sampler2D grain;
  uniform vec2 size, centre;
  uniform float scale, baseline, cloud, time, power, opening, zoom, flare, adaptation;
  uniform float interior, charge, retreat;
  uniform vec4 aperture;
  uniform vec2 strike;
  float sat(float a){return clamp(a,0.,1.);}
  float sq(float a){return a*a;}
  float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
  float n(vec2 p){return texture2D(grain,p/256.).r;}
  float mist(vec2 p){
    return n(p)*.52+n(p*2.07)*.28+n(p*4.3)*.13+n(p*8.9)*.07;
  }
  vec3 horizon(vec2 p) {
    float band=exp(-abs(p.y)*14.);
    float light=exp(-sq((p.x-.16)*1.6));
    return mix(vec3(.104,.147,.198),vec3(.674,.391,.236),light*band*.78)
      +vec3(.054,.066,.076)*power*exp(-sq((p.x-strike.x)*4.2));
  }
`

export const skyFragment =
  weather +
  `
  uniform sampler2D farCloud, towerCloud, nearCloud;
  varying vec2 st;
  vec3 layer(vec3 sky,vec4 field, vec2 p, float k, float internal, float under) {
    vec3 energy=field.rgb*field.rgb;
    float rim=energy.r;
    vec3 tone=vec3(.041,.061,.087)*k;
    vec3 upper=mix(vec3(.46,.51,.591),vec3(.683,.708,.757),smoothstep(.46,1.13,p.y)*.89);
    tone+=upper*rim;
    tone+=vec3(.802,.838,1.)*energy.g*internal;
    tone+=vec3(.902,.952,1.)*energy.b*under;
    tone+=vec3(.33,.37,.41)*(.14+.86*rim)*power*.15;
    return mix(sky,tone,field.a);
  }
  void main(){
    vec2 px=vec2(st.x,1.-st.y)*size;
    vec2 p=(centre-px)*vec2(-1.,1.)/size.y;
    if(p.y<-.026){gl_FragColor=vec4(horizon(p),1.);return;}
    vec2 s=vec2(px.x-centre.x,baseline-px.y)/scale;
    s.x+=.58*retreat;
    float t=.16*sin(time*.057);
    vec2 small=vec2(p.x+t,p.y);
    float fleck=mist(small*vec2(44.,83.));
    float cirrus=mist(small*vec2(3.14,16.2)+vec2(0.,p.x*.8+fleck*.69));
    float h=max(0.,p.y+.032*(cirrus-.55));
    vec3 sky=mix(horizon(p),vec3(.032,.047,.085),pow(sat(h*1.47),.76));
    sky+=vec3(.152,.107,.063)*exp(-abs(p.y)*19.);
    sky+=vec3(.085,.093,.112)*(cirrus-.46)*1.48;
    sky+=vec3(.07,.09,.12)*exp(-dot(s*vec2(1.,.7),s*vec2(1.,.7)));
    float base=smoothstep(-.1,.14,s.y);
    vec2 uv=(s+vec2(1.7,.12))/vec2(3.4,1.5);
    // Differential wind in the three depths. Source fields were integrated
    // through 3D volume density along view, sky and lightning rays.
    float noiseA=mist(s*8.9+vec2(t,0.));
    vec2 eddies=(vec2(fleck,noiseA)-.5)*.013;
    vec2 drift=vec2(.049*sin(.06*time),.01*sin(.048*time));
    vec2 q=(px-aperture.xy)/max(aperture.zw,vec2(1.));
    float depth=interior>0.?length(q)+.26*(noiseA-.48)+.18*(fleck-.48):3.;
    float cavity=interior*(1.-smoothstep(.71,1.23,depth));
    uv.x-=sign(q.x)*min(abs(q.x),.75)*.143*cavity;
    vec4 far=texture2D(farCloud,uv+eddies+drift*.13);
    vec4 mid=texture2D(towerCloud,uv+eddies*.6+drift*.22);
    vec4 low=texture2D(nearCloud,uv+eddies*.42+drift*.54);
    float margin=1.-smoothstep(.445,.496,max(abs(uv.x-.5),abs(uv.y-.5)));
    far.a*=margin;mid.a*=margin;low.a*=margin;
    float bright=.22+1.44*cloud;
    if(retreat>.001){
      vec2 uvStar=p*99.;
      vec2 cell=floor(uvStar);
      vec2 jitter=vec2(hash(cell*vec2(.718,.439)+.12),hash(cell.yx*vec2(1.25,.619)+.34));
      vec2 d=fract(uvStar)-.5-.53*(jitter-.5);
      float key=hash(cell+floor(jitter*51.));
      float star=step(.916,key)*exp(-dot(d,d)*mix(79.,29.,jitter.x))*(.36+.59*hash(floor(uvStar)+5.));
      sky+=vec3(.79,.858,1.)*star*smoothstep(.11,.46,p.y)*smoothstep(-.39,.13,p.x)*retreat;
    }
    float bounce=(.32+.4*cloud)*opening+flare*.11;
    float under=power*(.052+1.25*smoothstep(.48,.985,flare))*exp(-sq((s.x-.055)*1.27));
    sky=layer(sky,far,s,1.58,bright*.67,.29+under*.5);
    sky=layer(sky,mid,s,1.,bright*1.31,bounce+under);
    sky=layer(sky,low,s,.77,bright*.58,bounce*.54+under*1.07);
    float storm=smoothstep(-.08,.15,s.y)*max(mid.a,far.a);
    sky+=vec3(.078,.091,.113)*storm*(noiseA-.52);
    // Broken horizontal scud, and translucent curtains falling at an angle
    // from different parts of the cloud base.
    float rail=mist(vec2(5.*p.x+t,13.*p.y+noiseA*1.9+fleck*.38));
    rail=.7*rail+.3*mist(s*vec2(12.,29.)+vec2(18.,13.));
    float haze=smoothstep(.37,.81,rail+.17*(fleck-.5))*exp(-sq((p.y-.20)/.156));
    sky=mix(sky,vec3(.043,.063,.085),.45*haze);
    float shaft=p.x-.085*p.y + t*.32 + (.011*noiseA+.008*fleck)*p.y;
    float shower=mist(vec2(shaft*5.1,1.72*p.y));
    float streak=mist(vec2(shaft*153.+fleck*.19,p.y*5.));
    float rain=smoothstep(.35,.79,.72*shower+.28*streak);
    float veil=(1.-smoothstep(-.09,.17,s.y))*smoothstep(-.08,.215,p.y+.038);
    vec3 curtain=vec3(.084,.106,.149)+vec3(.027,.038,.062)*power;
    sky=mix(sky,curtain,veil*(rain*.475+.079));
    sky+=vec3(.121,.161,.238)*veil*(.225+.25*rain)*cloud;
    float fog=exp(-sq((p.x-strike.x+.08*p.y)*2.81));
    sky+=vec3(.043,.057,.084)*fog*power*(.46+veil*.59+rain*.24);
    // A second bank very close to the camera breaks the open corners.
    float fringe=smoothstep(.44,.79,rail*.61+noiseA*.39-.15*base);
    sky=mix(sky,vec3(.033,.049,.075),fringe*smoothstep(.37,.89,abs(p.x)));
    sky+=vec3(.069,.087,.101)*power*exp(-length((p-strike)*vec2(7.,3.1)));
    sky*=1.-.37*adaptation;
    if(interior>.001){
      float eddy=mist(vec2(q.x*2.5,q.y*2.9+t)+noiseA*.69);
      float ice=1.-smoothstep(-.74,.30,q.y+.28*(eddy-.5));
      vec3 vapour=mix(vec3(.071,.155,.24),vec3(.159,.14,.138),ice);
      vapour+=vec3(.094,.122,.159)*(eddy-.26);
      float plume=exp(-sq((q.x-.109*sin(2.3*q.y+time*.37))*1.91));
      vapour+=vec3(.067,.096,.126)*plume*(.85+.83*fleck);
      float graupel=exp(-sq((q.y-.675)*3.43)-sq(q.x*1.28));
      float crystals=exp(-sq((q.y+.65)*3.42)-sq(q.x*1.42));
      vapour+=charge*(vec3(.45,.252,.081)*crystals+vec3(.171,.318,.494)*graupel)*(.38+.74*cloud);
      float edges=exp(-sq((depth-1.)*5.3));
      sky+=edges*vec3(.146,.181,.226)*interior*(.7+.8*noiseA);
      sky=mix(sky,vapour,cavity);
    }
    // Gentle shoulder keeps detail in the illuminated underside.
    sky=.69*min(sky/.69,1.)+.26*(1.-exp(-max(sky-.69,0.)*3.5));
    sky+=(hash(px)-.5)*.010;
    gl_FragColor=vec4(sky,1.);
  }
`

export const backdropFragment = `
  varying vec2 st;
  uniform sampler2D vault, bolt, grain;
  uniform float opening,scale,baseline,energy,power;
  uniform vec2 size;
  uniform vec3 spark;
  uniform float clearance;
  void main() {
    vec3 sky=texture2D(vault,st).rgb;
    if(energy<.023){ gl_FragColor=vec4(sky,1.); return; }
    vec4 c=texture2D(bolt,st);
    float fine=textureLod(bolt,st,1.45).g;
    float fog=textureLod(bolt,st,3.43).b;
    float bloom=textureLod(bolt,st,5.51).b;
    float dist=textureLod(bolt,st,7.18).b;
    float cloudY=(baseline-(1.-st.y)*size.y)/scale;
    float fade=1.-smoothstep(.006,.284,cloudY);
    float clouds=smoothstep(.0,.19,texture2D(vault,st).b-.26)*.74;
    float grainy=texture2D(grain,st*size*.00081).r;
    vec2 pixel=vec2(st.x,1.-st.y)*size;
    float visible=clearance>0.?smoothstep(clearance-42.,clearance+27.,pixel.y):1.;
    float strength=mix(fade*visible,clouds*(grainy*.9+.26),opening);
    vec3 halo=mix(vec3(.47,.47,.86),vec3(.665,.732,.98),power)*(c.g*.232+fine*.225+c.b*.131+fog*.171+bloom*.162+dist*.079);
    halo+=vec3(.773,.802,1.)*c.a*.62;
    vec2 v=(pixel-spark.xy)/clamp(size.y/840.,.5,1.34);
    float ring=exp(-length(v)*.044)+.51*exp(-length(v)*.014);
    float streak=exp(-length(v*vec2(.013,.67)));
    halo+=vec3(.588,.632,1.)*(ring*.71+streak*.079)*spark.z;
    vec3 lit=sky+halo*strength*energy*(1.-sky*.91);
    vec3 core=vec3(1.)*c.r*(1.08+.36*power)*strength*energy;
    gl_FragColor=vec4(mix(lit,vec3(1.),min(core,1.)),1.);
  }
`
