import * as T from 'three'
import { createStudioEnvironment } from '~/components/experiences/automotive/studio-light'
import { vertexShader, fragmentShader } from '~/components/experiences/automotive/sweep'
import { createPass, grain, passSurface, preparePass, SUN } from './mountain-pass'

// Keep the main sweep, contact patches and lighting identical to the opening.
// The moving floor lives in the inclined rig's space. The camera and lights
// are still level, so the slope is visible even with the body lifted off.
const sweep = fragmentShader
  // Keep the far return of the paper sweep lit when the macro lens
  // looks away from the main lamp and the horizon rises behind the copy.
  .replace('wallLight = smoothstep(.07,.90,key);','wallLight = .60+.40*smoothstep(.07,.90,key);')
  .replace('uniform vec4 hub;', `
    uniform vec4 hub;
    uniform float road, travel, station, daylight;
    uniform vec2 slope;
    float stripe(float x,float width) {
      float aa=max(.0001, fwidth(x)*.6);
      return 1.-smoothstep(width-aa,width+aa,abs(x));
    }
  `)
  .replace('vec2 p = cameraPosition.xz + ray.xz*max(cameraPosition.y,.001)/max(.008,-ray.y) - stage;', `
    mat2 turn=mat2(slope.x,-slope.y,slope.y,slope.x);
    vec3 eye=vec3(turn*cameraPosition.xy,cameraPosition.z);
    vec3 local=vec3(turn*ray.xy,ray.z);
    vec2 p=eye.xz+local.xz*max(eye.y,.001)/max(.008,-local.y)-stage;
  `)
  .replace('floorLight *= shade(p);', `
    if(road>.001){
      float z=abs(p.y);
      float x=p.x-travel;
      float tick=stripe(fract(x*.48+.5)-.5,.155);
      float mark=stripe(z-1.51,.028)+stripe(z-1.64,.016)*tick;
      float rut=exp(-pow(abs(z-.812)*5.,2.));
      float grain=noise(vec2(x*1.5,p.y*55.))-.5;
      float track=1.-smoothstep(2.47,4.67,abs(p.x));
      floorLight*=1.-road*track*(.21*mark+rut*(.046+.043*grain));
    }
    if(station>.001){
      vec2 foot=p-vec2(2.963,1.486);
      float contact=exp(-.9*footprint(foot,vec2(.38,.29)));
      float castShadow=exp(-dot(foot+vec2(.19,.36),foot+vec2(.19,.36))*1.86);
      floorLight*=(1.-station*.86*contact)*(1.-station*.45*castShadow);
    }
    floorLight *= shade(p);
  `)
  .replace('gl_FragColor = vec4(col,coverage);', `
    if(daylight>.001) {
      // The glazed end wall is far beyond the focus of the cabin lens.
      float pane=abs(fract((ray.x+.47*ray.z)*4.3)-.5);
      float seam=exp(-34.*pane*pane);
      float opening=smoothstep(-.083,.122,ray.y);
      vec3 window=mix(vec3(.61,.546,.473),vec3(.856,.87,.887),opening);
      window+=vec3(.21,.19,.127)*exp(-65.*ray.y*ray.y)-.13*seam*opening;
      col=mix(col,window,daylight);
    }
    gl_FragColor = vec4(col,coverage);
  `)

const vertex=`
  varying vec3 world,local;
  void main(){
    local=position;
    world=(modelMatrix*vec4(local,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
    #ifdef SKY
      gl_Position.z=gl_Position.w;
    #endif
  }`

