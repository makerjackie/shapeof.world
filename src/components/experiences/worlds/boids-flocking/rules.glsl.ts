/**
 * How the birds fly, on the graphics card. Every bird is one texel. It keeps the names of the seven birds
 * nearest to it and looks at those seven only: it turns the way they fly, makes room when one is too close,
 * and leans towards them when they are all on one side. Nothing in here knows the flock as a whole.
 *
 * Finding the seven: a bird compares the seven it has with the neighbours of its neighbours and with a few
 * birds drawn from the cells of space around it, and keeps the nearest. Flocks change slowly from frame to
 * frame, so the list stays right without ever sorting ten thousand birds.
 */
export const GRID = { x: 64, y: 32, z: 48, across: 8, cell: 2.2 } as const
export const ATLAS = [GRID.x * GRID.across, GRID.y * (GRID.z / GRID.across)] as const

const COMMON = `
uniform sampler2D uPos, uVel; uniform int uWide, uCount;
ivec2 at(int id) { return ivec2(id % uWide, id / uWide); }
const ivec3 G = ivec3(${GRID.x}, ${GRID.y}, ${GRID.z});
ivec2 cellAt(ivec3 c) { return ivec2(c.z % ${GRID.across} * G.x + c.x, c.z / ${GRID.across} * G.y + c.y); }
ivec3 cellOf(vec3 p) { return clamp(ivec3(floor(p / ${GRID.cell.toFixed(2)})) + G / 2, ivec3(0), G - 1); }
uint mixed(uint v) { v = v * 747796405u + 2891336453u; v = ((v >> ((v >> 28) + 4u)) ^ v) * 277803737u; return (v >> 22) ^ v; }
float unit(uint v) { return float(v >> 8) / 16777216.; }
`

/** Every bird writes its name into its cell. The last one stays, and who is last changes from frame to frame. */
export const BIN_V = `${COMMON}
uniform int uFirst; flat out uint vId;
void main() {
  int id = (gl_VertexID + uFirst) % uCount;
  vec2 q = (vec2(cellAt(cellOf(texelFetch(uPos, at(id), 0).xyz))) + .5) / vec2(${ATLAS[0]}., ${ATLAS[1]}.);
  gl_Position = vec4(q * 2. - 1., 0., 1.); gl_PointSize = 1.; vId = uint(id) + 1u;
}`
export const BIN_F = 'flat in uint vId; out uint o; void main() { o = vId; }'

export const LOOK_F = `${COMMON}
uniform usampler2D uNa, uNb, uCells; uniform uint uSeed;
layout(location = 0) out uvec4 oA; layout(location = 1) out uvec4 oB;
uint who[7]; float far[7]; vec3 here; int me;
void offer(uint id) {
  if (int(id) == me || int(id) >= uCount) return;
  vec3 d = texelFetch(uPos, at(int(id)), 0).xyz - here; float r = dot(d, d);
  if (r >= far[6]) return;
  for (int k = 0; k < 7; k++) if (who[k] == id) return;
  int k = 6;
  for (; k > 0 && far[k - 1] > r; k--) { far[k] = far[k - 1]; who[k] = who[k - 1]; }
  far[k] = r; who[k] = id;
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy); me = p.y * uWide + p.x; here = texelFetch(uPos, p, 0).xyz;
  uvec4 a = texelFetch(uNa, p, 0), b = texelFetch(uNb, p, 0);
  for (int k = 0; k < 7; k++) { far[k] = 1e9; who[k] = 65535u; }
  uint had[7] = uint[7](a.x, a.y, a.z, a.w, b.x, b.y, b.z);
  uint dice = mixed(uint(me) ^ uSeed);
  for (int k = 0; k < 7; k++) offer(had[k]);
  for (int k = 0; k < 7; k++) {
    if (int(had[k]) >= uCount) continue;
    dice = mixed(dice); int n = int(dice % 7u); ivec2 q = at(int(had[k]));
    offer(n < 4 ? texelFetch(uNa, q, 0)[n] : texelFetch(uNb, q, 0)[n - 4]);
  }
  ivec3 c = cellOf(here);
  offer(texelFetch(uCells, cellAt(c), 0).x - 1u);
  for (int k = 0; k < 8; k++) {
    dice = mixed(dice);
    ivec3 n = c + ivec3(int(dice % 3u), int(dice / 3u % 3u), int(dice / 9u % 3u)) - 1;
    uint found = texelFetch(uCells, cellAt(clamp(n, ivec3(0), G - 1)), 0).x;
    if (found > 0u) offer(found - 1u);
  }
  dice = mixed(dice); offer(dice % uint(uCount));
  // Fewer than seven known: count the nearest ones twice rather than nobody.
  oA = uvec4(who[0], who[1], who[2], who[3]); oB = uvec4(who[4], who[5], who[6], 0u);
}`

