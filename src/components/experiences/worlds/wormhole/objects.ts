import { bambooChair } from './chair'
import { pennants } from './flags'
import { Geometry, STRIDE } from './geometry'
import { common } from './rays'
import { pomegranate } from './tree'
import type { Frame } from './projection'
import type { program } from './stage'

const projection = /* glsl */ `
// Each table row, ordered away from the critical curve, is monotonic
// as viewed from the court. Invert its angle by searching the original
// columns, then interpolate in the same coordinate as the fragment shader.
// No nested, interpolated lookups inside this search. The asin term accounts
// for the offset of a finite vertex from the outgoing asymptote.
float inverseAngle(float beta, float D, bool pass) {
  float hi = min(camera.y,D)*.997;
  if(camera.z >= -HALF) {
    // Behind the throat the forward hemisphere spans both rows.
    float lo=0., b=0.;
    for(int i=0;i<14;i++) {
      b=(lo+hi)*.5;
      if(azimuth(b)-asin(min(.999999,b/D))<beta) lo=b;
      else hi=b;
    }
    return b;
  }
  float scale=pass?-1.:RANGE;
  int left=0,right=int(N)-1;
  float a=9., z=-1.;
  for(int i=0;i<10;i++) {
    int k=(left+right)/2;
    float b=1.+scale*sq((float(k)+.125)/(N-.875));
    float val=texelFetch(rayMap,ivec2(k,pass?0:1),0).r-asin(min(.999999,b/D));
    if(!pass && b>hi) val=-1.;
    if(val>beta){ left=k; a=val; }
    else { right=k; z=val; }
  }
  if(right==int(N)-1 && pass) z=0.;
  float k=mix(float(left),float(right),sat((a-beta)/max(.000001,a-z)));
  float result=1.+scale*sq((k+.125)/(N-.875));
  return pass?min(.999999,result):clamp(result,1.000001,max(hi,1.000001));
}

vec4 projectPoint(vec3 p, bool pass, bool secondary) {
  p/=UNIT;
  bool farSide = pass != REVERSE;
  if (!farSide && camera.z >= -HALF) return vec4(2.,2.,2.,1.);
  vec2 side = vec2(dot(p,rightAxis(pass)),p.y);
  float z = dot(p,axis(pass));
  float D = length(p);
  float beta = atan(length(side),z);
  if (secondary) beta=2.*PI-beta;
  bool through=camera.z < -HALF;
  bool localView=!farSide && !secondary && (z>.91*camera.y || z*camera.y>D*D);
  float b=localView?0.:inverseAngle(beta,D,farSide);
  if(farSide) b*=OPEN;
  vec2 tangent=side/max(length(side),.000001);
  if (secondary) tangent=-tangent;
  float front=sqrt(max(.00001,camera.y*camera.y-b*b));
  vec2 offset=tangent*b;
  // A piece of foreground can be hit on the incoming leg, before a
  // turning point. Near the feet use the local rectilinear projection.
  // Points behind the observer must be clipped with a negative w. Clamping
  // b to r in that hemisphere would stretch a back-facing branch across
  // the whole film when the observer walks under the pomegranate tree.
  if(localView){
    front = camera.y-z;
    offset=side;
  }
  if(farSide && !through && camera.z>HALF && z<0.) front=z;
  if(!farSide && !secondary && OPEN<1.) {
    float k=smoothstep(.0,.95,OPEN);
    float dist=length(vec3(side,camera.y-z))/camera.y;
    front=mix(camera.y-z,front*dist,k);
    offset=mix(side,offset*dist,k);
  }
  if(REVERSE){
    float x=offset.x;
    offset.x=x*rotateView.x+front*rotateView.y;
    front=x*rotateView.y-front*rotateView.x;
  }
  vec2 clip = front*(2.*film.zw/film.xy-1.)+offset*camera.x*2./film.xy;
  return vec4(clip, (D*UNIT*.071-.89)*front, front);
}
`

// Use exactly the same deformation in the sunlight and in the camera.
// Sleeve fixed to the rope, loose selvedge catching an irregular gust.
const motion = /* glsl */ `
vec3 flutter(vec3 p,vec2 uv,float seed){
  float v=uv.y, t=camera.w;
  float pressure=sin(.81*t+p.z*.17)+.56*sin(2.15*t+p.x*.6);
  float rush=t*5.7+p.x*1.65+p.z*.28+seed*5.;
  float wave=sin(5.73*v+uv.x*2.6-rush)+.52*sin(9.76*v-1.34*rush-uv.x*3.9);
  p.x+=(.154+.063*pressure+.026*wave)*v;
  p.y+=(.088+.051*pressure+.048*wave)*v*v;
  p.z+=.078*v*wave+sin(6.*uv.x+seed*26.)*.035*(.26+v);
  return p;
}
`

