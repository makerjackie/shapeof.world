import * as T from 'three'
import {baked} from './irradiance.js'
import {matchMedia} from './host.js'

// Resolve a small screen-space light buffer before the colour pass.
// Depth-weighted sampling keeps fabric seams and narrow rails in focus
// while removing rotating noise on smooth areas of white insulation.
export function optics(r){
 const mobile=matchMedia('(max-width:760px)').matches
 if(!r.extensions.has('EXT_color_buffer_float'))return null
 const gl=r.getContext(),taps=mobile?6:10
 const rt=new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,depthBuffer:true,
  samples:Math.min(gl.getParameter(gl.MAX_SAMPLES),2)})
 rt.depthTexture=new T.DepthTexture(4,4,T.UnsignedIntType)
 const light=new T.WebGLRenderTarget(4,4,{depthBuffer:false})
 const u={tex:{value:rt.texture},ztex:{value:rt.depthTexture},lighting:{value:light.texture},
  pix:{value:new T.Vector2(1,1)},clip:{value:new T.Vector2(.05,1000)},nearView:{value:0},
  radius:{value:1},gain:{value:1}}
 const shared=`varying vec2 q;
  uniform sampler2D tex,ztex,lighting;
  uniform vec2 pix,clip;uniform float radius,gain,nearView;
  float depthAt(vec2 p){
   float d=texture2D(ztex,p).x;return clip.y*clip.x/(clip.y+d*(clip.x-clip.y));
  }
  float rng(vec2 x){return fract(52.982*fract(dot(x,vec2(.06711056,.00583715))));}
 `
 const pass=(body,toneMapped)=>new T.ShaderMaterial({
  uniforms:u,depthTest:false,depthWrite:false,toneMapped,
  vertexShader:`varying vec2 q;void main(){q=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:shared+body
 })
 const lighting=pass(`
  void main(){
    float d=depthAt(q);
    float noise=rng(gl_FragCoord.xy);
    float occ=0.;
    vec3 bloom=vec3(0.);
    float width=clamp(radius/d,3.,46.);
    vec2 dir=vec2(cos(noise*6.28),sin(noise*6.28));
    float range=mix(.76,.235,nearView);
    mat2 turn=mat2(-.73737,.67549,-.67549,-.73737);
    for (int i=0;i<${taps};i++) {
      float f=(float(i)+.55)/${taps}.0;
      vec2 stepUV=dir*pix;
      vec2 offset=stepUV*(1.5+width*f*f);
      if(d<clip.y*.86){
       float a=d-depthAt(q+offset);
       float b=d-depthAt(q-offset);
       float bias=range*(.008+.018*f);
       float s=smoothstep(0.,bias,a-bias)*(1.-smoothstep(range*.025,range,a));
       float t=smoothstep(0.,bias,b-bias)*(1.-smoothstep(range*.025,range,b));
       occ+=(s+t)*smoothstep(-bias,bias*3.,a+b);
      }
      bloom+=max(vec3(0.),texture2D(tex,q+stepUV*(2.+19.*f*f)).rgb-1.)*(1.-f*.6);
      dir=turn*dir;
    }
    gl_FragColor=vec4(bloom*.45,occ)/${taps}.0;
  }`,false)
 const resolve=pass(`
  void main(){
    vec3 hdr=texture2D(tex,q).rgb;
    float d=depthAt(q);
    vec2 d0=q-.5;
    vec4 mid=texture2D(lighting,q);
    float occ=mid.a*1.45;
    float weight=1.45;
    vec3 bloom=mid.rgb*1.45;
    float bWeight=1.45;
    // Include only nearby surfaces in occlusion. Glow crosses a silhouette.
    float tolerance=max(.008,min(.15,d*.007));
    for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
     if(i==0&&j==0)continue;
     vec2 p=vec2(float(i),float(j));
     float w=1.46-dot(p,p)*.343;
     vec2 a=q+p*pix*1.29;
     vec4 src=texture2D(lighting,a);
     float diff=abs(d-depthAt(a));
     float s=w*(1.-smoothstep(tolerance*.52,tolerance*2.,diff));
     occ+=src.a*s;weight+=s;
     bloom+=src.rgb*w;bWeight+=w;
    }
    occ/=weight;
    bloom/=(.45*bWeight);
    vec3 c;
    if(d>clip.y*.86){c=hdr;}
    else{
     hdr*=clamp(1.-occ*mix(.65,${baked?'.47':'1.04'},nearView),.36,1.);
     c=linearToOutputTexel(vec4(toneMapping(hdr*gain),1.)).rgb;
    }
    c+=min(vec3(.085),bloom*mix(.054,${baked?'.022':'.031'},nearView));
    c=clamp((c-.265)*1.057+.258,0.,1.06);
    c+=vec3(-.002,.004,.012)*(1.-smoothstep(.1,.65,c.g));
    c*=1.-dot(d0,d0)*mix(.24,.46,nearView);
    c+=(rng(gl_FragCoord.xy)-.5)*.007;
    gl_FragColor=vec4(c,1.);
  }`,true)
 const s=new T.Scene(),c=new T.Camera(),quad=new T.Mesh(new T.PlaneGeometry(2,2),lighting)
 quad.frustumCulled=false;s.add(quad)
 return {
  size(w,h){rt.setSize(w,h);light.setSize(w,h);u.pix.value.set(1/w,1/h)},
  start(){r.setRenderTarget(rt)},
  end(camera,inside){
   u.clip.value.set(camera.near,camera.far)
   u.nearView.value=inside?1:0
   u.radius.value=rt.height*(inside?.16:.48)
   u.gain.value=inside?1.03:1
   quad.material=lighting;r.setRenderTarget(light);r.render(s,c)
   quad.material=resolve;r.setRenderTarget(null);r.render(s,c)
  }
 }
}
