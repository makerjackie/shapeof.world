import * as T from 'three'

/** Two independent fields of noise, a scratch and the tiny lip it raises. */
export function surfaceNoise() {
  const w = 512,
    data = new Uint8Array(w * w * 4)
  let seed = 704
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let i = 0; i < data.length; i += 4) {
    data[i] = rand() * 256
    data[i + 1] = rand() * 256
  }
  for (let j = 0; j < 1250; j++) {
    const x = rand() * w,
      y = rand() * w,
      a = Math.PI * rand(),
      l = 2 + 103 * rand() ** 3,
      depth = rand()
    for (let k = 0; k < l; k += 0.57) {
      const u = x + k * Math.cos(a),
        v = y + k * Math.sin(a)
      const f = depth * Math.sin((k / l) * Math.PI) ** 0.45 * (167 + 87 * rand())
      for (let r = 0; r <= 1; r++) {
        const i = 4 * ((Math.floor(u - r * Math.sin(a)) & 511) + w * (Math.floor(v + r * Math.cos(a)) & 511)) + 2 + r
        data[i] = Math.max(data[i], f)
      }
    }
  }
  const tex = new T.DataTexture(data, w, w)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}

export const vertex = /* glsl */ `
attribute float wear,finish;
centroid varying vec3 vP,vRaw,vN,vBoardN;
varying float vKind,vWear;
void main(){
  vBoardN=normal;
  vKind=finish;
  vWear=wear;
  vRaw=position;
  vec4 p=modelMatrix*vec4(position,1.);
  vP=p.xyz;
  vN=normalize(mat3(modelMatrix)*normal);
  gl_Position=projectionMatrix*viewMatrix*p;
}
`

