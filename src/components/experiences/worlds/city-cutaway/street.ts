import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { build, group, PI, seeded, texture, type Workshop } from './workshop'
import { balustrade, type DetailBands } from './detail'
import { fountain } from './fountain'
import { fallen } from './foliage'
import { ripples } from './ripples'
import { makeAsphalt } from './asphalt'
import { makeRain, splash } from './weather'
import { buildTraffic } from './traffic'
import { crossingX } from './car-motion'
import { buildArchitecture } from './architecture'
import { lampLight } from './architecture-light'
import { lanterns, mainsPower, twilight, overcast, pools, supply } from './light-cycle'
import { LIFT } from './levels'
import { clamp, smooth } from './model'


function pavers(parent: T.Object3D) {
  const rand = seeded(4833)
  const map = texture(1024, 512, c => {
    c.fillStyle = '#a89f90'; c.fillRect(0,0,1024,512)
    for (let j = 0; j < 8; j++) for (let i = -1; i < 10; i++) {
      const x = i * 128 + j%2 * 64, y = j * 64
      const s = 196 + Math.round(rand()*20)
      c.fillStyle = 'rgb(' + [s+3,s-3,s-17].join(',') + ')'
      c.fillRect(x+1,y+1,126,62)
      c.fillStyle = '#e4ddcf'; c.fillRect(x+2,y+1,125,1)
      c.fillStyle = '#9d9484'; c.fillRect(x+1,y+62,126,1)
    }
    const img = c.getImageData(0,0,1024,512)
    for(let i=0;i<img.data.length;i+=4) {
      const v = (rand()+rand()-1)*20
      for(let j=i;j<i+3;j++)img.data[j]+=v
    }
    c.putImageData(img,0,0)
  })
  map.wrapS=map.wrapT=T.RepeatWrapping
  const material = new T.MeshStandardMaterial({ map, roughness:.88, metalness:.02, envMapIntensity:.6, bumpMap:map, bumpScale:.006 })
  material.onBeforeCompile=p=>{
    p.uniforms.uPower=mainsPower
    p.uniforms.uDusk=twilight
    p.vertexShader='varying vec2 vWalk;\n'+p.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWalk = position.xz;')
    p.fragmentShader=supply+pools+'uniform float uDusk; varying vec2 vWalk;\n'+p.fragmentShader.replace('#include <opaque_fragment>',`
      float light=footlight(vWalk);
      vec2 stair=(vWalk-vec2(-16.85,7.72))*vec2(.3,1.21);
      outgoingLight+=uDusk*diffuseColor.rgb*(vec3(2.71,1.19,.272)*light+vec3(.413,.55,.68)*exp(-dot(stair,stair)));
      #include <opaque_fragment>
    `)
  }
  // The pavement stops at the metro stairs, the office and the pump house.
  const slabs: T.BufferGeometry[] = []
  const plate = (x0:number,x1:number,z0:number,z1:number) => {
    const geo=new T.PlaneGeometry(x1-x0,z1-z0)
    const p=geo.getAttribute('position'), uv=geo.getAttribute('uv')
    const cx=(x0+x1)/2, cz=(z0+z1)/2
    for(let i=0;i<uv.count;i++)uv.setXY(i,(p.getX(i)+cx)/7.06,(cz-p.getY(i))/3.47)
    slabs.push(geo.rotateX(-PI/2).translate(cx,.152,cz))
  }
  plate(-60,-41.6,6.53,7.2)
  plate(-41.6,-20.77,6.53,10); plate(-20.77,-13.27,6.53,6.83); plate(-20.77,-13.27,9.62,10); plate(-13.27,52.3,6.53,10)
  plate(52.3,60,6.53,6.72)
  plate(76.7,80,6.53,10)
  const tiles = new T.Mesh(mergeGeometries(slabs),material)
  tiles.name = 'Granite footway'
  parent.add(tiles)
}

