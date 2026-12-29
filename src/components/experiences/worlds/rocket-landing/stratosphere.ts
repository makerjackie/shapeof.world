// The data atlas is periodic. R is cloud opacity, G is sun exposure and
// B is a high layer of streaks. The orbital view compresses the same fields
// towards a tangent horizon. The steering view sees them nearly vertically.
export const STRATOSPHERE = /* glsl */ `
varying vec2 screen;
uniform sampler2D weather;
uniform vec4 layers;
uniform vec4 lightPath;
uniform vec2 clearing;

vec3 cloudDeck(vec3 water, vec2 uv, float fill, float scale) {
  vec3 field = texture2D(weather,uv).rgb;
  vec3 sheet = texture2D(weather,uv.yx*2.37+vec2(.28,.49)).rgb;
  vec2 shade = texture2D(weather,uv-vec2(.026,.012)*scale).rg;
  float cumulus = clamp(fill*(field.r+.48*sheet.r*(1.-field.r)),0.,1.);
  float light = clamp(mix(sheet.g,field.g,smoothstep(.04,.55,field.r)),.0,1.);
  vec3 shadow = vec3(.23,.33,.45);
  vec3 white = mix(shadow,vec3(.99,.985,.955),light*light*.65+.35*light);
  vec3 result = mix(water*(1.-.48*shade.r*fill),white,cumulus);
  return result + (vec3(.91,.95,1.)-result)*.25*field.b;
}

vec3 limb(vec2 p,float orbital) {
  float x = (p.x-.52)*lightPath.x;
  float horizon = mix(.724,.572,orbital) + x*mix(.085,-.16,orbital)
    + x*x*mix(.041,.133,orbital);
  float y = p.y-horizon;
  float glow = exp(-max(-y,0.)*mix(6.1,37.,orbital));
  float scatter = exp(-max(-y,0.)*mix(3.2,13.8,orbital));
  vec3 sky = mix(vec3(.011,.051,.138), vec3(.004,.009,.016),orbital);
  sky += mix(vec3(.06,.23,.47),vec3(.018,.105,.36),orbital)*scatter;
  sky += mix(vec3(.39,.42,.37),vec3(.024,.29,.48),orbital)*glow;
  sky += mix(vec3(.25,.23,.13),vec3(.23,.33,.15),orbital)*glow*glow*glow;
  sky += vec3(.67,.56,.31)*exp(-abs(y)*mix(56.,250.,orbital));
  if(y<-.004) return sky;
  float down = max(y,0.);
  float secant = 1./(.135+down);
  float travel = lightPath.y*.018;
  vec2 uv = vec2(.52+.224*x*secant,.381+.574*log(down+.091)+travel);
  vec3 water = mix(vec3(.035,.127,.199),vec3(.069,.285,.393),.5+.5*cos(x*7.+y*17.));
  float bank=smoothstep(.12,.91,texture2D(weather,uv*.438).r);
  vec3 earth = cloudDeck(water,uv,.24+.76*bank,.29);
  vec3 nearCloud = texture2D(weather,uv*1.91+.21).rgb;
  earth += (vec3(.89,.934,.976)-earth)*nearCloud.r*nearCloud.g*(.14+.486*bank);
  float fog = exp(-down*mix(6.3,9.9,orbital));
  float dawn = .76+.24*smoothstep(-.3,.46,x);
  vec3 blue = mix(vec3(.43,.699,.913),vec3(.2,.52,.85),orbital);
  earth = earth * mix(vec3(.815,.934,1.),vec3(.663,.825,.987),orbital);
  earth = mix(earth,blue,.13+.75*fog)*dawn;
  earth += vec3(.658,.67,.475)*exp(-down*mix(28.,92.,orbital));
  return mix(sky,earth,smoothstep(-.003,.009,y));
}

vec3 aboveStorm(vec2 p, float dive) {
  vec2 d = (p-clearing)*vec2(lightPath.x,1.);
  vec2 uv = vec2(.419,.45)+d*.28;
  uv.y += .037*dive;
  float skew = max(.19,1.+.441*d.y);
  uv += d*.048/skew;
  vec3 waves = texture2D(weather,uv*1.4+.427).rgb;
  vec3 water = mix(vec3(.039,.146,.204),vec3(.155,.344,.427),.21+.37*waves.r+.25*waves.b);
  water += vec3(.26,.22,.17)*exp(-abs(d.x-.354)*4.3)*waves.g;
  water += (rlNoise2(uv*vec2(417.,1214.))-.5)*.074;
  float gap = length(d*vec2(.62,.95))+.063*waves.b+.033*waves.r;
  float mask = smoothstep(.175,.358,gap);
  vec3 clouds = cloudDeck(water,uv+.21,mask*.78,1.);
  vec3 mid = texture2D(weather,uv.yx*.72+vec2(.631,.327)).rgb;
  vec3 ice = mix(vec3(.34,.488,.607),vec3(.957,.963,.944),mid.g);
  clouds = mix(clouds,ice,mid.r*mask);
  clouds = mix(clouds,vec3(.52,.671,.786),.099+.31*(1.-smoothstep(-.26,.96,p.y)));
  // Higher, closer cirrus remain translucent over the vessel and footprint.
  clouds += (vec3(.853,.887,.894)-clouds)*mid.b*(.032+.32*mask);
  return mix(clouds,clouds*vec3(1.16,.93,.80)+vec3(.049,.011,.0),dive*.84);
}
`
