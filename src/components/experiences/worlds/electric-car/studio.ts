import * as T from 'three'
import { createStudioEnvironment } from '~/components/experiences/automotive/studio-light'
import { vertexShader, fragmentShader } from '~/components/experiences/automotive/sweep'
import { clamp } from './fabrication'
import { createPass, grain, passSurface } from './mountain-pass'

/** A moving sweep, two broad light cards and two long strips reflected in the
 * body panels. Values are scene-linear luminance, independent of canvas size. */
function softboxes(renderer:T.WebGLRenderer) {
  const sphere=new T.SphereGeometry(24,40,24)
  const booth=new T.Scene()
  const mat=new T.ShaderMaterial({
    side:T.BackSide,
    vertexShader:`varying vec3 ray;
      void main() {
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 ray;
      float band(float m, float lo, float hi, float blur) {
        return smoothstep(lo-blur,lo+blur,m) * (1.-smoothstep(hi-blur,hi+blur,m));
      }
      void main(){
        vec3 d=normalize(ray);
        float h=d.y;
        vec3 c=mix(vec3(.045,.06,.084),vec3(.29,.39,.55),smoothstep(-.24,.4,h));
        c+=vec3(.36,.38,.4)*smoothstep(.52,1.,h);
        c*=1.-.74*band(h,.03,.26,.012);
        c+=vec3(1.18,1.41,1.6)*band(h,-.08,.03,.02);
        c+=vec3(3.32,3.46,3.67)*band(h-.14*d.x,.27,.63,.06)*smoothstep(.02,.51,d.z);
        c+=vec3(2.8,4.3,6.)*band(h+.1*d.x,.12,.27,.018)*smoothstep(.01,.52,-d.z);
        c+=vec3(4.3,4.65,5.)*band(h,.6,.93,.056)*smoothstep(.0,.45,-d.z);
        c+=vec3(5.6,5.42,5.16)*band(h,.196,.263,.022)*smoothstep(.45,.86,-d.x);
        c+=vec3(1.32,.832,.56)*band(h,.01,.42,.09)*smoothstep(.46,.84,d.x);
        c+=vec3(.94,.55,.32)*band(h+.047*d.z,.116,.135,.011)*smoothstep(.47,.76,d.x);
        c+=vec3(.95,1.17,1.53)*band(h,.013,.032,.006)*smoothstep(.32,.88,d.z);
        c+=vec3(5.5,5.95,6.65)*band(d.z,.0,.22,.006)*smoothstep(.83,.94,h);
        c+=vec3(3.9,4.5,5.25)*band(d.z,-.58,-.44,.02)*smoothstep(.64,.8,h);
        gl_FragColor=vec4(c,1.);
      }`
  })
  booth.add(new T.Mesh(sphere,mat))
  const pmrem=new T.PMREMGenerator(renderer)
  const texture=pmrem.fromScene(booth,0,1,40,{size:256})
  pmrem.dispose();mat.dispose();sphere.dispose()
  return texture
}

const vertex=`
  varying vec3 world;
  varying vec3 local;
  uniform float descent;
  void main(){
    local=position;
    #ifndef SKY
      // Let the banks run below the shoulder. The studio's full-width floor
      // would otherwise intersect the hillside and cut across tree trunks.
      if(descent>.5) local.xy*=vec2(1.79,3.29/150.);
    #endif
    world=(modelMatrix*vec4(local,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
    #ifdef SKY
      gl_Position.z=gl_Position.w;
    #endif
  }`
