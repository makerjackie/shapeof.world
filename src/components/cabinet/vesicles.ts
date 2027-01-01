import { jewel } from './jewels'

export const vesicles =
  jewel +
  /* glsl */ `
void main(){
  vec3 p=vRaw;
  vec3 N=normalize(vN),V=normalize(cameraPosition-vP);
  vec2 uv=p.xy*.887+p.zy*vec2(.716,.337);
  vec3 w=N*N;
  float grit=dot(w,vec3(grain(p.zy*18.63),grain(p.xz*18.63),grain(p.xy*18.63)));
  float speck=dot(w,vec3(grain(p.zy*4.873),grain(p.xz*4.873),grain(p.xy*4.873)));
  float sand=clouds(uv*2.754);
  float iron=clouds(uv*.47);
  float black=smoothstep(.29,.686,iron+.33*(sand-.61));
  float pit=smoothstep(.589,.787,.411*speck+.306*sand+.283*grit);
  float coat=smoothstep(.419,.738,iron*.728+.354*speck+.13*grit+.49*N.y-.151);
  float away=smoothstep(-.43,.36,2.11*uState-p.x/23.-.66*grit-.47);
  vec3 tint=mix(vec3(.167,.042,.018),vec3(.054,.034,.026),black);
  tint=mix(tint,vec3(.345,.264,.191),coat*(1.-away));
  tint*=(.461+.72*speck+.448*(grit-.5))*(1.-pit*.823);
  float cavity=.089+.911*exp(vWear*1.718);
  tint*=cavity;
  float h=.191*(grit-.5)+.294*(speck-.5)+.284*(sand-.5)-.12*pit;
  vec3 n=normalBump(vP,N,h*vUnit);
  float glass=smoothstep(.721,.911,speck*.67+.32*grit);
  vec3 c=surface(n,V,tint,.699-.46*glass,.064+.62*glass,illumination(N),1.217);
  c*=.416+.584*cavity;
  c+=vec3(.071,.053,.041)*(.469+.68*grit)*cavity*(1.-pit)*(.406+.594*iron);
  if(vKind>720.5) {
    if(uState>.91)discard;
    c=vec3(.438,.29,.174)*(.636+grit*.67);
  }
  gl_FragColor=vec4(grade(c),1.);
}
`
