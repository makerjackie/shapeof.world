import {FramebufferTexture,Scene,Camera,PlaneGeometry,Mesh,ShaderMaterial} from 'three'

// Eight subpixel positions in opposite pairs. Each pair is centred. Fast
// movement keeps the normal live pass and never reuses an older camera.
const taps=[[1,-3],[-1,3],[-5,-1],[5,1],[3,7],[-3,-7],[-7,5],[7,-5]]
export function offset(o,canvas,i){
 const [x,y]=taps[i]
 return {...o,shift:(o.shift||0)+x/(8*canvas.width),rise:(o.rise||0)+y/(8*canvas.height)}
}

// Accumulate only while the viewer would otherwise sleep. The blend is in
// display space after exposure. One additional RGBA8 buffer, no CPU readback.
// Each accumulation lives for a single fixed view, with no history on motion.
export function settle(engine){
 const r=engine.r,canvas=r.domElement
 const scene=new Scene(),camera=new Camera()
 const uniforms={prev:{value:null},weight:{value:0}}
 const mat=new ShaderMaterial({
  uniforms,depthTest:false,depthWrite:false,toneMapped:false,transparent:true,
  vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:'varying vec2 v;uniform sampler2D prev;uniform float weight;void main(){gl_FragColor=vec4(texture2D(prev,v).rgb,weight);}'
 })
 const quad=new Mesh(new PlaneGeometry(2,2),mat)
 quad.frustumCulled=false;scene.add(quad)
 let buffer,base,index=0
 function reset(){base=null;index=0}
 function release(){
  buffer?.dispose()
  buffer=null;uniforms.prev.value=null
  reset()
 }
 canvas.addEventListener('webglcontextrestored',release)
 return {reset,release,sample(count){
  if(index>=count||!engine.last)return
  if(!index){
   if(buffer&&(buffer.image.width!==canvas.width||buffer.image.height!==canvas.height))release()
   if(!buffer)buffer=new FramebufferTexture(canvas.width,canvas.height)
   uniforms.prev.value=buffer
   base=engine.last
  }
  engine.render(offset(base,canvas,index))
  if(index){
   uniforms.weight.value=index/(index+1)
   r.render(scene,camera)
  }
  if(++index<count)r.copyFramebufferToTexture(buffer)
  engine.align(base)
 }}
}