const sunVertex = /* glsl */ `#version 300 es
${common}
${motion}
layout(location=0) in vec3 position;
layout(location=3) in vec3 param;
out float altitude;
void main(){
  vec3 p=int(param.x)==7?flutter(position,param.yz,fract(param.x)):position;
  altitude=max(0.,p.y+H);
  gl_Position=vec4(shadowUV(p.xz+altitude*vec2(9.,-.7)/5.3)*2.-1.,0.,1.);
}
`
const sunFragment = /* glsl */ `#version 300 es
precision highp float;
in float altitude;
out vec4 color;
void main() { color=vec4(1.,altitude*.25,0.,1.); }
`

const vertex = /* glsl */ `#version 300 es
${common}
${projection}
${motion}
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 albedo;
layout(location=3) in vec3 param;
uniform bool mirror;
out float radiusPx;
out vec3 point;
out vec3 face;
out vec3 pigment;
out vec2 uv;
flat out int material;
flat out int branch;

void main() {
  point = position;
  pigment = albedo;
  face=normal;
  uv=param.yz;
  material=int(param.x);
  branch=mirror?2:gl_InstanceID;
  if(material==7) point=flutter(position,uv,fract(param.x));
  vec3 virtualPoint=point;
  if(mirror) virtualPoint.y=-2.*H-point.y;
  gl_Position=projectPoint(virtualPoint,material>=5,branch==1);
  if(mirror) gl_Position.z=(.57+.023*length(virtualPoint))*gl_Position.w;
  radiusPx=length((gl_Position.xy/gl_Position.w*.5+.5)*film.xy-film.zw);
}
`

