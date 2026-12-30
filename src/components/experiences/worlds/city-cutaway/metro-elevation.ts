import * as T from 'three'
import { Skin } from './architecture-batch'
import { detailWeight, pixelsPerMetre } from './detail'
import { cars, line, portals, railY, spacing } from './metro-kit'
import { smooth } from './model'
import { texture } from './workshop'

/** Elevations of just the repeated pieces on the cut side of the train.
 * Frames and seals share a texture so their total dark area is retained
 * even when each stroke is a fraction of one sample. The sill and seats
 * are never flattened across an open doorway. */
function finish(door: boolean) {
  const w=door ? 96 : 256, h=240
  const map=texture(w,h,g=>{
    const rect=(x:number,y:number,a:number,b:number,r:number,color:string)=>{
      g.fillStyle=color
      g.beginPath()
      g.roundRect(x,y,a,b,r)
      g.fill()
    }
    rect(0,0,w,h,0,door ? '#b3bfbc' : '#ced5cc')
    rect(0,door ? 206 : 204,w,20,0,'#bd2926')
    rect(0,door ? 229 : 226,w,4,0,'#daa14a')
    rect(0,233,w,7,0,'#77868a')
    const x=door ? 12 : 16, y=door ? 34 : 35
    const a=w-2*x, b=door ? 123 : 133
    rect(x,y,a,b,12,'#24323a')
    const tint=g.createLinearGradient(0,y,0,y+b)
    tint.addColorStop(0,'#597079')
    tint.addColorStop(.12,'#c2c7bc')
    tint.addColorStop(.73,'#93a4a2')
    tint.addColorStop(1,'#476770')
    g.fillStyle=tint
    g.beginPath()
    g.roundRect(x+6,y+6,a-12,b-12,7)
    g.fill()
    for(let i=0;i<(door ? 1 : 3);i++){
      const u=door ? 48 : 52+i*68
      rect(u-8,y+39,16,21,7,'#796350')
      rect(u-17,y+60,34,b-73,9,i===1 ? '#c5996a' : '#4d6873')
    }
    if(door){
      rect(0,0,3,h,0,'#35454a')
      rect(w-3,0,3,h,0,'#35454a')
      rect(31,167,34,10,0,'#b14a39')
    }
  })
  map.anisotropy=8
  return new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false})
}

/** A single metal sheet extends to the inside edge of the real hole.
 * Shade the gasket and crimp in that plane. Their footprints then meet in
 * every pixel, even at oblique angles. Each leaf still slides independently. */
export function doorFinish(parts:T.Group, side:number) {
  parts.traverse(part=>{
    if (!(part instanceof T.Mesh)) return
    const mat:T.Material=part.material
    const key=mat.customProgramCacheKey()+'-pocket'
    const coating=mat.onBeforeCompile
    mat.customProgramCacheKey=()=>key
    mat.onBeforeCompile=(p,r)=>{
      coating.call(mat,p,r)
      p.uniforms.leafSide={value:side}
      p.vertexShader='varying vec3 leaf; uniform float leafSide;\n'+p.vertexShader
        .replace('#include <begin_vertex>',`
          #include <begin_vertex>
          float x=position.x-${spacing}*round(position.x/${spacing});
          leaf=vec3(leafSide*(mod(x-.411*leafSide,4.)-2.),position.y-2.497,
            float(abs(abs(position.z)-1.554)<.0001 && abs(normal.z)>.99));
        `)
      p.fragmentShader='varying vec3 leaf;\n'+p.fragmentShader
        .replace('#include <color_fragment>',`
          #include <color_fragment>
          if(leaf.z>.999) {
            vec2 rim=abs(leaf.xy)-vec2(.205,.446);
            float d=length(max(rim,0.))+min(0.,max(rim.x,rim.y))-.101;
            float w=clamp(1.23*fwidth(d),.0025,.042);
            float e=clamp(1.19*fwidth(leaf.x),.0025,.047);
            float trim=smoothstep(-w,w,d);
            float bead=smoothstep(-.016-w,-.016+w,d)-trim;
            vec3 rubber=vec3(.018,.033,.044)+.042*bead;
            vec3 plate=mix(rubber,diffuseColor.rgb,trim);
            plate=mix(plate,vec3(.228,.304,.326),smoothstep(.383-e,.383+e,leaf.x));
            diffuseColor.rgb=mix(vec3(.036,.056,.067),plate,smoothstep(-.377-e,-.377+e,leaf.x));
          }
        `)
    }
  })
}

export function trainElevation(set:T.Group, left:T.Group, right:T.Group, rims:T.Group) {
  const window=finish(false), door=finish(true)
  const panes=new Skin()
  for (const offset of cars) for(const x of [-4,0,4]) panes.front(offset+x,2.289,1.524,2.366,2.211,0xffffff)
  const sides=panes.finish(set,'Window frames / elevation',window)
  sides.renderOrder=-1
  const panels=[-1,1].map(s=>{
    const leaves=new Skin()
    for(const offset of cars)for(const x of portals)
      leaves.front(offset+x+s*.411,2.284,1.593,.82,2.132,0xffffff)
    const leaf=leaves.finish(set,'Sliding doors / elevation',door)
    leaf.renderOrder=1
    return leaf
  })
  const centre=new T.Vector3()
  return (camera:T.PerspectiveCamera,height:number)=>{
    centre.set(set.position.x,railY+2.284,line+1.55)
    const px=pixelsPerMetre(camera,height,centre)
    const facing=camera.matrixWorld.elements[10]
    const fine=1-(1-detailWeight(.046*px))*smooth(.52,.8,facing)
    sides.visible=panels[0].visible=panels[1].visible=fine<1
    window.opacity=door.opacity=1-fine
    panels[0].position.x=left.position.x
    panels[1].position.x=right.position.x
    rims.visible=left.visible=right.visible=fine>0
  }
}
