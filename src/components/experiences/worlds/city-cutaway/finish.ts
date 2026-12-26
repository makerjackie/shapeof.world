import * as T from 'three'
import { seeded } from './workshop'

/** A tile of fine aggregate, mineral staining, lathe streaks and pinholes.
 * Repeated across a casting in metres. No UV atlas is needed when a batch
 * mixes round flanges, sheet metal and rectangular beams. */
function samples(){
  const size=256, r=seeded(587201), bytes=new Uint8Array(size*size*4)
  const fields=[4,8,16,32,64,128].map(n=>{
    const grid=Float32Array.from({length:n*n},()=>r())
    function dot(x:number,y:number){return grid[(y&(n-1))*n+(x&(n-1))]}
    return (x:number,y:number)=>{
      const u=x*n/size, v=y*n/size, i=u|0,j=v|0
      const dx=u-i,dy=v-j,a=dx*dx*(3-2*dx),b=dy*dy*(3-2*dy)
      return (dot(i,j)*(1-a)+dot(i+1,j)*a)*(1-b)+(dot(i,j+1)*(1-a)+dot(i+1,j+1)*a)*b
    }
  })
  for(let y=0;y<size;y++){
    const line=r()
    for(let x=0;x<size;x++){
      const pos=(x+y*size)*4
      const large=fields[0](x,y)*.413+fields[1](x,y)*.292+fields[2](x,y)*.175+fields[3](x,y)*.12
      const fine=fields[4](x,y)*.44+fields[5](x,y)*.27+r()*.29
      bytes[pos]=Math.round(large*255)
      bytes[pos+1]=Math.round(fine*255)
      bytes[pos+2]=Math.round((line*.54+fields[2](x,7*y)*.33+r()*.13)*255)
      bytes[pos+3]=r()>.997?0:255
    }
  }
  const tex=new T.DataTexture(bytes,size,size,T.RGBAFormat)
  tex.name='Cast aggregate and brushed grain'
  tex.generateMipmaps=true
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.magFilter=T.LinearFilter
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.needsUpdate=true
  return tex
}

/** Every material shares the same texture. A second, colder light source in
 * the tunnel is provided by the strip lights on the service walkways. */
export function casting() {
  const map=samples()
  const done=new WeakSet<T.Material>()
  function finish(root:T.Object3D, below=false) {
    root.traverse(o=>{
      if(!(o instanceof T.Mesh)||!(o.material instanceof T.MeshStandardMaterial))return
      const m=o.material
      if(done.has(m)||m.map||m.transparent||!m.vertexColors)return
      done.add(m)
      const concrete=m.roughness>.86,metal=m.metalness>.65
      const key='cast-finish-'+Number(concrete)+Number(metal)+Number(below)
      m.customProgramCacheKey=()=>key
      m.onBeforeCompile=program=>{
        program.uniforms.finishGrain={value:map}
        program.vertexShader='varying vec3 vPart;\nvarying vec3 vSpace;\n'+program.vertexShader
        program.vertexShader=program.vertexShader.replace('#include <project_vertex>',`
          #include <project_vertex>
          vec4 castingPoint=vec4(transformed,1.);
          #ifdef USE_INSTANCING
            castingPoint=instanceMatrix*castingPoint;
          #endif
          vPart=castingPoint.xyz;
          vSpace=(modelMatrix*castingPoint).xyz;
        `)
        program.fragmentShader='varying vec3 vPart;\nvarying vec3 vSpace;\nuniform sampler2D finishGrain;\n'+program.fragmentShader
        program.fragmentShader=program.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          vec2 uvPart=vec2(vPart.x+.584*vPart.z, vPart.y-.733*vPart.z);
          vec4 pore=texture2D(finishGrain,uvPart*1.317);
          vec4 stain=texture2D(finishGrain,uvPart*.127);
          float warmth=stain.r-.5;
          ${concrete?`
            float mottled=stain.r*.52+stain.g*.22+pore.r*.14+pore.g*.12;
            float flecks=(1.-pore.a)*.34;
            diffuseColor.rgb *= max(.275, .42+mottled*1.009-flecks+.47*(pore.g-.5));
            diffuseColor.rgb *= vec3(1.+warmth*.24,1.,1.-warmth*.31);
          `:metal?`
            diffuseColor.rgb*=.823+.314*pore.b+.142*(stain.g-.5);
          `:`
            diffuseColor.rgb*=.942+.09*pore.g+.12*warmth;
          `}
        `)
        program.fragmentShader=program.fragmentShader.replace('#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          roughnessFactor=clamp(roughnessFactor+.192*(pore.b-.5)+.124*(stain.r-.5),.089,1.);
        `)
        if(below)program.fragmentShader=program.fragmentShader.replace('#include <opaque_fragment>',`
          float x=mod(vSpace.x+10.,10.)-5.;
          float y=min(abs(vSpace.y-4.135),min(abs(vSpace.y+1.58),abs(vSpace.y+6.94)));
          float k=1./(1.+x*x*.248+y*y*.583);
          float front=smoothstep(-.93,9.6,vSpace.z);
          vec3 filterLight=mix(vec3(.251,.34,.409),vec3(.846,.945,.991),front);
          outgoingLight=outgoingLight*filterLight+diffuseColor.rgb*vec3(.26,.56,.63)*k;
          #include <opaque_fragment>
        `)
      }
    })
  }
  return {finish,dispose:()=>map.dispose()}
}

/** Trim each passing carriage at both ends of the section. Keeping the test
 * in the program lets the renderer link the same shader before the train
 * enters the shot, including windows and wheels drawn as instances. */
export function trimTrain(line:T.Group) {
  const seen=new Set<T.Material>()
  line.getObjectByName('Electric multiple unit')?.traverse(item=>{
    if(!(item instanceof T.Mesh))return
    const m:T.Material=item.material
    if(seen.has(m))return
    seen.add(m)
    const finish=m.onBeforeCompile
    const key=m.customProgramCacheKey()+'-rail'
    m.customProgramCacheKey=()=>key
    m.onBeforeCompile=(program,renderer)=>{
      finish.call(m,program,renderer)
      program.vertexShader='varying float railwayX;\n'+program.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        vec4 stockPoint = vec4(transformed,1.);
        #ifdef USE_INSTANCING
          stockPoint = instanceMatrix * stockPoint;
        #endif
        railwayX = (modelMatrix*stockPoint).x;
      `)
      program.fragmentShader='varying float railwayX;\n'+program.fragmentShader.replace('#include <clipping_planes_fragment>',`
        if(abs(railwayX)>60.)discard;
      `)
    }
  })
}
