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
  tex.anisotropy=4
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.magFilter=T.LinearFilter
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.needsUpdate=true
  return tex
}

/** Every casting shares the same grain texture. */
export function casting() {
  const map=samples()
  const done=new WeakSet<T.Material>()
  function finish(root:T.Object3D) {
    root.traverse(o=>{
      if(!(o instanceof T.Mesh)||!(o.material instanceof T.MeshStandardMaterial))return
      const m=o.material
      if(done.has(m)||m.map||m.transparent||!m.vertexColors)return
      done.add(m)
      const mixed=o.geometry.hasAttribute('coating')
      const concrete=mixed?'vCoat.x > .86':String(m.roughness>.86)
      const metal=mixed?'vCoat.y > .65':String(m.metalness>.65)
      const office=o.parent?.name==='Frame and floors'
      const key='cast-finish-'+concrete+metal+office
      const coat=m.onBeforeCompile
      m.customProgramCacheKey=()=>key
      m.onBeforeCompile=(program,renderer)=>{
        program.uniforms.finishGrain={value:map}
        program.vertexShader='varying vec3 vPart;\n'+program.vertexShader
        program.vertexShader=program.vertexShader.replace('#include <project_vertex>',`
          #include <project_vertex>
          vec4 castingPoint=vec4(transformed,1.);
          #ifdef USE_INSTANCING
            castingPoint=instanceMatrix*castingPoint;
          #endif
          vPart=castingPoint.xyz;
        `)
        program.fragmentShader='varying vec3 vPart;\nuniform sampler2D finishGrain;\n'+program.fragmentShader
        program.fragmentShader=program.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          vec2 uvPart=vec2(vPart.x+.584*vPart.z, vPart.y-.733*vPart.z);
          vec4 pore=texture2D(finishGrain,uvPart*1.317);
          vec4 stain=texture2D(finishGrain,uvPart*.127);
          float warmth=stain.r-.5;
          if (${concrete}) {
            float mottled=stain.r*.52+stain.g*.22+pore.r*.14+pore.g*.12;
            float flecks=(1.-pore.a)*.34;
            diffuseColor.rgb *= max(.5, .66+mottled*.62-flecks*.6+.2*(pore.g-.5));
            diffuseColor.rgb *= vec3(1.+warmth*.12,1.,1.-warmth*.15);
          } else if (${metal}) {
            diffuseColor.rgb*=.823+.314*pore.b+.142*(stain.g-.5);
          } else {
            diffuseColor.rgb*=.942+.09*pore.g+.12*warmth;
          }
        `)
        program.fragmentShader=program.fragmentShader.replace('#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          roughnessFactor=clamp(roughnessFactor+.192*(pore.b-.5)+.124*(stain.r-.5),.089,1.);
        `)
        if(office)program.fragmentShader=program.fragmentShader.replace('#include <opaque_fragment>', `
          // Contact in section space follows the frame when the piles settle.
          // The slab edges face the sun. Only the recess behind them darkens.
          float garage=1.-smoothstep(9.5,9.83,vPart.y);
          float back=1.-smoothstep(9.41,10.01,vPart.z);
          float distanceIn = 1.-smoothstep(3.09,9.89,vPart.z);
          float storey = mod(vPart.y-9.76+1.85,3.7)-1.85;
          float soffit = 1.-smoothstep(.12,.60,abs(storey));
          float post = abs(mod(vPart.x+57.9+2.6,5.2)-2.6);
          float contact = 1.-smoothstep(.21,.69,max(post,abs(vPart.z-9.4)));
          float shade = (.89-.23*soffit-.16*distanceIn)*(1.-.39*soffit*contact);
          if(garage>0.) {
            float bay = (vPart.x+56.54)/3.24;
            float spot = floor(bay+.5);
            float empty = vPart.y>3. ? abs(abs(spot-2.)-1.) : abs(spot-2.);
            float deck = min(abs(vPart.y-1.51),abs(vPart.y-5.17));
            vec2 d = vec2(abs(bay-spot)*3.24,abs(vPart.z-6.4))-vec2(.59,1.83);
            float car = (1.-smoothstep(.04,.77,length(max(d,vec2(0.)))))*
                         step(.5,empty)*(1.-smoothstep(.023,.084,deck));
            float fixture = exp(-5.*(bay-spot)*(bay-spot));
            float light = (.61-.38*distanceIn+.09*fixture)*(1.-.82*car);
            shade=mix(shade,light,garage);
          }
          outgoingLight*=mix(vec3(.97),shade*vec3(.91,.975,1.04),back);
          #include <opaque_fragment>
        `)
        // Replace roughness before adding the surface grain.
        if(mixed)coat.call(m,program,renderer)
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
        if(railwayX<-39.6||railwayX>80.)discard;
      `)
    }
  })
}
