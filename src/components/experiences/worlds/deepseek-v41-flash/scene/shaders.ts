/** Original analytic materials. No environment image, post-processing buffer or random values. */
const header = `#version 300 es
precision highp float;
uniform vec3 rightAxis, upAxis, nearAxis;
uniform vec2 center, invViewport;
uniform float scale, time, reveal;
uniform vec3 pivot, shift;
uniform float magnify;
vec3 toClip(vec3 p) {
  vec2 plane = vec2(dot(p, rightAxis), dot(p, upAxis)) - center;
  return vec3(2. * plane * scale * invViewport, -dot(p, nearAxis) * .041);
}
`

export const solidVertex = header + `
layout(location=0) in vec3 vertex;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 partCenter;
layout(location=3) in vec3 dimension;
layout(location=4) in vec3 color;
layout(location=5) in vec4 type;
layout(location=6) in vec4 rect;
layout(location=7) in vec2 steps;
out vec3 vPos, vNormal, vLocal, vColor;
flat out vec4 info, uvRect;
flat out vec2 lines;
void main() {
  vec3 v = vertex;
  bool board = type.x == 1.;
  if (type.w == 2.) {
    // Preserve the corners of a real image, including the final partial rows.
    v.xy = sign(v.xy);
  }
  vec3 xyz = board ? vec3(v.x, v.z, -v.y) : v;
  vPos = partCenter + xyz * dimension * .5;
  if (type.y >= 2.) vPos = pivot + (vPos - pivot) * magnify + shift;
  vLocal = v;
  vNormal = board ? vec3(normal.x, normal.z, -normal.y) : normal;
  vColor = color;
  info = type;
  uvRect = rect;
  lines = steps;
  gl_Position = vec4(toClip(vPos), 1.);
}`

