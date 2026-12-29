uniform sampler2D galaxy, noiseMap;
uniform vec3 moonLight;
uniform float moonRadius, sunRadius;
out vec4 fragment;

// Keep atmospheric structure in the observer's frame, separate from the
// rotating, equatorial Milky Way. The tiny dither is fixed to the sensor.
float noise(vec2 p) { return texture(noiseMap, p / 256.).r - .5; }
float grain(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z) - .5;
}
vec3 background(vec3 p, float z, float h) {
  vec3 raw = refractRay(p, h, -lift(h));
  vec3 icrs = spin(raw, -turn.y) * sky;
  // SVS 4851: north up, RA = 0 at centre and increasing to the left.
  vec2 uv = vec2(.5 - atan(icrs.y, icrs.x) / (2.*PI), .5 - asin(clamp(icrs.z,-1.,1.)) / PI);
  // The map has already been low-pass filtered along parallels in
  // angular units. Do not stretch the mip footprint along meridians.
  float texels = float(textureSize(galaxy,0).x)/(2.*PI*lens.z);
  vec3 density = textureLod(galaxy, uv, max(0.,log2(texels))).rgb;
  // Resolve a little of the grain of dense fields, attached to the
  // celestial sphere so that it moves with the dust lanes.
  float fleck = noise(uv * vec2(5120.,2560.)) + .57 * noise(uv * vec2(10752.,5376.));
  // Longitude converges at the poles. Switch to a tangent-plane
  // sample here to avoid radiating streaks in the polar Milky Way.
  float cap = smoothstep(.70,.92,abs(icrs.z));
  if (cap>0.) fleck = mix(fleck,noise(icrs.xy*820.)+.57*noise(icrs.xy*1712.),cap);
  vec3 band = mix(vec3(dot(density,vec3(.26,.61,.13))), density, .80) * (1. + .17 * fleck);
  float contrast = 1. - .81 * fade;
  float transmission = smoothstep(0.,.19,z) * (.81 + .19 * z);
  return band * vec3(.65,.618,.59) * transmission * contrast;
}
vec3 disk(vec3 p, vec3 skyLight) {
  vec3 r = (p - moon) / moonRadius;
  float d = length(r);
  if (d > 2.) return skyLight;
  float w = max(fwidth(d), .008);
  vec3 normal = normalize(r - moon * sqrt(sat(1. - d*d)));
  float incidence = dot(normal, moonLight);
  float lit = smoothstep(-w*.52,w*.52,incidence);
  vec3 ivory = mix(vec3(1.,.68,.34), vec3(1.,.97,.86), smoothstep(.02,.38,moon.z));
  vec3 face = ivory * (.87 + .34 * sqrt(max(0.,incidence)));
  // The scattered light in front of the limb is also in front of the
  // unlit part of the Moon. Only a slight earthshine is visible there.
  vec3 shadow = skyLight + vec3(.045,.044,.048) * (1. - moonGlow) * (1. - smoothstep(-16.,-4.,sunAlt));
  return mix(skyLight, mix(shadow,face,lit), (1.-smoothstep(1.-w*.5,1.+w*.5,d)) * (1. - stack));
}
// A high, wind-sheared layer at dusk. Its fine fibres compress toward
// the horizon in the same projection as the mountains.
vec3 cirrus(vec2 plane, float z, float toward, float band) {
  vec2 flow = mat2(.94,-.34,.34,.94) * plane;
  vec2 uv = flow * vec2(.68,5.8);
  uv.y += 1.5*noise(flow*.82) + .35*noise(flow*2.46) + 1.06 * band;
  float sheets = noise(uv*.62) + .56*noise(uv*1.42) + .34*noise(uv*3.1);
  sheets += .26*noise(uv*6.9) + .18*noise(uv*14.2) + .11*noise(uv*31.);
  float mist = smoothstep(.03,.6,sheets + band*.27);
  float high = smoothstep(.03,.15,z) * (1.-smoothstep(.18,.49,z));
  vec3 shade = mix(vec3(-.07,-.067,-.043),vec3(.22,.115,.072),toward);
  return shade * mist * high * (.55 + .45*smoothstep(-10.,-4.,sunAlt));
}
void main() {
  vec3 p = ray(gl_FragCoord.xy);
  float z = max(0., p.z), h = degrees(asin(min(1.,z)));
  float twilight = smoothstep(-18., -3., sunAlt) * (1. - stack);
  float day = smoothstep(-6., 7., sunAlt) * (1. - stack);
  float sunward = max(0., .5+.5*dot(p,sun));
  float toward = sq(sq(sunward));
  float edge = exp(-z*8.);
  float low = exp(-z*2.85);
  float ground = exp(-z*20.);
  float md = length(p - moon), sd = length(p - sun);
  float lunar = moonGlow * (1.-stack);

  vec2 airglow = p.xy * 3.8 + z * vec2(-9.,13.);
  float band = noise(airglow) + .52 * noise(airglow*2.7) + .27*noise(airglow*6.8);
  vec2 v = p.xy / (.073 + z);
  float wind = noise(v*.71)*.67 + noise(v*2.6)*.28 + noise(v*6.3)*.16 + noise(v*19.)*.095;
  float veil = smoothstep(.035,.48,wind + band*.12) * (1.-smoothstep(.06,.62,z));
  vec3 dark = vec3(.035,.046,.080) + vec3(.111,.152,.186) * low;
  dark += vec3(.371,.191,.079) * edge + vec3(.068,.035,.018) * ground;
  dark += vec3(.043,.046,.062) * (band*.45 + wind*.47) * (.36 + low);
  dark += vec3(.013,.031,.015) * exp(-sq((z-.16-.037*band)/.093));
  dark += vec3(.032,.023,.022)*veil;
  float darkness = 1. - (1. - stack) * smoothstep(-18.,-12.,sunAlt);
  vec3 light = dark + background(p,z,h) * galaxyGain * darkness * (1. - .86 * lunar) * (1. - veil*.25);

  // Scattered moonlight affects the sky well beyond the limb.
  light += vec3(.18,.238,.308) * lunar * (.56 + .72*edge + 1.4 * exp(-md*3.7));
  vec3 dusk = mix(vec3(.067,.119,.263),vec3(.31,.47,.66),day);
  dusk += vec3(.205,.20,.206) * exp(-1.75*z);
  dusk += vec3(.305,.103,.054) * exp(-sq((z-.12)/.145)) * (.32 + .68*toward);
  dusk += vec3(.49,.31,.10) * exp(-z*5.5) * (.25 + .75*toward);
  dusk += vec3(.41,.235,.03) * toward * exp(-z*3.3);
  dusk += vec3(.055,.029,.032) * (wind+.24*band);
  dusk += mix(vec3(-.083,-.092,-.135),vec3(.12,.035,.009),toward) * veil;
  if (twilight > .001) dusk += cirrus(v,z,toward,band);
  light = mix(light,dusk,twilight);
  // Rayleigh blue deepens toward the zenith. Cirrus picks up forward
  // scattered light, confined to the layer above the mountains.
  vec3 noon = vec3(.119,.351,.667) + vec3(.56,.436,.265)*exp(-z*2.4)
    + vec3(.19,.095,.03)*exp(-z*11.) + .124*toward;
  if (day > .001) noon += (.074+.098*toward)*veil + .82*cirrus(v,z, .66+.34*toward,band)
    + .025*band + .057*wind;
  light = mix(light,noon,day);
  if (city > 0.) {
    float u = gl_FragCoord.x/size.x+.038*(band+wind)*(.28+z);
    float spread = .009 + .038 * z;
    float glow = textureLod(districts,vec2(u,.5),0.).g * .40;
    glow += .30 * (textureLod(districts,vec2(u-spread,.5),0.).g + textureLod(districts,vec2(u+spread,.5),0.).g);
    vec3 urban = vec3(.172,.157,.184) + vec3(.46,.297,.147)*exp(-z*2.36)
      + vec3(.32,.21,.09)*exp(-z*6.5) + vec3(.104,.082,.065)*(wind+.36*band) + .108*veil;
    light = mix(light,urban,city*glow*(1.-day)*(.99-.72*twilight));
  }
  light += (1.-stack) * vec3(1.,.87,.57) * (.10 * exp(-md*24.) + .46 * exp(-md*122.))
    * pow(sat(moonGlow*8.),.23);
  light += day * vec3(1.,.8,.47) * (.26 * exp(-sd*4.1) + .54 * exp(-sd*22.) + .67*exp(-sd*95.) + 1. - smoothstep(sunRadius, sunRadius+.001, sd));
  light = disk(p, light);
  vec2 q = (gl_FragCoord.xy / size - .5);
  light *= 1. - .46*dot(q,q);
  light += (.013 + veil*.008) * grain(gl_FragCoord.xy);
  fragment = vec4(light,1.);
}
