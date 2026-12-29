import * as T from 'three'
import { alloy, Bench, clamp, fade, light, side, surface, tau, type Point } from './fabrication'
import { chargePercent, type CarState } from './model'

/** Each row describes the centre, depth and width of a horizontal upholstery
 * section. A rounded rectangle with extra foam at the edges makes the wings. */
type Section = [y:number,x:number,depth:number,width:number]
function upholstery(stations:Section[], wing:number) {
  const p:number[]=[], faces:number[]=[]
  const rows:Section[]=[]
  // A cubic surface between foam sections, with small rolled shoulders at the
  // top. Give each end cap its own centre so it cannot pull a side normal flat.
  for(let i=0;i<stations.length-1;i++){
    const a=stations[Math.max(0,i-1)],b=stations[i],c=stations[i+1],d=stations[Math.min(stations.length-1,i+2)]
    for(let j=0;j<3;j++){
      const t=j/3
      rows.push(b.map((v,k)=>k===0?v+(c[k]-v)*t:
        .5*(2*v+(-a[k]+c[k])*t+(2*a[k]-5*v+4*c[k]-d[k])*t*t+(-a[k]+3*v-3*c[k]+d[k])*t*t*t)) as Section)
    }
  }
  rows.push(stations[stations.length-1])
  const n=40
  const square=(a:number)=>Math.sign(a)*Math.pow(Math.abs(a),.54)
  for(let j=0;j<rows.length;j++) {
    const [y,x,d,w]=rows[j]
    for(let k=0;k<n;k++) {
      const a=k/n*tau, cx=square(Math.cos(a)), sz=square(Math.sin(a))
      const bolster=wing*Math.pow(Math.abs(sz),4)*Math.sin(j/(rows.length-1)*Math.PI)
      p.push(x+d*.5*cx-bolster,y,w*.5*sz)
      if (j) {
        const l=j*n+k,r=j*n+(k+1)%n
        faces.push(l-n,l,r,r,r-n,l-n)
      }
    }
  }
  const end=(rows.length-1)*n
  const bottom=p.length/3, top=bottom+1
  p.push(rows[0][1],rows[0][0]-.004,0,rows[rows.length-1][1],rows[rows.length-1][0]+.005,0)
  for(let k=0;k<n;k++) faces.push(bottom,k,(k+1)%n,top,end+(k+1)%n,end+k)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}


/** Local occlusion on the flat carpet below a seat or case. A single small
 * texture is shared between all of the soft contacts in the cabin. */
function upholsteryShadow() {
  const size=56, data=new Uint8Array(size*size*4)
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const i=4*(size*y+x)
    const a=(x+.5)/size*2-1, b=(y+.5)/size*2-1
    const r=Math.pow(a**4+b**4,.25)
    data[i]=data[i+1]=data[i+2]=255
    data[i+3]=Math.round(255*(1-fade(r,.29,1)))
  }
  const texture=new T.DataTexture(data,size,size)
  texture.magFilter=T.LinearFilter
  texture.minFilter=T.LinearMipmapLinearFilter
  texture.generateMipmaps=true
  texture.needsUpdate=true
  return (w:number,h:number,alpha:number)=>{
    const shade=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({
      map:texture,color:0x03080c,transparent:true,opacity:alpha,depthWrite:false,toneMapped:false,
    }))
    shade.raycast=()=>{}
    shade.rotation.x=-Math.PI/2
    return shade
  }
}

/** Fine pores, with the pattern filtered away well before a pixel can alias.
 * Reference local position rather than screen coordinates so it moves with
 * the seat when passengers adjust the rail. */
