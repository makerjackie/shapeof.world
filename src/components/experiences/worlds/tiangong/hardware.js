import * as T from 'three'
import {detail,jacket,sleeve,lensRim,coupling} from './surface-detail.js'
import {freight,externalPlatforms} from './cargo.js'
import {modules,wings,nodeFace,coreAft,cargoLength,visitingWings,foldedArm} from './dimensions.js'
import {box,canvasTex,cyl,fineGrain,glow,group,labelTex,metal,pi,v,plane,random,rod,surface,tau,torus,weld,cable,ball,banner,cos,sin,map} from './kit.js'

// Reference origin at the centre of Tianhe's spherical node, metres.
// Locally +Z goes aft, +Y is zenith. These conventions are not body telemetry.
// A single UV set is shared by the foil, folded seams and fasteners.
// The relief has broad folds pulled tight around each blanket edge.
function quilting(){
 return canvasTex(1024,512,(c,w,h)=>{
  const p=c.createImageData(w,h),rng=random(482)
  const seeds=Array.from({length:48},()=>rng()*6.28)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const u=x*12/w,v=y/128,a=u%1-.5,b=v%1-.5
   const t=seeds[Math.floor(v)*12+Math.floor(u)]
   const seam=.5-Math.max(Math.abs(a),Math.abs(b))
   const crease=(.56+sin(t*4.))*.43
   const wrinkle=sin(35*a+9*b+5*sin(9*b+t))+cos(67*b+21*a+sin(15*a+t))
   const bands=Math.abs(sin(12*b+t+6*a+2*cos(9*a+t)))
   const rivet=Math.cos(8*pi*a)*Math.cos(8*pi*b)
   let n=.53+.036*wrinkle+.087*bands+.077*crease
   n+=.14*Math.sin(26*(a+b)+t)*Math.cos(12*(a-b)-t)
   n-=.20*Math.exp(-seam*18)*(.85+rivet*.95)
   n-=.056*Math.cos(47*seam)*Math.exp(-seam*4)
   n=n*(.57+.43*map(seam,0,.061))+.035*(rng()-.5)
   const at=(y*w+x)*4
   p.data[at]=p.data[at+1]=p.data[at+2]=n*255;p.data[at+3]=255
  }
  c.putImageData(p,0,0)
 },true,false)
}
export function finishes(){
 const grain=fineGrain(22)
 const insulation=canvasTex(1024,512,(a,w,h)=>{
  const rng=random(923);a.fillStyle='#e3e3dc';a.fillRect(0,0,w,h)
  for(let j=0;j<4;j++)for(let i=0;i<12;i++){
   const x=i*w/12,y=j*h/4,d=w/12
   let value=217+rng()*27
   a.fillStyle='rgb('+value+','+value+','+(value-5)+')';a.fillRect(x+1,y+1,d-2,125)
   a.strokeStyle='rgba(35,37,41,.35)';a.lineWidth=.9;a.strokeRect(x,y,d,128)
   a.fillStyle='#757474'
   for(let b=0;b<5;b++){a.fillRect(x+4+b*19,y+3,1.6,1.6);a.fillRect(x+3,y+5+b*24,1.6,1.6)}
   if(rng()>.74){a.fillStyle='#6a7073';a.fillRect(x+6,y+12,14,6);a.fillStyle='#ccc';a.fillRect(x+8,y+13,9,1)}
   if(rng()>.88){a.fillStyle='#b05239';a.fillRect(x+10,y+20,9,3)}
  }
  for(let i=0;i<15000;i++){a.fillStyle='rgba(80,78,70,.09)';a.fillRect(rng()*w,rng()*h,rng()*2,rng()*1.5)}
 },true)
 const gold=metal(0xe4af5b,.67,.301,{bumpMap:quilting(),bumpScale:.022})
 const sheet=metal(0xfefcf6,.213,.51,{map:insulation,bumpMap:quilting(),bumpScale:.061})
 sheet.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    // Fold the multilayer blanket toward its stitched, recessed seams.
    vec2 texel=fract(vMapUv*vec2(12.,4.));
    vec2 seam=min(texel,1.-texel);
    float fold=smoothstep(.003,.065,min(seam.x,seam.y));
    outgoingLight*=.82+.18*fold;
    #include <opaque_fragment>`)
 }
 const glass=metal(0x081a35,.36,.158)
 glass.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 dirR=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
    float horizon=-dirR.y-.338;
    float reflectivity=.25+.73*pow(1.0-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.);
    vec3 limb=vec3(.127,.32,.6)*exp(-abs(horizon)*52.);
    float bands=.75+.24*sin(dirR.z*9.+dirR.x*5.);
    vec3 ocean=vec3(.041,.128,.253)*smoothstep(-.02,.022,horizon)*bands;
    outgoingLight += reflectivity*(limb+ocean);
    #include <opaque_fragment>`)
 }
 const lacquer=metal(0xe0e3e0,.31,.52,{bumpMap:grain,bumpScale:.007})
 // Silver-grey blankets on the visiting vehicles have a finer weave
 // and fewer visible seams than the station's white insulation.
 const satin=metal(0xa6aab4,.53,.42,{bumpMap:grain,bumpScale:.012})
 return {sheet,satin,lacquer,gold,pvTape:metal(0xad5532,.373,.49),pvStrip:metal(0x37404e,.44,.416),copper:metal(0x9f5123,.61,.323),white:metal(0xfcf8f2,.11,.54),silver:metal(0xabb3b8,.68,.318),
  edge:metal(0x79808a,.49,.5),rail:metal(0xdab467,.42,.35),red:metal(0xa53020,.22,.56),
  gray:metal(0x485260,.47,.5),socket:metal(0x191e2a,.38,.58),black:metal(0x090c10,.12,.65),
  foil:metal(0xadadab,.76,.293,{bumpMap:quilting(),bumpScale:.044}),flag:banner(),
  china:labelTex('中国载人航天','#174879','transparent',71),blue:metal(0x163965,.42,.24),
  glass,led:glow(0x62c4fd)}
}
function solarSkin(big){
 // The colour separation follows the two blankets in Wang et al. fig 8.
 // The busbar pitch illustrates detail and is not a count of flight cells.
 const cell=canvasTex(768,768,(c,w,h)=>{
  let rng=random(124);c.fillStyle='#0a111e';c.fillRect(0,0,w,h)
  for(let x=0;x<w;x+=32)for(let y=0;y<h;y+=24){
   const l=12+Math.round(rng()*12)
   c.fillStyle=big?'rgb('+(l-2)+','+(l+4)+','+(l+12)+')':'rgb('+(l-5)+','+(l+5)+','+(l+28)+')'
   c.beginPath();c.roundRect(x+.68,y+.42,30.8,23.2,3);c.fill()
   c.fillStyle='rgba(117,139,164,.39)'
   for(let i=0;i<7;i++)c.fillRect(x+3+i*4.2,y+1,.6,22)
   c.fillStyle='rgba(206,177,131,.42)';c.fillRect(x,y,32,.8);c.fillRect(x,y,1,24)
   c.fillStyle='#a7855f';c.fillRect(x+12,y,7,1.4)
  }
  for(let i=0;i<=w;i+=128){
   c.fillStyle='#643723';c.fillRect(i-3,0,6,h)
   c.fillStyle='#92705b';c.fillRect(i-1.65,0,3.3,h)
   for(let j=0;j<h;j+=48){c.fillStyle='#e3d5ba';c.fillRect(i-4,j,8,4)}
  }
  for(let j=0;j<=h;j+=192){
   c.fillStyle='#77513d';c.fillRect(0,j-3,w,6)
   c.fillStyle='#a48765';c.fillRect(0,j-1.7,w,3.4)
  }
  c.fillStyle='#7c3d18';for(let x of [0,w-12])c.fillRect(x,0,12,h)
 },true)
 const mat=metal(0xe1e8fa,.39,.274,{map:cell,side:T.DoubleSide})
 mat.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 N=normalize(normal);
   vec3 V=normalize(vViewPosition);
   float rim=pow(1.-abs(dot(N,V)),3.);
   vec3 refl=reflect(-V,N);
   vec3 reflected=inverseTransformDirection(refl,viewMatrix);
   float sky=-reflected.y-.338;
   float haze=.054*exp(-abs(sky)*36.)+.019*smoothstep(-.16,.22,sky);
   float ripple=sin(25.13274*vMapUv.y)*.008;
   float glint=pow(clamp(dot(refl,normalize(directionalLights[0].direction))+ripple,0.,1.),139.);
   outgoingLight += vec3(.049,.074,.156)*rim+vec3(.32,.58,1.)*haze+vec3(1.,.63,.29)*glint*.29;
   #include <opaque_fragment>`)
 }
 return mat
}
function array(g,m,z,span,width,{core=false,panels=0}={}) {
 const split=!panels
 // Each deployable blade consists of two blankets on an extendible mast.
 let tag=split?'pv':'rigid';m[tag]??=solarSkin(split)
 let start=split?(core?wings.coreStart:wings.start):2.456
 for(let sign of [-1,1]){
  const mount=group(g,0,0,z);mount.rotation.z=sign<0?pi:0
  const joint=group(mount);joint.rotation.y=pi/2
  cyl(joint,m.gray,.81,.31,1.47)
  cyl(joint,m.lacquer,1.22,.37,.53)
  cyl(joint,m.rail,1.4,.39,.12)
  const wing=group(mount);wing.rotation.x=split?.093:.12
  let h=width, len=span/2-start
  const n=split?(core?6:10):panels, seg=len/n
  const count=split?2:1, gap=split?(core?.883:1.104):0
  const size=(h-gap)/count
  if(split){
   box(wing,m.edge,start+len*.5,0,0,len,.09,.13)
   for(let k=0;k<n;k++){
    let x=start+k*seg
    for(let side of [-1,1]){
     rod(wing,m.silver,[x,-.035,side*.135],[x+seg*.5,.035,-side*.135],.023)
     rod(wing,m.silver,[x+seg*.5,.035,-side*.135],[x+seg,-.035,side*.135],.023)
    }
   }
  }
  if(split){
   const reach=start-1.3
   box(wing,m.silver,1.285+reach*.5,0,0,reach+.065,.2,.24)
   if(!core){
    box(wing,m.white,1.355+reach*.5,0,0,reach-.48,.28,.326)
    for(let i=0;i<5;i++)box(wing,m.edge,1.69+.64*i,0,0,.078,.31,.345)
    for(let s of [-1,1]){
     rod(wing,m.white,[3.148,0,.13*s],[start+.022,0,.619*s],.054)
     cable(wing,m.foil,[[1.44,.196,s*.06],[2.359,.174,.13*s],[3.54,.153,.17*s],[start-.314,.189,.222*s],[start,.063,.469*s]],.028)
    }
   }else{
    for(let s of [-1,1])rod(wing,m.silver,[1.55,0,.1*s],[start,0,.54*s],.041)
   }
   for(let s of [-1,1]){
    box(wing,m.silver,start,0,.35*s,.13,.109,.752)
    box(wing,m.gray,start+.119,0,.341*s,.103,.108,.266)
    for(let j=0;j<3;j++)box(wing,m.white,start-.156+j*.083,0,1.31*s,.054,.104,.28)
   }
  }else{
   // A short drive and a triangular open frame separate the rigid
   // photovoltaic panels from the service module.
   box(wing,m.edge,1.67,0,0,.37,.27,.41)
   box(wing,m.gray,1.972,.009,0,.428,.094,.39)
   for(const side of [-1,1]){
    rod(wing,m.silver,[1.71,.0,side*.19],[start,0,side*(size*.5-.027)],.026,10)
    rod(wing,m.lacquer,[1.92,0,side*.164],[start,0,side*.203],.025)
    box(wing,m.gray,2.172,0,side*.179,.11,.12,.115)
    rod(wing,m.rail,[2.145,0,side*.17],[start,.01,side*.558],.012)
   }
  }
  for(let j=0;j<count;j++){
   const dz=split?(j-.5)*(gap+size):0
   for(let k=0;k<n;k++){
    let x=start+(k+.5)*seg
    const a=plane(wing,m[tag],x,0,dz,size-.035,seg-.034)
    a.rotation.order='XYZ';a.rotation.x=-pi/2;a.rotation.z=-pi/2
    a.castShadow=true
    box(wing,split?m.copper:m.silver,x-seg/2,-.002,dz,.034,.038,size)
    for(let side of [-1,1])box(wing,split?m.pvTape:m.edge,x,.002,dz+side*(size*.5-.023),seg,.03,split?.095:.035)
    if(split)for(let k=1;k<=3;k++)box(wing,m.copper,x+seg*(k/4-.5),.004,dz,.011,.014,size)
    else if(panels===4)box(wing,m.pvStrip,x,0,dz,.016,.015,size)
   }
   if(split&&!core){
    // The dark transverse break and russet edge tape are both visible
    // on the Wentian photo. Leave the central deployer clear.
    const x=start+len*.733
    box(wing,m.pvStrip,x,0,dz,.931,.034,size)
    for(let s of [-1,1])box(wing,m.edge,x+s*.453,0,dz,.032,.05,size)
    for(let k=-2;k<=2;k++)for(const s of [-1,1])
      box(wing,m.silver,x+.352*s,.02,dz+k*.48,.049,.018,.104)
   }
   for(let x of [start,start+len]) {
    box(wing,m.silver,x,0,dz,.126,.166,size+.09)
    box(wing,split?m.pvTape:m.white,x,.095,dz,.12,.05,size)
   }
  }
 }
}
export function port(g,m,z,r=1){
 const root=group(g,0,0,z);root.scale.setScalar(r)
 cyl(root,m.gray,.05,.907,.23)
 cyl(root,m.black,-.08,.835,.076)
 cyl(root,m.foil,-.126,.66,.047)
 torus(root,m.silver,-.18,.796,.085);torus(root,m.rail,-.19,.64,.023)
 torus(root,m.gray,-.17,.493,.034)
 cyl(root,m.edge,-.163,.449,.04)
 cyl(root,m.lacquer,-.189,.411,.032)
 torus(root,m.gray,-.204,.384,.008)
 if(detail)coupling(root,m)
 // Recessed cover and machined edges. The screw pattern is schematic.
 for(let i=0;i<24;i++){
  const a=i*pi/12
  const x=.425*cos(a),y=.425*sin(a)
  cyl(root,m.black,-.187,.011,.014,.011,x,y,6)
  cyl(root,m.edge,-.196,.007,.008,.007,x,y,6)
  if(i%2===1){
   const b=surface(root,-.229,.805,a)
   box(b,m.foil,0,0,0,.106,.105,.053)
   box(b,m.edge,0,0,-.031,.091,.072,.024)
   for(let s of [-1,1])cyl(b,m.white,-.048,.009,.017,.009,s*.028,0,6)
  }
 }
 for(const s of [-1,1]){
  const h=surface(root,-.205,.228,s*pi/2)
  box(h,m.silver,0,0,0,.259,.047,.018)
  box(h,m.gray,0,0,-.017,.205,.016,.021)
 }
 for(let i=0;i<12;i++){
  const a=surface(root,-.18,.896,i*tau/12)
  box(a,m.lacquer,0,0,0,.16,.137,.118)
  cyl(a,m.socket,-.071,.032,.032,.032,0,0,8)
 }
 for(let i=0;i<3;i++){
  const a=surface(root,-.19,.69,i*tau/3)
  box(a,m.silver,0,0,0,.3,.06,.24).rotation.x=.37
 }
 return root
}
function skin(g,m,base,end,r,seed=1) {
 const len=end-base,rng=random(seed*3339)
 if(detail)jacket(g,m,base,end,r,seed)
 else cyl(g,m.sheet,(base+end)/2,r,len,r,0,0,64)
 const trim=(z,sz)=>cyl(g,m.silver,z,r+.026,sz,r+.026,0,0,64)
 for(let z of [base+.05,end-.05]){
  trim(z,.08);torus(g,m.gray,z,r+.025,.013)
  for(let j=0;j<24;j++){
   const b=surface(g,z,r+.037,tau*j/24)
   box(b,m.edge,0,0,0,.071,.042,.09)
  }
 }
 for(let k=0;k<Math.floor(len/1.9);k++){
  const z=base+(k+1)*len/(Math.floor(len/1.9)+1)
  trim(z,.031)
 }
 for(let i=0;i<12;i++){
  const angle=tau*(i+.5)/12
  const a=surface(g,base,r+.022,angle)
  if(i%3===1){
   const n=Math.ceil(len/1.83)
   for(let j=0;j<n;j++) {
    const z=len/n*(j+.5),w=len/n*.38
    rod(a,m.rail,[0,.127,z-w],[0,.127,z+w],.023)
    for(let s of [-1,1]){
     rod(a,m.silver,[0,0,z+s*(w+.04)],[0,.13,z+s*w],.025)
     box(a,m.gray,0,0,z+s*w,.093,.062,.122)
    }
   }
  }
  if(i%4===2 && len>2){
   box(a,m.white,0,.017,len/2,.34,.074,len-.3)
   for(let j=0;j<4;j++)box(a,m.silver,.084*(j-1.5),.062,len/2,.019,.023,len-.3)
  }
  for(let j=0;j<Math.floor(len*.74);j++){
   const z=(j+.5)*len/Math.floor(len*.74),x=(rng()-.5)*.34
   if(i%3!==1&&rng()>.48){
    const width=.16+rng()*.36,h=.17+rng()*.37
    box(a,m.edge,x,0,z,width,.036,h)
    box(a,rng()<.19?m.foil:m.lacquer,x,.03,z,width-.027,.058,h-.04)
    if(width>.29&&h>.286){
     for(let s of [-1,1])for(let k of [-1,1])
      rod(a,m.gray,[x+.412*width*s,.055,z+h*k*.382],[x+width*s*.412,.069,z+h*k*.382],.011,6)
    }
    if(rng()>.39)box(a,m.gray,x+.022,.068,z,.052,.021,h*.45)
    else for(let j=0;j<4;j++)box(a,m.gray,x,.068,z+(j-1.5)*.035,width*.66,.011,.012)
   }else if(rng()>.5){
    box(a,m.edge,.24,.01,z,.09,.049,.17)
    box(a,rng()>.33?m.socket:m.red,.24,.044,z,.068,.025,.09)
   }
  }
 }
}
function flag(g,m,z,r,angle,size=.71,word=false){
 const panel=surface(g,z,r+.058,angle)
 box(panel,m.white,0,0,0,size*1.1,.039,size*.79)
 const p=plane(panel,m.flag,0,.022,0,size,size/1.5);p.rotation.x=-pi/2
 if(word){
  box(panel,m.white,0,0,size*.623,size*1.1,.04,size*.31)
  plane(panel,m.china,0,.022,size*.625,size*1.03,size*.256).rotation.x=-pi/2
 }
}
function blister(g,m,z,r,a,big=.28){
 const b=surface(g,z,r,a); b.rotation.order='ZXY';b.rotation.x=-pi/2
 cyl(b,m.gray,.01,big+.04,.097);cyl(b,m.silver,.069,big,.077)
 cyl(b,m.glass,.113,big*.77,.025);torus(b,m.white,.121,big*.85,.021)
 if(detail)lensRim(b,m,big)
}
function antenna(g,m,z,r,a,scale=1){
 let a0=surface(g,z,r,a);a0.scale.setScalar(scale)
 box(a0,m.edge,0,.081,0,.44,.23,.42)
 rod(a0,m.white,[0,.12,0],[.15,.65,.17],.058)
 const d=group(a0,.15,.65,.17);d.rotation.x=-1.18;d.rotation.y=.24
 cyl(d,m.gray,0,.16,.25,.47);cyl(d,m.lacquer,.15,.488,.051)
 torus(d,m.silver,.184,.477,.021)
 for(let j=0;j<3;j++)rod(d,m.edge,[cos(j*tau/3)*.39,sin(j*tau/3)*.39,.181],[0,0,.48],.015)
 cyl(d,m.rail,.45,.065,.17)
}
function arm(parent,m,points,r=.15) {
 const g=group(parent)
 if(detail)sleeve(g,m,points,r)
 points.forEach(([x,y,z],i)=>{
  if(i){
   const p=points[i-1]
   rod(g,m.gray,p,[x,y,z],r*1.14,14)
   const tangent=p.map((e,k)=>points[i][k]-e)
   rod(g,m.lacquer,p.map((e,k)=>e+tangent[k]*.085),p.map((e,k)=>e+tangent[k]*.915),r*1.24,14)
  }
  ball(g,m.edge,x,y,z,r*1.59)
  cyl(g,m.white,z,r*1.37,r*3,r*1.37,x,y,16)
  cyl(g,m.gray,z+r*1.56,r*.86,r*.18,r*.86,x,y,16)
 })
 return weld(g)
}
// In inspection mode the same construction functions retain a group per
// functional volume. They are not mechanical separation instructions.
function tianhe(m,parts){
 let g=group()
 parts?.push(g)
 ball(g,m.sheet,0,0,0,1.41,1,1,40)
 for(const a of [0,-pi/2,pi/2]){
  const u=group(g);u.rotation.y=a;cyl(u,m.lacquer,-1.19,1,.45,1.05)
  port(u,m,-1.45,1.06)
 }
 const nadir=group(g);nadir.rotation.x=-pi/2;cyl(nadir,m.sheet,-1.2,1.01,.45);port(nadir,m,-1.45)
 const hatch=group(g);hatch.rotation.x=pi/2;port(hatch,m,-1.27,.82)
 for(let j=0;j<7;j++){
  const a=j*tau/7
  const x=cos(a),z=sin(a);rod(g,m.rail,[x,.87,z],[x*1.06,1.14,z*1.06],.036)
 }
 const rim=torus(g,m.rail,0,1.06,.036,0,1.14);rim.rotation.x=pi/2
 if(parts){g=group();parts.push(g)}
 cyl(g,m.gray,1.48,1.02,.44);cyl(g,m.lacquer,1.79,1.03,.38,1.4)
 skin(g,m,1.98,6.52,1.4,21)
 blister(g,m,4.4,1.4,pi/2,.195)
 for(let a of [0,pi,-pi/2])blister(g,m,3.03,1.4,a,.25)
 if(parts){g=group();parts.push(g)}
 cyl(g,m.lacquer,6.828,1.4,.625,2.095)
 skin(g,m,7.14,11.42,modules[0].diameter/2,23)
 if(parts){g=group();parts.push(g)}
 skin(g,m,11.42,13.77,2.055,25)
 cyl(g,m.foil,13.921,2.055,.313,1.47)
 cyl(g,m.lacquer,14.26,1.47,.38,1.06)
 cyl(g,m.socket,14.51,1.046,.18)
 const rear=group(g,0,0,coreAft-.265);rear.rotation.y=pi;port(rear,m,0)
 for(let i=0;i<4;i++){
  const b=surface(g,13.88,1.686,i*pi/2+pi*.25)
  cyl(b,m.gray,.03,.18,.68,.29);cyl(b,m.socket,.38,.24,.04)
 }
 if(parts)g=parts[2]
 if(!parts)for(let i=0;i<3;i++)cable(g,m.foil,[[.35+i*.091,1.32,4.5],[.35+i*.091,1.398,6.42],[.37+i*.095,2.133,7.262],[.37+i*.095,2.137,8.53]],.038)
 antenna(parts?parts[1]:g,m,4.49,1.4,1.64,1.17)
 // Split radiator banks along the large cylinder. Edge seals and pipe
 // runs cast their own short shadows in the low-angle close pass.
 for(let j=0;j<8;j++){
  const a=surface(g,9.53,2.108,(j+.5)*pi/4)
  if([0,2,4,7].includes(j))continue
  for(let z=0;z<3;z++){
   let p=group(a,0,.016,(z-1)*1.06)
   box(p,m.silver,0,0,0,.737,.058,1.025)
   box(p,m.lacquer,0,.039,0,.705,.024,.982)
   for(let x=-3;x<4;x++)box(p,m.white,x*.096,.055,0,.088,.008,.971)
   for(let s of [-1,1])box(p,m.edge,.339*s,.061,.405,.038,.026,.09)
  }
 }
 if(!parts)for(let s of [1,-1]){
  for(let i=0;i<3;i++){
   const z=2.1+.06*i
   cable(g,i==1?m.foil:m.silver,[[s*.56,.96,1.13],[s*.653,1.1,1.43],[s*.68,1.31,z],[s*.67,1.31,z+.71],[s*.52,1.35,3.1+i*.185]],.034,16)
  }
 }
 if(!parts)return weld(g)
}
function lab(m,w,parts){
 let g=group()
 parts?.push(g)
 port(g,m,.24);cyl(g,m.edge,.57,1.01,.52,1.22)
 cyl(g,m.sheet,1.04,1.22,.45,2.1)
 skin(g,m,1.265,w?9.154:8.42,modules[w?1:2].diameter/2,w?9:12)
 // The zenith view resolves a flag on the flank of Wentian. It
 // cannot establish a flag count for the far side of the station.
 if(w)flag(g,m,7.07,2.1,2.595,.62,true)
 else blister(g,m,2.01,2.1,1.97,.238)
 // Narrow harnesses, retainers and overbraids along the service raceway.
 for(let side of [1,-1]){
  const s=surface(g,1.585,2.095,pi/2+side*.623)
  for(let i=0;i<4;i++){
   let x=.07*i-.11
   cable(s,i%2?m.silver:m.lacquer,[[x-.092,.008,.183],[x,.083,.38],[x,.092,1.22],[x+.05,.084,1.54],[x+.05,.093,4.11],[x,.091,4.55],[x,.076,6.08],[x-.07,.01,6.26]],.026-(i%2)*.006,37)
  }
  for(let z of [.512,1.104,1.82,2.69,3.58,4.28,5.1,5.89]){
   const shift=z>1.4&&z<4.54?.048:0
   box(s,m.gray,shift,.103,z,.335,.049,.049)
   for(let a of [-1,1])box(s,m.silver,a*.16+shift,.063,z,.033,.133,.059)
  }
 }
 if(parts){g=group();parts.push(g)}
 // Pressurised EVA airlock / experiment cargo airlock and external racks.
 if(w){
  cyl(g,m.foil,9.424,2.09,.54,1.57)
  skin(g,m,9.694,11.975,1.571,7)
  const a=group(g,0,-1.47,10.836);a.rotation.x=-pi/2
  port(a,m,-.08,.83)
  for(let s of [-1,1]){
   box(g,m.lacquer,s*1.61,0,10.831,.37,1.23,2.19)
   for(let i=0;i<4;i++)box(g,m.edge,s*1.81,.26,9.976+i*.57,.1,.49,.21)
  }
  blister(g,m,9.95,1.57,.58,.22)
  for(let k=0;k<6;k++){
   const p=surface(g,10.834,1.583,(k+1)*pi/7)
   box(p,m.rim||m.edge,0,.026,0,.44,.046,1.9)
   for(let j=-1;j<=1;j++){
    box(p,m.white,0,.078,j*.633,.406,.133,.582)
    box(p,m.gray,.033,.15,j*.633,.257,.037,.381)
    cyl(p,m.lacquer,j*.633+.06,.075,.28,.069,.053,.167,10)
   }
  }
 }else{
  cyl(g,m.lacquer,8.611,2.1,.397,1.966)
  cyl(g,m.foil,11.865,1.965,.312,1.54)
  // Electronics and mounting plates break up the orbital silhouette
  // around the load cabin. Slots illustrate banks, not active loads.
  for(let s of [-1,1]){
   const row=group(g,1.61*s,1.18,10.228);row.rotation.z=s*-.678
   for(let j=0;j<3;j++){
    const b=group(row,0,0,(j-1)*.827)
    box(b,m.edge,0,0,0,.721,.214,.798)
    box(b,m.white,0,.139,0,.695,.095,.729)
    for(let e of [-1,1]){
     box(b,m.foil,.203*e,.222,0,.203,.085,.648)
     for(let k of [-1,1])box(b,m.gray,.202*e,.27,.185*k,.168,.031,.154)
    }
   }
  }
 }
 if(parts){g=group();parts.push(g)}
 cyl(g,m.foil,12.175,1.54,.412,1.34)
 cyl(g,m.lacquer,13.807,1.341,2.858,.905)
 // Both labs taper into a resource compartment before the truss.
 for(let j=0;j<10;j++){
  const p=surface(g,13.733,1.162,pi*j/5+.14)
  p.rotation.order='ZXY';p.rotation.x=.154
  box(p,m.edge,0,.01,0,.317,.034,2.59)
  box(p,j%3?m.white:m.lacquer,0,.036,0,.263,.036,2.48)
  for(let k=0;k<6;k++)box(p,m.silver,0,.059,-1.05+.423*k,.279,.01,.021)
 }
 // Both lab dishes are by the resource compartments, clear of the
 // working cylinders. Pointing and mounts are approximate.
 antenna(g,m,13.36,1.18,1.13,1.09)
 // Narrow harness tubes and truss corner posts in the resource module.
 for(let i=0;i<6;i++){
  const r=surface(g,12.27,1.407,pi*i/3+.173)
  for(let j=0;j<2;j++){
   const x=.085*j
   cable(r,j?m.gray:m.silver,[[x,.006,0],[x,.065,.245],[x+.121,.017,.56],[x+.11,-.13,1.41],[x+.123,-.277,2.284],[x+.03,-.35,2.61],[x,-.468,2.919]],.034,19)
  }
  for(let k=0;k<4;k++){
   const rack=group(r,.13,-.012-.091*k,.618+k*.566)
   rack.rotation.x=.15
   box(rack,m.gray,0,0,0,.234,.114,.092)
   box(rack,m.lacquer,0,.069,0,.294,.037,.094)
  }
  const strut=group(r,0,-.27,1.775)
  strut.rotation.x=.149
  box(strut,m.edge,.309,.044,0,.066,.133,2.683)
  for(let n=0;n<3;n++)box(strut,m.white,.33,.11,n-.86,.124,.066,.135)
 }
 cyl(g,m.edge,15.27,.911,.085,.796)
 cyl(g,m.foil,15.412,.777,.227,.533)
 for(let i=0;i<4;i++) {
  const p=surface(g,15.29,.627,i*pi/2+.785)
  cyl(p,m.gray,.02,.14,.548,.27);cyl(p,m.socket,.3,.234,.034)
 }
 cyl(g,m.edge,15.82,.387,.891,.267)
 // The outboard truss and yoke terminate the 17.9 m hull.
 for(let i=0;i<4;i++){
  const a=surface(g,15.62,.48,i*pi/2+.785)
  box(a,m.lacquer,0,0,0,.11,.12,3.72)
  for(let j=0;j<5;j++)rod(a,m.silver,[-.34,-.14,-1.74+j*.682],[.34,-.14,-1.06+j*.682],.037)
 }
 for(let j=0;j<6;j++)cyl(g,m.white,13.55+j*.66,.55,.084,.55,0,0,8)
 cyl(g,m.foil,16.91,.5,.76)
 cyl(g,m.white,17.44,.62,.45)
 const end=modules[w?1:2].length
 cyl(g,m.silver,(end+17.6)/2,.59,end-17.6)
 if(!parts)return weld(g)
}
function vehicleArray(g,m,{axis,span,chord,panels}){
 array(g,m,axis,span,chord,{panels})
}
function visiting(m,cargo,parts){
 let g=group()
 parts?.push(g)
 port(g,m,.24,.87);cyl(g,m.silver,.57,.744,.48,1.08)
 if(cargo){
  cyl(g,m.satin,1.07,1.08,.52,1.675)
  skin(g,{...m,sheet:m.satin},1.335,6.67,1.675,34)
  const drive=parts?group():g
  if(parts)parts.push(drive)
  cyl(drive,m.lacquer,6.87,1.67,.4,1.43)
  skin(drive,m,7.07,9.77,1.435,18)
  for(let j=0;j<4;j++){
   const a=surface(g,4.3,1.686,j*pi/2+pi/8)
   box(a,m.edge,0,0,0,.175,.05,3.8)
   box(a,m.silver,0,.03,0,.148,.044,3.8)
   for(let k=0;k<6;k++)box(a,m.gray,0,.064,-1.7+k*.68,.18,.038,.065)
  }
  g=drive
  if(!parts)vehicleArray(g,m,visitingWings.tianzhou)
  cyl(g,m.foil,9.825,1.41,.148,1.339)
  torus(g,m.silver,9.91,1.33,.061)
  cyl(g,m.gray,9.97,1.09,.165)
  cyl(g,m.silver,10.09,.629,.144)
  cyl(g,m.black,10.16,.492,.066)
  for(let i=0;i<8;i++){
   const t=surface(g,9.93,1.028,(i+.5)*pi/4)
   if(i%2===0){
    cyl(t,m.gray,.192,.118,.42,.143);cyl(t,m.edge,.463,.14,.413,.225)
    cyl(t,m.socket,cargoLength-9.93-.011,.208,.022);torus(t,m.rail,.654,.223,.017,0,0,16)
   }else{
    box(t,m.lacquer,0,0,.055,.49,.32,.18)
    box(t,m.gray,0,0,.148,.32,.17,.03)
   }
  }
 }else{
  const drive=parts?group():g
  skin(g,{...m,sheet:m.satin},.816,2.89,1.125,17)
  for(let i=0;i<6;i++){
   const s=surface(g,.775,1.117,(i+.5)*pi/3)
   box(s,m.gray,0,.021,.033,.241,.056,.24)
   cyl(s,m.silver,-.097,.063,.175,.068,0,.021,12)
   box(s,m.white,0,.072,.057,.146,.066,.15)
   const p=surface(drive,6.95,1.355,(i+.5)*pi/3)
   box(p,m.edge,0,.02,.21,.442,.088,2.75)
   box(p,m.silver,0,.068,.225,.417,.027,2.55)
   for(let j=0;j<5;j++)box(p,m.lacquer,(j-2)*.078,.097,.267,.061,.04,2.385)
  }
  // Bell-shaped return module. Axial stations are approximate from
  // in-orbit silhouettes, never presented as manufacturing dimensions.
  cyl(g,m.lacquer,3.01,1.123,.252,.769)
  if(parts){g=group();parts.push(g,drive)}
  cyl(g,m.socket,3.16,.789,.165,.747)
  const ablator=metal(0xa2acbd,.69,.286,{bumpMap:fineGrain(93),bumpScale:.005})
  const contour=[[.726,3.147],[.76,3.21],[.812,3.244],[.893,3.301],[.98,3.411],[1.04,3.557],[1.092,3.783],[1.164,4.18],[1.225,4.53],[1.249,4.729],[1.251,4.934],[1.238,5.057],[1.207,5.131]]
  const shell=new T.Mesh(new T.LatheGeometry(contour.map(v=>new T.Vector2(...v)),72),ablator)
  shell.rotation.x=pi/2;g.add(shell)
  torus(g,m.gray,3.27,.859,.019)
  torus(g,m.socket,4.939,1.248,.014)
  for(let i=0;i<10;i++){
   const a=(i+.5)*pi/5
   const b=surface(g,5.125,1.239,a)
   box(b,m.socket,0,.001,0,.185,.065,.143,.012)
   for(let s of [-1,1])box(b,m.silver,s*.074,.035,0,.02,.021,.116)
   box(b,m.edge,0,.011,.079,.097,.035,.189)
   if(i%5===0||i%5===4)continue
   const j=surface(g,4.657,1.242,a)
   box(j,m.gray,0,0,0,.137,.023,.241,.011)
   box(j,m.socket,0,.014,0,.086,.015,.152)
  }
  for(let i=0;i<4;i++){
   const a=pi*.5+i*pi*.5
   const b=surface(g,3.222,.81,a)
   box(b,m.gray,0,0,0,.165,.175,.139,.026)
   box(b,m.edge,0,.069,0,.135,.068,.118)
  }
  for(let a of [0,pi]){
   blister(g,m,4.23,1.162,a,.268)
   const p=surface(g,4.226,1.298,a)
   p.rotation.order='ZXY';p.rotation.x=-pi/2
   torus(p,m.rail,.002,.23,.018)
   torus(p,m.silver,.011,.29,.028)
   for(let i=0;i<12;i++)cyl(p,m.socket,.036,.012,.012,.012,.267*sin(i*pi/6),.267*cos(i*pi/6),6)
  }
  g=drive
  cyl(g,m.socket,5.235,1.218,.223)
  cyl(g,m.silver,5.5,1.25,.324,1.364)
  skin(g,m,5.662,8.69,1.36,41)
  if(!parts)vehicleArray(g,m,visitingWings.shenzhou)
  for(let i=0;i<4;i++){
   const p=surface(g,8.76,.81,i*pi/2+.786)
   cyl(p,m.gray,0,.17,.52,.24);cyl(p,m.black,.27,.22,.039)
  }
  blister(parts?parts[0]:g,m,2.53,1.13,1.38,.114)
 }
 if(!parts)return weld(g)
}
// Dedicated laboratory transposition hardware. The support attaches at
// the node, the rotary linkage on the docking face follows the moving lab.
// Dimensions and joint travel are schematic, not engineering CAD.
function link(root,m,s,core){
 const socket=v(s*.943,.932,-.751)
 ball(core,m.gray,socket.x,socket.y,socket.z,.172)
 const linkage=group(root)
 const elbow=ball(linkage,m.rail,0,0,0,.157)
 const adapter=ball(linkage,m.lacquer,0,0,0,.176)
 const links=[0,1].map(()=>cyl(linkage,m.white,0,.092,1))
 function join(t,a,b){
  const ab=b.clone().sub(a)
  t.scale.y=ab.length()
  t.position.copy(a).lerp(b,.5)
  t.quaternion.setFromUnitVectors(v(0,1,0),ab.normalize())
 }
 return (u,bend,offset)=>{
  linkage.visible=u>=.405&&u<=.946
  if(!linkage.visible)return
  const pt=v(-s*.276,1.127,offset+.618).applyAxisAngle(v(0,1,0),pi-s*bend*pi/2)
  const mid=socket.clone().lerp(pt,.5);mid.y+=Math.sqrt(Math.max(.02,1.-.25*pt.distanceToSquared(socket)))
  adapter.position.copy(pt);elbow.position.copy(mid)
  join(links[0],socket,mid);join(links[1],mid,pt)
 }
}
export function spaceStation(){
 let m=finishes(),root=group()
 let core=tianhe(m);root.add(core)
 let primary=group(root);array(primary,m,wings.coreAxis,wings.coreSpan,wings.coreWidth,{core:true});weld(primary)
 let labs=[1,-1].map(s=>{
  let pivot=group(root),body=lab(m,s>0)
  pivot.add(body);let sails=group(pivot,0,0,wings.axis-nodeFace)
  array(sails,m,0,wings.span,wings.width);weld(sails)
  return {s,pivot,body,sails,cargo:s===-1?freight(pivot,m):null,hinge:link(root,m,s,core)}
 })
 const platforms=externalPlatforms(labs[1].body,m)
 // Separate meshes make picking follow the actual links and elbow.
 // Change poses at a chapter cut; no transfer trajectory is inferred.
 const wentian=labs[0].body
 const earlyArm=arm(core,m,[[-1,1.1,3],[-1.38,1.81,3.33],[-1.45,2.03,3.72],[-1.56,2.34,7.64],[-1.33,2.18,11.61],[-1.3,2,11.96],[-1.19,1.68,12.1]])
 const smallArm=arm(wentian,m,[[.64,1.75,7.95],[.49,2.35,8.06],[.22,2.43,10.28],[.07,2.14,12.67],[0,1.53,12.83]],.091)
 const parkedArm=arm(wentian,m,foldedArm)
 const forward=visiting(m,false);forward.rotation.y=pi;forward.position.z=-1.74;root.add(forward)
 const aft=visiting(m,true);aft.position.z=coreAft+.03;root.add(aft)
 const leaving=forward.clone();root.add(leaving)
 function configure({wt=1,mt=1,ships=true,depart=-1,coreWings=1,payload=.25,section=false,spread=0}={}){
  const dx=10.7*map(spread,.18,.985)
  forward.position.z=-1.74-11.5*map(spread,0,.73)
  aft.position.z=coreAft+.03+9.35*map(spread,.085,.835)
  primary.scale.x=Math.max(.002,coreWings);primary.visible=coreWings>0
  labs.forEach(({s,pivot,body,sails,hinge,cargo},i)=>{
   pivot.position.x=dx*s
   const u=i?mt:wt
   pivot.visible=u>=0
   const bend=Math.max(0,Math.min(1,(u-.45)/.455))
   pivot.rotation.y=pi-s*bend*pi/2
   const off=nodeFace+Math.max(0,1-u/.285)*20+sin(bend*pi)*.65
   hinge(u,bend,off)
   if(cargo)cargo(off,payload,section)
   body.position.z=off;sails.position.z=off+wings.axis-nodeFace
   // Flex arrays are initially short. Second deployment follows axial
   // docking, BEFORE the lab turns. Pivot the tracking yoke out of plane
   // during the second arrival, an illustration, not a telemetry angle.
   sails.scale.x=(i?.256:.20)+(i?.744:.80)*map(u,.294,.404)
   // Figure 5A, fourth configuration. Wentian has already moved to
   // the side; its paired arrays are drawn upright at this point.
   sails.rotation.z=i?0:pi*.5*map(mt,-.14,.13)*(1-map(mt,.56,.935))
  })
  // The two leaves deploy after assembly. Omit them in the cutaway
  // so the moving door and the load remain visible.
  platforms.visible=mt>=1&&!section
  const flyaround=ships&&wt>=1&&mt>=1
  earlyArm.visible=smallArm.visible=!flyaround
  parkedArm.visible=flyaround
  forward.visible=aft.visible=ships
  leaving.visible=depart>=0
  if(leaving.visible){leaving.position.set(0,-1.69-depart,0);leaving.rotation.set(pi/2,0,pi/2)}
 }
 configure()
 return {root,core,labs,primary,forward,aft,leaving,parkedArm,configure,m}
}

