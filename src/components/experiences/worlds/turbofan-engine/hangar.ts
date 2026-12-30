import * as T from 'three'
import { shared, type Lighting } from './light'
import { LADDER, TOOLS, TRACK } from './workshop'

const screen = /* glsl */ `
  varying vec2 uvScreen;
  varying vec3 ray;
  uniform mat4 unproject;
  void main(){
    uvScreen = position.xy * .5 + .5;
    vec4 world = unproject * vec4(position.xy,.5,1.);
    ray = world.xyz/world.w - cameraPosition;
    gl_Position=vec4(position.xy,1.,1.);
  }
`
const picture =
	shared +
	/* glsl */ `
  varying vec2 uvScreen;
  varying vec3 ray;
  uniform sampler2D reflection;
  
  vec3 backdrop(vec3 eye,vec3 D,float mip){
    // Box projection follows the actual building as the camera turns.
    vec3 farWall = mix(vec3(-18.,-axisY,-16.),vec3(22.,13.-axisY,16.),step(vec3(0.),D));
    vec3 t=(farWall-eye)/D;
    vec3 dir=normalize(eye+D*min(t.x,min(t.y,t.z))-vec3(2.,2.27-axisY,0.));
    vec3 env=probe(dir,mip);
    // Beyond the apron the hills are deliberately out of focus. Use the
    // door as a mask, so mullions and the sliding panels stay in front.
    if(dir.x>.51 && dir.z>-.05 && env.g>.32){
      float y=dir.y, x=dir.z;
      float horizon=.027+.010*sin(23.*x+.5)+.016*sin(47.*x)+.003*sin(117.*x);
      vec3 sky=mix(vec3(1.88,1.14,.617),vec3(.429,.618,.84),smoothstep(.0,.295,y));
      vec3 hill=mix(vec3(.31,.281,.292),vec3(.73,.592,.46),smoothstep(-.06,.075,y));
      vec3 apron=mix(vec3(.29,.248,.212),vec3(.817,.704,.571),smoothstep(-.12,-.036,y));
      vec3 vista=mix(hill,sky,smoothstep(horizon-.014,horizon+.013,y));
      vista=mix(apron,vista,smoothstep(-.039,-.02,y));
      float beacon=bell((y+.025)/.006)*bell((sin(x*85.+.14))/.33);
      vista+=vec3(1.84,1.13,.55)*beacon;
      env=mix(env,vista,smoothstep(.32,.89,env.g));
    }
    float window=pow(sat(dot(dir,normalize(vec3(1.,.12,.205)))),11.);
    return env*vec3(.64,.62,.59)+vec3(.113,.068,.032)*window;
  }
  float shadowPatch(vec2 p,vec2 extent,float feather){
    vec2 q=max(abs(p)-extent,0.);
    return exp(-dot(q,q)/sq(feather));
  }
  float contact(vec2 p){
    vec2 forks=vec2(p.x,abs(p.y));
    float r=1.-.67*shadowPatch(p-vec2(1.55,0.),vec2(1.69,1.07),.86);
    r*=1.-.75*shadowPatch(forks-vec2(1.86,${TRACK}),vec2(2.1,.087),.22);
    vec2 caster=vec2(abs(p.x-1.8325)-1.8775,abs(p.y)-${TRACK});
    r*=1.-.91*shadowPatch(caster,vec2(.06,.118),.06);
    vec2 stepPoint=p-vec2(${LADDER[0]},${LADDER[2]});
    stepPoint=mat2(-.125,.992,.992,.125)*stepPoint;
    r*=1.-.33*shadowPatch(stepPoint,vec2(.25,.46),.24);
    r*=1.-.88*shadowPatch(abs(stepPoint)-vec2(.317,.57),vec2(.04,.059),.091);
    r*=1.-.91*shadowPatch(p-vec2(${TOOLS[0]},${TOOLS[2]}),vec2(.232,.395),.132);
    return r;
  }
  vec3 floorColor(vec3 p,vec3 D){
    vec2 uv=p.xz;
    float z=length(cameraPosition-p);
    vec3 grainy=noise3(uv*86.);
    vec3 pits=noise3(uv*14.);
    vec3 wide=noise3(uv*1.73);
    vec3 wash=noise3(uv*.58);
    float filmWater=wide.x*.50+wide.y*.12+pits.z*.31+wash.z*.71+grainy.r*.09;
    float wet=smoothstep(.025,.35,filmWater);
    float wear=noise(vec2(uv.x*3.,uv.y*146.))*.25;
    float trail=0., wave=0., glint=0.;
    if(air>.001){
      float x=p.x+.46;
      float path=length(vec2(x,p.z*.92));
      // Converging wavelets in a thin layer of water in front of the intake.
      trail=air*(1.-smoothstep(2.4,6.,path))*(1.-smoothstep(-.75,.55,x));
      float ripple=path*43.+clockTime*13.+wide.x*4.1+pits.x*1.61;
      float curl=p.z*7.+x*2.-clockTime*2.3;
      wave=sin(ripple+1.9*sin(curl+x*5.))*.61+.27*sin(ripple*1.39+curl+pits.y)+.16*sin(ripple*2.49);
      glint=pow(sat(wave+pits.y*.25+.12),3.)*(.6+wide.z);
      wet=max(wet,smoothstep(.15,.42,trail+.16*wide.z));
    }
    float rough=mix(.44+.096*pits.x+wear,.12+.018*wide.y,wet);
    rough=mix(rough,.185+.125*wave,trail*.87);
    float speck=.59*grainy.g+.57*wide.x+.74*wash.y+.29*pits.g;
    vec3 epoxy=vec3(.156,.163,.157)*(1.+.17*speck-.16*wet);
    // Worn bay markings, a few expansion joints, faint wheel scuffs.
    float stripe=abs(uv.y+.017*wide.g+grainy.r*.009+2.244);
    float paint=max(line(stripe,.048),line(uv.y-2.59,.047));
    paint=max(paint,line(uv.x+1.74,.04)*step(abs(uv.y-.165),2.428));
    paint*=.83*smoothstep(-.46,-.21,grainy.b+wide.b*.35+pits.r*.26);
    epoxy=mix(epoxy,vec3(.64,.367,.059),paint);
    float seam=min(abs(mod(p.x+3.6,6.8)-3.4),abs(mod(p.z+2.46,5.9)-2.95));
    epoxy*=1.-.68*line(seam,.0042);
    float rubber=abs(length(uv-vec2(-4.,.4))-3.73);
    epoxy*=1.-(.073+wear)*bell(rubber/.124);
    vec2 track=abs(vec2(p.x-1.8,abs(p.z)-1.42));
    float scuffs=bell((track.y-.061)/.049)*smoothstep(.35,1.8,track.x);
    epoxy*=1.-scuffs*.24*(.63+pits.r+.29*grainy.g);
    float ao=contact(uv);
    float direct=door(p)*sunlight(p,vec3(0.,1.,0.),2.42);
    vec3 light=vec3(.161,.176,.19)*ao+keyColor*direct*sun.y*sqrt(ao);
    vec3 N=normalize(vec3(grainy.r*.012+pits.x*.015,1.,pits.g*.013+wave*trail*.13));
    vec3 R=reflect(D,N);
    float f=pow(1.-sat(-D.y),4.);
    vec3 env=backdrop(p,R,3.65+rough*6.);
    float streak=pow(sat(dot(R,sun)),73.);
    env+=streak*vec3(1.76,.93,.39)*direct;
    vec2 oil=(grainy.xy*.005+pits.xy*.006+wide.xy*.013)*(.26+rough);
    vec2 reflectionUV=uvScreen+oil+vec2(0.,.017*wave*trail);
    float lod=max(0.,rough*8.3+log2(max(1.,z*.19))-.22);
    vec4 fromMirror=textureLod(reflection,reflectionUV,lod);
    vec3 surface=film(epoxy*light);
    vec3 behind=film(env)*(1.-fromMirror.a)+fromMirror.rgb;
    float strength=(.093+f*.79+wet*.23)*(1.-rough*.49);
    vec3 col=mix(surface,behind,clamp(strength,.0,.77));
    col+=trail*vec3(.54,.435,.312)*glint;
    return col+grainy.r*.016;
  }
  void main(){
    vec3 D=normalize(ray);
    vec3 c=vec3(0.);
    if(focus<.999){ if(D.y<-.0001){
      vec3 ground=cameraPosition-D*((axisY+cameraPosition.y)/D.y);
      float farEdge=max(abs(ground.x-2.)/20.,abs(ground.z)/16.);
      if(farEdge<1.)c=floorColor(ground,D);
      if(farEdge>.57)c=mix(c,film(backdrop(cameraPosition,D,1.44)),smoothstep(.57,1.,farEdge));
    }else c=film(backdrop(cameraPosition,D,1.44));
    }
    if(focus>.001){
      vec3 blurred=probe(D,4.1);
      float heat=blade+.45*fire;
      vec3 room=film(blurred*vec3(.093,.087,.08)+vec3(.005,.004,.003));
      room=mix(room,vec3(.095,.048,.029)+room*vec3(.76,.32,.18),heat);
      c=mix(c,room,smoothstep(.025,.965,focus));
    }
    float vignette=dot(uvScreen-.5,uvScreen-.5);
    gl_FragColor=vec4(c*(1.-.48*vignette)*vec3(.94,.94,.96)+grain(),1.);
  }
`

export function hangar(lights: Lighting, reflection: T.Texture) {
	const unproject = new T.Matrix4()
	const material = new T.ShaderMaterial({
		uniforms: { ...lights, unproject: { value: unproject }, reflection: { value: reflection } },
		vertexShader: screen,
		fragmentShader: picture,
		depthWrite: false,
	})
	const plane = new T.Mesh(new T.PlaneGeometry(2, 2), material)
	plane.frustumCulled = false
	// At far depth, draw last among opaque meshes. Depth rejection keeps
	// the expensive floor shader out of pixels hidden by the engine.
	plane.renderOrder = 100
	return { plane, unproject }
}