const sky=`
  varying vec3 world;
  uniform float outside, distanceM, descent;
  ${grain}
  float ridge(vec2 p) {
    return noise(p)*.046+noise(p*2.87+8.)*.019+
      noise(p*6.3+3.)*.009+noise(p*20.8+15.)*.003;
  }
  void main(){
    vec3 d=normalize(world-cameraPosition);
    float y=d.y;
    vec2 bank=normalize(d.xz+vec2(.000001));
    float glow=smoothstep(.14,1.,dot(d,normalize(vec3(1.,.085,-.46))));
    if(descent>.5) {
      // The same low sun as the rock and tarmac, with a small warm disc
      // and long filaments of high cloud in the cold sky above it.
      float sun=max(0.,dot(d,normalize(vec3(.276,.076,1.))));
      float haze=exp(-8.5*abs(y-.061));
      vec3 c=mix(vec3(.52,.64,.72),vec3(.051,.121,.215),smoothstep(.0,.31,y));
      vec2 uv=vec2(4.7*(bank.x+.36*bank.y),y*45.);
      float sheet=noise(uv)*.61+noise(uv*2.6+7.)*.28+noise(uv*6.9+2.)*.11;
      float backLight=pow(sun,8.)*haze;
      c=mix(c,vec3(1.,.626,.409),backLight*.85);
      c+=vec3(.23,.186,.176)*(sheet-.48)*haze;
      c+=vec3(.322,.298,.254)*pow(sun,419.);
      c+=vec3(.39,.42,.34)*smoothstep(.99988,.99996,sun);
      c=mix(vec3(.134,.214,.289),c,smoothstep(-.045,.023,y));
      gl_FragColor=vec4(c+(hash(gl_FragCoord.xy)-.5)/255.,1.);
      return;
    }
    vec3 top=vec3(.039,.075,.124);
    vec3 fog=vec3(.43,.62,.736);
    vec3 photo=mix(fog,top,smoothstep(-.07,.39,y));
    photo=mix(photo,vec3(.95,.725,.555),glow*exp(-12.*abs(y-.04)));
    photo+=vec3(.35,.235,.138)*pow(glow,22.)*exp(-16.*abs(y-.057));
    if(y<.245 && outside>.01) {
      // Long high-altitude clouds and layered, slowly shifting ridges.
      vec2 high=vec2(bank.x-.57*bank.y,y*9.8);
      float stratus=noise(high*4.+8.)*.67+noise(high*14.)*.23+noise(high*22.)*.1;
      photo+=vec3(.135,.108,.096)*(stratus-.45)*exp(-12.*abs(y-.118));
      float farHill=ridge(bank*4.63+vec2(.00033*distanceM,1.37))+.022;
      photo=mix(photo,mix(vec3(.235,.355,.465),vec3(.68,.574,.517),glow),1.-smoothstep(farHill-.004,farHill+.003,y));
      float bankHill=ridge(bank*6.42-vec2(.00046*distanceM,14.193))+.004;
      photo=mix(photo,mix(vec3(.17,.238,.303),vec3(.381,.295,.274),glow),1.-smoothstep(bankHill-.0035,bankHill+.0035,y));
      float nearHill=ridge(bank*9.38-vec2(.00081*distanceM,29.48))-.014;
      photo=mix(photo,vec3(.102,.19,.254)+vec3(.219,.131,.091)*glow,1.-smoothstep(nearHill-.0015,nearHill+.002,y));
      photo+=vec3(.115,.125,.139)*exp(-54.*abs(y-.003));
      photo=mix(photo,vec3(.212,.266,.315)+vec3(.206,.102,.052)*glow,1.-smoothstep(-.013,.012,y));
    }
    vec3 booth=vec3(.034,.055,.086)+vec3(.117,.155,.185)*exp(-9.*abs(y+.024));
    vec3 c=mix(booth,photo,outside);
    gl_FragColor=vec4(c+(hash(gl_FragCoord.xy)-.5)/255.,1.);
  }`
