/** What the evening looks like: the birds as ink, the sky once into a texture, the lake that gives it all back. */
export const SKY = { side: 1.45, low: -0.04, high: 1.12 } as const

const NOISE = `
float hash(vec2 p) { uvec2 q = uvec2(ivec2(p) + 32768); uint h = q.x * 1664525u + q.y * 1013904223u; h = (h ^ (h >> 15)) * 2246822519u; h ^= h >> 13; return float(h >> 8) / 16777216.; }
float noise(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 6; i++) { s += a * noise(p); p = mat2(1.62, 1.18, -1.18, 1.62) * p + 7.3; a *= .5; } return s; }
`

const CAMERA = `
uniform vec3 uEye; uniform vec2 uF, uShift;
/** The camera never turns; it slides, and the middle of the lens is set by uShift. */
vec4 seen(vec3 p) { vec3 q = p - uEye; float z = -q.z; return vec4(q.xy * uF + uShift * z, z - .5, z); }
`

const BIRD_BODY = `
layout(location = 0) in vec3 aV; layout(location = 1) in vec2 aW;
/** aV: x along the wing (0 for the body), y towards the beak, z up. aW: how much of the beat, and where the wrist is. */
vec3 beat(float lift, float fold) {
  float s = abs(aV.x), side = sign(aV.x), inner = min(s, aW.y), outer = max(s - aW.y, 0.);
  float a = lift * .85 + .1, b = lift * .85 + fold;
  vec2 at = vec2(cos(a), sin(a)) * inner + vec2(cos(b), sin(b)) * outer;
  return aW.x > 0. ? vec3(side * at.x, aV.y - abs(fold) * outer * .5, aV.z + at.y) : aV;
}
/** Turned the way it flies and rolled into its bend. */
vec3 pose(vec3 v, vec3 dir, float bank) {
  vec3 r = normalize(cross(dir, vec3(0, 1, 0)) + vec3(1e-4, 0, 0)), t = cross(r, dir); float c = cos(bank), s = sin(bank);
  return (r * c - t * s) * v.x + dir * v.y + (t * c + r * s) * v.z;
}
`

export const BIRD_V = `
uniform sampler2D uPos, uVel, uNews; uniform usampler2D uNa, uNb; uniform int uWide, uFocus;
uniform float uSize, uNear, uFocusZ, uLinks, uHaze, uFar, uNewsAt, uTime;
/** Where the words are, in pixels of the page, and how tall the row of buttons at the top is. */
uniform vec4 uQuiet; uniform vec2 uPage; uniform float uHead;
${CAMERA}${BIRD_BODY}
out float vInk; out float vGlow;
void main() {
  ivec2 p = ivec2(gl_InstanceID % uWide, gl_InstanceID / uWide);
  vec4 P = texelFetch(uPos, p, 0), V = texelFetch(uVel, p, 0);
  float z = uEye.z - P.z; vec4 mid = seen(P.xyz);
  float ink = 1. - uHaze * smoothstep(uFar * .72, uFar * 1.5, z), own = fract(float(gl_InstanceID) * .61803); vGlow = 0.; bool named = false;
  if (uNear > 0.) {
    // Close to one bird: the air between it and the camera clears, and the rest of the flock goes pale behind it.
    float layer = smoothstep(uFocusZ - 2., uFocusZ - .6, z) * mix(.05, .5, exp(-max(z - uFocusZ - .6, 0.) * .24));
    ivec2 f = ivec2(max(uFocus, 0) % uWide, max(uFocus, 0) / uWide); vec3 apart = texelFetch(uPos, f, 0).xyz - P.xyz;
    if (uFocus >= 0 && dot(apart, apart) < 30.) {
      uvec4 a = texelFetch(uNa, f, 0), b = texelFetch(uNb, f, 0);
      uint had[7] = uint[7](a.x, a.y, a.z, a.w, b.x, b.y, b.z);
      if (gl_InstanceID == uFocus) { layer = 1.; vGlow = 1.; named = true; }
      for (int k = 0; k < 7; k++) if (int(had[k]) == gl_InstanceID) { layer = 1.; named = true; vGlow = .6 * clamp(uLinks - float(k), 0., 1.); }
    }
    ink = mix(ink, layer, smoothstep(.55, 1., uNear)); vGlow *= smoothstep(.3, .9, uNear);
  }
  // Whoever is right in front of the camera would only be a dark shape across the picture.
  if (uNear > 0. && !named) ink *= smoothstep(min(6., uFocusZ * .6), min(15., uFocusZ * .95), z);
  if (uNewsAt >= 0.) {
    float age = uNewsAt - texelFetch(uNews, p, 0).x;
    if (age >= 0.) vGlow = max(vGlow, smoothstep(0., .06, age) * .6 * exp(-age * 1.2));
  }
  if (z < .6 || ink < .02 || abs(mid.x) > mid.w * 1.2 || abs(mid.y) > mid.w * 1.2) { gl_Position = vec4(2., 2., 2., 1.); return; }
  // Behind the words and the buttons the flock thins out bird by bird, so both can be read and nothing is cut in two.
  vec2 page = vec2(mid.x / mid.w * .5 + .5, .5 - mid.y / mid.w * .5) * uPage, off = max(max(uQuiet.xy - page, page - uQuiet.zw), 0.) / mix(max(vec2(64., 44.), min(uPage.x, uPage.y) * vec2(.17, .12)), vec2(210., 130.), smoothstep(0., .25, uNear));
  float air = smoothstep(0., 1., length(off)) * smoothstep(uHead * .55, uHead * 2.1, page.y), keep = named ? 1. : smoothstep(own - .1, own + .1, air * 1.2 - .1);
  if (keep < .02) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float turn = P.w * 6.2832;
  // Now and then they hold their wings out and glide.
  float work = mix(.2, 1., smoothstep(-.35, .15, sin(uTime * (.8 + own * .5) + own * 40.)));
  vec3 v = beat(sin(turn) * work, sin(turn - 1.1) * .55 * work - .12);
  float s = uSize * (.9 + .2 * own) * keep;
  gl_Position = seen(P.xyz + pose(v * s, normalize(V.xyz), V.w)); vInk = ink;
}`

