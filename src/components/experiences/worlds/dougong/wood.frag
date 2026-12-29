// Coordinates in mm, in the tree's own frame even when the pieces move.
uniform mat4 lamp;
uniform highp sampler2DShadow sunShadow;
uniform sampler2D sunDistance;
uniform sampler2D noiseMap;
uniform sampler2D visibility;
uniform vec3 sun;
uniform float widthMm;
uniform float sweep;
uniform float turn;
uniform float opened;
uniform vec4 stock;
uniform vec2 air;
uniform float mark;
uniform vec2 viewport;
varying vec3 P;
varying vec3 N;
varying vec3 timber;
varying vec2 lightUv;
varying float edge;
varying float endGrain;

float sat(float v) { return clamp(v,0.,1.); }
float hash(vec2 p) { return fract(52.982 * fract(dot(p,vec2(.06711056,.00583715)))); }
vec4 noiseAt(vec2 p) { return texture2D(noiseMap,(p+.5)/256.); }
float vNoise(vec2 p) {
  vec2 i=floor(p),f=p-i;
  return noiseAt(i+f*f*(3.-2.*f)).x-.5;
}
float sq(float x) { return x*x; }
float shade(vec3 n) {
  // Blocker distance controls penumbra. Offset in the plane of the
  // receiver so the wide filter doesn't stripe the lit faces.
  vec3 coord=(lamp*vec4(P+n*1.4,1.)).xyz*.5+.5;
  vec3 dx=dFdx(coord),dy=dFdy(coord);
  float det=dx.x*dy.y-dx.y*dy.x;
  vec2 slope=vec2(dx.z*dy.y-dy.z*dx.y,dx.x*dy.z-dy.x*dx.z)*sign(det)/max(abs(det),1.e-12);
  slope=clamp(slope,vec2(-1.5),vec2(1.5));
  if (min(coord.x,coord.y)<0. || max(coord.x,coord.y)>1. || dot(n,sun)<=0.) return 1.;
  float r = hash(gl_FragCoord.xy)*6.2832;
  vec2 dir=vec2(cos(r),sin(r));
  mat2 rot = mat2(-.73737,.67549,-.67549,-.73737);
  float block=0.,hits=.001;
  for(int i=0;i<5;i++){
    vec2 d=dir*.0035;
    float other=dot(texture2D(sunDistance,coord.xy+d).rg,vec2(1.,1./255.));
    float gap=coord.z+dot(slope,d)-other;
    if(gap>.0023){block+=gap;hits+=1.;}
    dir=rot*dir;
  }
  float rad=min(.014,(2.8 + (block/hits)*385.)/widthMm);
  float value=0.;
  for(int i=0;i<12;i++) {
    vec2 offset=dir*sqrt((float(i)+.5)/12.)*rad;
    value+=texture(sunShadow,vec3(coord.xy+offset,coord.z+dot(slope,offset)-.00016));
    dir=rot*dir;
  }
  return value/12.;
}
// A high side window. The mullion and the edge of the jamb are soft at
// the work surface, while the joinery itself casts much sharper shadows.
float daylight(vec3 p) {
  vec2 at=vec2(p.z-p.x*sun.z/sun.x,p.y-p.x*sun.y/sun.x);
  at.x+=.18*at.y;
  at.y+=.25*at.x;
  float sill=smoothstep(-2360.,-1090.,at.y);
  float band=1.-.47*(1.-smoothstep(14.,242.,abs(at.y+1100.)));
  float jamb=1.-.67*(1.-smoothstep(47.,280.,abs(at.x+989.)));
  float pool=(1.-smoothstep(1260.,2440.,at.x))*smoothstep(-2010.,-1220.,at.x);
  float veil=smoothstep(-970.,340.,at.x+mix(-1080.,1890.,sweep));
  float bar=1.-.59*(1.-smoothstep(63.,287.,abs(at.y-1190.+.12*at.x)));
  float transom=1.-.32*smoothstep(2270.,3120.,at.y);
  return (.048+.952*pool*sill*band*jamb*bar*transom)*mix(.465,1.,veil);
}
vec3 printLight(vec3 x) {
  x=max(x,vec3(0.));
  x = clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);
  return mix(12.92*x,1.055*pow(max(x,vec3(.0001)),vec3(.41667))-.055,step(.00313,x));
}

