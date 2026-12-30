uniform sampler2D relief;
uniform sampler2D islandMask;
uniform vec2 island;       // longitude, latitude
uniform vec3 crop;
uniform float focus;
uniform float opening;
uniform float longitude0;
uniform float meridian;
uniform vec2 mounting;        // radius, inclination of the stand
uniform float viewLongitude;
uniform vec4 bearing;         // sin/cos of cut offset and latitude of view
uniform vec4 blade;           // projected tip and southward tangent

const vec3 GOLD=vec3(.79,.461,.158);
const vec3 COAST=vec3(.935,.35,.115);

float capsule(vec2 p, vec2 a, vec2 b, float r) {
  vec2 v=b-a;
  return length(p-a-v*clamp(dot(p-a,v)/dot(v,v),0.,1.))-r;
}

vec3 foot(vec3 wood, vec2 p, float px) {
  if(abs(p.x)>.82 || p.y>-.48) return wood;
  // The thick oval has a vertical skirt, a turned lip and two lines of inlay.
  float facing=lightFrom.x<0. ? -p.x : p.x;
  vec2 base=vec2(p.x,(p.y+.944)*3.45);
  float lower=length(base);
  vec2 top=base-vec2(0.,.147);
  float r=length(top);
  float rim=abs(r-.416);
  float gleam=exp(-abs(facing-.226)*11.)+.13*exp(-abs(facing+.366)*29.);
  float edge=min(lower-.436,r-.441);
  wood*=1.-.56*below(lower-.458,.193);
  wood*=1.-.67*below(lower-.44,.032);
  vec3 side=vec3(.237,.098,.037)*(.48+gleam+.18*facing);
  side+=GOLD*(.28+.51*gleam)*exp(-abs(lower-.418)*161.);
  wood=mix(wood,side,below(edge,2.38*px));
  float stain=sin(top.y*88.+2.*sin(top.x*27.)+21.*top.x);
  vec3 finish=vec3(.388,.174,.066)*(.74+.179*stain+.16*noise(top*40.)+.49*gleam);
  finish*=.78+.16*smoothstep(.17,.35,r);
  finish+=vec3(.303,.143,.058)*exp(-rim*56.)*(.72+gleam);
  float ring=min(abs(r-.32)-.005,abs(r-.366)-.009);
  finish*=1.-.58*below(ring-.006,px*3.);
  finish=mix(finish,GOLD*(.7+.81*gleam),below(ring,px*2.6));
  finish*=1.-.64*below(r-.187,.13);
  wood=mix(wood,finish,below(r-.442,px*2.3));

  // A graduated collar, flared foot and short spindle catch the edge of the hoop.
  if(p.y<-.581 && p.y>-.994 && abs(p.x)<.24) {
    float y=p.y+.889;
    float w=.049+.078*(1.-smoothstep(.008,.055,y))+.033*smoothstep(.104,.147,y);
    float mould=max(1.-smoothstep(.006,.014,abs(y-.052)),
                    1.-smoothstep(.006,.012,abs(y-.115)));
    w+=mould*.019;
    float radial=facing/w;
    float glint=exp(-abs(radial-.48)*14.)+exp(-abs(radial+.79)*23.)*.46;
    float shine=.42+.32*radial+.37*abs(radial)+1.32*glint;
    shine*=1.-.16*mould;
    shine+=.62*exp(-abs(y-.062)*410.)+.74*exp(-abs(y-.119)*455.);
    float lip=length(vec2(p.x,y*3.32));
    float bevel=exp(-abs(lip-.134)*191.);
    vec3 metal=GOLD*(.5+.68*gleam+bevel*1.45);
    wood=mix(wood,metal,below(lip-.152,px*2.5));
    float shaft=max(abs(p.x)-w,-y-.029+.014*radial*radial);
    wood=mix(wood,GOLD*shine,below(shaft,px));
  }
  return wood;
}

vec3 frame(vec3 wood, vec2 p, float px) {
  float r=length(p), a=atan(p.y,-p.x+.000001);
  float arc=max(abs(r-1.064)-.043,p.x-.02);
  float d=abs(r-1.064);
  float grad=.26+.77*pow(max(.0,cos(a*3.-.12)),8.)+.36*(.7+.3*sin(9.*a));
  float tooth=abs(fract(a*(90./PI)+.5)-.5);
  float big=abs(fract(a*(18./PI)+.5)-.5);
  float marks=below(tooth-.05,29.*px)*below(r-(big<.12 ? 1.084 : 1.059),px);
  vec3 edge=GOLD*(grad +.92*exp(-abs(d-.035)*343.)-.23*exp(-abs(d-.025)*304.));
  edge*=1.-.73*marks;
  wood=mix(wood,edge,below(arc,px));
  // Axis pin, knurled caps.
  vec2 t=vec2(p.x,abs(p.y)-1.06);
  float pin=boxSdf(t,vec2(.037,.085));
  vec3 screw=GOLD*(.52+.36*abs(sin(t.y*266.))+1.14*exp(-abs(t.x+.012)*156.));
  wood=mix(wood,screw,below(pin,px));
  return mix(wood,GOLD*(.48+1.32*exp(-length(t-vec2(-.019,.021))*46.)),below(length(t)-.054,px));
}

