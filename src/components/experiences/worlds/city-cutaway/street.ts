import * as T from 'three'
import { build, glow, group, PI, seeded, TAU, texture, type Workshop } from './workshop'
import { fountain } from './fountain'
import { fallen } from './foliage'
import { ripples } from './ripples'
import { makeAsphalt } from './asphalt'
import { makeRain, splash } from './weather'
import { buildTraffic } from './traffic'
import { crossingX } from './car-motion'
import { buildArchitecture } from './architecture'
import { clamp, smooth } from './model'

export const LIFT = 9.6

function pavers(parent: T.Object3D) {
  const rand = seeded(4833)
  const map = texture(1024, 512, c => {
    c.fillStyle = '#394856'; c.fillRect(0,0,1024,512)
    for (let j = 0; j < 8; j++) for (let i = -1; i < 10; i++) {
      const x = i * 128 + j%2 * 64, y = j * 64
      const s = 76 + Math.round(rand()*22)
      c.fillStyle = 'rgb(' + [s-8,s+5,s+14].join(',') + ')'
      c.fillRect(x+1,y+1,126,62)
      c.fillStyle = '#a7b6c2'; c.fillRect(x+2,y+1,125,1)
      c.fillStyle = '#3c4b57'; c.fillRect(x+1,y+62,126,1)
      c.fillStyle = '#8696a2'; c.fillRect(x+1,y+1,1,62)
    }
    const img = c.getImageData(0,0,1024,512)
    for(let i=0;i<img.data.length;i+=4) {
      const v = (rand()+rand()-1)*43
      for(let j=i;j<i+3;j++)img.data[j]+=v
    }
    c.putImageData(img,0,0)
    const grad = c.createLinearGradient(0,0,0,512)
    grad.addColorStop(0,'#03122450'); grad.addColorStop(.073,'#08152600')
    grad.addColorStop(.91,'#08152600'); grad.addColorStop(1,'#15202e80')
    c.fillStyle=grad; c.fillRect(0,0,1024,512)
  })
  map.wrapS=T.RepeatWrapping; map.repeat.x=17
  // A true hole through the pavement follows the street when it lifts.
  const surface=new T.Shape()
  surface.moveTo(-60,-1.735);surface.lineTo(60,-1.735)
  surface.lineTo(60,1.735);surface.lineTo(-60,1.735);surface.closePath()
  const opening=new T.Path()
  opening.moveTo(-20.77,-1.363);opening.lineTo(-20.77,1.431)
  opening.lineTo(-13.27,1.431);opening.lineTo(-13.27,-1.363);opening.closePath()
  surface.holes.push(opening)
  const geo=new T.ShapeGeometry(surface)
  const uv=geo.getAttribute('uv')
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/120+.5,uv.getY(i)/3.47+.5)
  const tiles = new T.Mesh(geo,new T.MeshStandardMaterial({
    map, roughnessMap: map, roughness:.88, metalness:.13, envMapIntensity:.45, bumpMap:map, bumpScale:.012,
  }))
  tiles.rotation.x = -PI/2
  tiles.position.set(0,.152,8.26)
  parent.add(tiles)
}