function substance(parent: T.Group) {
  const subgrade = build(parent, 'Pavement courses', c => {
    // Each layer stops at the stairs, the shaft and the two basements.
    const plan = [[-60,60,-39,2.95],[-60,-58.6,2.95,10],[-41.6,-20.77,2.95,10],[-20.77,-13.27,2.95,6.829],[-20.77,-13.27,9.623,10],
      [-13.27,1.88,2.95,10],[1.88,3.36,2.95,9.3],[3.36,52.34,2.95,10],[52.34,60,2.95,6.6],[76.6,80,-39,10]]
    function course(y:number,h:number,ink:number,out=0,from=-39) {
      for(const [a,b,z0,z1] of plan){
        const back=Math.max(z0,from), front=z1===10?z1+out:z1
        if(front>back)c.box((a+b)/2,y,(back+front)/2,b-a,h,front-back,ink,'wall')
      }
    }
    // Leave the top six millimetres for the wearing surface at y=0.
    // An exactly coincident deck erases the paint in horizontal stripes.
    course(-.088,.164,0x55585a,.012)
    course(-.24,.14,0x6d6a63)
    course(-.46,.30,0xb9ad95,.015)
    course(-.72,.22,0xcbb58c)
    course(-.90,.14,0xa08c69)
    course(.072,.152,0xd3ccbd,.02,6.53)
  })
  pavers(parent)
  build(parent, 'Granite kerbs and tactile paving', c => {
    for(let x=-59.5;x<60;x+=1) {
      const drop = 1 - smooth(1.7,3.4,Math.abs(x))
      c.box(x,.087-.063*drop,6.555,.986,.163-.12*drop,.196,0xdad4c7,'wall')
    }
    for (let i=-75;i<75;i++) {
      const x = i*.8+.4
      if ((x < -11 && x > -23) || x < -41.4 || x > 52) continue
      c.box(x,.16,8.825,.793,.016,.359,0xc99b3f,'wall')
      for(let j=-1;j<2;j++) c.box(x,.172,8.825+j*.107,.731,.012,.042,0xe2b85a,'wall')
    }
    for(let i=-6;i<=6;i++) for(let j=0;j<4;j++) {
      c.box(i*.308,.166,7.055+j*.31,.3,.025,.306,0xc99b3f,'wall')
      for(let l=-1;l<=1;l++)for(let k=-1;k<=1;k++) c.rod([i*.308+l*.094,.178,7.055+j*.31+k*.096],[i*.308+l*.094,.19,7.055+j*.31+k*.096],.022,0xe6bd62,'wall',6)
    }
    for (const x of [-34,-29,25,36]) {
      for(const o of [-.46,.46]){
        c.rod([x+o,.152,7],[x+o,.79,7], .068,0x526679,'steel')
        c.rod([x+o,.69,7],[x+o,.768,7], .07,0xf4bf67,'light')
      }
    }
    for (const x of [-26,17,46]) {
      c.rod([x,.151,8.878],[x,.18,8.878],.387,0x242e3c,'black',34)
      c.ring(x,.176,8.878,.315,0x586b7b,'steel','y')
      for(let i=-2;i<3;i++)for(let j=-2;j<3;j++) if(i*i+j*j<7) c.box(x+i*.09,.183,8.878+j*.09,.056,.011,.023,0x435464,'steel',0,0,.72)
    }
  })
  return subgrade
}