function trimFinish(color:number,perforated:boolean) {
  const material=surface(color,.028,perforated? .634:.573)
  material.envMapIntensity=.58
  material.customProgramCacheKey=()=>perforated?'cushion':'leather'
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 upholstery;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n upholstery=position;')
    shader.fragmentShader='varying vec3 upholstery;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 fabric=vec2(upholstery.z,upholstery.y+upholstery.x)*160.;
      float masking=1.-smoothstep(.17,.68,max(fwidth(fabric.x),fwidth(fabric.y)));
      vec2 spot=fract(fabric+vec2(.5*mod(floor(fabric.y),2.),0.))-.5;
      float pores=1.-smoothstep(.07,.23,length(spot));
      float seam=.89+.11*smoothstep(.415,.82,upholstery.y);
      float grain=.92+.08*fract(sin(dot(floor(fabric*4.),vec2(.212,4.128)))*341.17);
      diffuseColor.rgb*=seam*mix(1.,grain-pores*${perforated?'.48':'.12'},masking);
    `)
  }
  return material
}

function seating(f:ReturnType<typeof alloy>) {
  const leather=trimFinish(0x815d46,false), insert=trimFinish(0xb89471,true)
  const stitch=surface(0x7f694f,.08,.61)
  const frame=new Bench()
  const front=new Bench()
  // A battery under the flat floor leaves only a shallow cable channel.
  const carpet=surface(0x11191e,.02,.94)
  carpet.envMapIntensity=.41
  frame.box(carpet,[.02,.342,0],[2.405,.038,1.575],.018)
  frame.box(f.graphite,[1.064,.418,0],[.21,.157,1.48],.026)
  frame.box(f.rubber,[1.675,.54,0],[1.12,.039,1.216],.012)
  frame.box(f.rubber,[2.2,.573,0],[.072,.052,1.262],.01)
  frame.box(f.steel,[2.198,.606,0],[.048,.006,1.123],.003)
  for(let i=0;i<17;i++) frame.box(f.black,[1.675,.563,(i-8)*.067],[.94,.008,.012],.004)
  for(const s of [-1,1]) {
    frame.box(f.black,[1.646,.655,s*.66],[1.006,.241,.14],.057,undefined,2)
    frame.box(f.insulator,[1.924,.781,s*.643],[.34,.014,.114],.006)
    frame.box(f.black,[.024,.407,s*.773],[2.105,.141,.067],.017)
    frame.box(f.aluminium,[.022,.481,s*.765],[1.951,.011,.032],.004)
    frame.box(f.graphite,[-.624,.364,s*.375],[.702,.013,.57],.006)
    for(let i=0;i<6;i++) frame.box(f.rubber,[-.718+i*.044,.374,s*.376],[.018,.009,.373])
  }
  // Fitted rear mats and binding around their four rounded corners.
  for(const s of [-1,1]){
    frame.box(carpet,[.26,.366,.43*s],[.487,.009,.509],.004)
    const edge:Point[]=[]
    for(const [x,z,first] of [[.442,.628,0],[.078,.628,.25],[.078,.232,.5],[.442,.232,.75]]) {
      for(let i=0;i<=5;i++)edge.push([x+.041*Math.cos((first+i*.05)*tau),.371,s*(z+.041*Math.sin((first+i*.05)*tau))])
    }
    frame.wire(f.graphite,edge,.0026,40,5,true)
    for(const t of [-1,1]){
      const z=.387*s+t*.182
      frame.box(f.black,[-.271,.382,z],[.672,.028,.044],.005)
      frame.box(f.graphite,[.05,.389,z],[.041,.033,.048],.006)
      frame.box(f.black,[-.276,.403,z],[.608,.003,.011])
    }
  }
  const cushion=upholstery([
    [.418,0,.358,.412],[.44,0,.45,.482],[.492,-.01,.488,.494],[.548,-.018,.499,.483],
    [.575,-.028,.471,.455],[.582,-.029,.417,.392]],.005)
  const back=upholstery([
    [.513,.198,.135,.392],[.561,.194,.17,.473],[.64,.211,.155,.493],
    [.74,.235,.129,.472],[.849,.261,.131,.455],[.969,.297,.151,.447],
    [1.04,.318,.152,.437],[1.09,.336,.131,.369],[1.119,.345,.103,.253]],.114)
  const pad=upholstery([[1.117,.321,.096,.172],[1.134,.326,.13,.236],
    [1.19,.34,.157,.254],[1.264,.359,.134,.244],[1.297,.362,.113,.194],[1.303,.361,.094,.162]],.014)
  function seat(b:Bench,x:number,z:number,rear:boolean) {
    const y=rear ? .026:0, w=rear ? .975:1, scale:Point=[rear ? .78:1,rear ? .91:1,w]
    const offset:Point=[x,rear ? .078:0,z]
    b.add(cushion,leather,[x,y,z],undefined,[1,1,w])
    b.add(back,leather,offset,undefined,scale)
    b.add(pad,leather,offset,undefined,scale)
    b.box(insert,[x-.039,.578+y,z],[.389,.025,.302],.012,[0,0,-.054],2)
    const px=(xx:number)=>x+xx*scale[0], py=(yy:number)=>offset[1]+yy*scale[1]
    b.box(insert,[px(.171),py(.828),z],[.035,.434*scale[1],.289*w],.017,[0,0,-.257],2)
    b.box(f.black,[px(.328),py(.821),z],[.03,.417*scale[1],.338*w],.015,[0,0,-.257],2)
    b.box(f.graphite,[px(.33),py(.729),z],[.055,.139,.327*w],.022,[0,0,-.252])
    b.box(f.rubber,[px(.334),py(.791),z],[.051,.012,.328*w],.005,[0,0,-.252])
    for(const s of [-1,1]) {
      const zz=z+.173*s*w
      b.wire(stitch,[[px(.125),py(.57),zz],[px(.099),py(.703),zz],
        [px(.127),py(.823),zz],[px(.199),py(.993),zz],[px(.286),py(1.074),zz]],.0021,19,5)
      b.wire(stitch,[[x-.251,.55+y,zz],[x-.188,.579+y,zz],[x-.023,.582+y,zz],[x+.16,.574+y,zz]],.0018,15,5)
      b.bar(f.steel,[px(.336),py(1.074),z+s*.069],[px(.329),py(1.17),z+s*.069],.009)
      b.box(leather,[x-.019,.563+y,z+s*.192],[.424,.069,.083],.033,[0,0,-.046],2)
      if(!rear) {
        // The magazine pocket follows the seat, down to the piping and the
        // small hook along the back shell. Its mouth opens towards the cabin.
        const edge=z+s*.146
        b.bar(stitch,[px(.341),py(.668),edge],[px(.368),py(.774),edge],.0014,5)
        // Bind directly into the plastic back shell (its centre plane
        // leans with the seat). No loose piping behind the seat.
        b.bar(f.graphite,[px(.333),py(.787),z+s*.154],[px(.393),py(1.015),z+s*.154],.0026,6)
        for(let n=0;n<10;n++){
          const h=.674+n*.009
          b.bar(stitch,[px(.341+(h-.668)*.25),py(h),edge],[px(.342+(h-.668)*.25),py(h+.0045),edge],.00083,4)
        }
        const runner=z+s*.182
        frame.box(f.steel,[x+.038,.385,runner],[.688,.037,.03],.007)
        // The marker on the moving carriage passes stationary centimetre
        // divisions on the two rails nearest the rear passenger.
        for(let n=-10;n<=10;n++) {
          const sx=x+.225+n*.01
          frame.box(f.steel,[sx,.4046,runner],[n%5===0?.0024:.0014,.0012,n%5===0?.024:.011])
        }
        b.box(f.structure,[x+.194,.419,runner],[.07,.039,.044],.005)
        b.box(f.black,[x+.204,.44,runner],[.033,.011,.031],.004)
        b.box(f.blue,[x+.225,.441,runner],[.005,.005,.036],.001)
        b.drum(f.steel,[x+.202,.446,runner],.006,.006,undefined,8)
        b.box(f.black,[x,.415,z+s*.182],[.435,.084,.038],.012)
        b.drum(f.graphite,[x+.174,.49,z+s*.235],.057,.031,[Math.PI/2,0,0])
      }
    }
    if(!rear){
      b.box(f.graphite,[px(.387),py(.95),z],[.019,.024,.107],.007,[0,0,-.244])
      b.box(f.steel,[px(.396),py(.95),z],[.009,.011,.085],.003,[0,0,-.244])
      b.box(f.black,[px(.379),py(.79),z],[.008,.015,.289],.004,[0,0,-.25])
      b.box(stitch,[px(.38),py(.789),z],[.003,.003,.288])
    }
    for(let i=0;i<6;i++) {
      const u=(i-2.5)*.041
      b.bar(leather,[px(.094),py(.646),z+u],[px(.192),py(1.017),z+u],.0027,5)
      b.bar(leather,[x-.203,.6+y,z+u],[x+.083,.585+y,z+u],.0024,5)
    }
    b.box(f.black,[x+.111,.559+y,z-Math.sign(z)*.265],[.061,.065,.029],.006,[0,0,-.31])
    b.box(f.red,[x+.119,.588+y,z-Math.sign(z)*.265],[.037,.014,.021],.004,[0,0,-.31])
  }
  for(const s of [-1,1]) {
    seat(front,-.335,.387*s,false)
    seat(frame,.755,.479*s,true)
  }
  frame.box(leather,[.751,.546,0],[.476,.123,.526],.059,undefined,2)
  frame.box(leather,[.949,.843,0],[.153,.531,.51],.068,[0,0,-.226],2)
  frame.box(insert,[.876,.832,0],[.056,.309,.322],.027,[0,0,-.226],2)
  frame.box(leather,[1.014,1.138,0],[.145,.147,.215],.063,undefined,2)
  const base=frame.finish('cabin','fixed'), sliders=front.finish('seats','fixed')
  const shadow=upholsteryShadow()
  for(const s of [-1,1]) {
    const foot=shadow(.851,.676,.77)
    foot.position.set(-.329,.378,s*.387)
    sliders.add(foot)
    const bench=shadow(.844,.732,.78)
    bench.position.set(.742,.363,s*.452)
    base.add(bench)
  }
  base.add(sliders)
  return {base,sliders,shadow}
}

/** The two screens are emissive surfaces inside the car. They also work when
 * viewed through the windscreen or in an exploded view. */
function display(width:number,height:number) {
  const canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=height
  const g=canvas.getContext('2d')!
  const texture=new T.CanvasTexture(canvas)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=2
  const material=new T.MeshBasicMaterial({map:texture,toneMapped:false})
  return {g,material,texture}
}

const displayPercent=(s:CarState)=>s.charging?chargePercent(s.soc):Math.round(s.soc*100)

function dashboard(f:ReturnType<typeof alloy>) {
  const desk=new Bench()
  const linen=surface(0x735b48,.07,.56), seam=surface(0x534e47,.07,.66)
  const strip=light(0x72e5ea)
  desk.box(f.black,[-1.052,.582,0],[.268,.467,1.483],.067,undefined,2)
  desk.box(linen,[-1.02,.734,0],[.269,.18,1.601],.052,[0,0,-.083],2)
  desk.box(f.graphite,[-1.077,.846,0],[.359,.104,1.645],.046,[0,0,-.066],2)
  desk.box(f.rubber,[-1.172,.857,0],[.161,.059,1.578],.028,[0,0,-.21])
  desk.box(f.rubber,[-.888,.777,0],[.026,.047,1.53],.011)
  desk.box(f.steel,[-.874,.786,0],[.009,.005,1.483],.002)
  for(let i=0;i<5;i++) desk.box(f.structure,[-.873,.758+i*.0066,0],[.006,.002,1.46])
  desk.box(strip,[-.874,.809,0],[.012,.004,1.512],.001)
  desk.box(f.black,[-.885,.683,-.446],[.022,.003,.5])
  desk.box(f.chrome,[-.871,.663,-.453],[.009,.009,.092],.004)
  for(const s of [-1,1]) {
    desk.box(f.black,[-.946,.833,.663*s],[.136,.064,.17],.03,[0,s*.205,0])
    desk.box(f.structure,[-.881,.841,.656*s],[.013,.046,.127],.006,[0,s*.205,0])
    desk.ring(f.black,[-1.043,.898,.691*s],.047,.005,[Math.PI/2,0,0])
    for(let i=-6;i<=6;i++) desk.box(seam,[-1.043,.898+i*.00005,.691*s+i*.006],[Math.sqrt(.048**2-(i*.006)**2)*2,.002,.003])
  }
  // Floating console, storage, two recessed cup holders and a stitched lid.
  desk.box(f.black,[-.408,.451,0],[.824,.207,.234],.037,undefined,2)
  desk.box(f.structure,[-.456,.585,0],[.826,.067,.228],.03,undefined,2)
  desk.box(f.rubber,[-.708,.632,0],[.241,.042,.209],.013,[0,0,-.22])
  desk.box(f.black,[-.706,.657,0],[.171,.012,.086],.006,[0,0,-.22])
  desk.box(linen,[-.159,.622,0],[.34,.109,.217],.038,undefined,2)
  for(const s of [-1,1]) {
    desk.drum(f.rubber,[-.461,.62,.052*s],.042,.007)
    desk.ring(f.steel,[-.461,.625,s*.052],.043,.003,[Math.PI/2,0,0])
    desk.box(seam,[-.152,.676,s*.064],[.246,.001,.001])
  }
  // Rear console. Two separately louvred vents, a brushed thumb wheel and
  // two recessed charging sockets all face the passengers.
  desk.box(f.graphite,[.001,.497,0],[.043,.259,.224],.019,[0,0,-.048],2)
  desk.box(f.steel,[.021,.558,0],[.017,.078,.205],.008)
  desk.box(f.black,[.03,.558,0],[.011,.069,.195],.005)
  for(const s of [-1,1]){
    for(let i=-2;i<=2;i++){
      desk.box(f.structure,[.036,.558+i*.0116,.05*s],[.009,.003,.079],.001,[0,0,.17])
    }
    desk.box(f.graphite,[.041,.559,.047*s],[.014,.012,.033],.004)
    desk.box(f.aluminium,[.049,.56,.047*s],[.004,.004,.027],.001)
    desk.box(f.black,[.019,.43,s*.031],[.017,.018,.032],.005)
    desk.box(f.steel,[.028,.43,s*.031],[.003,.009,.021],.001)
    desk.box(f.rubber,[.03,.43,s*.031],[.003,.006,.018],.001)
    desk.box(strip,[.032,.43,s*.031],[.001,.001,.012])
  }
  desk.box(f.black,[.024,.485,0],[.016,.021,.137],.007)
  desk.box(strip,[.033,.485,0],[.002,.002,.095])
  desk.box(f.black,[.036,.558,0],[.017,.07,.014],.006)
  for(let i=0;i<10;i++)desk.box(f.steel,[.045,.537+i*.0045,0],[.002,.001,.009])
  desk.bar(f.black,[-.945,.694,.387],[-.704,.804,.387],.055,28)
  desk.bar(f.graphite,[-.855,.762,.387],[-.85,.809,.574],.009)
  desk.bar(f.graphite,[-.855,.762,.387],[-.85,.809,.202],.009)
  const wheel=new Bench()
  const rim:Point[]=[]
  for(let i=0;i<40;i++) {
    const a=tau*i/40
    rim.push([.001,.174*Math.min(1,Math.max(-.835,Math.cos(a))),.174*Math.sin(a)])
  }
  wheel.wire(f.rubber,rim,.019,80,12,true)
  wheel.wire(seam,rim.map(([x,y,z])=>[x+.019,y,z]),.0013,80,5,true)
  wheel.box(f.graphite,[0,0,0],[.065,.105,.152],.032,undefined,3)
  wheel.box(f.black,[.025,.007,0],[.036,.093,.146],.017,undefined,2)
  wheel.box(f.chrome,[.043,.009,0],[.002,.005,.033],.001)
  for(const s of [-1,1]) {
    wheel.box(f.black,[0,-.002,s*.113],[.041,.047,.103],.01,[s*.126,0,0])
    wheel.box(f.steel,[.016,-.022,s*.115],[.006,.005,.094],.002,[s*.126,0,0])
    wheel.drum(f.structure,[.023,.001,s*.112],.016,.01,side,22)
    wheel.ring(f.chrome,[.028,.001,s*.112],.014,.001,[0,Math.PI/2,0])
    for(const n of [-1,1]) wheel.box(strip,[.024,.004,s*.112+n*.025],[.003,.003,.007])
    wheel.bar(f.steel,[0,-.038,s*.049],[0,-.145,s*.02],.007)
  }
  const helm=wheel.finish('steering','fixed')
  helm.position.set(-.703,.786,.387); helm.rotation.z=.324
  const cluster=display(768,256), centre=display(720,450)
  const root=desk.finish('dashboard','fixed')
  root.add(helm)
  // Independent suspended pedals. The wider foot plate follows the total
  // requested braking, including the part the generator can handle alone.
  function pedal(sign:number) {
    const width=sign>0?.101:.055
    const lever=new Bench()
    lever.drum(f.steel,[0,0,0],.014,.059,[Math.PI/2,0,0],12)
    lever.bar(f.steel,[0,0,0],[.042,-.176,0],.008,8)
    lever.box(f.steel,[.042,-.183,0],[.019,.101,width],.008,[0,0,-.246])
    for(let i=-2;i<=2;i++)lever.box(f.rubber,[.057+.004*i,-.183+.017*i,0],[.014,.007,width-.004],.002)
    const arm=lever.finish(sign>0?'Brake pedal':'Accelerator pedal')
    arm.position.set(-.94,.645,.41+sign*.082)
    root.add(arm)
    return arm
  }
  const brake=pedal(1), accelerator=pedal(-1)
  function feet(command:number,visible:boolean) {
    brake.visible=accelerator.visible=visible
    brake.rotation.z=-.185*clamp(-command)
    accelerator.rotation.z=-.147*clamp(command)
  }
  function monitor(d:ReturnType<typeof display>,width:number,height:number,at:Point,tilt:number) {
    const body=new Bench().box(f.structure,[0,0,0],[.024,height+.013,width+.013],.012,undefined,2)
      .box(f.black,[.008,0,0],[.014,height+.01,width+.01],.007).finish('monitor')
    body.position.set(...at); body.rotation.z=tilt
    const pixels=new T.Mesh(new T.PlaneGeometry(width,height),d.material)
    pixels.rotation.y=Math.PI/2;pixels.position.x=.016
    body.add(pixels);root.add(body)
  }
  monitor(cluster,.346,.115,[-.971,.916,.387],.152)
  monitor(centre,.33,.206,[-.827,.845,0],.202)
  function update(s:CarState) {
    const c=cluster.g
    c.fillStyle='#07131e';c.fillRect(0,0,768,256)
    c.textAlign='center';c.fillStyle='#f1f9ff';c.font='500 148px system-ui'
    c.fillText(String(Math.round(s.speedKmh)),384,164)
    c.fillStyle='#9fb9cb';c.font='500 28px system-ui';c.fillText('km/h',384,212)
    c.fillStyle='#73e8db';c.font='600 46px system-ui';c.fillText(s.speed>0?'D':'P',103,127)
    c.font='500 33px system-ui';c.fillText(displayPercent(s)+'%',657,134)
    for(let j=0;j<2;j++) for(let i=0;i<24;i++) {
      c.fillStyle=i<(j?s.soc:s.speedKmh/190)*24?'#82fbec':'#2d475d'
      c.fillRect(166+j*414,211-i*7.6,20,4)
    }
    cluster.texture.needsUpdate=true
    const g=centre.g
    const sky=g.createLinearGradient(0,0,0,450)
    sky.addColorStop(0,'#162e44');sky.addColorStop(1,'#07101e')
    g.fillStyle=sky;g.fillRect(0,0,720,450)
    g.fillStyle='#9ad6ee'; g.font='600 24px system-ui'
    g.fillText('DC',40,52);g.fillText(Math.round(s.voltage)+' V',595,52)
    g.fillStyle=s.current<-.1?'#82fbdb':'#fff'
    g.font='500 78px system-ui'
    g.fillText((Math.round(s.power*10)/10).toFixed(1),38,199)
    g.fillStyle='#90b3c9';g.font='500 28px system-ui';g.fillText('kW',46,249)
    for(let i=0;i<35;i++) {
      g.fillStyle=i/35<s.soc?'#75e9d1':'#445465'
      g.fillRect(46+i*6,293,4,38)
    }
    // Axonometric battery floor, with the current charge shown by green rows.
    for(let i=0;i<12;i++) {
      g.beginPath()
      const x=350+i*13,y=235-i*12
      g.moveTo(x,y);g.lineTo(x+125,y+62);g.lineTo(x+137,y+51);g.lineTo(x+12,y-11);g.closePath()
      g.fillStyle=i/12<s.soc?'#54bebe':'#456278';g.fill()
      g.strokeStyle='#142837';g.lineWidth=3;g.stroke()
    }
    g.fillStyle='#142535';g.fillRect(0,366,720,84)
    g.fillStyle='#cbe6f3';g.font='500 28px system-ui'
    g.fillText(Math.round(s.rpm)+' rpm',42,417)
    g.fillText(Math.round(s.current)+' A',293,417)
    g.strokeStyle='#90b3c9';g.lineWidth=4
    g.beginPath();g.arc(504,406,16,0,tau);g.moveTo(510,406);g.arc(504,406,6,0,tau);g.stroke()
    g.strokeStyle='#ec9a61';g.lineWidth=8
    g.beginPath();g.arc(504,406,17,-.7,.7);g.stroke()
    g.fillText(s.brakeC.toFixed(1)+' °C',539,417)
    centre.texture.needsUpdate=true
  }
  return {root,update,feet}
}

// The demonstration uses three identical 55 × 36 × 23 cm cases. Their
// inboard wheels rest on the boot floor at y=.567 m.
function suitcase(f:ReturnType<typeof alloy>, color:number) {
  const a=new Bench(), shell=surface(color,.225,.345)
  shell.envMapIntensity=.55
  a.box(shell,[0,0,0],[.506,.223,.344],.045,undefined,3)
  a.box(f.rubber,[0,.006,0],[.511,.016,.349],.008,undefined,2)
  a.box(f.steel,[0,.006,0],[.512,.003,.35],.001)
  for(const s of [-1,1]) {
    for(let i=-3;i<=3;i++) a.box(shell,[0,s*.11,.039*i],[.401,.009,.017],.004)
    a.box(f.graphite,[.242,0,s*.073],[.04,.053,.019],.008)
    a.box(f.steel,[.263,0,s*.073],[.011,.033,.012],.004)
    for(const e of [-1,1]) {
      a.box(f.graphite,[-.244,e*.071,s*.132],[.028,.044,.046],.008)
      a.drum(f.rubber,[-.261,e*.072,s*.135],.02,.034,[Math.PI/2,0,0])
      a.drum(f.steel,[-.261,e*.072,s*.135],.009,.037,[Math.PI/2,0,0])
    }
  }
  a.box(f.black,[.266,0,0],[.022,.031,.153],.01)
  a.box(f.aluminium,[.226,.109,0],[.022,.006,.076],.003)
  a.box(f.graphite,[.268,.035,-.101],[.015,.031,.065],.004)
  for(let n=-1;n<=1;n++) {
    a.drum(f.black,[.277,.036,-.101+n*.013],.009,.01,[Math.PI/2,0,0],10)
    a.box(f.steel,[.286,.036,-.101+n*.013],[.002,.006,.002])
  }
  for(const s of [-1,1]) {
    a.box(f.black,[.104,.005,.174*s],[.072,.022,.011],.003)
    for(const n of [-1,1]) a.box(f.steel,[.092+n*.021,-.006,.181*s],[.009,.025,.004],.001)
  }
  return a.finish('case','fixed')
}

export function createCabin() {
  const f=alloy(), seats=seating(f), dash=dashboard(f)
  const cases=[0x2f7b83,0xca7e41,0xc9cbc7].map(c=>suitcase(f,c))
  const root=seats.base
  root.userData.evPart='cabin'
  dash.root.userData.evPart='front'
  seats.sliders.userData.evPart='rear'
  for(const bag of cases) bag.userData.evPart='cargo'
  const shadows=cases.map(()=>seats.shadow(.765,.54,.82))
  root.add(dash.root,...cases,...shadows)
  let stamp=''
  function update(car:CarState,slide:number,loaded:number,inside:boolean,pedal=0,exposed=false) {
    dash.feet(pedal,inside||exposed)
    // Outside, avoid uploading two dashboard textures every frame. A cut,
    // a manual close-up, a stopped car or a seek must still show this run.
    if(inside||exposed||!stamp) {
      const next=inside?[car.speed>0,Math.round(car.speedKmh),displayPercent(car),Math.round(car.voltage),
        Math.round(car.power*10),Math.round(car.rpm),Math.round(car.current),Math.round(car.brakeC*10)].join():
        [Math.floor(car.elapsed*8),car.speed>0,Math.round(car.speedKmh),displayPercent(car),Math.sign(car.current)].join()
      if(next!==stamp){ dash.update(car); stamp=next }
    }
    seats.sliders.position.x=slide
    // Each case clears the sill before dropping the last few centimetres.
    for(let i=0;i<3;i++) {
      const bag=cases[i], t=clamp(loaded-i)
      bag.visible=t>.001
      shadows[i].visible=t>.64
      if(!bag.visible) continue
      const down=fade(t,.72,1)
      bag.position.set(2.946-1.389*fade(t,0,.84),.683+.114*(1-down)+.046*Math.sin(t*Math.PI),(.369*(i-1))*fade(t,0,.54))
      shadows[i].position.set(bag.position.x,.569,bag.position.z)
      shadows[i].material.opacity=.83*fade(t,.64,.986)
      bag.rotation.z=.078*Math.sin(Math.PI*t)
      bag.scale.setScalar(fade(t,0,.22))
    }
  }
  return {root,update}
}
