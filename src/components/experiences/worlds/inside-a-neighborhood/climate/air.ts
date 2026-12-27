import * as T from 'three'
import { mesh } from '../kit'
import { smooth } from '../model'
import { fanX } from './core'

/** Local outdoor air moves across the rear coil and leaves through the fan.
 * Each short tapered streak changes colour at the fins, independently of the copper loop. */
export function outsideAir(root:T.Group){
  const count=8,n=104,sides=5,positions:number[]=[],colours:number[]=[],indices:number[]=[]
  const cool=new T.Color(0x89def7),warm=new T.Color(0xffbc70),tint=new T.Color()
  for(let i=0;i<count;i++){
    const angle=(i+.25)*Math.PI*2/count,r=i%2?118:161
    const x=fanX+r*Math.cos(angle),y=r*Math.sin(angle)
    const left=i>=2&&i<=5
    const line=new T.CatmullRomCurve3([
      new T.Vector3(left?-522:x,left?y:443,-250),
      new T.Vector3(left?-346:x,left?y:315,-262),
      new T.Vector3(x,y,-212),new T.Vector3(x,y,-96),
      new T.Vector3(x,y,80),new T.Vector3(x,y,236),new T.Vector3(x,y,395),
      new T.Vector3(fanX+1.13*(x-fanX),1.14*y,517),
      new T.Vector3(fanX+1.36*(x-fanX),1.4*y,675),
    ])
    const tube=new T.TubeGeometry(line,n,2.6,sides,false)
    const offset=positions.length/3
    const a=tube.attributes.position
    for(let k=0;k<a.count;k++){
      positions.push(a.getX(k),a.getY(k),a.getZ(k))
      tint.copy(cool).lerp(warm,smooth(a.getZ(k),-178,-84))
      colours.push(tint.r,tint.g,tint.b,0)
    }
    const index=tube.index!
    for(let k=0;k<index.count;k++)indices.push(offset+index.getX(k))
    tube.dispose()
  }
  const geometry=new T.BufferGeometry()
  const rgba=new T.Float32BufferAttribute(colours,4).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',rgba);geometry.setIndex(indices)
  const streaks=mesh(root,geometry,new T.MeshBasicMaterial({
    transparent:true,depthWrite:false,vertexColors:true,blending:T.AdditiveBlending,toneMapped:false,
  }))
  streaks.userData.pass=true
  return (time:number,working:boolean)=>{
    streaks.visible=working
    if(!working)return
    let k=0
    for(let i=0;i<count;i++){
      const phase=(time*(.76+i%3*.065)+i*.413)%1
      for(let j=0;j<=n;j++){
        const u=j/n,dist=(phase+3-u*3)%1
        const opacity=.71*smooth(u,0,.061)*(1-smooth(u,.884,1))*(1-smooth(dist,.026,.53))*smooth(dist,0,.049)
        for(let q=0;q<=sides;q++)rgba.setW(k++,opacity)
      }
    }
    rgba.needsUpdate=true
  }
}
