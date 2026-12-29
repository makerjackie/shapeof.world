// Coordinates in mm, in the tree's own frame even when the pieces move.
uniform vec4 stock;
uniform vec2 air;
uniform float mark;
uniform float seated;
uniform float pressure;
uniform float closeup;
uniform float wet;
uniform float registerCut;
uniform vec3 inkPlane;
uniform vec4 footprints[5];
uniform float plateShadow;
uniform float clipAt;
uniform float clipBase;
varying vec3 timber;
varying vec3 rest;
varying vec2 lightUv;
varying float edge;
varying float endGrain;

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
  float fibres=.34*(pores.z-.5)+.215*(threads.x-.5)+.25*(fine.y-.5);
  float split=smoothstep(.785,.96,pores.r)*smoothstep(.49,.78,threads.b);
  float stain=vNoise(vec2(s*.005,streak*.026)+id)*.29+.115*vNoise(q*.026);
  float nick=1.-smoothstep(.005,.054,abs(fract(streak*.034+ebb*.04)-.5));
  // A pass of the plane leaves shallow channels and intermittent blade chatter.
  float stroke=p.y+.41*p.z+2.3*vNoise(vec2(s*.0017,seed));
  float tooth=abs(fract(stroke*.055)-.5);
  float plane=(1.-smoothstep(.012,.063+fwidth(tooth),tooth))*smoothstep(.4,.88,threads.y);
  vec2 crossgrain=vec2(s,p.y+p.z*.35);
  float chips=noiseAt(floor(crossgrain*vec2(.08,.052))+id).b;
  float gouge=(1.-smoothstep(0.,.065,abs(fract(s*.08+.003*p.y+fibres*.18)-.12)))*smoothstep(.63,.91,chips);
  float incised=gouge*end+.58*plane*(1.-end);
  float value=.945-.53*ring+.32*heartwood+stain+fibres-.51*split-.41*eye-.31*incised;
  vec3 cut=noiseAt(p.yz*.63+id).rgb-.5;
  float cracks=abs(sin(atan(q.y,q.x+1.e-4)*4.+seed+ebb*.1))*(radius+.1);
  float check=(1.-smoothstep(.4,2.4,cracks))*smoothstep(24.,85.,radius)*smoothstep(.34,.60,threads.g);
  value*=1.-end*(.265+.61*check-.42*cut.x-.12*cut.y+.32*ring);
  value+=cutEdge*(.15+.29*threads.y);
  roughness=clamp(.495+fibres*.65+ring*.23+stain*.55-.25*cutEdge+.11*end,.25,.82);
  relief=.47*fibres+.13*ring+.25*split+.095*nick+.21*end*cut.x-.53*incised;
  float amber=.5+.5*sin(seed*4.37);
  vec3 tone=mix(vec3(.249,.151,.090),vec3(.567,.41,.264),amber);
  tone*=vec3(1.,1.-.14*ring+.12*stain,1.-.21*ring+.22*stain);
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
  float fade=fadeAt(coverage);
  #if !defined(TABLE) && !defined(SHAVING)
    float z=dot(P.xz,vec2(sin(turn),cos(turn)));
    if (z>clipAt||z<clipBase) discard;
  #endif
  vec3 diffuse;
