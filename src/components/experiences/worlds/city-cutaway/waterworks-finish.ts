import * as T from 'three'
import { seeded, TAU, texture } from './workshop'

// Every tank, slab and pipe shares the same repeating four-channel random field.
// Sample it in metres, including for geometry baked or instanced by the workshop.
function graining() {
  const rnd=seeded(87931)
  const px=new Uint8Array(256*256*4)
  for (let i=0;i<px.length;i++) px[i]=Math.floor(rnd()*256)
  const map=new T.DataTexture(px,256,256,T.RGBAFormat)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

const position = `
  #include <begin_vertex>
  vec4 waterP = vec4(transformed,1.);
  #ifdef USE_INSTANCING
    waterP = instanceMatrix * waterP;
  #endif
  worksPosition = (modelMatrix * waterP).xyz;
  worksNormal = inverseTransformDirection(normalize(transformedNormal),viewMatrix);
`

const weather = `
  vec3 worldPos = worksPosition;
  vec3 nAbs = abs(normalize(worksNormal));
  float upright = 1.-smoothstep(.49,.75,nAbs.y);
  vec2 wallFace = nAbs.x>nAbs.z ? worldPos.zy : worldPos.xy;
  vec2 face = upright>.49 ? wallFace : worldPos.xz;
  vec4 stain = texture2D(map,face * .0045);
  vec4 fine = texture2D(map,face * .421);
  vec4 wMid = texture2D(map,face * .059);
  vec4 runs = texture2D(map,face * vec2(.072,.0032));
  // Painted equipment is smoother than the cast walls that surround it.
  float concrete = smoothstep(.75,.86,roughness);
  float wet = smoothstep(.47,.76,.63*stain.g+.37*wMid.a) * (1.-upright);
  float drip = upright * smoothstep(.44,.78,.58*runs.g+.26*stain.b+.16*wMid.r);
  float castTone = .73 + .18 * stain.r + .17 * wMid.g + .2 * fine.b;
  float factoryFloor = worldPos.z < -7.368
      ? (worldPos.x < -74.71 ? 5.241 : -2.831)
      : (worldPos.x < -76.95 ? 1.323 : -2.831);
  float base = 1.-smoothstep(-.03,.68,worldPos.y-factoryFloor+.13*(wMid.g-.5));
  float weathering = 1.-.12*wet-.22*drip-.31*base*upright;
  vec2 panel = face / vec2(2.438,1.219) + vec2(.135,.279);
  vec2 aa = clamp(fwidth(panel),.0003,.14);
  vec2 cell = abs(fract(panel)-.5);
  vec2 edge = smoothstep(vec2(.495)-aa*.32,vec2(.501)+aa*.63,cell);
  float detail = 1.-smoothstep(.01,.093,max(aa.x,aa.y));
  float joint = max(edge.x,edge.y)*detail;
  float fixing = length((cell-vec2(.368,.341))*vec2(2.438,1.219));
  float pit = (1.-smoothstep(.009,.024+aa.y,fixing))*detail;
  float form = 1.-upright*smoothstep(-99.04,-98.72,worldPos.x)*(.24*joint+.56*pit);
  vec3 finish = mix(vec3(.91,.934,.956),vec3(1.),wMid.r);
  diffuseColor.rgb *= mix(vec3(.95 + .09*fine.r - .052*drip),
                          finish * castTone * form * weathering,concrete);
`

const declarations = 'varying vec3 worksPosition, worksNormal;\n'

/** The static service buildings share materials within each batch. The scene's
 * usual disposeTree also owns the shared procedural data texture. */
export function ageConcrete(parent:T.Group) {
  const map=graining()
  parent.traverse(o=>{
    if (!(o instanceof T.Mesh) || !(o.material instanceof T.MeshStandardMaterial)) return
    if (!/ \/ (wall|paint|steel)$/.test(o.name) && o.name!=='Rocky inlet') return
    const m:T.MeshStandardMaterial=o.material
    m.map=map
    m.customProgramCacheKey=()=>'waterworks-weather-v1'
    m.onBeforeCompile=shader=>{
      shader.vertexShader=declarations+shader.vertexShader.replace('#include <begin_vertex>',position)
      shader.fragmentShader=declarations+shader.fragmentShader
        .replace('#include <map_fragment>',weather)
        .replace('#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          roughnessFactor = clamp(roughnessFactor*(.88+.21*wMid.b)-wet*.31*concrete,.135,.985);
        `)
        .replace('#include <normal_fragment_maps>',`
          #include <normal_fragment_maps>
          vec3 pitted = (fine.rgb-.5)*.142+(wMid.rgb-.5)*.084;
          normal = normalize(normal + mat3(viewMatrix)*pitted*(.19+.81*concrete));
        `)
    }
  })
}

// Each crown has four tilted foliage sprays and an oblique cap. The alpha
// cut-outs break the silhouette without tessellating individual leaves.
export function grove(n:number) {
  const random=seeded(9213)
  const map=texture(256,256,g=>{
    for(let i=0;i<39;i++) {
      const angle=i*2.4, reach=98*Math.sqrt(random())
      const x=128+Math.sin(angle)*reach, y=123+Math.cos(angle)*reach
      const v=(1-y/272)*.55+.34+random()*.33
      g.fillStyle='rgba(39,66,41,.8)'
      g.beginPath()
      g.ellipse(x,y+3,17+random()*9,18,angle,0,TAU)
      g.fill()
      for(let j=0;j<64;j++) {
        const a=random()*TAU,r=8+random()*27,t=v*(.57+random()*.61)
        const u=x+r*Math.sin(a),b=y+r*Math.cos(a)
        if (u<6 || u>250 || b<7 || b>249) continue
        g.fillStyle='rgb('+Math.round(159*t)+','+Math.round(206*t)+','+Math.round(148*t)+')'
        g.beginPath()
        g.ellipse(u,b,2.7+random()*3.5,3.6+random()*5,a,0,TAU)
        g.fill()
      }
    }
  })
  const coordinates:number[]=[],uv:number[]=[],index:number[]=[]
  for(let i=0;i<5;i++) {
    const a=i*2.4,r=Math.sin(a),c=Math.cos(a)
    const tilt=i===4?1.34:.32+.17*i
    for(const side of [-1,1]) for(const end of [-1,1]) {
      const spread=side*Math.sin(tilt)
      coordinates.push(end*c+spread*r,side*Math.cos(tilt)+(i===4?.33:0),-end*r+spread*c)
      uv.push((end+1)/2,(side+1)/2)
    }
    const j=i*4
    index.push(j,j+1,j+2,j+2,j+1,j+3)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(coordinates,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(index)
  return new T.InstancedMesh(geometry,new T.MeshBasicMaterial({
    map,side:T.DoubleSide,alphaTest:.29,alphaToCoverage:true,
  }),n)
}
