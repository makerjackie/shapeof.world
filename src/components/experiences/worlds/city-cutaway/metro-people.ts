import * as T from 'three'
import { floorY, type Mark } from './metro-kit'
import { TAU, type XYZ } from './workshop'

type Pose = 'waiting' | 'phone' | 'riding' | 'seated' | 'reading'
type Slice = [height:number,width:number,depth:number,lean?:number]
const yAxis=new T.Vector3(0,1,0)
const coats=[0x3e657b,0xb35c43,0x426a67,0x37536b,0xdbc8a4,0x864647,0x96744f,0x293c52,0xbba16a,0x93adb0]
const faces=[0xe2a77f,0xb57453,0xd69264,0xd7a07c]

/** Profiled human silhouettes, with separate limbs and poses. One indexed
 * mesh per space is enough for the passengers, clothing and personal items. */
export class Riders {
  private xyz:number[]=[]
  private rgb:number[]=[]
  private ix:number[]=[]
  private v=new T.Vector3()
  private q=new T.Quaternion()
  private basis=new T.Matrix4()
  private tone=new T.Color()
  constructor(private readonly mobile:boolean){}
  level = floorY
  offset = 0

  private contour(origin:XYZ,rows:Slice[],tint:number,rot?:T.Quaternion,n=this.mobile?5:7) {
    const c=this.tone.setHex(tint)
    for(let i=0;i<rows.length;i++){
      const [h,rx,rz,dz=0]=rows[i]
      const k=this.xyz.length/3
      const light=.62+.43*Math.min(1,(i+1)/(rows.length*.58))
      for(let j=0;j<n;j++){
        const a=j/n*TAU, p=this.v.set(Math.sin(a)*rx,h,Math.cos(a)*rz+dz)
        if(rot)p.applyQuaternion(rot)
        p.x+=origin[0]; p.y+=origin[1]; p.z+=origin[2]
        p.applyMatrix4(this.basis)
        this.xyz.push(p.x,p.y,p.z)
        this.rgb.push(c.r*light,c.g*light,c.b*light)
        if(i>0){
          const u=k+j,v=k+(j+1)%n
          this.ix.push(u-n,v-n,v,u-n,v,u)
        }
      }
    }
  }
  private link(a:XYZ,b:XYZ,start:number,end:number,color:number) {
    const d=this.v.set(b[0]-a[0],b[1]-a[1],b[2]-a[2])
    const l=d.length()
    this.q.setFromUnitVectors(yAxis,d.normalize())
    this.contour(a,[[0,start,start],[l,end,end],[l+end*.49,.002,.002]],color,this.q,start<.039?4:this.mobile?5:6)
  }
  person(x:number,z:number,yaw:number,pose:Pose,style:number,shade:Mark) {
    const seated=pose==='reading'||pose==='seated', reading=pose==='reading'||pose==='phone'
    const tall=pose==='riding'?1:.935+.019*(style%6), slim=style%2?.937:1.029
    this.basis.makeRotationY(yaw).scale(this.v.set(slim,tall,tall)).setPosition(x+this.offset,this.level+.003,z)
    const offset=seated ? .543/tall-.907 : 0
    const hair=style%3===1?0x392722:0x161c22, skin=faces[style%4]
    const coat=coats[style%coats.length], pants=style%4===2?0x536370:0x222d3a
    const shoe=style%3===1?0xd0cfbc:0x2b292c
    const lean=reading?.087:.018
    const shoulder=offset+1.333
    this.contour([0,offset,0],[
      [.829,.197,.139],[.941,.204,.151],[1.093,.171,.122,lean*.44],[1.303,.207,.122,lean],
      [1.366,.189,.104,lean],[1.413,.079,.069,lean],
    ],coat)
    this.link([0,1.276+offset,.11+lean],[0,offset+1.061,.135+lean*.44],.007,.005,0x686254)
    this.link([0,offset+1.379,lean],[0,offset+1.531,lean+.018],.066,.058,skin)
    const chin:XYZ=[0,offset+(reading?1.416:1.449),lean+.024]
    const pitch=reading?.409:.037, turn=style%3===2?.26:style%4===0?-.22:0
    this.q.setFromEuler(new T.Euler(pitch,turn,0,'YXZ'))
    this.contour(chin,[[0,.044,.055,.029],[.054,.071,.08,.019],[.122,.087,.099,.001],[.18,.08,.083],[.22,.038,.054]],skin,this.q,9)
    this.contour(chin,[[style%3===1?-.073:.039,.065,.051,-.086],[.11,.096,.073,-.04],
      [.16,.102,.118,-.004],[.21,.083,.1,-.015],[.244,.023,.029,-.009]],hair,this.q,9)
    const face=(a:number,b:number,c:number):XYZ=>{
      const u=this.v.set(a,b,c).applyEuler(new T.Euler(pitch,turn,0,'YXZ'))
      return [u.x+chin[0],u.y+chin[1],u.z+chin[2]]
    }
    if(!this.mobile){
      this.link(face(0,.117,.093),face(0,.076,.114),.014,.012,skin)
      for (const k of [-1,1]) {
        this.link(face(k*.023,.103,.099),face(k*.049,.102,.087),.004,.004,0x29232a)
        this.link(face(k*.079,.072,0),face(k*.084,.116,0),.019,.012,skin)
      }
    }
    for(const side of [-1,1]){
      const knee:XYZ=seated?[side*.119,.442,.399]:[side*.092,.464,.024+side*.041]
      const ankle:XYZ=seated?[side*.137,.083,.478+side*.042]:[side*.129,.083,side*.067]
      this.link([side*.094,offset+.914,0],knee,.093,.073,pants)
      this.link(knee,ankle,.074,.046,pants)
      this.contour(ankle,[[-.081,.061,.123,.049],[-.043,.059,.136,.057],[.017,.048,.075,.012]],shoe)
      const high=side===1&&pose==='riding'
      const elbow:XYZ=high?[.313,1.424,.128]:reading?[side*.236,offset+1.059,.162]:
        seated?[side*.237,offset+1.044,.114]:[side*.237,1.077,.05]
      const hand:XYZ=high?[.216,1.769,.218]:
        reading?[side*.061,offset+1.175,.356]:seated?[side*.165,offset+.989,.346]:[side*.221,.82,side*.043+.037]
      this.link([side*.157,shoulder,lean],elbow,.079,.061,coat)
      this.link(elbow,hand,.064,.043,coat)
      this.link(hand,[hand[0]-side*.018,hand[1]+(high?.035:reading?.047:-.049),hand[2]+.034],.04,.034,skin)
      if(side===1 && reading){
        this.q.setFromAxisAngle(this.v.set(1,0,0),.587)
        this.contour([0,offset+1.149,.332],[[0,.052,.016],[.147,.052,.016],[.15,.001,.001]],0x233540,this.q,6)
      }
      if(side===-1 && !reading && !seated && style%2) {
        const u=hand[0]-.025
        for(const k of [-1,1])this.link(hand,[u,hand[1]-.149,hand[2]+k*.097],.009,.009,0x57412e)
        this.contour([u,hand[1],hand[2]],[[-.414,.077,.153],[-.139,.057,.136]],0xb78858)
      }
    }
    if (!seated && style%3===0){
      this.contour([0,.928,-.15],[[0,.126,.061],[.09,.151,.091],[.341,.135,.097],[.414,.08,.036]],0x645242)
      for(const k of [-1,1])this.link([k*.103,1.387,-.065],[k*.137,1.162,.122],.021,.019,0x3c3733)
    }
    const off=seated?.49:0
    shade(x+Math.sin(yaw)*off,z+Math.cos(yaw)*off,.425,.32,.88)
    if(!seated)shade(x,z,.558,.526,.37)
  }

  finish(parent:T.Group) {
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3))
    g.setIndex(this.ix)
    g.computeVertexNormals()
    const mesh=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:0x040302}))
    mesh.name='Commuters'
    parent.add(mesh)
  }
}
