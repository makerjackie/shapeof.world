// Interpolated, continuous fields in metres, shared by the sheet of water
// on the road and the tidal reach. A small domain warp breaks up straight
// wavefronts. No external lookup textures or framebuffer reads.
export const ripples = `
  float wetHash(vec2 p) {
    vec3 v = fract(p.xyx * vec3(.1031, .11369, .13787));
    v += dot(v, v.yzx + 19.19);
    return fract((v.x + v.y) * v.z);
  }
  float wetNoise(vec2 p) {
    vec2 i = floor(p), a = fract(p);
    a = a*a*(3.-2.*a);
    return mix(mix(wetHash(i),wetHash(i+vec2(1.,0.)),a.x),
               mix(wetHash(i+vec2(0.,1.)),wetHash(i+vec2(1.)),a.x),a.y);
  }
  // One impact per cell. A pair of outward-moving wavefronts, attenuated
  // before the boundary, with the specular edge integrated over a pixel.
  float raindrop(vec2 p, float clock, float pixel) {
    vec2 k=floor(p);
    float r=wetHash(k);
    vec2 q=fract(p)-.5-.33*(vec2(r,wetHash(k+9.61))-.5);
    float age=fract(clock+r*21.71);
    float radius=length(q);
    float a=radius-.36*age;
    float w=.009+.81*pixel;
    float crest=(1.-smoothstep(0.,w,abs(a)))+.54*(1.-smoothstep(0.,w,abs(a+.067)));
    float trough=1.-smoothstep(0.,w,abs(a+.029));
    return (.89*crest-.46*trough)*(.41+.52*abs(q.y)/(radius+.001))
      *smoothstep(.0,.11,age)*(1.-smoothstep(.38,.91,age))
      *min(1.,.021/w)*(1.-smoothstep(.05,.119,pixel));
  }
  float capillary(vec2 p, float t) {
    float a=wetNoise(p + vec2(.18*t,-.41*t));
    vec2 q=vec2(dot(p,vec2(.88,.476)),dot(p,vec2(-.476,.88)));
    float b=wetNoise(q*2.43 + vec2(1.17*t,a));
    float c=wetNoise(p*5.38 + vec2(a,b-.85*t));
    return a*.52+b*.30+c*.18;
  }
`