export const INK_F = 'in float vInk; in float vGlow; out vec4 o; void main() { o = vec4(vInk, vInk * vGlow, 0., vInk); }'

export const HAWK_V = `
uniform vec3 uAt, uDir; uniform float uBank, uBeat, uFold, uSize, uShow;
${CAMERA}${BIRD_BODY}
out float vInk; out float vGlow;
void main() { gl_Position = seen(uAt + pose(beat(uBeat, uFold) * uSize, uDir, uBank)); vInk = uShow; vGlow = 0.; }`

/** Threads from the chosen bird to the seven it watches. */
export const LINK_V = `
uniform sampler2D uPos; uniform usampler2D uNa, uNb; uniform int uWide, uFocus; uniform float uLinks, uNear; uniform vec2 uRes; uniform float uPixel;
${CAMERA}
out float vInk; out float vGlow;
void main() {
  ivec2 f = ivec2(uFocus % uWide, uFocus / uWide); int k = gl_InstanceID, id = int(k < 4 ? texelFetch(uNa, f, 0)[k] : texelFetch(uNb, f, 0)[k - 4]);
  vec3 A = texelFetch(uPos, f, 0).xyz, B = texelFetch(uPos, ivec2(id % uWide, id / uWide), 0).xyz;
  float grown = clamp(uLinks - float(k), 0., 1.), t = float(gl_VertexID >> 1), side = float(gl_VertexID & 1) * 2. - 1.;
  vec4 a = seen(mix(A, B, .16)), b = seen(mix(A, B, mix(.16, .84, grown))); vec2 d = normalize((b.xy / b.w - a.xy / a.w) * uRes + 1e-4);
  vec4 q = t > 0. ? b : a; q.xy += vec2(-d.y, d.x) * side * uPixel * .8 / uRes * 2. * q.w; q.z = 0.;
  gl_Position = grown > 0. ? q : vec4(2., 2., 2., 1.); vInk = .9 * smoothstep(.75, 1., uNear); vGlow = .6;
}`