const ground=`
  varying vec3 world, local;
  uniform float outside, distanceM, spread, reflection, beam, stop, station;
  uniform sampler2D mirrored;
  uniform mat4 reflectView;
  ${grain}
  ${passSurface}
  void main(){
    vec2 p=vec2(local.x,-local.y);
    float r=length(p), z=abs(p.y);
    float near=1.-smoothstep(2.,19.,r);
    vec3 d=normalize(world-cameraPosition);
    float horizon=exp(-max(0.,abs(d.y))*15.);
    vec3 c=mix(vec3(.026,.048,.071),vec3(.111,.16,.213),.4+.6*near);
    c+=vec3(.104,.16,.206)*exp(-.072*dot(p,p));
    float glow=pow(max(0.,dot(d,normalize(vec3(1.,-.18,-.5)))),9.);
    vec2 lane=vec2((p.x-distanceM)*.5,p.y*16.);
    if(descent>.5) {
      float sun=max(0.,dot(d,normalize(vec3(.276,-.076,1.))));
      c=pavement(p,distanceM-p.x,near,pow(sun,25.));
      float verge=band(z-3.1,.123,.068);
      c+=vec3(.064,.078,.083)*verge;
      c*=1.-.52*band(z-3.24,.005,.028);
      if(p.y>0.) {
        float posts=mod(distanceM-p.x-.276*(2.97-z)+1.5,3.)-1.5;
        float penumbra=band(posts,.047,.086);
        c*=1.-.44*exp(-abs(2.93-z)*11.);
        c*=1.-.31*penumbra*smoothstep(.34,2.8,z);
      }
    } else if(outside>.001) {
      float brushed=noise(lane)*.022+noise(lane*5.)*.015;
      brushed+=.019*noise(lane*vec2(.63,.49));
      vec3 road=vec3(.085,.127,.173)+vec3(.092,.126,.16)*near + brushed;
      road+=vec3(.51,.297,.184)*glow*exp(-abs(d.y)*3.);
      float paint=band(z-2.15,.034,.009)*smoothstep(.14,.174,fract((p.x-distanceM)/6.));
      paint+=band(z-2.24,.004,.009);
      float verge=band(z-4.37,.007,.046)+band(z-4.58,.007,.036);
      float wheelLine=band(z-.852,.052,.47)*.46;
      road*=1.-.087*wheelLine;
      road+=vec3(.286,.297,.322)*(paint+.48*verge)*near;
      road+=vec3(.099,.051,.026)*glow*(.4+noise(lane*vec2(.48,.32)))*smoothstep(.5,5.,z);
      c=mix(c,road,outside);
    }
    c+=(1.-descent*.68)*horizon*mix(vec3(.135,.17,.191),vec3(.146,.186,.206)+glow*.13,outside);
    float distant=smoothstep(18.,73.,r);
    if(distant>0.) {
      float sun=smoothstep(.14,1.,dot(d,normalize(vec3(1.,.085,-.46))));
      vec3 arc=vec3(.212,.266,.315)+vec3(.206,.102,.052)*sun;
      vec3 stage=vec3(.034,.055,.086)+vec3(.117,.155,.185)*exp(-9.*abs(d.y+.024));
      c=mix(c,mix(stage,arc,outside),distant);
    }
    if(r<6.) {
      if(reflection>.0) {
        vec4 clip=reflectView*vec4(world,1.);
        vec2 uv=clip.xy/clip.w*.5+.5;
        float rough=.0020+abs(p.y)*.0017;
        uv+=rough*(vec2(noise(p*vec2(11.,165.)),noise(p*vec2(40.,110.)))-.5);
        vec4 m=texture2D(mirrored,uv,1.35);
        float e=smoothstep(.0,.055,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
        c=mix(c,sqrt(max(m.rgb,vec3(.0)))+.012,m.a*e*reflection*(1.-smoothstep(2.,5.,r)));
      }
      vec2 q=abs(p)/vec2(2.27,.927);
      float shadow=pow(q.x,4.)+pow(q.y,4.);
      vec2 tyre=vec2((abs(p.x)-1.45)/.31,(z-.812-spread*.45)/.155);
      if(descent>.5) {
        vec2 shadowAxis=(p+vec2(.26,.92))/vec2(2.43,1.05);
        c*=1.-.38*exp(-.94*dot(shadowAxis*shadowAxis,shadowAxis*shadowAxis));
      }
      c*=1.-.73*exp(-.6*shadow);
      c*=1.-.86*exp(-dot(tyre,tyre));
      c*=1.-.57*exp(-.15*dot(tyre,tyre));
      vec2 foot=(p-vec2(2.963,1.486))/vec2(.383,.291);
      c*=1.-.69*station*exp(-.86*(pow(abs(foot.x),4.)+pow(abs(foot.y),4.)));
      float under=band(z-.67,.035,.22)*exp(-pow(abs(p.x+2.85)*1.52,2.));
      c+=vec3(.17,.25,.29)*under*beam;
      c+=vec3(.31,.025,.012)*band(z-.74,.025,.18)*exp(-pow(abs(p.x-2.47)*2.,2.))*stop;
    }
    c+=(hash(gl_FragCoord.xy)-.5)*(.009+.013*near);
    gl_FragColor=vec4(c,1.);
  }`

