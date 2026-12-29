precision highp sampler3D;
uniform sampler2D room,workshop;
uniform sampler3D stone;
uniform float aspect,study,foundry,heat,air,veil;
uniform vec3 forge;
varying vec2 screenPos;

// The air above the casting distorts only distant objects. Use the same
// projection as the model so the plume stays at the shoulder on a phone.
vec3 behind(vec2 st,vec2 crop,float shade){
  vec2 p=(st-forge.xy)*vec2(aspect,1.)*forge.z;
  p.x-=p.y*.13;
  vec2 reach=vec2(.354,.433);
  vec2 d=abs(p+vec2(.015,.311))-reach;
  float dist=length(max(d,vec2(.0)))+min(0.,max(d.x,d.y));
  float up=smoothstep(-.59,.63,p.y);
  float convection=(1.-smoothstep(.2,.69,abs(p.x)))*up*heat;
  vec2 pos=(st-.5)*crop+vec2(.5,.5);
  if(convection>.002){
    vec2 q=(p-vec2(0.,air*.24))*vec2(.187,.094);
    vec2 shimmer=texture(stone,vec3(q,air*.164)).rg-.5;
    shimmer+=.37*(texture(stone,vec3(q*3.71,air*.257)).ba-.5);
    pos+=shimmer*convection*vec2(.016,.009);
  }
  vec3 ground=texture2D(workshop,pos).rgb;
  float off=1.-.79*shade;
  float light=mix(.27,.586,heat)*(1.-.61*(1.-smoothstep(.15,.46,st.y)));
  ground*=light*off*vec3(.81,.872,1.);
  // Restrict lens scatter to the immediate vicinity of the hot surface.
  float curve=-.641-.861*p.x*p.x;
  float halo=exp(-abs(p.y-curve)*18.)*(1.-smoothstep(.195,.406,abs(p.x)));
  float glow=exp(-max(0.,dist)*10.)+.564*halo;
  ground+=vec3(.243,.088,.011)*glow*heat*heat;
  ground+=vec3(.081,.023,.004)*heat*exp(-length(vec2(1.62*p.x,p.y+.24))*2.83);
  return ground;
}
void main(){
  vec2 st=screenPos;
  vec2 crop=min(vec2(1.),vec2(aspect/1.6,1.6/aspect));
  vec2 focus=vec2(mix(.80,.5,crop.x),.50);
  vec2 q=(st-.5)*crop*(1.-.166*study)+focus+vec2(-.038,.074)*study;
  vec3 color=texture2D(room,clamp(q,.001,.999)).rgb;
  float edge=dot(st-.5,st-.5);
  float shade=mix(smoothstep(.65,.93,st.y),1.-smoothstep(.14,.56,st.x),step(.91,aspect));
  color*=1.-.69*edge-.42*shade;
  color*=.88-.25*study;
  if(foundry>.0) color=mix(color,behind(st,crop,shade),foundry);
  gl_FragColor=vec4(color,veil);
}

