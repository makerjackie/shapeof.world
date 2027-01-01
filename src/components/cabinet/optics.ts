// The scene on the other side of a specimen. Work in photographic
// coordinates so an angled face can bend a real part of the room.
export const pane = /* glsl */ `
uniform float uBacklight;
uniform vec2 uWall;
vec3 plaster(vec3 c,float x, vec2 uv,float night) {
  // Pan past the edge of the shelf photograph onto the same plaster,
  // including in the view refracted through the triangular prism.
  float seam=mix(1.,.94,smoothstep(.89,1.42,uWall.y));
  float blend=smoothstep(seam-.038,seam+.041,x)*smoothstep(.012,.1,uWall.x);
  vec2 p=uv-vec2(.78,.63);
  float falloff=.43+.57*exp(-dot(p,p)*7.3);
  float pool=smoothstep(.2,.33,uv.y-.24*p.x)*(1.-smoothstep(.823,1.05,uv.y));
  float light=.36+.64*pool;
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))))-.5;
  vec3 wall=mix(vec3(.382,.322,.261),vec3(.153,.195,.264),night)*falloff*light;
  return mix(c,wall+grain*.014,blend);
}
vec3 litWindow(vec3 c,vec2 uv,float night) {
  vec2 p=uv-vec2(.456,.59);
  p.x+=.072*p.y;
  float pool=exp(-5.2*dot(p,p))*smoothstep(.12,.42,uv.y);
  float rail=smoothstep(.0,.048,min(abs(p.x+.073),abs(p.y-.138)));
  vec3 shade=mix(vec3(.414,.55,.762),vec3(.169,.271,.433),night);
  vec3 light=mix(vec3(1.,.771,.619),vec3(1.,.616,.286),night);
  vec2 f=(p+vec2(.147,.066))*vec2(1.16,.9);
  vec3 tint=mix(shade,light,exp(-dot(f,f)*12.))*(.56+.44*rail);
  return mix(c,tint,uBacklight*pool*.91);
}
`

export const transmission =
  pane +
  /* glsl */ `
uniform sampler2D uThrough;
uniform vec4 uScreen;
vec3 behind(vec2 bend) {
  // uScreen.xy is zero during flight or on the shelf. Never sample
  // the current render target, even on the first frame of a pickup.
  if (uScreen.x<1.) return vec3(.14,.116,.086);
  vec2 uv=gl_FragCoord.xy/uScreen.xy+bend;
  vec2 p=(uv-.5)*(1.+uHand*.078)+.5;
  p.x+=uWall.x;
  p.y=1.-uScreen.z-(1.-p.y)*uScreen.w;
  vec3 c=textureLod(uThrough,p,max(2.2,4.38*sqrt(uHand))).rgb;
  c*=1.-uHand*(.36+.34*(1.-smoothstep(.12,.38,uv.y)));
  if(uWall.x>0.) c=plaster(c,p.x,uv,uNight);
  c=litWindow(c,uv,uNight);
  return -log(max(1.-pow(c,vec3(2.062)),vec3(.01)))/1.05;
}
`