// Change local north and up by a rotation, then return to the original lon/lat.
// Unlike an affine scaling of a flat silhouette this preserves every spherical area.
vec2 islandLocal(vec2 ll) {
  float c=cos(ll.y), l=ll.x-island.x;
  vec3 v=vec3(c*cos(l),c*sin(l),sin(ll.y));
  vec2 xz=rotate2(v.xz,-island.y);
  return vec2(atan(v.y,xz.x),asin(clamp(xz.y,-1.,1.)));
}

float coastMask(vec2 ll, float level) {
  vec2 uv=ll/vec2(.32,-.52)+.5;
  if(any(greaterThan(abs(uv-.5),vec2(.5)))) return 0.;
  return textureLod(islandMask,uv,level).a;
}

vec3 landAndSea(vec2 ll, float footprint, float flattened) {
  float lod=max(.0,log2(footprint*407.44)-.3);
  vec3 ink=textureLod(relief,vec2(ll.x/(2.*PI)+.5,.5-ll.y/PI),lod).rgb;
  // Incised graticule. Reserve a barely heavier stroke for the equator.
  float space=PI/12.;
  vec2 grid=abs(mod(ll+space*.5,space)-space*.5);
  float rule=below(min(grid.x,grid.y)-.0017,footprint);
  ink=mix(ink,PAPER,rule*.34);
  ink=mix(ink,vec3(.94,.68,.44),.54*below(abs(ll.y)-.0023,footprint));
  if (flattened>.99 && focus>0.) {
    vec2 src=islandLocal(ll);
    float maskLod=max(0.,log2(1600.*footprint*max(.09,cos(ll.y)))-.24);
    float mask=coastMask(src,maskLod);
    float side=coastMask(src,maskLod+1.65);
    float edge=abs(side-mask);
    vec2 sd=vec2(.010,-.015)*PI/mix(1.,crop.z,focus);
    float fall=coastMask(islandLocal(ll-sd),maskLod+1.48);
    ink*=1.-fall*.62*focus;
    float grain=noise(src*vec2(110.,166.));
    vec3 colour=COAST*(.97+.08*grain)+vec3(.04,.075,.033)*smoothstep(-.14,.215,src.y);
    ink=mix(ink,colour,mask*focus);
    ink=mix(ink,vec3(1.,.839,.51),min(1.,edge*2.56)*focus);
    // Engrave the model crossing on the globe itself. The axes of a tangent
    // (gnomonic) chart trace two great circles, so the arms really do curve
    // at high latitudes. Their tangents still meet at right angles.
    if(mask>.0) {
      vec2 road=rotate2(vec2(tan(src.x),tan(src.y)/cos(src.x)),.39);
      float px=footprint*cos(ll.y);
      float nib=max(.0038,.46*px);
      float crossroad=min(
        capsule(road,vec2(-.094,0.),vec2(.084,0.),nib),
        capsule(road,vec2(.0,-.138),vec2(.0,.139),nib*1.26));
      vec2 corner=abs(road-vec2(.012));
      float square=max(abs(max(corner.x,corner.y)-.012)-.002,-min(road.x,road.y));
      float key=below(square,px)*(1.-smoothstep(.004,.012,px));
      ink=mix(ink,BLUE,mask*focus*below(crossroad-max(nib*.66,px*.62),px));
      ink=mix(ink,PAPER,mask*focus*max(key,below(crossroad,px)));
    }
  }
  return ink;
}