/** Reeds along the shore, in screen heights. aV: x and y at rest, how much it bends, how dark. aW: which reed. */
export const REED_V = `
layout(location = 0) in vec4 aV; layout(location = 1) in vec2 aW;
uniform float uTime, uDrop, uAspect; out float vInk;
void main() {
  float h = aV.z, gust = sin(uTime * .9 + aW.x * 6.3 + aV.x * 2.1) * .5 + sin(uTime * 1.7 + aW.x * 17.) * .22 + sin(uTime * .33 + aV.x * 1.3) * .6;
  vec2 p = vec2(aV.x + gust * h * h * .021, aV.y - uDrop);
  gl_Position = vec4(p.x / uAspect * 2. - 1., p.y * 2. - 1., 0., 1.); vInk = aV.w;
}`
export const REED_F = 'in float vInk; out vec4 o; void main() { o = vec4(0., 0., vInk, 1.); }'

/** The sky at half past sunset, once: across from side to side, up from the lake. */
export const SKY_F = `${NOISE}
uniform vec2 uRes; out vec4 o;
vec3 ramp(float e) {
  vec3 c = vec3(.992, .756, .560);
  c = mix(c, vec3(.965, .660, .560), smoothstep(.02, .10, e));
  c = mix(c, vec3(.868, .630, .628), smoothstep(.09, .21, e));
  c = mix(c, vec3(.690, .608, .690), smoothstep(.18, .34, e));
  c = mix(c, vec3(.520, .570, .690), smoothstep(.31, .52, e));
  return mix(c, vec3(.372, .455, .600), smoothstep(.5, .95, e));
}
void main() {
  vec2 q = gl_FragCoord.xy / uRes; float az = (q.x * 2. - 1.) * ${SKY.side.toFixed(2)}, e = mix(${SKY.low.toFixed(2)}, ${SKY.high.toFixed(2)}, q.y), up = max(e, 0.);
  float off = az - .34; vec3 c = ramp(up + off * off * .05);
  // Where the sun has just gone down.
  float glow = exp(-(off * off * 3.2 + up * up * 34.)); c = mix(c, vec3(1., .855, .610), glow * .85);
  // Thin high cloud, flattened towards the horizon, lit from below.
  vec2 far = vec2(sin(az), cos(az)) / (sin(up) + .13); far = vec2(far.x * .8 + far.y * .22, far.y * 1.5);
  float veil = fbm(far * vec2(.55, 1.25) + vec2(3.1, 9.7) + (fbm(far * .8 + 4.) - .5) * 1.5), fine = fbm(far * vec2(1.7, 5.2) + veil * 2.2);
  float cloud = smoothstep(.47, .82, veil * .72 + fine * .33) * smoothstep(.0, .09, up);
  vec3 lit = mix(vec3(1., .735, .560), vec3(.985, .700, .640), smoothstep(.05, .4, up)); lit = mix(lit, vec3(.800, .700, .760), smoothstep(.42, .9, up));
  float under = fbm(far * vec2(1.1, 3.1) + 31.);
  c = mix(c, mix(lit, c * vec3(.80, .79, .90), smoothstep(.42, .72, under)), cloud * .74);
  // A bank of haze lies along the far shore.
  c = mix(c, vec3(.905, .640, .570), exp(-up * 46.) * .35 * (1. - glow));
  o = vec4(c, 1.);
}`

