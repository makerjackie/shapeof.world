import * as T from 'three'
import { build, glow, sign, TAU, type Workshop } from './workshop'

const nickel=0xced1cd, indigo=0x273a4b, dark=0x15202b

/** A displaced appliance cutaway, separated from the utility equipment by
 * a tiled niche and a wall. It deliberately uses an enlarged scale. */
export function kitchen(c:Workshop) {
  c.box(21.074,2.965,5.368,4.18,2.948,.113,0x3f4140,'wall')
  for(let i=0;i<10;i++) for(let j=0;j<3;j++){
    c.box(19.205+i*.415,3.41+j*.384,5.436,.407,.374,.027,((i+7*j)%13)?0xbebbb0:0x9eadad,'wall')
  }
  for(const side of [-1,1]){
    c.box(21.071+side*2.05,2.964,6.712,.134,2.891,2.777,0xdfd0b0,'wall')
    c.box(21.071+side*2.051,2.969,8.133,.163,2.926,.055,0x8a7364,'paint')
  }
  c.box(21.085,4.334,6.648,4.091,.117,2.69,0x564b42)
  c.box(21.085,4.228,6.984,3.436,.206,1.553,0x879096,'steel')
  c.box(21.085,4.107,6.836,3.106,.077,.984,dark,'black')
  for(let i=0;i<23;i++)c.box(19.79+.116*i,4.059,6.842,.039,.026,.7,0x748793,'steel')
  c.box(21.1,4.071,7.461,2.79,.064,.079,0xffedbe,'light')
  c.box(21.09,2.295,8.048,3.897,1.42,.041,0x28303b)
  c.box(21.09,2.711,8.086,3.731,.525,.052,0xa6acb0,'steel')
  for(let i=0;i<3;i++){
    const x=19.827+1.265*i
    c.box(x,1.992,8.089,1.234,.764,.061,0x8c5636)
    c.box(x,2.212,8.137,.558,.033,.041,0xe2cfb2,'steel')
    c.box(x,2.037,8.126,1.154,.66,.015,i%2===0?0x975c37:0xb77d4a,'wall')
  }
  for(const x of [20.238,21.93]){
    c.ring(x,2.683,8.126,.17,indigo,'steel')
    c.box(x,2.778,8.161,.018,.094,.013,dark,'black')
    for(let i=0;i<6;i++){
      const angle=TAU*i/6
      const a=Math.cos(angle), b=Math.sin(angle)
      c.box(x+.552*a,3.332,6.83+.552*b,.317,.131,.054,indigo,'steel',0,0,-angle)
      c.box(x+.624*a,3.277,6.83+.624*b,.067,.158,.062,dark,'black')
    }
    c.rod([x,3.263,6.83],[x,3.311,6.83],.338,0x2f333a,'steel',24)
    c.ring(x,3.277,6.83,.405,0xaa8143,'steel','y')
  }
  // Rolled edge, pressed seams, rivets and indexing marks on the meter.
  for(const s of [-1,1]){
    c.box(24.348+.61*s,2.545,7.498,.046,1.208,.09,0x827d68,'steel')
    c.box(24.348,2.75+.566*s,7.57,1.269,.026,.032,0xacaa96,'steel')
    for(const y of [2.235,3.196])c.rod([24.348+s*.553,y,7.568],[24.348+s*.553,y,7.608],.026,indigo,'steel',6)
    const x=24.348+s*.413
    c.rod([x,3.303,6.943],[x,3.521,6.943],.119,0xb57c34,'steel')
    c.rod([x,3.462,6.943],[x,3.573,6.943],.155,0xe2ab50,'steel',6)
    c.bend([[x,3.503,6.943],[x,3.73,6.943],[x+s*.558,3.73,6.943],[x+s*.558,2.607,6.943]],.085,0xe5a531,'paint',.159)
    c.rod([x+s*.558,2.701,6.943],[x+s*.558,2.865,6.943],.112,0xc4944f,'steel',8)
  }
  for(let j=0;j<30;j++){
    const a=TAU*j/30
    c.box(24.249+.149*Math.cos(a),2.372+.149*Math.sin(a),7.657,j%5?.025:.044,.009,.007,indigo,'black',a)
  }
  c.ring(24.249,2.372,7.65,.187,0xbdc2bc,'steel')
  c.rod([24.249,2.372,7.66],[24.249,2.372,7.682],.022,0xc65033)
  c.box(24.348,2.661,7.594,1.106,.043,.024,0x8e7d61,'steel')
}

/** Separate hot cores and translucent sheaths on a ring burner. */
export function burner(main:T.Group,map:T.Texture) {
  const geometry=new T.BufferGeometry()
  const pos:number[]=[],faces:number[]=[]
  for(let i=0;i<46;i++)for(let j=0;j<=5;j++)for(let k=0;k<=7;k++){
    const n=pos.length/3
    pos.push(i/46*TAU,j/5,k/7*TAU)
    if(j && k)faces.push(n-9,n-8,n,n-9,n,n-1)
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geometry.setIndex(faces)
  geometry.boundingSphere=new T.Sphere(new T.Vector3(0,.137,0),.704)
  const flame=new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms:{t:{value:0}},transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    blending:T.NormalBlending,
    vertexShader:`
      varying float h;
      uniform float t;
      void main(){
        float a=position.x;
        h=position.y;
        float flicker=sin(t*25.+13.*a)*.41+sin(21.*a-t*17.)*.59;
        float r=.416+.039*h+.021*h*h*flicker;
        float d=(1.-h)*(.024+.034*sin(h*2.673));
        vec3 p=vec3(r*cos(a)+d*cos(position.z),(.246+.057*flicker)*h,r*sin(a)+d*sin(position.z));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader:`
      varying float h;
      void main(){
        vec3 col=mix(vec3(.01,.066,.68),vec3(.054,.548,1.),smoothstep(.09,.65,h));
        gl_FragColor=vec4(col,(.74+.21*smoothstep(.0,.39,h))*(1.-smoothstep(.39,1.,h)));
        #include <colorspace_fragment>
      }
    `,
  }))
  flame.position.set(21.93,3.296,6.83)
  flame.name='Burner jets'
  main.add(flame)
  const aura=glow(main,map,[21.93,3.427,6.84],1.9,1.06,0x218aff,.53)
  sign(main,[21.139,4.262,8.18],2.52,.389,'用气端     KITCHEN','#39424b','#fff1c9')
  sign(main,[24.368,1.968,7.586],.846,.146,'燃气计量   GAS','#655542','#fff4d1')
  return (t:number,action:number)=>{
    flame.visible=aura.visible=action>.019
    flame.material.uniforms.t.value=t
    flame.scale.y=Math.max(.01,action)
    aura.material.opacity=action*(.39+.084*Math.cos(t*24.))
  }
}