vec3 atlasAt(vec2 board, vec3 wood, float px) {
  vec2 q=rotate2(board,-angle);
  float t=opening;
  float turn=smoothstep(0.,.43,t);
  float spread=smoothstep(.36,1.,t);
  float bent=1.-spread;
  float radius=mix(mounting.x,1.008,spread);
  float slope=mix(mounting.y,0.,turn);
  vec2 centre=vec2(0.,.106*bent);
  vec2 p=rotate2(q-centre,-slope)/radius;
  float pixel=px/radius;
  vec2 lamp=rotate2(lightFrom,-angle-slope);
  float shadow=length(p+lamp*.213)-.974;
  vec3 table=wood;
  if (turn<1.) {
    vec3 base=foot(wood,q,px);
    base*=1.-.54*below(shadow,.46);
    base=frame(base,p,pixel);
    table=mix(base,wood,turn);
  }
  float x=p.x, y=p.y;
  float front=sqrt(max(.0,1.-dot(p,p)));
  // Undo the tilt about the east axis before reading the latitude and
  // longitude. The guide and the colour lookup share this unit vector.
  float north=clamp(y*bearing.w+front*bearing.z,-1.,1.);
  float forward=front*bearing.w-y*bearing.z;
  float lat,lon,d;
  if(spread==0.) {
    lat=asin(north);
    lon=viewLongitude+atan(x,abs(forward)<1.e-8 ? 1.e-8 : forward);
    d=length(p)-1.;
  } else {
    // Inverse of the unfolding surface, continuous with the equatorial
    // view of the globe at b=1 and spherical Mercator at b=0.
    float my=PI*y;
    if(bent>.0005) {
      float k=mix(tanh(bent*PI),1.,smoothstep(.9,1.,bent));
      my=atanh(clamp(y*k,-.999999,.999999))/bent;
    }
    lat=atan(sinh(my));
    float width=mix(1.,cos(lat),bent);
    float xn=clamp(x/max(.0001,width),-1.,1.);
    float azimuth=bent>.0005 ? asin(xn*sin(min(bent*PI,PI*.5)))/bent : x*PI;
    lon=viewLongitude+azimuth;
    if(focus>0.) {
      vec2 tile=vec2(azimuth,my)/(PI*mix(1.,crop.z,focus))+crop.xy*focus;
      lon=longitude0+tile.x*PI;
      lat=atan(sinh(tile.y*PI));
    }
    d=max(abs(x)-width,abs(y)-1.);
  }
  float margin=.055*smoothstep(.54,1.,spread);
  float edge=d-margin;
  if(spread>.0) table*=1.-.53*below(edge-.02,.142-.094*spread)*smoothstep(.0,.31,spread);
  if(turn>.0) table*=1.-.60*below(shadow,.433)*turn*(1.-spread);
  if(edge<pixel) {
    float footprint=pixel*mix(PI/mix(1.,crop.z,focus),1./max(.065,front),bent);
    vec3 ink=landAndSea(vec2(lon,lat),footprint,spread);
    float grain=noise(p*vec2(351.,465.))*.047+(hash(floor(p*643.))-.5)*.037;
    ink+=grain;
    if(spread>.68) {
      float border=abs(d-.021);
      float key=below(border-.004,pixel);
      float ticks=abs(fract((abs(x)>abs(y)?p.y:p.x)*36.)-.5);
      key=max(key,below(ticks-.052,pixel*36.)*below(abs(d-.008)-.009,pixel));
      vec3 sheet=mix(PAPER+grain,BLUE,key*.82);
      ink=mix(ink,sheet,below(-d,pixel));
    }
    vec3 n=normalize(mix(vec3(0.,0.,1.),vec3(p,front),bent));
    vec3 light=normalize(vec3(lamp,1.032));
    float diff=max(.0,dot(n,light));
    vec3 lit=ink*(.28+.83*diff)+vec3(.072,.043,.011)*max(0.,-n.y);
    vec3 halfway=normalize(light+vec3(0.,0.,1.));
    lit+=vec3(1.,.84,.54)*(.126*pow(max(0.,dot(n,halfway)),46.)+
         .14*pow(max(0.,dot(n,halfway)),184.));
    lit+=vec3(.35,.29,.15)*pow(max(0.,1.-front),4.)*bent;
    ink=mix(ink*(1.037-.058*dot(p-light.xy,p-light.xy)),lit,bent);
    // Intersect the sphere with the cutting plane. Keep only its Pacific
    // half, even when the opposite meridian has turned towards the viewer.
    float visibleMeridian=1.-smoothstep(.43,.5,turn);
    if(visibleMeridian>0. && x*bearing.x+forward*bearing.y>=0.) {
      float scaleZ=max(front,.085);
      float scaleX=bearing.x*bearing.w;
      float track=abs(x*bearing.y-forward*bearing.x)*scaleZ/length(vec2(scaleZ,scaleX));
      float alongCut=acos(north)/PI;
      float slit=.013*visibleMeridian*smoothstep(.0,.065,meridian-alongCut);
      float uncut=step(meridian,alongCut)*visibleMeridian;
      float guide=below(track-.0048,pixel)*uncut;
      ink*=1.-.36*below(track-.008,pixel)*uncut;
      ink=mix(ink,COAST,guide*(1.-turn));
      ink=mix(ink,PAPER,guide*.86*step(.54,fract(alongCut*27.))*(1.-turn));
      if(slit>.0001) {
        ink*=1.-.62*below(track-slit-.011,pixel*3.7);
        ink=mix(ink,PAPER,below(abs(track-slit)-.004,pixel*.76));
        ink=mix(ink,vec3(.12,.068,.034),below(track-slit,pixel));
      }
    }
    table=mix(table,ink,below(edge,pixel));
  }
  if(meridian<1.) {
    vec2 tool=along(p-blade.xy,blade.zw)/.564+vec2(.425,0.);
    table=shears(table,tool,meridian,pixel/.564,smoothstep(.0,.13,1.-meridian));
  }
  return table;
}
