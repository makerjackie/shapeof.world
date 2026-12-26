import * as T from 'three'
import { clamp, mix, ramp, sectionZ } from './model'
import { studio, type TissueUniforms } from './tissues'

/** A cut slab through the supporting jaw. Its exposed face follows the same
 * inspection plane as the two roots. The outside is rounded like a specimen.
 */
function alveolus(implant: boolean) {
  const geometry = new T.BoxGeometry(2, 2, 2, 89, 84, 26)
  const points = geometry.getAttribute('position')
  for (let i = 0; i < points.count; i++) {
    const a = points.getX(i),
      t = points.getY(i),
      b = points.getZ(i)
    const depth = (1 - b) * 0.5
    const round = 0.78 * ramp(0.89, 1, Math.abs(t)) + 2.32 * ramp(0.51, 1, depth)
    const x = a * (8.58 - round - 1.06 * clamp(-t) - 0.17 * Math.sin(t * 3.63 + depth))
    const z = -depth * (7.18 - ramp(0.78, 1, Math.abs(a)) * 2.17 - 0.63 * ramp(0.82, 1, Math.abs(t)))
    const r = Math.hypot(x, z)
    const crest =
      (implant ? 0.11 : 0.84) + 0.34 * Math.cos(r * 1.18) + 0.88 * ramp(3.8, 7.57, Math.abs(x)) - 1.22 * ramp(6, 8.6, r)
    const y = mix(-16.48 + 1.21 * ramp(0.81, 1, Math.abs(a)) + 0.4 * Math.cos(depth * 4 + a), crest, (t + 1) * 0.5)
    const front = implant ? 0 : sectionZ(x, y, 1)
    points.setXYZ(i, x, y, z + front * (1 - ramp(0.0, 0.57, depth)) - 0.04)
  }
  geometry.computeVertexNormals()
  return geometry
}

export function support(uniforms: TissueUniforms, implant: boolean) {
  const mat = new T.ShaderMaterial({
    uniforms: { ...uniforms, uSeat: { value: 1 } },
    side: T.DoubleSide,
    vertexShader: `
      varying vec3 vPos,vN,vV;
      void main(){
        vN=normal;
        vPos=position;
        vec4 p=modelMatrix*vec4(position,1.);
        vV=cameraPosition-p.xyz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader: `
      varying vec3 vPos,vN,vV;
      uniform sampler2D grain;
      uniform highp sampler3D volume;
      uniform vec3 origin,span;
      uniform float uHover,uPhase,uBone,uBite,uSeat;
      float sat(float x){return clamp(x,0.,1.);}
      ${studio}
      float pore(vec2 uv){
        vec2 cell=floor(uv), sub=fract(uv);
        float first=3.,second=3.;
        for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
          vec2 d=vec2(float(x),float(y));
          vec2 n=texture2D(grain,(cell+d+.5)/256.).rg;
          vec2 vec=d+.16+.68*n-sub;
          float gap=dot(vec,vec);
          if(gap<first){second=first;first=gap;}else{second=min(second,gap);}
        }
        return sqrt(second)-sqrt(first);
      }
      float socket(vec3 p){
        #ifdef FIXTURE
          return length(p.xz)-1.64-.49*smoothstep(-13.,-7.,p.y)+max(0.,-13.75-p.y)*1.73;
        #else
          vec3 uv=(p-origin)/span;
          float d=(texture(volume,uv).x*255.-128.)/56.;
          return max(d,0.)+max(0.,abs(p.x)-6.)+max(0.,-14.32-p.y)+min(d,0.);
        #endif
      }
      void main(){
        vec3 p=vPos,n=normalize(vN),v=normalize(vV);
        vec3 fine=speckle(p,.26),broad=speckle(p,.021);
        float root=socket(p), front=smoothstep(.56,.91,n.z);
        if(root<-.027)discard;
        float r=length(p.xz);
        float crest=-1.37+.28*cos(.82*p.x)+.29*sin(.66*p.z)+.09*broad.x;
        float edge=smoothstep(5.61,7.92,abs(p.x))+.86*(1.-smoothstep(-16.3,-14.48,p.y));
        float cortex=sat(edge+1.-smoothstep(.42,.73,root)+smoothstep(crest-.81,crest-.33,p.y));
        vec2 uv=p.xy+.17*vec2(p.z,-p.z)+broad.xy*.25+.038*fine.xz;
        float f=pore(uv*vec2(1.66,1.22));
        float q=pore(uv*vec2(2.67,2.99)+.37);
        float cavities = smoothstep(.057,.318,f*.66+q*.34+.143*broad.y) * (1.-.91*cortex);
        vec3 base=mix(vec3(.872,.726,.562),vec3(.476,.272,.167),cavities);
        base+=.081*broad.y+.12*fine.x+.065*(1.-smoothstep(.02,.18,f));
        float shadow = sat(.58-.31*cavities-root*.37);
        vec3 bone=lightbox(normalize(n+fine*.23+broad*.12),v,base,.075,1.-.42*shadow);
        vec3 color=highlight(bone,7.);
        float gum=smoothstep(crest-.06,crest+.072,p.y);
        #ifndef FIXTURE
          vec2 dir=normalize(vec2(
            socket(p+vec3(.052,0.,0.))-socket(p-vec3(.052,0.,0.)),
            socket(p+vec3(0.,.052,0.))-socket(p-vec3(0.,.052,0.)))+.0001);
          float fibers=fineLines(57.*(p.y-root*.63)+p.x*4.6+3.*broad.y);
          vec3 ligament=mix(vec3(.567,.237,.163),vec3(.869,.625,.411),sat(.39+.27*fibers+.16*fine.r+.36*abs(dir.y)));
          float band=(1.-smoothstep(.314,.384,root))*front;
          float wave=(mod(uPhase*4.7,20.)+p.y)/1.82;
          float response=exp(-wave*wave);
          ligament+=vec3(.43,.34,.158)*response*uBite;
          color=mix(color,highlight(ligament,6.),band);
        #endif
        vec3 pink=mix(vec3(.633,.288,.246),vec3(.961,.537,.492),smoothstep(crest,crest+2.3,p.y));
        pink+=.071*fine.x+.081*broad.b;
        vec3 gumColor=lightbox(normalize(n+.036*fine+.012*broad),v,pink,.47,.87+.1*front-.29*shadow);
        color=mix(color,highlight(gumColor,8.),gum);
        gl_FragColor=vec4(color,uSeat);
      }`,
    defines: implant ? { FIXTURE: 1 } : {},
  })
  const mesh = new T.Mesh(alveolus(implant), mat)
  mesh.name = 'support'
  mesh.userData.part = 'bone'
  return mesh
}