const fragment = /* glsl */ `#version 300 es
${common}
in float radiusPx;
in vec3 point;
in vec3 face;
in vec3 pigment;
in vec2 uv;
flat in int material;
flat in int branch;
out vec4 color;
void main() {
  bool pass = material>=5;
  vec2 at=gl_FragCoord.xy-film.zw;
  vec3 ray=eyeRay(at);
  float b=camera.y*length(ray.xy)/length(ray);
  if (snowRay(ray,b)!=pass) discard;
  vec2 local = vec2(dot(point,rightAxis(pass)),branch==2?-2.*H-point.y:point.y);
  if ((dot(local,ray.xy)<0.)!=(branch==1)) discard;
  // A triangle straddling the antipodal ray maps to arcs. Its straight
  // rasterised chord must never run across the middle of the other sky.
  // A secondary image thinner than the pixel footprint must not form
  // solid dark dashes along the critical curve.
  float opacity=1.;
  if(branch==1) {
    float beta=atan(length(local),dot(point,axis(pass)));
    float expected=azimuth(b)-asin(min(.999999,b*UNIT/length(point)));
    float error=abs(2.*PI-beta-expected);
    // Check the inverse against the forward ray to reject chords of a
    // highly curved image. Estimate its pixel coverage from the footprint.
    opacity=(1.-smoothstep(.006,.055,error))*sat(.084/max(.001,length(fwidth(point))));
    if(opacity<.016) discard;
  }
  if (abs(rotateView.x)>.999 && radiusPx-length(at)>1.15 && (branch==1 || dot(point,axis(pass))<-.72*length(point))) discard;
  if (point.y < -H || (flatDoor.w>.01 && doorEdge(gl_FragCoord.xy)>.0)) discard;
  vec3 n=normalize(face);
  vec3 eye=normalize(axis(pass)*camera.y*UNIT*((pass!=REVERSE && camera.z<0.)?-1.:1.)-point);
  vec3 rgb;
  if(pass) {
    vec3 sun=normalize(vec3(-9.,5.3,.7));
    float light=dot(n,sun);
    vec3 sky=vec3(.632,.746,.969);
    vec3 warm=vec3(.99,.97,.864);
    float patina=noiseAt(point.xy*57.+point.z).b;
    if(material==7) {
      n=normalize(cross(dFdx(point),dFdy(point)));
      light=dot(n,sun);
      float hem=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
      float fibres=noiseAt(uv*vec2(89.,144.)).r;
      float weft=sin(uv.y*231.)*sin(uv.x*211.)*.05;
      vec3 cloth=mix(pigment,vec3(.74,.67,.58),.13)*(.831+patina*.132+fibres*.153+weft);
      rgb=cloth*(vec3(.54,.59,.69)+warm*(.273+.22*light+.28*abs(light)));
      float ribs=noiseAt(vec2(uv.x*11.+point.x*2.,uv.y*2.)).g;
      rgb*=.73+.22*smoothstep(.011,.029,hem)+.124*ribs;
      rgb*=.71+.29*smoothstep(.06,.39,uv.y);
      rgb+=vec3(.077,.046,.019)*smoothstep(.64,.996,uv.y)*patina;
      rgb+=.07*sky*pow(1.-abs(dot(n,eye)),2.);
    } else {
      rgb=pigment*(.83+.235*patina)*(sky*(.62+.334*n.y)+warm*max(0.,light)*.625);
      if(material==5) {
        vec3 facet=normalize(cross(dFdx(point),dFdy(point)));
        float lichen=noiseAt(point.xz*67.+point.y*131.).r;
        float crack=noiseAt(point.xz*vec2(51.,7.)+point.y*339.).b;
        float stone=1.-step(.69,pigment.r);
        float shade=.66+.61*max(.0,dot(facet,sun))+.27*lichen-.19*smoothstep(.63,.81,crack);
        rgb*=mix(1.,shade,stone);
        float powder=1.-smoothstep(.006,.036,point.y+H+(.5-patina)*.041);
        rgb=mix(rgb,vec3(.578,.674,.792)*(.78+.22*patina),powder);
      }
    }
  } else {
    vec3 snow=normalize(-point), lamp=normalize(vec3(-2.21,.775,-4.84)-point);
    vec3 up=vec3(0.,1.,0.);
    float h=point.y+H;
    float v=noiseAt(point.xz*116.+point.y*37.).r;
    vec3 base=pigment;
    float shine=.065, gloss=13.;
    if(material==1) {
      // Fibres run along each bamboo culm, continuing past the lashings.
      float fibres=noiseAt(uv*vec2(105.,5.)).r;
      base*=.815+fibres*.273+v*.118;
      shine=.288; gloss=27.;
    }
    if(material==2) {
      float ridge=noiseAt(point.xz*136.+point.y*3.).g;
      base*=.475+ridge*.574+.38*v;
      n=normalize(n+vec3(.26*(ridge-.5),.18*(v-.5),0.));
    }
    if(material==3) {
      if (dot(n,eye)<0.) n=-n;
      shine=.23; gloss=47.;
      base*=.79+.17*v+.08*abs(uv.x);
    }
    if(material==4) {
      float freckle=noiseAt(point.xy*349.+point.z*61.).b;
      base*=.716+.27*uv.y+.17*v-.164*smoothstep(.705,.847,freckle);
      base.g+=.11*smoothstep(.6,.92,uv.y);
      shine=.46; gloss=24.;
    }
    float incidence=sat(dot(n,snow)*.8+.2);
    float warm=sat(dot(n,lamp)*.89+.11);
    float sheen=pow(sat(dot(n,normalize(eye+snow))),gloss);
    float fire=pow(sat(dot(n,normalize(eye+lamp))),gloss);
    float sky=sat(.5+.5*dot(n,up));
    vec3 amber=vec3(1.,.567,.229);
    vec3 white=vec3(.851,.94,1.);
    float falloff=1.22*OPEN*sat(2.4*UNIT/length(point));
    float west=1.22*(1.-smoothstep(-3.5,.9,point.x));
    rgb=base*(vec3(.129,.132,.159)+sky*white*.266 + incidence*white*falloff*.749 + warm*west*amber*.759);
    rgb+=shine*(sheen*white*falloff+fire*amber*west);
    rgb*=.46+.54*smoothstep(-.05,.32,h);
    if (material==1) {
      float cool=pow(1.-abs(dot(n,eye)),2.)*incidence;
      rgb*=.82+.18*smoothstep(.26,.53,h);
      rgb+=white*falloff*(.53*cool+.127*incidence);
    }
    if (material==1) {
      float facing=smoothstep(.0,.86,dot(n,snow));
      float facingMouth=sat(dot(normalize(vec3(-point.x,0.,-point.z)),n));
      rgb+=facing*vec3(.162,.197,.295)*falloff;
      rgb+=sat(facingMouth)*sky*falloff*vec3(.084,.115,.166);
    }
    // The lit rooms also reach the underside of the canopy at the right.
    if (material>=2) {
      vec3 windowDir=normalize(vec3(2.45,.22,-4.67)-point);
      float bounce=.16+.34*sat(dot(n,windowDir));
      rgb+=base*amber*bounce*smoothstep(.35,2.3,point.x);
    }
    if (material==3) {
      rgb+=smoothstep(.22,.89,dot(-n,lamp))*.106*amber;
      rgb+=falloff*vec3(.028,.073,.051)*smoothstep(.08,.83,dot(-n,snow));
      float dew=pow(max(dot(n,normalize(snow+eye)),0.),13.);
      rgb+=falloff*white*(vec3(.141,.232,.211)*incidence+.325*dew);
    }
  }
  if(!pass)rgb*=mix(.695,1.,OPEN);
  if(branch==2) {
    // Reflect the actual chair and tree in the water, before drawing them
    // directly. The ray must hit the paving inside the court.
    vec3 virtualPoint=vec3(point.x,-2.*H-point.y,point.z);
    vec3 cam=axis(false)*camera.y*UNIT*(REVERSE?-1.:1.);
    vec2 q=mix(cam.xz,virtualPoint.xz,-H/virtualPoint.y);
    float pool=wet(q);
    float grainy=noiseAt(q*126.).x;
    opacity=(.106+.59*pool)*(.69+.39*grainy);
    opacity*=1.-smoothstep(1.41,3.95,point.y+H);
    if(opacity<.018 || abs(q.x)>5.04 || abs(q.y)>4.7) discard;
    rgb=mix(rgb,vec3(.132,.128,.124),.41);
  }
  color=vec4(rgb,opacity);
}
`