function substance(parent: T.Group) {
  const subgrade = build(parent, 'Pavement courses', c => {
    // Each layer stops at the same stairwell, with a thin outer curb.
    function course(y:number,h:number,ink:number,front=10,back=-39) {
      const finish=ink===0x192831?'black':'wall'
      const band=front-back
      c.box(-40.385,y,(front+back)/2,39.23,h,band,ink,finish)
      c.box(23.365,y,(front+back)/2,73.27,h,band,ink,finish)
      c.box(-17.02,y,(6.829+back)/2,7.5,h,6.829-back,ink,finish)
      c.box(-17.02,y,(front+9.623)/2,7.5,h,front-9.623,ink,finish)
    }
    course(-.12,.229,0x1e2c38)
    course(-.27,.07,0x858281,10.015)
    course(-.43,.25,0x594e41)
    course(-.62,.13,0xb29b78,10.03)
    course(-.81,.25,0x434c55)
    course(-.946,.052,0x192831)
    course(.072,.152,0x54616b,10,6.5)
    // Cast-in panels, steel nosing and aggregate exposed at the edge of the cut.
    for(let i=-59;i<=59;i+=2) {
      c.box(i,.022,10.023,1.98,.207,.063,0x81929a,'wall')
      c.box(i,-.818,10.01,1.8,.11,.034,0x313d45,'wall')
      for (const s of [-1,1]) c.rod([i+s*.68,-.81,10.025],[i+s*.68,-.81,10.066],.031,0xbbb9ab,'steel',6)
    }
  })
  pavers(parent)
  build(parent, 'Granite kerbs and tactile paving', c => {
    for(let x=-59.5;x<60;x+=1) {
      const drop = 1 - smooth(1.7,3.4,Math.abs(x))
      c.box(x,.087-.063*drop,6.555,.986,.163-.12*drop,.196,0x92a4ab,'wall')
      if (Math.abs(x)>3) c.box(x,.155,6.93,.991,.018,.115,0x5c6b75,'wall')
    }
    for (let i=-75;i<75;i++) {
      const x = i*.8+.4
      if (x < -11 && x > -23) continue
      c.box(x,.16,8.825,.793,.016,.359,0x9b7841,'wall')
      for(let j=-1;j<2;j++) c.box(x,.172,8.825+j*.107,.731,.012,.042,0xd4ad5e,'wall')
    }
    for(let i=-6;i<=6;i++) for(let j=0;j<4;j++) {
      c.box(i*.308,.166,7.055+j*.31,.3,.025,.306,0xb08d4c,'wall')
      for(let l=-1;l<=1;l++)for(let k=-1;k<=1;k++) c.rod([i*.308+l*.094,.178,7.055+j*.31+k*.096],[i*.308+l*.094,.19,7.055+j*.31+k*.096],.022,0xe6b863,'wall',6)
    }
    for (const x of [-53,-34,-29,25,36,53]) {
      for(const o of [-.46,.46]){
        c.rod([x+o,.152,7],[x+o,.79,7], .068,0x526679,'steel')
        c.rod([x+o,.69,7],[x+o,.768,7], .07,0xf4bf67,'light')
      }
    }
    for (const x of [-44,-26,12,46]) {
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
    uniforms: { time:{value:0}, reach:{value:0}, level:{value:0}, intake:{value:0}, phase:{value:0}, wheel:{value:0}, speed:{value:1} },
    vertexShader: `
      varying vec2 v;
      void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }
    `,
    fragmentShader: `
      varying vec2 v;
      uniform float time, reach, level, intake, phase, wheel, speed;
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
        float d=length(p)+.018*sin(p.y*18.+p.x*5.)+.012*sin(p.x*22.-p.y*8.);
        float l = reach-d;
        if(l<0.||p.y<-.066)discard;
        vec2 metres = p*vec2(19.5,8.);
        vec2 drain = metres-vec2(3.62,-.063);
        float gust = capillary(metres*vec2(1.9,5.7),time);
        float choppy = wetNoise(vec2(metres.x*7.-time*.93,metres.y*28.+gust*2.));
        float edge = 1.-smoothstep(0.,.017,l);
        vec2 toSlot=max(vec2(0.),abs(drain)-vec2(.536,.27));
        float r = length(toSlot);
        float pull = (1.-smoothstep(.04,1.34,r))*intake;
        float current = pull*sin((r+.035*gust)*41.+phase*10.8);
        vec2 contact=vec2(metres.x-1.-wheel,abs(metres.y-1.23)-.805);
        float wake=0.;
        if(abs(contact.x)<5.6) {
          wake=displacement(contact.x-1.43,contact.y,2.*gust-1.);
          wake+=displacement(contact.x+1.43,contact.y,2.*choppy-1.);
          wake*=speed;
        }
        float foam = smoothstep(.79,1.,gust*.46+choppy*.54+.146*current+.281*wake);
        float sky = smoothstep(.26,.95,.57*gust+.43*choppy+.176*current+.129*wake);
        vec3 water = mix(vec3(.007,.032,.046),vec3(.205,.342,.475),sky);
        water += vec3(.61,.67,.71)*(.49*foam+edge*.44+.142*wake);
        water *= 1.-.59*pull*(1.-smoothstep(.0,.14,r));
        gl_FragColor=vec4(water,(.33+.23*level+edge*.24+foam*.15)*smoothstep(0.,.12,level));
        #include <colorspace_fragment>
      }
    `,
    depthWrite:false, transparent:true,
  })
  const pool = new T.Mesh(new T.PlaneGeometry(39,16),floodMaterial)
  pool.rotation.x = -PI/2
  pool.position.set(-1,0,6.03)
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
    c.rod([x,a,7],[x,b,7],r,0x728794,'steel',12)
  }
  for(const y of [.49,1.47,5.8,7.65])c.rod([x,y,7],[x,y+.08,7],y<3?.139:.095,0x30435a,'paint')
  c.bend([[x,7.5,7],[x,7.98,7],[x,8.32,6.6],[x,8.5,5.06]],.065,0x60727e,'steel',.28)
  c.rod([x,7.17,7],[x,8.43,5.67],.042,0x8f9da3,'steel')
  c.box(x,8.47,4.89,.46,.17,1.11,0x233a49,'paint',0,.075)
  for(let j=0;j<7;j++) c.box(x,8.561,5.25-j*.12,.425,.032,.025,0x8e9ba3,'steel',0,.075)
  c.box(x,2.48,7,.32,.67,.232,0x213c52)
  c.box(x,2.51,7.119,.269,.391,.01,0xb8ced3)
}