function grate(parent:T.Group) {
  const top = group(parent, 'Storm inlet', [2.62,0,6.093])
  build(top, 'Cast iron grate', c => {
    c.box(0,.008,0,1.19,.014,.681,0x0b151f,'black')
    for (const side of [-1,1]) {
      c.box(0,.025,side*.336,1.23,.038,.048,0x6f7474,'steel')
      c.box(side*.597,.025,0,.048,.037,.67,0x727a7c,'steel')
      c.box(0,.023,side*.128,1.17,.029,.025,0x575d63,'steel')
      for(const x of [-.56,0,.56]) c.rod([x,.044,side*.329],[x,.049,side*.329],.015,0x242a34,'black',6)
    }
    for(let i=-9;i<=9;i++){
      c.box(i*.06,.024,0,.025,.03,.648,0x5c6a73,'steel')
      c.box(i*.06-.01,.04,0,.003,.001,.62,0x9fb5c3,'paint')
    }
  })
  const leaves = fallen(top)
  const floodMaterial = new T.ShaderMaterial({
    uniforms: { cloudy:overcast, time:{value:0}, reach:{value:0}, level:{value:0}, intake:{value:0}, phase:{value:0}, wheel:{value:0}, speed:{value:1} },
    vertexShader: `
      varying vec2 v;
      void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }
    `,
    fragmentShader: `
      varying vec2 v;
      uniform float time, reach, level, intake, phase, wheel, speed, cloudy;
      // Spreading disturbance behind each tyre, clipped by the pool itself.
      float displacement(float x,float z,float shatter){
        float behind=max(0.,-x);
        float width=abs(z)-.1-behind*.226;
        float wave=abs(width-.114*shatter-.033*sin(11.*x+7.*z));
        float strength=(1.-smoothstep(-.1,.154,x))*(1.-smoothstep(.29,3.94,behind));
        return strength*(1.-smoothstep(.01,.23,wave))*(.64+.46*shatter);
      }
      ${ripples}
      void main(){
        vec2 p = v;
        float d=length(p*vec2(2.-1.0*level,1.))+.018*sin(p.y*18.+p.x*5.)+.012*sin(p.x*22.-p.y*8.);
        float l = reach-d;
        vec2 metres = p*vec2(39.,8.);
        float px = length(fwidth(metres));
        if(l<0.||(p.y<-.066&&level<.62)||metres.x<-50.6||p.y<-.42||metres.x>50.)discard;
        vec2 drain = metres-vec2(-6.38,-.063);
        float gust = capillary(metres*vec2(1.9,5.7),time);
        float choppy = wetNoise(vec2(metres.x*7.-time*.93,metres.y*28.+gust*2.));
        float edge = 1.-smoothstep(0.,.017,l);
        vec2 toSlot=max(vec2(0.),abs(drain)-vec2(.536,.27));
        float r = length(toSlot);
        float pull = (1.-smoothstep(.04,1.34,r))*intake;
        float current = pull*sin((r+.035*gust)*41.+phase*10.8);
        vec2 contact=vec2(metres.x+9.-wheel,abs(metres.y-1.23)-.805);
        float wake=0.;
        if(abs(contact.x)<5.6) {
          wake=displacement(contact.x-1.43,contact.y,2.*gust-1.);
          wake+=displacement(contact.x+1.43,contact.y,2.*choppy-1.);
          wake*=speed;
        }
        float foam = smoothstep(.79,1.,gust*.46+choppy*.54+.146*current+.281*wake);
        float sky = smoothstep(.26,.95,.57*gust+.43*choppy+.176*current+.129*wake);
        float drops = 0.;
        if (px<.12) drops=raindrop(metres*1.51,time*1.72,px*1.51)
                               + .63*raindrop(metres*2.09+3.7,time*1.37,px*2.09);
        float ring=drops*cloudy;
        vec3 water = mix(vec3(.062,.114,.158),vec3(.32,.462,.58),sky);
        water += vec3(.67,.80,.907)*(.54*foam+edge*.37+.17*wake+ring*.59);
        water *= 1.-.59*pull*(1.-smoothstep(.0,.14,r));
        float opacity=.29+.24*level+edge*.23+foam*.17+abs(ring)*.55+.21*pull;
        gl_FragColor=vec4(max(vec3(0.),water),min(1.,opacity)*smoothstep(0.,.12,level));
        #include <colorspace_fragment>
      }
    `,
    depthWrite:false, transparent:true,
  })
  const pool = new T.Mesh(new T.PlaneGeometry(78,16),floodMaterial)
  pool.rotation.x = -PI/2
  pool.position.set(9,0,6.03)
  pool.name = 'Standing water'
  parent.add(pool)
  return (t:number,water:number,blocked:number,car:number,slow:number,flow:number,phase:number) => {
    leaves.visible = blocked>.02
    leaves.position.set(-.32*(1-blocked), Math.max(.041,water+.002)+.59*(1-blocked), -.16*(1-blocked))
    leaves.scale.setScalar(Math.max(.001,blocked))
    pool.visible=water>.018
    pool.position.y=water+.001
    floodMaterial.uniforms.intake.value=flow*smooth(.011,.058,water)
    floodMaterial.uniforms.phase.value=phase
    floodMaterial.uniforms.wheel.value=car
    floodMaterial.uniforms.speed.value=1-.72*slow
    floodMaterial.uniforms.time.value=t
    floodMaterial.uniforms.level.value=clamp(water/.18)
    floodMaterial.uniforms.reach.value=clamp(.32+water*3.4)
  }
}

function lightPole(c: Workshop, x: number) {
  for(const [a,b,r] of [[.16,.32,.245],[.32,.47,.177],[.47,1.5,.122],[1.5,6.26,.085],[6.26,7.75,.071]]) {
    c.rod([x,a,7],[x,b,7],r,0xaeb7b9,'steel',12)
  }
  for(const y of [.49,1.47,5.8,7.65])c.rod([x,y,7],[x,y+.08,7],y<3?.139:.095,0x7f8b90,'paint')
  c.bend([[x,7.5,7],[x,7.98,7],[x,8.32,6.6],[x,8.5,5.06]],.065,0xaeb7b9,'steel',.28)
  c.rod([x,7.17,7],[x,8.43,5.67],.042,0x8f9da3,'steel')
  c.box(x,8.47,4.89,.46,.17,1.11,0x6f7d83,'paint',0,.075)
  for(let j=0;j<7;j++) c.box(x,8.561,5.25-j*.12,.425,.032,.025,0x8e9ba3,'steel',0,.075)
  c.box(x,2.48,7,.32,.67,.232,0x55707a)
  c.box(x,2.51,7.119,.269,.391,.01,0xb8ced3)
}