export const FLY_F = `${COMMON}
uniform usampler2D uNa, uNb; uniform sampler2D uNews;
uniform float uDt, uTime, uFollow, uSpace, uStay, uCruise, uNewsAt, uWander, uGust;
/** How strongly they follow, lean in and make room, and from how near, in metres. */
uniform vec4 uGain;
/** Where they like to be: the middle, and how far they stray before they turn home. */
uniform vec3 uHome, uReach; uniform float uOwn; uniform vec4 uHawk; uniform vec3 uHawkV; uniform vec3 uWay;
/** The far camera, the size of the page in pixels, and the right and lower edge of the words on it. */
uniform vec3 uEye; uniform vec2 uF, uShift, uPage, uWords; uniform float uShy;
layout(location = 0) out vec4 oPos; layout(location = 1) out vec4 oVel;
float n3(vec3 p) {
  vec3 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); uvec3 u = uvec3(ivec3(i) + 4096);
  #define H(a, b, c) unit(mixed(u.x + a + mixed(u.y + b + mixed(u.z + c))))
  return mix(mix(mix(H(0u,0u,0u), H(1u,0u,0u), f.x), mix(H(0u,1u,0u), H(1u,1u,0u), f.x), f.y),
             mix(mix(H(0u,0u,1u), H(1u,0u,1u), f.x), mix(H(0u,1u,1u), H(1u,1u,1u), f.x), f.y), f.z) - .5;
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy); int me = p.y * uWide + p.x;
  vec4 P = texelFetch(uPos, p, 0), V = texelFetch(uVel, p, 0);
  uvec4 a = texelFetch(uNa, p, 0), b = texelFetch(uNb, p, 0);
  uint had[7] = uint[7](a.x, a.y, a.z, a.w, b.x, b.y, b.z);
  float speed = max(length(V.xyz), .01); vec3 ahead = V.xyz / speed;
  vec3 way = vec3(0), lean = vec3(0), room = vec3(0); float span = 0., roll = 0., n = 0.;
  for (int k = 0; k < 7; k++) {
    if (int(had[k]) >= uCount) continue;
    ivec2 q = at(int(had[k])); vec4 Pj = texelFetch(uPos, q, 0), Vj = texelFetch(uVel, q, 0);
    vec3 d = Pj.xyz - P.xyz; float r = max(length(d), .001);
    way += normalize(Vj.xyz); lean += d; span += r; roll += Vj.w; n += 1.;
    float close = max(0., 1. - r / uGain.w); room -= d / r * close * (1. + close);
  }
  n = max(n, 1.); way = way / n - ahead; lean /= max(span, .01); roll /= n;

  // The three rules.
  vec3 turn = way * uGain.x * uFollow + lean * uGain.y * uStay, push = room * uGain.z * uSpace;

  // Home: over the reeds where they will sleep. They turn back when they stray, and keep their height.
  uint own = mixed(uint(me) * 31u + 7u);
  // Each has a spot of its own that it would rather be over. The others keep it from going there.
  vec3 spot = vec3(unit(mixed(own + 21u)), unit(mixed(own + 22u)), unit(mixed(own + 23u))) * 2. - 1.;
  vec3 h = (P.xyz - uHome) / uReach - spot * uOwn; float out1 = length(h.xz);
  if (out1 > .2) { vec2 back = -h.xz / out1; turn.xz += back * smoothstep(.2, .95, out1) * (11. + 13. * max(0., -dot(back, ahead.xz))); }
  turn.y -= h.y * 7. + ahead.y * 4.;

  // The words are printed on the sky at the top left. A bird about to fly behind them bends right, or down, whichever is nearer.
  // Each keeps a distance of its own, or the flock would end in a straight line.
  if (uShy > .01) {
    vec3 soon = P.xyz + V.xyz * .6; vec2 s = (soon.xy - uEye.xy) * uF / max(uEye.z - soon.z, 1.) + uShift;
    float least = min(uPage.x, uPage.y), shy = unit(mixed(own + 31u));
    vec2 deep = uWords + shy * shy * .2 * least - vec2(s.x * .5 + .5, .5 - s.y * .5) * uPage; float in1 = min(deep.x, deep.y);
    if (in1 > 0.) turn += vec3(deep.y, -deep.x, 0.) / length(deep) * smoothstep(0., .2 * least, in1) * 52. * uShy;
  }

  // Every bird has its own small mistakes, and the evening air moves in slow swells.
  float beat = uTime * (1.1 + unit(own)) + unit(mixed(own)) * 64.; uint tick = uint(beat); float w = fract(beat); w = w * w * (3. - 2. * w);
  uint s0 = mixed(own ^ tick), s1 = mixed(own ^ (tick + 1u));
  vec3 r0 = vec3(unit(s0), unit(mixed(s0)), unit(mixed(s0 + 9u))) - .5, r1 = vec3(unit(s1), unit(mixed(s1)), unit(mixed(s1 + 9u))) - .5;
  turn += mix(r0, r1, w) * uWander * vec3(1., .6, 1.);
  vec3 g = P.xyz * vec3(.026, .05, .034);
  turn += vec3(n3(g + vec3(0., 0., uTime * .11)), n3(g + vec3(31., 7., uTime * .13)) * .9, n3(g + vec3(5., 61., uTime * .1))) * uGust;

  // News of a turn, passed from neighbour to neighbour. Whoever has just heard it turns.
  float heard = texelFetch(uNews, p, 0).x, age = uNewsAt - heard;
  float fresh = uNewsAt >= 0. && age >= 0. ? smoothstep(1.15, .25, age) : 0.;
  turn += (uWay - ahead * dot(uWay, ahead)) * fresh * 24.;

  // The falcon. Seen from the shore the gap goes right through, so its reach is long in depth.
  float alarm = 0.; vec3 dodge = vec3(0);
  if (uHawk.w > 0.) {
    vec3 d = P.xyz - uHawk.xyz; vec3 e = d * vec3(1., 1.1, .42); float r = length(e) + .001;
    alarm = max(0., 1. - r / uHawk.w);
    float hs = length(uHawkV); vec3 hv = hs > 1. ? uHawkV / hs : vec3(1, 0, 0);
    vec3 side = d - hv * dot(d, hv) * .7; dodge = side / (length(side) + .3) * alarm * alarm * 150. + vec3(0., 0., sign(d.z)) * alarm * 8.;
  }

  // Birds steer by rolling over: the harder the turn, the steeper the wings, and the roll takes a moment.
  vec3 up = vec3(0, 1, 0), right = normalize(cross(ahead, up) + vec3(1e-4, 0, 0)), top = cross(right, ahead);
  vec3 all = turn + push + dodge;
  float sideways = dot(all, right), wish = clamp(atan(sideways, 9.81), -1.32, 1.32);
  wish = mix(wish, roll, .42 * uFollow * (1. - alarm));
  float bank = V.w + (wish - V.w) * (1. - exp(-uDt * mix(6.5, 14., alarm)));
  float pull = 9.81 * tan(clamp(bank, -1.3, 1.3));
  vec3 acc = right * mix(pull, sideways, .35 + .65 * alarm) + top * clamp(dot(all, top), -26., 26.) + push * .5 + dodge * .4;
  float most = mix(34., 130., alarm), size = length(acc); acc *= min(1., most / max(size, .01));
  float pace = uCruise * (.92 + .16 * unit(mixed(own + 5u))) * (1. + alarm * .75);
  acc += ahead * (pace - speed) * mix(1.6, 5., alarm) + ahead * dot(push, ahead) * .5;
  vec3 v = V.xyz + acc * uDt; v.y = clamp(v.y, -7., 7.); float s = length(v); v *= clamp(s, uCruise * .55, uCruise * 2.) / max(s, .01);
  float effort = clamp(size * .025 + v.y * .06, 0., 1.);
  // Wings: the phase of the beat. Flat out when working, a little slower otherwise.
  float phase = fract(P.w + uDt * (5.2 + 1.6 * unit(mixed(own + 3u)) + 2.4 * effort));
  oPos = vec4(P.xyz + v * uDt, phase); oVel = vec4(v, bank);
}`

/** When each bird heard the news. It hears it from any of its seven, a moment after they did. */
export const NEWS_F = `${COMMON}
uniform usampler2D uNa, uNb; uniform sampler2D uNews; uniform float uNewsAt, uDelay; uniform int uFrom, uReset; out vec4 o;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy); int me = p.y * uWide + p.x; float mine = uReset > 0 ? 1e3 : texelFetch(uNews, p, 0).x;
  if (me == uFrom && uReset > 0) mine = 0.;
  if (mine > 900. && uReset == 0) {
    uvec4 a = texelFetch(uNa, p, 0), b = texelFetch(uNb, p, 0); uint had[7] = uint[7](a.x, a.y, a.z, a.w, b.x, b.y, b.z);
    float wait = uDelay * (.7 + .6 * unit(mixed(uint(me))));
    for (int k = 0; k < 7; k++) if (int(had[k]) < uCount && uNewsAt - texelFetch(uNews, at(int(had[k])), 0).x > wait) { mine = uNewsAt; break; }
  }
  o = vec4(mine, 0., 0., 1.);
}`