function lighting(parent:T.Group,map:T.Texture) {
  const lampX=[-52.5,-32.5,-10.89,7.5,27.5,47.5]
  build(parent,'Road luminaires', c=>{
    for (const x of lampX)lightPole(c,x)
    {
      const x = -5.84
      c.rod([x,.154,6.98],[x,3.13,6.98],.068,0x536773,'steel')
      c.box(x,2.67,6.99,.35,.73,.24,0x18222d,'black')
      for(let i=0;i<2;i++) {
        c.rod([x,2.49+i*.33,6.923],[x,2.49+i*.33,6.82],.129,i?0xf54b35:0x1a363a,'light')
        c.box(x,2.64+i*.33,6.79,.302,.043,.29,0x28343e,'black')
      }
      c.box(x,1.25,7.06,.154,.255,.13,0xf0b23a)
      c.box(x,2.68,7.118,.284,.63,.032,0x374856,'paint')
    }
  })
  const key = group(parent,'Lamp circuit')
  const halos:ReturnType<typeof glow>[] = []
  for (const x of lampX) {
    const where=x===7.5?key:parent
    build(where,'LED array',c=>{
      for(let j=0;j<3;j++) c.box(x+(j-1)*.135,8.375,4.873,.115,.058,1,0xffedba,'light',0,.075)
    })
    const h=glow(where,map,[x,8.164,4.824],5.9,4.89,0xffca81,.61)
    halos.push(h)
  }
  const light = new T.PointLight(0xffb567,55,15,1.65)
  light.position.set(7.5,7.84,4.86)
  parent.add(light)
  const haze=new T.Mesh(new T.CylinderGeometry(.478,4.56,8.27,38,1,true),new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.FrontSide,
    uniforms:{ power:{value:0} },
    vertexShader:`
      varying vec3 eye, n;
      varying float h;
      void main(){
        h=uv.y;
        vec4 p=modelViewMatrix*vec4(position,1.);
        n=normalMatrix*normal;
        eye=-p.xyz;
        gl_Position=projectionMatrix*p;
      }
    `,
    fragmentShader:`
      varying vec3 eye, n;
      varying float h;
      uniform float power;
      void main(){
        float angle=max(0.,dot(normalize(n),normalize(eye)));
        float g=pow(angle,1.22)*(.24+.76*h*h*h)*smoothstep(.0,.16,h);
        gl_FragColor=vec4(.93,.632,.286,power*g);
        #include <colorspace_fragment>
      }
    `,
  }))
  haze.position.set(7.5,4.20,4.29)
  haze.rotation.x=.117
  haze.name='Lamp light in rain'
  key.add(haze)
  return {light, update:(lit: number, rain:number) => {
    haze.material.uniforms.power.value=lit*(.076+rain*.29)
    light.intensity=lit*106
    key.visible=lit>.04
    for(const halo of halos) if(halo.parent===key) halo.material.opacity=.79*lit
  }}
}

export function buildStreet(surface:T.Group, distant:T.Group, map:T.Texture, mobile:boolean) {
  const architecture = buildArchitecture(surface,distant,mobile)
  const road = makeAsphalt(surface,mobile)
  const car = buildTraffic(surface,mobile)
  const base = substance(surface)
  const wet = makeRain(surface,mobile)
  const spray = splash(surface,mobile)
  const lamp = lighting(surface,map)
  const basin = fountain(surface)
  const inlet = grate(surface)
  return {
    road, base, rain: wet.rain, lamp:lamp.light,
    update(t:number, distance:number, cut:number, rain:number, water:number, blocked:number, lit:number, tap:number, slow:number, dpr:number, x:number, z:number, flow:number, phase:number) {
      const carX=crossingX(distance)
      surface.position.y=LIFT*cut
      architecture.update(t,cut)
      lamp.update(lit,rain)
      car.update(distance,t,slow,rain)
      spray(carX,water,dpr,slow)
      basin(t,tap)
      inlet(t,water,blocked,carX,slow,flow,phase)
      wet.update(t,rain,x,z)
      road.update(t,carX,water,rain,lit)
    },
  }
}
