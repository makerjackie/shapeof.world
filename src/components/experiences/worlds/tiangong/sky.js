import * as T from 'three'
import {texturePath} from './host.js'
import {v} from './kit.js'
import {detail} from './surface-detail.js'

// Analytical view ray / sphere intersection. Distances in earth radii.
// The planet floats at optical infinity relative to a 50 m foreground.
export async function planet(){
 const loader=new T.TextureLoader()
 const [land,cloud]=await Promise.all(['earth.webp','clouds.webp'].map(async x=>loader.loadAsync(await texturePath(x))))
 for(const t of [land,cloud]) {t.wrapS=T.RepeatWrapping;t.wrapT=T.RepeatWrapping;t.anisotropy=4}
 // Two close-up plates follow after the first picture: clouds near the
 // Canary Islands, and the ISS photograph of a shore for the photo exercise.
 let patch,coast
 const u={
  coastal:{value:0},spherical:{value:0},natural:{value:detail?1:0},crop:{value:1},origin2d:{value:new T.Vector2()},canary:{value:cloud},photo:{value:0},plate:{value:land},plateTime:{value:-1},
  land:{value:land},cloud:{value:cloud},basis:{value:new T.Matrix3()},optics:{value:new T.Vector3()},
  sun:{value:v()},offset:{value:0},height:{value:400/6371},lift:{value:0},raise:{value:0},skyYaw:{value:0},skyCloud:{value:1},lat:{value:.14},night:{value:0}
 }
 const sky=new T.Scene()
 const camera=new T.Camera()
 const mat=new T.ShaderMaterial({
  uniforms:u,depthWrite:false,depthTest:false,toneMapped:false,
  vertexShader:`varying vec2 uv0;
   void main(){uv0=position.xy;gl_Position=vec4(uv0,0.,1.);}`,
  fragmentShader:`varying vec2 uv0;
  uniform sampler2D land,cloud,plate,canary;
  uniform float photo,natural,spherical,coastal;
  uniform float plateTime,crop;
  uniform vec2 origin2d;
  uniform mat3 basis;
  uniform vec3 sun,optics;
  uniform float offset,height,lift,raise,skyYaw,lat,night,skyCloud;
  float sat(float x){return clamp(x,0.,1.);}
  float hash(vec2 p){
    vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);
  }
  float val(vec2 p){
   vec2 f=fract(p),i=floor(p);f=f*f*(3.-2.*f);
   return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
  }
  mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
  float diffuseCloud(vec2 pt){ pt.y=.5+.32*sin(4.6*(pt.y-.5));return texture2D(cloud,pt).r;}
  vec2 sphere(vec3 p){
    p.xy=rot(lat)*p.xy;
    p.yz=rot(1.22)*p.yz;
    return vec2(atan(p.x,p.z)/6.2831853+.5+offset,asin(clamp(p.y,-.99999,.99999))*.318309886+.5);
  }
  vec3 space(vec3 d){
    vec2 xy=vec2(atan(d.x,d.z),asin(d.y))*451.;
    vec2 g=floor(xy);
    float h=hash(g);
    float p=length(fract(xy)-.5);
    float s=smoothstep(.993,1.,h)*exp(-35.*p*p);
    return vec3(.002,.005,.011)+vec3(.62,.71,.96)*s*.19;
  }
  void main(){
    vec3 ray=normalize(basis*vec3((uv0.x-optics.z)*optics.x,(uv0.y-raise)*optics.y,-1.));
    if(spherical>.5){
      // Blender world axes are X, -Z, Y after conversion. Use the same
      // globe for the specular environment and the camera ray.
      vec2 a=uv0*vec2(3.14159265,1.57079633);
      ray=vec3(cos(a.x)*cos(a.y),sin(a.y),sin(a.x)*cos(a.y));
    }
    ray.yz=rot(lift)*ray.yz;ray.xz=rot(skyYaw)*ray.xz;
    vec3 origin=vec3(0.,1.+height,0.);
    float b=dot(ray,origin),det=b*b-(2.+height)*height;
    float angle=-ray.y-sqrt(1.-1./((1.+height)*(1.+height)));
    float day=sat(1.-night);
    float ds=dot(ray,sun),sunspot=max(ds,0.);
    float dawn=smoothstep(.64,1.,sunspot)*smoothstep(-.5,-.12,-sun.y);
    float halo=exp(-abs(angle)*23.);
    vec3 dusk=mix(vec3(.165,.414,.76),vec3(1.,.4,.10),dawn);
    vec3 col=space(ray);
    if(b<0. && det>=0.){
      float t=-b-sqrt(det);
      vec3 n=normalize(origin+t*ray);
      vec2 uv=sphere(n);
      vec3 albedo=texture2D(land,uv).rgb;
      float ocean=1.-smoothstep(-.046,.065,albedo.g-albedo.b);
      ocean*=smoothstep(.01,.115,albedo.b-albedo.r+.045);
      float grazing=1.-sat(dot(n,-ray));
      vec3 sea=mix(vec3(.013,.082,.165),vec3(.021,.209,.337),albedo.g*1.8);
      float terrain=(val(uv*vec2(2750.,1375.))*.45+val(uv*vec2(7100.,3550.))*.34+val(uv*12800.)*.21);
      vec3 earth=mix(mix(albedo,vec3(.15,.225,.31),.29)*(.76+.37*terrain),sea,ocean);
      vec3 lightDir=normalize(sun+vec3(0,.025,0));
      float glint=pow(max(0.,dot(reflect(ray,n),lightDir)),26.);
      earth+=glint*vec3(.87,.78,.59)*ocean;
      // Blend several cloud scales over the NASA cloud mosaic. The smaller
      // formations make this an illustrative sky, not a dated weather product.
      vec3 cn=normalize(origin+(-b-sqrt(det+.0042))*ray);
      vec2 uv2=sphere(cn);
      vec2 p=uv2*vec2(2.,1.);
      vec2 warp=vec2(val(p*94.),val(p*165.+394.))-.5;
      vec2 cuv=uv2+warp*.00123;
      cuv+=.00052*vec2(val(p*412.)-.5,val(p*317.+.353)-.5);
      float coarse=texture2D(cloud,cuv).r;
      float mid=diffuseCloud(cuv*4.8);
      float fine=diffuseCloud(cuv*17.15+vec2(.453,-.07));
      float detail=val(p*1903.)*.43+val(p*4900.)*.37+val(p*9900.)*.2;
      float whorl=diffuseCloud(cuv*37.32+warp*.12);
      float c=sat(coarse*.89+mid*.60+fine*.35+whorl*.21+(detail-.57)*.42-.136);
      float cc=smoothstep(.086,.82,c*skyCloud);
      vec2 st=cuv+vec2(-.00027,.00012);
      float shadow=texture2D(cloud,st).r*.53+diffuseCloud(st*4.8)*.48+diffuseCloud(st*17.15+vec2(.453,-.07))*.34;
      earth*=1.-.63*shadow*skyCloud;
      vec3 clouds=vec3(.75,.84,.96)*(.56+.31*detail+.21*mid+.15*c+.27*(c-shadow)+.12*fine);
      earth=mix(earth,clouds,min(1.,cc*1.16));
      // VIIRS, 2023-03-19. Map a local tangent patch to the globe using
      // the actual ground intercept. The mapping is for the view only.
      // Zero opacity outside the tile allows a free 360-degree orbit.
      vec2 centre=vec2(-.078,-.126);
      vec2 island=rot(.152)*(n.xz-centre);
      island+=vec2((offset-.506)*1.27,.006);
      vec2 tile=vec2(.447,.49)+island*vec2(2.76,-4.14);
      vec2 feather=smoothstep(vec2(.0),vec2(.146),min(tile,1.-tile));
      float patchMix=feather.x*feather.y*photo;
      vec3 raw=texture2D(canary,tile).rgb;
      float water=1.-smoothstep(.035,.21,raw.r-raw.b);
      float cloudL=smoothstep(.17,.96,raw.g);
      vec3 ice=vec3(.94,.98,1.)*cloudL;
      vec3 blueSea=vec3(.018,.112,.253)+raw*vec3(.39,.62,.89)+ice*.21;
      vec3 sand=raw*vec3(.84,.86,.89)+vec3(.04,.078,.128);
      vec3 weather=mix(sand,mix(blueSea,raw*vec3(.89,.95,1.01),cloudL),water);
      weather+=.18*glint*vec3(.92,.83,.69)*water*(1.-cloudL);
      earth=mix(earth,weather,patchMix);
      if(coastal>.5){
        // Intersect each view ray with the globe first. The coastline
        // follows focal length, roll, attitude and camera displacement.
        vec2 chart=vec2(.503,.48)+rot(-.113)*(-n.zx)*vec2(13.48,20.22);
        vec2 edge=smoothstep(vec2(0.),vec2(.17),min(chart,1.-chart));
        vec3 coast=texture2D(plate,chart).rgb;
        float lum=dot(coast,vec3(.22,.69,.09));
        vec3 haze=mix(coast,vec3(lum),.14)*vec3(.823,.866,.94)+vec3(.029,.071,.128);
        earth=mix(earth,haze,edge.x*edge.y);
      }
      float sunlit=smoothstep(-.178,.175,dot(n,sun));
      float blue=pow(grazing,2.2);
      col=mix(earth,vec3(.21,.47,.715)+.11*glint,blue*.66);
      col*=mix(vec3(.088,.155,.268),vec3(.97,1.,1.03),sunlit)*(.225+.775*day);
      col+=earth*vec3(1.,.38,.08)*exp(-abs(dot(n,sun)) * 14.)*dawn;
      col+=dusk*.135*halo*(.47+.53*day);
    }
    if(plateTime>=0.){
     float v=plateTime;
     vec2 xy=(uv0*crop+origin2d)*vec2(.323,.273);
     xy=rot(.27*(v-1.))*xy;
     xy+=vec2(.412+.169*v,.39+.236*v);
     vec3 realSea=texture2D(plate,xy).rgb;
     float l=dot(realSea,vec3(.22,.69,.09));
     col=mix(realSea,vec3(l),.29)*vec3(.70,.72,.8)+vec3(.018,.063,.108);
    }
    float skyLight=pow(sunspot,10.);
    float haze=exp(-abs(angle)*(angle<0.?99.:49.));
    col+=dusk*(.54*exp(-abs(angle)*208.)+.244*haze+.022*exp(-abs(angle)*22.))*(.55+.45*day);
    col+=vec3(.72,.87,1.)*exp(-abs(angle)*670.)*(.43+.13*day);
    col+=mix(vec3(.058,.22,.52),vec3(.82,.35,.06),dawn)*exp(-abs(angle+.0057)*245.)*.32;
    float dist=length(ray-sun);
    float occl=smoothstep(-.022,.014,-angle);
    col+=occl*(vec3(1.,.58,.26)*(.102*skyLight+ .29*exp(-dist*11.))+
     vec3(1.,.89,.64)*(.047/(.014+dist)*exp(-dist*6.)+1.-smoothstep(.004,.01,dist)));
    col+=vec3(.8,.39,.19)*pow(sunspot,55.)*exp(-abs(ray.y-sun.y)*570.)*.38*occl;
    if(natural>.5 && plateTime<0.){
      float l=dot(col,vec3(.222,.707,.071));
      vec3 d=mix(col,vec3(l),.21);
      vec3 marine=pow(max(d,vec3(0.)),vec3(1.18,1.165,1.21))*vec3(.854,.881,.887);
      marine+=vec3(.062,.038,.032)*smoothstep(.51,.83,l);
      // No decorative star field against a daylight exposure.
      float falloff=smoothstep(.006,.09,-angle)*(1.-smoothstep(.16,.8,ds));
      col=mix(marine,vec3(.002,.003,.006),.87*falloff);
    }
    if(spherical<.5)col*=1.-dot(uv0,uv0)*.082;
    col+=(hash(gl_FragCoord.xy)-.5)*.005;
    gl_FragColor=vec4(col,1.);
  }`
 })
 const layer=new T.Mesh(new T.PlaneGeometry(2,2),mat);layer.frustumCulled=false;sky.add(layer)
 function draw(r,cam,opts,sun){
  const f=Math.tan(cam.fov*Math.PI/360)
  u.optics.value.set(cam.aspect*f,f,opts.shift||0)
  u.basis.value.setFromMatrix4(cam.matrixWorld)
  u.sun.value.copy(sun)
  if(opts.skyRotation){
   u.basis.value.premultiply(opts.skyRotation)
   u.sun.value.applyMatrix3(opts.skyRotation)
  }
  u.coastal.value=coast&&opts.coast?1:0
  u.spherical.value=opts.panorama?1:0
  u.photo.value=patch?opts.patch??1:0
  u.crop.value=opts.crop??1;u.origin2d.value.set(...(opts.origin||[0,0]))
  u.plateTime.value=opts.plate??-1;u.raise.value=opts.rise||0;u.offset.value=opts.orbit??.193;u.lift.value=opts.lift||0;u.skyYaw.value=opts.az||0
  u.skyCloud.value=opts.skyCloud??1;u.lat.value=opts.lat??.14;u.night.value=opts.night||0
  r.render(sky,camera)
 }
 async function closeups(){
  const load=async name=>{const t=await loader.loadAsync(await texturePath(name));t.anisotropy=8;return t}
  ;[patch,coast]=await Promise.all(['canary.webp','coast.webp'].map(n=>load(n).catch(()=>null)))
  if(patch)u.canary.value=patch
  if(coast)u.plate.value=coast
 }
 return {draw,closeups}
}