// One continuous cylinder of annual rings. Grain curves around a branch
// and runs through both the end cuts and the sides of the mortises.
vec3 pine(vec3 p,float seed,float end,float cutEdge,out float relief,out float roughness) {
  vec2 id=vec2(seed,seed*3.883);
  float s=p.x;
  vec2 axis=p.yz;
  vec2 heart=vec2(-99.,-52.)+noiseAt(id*23.7).rg*vec2(156.,181.);
  vec2 k=vec2(s*.65,p.y)-vec2((fract(seed*.731)-.5)*990.,(fract(seed*.552)-.5)*130.);
  float knotR=length(k);
  float knot=smoothstep(.44,.64,fract(seed*6.19))*smoothstep(-120.,40.,p.z);
  float eye=(1.-smoothstep(11.,26.,knotR))*knot;
  float flow=knot*exp(-sq(knotR*.0125));
  axis.x+=flow*k.y*1.6;
  axis+=vec2(13.*vNoise(vec2(s*.0017,seed)),10.*vNoise(vec2(seed,s*.0025)));
  axis+=.015*s*vec2(sin(seed*5.),cos(seed*14.));
  vec2 q=(axis-heart)*vec2(1.,1.085);
  float radius=length(q);
  float angular=dot(q,vec2(.77,.63));
  float ebb=vNoise(vec2(s*.003,angular*.013)+id);
  radius+=6.*vNoise(q*.017+id)+7.*ebb+1.3*vNoise(vec2(s*.008,angular*.049)+id);
  // Latewood is thin and hard. Low-pass the dark band over the pixel
  // footprint before adding the larger, irregular groups of growth rings.
  float age=radius/(7.8+1.55*sin(seed));
  float phase=age+1.02*vNoise(vec2(radius*.034,seed))+.15*vNoise(vec2(radius*.21,s*.008));
  float width=fwidth(phase);
  float saw=fract(phase);
  float line=smoothstep(.54,.84,saw)*(1.-smoothstep(.84,.995,saw));
  float heartwood=vNoise(vec2(radius*.022+.25*ebb,seed));
  float hard=.66+.56*vNoise(vec2(radius*.22,seed*5.));
  float ring=mix(.23,line,1.-smoothstep(.095,.78,width))*hard;
  float cluster=sin(phase*1.94+1.4*heartwood+seed)*(1.-smoothstep(.18,1.5,width));
  ring+=cluster*(.115+.124*end);
  float streak=dot(axis,vec2(.73,.84))+.42*radius;
  vec4 pores=noiseAt(vec2(s*.04,streak*.56)+id);
  vec4 threads=noiseAt(vec2(s*.014,streak*.181)+id.yx);
  vec4 fine=noiseAt(vec2(s*.135,streak*1.45)+id);
  float fibres=.30*(pores.z-.5)+.18*(threads.x-.5)+.26*(fine.y-.5);
  float split=smoothstep(.785,.96,pores.r)*smoothstep(.49,.78,threads.b);
  float stain=vNoise(vec2(s*.005,streak*.026)+id)*.29+.115*vNoise(q*.026);
  float nick=1.-smoothstep(.005,.054,abs(fract(streak*.034+ebb*.04)-.5));
  float value=.925-.43*ring+.34*heartwood+stain+fibres-.43*split-.35*eye;
  vec3 cut=noiseAt(p.yz*.63+id).rgb-.5;
  float cracks=abs(sin(atan(q.y,q.x+1.e-4)*4.+seed+ebb*.1))*(radius+.1);
  float check=(1.-smoothstep(.4,2.4,cracks))*smoothstep(24.,85.,radius)*smoothstep(.34,.60,threads.g);
  value*=1.-end*(.318+.6*check-.50*cut.x-.12*cut.y+.26*ring);
  value+=cutEdge*(.15+.29*threads.y);
  roughness=clamp(.495+fibres*.65+ring*.23+stain*.55-.25*cutEdge+.11*end,.25,.82);
  relief=.5*fibres+.13*ring+.25*split+.092*nick+.19*end*cut.x;
  float amber=.5+.5*sin(seed*4.37);
  vec3 tone=mix(vec3(.305,.149,.074),vec3(.571,.34,.169),amber);
  tone*=vec3(1.,1.-.19*ring+.13*stain,1.-.28*ring+.23*stain);
  return tone*value*(1.-eye*.30);
}