#if defined(SHAVING)
    float fibre=noiseAt(lightUv*vec2(.64,.016)).y;
    diffuse=mix(vec3(.35,.204,.101),vec3(.55,.395,.237),fibre);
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
    float wear=1.-smoothstep(460.,2280.,abs(P.z));
    relief+=wear*(score*.19-.34*(1.-gap)+.07*rim);
    diffuse*=vec3(.413,.455,.495)*(.74+stain-score*.38+scrape*.28)*(.24+.76*gap+.36*rim);
    roughness=.54+score*.23+.33*stain;
    vec2 local=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*(P.xz-vec2(slide,0.));
    vec2 foot=max(abs(local)-vec2(710.,178.),0.);
    ambient=(1.-.8*plateShadow*exp(-length(foot)*.019))*(1.-.46*plateShadow*exp(-length(foot)*.0016)*(1.-.33*opened));
    float dStone=length(max(abs(local)-vec2(538.),0.));
    ambient*=1.-(1.-plateShadow)*(.65*exp(-dStone*.047)+.35*exp(-dStone*.0045));
    for(int i=0;i<5;i++){
      vec4 item=footprints[i];
      if(item.w>.001){
        vec2 p=P.xz-item.xy;
        float c=cos(item.z),s=sin(item.z);
        vec2 q=abs(mat2(c,s,-s,c)*p);
        vec2 lengthWidth=i==0?vec2(193.):vec2(i<3?351.:579.,83.);
        float d=length(max(q-lengthWidth,vec2(0.)));
        ambient*=1.-item.w*(.60*exp(-d*.032)+.27*exp(-d*.0062));
      }
    }
    diffuse=mix(diffuse,vec3(dot(diffuse,vec3(.26,.56,.18))),.57);
  #else
    float cut=sq(endGrain);
    diffuse=pine(timber,stock.x,cut,edge,relief,roughness);
    vec3 a=texture2D(visibility,lightUv).rgb;
    ambient=sat(a.g+dot(air,max(vec2(0.),a.rb-a.g)));
    // A vermilion carpenter's mark follows only the layer in the hand.
    vec3 fleck=noiseAt(timber.yz*vec2(.13,.32)).rgb;
    float end=max(0.,stock.y-timber.x);
    float stripe=abs(end-stock.z+.85*(fleck.x-.5)+.25*relief-.006*timber.y);
    float aa=max(.35,.55*fwidth(end));
    float w=1.03+1.01*fleck.y+.43*relief;
    float wrap=(1.-smoothstep(w-aa,w+aa,stripe))*min(1.,1.38*w/aa);
    float pigment=mix(.43,1.,smoothstep(.12,.53,fleck.z))*(.71+.29*fleck.y);
    highlight=mark*wrap*pigment;
    // A single inked cord across four shoulders. It crosses the
    // protruding lip of the dou and stays in rest coordinates on each
    // piece. Allow for wicking along fibres and slight overspray.
    if(registerCut>0. && rest.x>322.){
      float h=rest.y;
      vec3 drops=noiseAt(rest.zy*vec2(.79,.46)+rest.x*.057).rgb;
      float grain=vNoise(rest.zy*vec2(.083,.61));
      float line=rest.z-inkPlane.y-inkPlane.z*(rest.x-inkPlane.x);
      float chalk=abs(line+grain*2.07+.59*(drops.y-.5));
      float pixel=clamp(fwidth(line),.041,21.);
      float width=max(3.75,2.42*pixel)+1.11*grain+.74*relief;
      float core=1.-smoothstep(width-.6*pixel,width+.62*pixel,chalk);
      float powder=exp(-sq(chalk/(width*1.52)))*smoothstep(.23,.84,drops.z);
      float reach=smoothstep(963.,989.,h+grain*17.)*(1.-smoothstep(1631.,1667.,h+grain*21.));
      float ink=registerCut*reach*sat(.98*core+.51*powder)*(.94+.06*drops.x);
      diffuse*=1.+.421*registerCut*cut*smoothstep(338.,529.,rest.x);
      diffuse=mix(diffuse,vec3(.003,.004,.004)*(.75+.55*drops.g+.8*relief),ink);
      roughness=mix(roughness,.87,ink);
    }
    ambient=mix(ambient,1.,seated*.76);
    diffuse*=1.-pressure*sat((1.-a.g)*1.8)*.17;
    // At the tower only, grey the raised grain and keep small islands
    // of pigment in the recesses. Preserve the cut surface in the shop.
    float trace=smoothstep(.24,.6,vNoise(timber.xy*.007)+.41*relief);
    vec3 old=mix(diffuse*vec3(.307,.356,.401),vec3(.136,.061,.036),trace*.35);
    diffuse=mix(diffuse,old,dusk);
    roughness=mix(roughness,.76,dusk);
    diffuse*=1.-.51*wet;
    roughness*=1.-wet*.43;
    diffuse=mix(diffuse,vec3(.52,.019,.008)*(.37+diffuse.r),highlight);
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
  float bronze=dusk;
  #ifdef TABLE
    bronze=wear*.86;
  #endif
  // The projecting eave shades direct sunlight on the reference bay.
  // Keep skylight independent of whether a face points away from the sun.
  float radiance=mix(daylight(P),1.,max(bronze,rain))*shadow*(1.-.65*dusk);
  float a2=sq(sq(roughness));
  float spec=a2/max(.0001,sq(1.+(a2-1.)*sq(sat(dot(normal,h)))));
  float fresnel=.035+.965*pow(1.-sat(dot(h,view)),5.);
  float glint=min(1.38,spec*fresnel*.113*ndl/max(.125,vdn));
  float sky=sat(.47+.38*normal.y+.16*normal.z);
  vec3 fill=mix(vec3(.125,.123,.127),vec3(.32,.383,.488),sky);
  float ao=.03+.97*pow(ambient,1.61);
  fill=mix(fill,vec3(.203,.226,.281)*(.56+.68*sky),dusk);
  vec3 col=diffuse*fill*ao;
  // Soft return from the lit slab, limited to the lower courses.
  col+=diffuse*vec3(.102,.077,.054)*ao*(1.-sky*.47)*exp(-.0014*P.y);
  #if defined(SHAVING)
    col+=vec3(.046,.034,.022)*ambient*(1.-ndl);
  #endif
  vec3 key=mix(vec3(1.39,1.352,1.320),vec3(1.93,1.12,.525),bronze);
  col+=key*radiance*(diffuse*ndl+glint);
  col+=vec3(.138,.009,.001)*highlight;
  col+=vec3(.68,.706,.772)*ao*pow(1.-vdn,3.)*(.028+edge*.049);
  vec3 bounce=reflect(-view,normal);
  float broad=pow(sat(dot(bounce,vec3(.769,.620,-.15))),5.);
  float worn=smoothstep(.34,.84,edge);
  col+=vec3(.208,.219,.256)*broad*ao*(.21+.79*radiance)*(.72-roughness+worn*.53);
  col+=vec3(.124,.129,.135)*worn*pow(1.-vdn,2.)*ao;
  col+=highlight*ao*vec3(.044,.002,0.);
  col*=mix(vec3(1.),vec3(.79,.864,.968),rain);
  col+=diffuse*rain*vec3(.087,.097,.104)*ao;
  // Cooler bounce off the open gallery on the weathered timber.
  col+=dusk*(vec3(.007,.008,.011)+diffuse*vec3(.158,.165,.204)*(.21+.79*ambient));
  #if !defined(TABLE) && !defined(SHAVING)
    col+=bearingLight(rest,diffuse,relief);
  #endif
  #ifdef TABLE
    vec3 patina=mix(vec3(1.),vec3(1.181,.893,.782)*(.952-.278*radiance),wear);
    col*=(.47+.53*smoothstep(-3200.,-1320.,P.z))*vec3(.844,1.,1.094)*patina;
  #endif
  float vignette=1.-.245*smoothstep(.19,.8,length(screen-.5));
  float falloff=max(1.-smoothstep(.0,.265,screen.y),smoothstep(.791,1.,screen.y));
  vignette*=1.-.72*falloff*closeup;
  // Fade out-of-focus timber below the working shoulder on tall screens.
  vignette*=1.-.8*closeup*(1.-smoothstep(.086,.21,screen.y))*(1.-smoothstep(.7,1.,viewport.x/viewport.y));
  float alpha=1.;
  #ifdef TABLE
    alpha=smoothstep(-3210.,-2810.,desk.y);
  #endif
  gl_FragColor=vec4(printLight(col*vignette)+(hash(gl_FragCoord.xy)-.5)*.011,alpha*fade);
}