function lighting(parent:T.Group) {
  const lampX=lanterns
  build(parent,'Road luminaires', c=>{
    for (const x of lampX)lightPole(c,x)
    const x = -5.84
    c.rod([x,.154,6.98],[x,3.13,6.98],.068,0x8b979c,'steel')
    c.box(x,2.67,6.99,.35,.73,.24,0x2b3236,'black')
    for(let i=0;i<2;i++) c.box(x,2.64+i*.33,6.79,.302,.043,.29,0x3a4246,'black')
    c.box(x,1.25,7.06,.154,.255,.13,0xf0b23a)
    c.box(x,2.68,7.118,.284,.63,.032,0x5b666b,'paint')
  })
  const lamps=build(parent,'LED arrays',c=>{
    for(const x of lampX)for(let j=0;j<3;j++) c.box(x+(j-1)*.135,8.375,4.873,.115,.058,1,0xfff3cf,'light',0,.075)
    for(let i=0;i<2;i++) c.rod([-5.84,2.49+i*.33,6.923],[-5.84,2.49+i*.33,6.82],.129,i?0xf0492d:0x24473a,'light')
  })
  lamps.traverse(o=>{if(o instanceof T.Mesh && o.material instanceof T.MeshBasicMaterial)lampLight(o.material)})
}

/** The avenue carries on across the river, so nothing drives off a quay. */
function bridge(parent:T.Group, detail:DetailBands) {
  build(parent,'River bridge',c=>{
    c.box(68.3,-.42,0,16.8,.76,13.6,0xd3ccbd,'wall')
    c.box(68.3,-.98,0,16.6,.5,10.4,0xbfb8a9,'wall')
    for(const z of [-3.9,0,3.9])c.box(68.3,-5.6,z,1.1,8.9,1.7,0xc9c2b4,'wall')
    c.box(68.3,-1.4,0,1.7,.7,11.4,0xbfb8a9,'wall')
    for(const s of [-1,1])c.box(68.3,.16,s*6.72,16.8,.36,.42,0xe0dace,'wall')
    balustrade(detail,parent,false,16.2,[68.3,.79,-6.76],[68.3,.79,6.76],rail=>{
      for(const z of [-6.76,6.76]){
        for(let i=0;i<=11;i++)rail.box(60.2+16.2*i/11,.78,z,.08,.95,.08,0x7d8a8f,'steel')
        for(const y of [.7,1.24])rail.rod([60.2,y,z],[76.4,y,z],.045,0x7d8a8f,'steel',8)
      }
    })
  })
}

export function buildStreet(surface:T.Group, mobile:boolean, camera:T.PerspectiveCamera, detail:DetailBands) {
  surface.position.y=LIFT
  const architecture = buildArchitecture(surface,mobile)
  const road = makeAsphalt(surface)
  const car = buildTraffic(surface,mobile,camera)
  substance(surface)
  bridge(surface,detail)
  const wet = makeRain(surface,mobile)
  const spray = splash(surface,mobile)
  lighting(surface)
  const basin = fountain(surface)
  const inlet = grate(surface)
  let film=0, before=0
  return (t:number, distance:number, rain:number, water:number, blocked:number, tap:number, slow:number, dpr:number, pixels:number, x:number, reach:number, flow:number, phase:number) => {
    const dt=Math.max(0,Math.min(.2,t-before))
    before=t
    // Roads darken within seconds and take a while to dry.
    film+=(Math.min(1,rain*4)-film)*(1-Math.exp(-dt*(rain>0?1.9:.5)))
    const carX=crossingX(distance)
    architecture(t,rain>.02)
    car.update(distance,t,slow,rain,pixels,water)
    spray(carX,water,dpr,slow)
    basin(t,tap)
    inlet(t,water,blocked,carX,slow,flow,phase)
    wet(t,rain,x,reach)
    road(t,Math.max(film,.74*overcast.value),rain)
  }
}
