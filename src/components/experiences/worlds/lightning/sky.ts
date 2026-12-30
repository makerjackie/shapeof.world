/** The sky and the mirror use the same horizontal, off-centre projection. */
export const screenVertex = `
  varying vec2 st;
  void main(){st=uv;gl_Position=vec4(position.xy,1.,1.);}
`

export const weather = `
  uniform sampler2D grain;
  uniform vec2 size, centre;
  uniform float scale, baseline, cloud, time, power, opening, zoom, flare;
  uniform vec2 strike;
  float sat(float a){return clamp(a,0.,1.);}
  float sq(float a){return a*a;}
  float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
  float n(vec2 p){return texture2D(grain,p/256.).r;}
  float mist(vec2 p){
    return n(p)*.52+n(p*2.07)*.28+n(p*4.3)*.13+n(p*8.9)*.07;
  }
  vec3 horizon(vec2 p) {
    float band=exp(-abs(p.y)*7.);
    float light=exp(-sq((p.x-.16)*1.36));
    return mix(vec3(.193,.171,.253),vec3(.61,.366,.259),.18+light*band*.67)
      +vec3(.11,.102,.171)*power*exp(-sq((p.x-strike.x)*3.7));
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
    vec3 tone=vec3(.055,.05,.084)*k;
    vec3 upper=mix(vec3(.496,.449,.572),vec3(.753,.534,.427),smoothstep(.48,1.21,p.y)*.76);
    tone+=upper*rim;
    tone+=vec3(.726,.635,1.)*energy.g*internal;
    tone+=vec3(.669,.642,.965)*energy.b*under;
    tone+=vec3(.36,.30,.39)*(.16+.84*rim)*power*.21;
    return mix(sky,tone,field.a);
  }
  void main(){
    vec2 px=vec2(st.x,1.-st.y)*size;
    vec2 p=(centre-px)*vec2(-1.,1.)/size.y;
    if(p.y<-.026){gl_FragColor=vec4(horizon(p),1.);return;}
    vec2 s=vec2(px.x-centre.x,baseline-px.y)/scale;
    float t=.16*sin(time*.057);
    vec2 small=vec2(p.x+t,p.y);
    float fleck=mist(small*vec2(44.,83.));
    float cirrus=mist(small*vec2(3.14,16.2)+vec2(0.,p.x*.8+fleck*.69));
    float h=max(0.,p.y+.032*(cirrus-.55));
    vec3 sky=mix(horizon(p),vec3(.053,.047,.093),pow(sat(h*1.47),.76));
    sky+=vec3(.13,.094,.058)*exp(-abs(p.y)*11.);
    sky+=vec3(.08,.064,.096)*(cirrus-.46)*1.48;
    sky+=vec3(.092,.082,.129)*exp(-dot(s*vec2(1.,.7),s*vec2(1.,.7)));
    float base=smoothstep(-.1,.14,s.y);
    vec2 uv=(s+vec2(1.7,.12))/vec2(3.4,1.5);
    // Differential wind in the three depths. Source fields were integrated
    // through 3D volume density along view, sky and lightning rays.
    float noiseA=mist(s*8.9+vec2(t,0.));
    vec2 eddies=(vec2(fleck,noiseA)-.5)*.013;
    vec2 drift=vec2(.049*sin(.06*time),.01*sin(.048*time));
    vec4 far=texture2D(farCloud,uv+eddies+drift*.13);
    vec4 mid=texture2D(towerCloud,uv+eddies*.6+drift*.22);
    vec4 low=texture2D(nearCloud,uv+eddies*.42+drift*.54);
    float bright=.34+1.34*cloud;
    float bounce=(.36+.52*cloud)*opening+flare*.22;
    float under=power*(.064+.92*smoothstep(.53,1.,flare));
    sky=layer(sky,far,s,1.58,bright*.67,.29+under*.5);
    sky=layer(sky,mid,s,1.,bright*1.31,bounce+under);
    sky=layer(sky,low,s,.77,bright*.58,bounce*.54+under*1.07);
    float storm=smoothstep(-.08,.15,s.y)*max(mid.a,far.a);
    sky+=vec3(.082,.07,.121)*storm*(noiseA-.52);
    // Broken horizontal scud, and translucent curtains falling at an angle
    // from different parts of the cloud base.
    float rail=mist(vec2(5.*p.x+t,13.*p.y+noiseA*1.9+fleck*.38));
    rail=.7*rail+.3*mist(s*vec2(12.,29.)+vec2(18.,13.));
    float haze=smoothstep(.37,.81,rail+.17*(fleck-.5))*exp(-sq((p.y-.20)/.156));
    sky=mix(sky,vec3(.074,.065,.11),.45*haze);
    float shaft=p.x-.085*p.y + t*.32 + (.011*noiseA+.008*fleck)*p.y;
    float shower=mist(vec2(shaft*5.1,1.72*p.y));
    float streak=mist(vec2(shaft*153.+fleck*.19,p.y*5.));
    float rain=smoothstep(.35,.79,.72*shower+.28*streak);
    float veil=(1.-smoothstep(-.09,.17,s.y))*smoothstep(-.08,.215,p.y+.038);
    vec3 curtain=vec3(.122,.113,.167)+vec3(.083,.074,.118)*power;
    sky=mix(sky,curtain,veil*(rain*.475+.079));
    sky+=vec3(.177,.152,.305)*veil*(.225+.25*rain)*cloud;
    float fog=exp(-sq((p.x-strike.x+.08*p.y)*2.81));
    sky+=vec3(.111,.086,.177)*fog*power*(.46+veil*.63+rain*.23);
    // A second bank very close to the camera breaks the open corners.
    float fringe=smoothstep(.44,.79,rail*.61+noiseA*.39-.15*base);
    sky=mix(sky,vec3(.062,.054,.089),fringe*smoothstep(.37,.89,abs(p.x)));
    sky+=vec3(.19,.175,.295)*power*exp(-length((p-strike)*vec2(3.1,2.6)));
    // Gentle shoulder keeps detail in the illuminated underside.
    sky=.69*min(sky/.69,1.)+.26*(1.-exp(-max(sky-.69,0.)*3.5));
    sky+=(hash(px)-.5)*.010;
    gl_FragColor=vec4(sky,1.);
  }
`

export const backdropFragment = `
  varying vec2 st;
  uniform sampler2D vault, bolt, grain;
  uniform float opening,scale,baseline,energy;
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
    vec3 halo=vec3(.52,.393,.93)*(c.g*.212+fine*.21+c.b*.146+fog*.254+bloom*.357+dist*.245);
    halo+=vec3(.72,.61,1.)*c.a*.53;
    vec2 v=(pixel-spark.xy)/clamp(size.y/840.,.5,1.34);
    float ring=exp(-length(v)*.044)+.51*exp(-length(v)*.014);
    float streak=exp(-length(v*vec2(.013,.67)));
    halo+=vec3(.535,.406,.941)*(ring*.76+streak*.119)*spark.z;
    vec3 lit=sky+halo*strength*energy*(1.-sky*.91);
    vec3 core=vec3(.964,.926,1.)*c.r*1.15*strength*energy;
    gl_FragColor=vec4(mix(lit,vec3(1.),min(core,1.)),1.);
  }
`