export const solidFragment = header + `
uniform sampler2D lettering;
uniform sampler2D picture;
in vec3 vPos, vNormal, vLocal, vColor;
flat in vec4 info, uvRect;
flat in vec2 lines;
out vec4 frag;
float stripe(float x, float halfWidth) {
  float aa = max(.0001, fwidth(x)*.61);
  return 1.-smoothstep(halfWidth-aa, halfWidth+aa, abs(x));
}
float hatch(vec2 uv, vec2 count, float width) {
  vec2 q = uv * count;
  vec2 d = abs(fract(q-.5)-.5) / max(fwidth(q), vec2(.00001));
  return 1.-smoothstep(0.,width,min(d.x,d.y));
}
float bell(float u) { return exp(-u*u); }

void main() {
  vec3 N = normalize(vNormal);
  vec3 view = nearAxis;
  vec2 st = vLocal.xy;
  vec2 uv = vec2(st.x,-st.y)*.5+.5;
  vec2 coord = uvRect.xy+clamp(uv,vec2(.0004),vec2(.9996))*uvRect.zw;
  float dist = max(abs(st.x),abs(st.y));
  bool face = vLocal.z > .999;
  bool board = info.x == 1.;
  bool foil = info.x == 2.;
  float glow = mod(info.y, 2.);
  float phase = info.z;
  float wave = phase < 0. || time < 0. ? 0. : bell((fract(time*.171)-phase)*13.);
  vec3 base = vColor;
  vec3 key = normalize(vec3(-.45,.86,.64));
  float facing = clamp(dot(N,view),0.,1.);
  float lambert = dot(N,key)*.3+.66;
  vec3 refl = reflect(-view,N);
  float ribbon = refl.x+.42*refl.y+dot(vPos,vec3(.083,.044,-.061));
  float spec = .46*bell((ribbon-.71)*5.) + .24*bell((ribbon+.47)*7.);
  float rim = (1.-facing)*(1.-facing);
  float family = .49+.28*st.x-.26*st.y;
  vec3 reflected = mix(vec3(.35,.75,1.),vec3(1.,.94,.79),smoothstep(-.2,.85,refl.y));
  vec3 c = base * (lambert + .16*glow + .24*rim) + reflected * (.21*rim + .37*spec);
  if (board) {
    float edge = abs(vLocal.z);
    float line = smoothstep(.60,.98,edge);
    float top = abs(N.y);
    // Anodised sidewalls and a narrow, machined reflective rim.
    float polished = .3 + .7*smoothstep(-.84,.9,N.y);
    c = base * (.18 + .25*lambert + .13*rim + .22*line + glow*.32);
    c += reflected * (spec + .041*rim) * (.27 + .24*line);
    if (top < .18) {
      // Eight groups of eight front contacts correspond to the 64 attention heads.
      float along = abs(N.z) > .68 ? st.x : st.y;
      float rail = smoothstep(.22,.34,abs(along))*(1.-smoothstep(.82,.88,abs(along)));
      float pad = 1.-smoothstep(.12,.37,abs(fract(along*32.)-.5));
      pad *= 1.-smoothstep(.82,.93,fract(along*4.));
      pad = mix(pad,.32,smoothstep(.3,.9,fwidth(along*32.)));
      c *= 1.-.48*rail;
      c += mix(base,vec3(1.,.78,.45),.54)*rail*pad*.55;
      c += base*.15*line;
      c += wave*vec3(1.,.58,.16)*(.41+.36*line);
      c *= .74 + .22*family + .09*spec;
    } else if (face) {
      // Face-plate etching is a mechanical illustration. It is not a weight map.
      float outline = max(dist, (abs(st.x)+abs(st.y))*.545);
      float rails = stripe(outline-.84,.009)+stripe(outline-.785,.004);
      float bus = hatch(uv,vec2(16.,16.),1.15);
      float contact = max(abs(fract(uv.x*32.)-.5),abs(fract(uv.y*32.)-.5));
      float pins = smoothstep(.15,.32,contact);
      pins = mix(pins,.81,smoothstep(.38,.92,fwidth(uv.x*32.)));
      float bezel = stripe(outline-.53,.025)+stripe(outline-.605,.006);
      float die = 1.-smoothstep(.49,.5,outline);
      float inner = 1.-smoothstep(.345,.35,outline);
      c = base * (.15 + .14*N.y + .052*bus + .39*rails + .5*bezel + .37*spec);
      c = mix(c,base*.25+base*(1.-pins)*.83,die);
      c = mix(c,base*(.17+.18*hatch(uv,vec2(8.),1.2)+.64*spec),inner);
      c += vec3(.46,.71,.99)*(.5*spec+.33*stripe(outline-.93,.014));
      c += vec3(1.,.83,.48)*(.61*stripe(outline-.575,.008));
    } else if (top > .18) {
      c = base * (.31 + polished * .52 + .28*glow) + reflected * (.08+.29*spec)*polished;
      c += vec3(.87,.49,.11)*wave*.62;
    }
  }
  if (foil) {
    c = base * (.6+.23*lambert+.22*glow) + vec3(.93,.7,.32) * (spec+.14*rim);
    if (face) {
      float f = dot(st,vec2(-.42,.76));
      float edge = max(dist, (abs(st.x)+abs(st.y))*.54);
      float groove = stripe(edge-.868,.012);
      c = mix(vec3(.92,.53,.11),vec3(1.,.88,.54),.54+.36*f+.18*spec);
      c += .13*vec3(1.,.96,.73)*bell((st.x+.31*st.y+.65)*7.);
      c *= 1.-.26*groove-.08*smoothstep(.87,.96,edge);
      c += vec3(.26,.26,.13)*stripe(edge-.92,.019);
      float ticks = step(.61,abs(st.x))*step(.67,abs(st.y))*smoothstep(.37,.45,fract(st.x*15.));
      c *= 1.-.15*ticks;
    } else c *= mix(.41,1.02,smoothstep(-.5,.9,N.y));
  }
  if (info.x == 3. && face) {
    c = base * (.77+.23*st.y+.11*st.x) + reflected*.18*spec + .22*stripe(dist-.907,.018)*base;
  }
  if (face && info.w == 1.) {
    vec4 ink = texture(lettering,coord);
    c = mix(c,ink.rgb,ink.a);
  }
  if (face && info.w == 2.) {
    c = texture(picture,coord).rgb;
    if (lines.x > 0.) {
      float line = hatch(uv,lines,1.1);
      c = mix(c,vec3(.018,.057,.068),.55*line);
    }
  }
  float presence = info.y < 2. ? mix(.32,1.,smoothstep(.0,.75,reveal)) : 1.;
  frag = vec4(c*presence,1.);
}`

export const pathVertex = header + `
layout(location=0) in vec2 edge;
layout(location=1) in vec3 a;
layout(location=2) in vec3 b;
layout(location=3) in vec3 color;
layout(location=4) in vec4 stepData;
layout(location=5) in vec2 strength;
out vec3 tint;
out vec2 xy;
flat out float phase, opacity;
void main() {
  vec3 p = toClip(a), q = toClip(b);
  vec2 axis = (q.xy-p.xy)/invViewport;
  vec2 normal = vec2(-axis.y,axis.x)/max(.0001,length(axis));
  vec3 position = mix(p,q,edge.x);
  float density = mix(1.,clamp(.57+.43/(620.*invViewport.y),.7,1.),strength.y);
  position.xy += normal * stepData.z * edge.y * invViewport * 4.8 * density;
  xy = vec2(mix(stepData.x,stepData.y,edge.x),edge.y);
  phase = stepData.w;
  opacity = strength.x;
  tint = color;
  gl_Position = vec4(position,1.);
}`

