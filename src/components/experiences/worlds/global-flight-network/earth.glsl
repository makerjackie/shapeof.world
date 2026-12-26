#version 300 es
precision highp float;
uniform vec2 size;
uniform vec2 centre;
uniform float radius;
uniform float eye;
uniform vec3 east;
uniform vec3 north;
uniform vec3 front;
uniform vec2 origin;
uniform bool flatMap;
uniform vec3 available;
uniform sampler2D blueMarble;
uniform sampler2D blackMarble;
uniform sampler2D weather;
out vec4 colour;
const float pi = 3.141592653589793;

float hash21(vec2 v) {
  vec3 p = fract(v.xyx * vec3(.1031,.11369,.13787));
  p += dot(p,p.yzx+19.19);
  return fract((p.x+p.y)*p.z);
}
float stars(vec2 pixel, float grid, float seed) {
  vec2 area = floor(pixel / grid) + seed;
  vec2 at = .12 + .76 * vec2(hash21(area + .438), hash21(area + 17.3));
  vec2 p = (fract(pixel / grid) - at) * grid;
  float bright = pow(hash21(area), 7.);
  return (.035 + bright*.65) * exp(-dot(p,p) / (.24 + bright * grid * .035));
}
vec3 sky(vec2 pixel, vec2 p) {
  vec3 base = mix(vec3(.005,.013,.032), vec3(.03,.072,.128),
   .84 * exp(-.82 * length(p - vec2(.63,.8))));
  float haze = exp(-abs(.54*p.x + p.y - 1.15)*4.);
  // Hold the apparent star density roughly constant on a Retina display.
  vec2 field = pixel / clamp(sqrt(size.x * size.y / 1690000.), 1., 2.25);
  float point = stars(field, 28.,261.) + stars(field, 65.,57.) + haze * stars(field, 14.,19.);
  return base + vec3(.027,.045,.073)*haze + vec3(.62,.78,1.)*point;
}

// The wrap seam is not a 360-degree derivative. Use the derivative of the
// shortest change in longitude on each screen axis for mip selection.
vec3 sampleEarth(sampler2D surface, vec2 uv) {
  vec2 a=dFdx(uv), b=dFdy(uv);
  a.x -= round(a.x); b.x -= round(b.x);
  return textureGrad(surface, uv, a, b).rgb;
}
float glow(float d, float amount) {
  return exp(-max(d,0.) * amount);
}
void main() {
  vec2 pixel = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  vec2 p = (pixel - centre) / radius * vec2(1.,-1.);
  float d = length(p);
  float f = sqrt(eye*eye-1.);
  float t = f / (eye + sqrt(max(0.,1.-d*d)));
  vec3 local = vec3(p*t, eye - f*t);
  vec3 world = east * local.x + north * local.y + front * local.z;
  vec2 ll = vec2(atan(world.x, world.z), asin(clamp(world.y,-1.,1.)));
  if (flatMap) ll = origin + p;
  vec2 uv = vec2(.5+ll.x/(2.*pi), .5-ll.y/pi);
  vec3 day = sampleEarth(blueMarble, uv);
  vec3 night = sampleEarth(blackMarble, uv);
  float clouds = sampleEarth(weather, uv + vec2(.0014,-.0004)).r * available.z;
  float shadow = sampleEarth(weather, uv + vec2(.0033,-.0012)).r * available.z;
  float paper = (hash21(floor(pixel)) - .5) / 305.;
  vec3 outside = sky(pixel,p);
  vec3 source = normalize(vec3(.54,.73,-.38));
  vec3 normal = normalize(local);
  vec3 v = normalize(vec3(0.,0.,eye)-local);
  float phase = dot(source,normal);
  float facing = max(0., dot(v, normal));
  float ocean = 1. - smoothstep(-.06,.025,day.g-day.b);
  ocean *= available.x;
  float landlight = dot(day,vec3(.28,.62,.10));
  float brightness = smoothstep(-.16,.41,phase);
  float sunlight = max(0.,phase);
  if (flatMap) {
    brightness = .24; sunlight = .07; facing = 1.; phase = 0.;
  }
  vec3 ambient = vec3(.012,.035,.074) + landlight * vec3(.068,.138,.20);
  vec3 soil = mix(vec3(.028,.114,.185) * (1.0 + 2.35*landlight), day * vec3(.78,.84,.94),.56);
  // A narrow glint on the sun-facing seas.
  float glint = pow(max(0.,dot(normal,normalize(source+v))),88.) * ocean;
  vec3 water = vec3(.018,.115,.252) + day * vec3(.13,.58,.46) + vec3(.64,.69,.67)*glint;
  vec3 earth = mix(ambient, mix(soil,water,ocean), available.x*brightness*(.43+.46*sunlight));
  earth *= 1. - .35 * shadow * brightness;
  // City lights and airport marks are separate layers. Only the latter
  // represent nodes in the route data.
  float lit = max(0.,night.r*1.42 + night.g*.58 - night.b*.77 - .045);
  earth += vec3(1.,.61,.27)*pow(lit,1.17)*(.97-.8*brightness)*available.y;
  vec3 white = mix(vec3(.095,.171,.267),vec3(.76,.845,.915),brightness*(.42+.55*sunlight));
  earth = mix(earth,white,clamp(clouds * (.4+.35*brightness),0.,.72));
  if (flatMap) {
    // A faint latitude reference makes the northern turn on the map legible.
    vec2 ticks = abs(fract(ll/(pi/6.)+.5)-.5);
    earth += vec3(.033,.067,.083) * (1.-smoothstep(0.,3./radius,min(ticks.x,ticks.y)));
    float edge = max(abs(p.x)-pi, abs(ll.y)-pi*.5);
    earth = mix(earth, outside*.5, smoothstep(-2./radius,1./radius,edge));
  } else {
    float sunRim = smoothstep(-.7,.92,dot(normalize(p+vec2(.00001)),source.xy));
    float haze = pow(1.-facing,2.5);
    float dusk = exp(-abs(phase-.045)*10.);
    earth += vec3(.93,.44,.19)*dusk*(.18*clouds+.11*haze);
    earth += vec3(.052,.305,.69)*pow(1.-facing,1.72)*(.22+sunRim*.93);
    vec3 corona = vec3(.088,.4,.91) * (.11+.93*sunRim);
    outside += corona * (glow(d-1.,13.)*.24 + glow(d-1.,74.)*.53)
        + vec3(.26,.51,.72)*glow(d-1.,310.)*(.12+.68*sunRim);
    earth += vec3(.64,.84,.99)*glow(1.-d,260.)*sunRim*.64;
    earth = mix(earth,outside,smoothstep(-1./radius,1./radius,d-1.));
  }
  colour = vec4(clamp(earth+paper,0.,1.),1.);
}
