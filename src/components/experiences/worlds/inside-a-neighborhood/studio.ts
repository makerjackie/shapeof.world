import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { bound, lerp } from './model'
import { hub, type Frame, type P } from './plan'

const radii:Record<string,number>={genset:4.8,transfer:3.85,cells:3.85,emergencyBus:3.85,sumpPower:3.6,outdoor:1.25,pump:3.65,pumpMotor:1.13,gauge:.125,inlet:2.9,grid:2.15,isp:2.1,sewer:5.35,outfall:4.25,envelope:1.15,livingPort:.2,roomPort:.17,bedPort:.17,
  camera:1.15,pa:1.15,security:1.25,alarm:.175,sprinkler:.159,alarmPanel:.85,meter:.32,valve:.28,trap:1.8,drain:1.8,heater:1.8,mixer:.72,socket:.20,meterPower:.26,main:.6,transformer:2.65,
  packet:.31,phone:.31,router:.4,bell:.42,intercom:.45,access:.30,fibreDetail:.63,ethernetDetail:.64,ont:.53,switch:.53,media:.72,square:3.4}
/** Warm key and a blue skylight. The architectural cutaway sits in front of a seamless cyclorama. */
export function studio(gl:T.WebGLRenderer,scene:T.Scene,small:boolean){
  gl.toneMapping=T.ACESFilmicToneMapping
  gl.toneMappingExposure=1
  gl.shadowMap.enabled=true
  gl.shadowMap.type=T.PCFShadowMap
  gl.shadowMap.autoUpdate=false
  gl.shadowMap.needsUpdate=true
  const pmrem=new T.PMREMGenerator(gl),room=new RoomEnvironment()
  const env=pmrem.fromScene(room,.034)
  room.dispose();pmrem.dispose()
  scene.environment=env.texture
  const sky=new T.HemisphereLight(0xfffbf6,0xb59880,1.18)
  const sun=new T.DirectionalLight(0xffe1b3,2.35)
  const fill=new T.DirectionalLight(0xc5dcff,.74)
  fill.position.set(1,2,-3)
  sun.castShadow=true
  const map=small?1024:2048
  sun.shadow.mapSize.set(map,map);sun.shadow.bias=-.00018;sun.shadow.normalBias=.0105;sun.shadow.radius=3.4
  const lamp=new T.PointLight(0xffc076,0,6,1.65)
  const warm=new T.PointLight(0xffbe80,0,5.2,1.5)
  scene.add(sky,sun,sun.target,fill,lamp,warm)
  const back=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    depthTest:false,depthWrite:false,side:T.DoubleSide,
    uniforms:{mood:{value:0},ambient:{value:.54},drive:{value:0}},
    vertexShader:`varying vec2 st;
    void main() { st=uv; gl_Position=vec4(position.xy, .9999, 1.); }`,
    fragmentShader:`varying vec2 st;
    uniform float mood, ambient, drive;
    void main() {
      vec2 uv=st-vec2(ambient,.59);
      float light=exp(-3.78*dot(uv,uv));
      vec3 bg=mix(vec3(.007,.011,.018), vec3(.067,.105,.135),light);
      bg+=vec3(.056,.029,.012)*light*exp(-8.*abs(uv.y-.22));
      bg*=.56+.44*smoothstep(.08,.67,st.y);
      bg=mix(bg,vec3(.007,.014,.031)+vec3(.016,.029,.065)*light,mood);
      vec3 horizon=mix(vec3(.47,.53,.57),vec3(.14,.33,.61),smoothstep(.25,1.,st.y));
      bg=mix(bg,horizon*(1.-.91*mood),drive);
      float jitter=fract(sin(dot(gl_FragCoord.xy,vec2(27.614,19.893)))*3674.2)-.5;
      gl_FragColor=vec4(bg*(1.+jitter*.037),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  }))
  back.frustumCulled=false;back.renderOrder=-200;back.raycast=()=>{}
  scene.add(back)
  let shadowKey='',age=0
  const keyColour=new T.Color(0xffdbab),nightColour=new T.Color(0x97bbef)
  const upper=new T.Color(0xf3f8ff),nUpper=new T.Color(0x8ba9d8)
  return {
    prime(object:T.Group,camera:T.PerspectiveCamera,shadows:boolean){
      const previous=sun.castShadow
      sun.castShadow=shadows
      try{gl.compile(object,camera,scene)}
      finally{sun.castShadow=previous}
    },
    update(v:Frame,screenX:number,force=false){
      const interior=v.place==='flat'||v.place==='sample'
      const garage=v.place==='garage'||v.place==='drive'
      const size=Object.hasOwn(radii,v.focus)?radii[v.focus]:0
      const dim=bound(v.night+v.rain/900,0,size?.32:1)
      const dark=dim>.6
      gl.toneMappingExposure=lerp(1.04,1.11,dim)
      back.material.uniforms.mood.value=dim
      back.material.uniforms.ambient.value=screenX
      back.material.uniforms.drive.value=v.place==='drive'?1:0
      const lit=interior && v.powered.lights
      sky.color.copy(upper).lerp(nUpper,dim)
      sky.intensity=lerp(1.01,lit?1.06:.44,dim)+(garage && v.grid?.27:0)
      sun.color.copy(keyColour).lerp(nightColour,dim)
      sun.intensity=lerp(2.35,.49,dim)*(garage?.71:1)
      fill.intensity=lerp(.54,.33,dim)
      scene.environmentIntensity=lerp(.34,.15,dim)
      lamp.position.set(1.62,v.y+1.22,3.38)
      warm.position.set(.04,v.y+2.36,-2.46)
      lamp.intensity=lit&&v.peel<.16?1.1+dim*3.27:0
      warm.intensity=lit&&v.peel<.16?1.14+dim*4.6:0
      if(garage){
        // Reuse the room lights for the tracked emergency fixture and its
        // neighbouring ordinary luminaire. Both still follow their own feeds.
        lamp.position.fromArray(hub.safeLight)
        lamp.position.y-=.3
        lamp.intensity=v.emergency?1.17+2.04*dim:0
        warm.position.set(-19.28,-2.63,-10.071)
        warm.intensity=v.grid?1.78:0
      }
      const close=v.distance<10
      const radius=size?size:interior?(close?5.9:11):v.place==='drive'?28:close?13:v.place==='core'?22:v.place==='footing'?48:v.place==='tower'?60:116
      const centre:P=(size||interior&&close)?v.target:interior&&v.place!=='sample'?[0,v.y+1,0]:radius>80?[6,10,-7]:v.target
      const cache=[v.place,v.focus,size?Math.round(v.progress*40):0,Math.round(centre[0]*4),Math.round(centre[1]*4),Math.round(centre[2]*4),radius,
        Math.round(v.explode*100),Math.round(v.corner*100),Math.round(v.rise*100),Math.floor(v.peel*12),Math.floor(v.roof*16),
        Math.round(v.cut*50),Math.floor(v.homeDoor*12),Math.floor(v.doors*10),v.mask,v.ghost,
        Math.floor((v.camera[0]-v.target[0])/Math.max(.1,v.distance)*3),Math.floor((v.camera[2]-v.target[2])/Math.max(.1,v.distance)*3)].join(':')
      age+=v.dt
      if(force || shadowKey!==cache||age>1.2){
        shadowKey=cache;age=0
        sun.position.set(centre[0]+radius*.86,centre[1]+radius*1.68,centre[2]+radius*1.05)
        sun.target.position.fromArray(centre)
        sun.target.updateMatrixWorld()
        const cam=sun.shadow.camera
        cam.top=cam.right=radius;cam.bottom=cam.left=-radius;cam.near=Math.min(.15,.1*radius);cam.far=radius*4
        cam.updateProjectionMatrix()
        sun.shadow.normalBias=bound(radius/map*1.48,size?.0001:.002,.13)
        sun.shadow.radius=small?2.15:3.15
        gl.shadowMap.needsUpdate=true
      }
      sun.castShadow=!v.ghost&&v.place!=='drive'&&(!dark||interior)
    },
    dispose(){env.dispose();sun.shadow.dispose();back.material.dispose();back.geometry.dispose()},
  }
}

const occlusion=`
varying vec2 st;
uniform sampler2D image;
uniform sampler2D z;
uniform mat4 inv;
uniform float radius;
uniform float pixels;
uniform float strength;
uniform vec2 stepSize;
vec3 pos(vec2 uv,float d) {
  vec4 v=inv*vec4(uv*2.-1.,2.*d-1.,1.);
  return v.xyz/v.w;
}
void main(){
  vec3 base=texture2D(image,st).rgb;
  float depth=texture2D(z,st).r;
  vec3 p=pos(st,depth);
  vec3 n=normalize(cross(dFdx(p),dFdy(p)));
  if(depth<.999999 && strength>0. && dot(n,n)>.1) {
    float ang=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831853;
    vec2 ray=vec2(cos(ang),sin(ang));
    float reach=clamp(pixels*radius/-p.z,6.,66.);
    float oc=0.;
    for(int k=0;k<14;k++) {
      float unit=(float(k)+.55)/14.;
      vec2 q=st+stepSize*(1.4+reach*unit*unit)*ray;
      vec3 d=pos(q,texture2D(z,q).r)-p;
      float dr=max(.00001,length(d));
      float horizon=dot(n,d)/dr-.075;
      oc+=max(horizon,0.)*(1.-smoothstep(radius*.05,radius*1.22,dr));
      ray=mat2(-.73737,.67549,-.67549,-.73737)*ray;
    }
    base*=max(vec3(.42,.39,.36),vec3(1.)-vec3(.86,.94,1.)*strength*oc/14.);
  }
  gl_FragColor=vec4(base,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

/** A single colour/depth render plus contact shading. Skip the extra buffer on small GPUs. */
export function compositor(gl:T.WebGLRenderer,low:boolean) {
  const supported=!low && gl.extensions.has('EXT_color_buffer_float') && gl.capabilities.maxSamples>=4
  if(!supported)return null
  const target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,samples:4,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType),generateMipmaps:false})
  const screen=new T.Scene(),pass=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const uniforms={image:{value:target.texture},z:{value:target.depthTexture},inv:{value:new T.Matrix4()},radius:{value:.72},
    pixels:{value:600},stepSize:{value:new T.Vector2()},strength:{value:1.85}}
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 st; void main(){ st=uv; gl_Position=vec4(position.xy,0.,1.); }',fragmentShader:occlusion}))
  quad.frustumCulled=false;screen.add(quad)
  return {
    render(scene:T.Scene,camera:T.PerspectiveCamera,v:Frame) {
      const {width,height}=gl.domElement
      target.setSize(width,height)
      uniforms.inv.value.copy(camera.projectionMatrixInverse)
      uniforms.pixels.value=height*.5*camera.projectionMatrix.elements[5]
      uniforms.stepSize.value.set(1/width,1/height)
      uniforms.radius.value=bound(v.distance*.034,.032,2.62)
      uniforms.strength.value=v.ghost?.23:1.9
      gl.setRenderTarget(target)
      gl.render(scene,camera)
      gl.setRenderTarget(null)
      gl.render(screen,pass)
    },
    dispose(){target.dispose();quad.geometry.dispose();quad.material.dispose()},
  }
}