// Display spacing is deliberately detached from flight distance. The cross
// plates are neutral cut faces, not representations of hidden hardware.
export const subdivisions=[
 {ends:[-1.71,1.28,6.52,11.42,14.89],r:[1.0,1.38,2.03],gap:2.51},
 {ends:[0,9.694,11.97,17.9],r:[2.015,1.5],gap:2.88},
 {ends:[0,8.42,12.02,17.88],r:[2.015,1.5],gap:2.91},
 {ends:[0,3.146,5.122,9.02],r:[.751,1.19],gap:1.86},
 {ends:[0,6.67,10.6],r:[1.60],gap:2.38}
]
export function splitAt(id,spread){
 const {ends,gap}=subdivisions[id]
 const n=ends.length-1
 const step=Array.from({length:n-1},(_,i)=>map(spread,.163*i,.7+i*.145)*gap)
 const total=step.reduce((a,b)=>a+b,0)
 let a=-(ends[0]+ends[n]+total)*.5
 return ends.slice(0,n).map((z,i)=>{
  const shift=a
  a+=step[i]||0
  return {mid:(z+ends[i+1])*.5+shift,shift,lo:z+shift,hi:ends[i+1]+shift}
 })
}
export function studyVehicle(m,id){
 const root=group(),parts=[],cfg=subdivisions[id]
 if(id===0)tianhe(m,parts)
 else if(id<=2)lab(m,id===1,parts)
 else visiting(m,id===4,parts)
 const cut=metal(0x29353b,.43,.58)
 parts.forEach((part,i)=>{
  for(let j of [-1,1]){
   if(i===0&&j<0||i===parts.length-1&&j>0)continue
   const ix=i+(j>0?1:0),z=cfg.ends[ix],r=cfg.r[ix-1]
   const rim=group(part,0,0,z)
   if(j<0)rim.rotation.y=pi
   cyl(rim,cut,-.039,r,.063,r,0,0,52)
   for(const b of [.72,.98])torus(rim,m.rail,.001,r*b,.014,0,0,52)
   for(let k=0;k<16;k++)cyl(rim,m.edge,.003,.019,.026,.019,.9*r*cos(tau*k/16),.9*r*sin(tau*k/16),8)
  }
  weld(part)
  root.add(part)
 })
 if(id===2){
  freight(parts[1],m)(0,.304,false)
  externalPlatforms(parts[1],m)
 }
 function set(fraction){
  const offsets=splitAt(id,fraction)
  parts.forEach((p,i)=>{p.position.z=offsets[i].shift})
 }
 return {root,set}
}