const sky=`
  varying vec3 world;
  uniform vec3 evSun;
  ${grain}
  void main(){
    vec3 d=normalize(world-cameraPosition);
    float y=d.y;
    vec2 bank=normalize(d.xz+vec2(.000001));
    float sun=max(0.,dot(d,normalize(evSun)));
    float haze=exp(-7.5*abs(y-.061));
    vec3 c=mix(vec3(.99,.83,.676),vec3(.426,.584,.742),smoothstep(.026,.423,y));
    vec2 uv=vec2(4.7*(bank.x+.36*bank.y),y*45.);
    float sheet=noise(uv)*.61+noise(uv*2.6+7.)*.28+noise(uv*6.9+2.)*.11;
    c=mix(c,vec3(1.,.62,.34),pow(sun,6.)*haze*.81);
    c+=vec3(.325,.265,.236)*(sheet-.43)*sqrt(haze);
    c+=vec3(.35,.251,.19)*pow(sun,80.);
    c+=vec3(.19,.181,.146)*pow(sun,490.);
    c+=vec3(.6,.53,.47)*smoothstep(.99986,.99994,sun);
    c=mix(vec3(.65,.52,.435),c,smoothstep(-.055,.018,y));
    gl_FragColor=vec4(c+(hash(gl_FragCoord.xy)-.5)/255.,1.);
  }`

const ground=`
  varying vec3 world, local;
  uniform vec3 evSun;
  uniform float distanceM, spread, stop;
  ${grain}
  ${passSurface}
  void main(){
    vec2 p=vec2(local.x,-local.y);
    float r=length(p), z=abs(p.y);
    float near=1.-smoothstep(2.,19.,r);
    vec3 d=normalize(world-cameraPosition);
    float sun=max(0.,dot(d,normalize(evSun*vec3(1.,-1.,1.))));
    vec3 c=pavement(p,distanceM-p.x,near,pow(sun,25.));
    float verge=band(z-3.1,.123,.068);
    c+=vec3(.089,.078,.072)*verge;
    c*=1.-.52*band(z-3.24,.005,.028);
    if(p.y>0.) {
      float posts=mod(distanceM-p.x-evSun.x/evSun.z*(2.97-z)+1.5,3.)-1.5;
      float penumbra=band(posts,.047,.086);
      c*=1.-.44*exp(-abs(2.93-z)*11.);
      c*=1.-.31*penumbra*smoothstep(.34,2.8,z);
    }
    if(r<7.) {
      vec2 q=abs(p)/vec2(2.27,.927);
      float shadow=pow(q.x,4.)+pow(q.y,4.);
      vec2 tyre=vec2((abs(p.x)-1.45)/.31,(z-.812-spread*.45)/.155);
      vec2 shadowAxis=(p+vec2(.37,1.34))/vec2(2.43,1.64);
      c*=1.-.38*exp(-.94*dot(shadowAxis*shadowAxis,shadowAxis*shadowAxis));
      c*=1.-.73*exp(-.6*shadow);
      c*=1.-.86*exp(-dot(tyre,tyre));
      c*=1.-.57*exp(-.15*dot(tyre,tyre));
      c+=vec3(.19,.017,.012)*band(z-.74,.025,.18)*exp(-pow(abs(p.x-2.47)*2.,2.))*stop;
    }
    c+=(hash(gl_FragCoord.xy)-.5)*(.009+.016*near);
    gl_FragColor=vec4(c,1.);
  }`

type LightingPose = {
  layers:number; off:number; spread:number; inside:number; road:number
  station:number; extract:number; slice:number; disc:number
}

