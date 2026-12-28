/** All colours are written as they appear on screen; the renderer does no conversion. */

/** Packs the three grey pictures of one sheet into a single texture. */
export const packVertex = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`
export const packFragment = `varying vec2 vUv; uniform sampler2D uShore, uTone, uLight;
void main() { gl_FragColor = vec4(texture2D(uShore, vUv).r, texture2D(uTone, vUv).r, texture2D(uLight, vUv).r, 1.); }`

export const chartVertex = `varying vec2 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.); vP = vec2(w.x, -w.z); gl_Position = projectionMatrix * viewMatrix * w; }`

/**
 * The chart: painted water that deepens in washes, contour lines, the fine lines an engraver draws along a shore, and paper land
 * lit from the upper left. vP is in chart degrees; lengths in the comments are in screen pixels.
 */
export const chartFragment = `
precision highp float;
varying vec2 vP;
uniform sampler2D uWorld, uPatch, uGrain;
uniform vec4 uWorldBox, uPatchBox; // west, south, east, north
uniform float uWorldReach, uPatchReach, uPatchOn, uPpu, uTime, uCalm, uRhumb;
uniform vec2 uRose, uView;

vec4 sheet(vec2 p) {
  vec4 near = texture2D(uWorld, (p - uWorldBox.xy) / (uWorldBox.zw - uWorldBox.xy));
  float shore = (near.r - .5) * 2. * uWorldReach;
  vec2 q = (vec2(mod(p.x + 180., 360.) - 180., p.y) - uPatchBox.xy) / (uPatchBox.zw - uPatchBox.xy), e = min(q, 1. - q);
  float on = uPatchOn * smoothstep(.0, .07, min(e.x, e.y));
  if (on > 0.) { vec4 fine = texture2D(uPatch, q); shore = mix(shore, (fine.r - .5) * 2. * uPatchReach, on); near.gb = mix(near.gb, fine.gb, on); }
  return vec4(shore, near.g, near.b, on);
}
// Grain that keeps the same size on screen however far the chart is magnified.
vec4 grain(vec2 p, float px) {
  float z = log2(uPpu / px), f = fract(z), s = exp2(floor(z));
  return mix(texture2D(uGrain, p * s), texture2D(uGrain, p * s * 2.), smoothstep(.0, 1., f));
}
float inkAt(float x, float w) { return 1. - smoothstep(w * .5 - .5, w * .5 + .7, abs(x)); }
vec3 wash(float t) {
  vec3 c = mix(vec3(.914, .945, .882), vec3(.773, .890, .863), smoothstep(0., .13, t));
  c = mix(c, vec3(.624, .812, .827), smoothstep(.12, .40, t));
  c = mix(c, vec3(.494, .725, .773), smoothstep(.36, .72, t));
  return mix(c, vec3(.412, .655, .722), smoothstep(.70, 1., t));
}
void main() {
  vec2 p = vP;
  float top = uWorldBox.w, bottom = uWorldBox.y;
  vec4 g1 = grain(vP, 300.), g2 = grain(vP + 13.7, 900.);
  vec4 here = sheet(p);
  float wobble = (g1.r - .5) * 2.4;
  float d = here.r * uPpu, land = smoothstep(-.6, .6, d);

  // Water
  float t = here.g, band = floor(t * 7.) / 7., f = fract(t * 7.);
  float washed = mix(t, band + smoothstep(.0, .22, f) / 7. - .07, .42) + (g1.g - .5) * .055;
  vec3 sea = wash(clamp(washed, 0., 1.));
  sea *= 1. + (here.b - .502) * mix(.34, .2, here.a);
  float fw = max(fwidth(t), 1e-5);
  float iso = 0.;
  iso = max(iso, inkAt((t - .169) / fw, 1.) * .5); iso = max(iso, inkAt((t - .535) / fw, 1.) * .42); iso = max(iso, inkAt((t - .756) / fw, 1.) * .3);
  sea = mix(sea, vec3(.22, .47, .55), iso * .5 * smoothstep(-2., -9., d) * (1. - smoothstep(.02, .09, fw)));
  // Shoals, and the lines along the shore
  float off = -d + wobble;
  sea = mix(sea, vec3(.945, .957, .894), .62 * (1. - smoothstep(0., 13., off)));
  float lines = inkAt(off - 5., 1.) * .55 + inkAt(off - 10.5, 1.) * .42 + inkAt(off - 17., 1.) * .30 + inkAt(off - 25., 1.) * .19 + inkAt(off - 34.5, 1.) * .1;
  float limit = mix(uWorldReach, uPatchReach, here.a) * uPpu;
  sea = mix(sea, vec3(.20, .45, .53), lines * .72 * smoothstep(limit, limit * .8, off));
  float surf = 1.9 + sin(uTime * 1.1 + g1.b * 17.) * .9 * uCalm;
  sea = mix(sea, vec3(1.), .8 * (1. - smoothstep(surf - .8, surf + .9, off)));
  // Swell, and the sun on it
  vec2 drift = vec2(uTime * .10, uTime * .045) * uCalm;
  float a = grain(vP + drift * 7. / uPpu * 4., 420.).r, b = grain(vP * 1.31 - drift * 5. / uPpu * 4. + 3.1, 420.).g;
  float swell = a + b - 1.;
  float open = smoothstep(4., 26., off);
  sea += swell * .05 * open;
  sea = mix(sea, vec3(1.), smoothstep(.30, .42, swell) * .34 * open);

  // Land
  float h = here.g;
  vec3 ground = mix(vec3(.965, .926, .834), vec3(.925, .855, .714), smoothstep(.05, .42, h));
  ground = mix(ground, vec3(.855, .741, .573), smoothstep(.36, .72, h));
  ground = mix(ground, vec3(.957, .929, .871), smoothstep(.78, .95, h));
  float lit = (here.b - .502) * 2.;
  ground = mix(ground, vec3(.447, .322, .216), clamp(-lit, 0., 1.) * .62);
  ground = mix(ground, vec3(1., .992, .957), clamp(lit, 0., 1.) * .55);
  ground *= .985 + (g2.r - .5) * .10 + (g1.b - .5) * .05;
  // A brush of ochre inside the shore, as on hand-coloured charts
  ground = mix(ground, vec3(.851, .690, .463), .42 * (1. - smoothstep(0., 11., d + wobble * 1.4)));

  // The land lies on the sheet with a little thickness
  float over = sheet(p + vec2(-3.2, 4.2) / uPpu).r * uPpu;
  sea *= 1. - .26 * smoothstep(-2.5, 3., over) * (1. - land);
  vec3 c = mix(sea, ground, land);
  c = mix(c, vec3(.30, .22, .16), inkAt(d + .2, 1.15) * .82);

  // Lines of the compass, meridians and parallels
  float lat = 2. * atan(exp(vP.y * .0174532925)) * 57.2957795 - 90.;
  float every = uPpu < 13. ? 30. : uPpu < 48. ? 10. : uPpu < 130. ? 5. : 1.;
  vec2 net = vec2(vP.x, lat) / every, nf = abs(fract(net - .5) - .5) / fwidth(net);
  float mesh = max(1. - smoothstep(.2, 1., nf.x), 1. - smoothstep(.2, 1., nf.y));
  c = mix(c, vec3(.17, .36, .42), mesh * mix(.23, .11, land));
  vec2 r = vP - uRose; r.x = mod(r.x + 180., 360.) - 180.;
  float reach = length(r), point = atan(r.y, r.x) / .39269908, ray = abs(fract(point - .5) - .5) * .39269908 * reach * uPpu;
  c = mix(c, vec3(.60, .27, .18), (1. - smoothstep(.2, 1.1, ray)) * .17 * uRhumb * (1. - land) * smoothstep(17., 21., reach) * smoothstep(170., 60., reach));

  // The edge of the sheet: a ruled border counted off in degrees, then bare paper
  float edge = min(top - vP.y, vP.y - bottom) * uPpu;
  vec3 paper = vec3(.965, .933, .855) * (.985 + (g2.r - .5) * .07 + (g1.r - .5) * .03);
  float ruled = step(.5, fract(vP.x / (every * (every > 9. ? 2. : 1.)) )) ;
  vec3 frame = mix(vec3(.24, .20, .17), paper, ruled);
  frame = mix(frame, vec3(.24, .20, .17), max(inkAt(edge + 1., 1.4), inkAt(edge + 8., 1.4)));
  c = mix(c, edge > -8.6 ? frame : mix(paper, vec3(.24, .20, .17), inkAt(edge + 12.5, 1.1) * .8), smoothstep(.5, -.5, edge));

  // Paper, and daylight from the upper left
  c *= .992 + (g2.g - .5) * .055;
  c *= 1.035 - .11 * smoothstep(.1, 1.25, length(gl_FragCoord.xy / uView - vec2(0., 1.)));
  gl_FragColor = vec4(c, 1.);
}`

const place = `
attribute vec4 at; attribute vec4 way; // x, y, heading, length | pace, size, seed, tone
vec2 turned(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(v.x * c + v.y * s, -v.x * s + v.y * c); }
`
/** Ships and gates. In the plane, +z on the model is starboard; chart y runs to -z in the scene. */
export const shipVertex = `${place}
attribute vec3 color; attribute float tint;
varying vec3 vColour; uniform float uTime, uCalm, uShadow;
vec3 paint(float n) {
  return n < .17 ? vec3(.80, .29, .20) : n < .34 ? vec3(.93, .70, .33) : n < .5 ? vec3(.22, .46, .55) : n < .66 ? vec3(.90, .88, .82) : n < .82 ? vec3(.36, .58, .50) : vec3(.79, .49, .32);
}
void main() {
  vec3 p = position; float size = at.w * way.y, a = at.z;
  float roll = sin(uTime * 1.3 + way.z * 40.) * .05 * uCalm * (1. - way.w);
  p.y += p.z * roll;
  vec2 q = turned(p.xz, a);
  vec3 w = vec3(at.x + q.x * size, p.y * size, -at.y + q.y * size);
  vec2 nq = turned(normal.xz, a);
  vec3 n = vec3(nq.x, normal.y, nq.y);
  if (uShadow > .5) { w.xz += w.y * vec2(.95, .95); w.y = 0.; vColour = vec3(0.); }
  else {
    float light = .60 + .52 * max(0., dot(n, normalize(vec3(-.48, .74, -.46))));
    vec3 base = tint > .5 ? paint(fract(way.z * 7.31 + tint * .3819)) : color;
    vColour = mix(base, vec3(.93, .90, .84), way.w * .55) * light;
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
}`
export const shipFragment = `varying vec3 vColour; uniform float uShadow, uFade;
void main() { gl_FragColor = uShadow > .5 ? vec4(.07, .16, .20, .30 * uFade) : vec4(vColour, uFade); }`

export const wakeVertex = `${place}
varying vec2 vQ; varying float vPace, vSeed;
void main() {
  vQ = vec2(mix(-3.6, .56, uv.x), (uv.y - .5) * 1.5); vPace = way.x * smoothstep(.2, .9, way.y); vSeed = way.z;
  vec2 q = turned(vQ, at.z) * at.w * way.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(at.x + q.x, 0., -at.y + q.y, 1.);
}`
/** Foam from the bow, the two arms of the wake, and the churned water astern. */
export const wakeFragment = `varying vec2 vQ; varying float vPace, vSeed; uniform sampler2D uGrain; uniform float uTime, uFade;
void main() {
  float back = .44 - vQ.x, v = abs(vQ.y), life = 1. - clamp(back / 3.9, 0., 1.);
  vec4 n = texture2D(uGrain, vec2(vQ.x * .32 + uTime * .22, vQ.y * .5 + vSeed * 9.)), m = texture2D(uGrain, vec2(vQ.x * .11 + uTime * .08, vQ.y * .35 + vSeed * 5.));
  float arm = .045 + back * .155, wide = .022 + back * .034;
  float arms = smoothstep(wide, 0., abs(v - arm)) * smoothstep(-.04, .10, back) * life * life * (.45 + n.r * .95);
  float churn = smoothstep(.115 + back * .02, .02, v) * smoothstep(.82, 1.05, back) * pow(life, 1.35) * (.35 + m.g * 1.05);
  float skirt = smoothstep(.055, .0, v - .105) * smoothstep(-.03, .06, back) * smoothstep(1.12, .9, back) * .6;
  float a = clamp(arms * .95 + churn * .95 + skirt, 0., 1.) * clamp(vPace, 0., 1.);
  if (a < .01) discard;
  gl_FragColor = vec4(1., 1., .985, a * .92 * uFade);
}`

/** A course drawn in pencil. */
export const courseVertex = `attribute vec2 across; attribute float side, run; uniform float uPpu, uWide; varying float vRun, vSide;
void main() { vRun = run; vSide = side; vec3 p = position + vec3(across.x, 0., -across.y) * side * uWide / uPpu; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`
export const courseFragment = `varying float vRun, vSide; uniform float uPpu, uDrawn, uAlpha, uDash; uniform vec3 uInk; uniform sampler2D uGrain;
void main() {
  float px = vRun * uPpu, g = texture2D(uGrain, vec2(px * .013, vSide * .21)).r;
  float body = smoothstep(1., .45, abs(vSide)) * (.62 + g * .7) * step(vRun, uDrawn);
  if (uDash > 0.) body *= smoothstep(.62, .56, fract(px / uDash));
  if (body < .02) discard;
  gl_FragColor = vec4(uInk, clamp(body, 0., 1.) * uAlpha);
}`
export const decalVertex = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`
export const decalFragment = `varying vec2 vUv; uniform sampler2D uMap; uniform float uAlpha; void main() { vec4 c = texture2D(uMap, vUv); gl_FragColor = vec4(c.rgb / max(c.a, .001), c.a * uAlpha); }`