export const common = /* glsl */ `
centroid varying vec3 vP,vRaw,vN;
varying float vKind,vWear;
uniform sampler2D uNoise,uShadow;
uniform mat4 uLightMatrix;
uniform vec3 uLamp;
uniform vec4 uSource;
uniform float uNight,uWarm;
uniform vec4 uBox[12];
uniform float uHand;
#define PI 3.14159265359
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
float hash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float grain(vec2 uv){return texture2D(uNoise,uv/512.).r;}
float noise(vec2 uv){
  vec2 f=fract(uv);
  f=f*f*(3.-2.*f);
  return textureLod(uNoise,(floor(uv)+f+.5)/512.,0.).r;
}
float clouds(vec2 p){
  return .51*noise(p)+.27*noise(2.16*p.yx+7.)+.145*noise(4.38*p)+.075*noise(8.93*p.yx);
}
vec3 normalBump(vec3 p,vec3 n,float h){
  vec3 u=dFdx(p),v=dFdy(p);
  vec3 r=cross(v,n),s=cross(n,u);
  float a=dot(u,r);
  vec3 gradient=dFdx(h)*r+dFdy(h)*s;
  return normalize(n-sign(a)*gradient/max(abs(a),1e-6));
}
float rectangle(vec2 p,vec2 r,float bevel){
  vec2 a=abs(p)-r+bevel;
  return length(max(a,vec2(0.)))+min(0.,max(a.x,a.y))-bevel;
}
vec2 spin(vec2 p,float a){return mat2(cos(a),sin(a),-sin(a),cos(a))*p;}
vec3 dir(){return normalize(uLamp-vP);}
float radiance(){
  float r=length(uLamp-vP);
  float beam=smoothstep(.42,.965,dir().z+.27*dir().y-.08*dir().x);
  float fall=min(1.78,.914*sq(621./max(160.,r)))*(.16+.84*beam);
  return mix(1.,fall,uNight);
}
// Inverse depth is linear in the emitter's perspective projection.
// The penumbra is the projected radius of the source at the blocker
// less its projected radius at the receiver. At contact it vanishes.
float shadow(vec3 n){
  vec4 q=uLightMatrix*vec4(vP+n*.54,1.);
  vec3 uv=q.xyz/q.w*.5+.5;
  if(min(uv.x,uv.y)<.001||max(uv.x,uv.y)>.999||uv.z<0.||uv.z>1.)return 1.;
  vec2 ds=vec2(1.)/vec2(textureSize(uShadow,0));
  float turn=hash(gl_FragCoord.xy)*6.283;
  vec2 v=vec2(cos(turn),sin(turn));
  mat2 golden=mat2(-.73737,.67549,-.67549,-.73737);
  float z=uv.z;
  vec2 a=dFdx(uv.xy),b=dFdy(uv.xy);
  float det=a.x*b.y-a.y*b.x;
  vec2 slope=vec2(b.y*dFdx(z)-a.y*dFdy(z),a.x*dFdy(z)-b.x*dFdx(z))/(abs(det)>1e-12?det:1.);
  float inv=1./uSource.x - 1./uSource.y;
  float mm=1./(max(1.,q.w*q.w)*inv);
  float bias=mm*(.63+.39*(1.-abs(dot(n,dir()))));
  slope=clamp(slope,vec2(-6.),vec2(6.));
  float count=0.,depth=0.;
  for(int j=0;j<22;j++){
    vec2 r=v*ds*sq((float(j)+.3)/22.)*31.;
    float sampleZ=texture2D(uShadow,uv.xy+r).r;
    float delta=z+dot(slope,r)-sampleZ;
    if(delta>mm*2.8){count+=1.;depth+=min(delta,mm*510.);}
    v=golden*v;
  }
  float rad=clamp(depth/max(1.,count)*inv*uSource.z,1.04,34.);
  float lit=0.;
  for(int j=0;j<42;j++){
    vec2 off=v*ds*sqrt((float(j)+.5)/42.)*rad;
    float sampleZ=texture2D(uShadow,uv.xy+off).r;
    lit+=step(z-bias+dot(off,slope),sampleZ);
    v=golden*v;
  }
  // Ease out at the perimeter of the light map. The desk can
  // extend past the lamp frustum on a very wide screen.
  float edge=min(.5-abs(uv.x-.5),.5-abs(uv.y-.5));
  return mix(1.,lit/42.,smoothstep(.002,.053,edge));
}
vec3 hue(){return mix(vec3(1.1,.981,.844),vec3(1.31,.705,.281),uWarm);}
vec3 grade(vec3 c){
  vec3 x=max(c,vec3(0.));
  x=1.-exp(-x*1.05);
  x=pow(x,vec3(.485));
  return x;
}
// A tall sash, the wall behind the visitor, and the return from the timber.
vec3 room(vec3 r,float rough){
  vec2 p=r.xy/max(.02,r.z);
  vec2 w=p-vec2(-.56,.53);
  float win=(1.-smoothstep(-rough*1.6,.02+rough*.58,rectangle(w,vec2(.43,.86),.02)))*step(0.,r.z);
  float crossbar=smoothstep(.006,.02+rough*.45,min(abs(w.x-.02),abs(w.y-.1)));
  float hot=win*(.32+.68*crossbar);
  float l=exp(-sq((r.y+.21)/(rough*.95+.085)))*smoothstep(.06,.64,r.z);
  float b=pow(sat(dot(r,normalize(vec3(-.81,.39,.46)))),mix(140.,6.,rough));
  vec3 ceiling=mix(vec3(.22,.126,.069),vec3(.035,.028,.021),smoothstep(-.44,.13,r.y));
  ceiling+=vec3(.172,.144,.117)*smoothstep(.4,.9,r.y);
  ceiling+=vec3(.165,.142,.123)*smoothstep(-.45,.76,r.z);
  vec3 env=ceiling+vec3(.34,.21,.1)*l+vec3(.38,.34,.31)*max(0.,r.x)*smoothstep(.24,.6,r.z);
  float line=exp(-sq((r.x-.78)/(.05+rough*.3)))*smoothstep(-.18,.6,r.z);
  env+=vec3(.78,.71,.61)*line;
  return env*mix(1.,.58,uNight)+hue()*(hot*mix(3.5,.73,uNight)+b*mix(3.,6.,uNight))/(1.+2.*rough);
}
`