export function createStudio(renderer:T.WebGLRenderer,scene:T.Scene,small:boolean) {
  const photo=createStudioEnvironment()
  scene.environment=photo
  renderer.toneMapping=T.NeutralToneMapping
  renderer.toneMappingExposure=.96
  const key=new T.DirectionalLight(0xfff4e6,1.54)
  const rim=new T.DirectionalLight(0xfff8ef,.61)
  const fill=new T.HemisphereLight(0xfffaf2,0xb8ada0,.42)
  const travel={value:0}, dusk={value:0}, daylight={value:0}
  const paper={
    hub:{value:[1.45,.812,.812,0]},motor:{value:12},opening:{value:0},grounded:{value:1},
    coverage:{value:1},direction:{value:-1},road:{value:0},travel,daylight,station:{value:0},slope:{value:new T.Vector2(1,0)},
  }
  const cyclorama=new T.Mesh(new T.SphereGeometry(79,32,12),new T.ShaderMaterial({
    vertexShader,fragmentShader:sweep,uniforms:paper,depthWrite:false,side:T.BackSide,toneMapped:false,
  }))
  cyclorama.renderOrder=10
  scene.add(cyclorama,key,rim,fill)

  let pass:ReturnType<typeof createPass>|undefined
  const uniforms={
    evSun:{value:SUN},stations:{value:new T.Vector3()},distanceM:travel,spread:{value:0},stop:{value:0},
  }
  const dome=new T.Mesh(new T.SphereGeometry(90,36,24),new T.ShaderMaterial({
    vertexShader:vertex,defines:{SKY:1},fragmentShader:sky,side:T.BackSide,uniforms,depthWrite:false,toneMapped:false,
  }))
  dome.renderOrder=10
  const floor=new T.Mesh(new T.PlaneGeometry(537,6.58),new T.ShaderMaterial({
    vertexShader:vertex,fragmentShader:ground,uniforms,toneMapped:false,
  }))
  floor.renderOrder=4
  floor.position.y=-.004
  const outside=new T.Group()
  outside.add(dome,floor)
  scene.add(outside)
  let idle:number|undefined
  const work=preparePass(small)
  function install(route:ReturnType<typeof createPass>) {
    outside.add(route.root)
    uniforms.stations.value.copy(route.stations)
    return route
  }

  // The pass follows launch on the main route. Use spare time for
  // geometry and shaders, without rendering or interrupting a pause.
  function approach(camera:T.PerspectiveCamera) {
    if(pass||idle!==undefined||typeof window.requestIdleCallback!=='function')return
    function advance() {
      idle=undefined
      if(pass)return
      const part=work.next()
      if(part.done) {
        pass=install(part.value)
        renderer.compile(outside,camera,scene)
      } else idle=window.requestIdleCallback(advance)
    }
    idle=window.requestIdleCallback(advance)
  }

  function render(camera:T.PerspectiveCamera,pitch:number,p:LightingPose,distance:number,downhill=false,brake=0) {
    daylight.value=p.inside
    travel.value=distance
    dusk.value=downhill?1:0
    cyclorama.visible=!downhill
    outside.visible=downhill
    if(downhill) {
      if(!pass)pass=install(createPass(small,work))
      pass.place(distance,pitch,camera)
      floor.rotation.set(-Math.PI/2,0,pitch,'ZXY')
      uniforms.spread.value=p.spread
      uniforms.stop.value=brake*(1-p.slice)
      scene.environmentIntensity=.54
      key.position.copy(SUN)
      key.intensity=2.73
      key.color.set(0xffbc7b)
      rim.position.set(-5,4,-6)
      rim.intensity=.62
      rim.color.set(0xd9e6ff)
      fill.intensity=.72
      fill.color.set(0xffebe1)
      fill.groundColor.set(0x97877d)
    } else {
      paper.hub.value[3]=p.spread*.45
      paper.grounded.value=(1-p.extract)*(1-.68*p.disc)
      paper.motor.value=p.extract>.5?1.56:12
      paper.opening.value=Math.max(p.layers,p.off*.7,p.slice*.55)
      paper.station.value=p.station
      paper.road.value=p.road
      paper.slope.value.set(Math.cos(pitch),Math.sin(pitch))
      scene.environmentIntensity=.845
      key.position.set(-2.33,6.37,4.55)
      key.intensity=1.54+p.inside*.83
      key.color.set(0xfff4e6)
      rim.position.set(4.5,3.2,-4)
      rim.intensity=.61
      rim.color.set(0xfff8ef)
      fill.intensity=.42+p.inside*.51
      fill.color.set(0xfffaf2)
      fill.groundColor.set(0xb8ada0)
    }
    renderer.render(scene,camera)
  }
  return {render,dusk,daylight,approach,dispose(){
    if(idle!==undefined)window.cancelIdleCallback(idle)
    pass?.dispose()
    photo.dispose()
  }}
}
