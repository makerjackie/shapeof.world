import * as T from 'three'
import { seeded, TAU } from './workshop'

/** A single batch of fallen leaves. Each blade has a raised midrib, swept
 * edges and a short stem. The low tips touch the grate or the pool. */
export function fallen(parent:T.Group) {
  const r=seeded(923)
  const positions:number[]=[], tints:number[]=[], indices:number[]=[]
  const palette=[0x9c572d,0xdda541,0x86432a,0xc5a342,0x879932,0x947225,0xba5429,0x7a8430]
  for(let j=0;j<114;j++){
    const a=r()*TAU, c=Math.cos(a), s=Math.sin(a)
    const size=.096+r()*.121, span=size*(.146+r()*.118)
    const x=(r()-.51)*1.428, z=.283-r()*.585, y=.002+r()*.025
    const bend=(r()-.5)*.026, tip=r()*.027, shade=.78+r()*.4
    const tint=new T.Color(palette[Math.floor(r()*palette.length)])
    const n=positions.length/3
    for(let i=0;i<=9;i++){
      const t=i/9
      const spread=Math.pow(Math.max(.043,Math.sin(t*Math.PI)),.73)*span*(1.25-t*.61)
      const sx=(t-.47)*size
      const h=y+.006*Math.sin(Math.PI*t)+t*t*t*tip
      for(let l=0;l<5;l++){
        const k=[-1,-.042,0,.042,1][l]
        const sz=k*spread*(r()*.09+.96)+bend*t*t
        const d=l===2?.0011:0
        positions.push(x+c*sx+s*sz,h+d+Math.abs(k)*(.008+r()*.006)*spread/span,z-s*sx+c*sz)
        const bright=shade*(l===2?1.95:l===0?.59:l===4?.77:1)*(.8+.24*t)
        tints.push(tint.r*bright,tint.g*bright,tint.b*bright)
        if(i && l) {
          const k=n+5*i+l
          indices.push(k-6,k-1,k,k-6,k,k-5)
        }
      }
    }
    for(const k of [-1,1]) {
      positions.push(x-c*size*.657+.002*k*s,y+.003,z+s*size*.657+.002*k*c)
      tints.push(.31,.176,.039)
    }
    indices.push(n+50,n+51,n+8,n+50,n+8,n+6)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(tints,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  const leaves=new T.Mesh(g,new T.MeshStandardMaterial({
    vertexColors:true,side:T.DoubleSide,roughness:.31,metalness:.013,envMapIntensity:.61,
  }))
  leaves.name='Camphor leaves on the grate'
  parent.add(leaves)
  return leaves
}