export function createStudio(renderer:T.WebGLRenderer,scene:T.Scene,small:boolean) {
  const env=softboxes(renderer)
  scene.environment=env.texture
  scene.environmentIntensity=.78
  // One set of lights with two occupancies. Keep all the original
  // directions and intensities for the cutaway, motor and hill scenes.
  const lights = ([
    [[-5,7,2.5],1.3,0xfff2e6], [[1.3,3,-5],1.86,0xc4e5ff], [[5,1,1.5],.59,0xffd5b2],
  ] as const).map(([position,power,color])=>{
    const lamp=new T.DirectionalLight(color,power)
    lamp.position.fromArray(position)
    scene.add(lamp)
    return lamp
  })
  const fill=new T.HemisphereLight(0xc6dfff,0x8396a9,.51)
  scene.add(fill)
  const photo=createStudioEnvironment()
  const paper={
    hub:{value:[1.45,.812,.812,0]},motor:{value:12},opening:{value:0},grounded:{value:1},coverage:{value:1},direction:{value:-1}
  }
  const sweep=new T.Mesh(new T.SphereGeometry(79,32,12),new T.ShaderMaterial({
    vertexShader,fragmentShader,uniforms:paper,transparent:true,depthWrite:false,side:T.BackSide,toneMapped:false,
  }))
  sweep.material.forceSinglePass=true
  sweep.renderOrder=-10
  scene.add(sweep)
  let previous=-1
  function setting(booth:number,spread:number) {
    sweep.visible=booth>.001
    paper.hub.value[3]=spread*.45
    paper.opening.value=spread
    if(previous===booth)return
    previous=booth
    paper.coverage.value=booth
    const on=booth>.5
    scene.environment=on?photo:env.texture
    scene.environmentIntensity=on?.845:.78
    renderer.toneMapping=on?T.NeutralToneMapping:T.ACESFilmicToneMapping
    renderer.toneMappingExposure=on?.96:.908
    lights[0].position.set(-5+2.67*booth,7-.63*booth,2.5+2.05*booth)
    lights[0].intensity=1.3+.24*booth
    lights[0].color.set(on?0xfff4e6:0xfff2e6)
    lights[1].position.set(1.3+3.2*booth,3+.2*booth,-5+booth)
    lights[1].intensity=1.86-1.25*booth
    lights[1].color.set(on?0xfff8ef:0xc4e5ff)
    lights[2].intensity=.59*(1-booth)
    fill.intensity=.51-.09*booth
    fill.color.set(on?0xfffaf2:0xc6dfff)
    fill.groundColor.set(on?0xb8ada0:0x8396a9)
  }
  const mirror=new T.WebGLRenderTarget(small?384:768,small?256:480,{
    minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true,depthBuffer:true,
  })
  const eye=new T.PerspectiveCamera()
  let pass:ReturnType<typeof createPass>|undefined
  const uniforms={
    descent:{value:0},stations:{value:new T.Vector3()},
    outside:{value:1},distanceM:{value:0},spread:{value:0},reflection:{value:.37},
    beam:{value:1},stop:{value:0},station:{value:0},mirrored:{value:mirror.texture},reflectView:{value:new T.Matrix4()},
  }
  const dome = new T.Mesh(new T.SphereGeometry(90,36,24),new T.ShaderMaterial({
    vertexShader:vertex,defines:{SKY:1},fragmentShader:sky,side:T.BackSide,uniforms,depthWrite:false,toneMapped:false,
  }))
  // Draw the sky behind opaque geometry without shading the whole frame.
  dome.renderOrder=10
  const floor=new T.Mesh(new T.PlaneGeometry(300,300),new T.ShaderMaterial({
    vertexShader:vertex,fragmentShader:ground,uniforms,toneMapped:false,
  }))
  floor.renderOrder=4
  floor.rotation.x=-Math.PI/2
  floor.position.y=-.004
  scene.add(dome,floor)
  const n=new T.Vector3(), gaze=new T.Vector3(),up=new T.Vector3()
  let delay=0
  function render(camera:T.PerspectiveCamera,pitch:number,dt:number,outside:number,distance:number,spread:number,body:number,braking:number,station:number,reflect:boolean,force=false,downhill=false,booth=0) {
    setting(booth,spread)
    if(downhill&&!pass) {
      pass=createPass(small)
      scene.add(pass.root)
      uniforms.stations.value.copy(pass.stations)
    }
    uniforms.descent.value=downhill?1:0
    if(pass) {
      pass.root.visible=downhill
      if(downhill)pass.place(distance,pitch,camera)
    }
    // Rough asphalt has no planar mirror. Avoid a second full vehicle pass.
    reflect=reflect&&!downhill&&booth<.985
    dome.visible=floor.visible=booth<.999
    floor.rotation.set(-Math.PI/2,0,pitch,'ZXY')
    uniforms.outside.value=outside
    uniforms.distanceM.value=distance
    uniforms.spread.value=spread
    uniforms.beam.value=body
    uniforms.stop.value=braking*body
    uniforms.station.value=station
    uniforms.reflection.value=reflect?clamp(.24+outside*.14):0
    delay-=dt
    if(reflect && (force || delay<=0)) {
      delay=small?1/14:1/25
      n.set(-Math.sin(pitch),Math.cos(pitch),0)
      eye.position.copy(camera.position).reflect(n)
      gaze.set(0,0,-1).applyQuaternion(camera.quaternion).reflect(n).add(eye.position)
      eye.up.copy(up.set(0,1,0).applyQuaternion(camera.quaternion).reflect(n))
      eye.lookAt(gaze)
      eye.projectionMatrix.copy(camera.projectionMatrix)
      // Flip the horizontal view offset as the mirrored camera changes handedness.
      eye.projectionMatrix.elements[8]*=-1
      eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
      eye.updateMatrixWorld()
      uniforms.reflectView.value.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse)
      dome.visible=floor.visible=false
      renderer.setRenderTarget(mirror)
      renderer.setClearColor(0x000000,0)
      renderer.render(scene,eye)
      renderer.setRenderTarget(null)
      dome.visible=floor.visible=true
    }
    renderer.render(scene,camera)
  }
  return {render,dispose(){ mirror.dispose();env.dispose();photo.dispose() }}
}