void main() {
  vec3 n=normalize(N),view=normalize(cameraPosition-P);
  vec2 screen=gl_FragCoord.xy/viewport;
  #ifdef SHAVING
    n*=gl_FrontFacing?1.:-1.;
  #endif
  float shadow=shade(n);
  float relief, roughness, ambient, highlight=0.;
  vec3 diffuse;
#if defined(SHAVING)
    float fibre=noiseAt(lightUv*vec2(.64,.016)).y;
    diffuse=mix(vec3(.35,.175,.071),vec3(.56,.351,.164),fibre);
    roughness=.72;
    relief=.045*fibre;
    ambient=.23+.67*smoothstep(0.,42.,P.y);
  #elif defined(TABLE)
    // Wide planks, darker and more scarred than the freshly planed arms.
    vec2 desk=mat2(.983,-.184,.184,.983)*P.xz;
    float board=floor((desk.y+202.)/547.);
    float mid=mod(desk.y+202.,547.)-273.5;
    float seam=273.5-abs(mid);
    vec3 p=vec3(desk.x*.7,mid*.72,129.);
    diffuse=pine(p,7.+board*2.33,0.,0.,relief,roughness);
    float stain=vNoise(desk*vec2(.001,.003))*.38+vNoise(desk*.0067)*.12;
    vec4 cut=noiseAt(desk*vec2(.011,.45));
    float score=smoothstep(.78,.94,cut.b)*cut.a;
    float spread=clamp(fwidth(desk.y),.34,44.);
    float gap=smoothstep(-.6*spread,1.+.6*spread,seam-2.);
    float rim=exp(-.5*sq((seam-5.)/(1.5+spread*.22)));
    float scrape=smoothstep(.835,.994,noiseAt(mat2(.018,.103,.009,-.49)*desk).x);
    float dusk=1.-smoothstep(460.,2280.,abs(P.z));
    relief+=dusk*(score*.19-.34*(1.-gap)+.07*rim);
    diffuse*=vec3(.31,.34,.38)*(.74+stain-score*.38+scrape*.28)*(.24+.76*gap+.36*rim);
    roughness=.54+score*.23+.33*stain;
    vec2 local=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*P.xz;
    vec2 foot=max(abs(local)-vec2(710.,178.),0.);
    ambient=(1.-.82*exp(-length(foot)*.019))*(1.-.49*exp(-length(foot)*.0016)*(1.-.33*opened));
  #else
    float cut=sq(endGrain);
    diffuse=pine(timber,stock.x,cut,edge,relief,roughness);
    vec3 a=texture2D(visibility,lightUv).rgb;
    ambient=sat(a.g+dot(air,max(vec2(0.),a.rb-a.g)));
    // A vermilion carpenter's mark follows only the layer in the hand.
    vec3 fleck=noiseAt(timber.yz*vec2(.13,.32)).rgb;
    float end=max(0.,stock.y-timber.x);
    float stripe=abs(end-stock.z+3.6*fleck.x-.041*timber.y);
    float wrap=1.-smoothstep(stock.w,stock.w+3.+fwidth(end),stripe);
    float pigment=mix(.54,1.,smoothstep(.06,.36,fleck.z))*(.83+.17*fleck.y);
    highlight=mark*wrap*pigment;
    diffuse=mix(diffuse,vec3(.69,.033,.012)*(.55+diffuse.r),highlight);
  #endif
  // Screen-space differential of the microscopic height field on the
  // actual surface. The end cut is visibly rougher than the side.
  vec3 dx=dFdx(P),dy=dFdy(P);
  vec3 r1=cross(dy,n),r2=cross(n,dx);
  float area=dot(dx,r1);
  vec3 bump=(dFdx(relief)*r1+dFdy(relief)*r2)*sign(area)/max(.14,abs(area));
  vec3 normal=normalize(n-1.55*bump);
  vec3 h=normalize(view+sun);
  float ndl=sat(dot(normal,sun));
  float vdn=sat(dot(view,normal));
  float radiance=daylight(P)*shadow;
  float a2=sq(sq(roughness));
  float spec=a2/max(.0001,sq(1.+(a2-1.)*sq(sat(dot(normal,h)))));
  float fresnel=.035+.965*pow(1.-sat(dot(h,view)),5.);
  float glint=min(1.38,spec*fresnel*.113*ndl/max(.125,vdn));
  float sky=sat(.47+.38*normal.y+.16*normal.z);
  vec3 fill=mix(vec3(.162,.103,.064),vec3(.294,.291,.284),sky);
  float ao=.025+.975*pow(ambient,1.73);
  vec3 col=diffuse*fill*ao;
  // Soft return from the lit slab, limited to the lower courses.
  col+=diffuse*vec3(.105,.059,.027)*ao*(1.-sky*.47)*exp(-.0014*P.y);
  #if defined(SHAVING)
    col+=vec3(.068,.043,.019)*ambient*(1.-ndl);
  #endif
  vec3 key=vec3(1.66,1.258,.846);
  col+=key*radiance*(diffuse*ndl+glint);
  col+=vec3(.8,.64,.46)*ao*pow(1.-vdn,3.)*(.028+edge*.049);
  vec3 bounce=reflect(-view,normal);
  float broad=pow(sat(dot(bounce,vec3(.769,.620,-.15))),5.);
  float worn=smoothstep(.34,.84,edge);
  col+=vec3(.22,.183,.144)*broad*ao*(.21+.79*radiance)*(.72-roughness+worn*.53);
  col+=vec3(.11,.091,.075)*worn*pow(1.-vdn,2.)*ao;
  col+=highlight*ao*vec3(.155,.005,0.);
  #ifdef TABLE
    col*=(.24+.76*smoothstep(-3200.,-1520.,P.z));
  #endif
  float vignette=1.-.29*smoothstep(.19,.8,length(screen-.5));
  float alpha=1.;
  #ifdef TABLE
    alpha=smoothstep(-3100.,-2820.,desk.y);
  #endif
  gl_FragColor=vec4(printLight(col*vignette)+(hash(gl_FragCoord.xy)-.5)*.011,alpha);
}
