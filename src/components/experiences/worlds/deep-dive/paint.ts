import { M } from './materials'
import { TUNNELS } from './model'
import { water } from './water'

export const hullVertex = /* glsl */`
attribute vec3 detail;
varying vec3 p, n, part;
void main() {
  p = position;
  n = normal;
  part = detail;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`

export const hullFragment = water + /* glsl */`
varying vec3 p, n, part;

float edge(float d, float radius) {
  float aa = max(.001, fwidth(d) * .52);
  return (1.-smoothstep(radius-aa, radius+aa, abs(d))) * min(1., radius*1.7/aa);
}
float cutout(vec2 q, vec2 r) {
  vec2 d = abs(q) - r;
  return min(max(d.x, d.y),0.) + length(max(d,vec2(0.)));
}
float circular(vec2 v, vec2 pos, float r) { return length(v-pos)-r; }

// Registration of the painted sweep, panels and fasteners in the boat's own frame.
vec3 paint(inout float rough, inout float metal) {
  float x = p.x, y = p.y, z = abs(p.z);
  vec2 v = p.xy;
  float air = 100.;
  ${TUNNELS.map(([x, y, r]) => `air = min(air,circular(v,vec2(${x},${y}),${r}));`).join('\n  ')}
  float bay = cutout(v-vec2(.06,.632),vec2(.791,.262));
  if (air < 0. || bay < -.01) discard;
  // White chin between the three windows, sweeping into the green cheek panels.
  float upper = 2.235 + .52*smoothstep(-3.08,-1.66,x) + .26*smoothstep(-1.66,1.64,x)
    + .34*smoothstep(1.03,2.18,x-y*.34);
  float cheek = z - .60 - .23*smoothstep(1.4,2.46,y) + .26*(1.-smoothstep(.54,1.24,y));
  float green = min(upper-y, max(cheek,x+2.116));
  vec3 milk = vec3(.862,.843,.788);
  vec3 colour = mix(milk, vec3(.186,.411,.091), smoothstep(-.008,.008,green));
  float deck = min(y-3.856,min(x+3.225,2.68-x));
  colour = mix(colour, vec3(1.,.088,.006), smoothstep(-.005,.005,deck));
  // Pale reflective band on the shoulders.
  if (x > -3.44) colour *= 1. - .155 * edge(y-3.477-.052*smoothstep(1.,3.,x), .055) * smoothstep(-3.44,-2.98,x);
  float aroundBow = x < -1.76 ? .02 + 1.48*atan(z, -x-1.76) : 2.34478 + (x+1.76);
  float seamX = abs(mod(aroundBow+.537,1.14)-.57);
  float seamY = min(min(abs(y-1.86),abs(y-2.963)),min(abs(y-3.863),abs(y-.492)));
  float seam = min(min(seamX,seamY),min(abs(bay),abs(air)));
  float groove = edge(seam,.0046);
  float bevel = edge(seam-.012,.0045);
  // Salt collects in the recess. Local chips on the exposed lip catch the light.
  vec2 plate = vec2(aroundBow,y);
  float crust = random4(plate*73.+4.8).r;
  float granule = random4(plate*249.).b;
  float oxidation = fBm(plate*vec2(6.5,9.1));
  float fillet = exp(-seam*(32.+24.*crust));
  float chips = smoothstep(.48,.75,.52*crust+.48*granule) * edge(seam-.012,.012);
  colour *= 1.-(.25+.55*oxidation)*fillet-.49*groove;
  colour = mix(colour,vec3(.555,.519,.434),.55*chips);
  colour += (bevel+.54*chips)*vec3(.19,.186,.162)*(.42+granule);
  rough += .18*fillet-.28*chips;
  // Twin rows of recessed screws with a narrow polished lip, antialiased at distance.
  vec2 d = vec2(abs(seamX-.026), abs(fract(y*2.9+.2)-.5)/2.9);
  vec2 e = vec2(abs(fract(aroundBow*2.5+.4)-.5)/2.5, abs(seamY-.026));
  float radius = min(length(d),length(e));
  if (abs(n.y)>.91) radius += .05;
  float fastener = edge(radius,.013);
  colour *= 1.-.91*fastener;
  colour += .136 * edge(radius-.009,.0027);
  // Water drains down from fittings and the lower edges of panels. Vary the
  // width, run length and lateral drift of each streak in continuous hull space.
  vec2 runoff = plate*vec2(28.,2.9);
  runoff.x += .37*(smoothNoise(plate*vec2(4.,6.))-.5)+.12*(crust-.5);
  float drops = smoothstep(.52,.88,smoothNoise(runoff)*.68+.32*random4(runoff*vec2(3.,1.15)).b);
  float flow = min(mod(3.863-y+1.05,1.05),mod(2.963-y+1.103,1.103));
  float leak = exp(-abs(seamX-.025)*39.)*exp(-5.*mod(.5-y*2.9-.2,1.)/2.9);
  float streak = exp(-abs(e.x+.002*sin(23.*y))*47.)*exp(-6.*flow);
  float stain = (drops*(.072+.26*exp(-3.8*flow))+.29*leak+.44*streak)*(.51+.75*oxidation);
  colour *= vec3(1.) - vec3(.82,.95,1.13)*stain*max(.0,1.-abs(n.y));
  colour *= .92+.143*oxidation;
  rough += .13*drops + .057*oxidation;
  rough = mix(rough, .24, fastener);
  metal = fastener * .68;
  float slot = min(cutout(vec2(x-.31,y-1.31),vec2(.072,.039)), cutout(vec2(x+.186,y-1.31),vec2(.072,.039)));
  slot = min(slot, cutout(vec2(x-1.412,y-.68),vec2(.23,.037)));
  colour *= mix(.023,1.,smoothstep(.0,.014,slot));
  colour *= .80 + .20*smoothstep(-.001,.019,air);
  return colour;
}

vec3 finishOf(int id, inout float rough, inout float metal) {
  if (id == ${M.fairing}) { rough = .30; return paint(rough,metal); }
  if (id == ${M.enamel}) return vec3(.73,.745,.694);
  if (id == ${M.green}) return vec3(.184,.404,.087);
  if (id == ${M.orange}) return vec3(.98,.144,.018);
  if (id == ${M.rubber}) { rough = .79; return vec3(.013,.014,.015); }
  if (id == ${M.graphite}) { rough = .425; metal = .35; return vec3(.038,.041,.044); }
  if (id == ${M.alloy}) { rough = .36; metal = .63; return vec3(.53,.515,.481); }
  if (id == ${M.steel}) { rough = .25; metal = .89; return vec3(.53,.531,.514); }
  if (id == ${M.chrome}) { rough = .135; metal = .99; return vec3(.83,.816,.793); }
  if (id == ${M.gunmetal}) { rough = .315; metal = .72; return vec3(.178,.166,.157); }
  if (id == ${M.glass}) { rough = .105; return vec3(.006,.009,.012); }
  if (id == ${M.gold}) { rough = .27; metal = .9; return vec3(.73,.411,.09); }
  if (id == ${M.cable}) { rough = .46; return vec3(.071,.083,.087); }
  if (id == ${M.lamp}) { rough = .22; metal = .64; return vec3(.735,.511,.243); }
  if (id == ${M.viewport}) { rough = .092; return vec3(.014,.018,.021); }
  if (id == ${M.bezel}) { rough = .173; metal = .66; return vec3(.13,.128,.115); }
  if (id == ${M.marker}) { rough = .38; return vec3(1.,.039,.006); }
  if (id == ${M.vent}) { rough = .52; metal = .5; return vec3(.073,.073,.069); }
  if (id == ${M.recess}) {
    rough = .44;
    return p.y > 2. ? vec3(.694,.683,.642) : vec3(.136,.352,.067);
  }
  if (id == ${M.red}) return vec3(.698,.022,.004);
  return vec3(.324);
}
float caustics(vec2 q) {
  vec2 current = vec2(uTime*.08,uTime*.049);
  vec2 seed = random4(q*1.02 + current).gb - .5;
  vec2 f = q*1.84 + .56*seed + current;
  float a = fBm(f) - fBm(turn*f * 1.12 - 2.*current);
  float flash = exp(-abs(a)*47.);
  float crossWave = exp(-abs(a+.197)*41.);
  return .723 + .74*flash + .325*crossWave + .34*seed.y;
}

// GGX with Schlick Fresnel and height-correlated masking.
vec3 sheen(vec3 N, vec3 V, vec3 L, vec3 F, float rough) {
  vec3 H = normalize(V+L);
  float nl = saturate1(dot(N,L)), nv = max(dot(N,V),.001);
  float nh = saturate1(dot(N,H));
  float a = max(.025,rough*rough);
  float denom = 1.+(a*a-1.)*nh*nh;
  float D = a*a / (PI*denom*denom);
  float G = .5 / (nl*mix(nv,1.,a)+nv*mix(nl,1.,a)+.0001);
  vec3 fresnel = mix(F,vec3(1.),pow(1.-saturate1(dot(V,H)),5.));
  return fresnel * min(6.,D*G*nl);
}

void main() {
  int id = int(floor(part.x+.5));
  float sky = .13+.87*part.y/63., sun = part.z/31.;
  float rough = .33, metal = 0.;
  vec3 colour = finishOf(id,rough,metal);
  vec3 view = cameraPosition - p;
  float distanceToEye = length(view);
  vec3 V = view / distanceToEye;
  vec2 uv = p.xy + p.zy * vec2(.83,.19);
  vec3 grain = random4(uv*338.).xyz - .5;
  float dirt = smoothNoise(uv*8.8) - .5;
  float mottling = smoothNoise(uv*36.)-.5;
  float wear = smoothNoise(uv*vec2(49.,3.4))-.5;
  rough = max(.072, rough + .091*grain.x + .102*mottling + .065*dirt);
  colour *= 1.+grain.y*.125 + dirt*.07 + mottling*.066 + wear*.044;
  vec3 N = normalize(n + grain * (.016 + .058*rough));
  vec3 R = reflect(-V,N);
  float facing = saturate1(dot(N,V));
  vec3 spec = mix(vec3(.032),colour,metal);
  vec3 diffuse = colour * (1.-metal);
  vec3 day = uDay*exp(-kd*max(0.,4.13-p.y))*vec3(1.33,1.074,1.08);
  float height = .5+.5*N.y;
  vec3 cloud = vec3(.674,.993,1.14);
  vec3 ref = mix(vec3(.022,.068,.089),cloud*1.32,smoothstep(-.38,.85,R.y));
  vec2 waterUv = R.xz*vec2(6.2,15.3)+p.xz*.39+vec2(uTime*.087,0.);
  float surfacePatch = fBm(waterUv);
  ref += vec3(2.22,2.01,1.75)*smoothstep(.32,.87,R.y)*smoothstep(.26,.76,surfacePatch);
  ref += vec3(.93,.978,.961) * exp(-abs(R.y-.344)*32.)*(1.-rough);
  float fresnel = pow(1.-facing,5.) * (1.-rough);
  vec3 reflected = ref*mix(spec,vec3(1.),fresnel)*sky;
  if (id == ${M.viewport} || id == ${M.glass}) {
    // Thick acrylic, a recessed black bore, and the bright crescent of its turned metal seat.
    reflected *= 1.5;
    float theta = p.z < 0. ? -.90 : .90;
    float side = step(.58,abs(p.z));
    vec3 axis = normalize(vec3(-cos(theta*side),-.286,sin(theta*side)));
    vec3 q = p - vec3(-3.182+1.574*(1.-cos(theta*side)),1.29,1.481*sin(theta*side));
    vec2 xy = vec2(dot(q,normalize(cross(axis,vec3(0.,1.,0.)))),q.y);
    float d = length(xy);
    float ang = atan(xy.y,xy.x);
    float cone = .2+.8*pow(abs(cos(ang-.719)),5.);
    float ring = smoothstep(.076,.094,d)*(1.-smoothstep(.271,.32,d));
    vec3 inner = vec3(.64,.579,.425)*cone*ring*(.63+.37*edge(d-.255,.078));
    if (id == ${M.viewport}) {
      diffuse += .51*inner;
      diffuse += vec3(.15,.13,.105)*edge(d-.083,.005);
      diffuse += vec3(.053,.062,.066)*edge(d-.261,.006);
      diffuse *= .48 + .52*smoothstep(.0,.077,d);
      reflected += vec3(.255,.324,.418)*smoothstep(.36,.675,surfacePatch)*max(0.,.27+R.y);
      float line = xy.y-.134+.46*xy.x+.69*d*d + .046*(surfacePatch-.5);
      float snell = smoothstep(.001,.03,line);
      reflected += vec3(.228,.448,.565) * snell * (.09+.67*surfacePatch);
      reflected += vec3(.54,.757,.718)*edge(line,.009)*pow(surfacePatch,2.);
      // Distorted glint of the wave field on the dome.
      float caustic = max(0.,.48 - xy.x - .44*d);
      reflected += vec3(.19,.228,.258) * caustic * caustic * surfacePatch;
      reflected += vec3(.58,.68,.762)*edge(d-.304,.005)*(.25+.75*cone);
    }
  }
  // The top edge of the bright surface reflected in the clear coat.
  float strip = smoothstep(.38,.45,R.y)*(1.-smoothstep(.55,.878,R.y));
  if (id == ${M.fairing}) reflected += strip*vec3(.126,.162,.19)*sky*pow(surfacePatch,1.18);
  // Blue is the last band to go. Skip solar caustics once even that
  // channel has reached zero at the precision of the shader.
  vec3 exposed = vec3(0.);
  if (uDay.b > .0) {
    vec3 ambient = (diffuse*(.051+.358*height)*vec3(.70,.925,1.05)+reflected)*sky;
    vec3 direct = (diffuse*max(dot(uSun,N),0.) + sheen(N,V,uSun,spec,rough)) * sun;
    // White light reflected off the sample tray and covers onto vertical surfaces.
    if (p.x < -2.8 && p.y < 1.84) ambient += sky * (.274*diffuse + reflected*.24);
    if (id == ${M.marker} || id == ${M.red}) ambient += .392*diffuse;
    if (id == ${M.recess}) ambient += .086 * diffuse * (.2+sky);
    float pattern = mix(1.,caustics(p.xz-(p.y-1.1)*uSun.xz/uSun.y),exp(-.082*uDepth));
    exposed = day*(ambient + direct*pattern*vec3(1.53,1.31,1.12))*(1.-.50*uLamp);
  }
  if (uLamp > .001) {
    vec3 L = normalize(vec3(lampHead.xy,sign(p.z)*taskZ)-p);
    vec3 local = spotlight(p);
    vec3 lamp = diffuse*(.19*sky+.84*max(dot(N,L),.0)) + sheen(N,V,L,spec,rough);
    exposed += local * lamp * vec3(1.29,1.11,.91) * (.31+.69*sky);
    // The broad skirt grazes the elbows. Light returning from the metal rack
    // makes a softer, warmer pool on the chin and the underside of the housings.
    vec3 toTray = vec3(-4.38,.855,.52*sign(p.z))-p;
    float bounce = uLamp*exp(-1.31*length(toTray))*(.27+.88*max(.0,dot(N,normalize(toTray))));
    exposed += (diffuse+reflected*1.43) * bounce * vec3(1.26,.983,.786);
    if (metal > .1 && p.y < 2.05 && p.x < -3.1) {
      vec3 stripLight = vec3(1.,.973,.89)*local*(.046+.41*pow(1.-facing,2.));
      exposed += stripLight*metal*sky;
    }
    vec3 q = p-vec3(lampHead.xy,sign(p.z)*taskZ);
    float lip = uLamp*.54*exp(-4.65*length(q));
    exposed += lip*(diffuse+.42*reflected)*vec3(1.5,1.4,1.2);
    if (id == ${M.lamp}) exposed += uLamp * vec3(22.,19.,16.);
  }
  // The walls and the bed return a little of the work lights. The value
  // falls off along the hull, leaving just the silhouette of the stern.
  if (uRocks + uFloor > .0) {
    float reflectedLight = (.335*uRocks+.076*uFloor)*uLamp*exp(-.178*max(.0,p.x+3.88));
    vec3 wallGlow = vec3(.42,.775,1.04)*reflectedLight;
    vec3 side = normalize(vec3(-.65,-.16,sign(n.z)));
    float grazing = saturate1(dot(N,side));
    exposed += wallGlow*sky*(diffuse*(.38+grazing*1.14)+reflected*.47+sheen(N,V,side,spec,rough));
  }
  // A narrow, cool glancing return from the illuminated sediment and
  // suspended matter. Leave the broad, unlit flank close to black.
  if(uRim>.0) {
    float rim=pow(1.-facing,2.36);
    float low=pow(saturate1(.5-.5*N.y),3.);
    float behind=smoothstep(-3.16,1.36,p.x);
    float strength=uRim*uLamp*(.37+.63*behind)*(.23+.77*sky);
    float gain=exp(.037*max(.0,uBalance-25.));
    float lip=smoothstep(3.29,4.27,p.x)*(.061+.16*abs(N.x));
    vec3 grazingLight=vec3(.416,.673,.766)*(.003+rim*.322+.038*low+lip);
    exposed*=1.-.49*behind*uRim*facing;
    exposed+=grazingLight*strength*(vec3(.254)+.56*diffuse+.36*reflected);
    exposed+=uRim*diffuse*sky*vec3(.031,.048,.064)*uFlurry;
    exposed*=mix(1.,gain,uRim);
  }
  exposed *= (1.-.64*uMacro)*(1.-.71*uShelf*(1.-.82*uRim))*(1.-.205*uFlurry);
  // As the floods turn down, local exposure prioritises the seabed.
  if(id == ${M.marker} || id == ${M.red}) exposed *= 1.-.66*smoothstep(3170.,7160.,uDepth);
  // A camera white-balanced for the near working plane. This short-path correction is
  // independent of depth, so it cannot undo the red lost in the vertical water column.
  vec3 path = toCamera(distanceToEye);
  vec3 haze = scatterLight(uDay,(1.-.6*uLamp)*.044*(1.-exp(-b*distanceToEye)));
  gl_FragColor = vec4(finish(sensor(exposed * path * 1.27) + haze + shafts(-V,distanceToEye)),1.);
}`