const weatherVertex = /* glsl */ `#version 300 es
${common}
${projection}
out vec2 drop;
out float alpha;
flat out int snowing;
void main(){
  float i=float(gl_VertexID);
  bool snow=i>=48.;
  snowing=snow?1:0;
  float a=hash(vec2(i,.353)), b=hash(vec2(i,63.1)), c=hash(vec2(i,7.79));
  float t=camera.w;
  vec3 p;
  if(snow){
    float d=4.26+7.*c;
    float phase=a*2.*PI+.062*t+.033*sin(t*1.13+b*20.);
    float y=fract(b-t*(.042+.062*hash(vec2(i,2.))));
    p=vec3(d*cos(phase),mix(-H,6.,y),d*sin(phase));
    alpha=(.42+.432*a)*smoothstep(.0,.037,y)*smoothstep(.0,.15,1.-y);
  } else {
    vec4 drip=drops[min(gl_VertexID,2)];
    vec2 xz=i<3.?drip.xy:vec2((a-.5)*8.99, i<28. ? -4.565 : 4.585);
    float rate=i<3.?drip.z:.176+.324*c;
    float phase=i<3.?drip.w:b;
    float h=1.-(1.-fract(t*rate+phase))/(rate*fall);
    float height=gl_VertexID==1 ? 2.19 : 2.99;
    p=vec3(xz.x,height*(1.-h*h)-H,xz.y);
    alpha=step(0.,h)*(.318+.38*c);
  }
  vec4 v=projectPoint(p,snow,false);
  float dist=length(((snow!=REVERSE) && camera.z<0.?-1.:1.)*axis(snow)*camera.y*UNIT-p);
  float radius=snow?mix(.009,.049,a):.086;
  float size=camera.x*radius/max(.66,dist);
  if(snow) size*=OPEN*mix(.62,.92,smoothstep(-1.8,1.7,REVERSE?-camera.z:camera.z));
  gl_PointSize=clamp(size,1.1,snow?11.:21.);
  drop=vec2(1.,snow?1.:.157);
  gl_Position=v;
  if(alpha<.001)gl_Position=vec4(2.,2.,2.,1.);
}
`

const weatherFragment = /* glsl */ `#version 300 es
${common}
in vec2 drop;
in float alpha;
flat in int snowing;
out vec4 color;
void main(){
  vec2 at=gl_FragCoord.xy-film.zw;
  vec3 ray=eyeRay(at);
  bool pass=snowRay(ray,camera.y*length(ray.xy)/length(ray));
  if(pass!=(snowing==1)) discard;
  float r=length((2.*gl_PointCoord-1.)/drop.yx);
  color=vec4(vec3(1.),alpha*(1.-smoothstep(.18,1.,r)));
}
`

