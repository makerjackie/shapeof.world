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
  float capillary(vec2 p, float t) {
    float a=wetNoise(p + vec2(.18*t,-.41*t));
    vec2 q=vec2(dot(p,vec2(.88,.476)),dot(p,vec2(-.476,.88)));
    float b=wetNoise(q*2.43 + vec2(1.17*t,a));
    float c=wetNoise(p*5.38 + vec2(a,b-.85*t));
    return a*.52+b*.30+c*.18;
  }
`
