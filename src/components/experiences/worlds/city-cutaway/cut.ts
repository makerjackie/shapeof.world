import * as T from 'three'
import { build, group, seeded } from './workshop'
import { smooth } from './model'
import { LIFT } from './street'

function soil(width:number, height:number, length:number) {
  const mat=new T.ShaderMaterial({
    uniforms:T.UniformsUtils.clone(T.UniformsLib.fog), fog:true,
    vertexShader:`
      varying vec3 v;
      varying vec3 n;
      #include <fog_pars_vertex>
      void main(){
        v=position; n=normal;
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader:`
      varying vec3 v;
      varying vec3 n;
      #include <fog_pars_fragment>
      float h(vec2 v){vec3 q=fract(v.xyx*vec3(.1049,.1091,.119));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
      float grain(vec2 p){
        vec2 k=floor(p), f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(h(k),h(k+vec2(1.,0.)),f.x),mix(h(k+vec2(0.,1.)),h(k+1.),f.x),f.y);
      }
      void main(){
        vec2 p = abs(n.x)>.5 ? v.zy : abs(n.y)>.5 ? v.xz : v.xy;
        float seams = .58*grain(p*vec2(.22,.82))+.3*grain(p*2.54)+.12*grain(p*6.);
        float y = p.y + .38*sin(p.x*.19)+.49*seams;
        float fine = grain(p*57.);
        float stone = smoothstep(.63,.78,grain(p*8.9+.8*fine));
        vec3 s = mix(vec3(.036,.046,.054),vec3(.154,.092,.056),.26+.55*seams+.18*cos(y*3.93));
        s = mix(s,vec3(.035,.064,.07),smoothstep(.43,.59,grain(vec2(y*1.4,p.x*.035)))*.52);
        s *= .52+.41*fine+.32*grain(p*22.)+.47*stone;
        s *= .84+.18*n.z;
        gl_FragColor=vec4(s,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  })
  return new T.Mesh(new T.BoxGeometry(width,height,length),mat)
}

/** The front face retracts under the slice. The exploded space above the rail
 * box scales with the street. Utility runs stay continuous during this move. */
export function makeCut(scene:T.Scene) {
  const section = group(scene,'Section through Tidewater Bay')
  const bunker = group(section,'Station and foundations')
  const basement = soil(120,8.82,37.81)
  basement.position.set(0,-11.2,-20.1)
  bunker.add(basement)
  const footing = soil(120,1.57,49)
  footing.position.set(0,-15.14,-14.5)
  bunker.add(footing)
  const closed = soil(120,14.98,11.58)
  closed.position.set(0,-8.461,4.302)
  section.add(closed)
  const gallery = group(section,'Exploded utility galleries')
  const soilWall = soil(120,15.51,37.64)
  soilWall.position.set(0,.851,-20.18)
  gallery.add(soilWall)
  const rand = seeded(951)
  build(gallery,'Retaining wall and maintenance walkways',c=>{
    c.box(0,.781,-1.121,119.97,15.452,.553,0x262e35,'wall')
    for(let i=0;i<30;i++){
      const x=-58+i*4
      for(let j=0;j<5;j++){
        const y=-5.35+j*3.07
        c.box(x,y,-.723,3.946,3.019,.18,rand()>.4?0x384653:0x404b56,'wall')
        for(const a of [-1.51,1.51])for(const b of [-1.12,1.12])c.rod([x+a,y+b,-.634],[x+a,y+b,-.586],.05,0x222e38,'black',6)
      }
    }
    for(const y of [-6.743,-1.4,4.32]){
      // Leave a vertical well for the pump columns and impellers.
      const end=y===-1.4?52.69:60
      const mid=(end-60)*.5
      c.box(mid,y,3.553,end+60,.245,9.99,0x495965,'wall')
      c.box(mid,y-.104,8.606,end+60,.131,.16,0x283945,'steel')
      c.box(mid,y+.101,8.586,end+60,.047,.116,0xad9676)
      for(let i=-55;i<end;i+=10) {
        c.box(i,y-.03,8.65,.23,.269,.1,0x8896a1,'steel')
        c.box(i,y+.48,2.841,1.46,.9,1.079,0x233848,'black')
        c.box(i,y+.501,3.389,1.359,.748,.037,0x496174)
        c.box(i-.458,y+.746,3.42,.28,.08,.031,0x76e2c0,'light')
        c.box(i,y-.192,5.22,2.648,.08,.43,0x96e4fa,'light')
      }
    }
    for(let x=-59;x<60;x+=7.06){
      c.box(x,.72,2.812,.39,15.16,.51,0x566877,'steel')
      c.box(x,.72,3.101,.6,15.12,.067,0x425263,'paint')
      for(const y of [-6.275,-.968,4.842,7.7]) {
        c.box(x,y,2.996,.7,.239,.998,0x678093,'steel')
        c.rod([x,y,3.3],[x,y+.825,4.45],.067,0x7e8f92,'steel',8)
      }
    }
    for(const y of [-6.18,-.883,4.846]) {
      // Narrow service passage runs behind, not through, the pipes.
      c.rail(-59.8,59.8,y-.421,1.715,0xd18b39)
      for(let i=-58;i<58;i+=4)c.box(i,y-.365,1.078,2.702,.029,.132,0xe5ab49)
    }
    for(let x=-57;x<60;x+=13.8) {
      c.box(x,8.32,4,.43,.41,10,0x425460,'steel')
      c.box(x,8.207,7.55,2.182,.117,.196,0xffdc9c,'light')
      c.box(x,7.864,-.42,3.46,.294,.24,0x293b4b)
      for(let i=-1;i<2;i++) c.box(x+i*.94,7.93,-.272,.613,.071,.041,0xa8babb,'light')
    }
  })
  build(bunker, 'Stratified concrete and steel cross cut', c => {
    c.box(0,-14.431,4.5,120,.38,11.07,0x373e43,'wall')
    c.box(0,-14.158,8.9,120,.378,.86,0x434e58,'wall')
    c.box(0,-15.791,-14.51,120.12,.354,49.092,0x1b2b37,'black')
    c.box(0,-15.516,10.032,120.05,.036,.121,0xcc9e66,'steel')
    for(let i=-57;i<60;i+=6){
      c.box(i,-14.517,10.061,5.907,.472,.12,0x6c7175,'wall')
      c.box(i,-6.929,8.682,5.897,.427,.128,0x4b5965,'wall')
      for(const x of [-2.53,2.53]) c.rod([i+x,-14.532,10.11],[i+x,-14.532,10.187],.083,0x303943,'steel',6)
    }
    for(let x=-58;x<59;x+=6.11) c.box(x,-10.279,-.96,.61,7.48,1.051,0x384652,'wall')
    c.box(0,-7.075,3.825,119.91,.401,9.612,0x465664,'wall')
  })
  return {
    gallery,bunker,section,
    update(cut:number){
      const retract = smooth(0,.55,cut)
      closed.scale.y=Math.max(.001,1-retract)
      closed.position.y=-15.952+7.49*closed.scale.y
      closed.visible=retract<.999
      const stretch=1-(1-cut)*LIFT/15.51
      gallery.position.y=(stretch-1)*6.904
      gallery.scale.y=stretch
      gallery.visible=bunker.visible=cut>.009
    },
  }
}