export const SCENE_F = `${NOISE}
uniform sampler2D uLayer, uSky; uniform vec2 uRes, uF, uShift; uniform float uTime, uHeight, uNear, uPixel, uCalm; uniform vec3 uGlow; uniform vec2 uSlide; out vec4 o;
vec3 sky(float az, float e, float blur) { return textureLod(uSky, vec2(az / ${(SKY.side * 2).toFixed(2)} + .5, (e - ${SKY.low.toFixed(2)}) / ${(SKY.high - SKY.low).toFixed(2)}), blur).rgb; }
/** Trees on the far shore, as a height above the water. */
float line(float x) { return noise(vec2(x, 3.5)); }
float shore(float az) { float a = az * 26. + 40.; return .0038 + .0085 * smoothstep(.3, .85, line(a * .42)) * (.55 + .45 * line(a * 3.1)) + .0022 * line(a * 13.) + .0012 * line(a * 41.); }
/** Ink, then the one warm colour, then nearly white for the bird in the middle of it all. */
vec3 ink(vec3 back, vec2 l) {
  float g = clamp(l.y / max(l.x, .001), 0., 1.); vec3 c = mix(back * .10 + vec3(.040, .030, .052), uGlow, min(g / .6, 1.));
  return mix(back, mix(c, vec3(1., .965, .915), smoothstep(.66, .95, g)), clamp(l.x, 0., 1.));
}
void main() {
  vec2 uv = gl_FragCoord.xy / uRes, ndc = uv * 2. - 1.; vec2 t = (ndc - uShift) / uF; vec3 dir = normalize(vec3(t, -1.));
  float az = atan(t.x), e = asin(dir.y), px = 2. / (uF.y * uRes.y); vec4 layer = texture(uLayer, uv); vec3 c, haze = vec3(.560, .430, .480);
  if (t.y >= 0.) {
    c = sky(az, e, 0.);
    float trees = smoothstep(px, -px, e - shore(az)); c = mix(c, mix(haze, c, .42), trees);
    c = ink(c, layer.xy);
  } else {
    float down = -t.y, dist = uHeight / max(down, .0004); vec2 at = vec2(t.x * dist + uSlide.x, dist - uSlide.y);
    // Ripples, gone where they are smaller than a pixel. The wind leaves lanes of smooth and of ruffled water.
    float foot = dist * dist * px / uHeight, scale = uHeight / 1.7;
    float lane = smoothstep(.36, .68, fbm(at * vec2(.012, .05) / scale + vec2(uTime * .006, 0.)));
    vec2 g = vec2(0); float f = 1.15 / scale, amp = .030;
    for (int i = 0; i < 4; i++) {
      vec2 w = at * vec2(f * .55, f) + vec2(uTime * .22, uTime * (.55 + float(i) * .13)) + float(i) * 17.; float keep = 1. / (1. + pow(foot * f * 1.4, 2.));
      float n0 = noise(w); g += vec2(noise(w + vec2(.35, 0.)) - n0, noise(w + vec2(0., .35)) - n0) * amp * keep / .35; f *= 2.1; amp *= .62;
    }
    g *= mix(.35, 1.15, lane) * uCalm; float rough = mix(.010, .034, lane);
    float re = asin(clamp(dir.y * -1., 0., 1.)) * 1.75 + g.y * 1.6 + rough * .6, ra = az + g.x * .5; re = abs(re);
    c = sky(ra, re, 2.5 + lane * 2.);
    // The far trees and the birds, upside down and pulled long by the ripples.
    float trees = smoothstep(.006, -.006, re - shore(ra) * 1.6 - .002); c = mix(c, mix(haze, c, .42), trees * .8);
    vec2 back = vec2(uv.x + g.x * .22, (uShift.y + tan(re) * uF.y) * .5 + .5), l = vec2(0); float jit = hash(gl_FragCoord.xy) - .5, sum = 0.;
    for (int i = 0; i < 7; i++) { float s = (float(i) - 3. + jit) / 3.; vec2 q = back + vec2(s * jit * .004, s * (.010 + rough * .85)); if (q.y < 1. && q.y > uShift.y * .5 + .5) l += texture(uLayer, q).xy; sum += 1.; }
    l /= sum; c = ink(c, l * vec2(.78, .78) * (1. - uNear));
    // Looking down more steeply, less of the sky comes back and the water shows its own colour.
    float steep = smoothstep(.02, .42, down); c = mix(c * vec3(.965, .955, .985), vec3(.235, .250, .330), .10 + steep * .52);
    c += vec3(1., .80, .62) * pow(max(0., g.y * 26. * lane), 3.) * .05 * smoothstep(.0, .1, down);
    c = mix(c, vec3(.965, .745, .620), exp(-down * 90.) * .45);
    c = ink(c, layer.xy);
  }
  // Reeds stand in front of everything, almost black, with a little of the evening on them.
  vec3 stem = mix(vec3(.105, .075, .088), vec3(.250, .165, .160), smoothstep(.0, .34, uv.y) * .8); c = mix(c, mix(stem, c, .0), layer.z);
  float edge = length(ndc * vec2(.62, .72)); c *= 1. - .13 * smoothstep(.55, 1.15, edge);
  c += (hash(gl_FragCoord.xy + fract(uTime) * 61.) - .5) * .016;
  o = vec4(c, 1.);
}`