export const pathFragment = header + `
in vec3 tint;
in vec2 xy;
flat in float phase, opacity;
out vec4 frag;
void main() {
  float travel = phase < 0. || time < 0. ? 0. : fract(time*.34+phase);
  float wave = phase < 0. || time < 0. ? 0. : exp(-pow(abs(xy.x-travel)*15.,2.));
  float d = abs(xy.y);
  float core = (1.-smoothstep(.08,.29,d));
  float glow = exp(-d*d*4.2);
  vec3 c = mix(tint,vec3(1.,.99,.86),wave);
  frag = vec4(c, opacity * reveal * (.47+wave*.46) * (core+.31*glow));
}`

export const haloVertex = header + `
layout(location=0) in vec2 corner;
layout(location=1) in vec3 at;
layout(location=2) in vec3 color;
layout(location=3) in vec2 sizeStrength;
out vec4 ink;
out vec2 uv, clipPosition;
void main() {
  vec3 p = toClip(at);
  uv = vec2(2.*corner.x-1.,corner.y);
  p.xy += uv * invViewport * sizeStrength.x * scale;
  gl_Position = vec4(p,1.);
  clipPosition = p.xy;
  ink = vec4(color,sizeStrength.y);
}`

export const haloFragment = header + `
in vec4 ink;
in vec2 uv, clipPosition;
out vec4 frag;
void main() {
  float d = dot(uv,uv);
  float falloff = exp(-d*6.) + .31*exp(-d*62.);
  float feather = 1. - smoothstep(.82,1.,max(abs(clipPosition.x),abs(clipPosition.y)));
  frag = vec4(ink.rgb,ink.a*falloff*reveal*feather);
}`

// Orthographic sphere from the front intersection of a camera ray. The world
// radius determines the fragment depth, so light fibres can pass behind or in
// front of a contact as the viewer rotates the circuit.
export const orbVertex = header + `
layout(location=0) in vec2 corner;
layout(location=1) in vec3 centre;
layout(location=2) in vec3 color;
layout(location=3) in vec3 surround;
layout(location=4) in vec4 settings;
out vec2 uv;
flat out float zCentre;
flat out vec3 tint, ring;
flat out vec4 config;
void main() {
  vec3 p = toClip(centre);
  uv = vec2(2.*corner.x-1.,corner.y) * 1.16;
  p.xy += 2. * uv * invViewport * settings.x * scale;
  zCentre = p.z;
  config = settings;
  tint = color;
  ring = surround;
  gl_Position = vec4(p,1.);
}`

export const orbFragment = header + `
in vec2 uv;
flat in float zCentre;
flat in vec3 tint, ring;
flat in vec4 config;
out vec4 frag;
void main() {
  float r = length(uv);
  float aa = clamp(fwidth(r)*.62,.005,.16);
  if (r > 1.+aa) discard;
  float z = sqrt(max(0.,1.-r*r));
  gl_FragDepth = .5+.5*(zCentre-.041*config.x*z);
  vec3 normal = normalize(rightAxis*uv.x+upAxis*uv.y+nearAxis*z);
  vec3 key = normalize(vec3(-.47,.76,.54));
  float light = max(dot(normal,key),0.);
  float fresnel = (1.-z)*(1.-z);
  vec3 refl = reflect(-nearAxis,normal);
  float reflection = pow(max(dot(refl,key),0.),22.);
  float strip = exp(-pow(abs(refl.y+.58)*9.,2.)) * (.48+.42*refl.x);
  float wave = config.z < 0. || time < 0. ? 0. : exp(-pow(abs(fract(time*.34-config.z+.5)-.5)*12.,2.));
  float charge = .66+.34*config.y;
  vec3 base = tint * (charge*(.42+.53*light+.25*z)+.28*fresnel+.24*wave);
  vec3 spec = vec3(.96,1.,1.) * (.76*reflection+.19*strip+.18*fresnel);
  vec3 col = base + spec;
  if (dot(ring,ring) > .001) {
    float dark = smoothstep(.66-aa,.74+aa,r);
    float edge = smoothstep(.83-aa,.83+aa,r);
    col *= 1.-dark*.72;
    col = mix(col, ring * (.97+.22*light) + .14*spec, edge);
  }
  float presence = mix(.32,1.,smoothstep(0.,.75,reveal));
  frag = vec4(col * presence,1.-smoothstep(1.-aa,1.+aa,r));
}`