export class Objects {
  private readonly mesh: ReturnType<typeof program>
  private readonly weather: ReturnType<typeof program>
  private readonly sun: ReturnType<typeof program>
  private readonly shadeTexture: WebGLTexture
  readonly shadowBands: Float32Array
  private readonly shadeSurface: WebGLFramebuffer
  private readonly vao: WebGLVertexArrayObject
  private readonly vertices: WebGLBuffer
  private readonly indices: WebGLBuffer
  private readonly land: number
  private readonly count: number

  constructor(private readonly gl: WebGL2RenderingContext, make: typeof program) {
    this.mesh=make(gl,vertex,fragment)
    this.weather=make(gl,weatherVertex,weatherFragment)
    this.sun=make(gl,sunVertex,sunFragment)
    this.shadeTexture=gl.createTexture()!
    this.shadeSurface=gl.createFramebuffer()!
    gl.activeTexture(gl.TEXTURE5)
    gl.bindTexture(gl.TEXTURE_2D,this.shadeTexture)
    // The softest penumbra samples LOD 2.17, interpolating levels 2 and 3.
    gl.texStorage2D(gl.TEXTURE_2D,4,gl.RG8,1024,1024)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,3)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.shadeSurface)
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.shadeTexture,0)
    gl.bindFramebuffer(gl.FRAMEBUFFER,null)
    const data=new Geometry()
    bambooChair(data)
    pomegranate(data)
    this.land=data.indices.length
    this.shadowBands = pennants(data)
    this.count=data.indices.length
    this.vao=gl.createVertexArray()!
    this.vertices=gl.createBuffer()!
    this.indices=gl.createBuffer()!
    gl.bindVertexArray(this.vao)
    gl.bindBuffer(gl.ARRAY_BUFFER,this.vertices)
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data.vertices),gl.STATIC_DRAW)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.indices)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(data.indices),gl.STATIC_DRAW)
    for(let i=0;i<4;i++) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i,3,gl.FLOAT,false,STRIDE*4,12*i)
    }
    gl.bindVertexArray(null)
  }

  castSun(view: Frame,time: number) {
    const gl=this.gl
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.shadeSurface)
    gl.viewport(0,0,1024,1024)
    gl.disable(gl.DEPTH_TEST)
    gl.clear(gl.COLOR_BUFFER_BIT)
    this.sun.prepare(view,time)
    gl.bindVertexArray(this.vao)
    gl.drawElements(gl.TRIANGLES,this.count-this.land,gl.UNSIGNED_INT,this.land*4)
    gl.bindVertexArray(null)
    gl.bindFramebuffer(gl.FRAMEBUFFER,null)
    gl.activeTexture(gl.TEXTURE5)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.viewport(0,0,view.width,view.height)
  }

  draw(view: Frame,time: number) {
    const gl=this.gl
    gl.enable(gl.DEPTH_TEST)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.bindVertexArray(this.vao)
    this.mesh.prepare(view,time)
    const first=view.l>=-view.a ? this.land : 0
    const mirror=this.mesh.uniform('mirror')
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
    if(first===0) {
      gl.uniform1i(mirror,1)
      gl.drawElements(gl.TRIANGLES,this.land,gl.UNSIGNED_INT,0)
    }
    gl.uniform1i(mirror,0)
    gl.drawElementsInstanced(gl.TRIANGLES,(view.open===0?this.land:this.count)-first,gl.UNSIGNED_INT,first*4,first===0&&view.open>.01?2:1)
    gl.bindVertexArray(null)
    gl.depthMask(false)
    this.weather.prepare(view,time)
    gl.drawArrays(gl.POINTS,0,2230)
    gl.depthMask(true)
    gl.disable(gl.BLEND)
  }

  dispose() {
    this.gl.deleteVertexArray(this.vao)
    this.gl.deleteBuffer(this.vertices)
    this.gl.deleteBuffer(this.indices)
    this.sun.dispose()
    this.gl.deleteTexture(this.shadeTexture)
    this.gl.deleteFramebuffer(this.shadeSurface)
    this.mesh.dispose()
    this.weather.dispose()
  }
}
