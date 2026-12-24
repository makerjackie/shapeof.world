/** Draws one flat crystal as clear ice: every ray is bent on its way in and again on its way out, and ends somewhere in the evening sky. */
import * as T from 'three'
import type { Form } from './form'
import { SKY } from './light'
import { Fill, over } from './stage'

export type Pose = { turn: T.Matrix3; away: number; /** Middle of the crystal on the screen, -1 to 1. */ x: number; y: number }

export class Plate {
  readonly uniforms: Record<string, T.IUniform> = {
    uForm: { value: null }, uWhole: { value: 0 }, uScale: { value: 1 }, uTurn: { value: new T.Matrix3() }, uEye: { value: new T.Vector3() }, uLens: { value: new T.Vector2() }, uMiddle: { value: new T.Vector2() },
    uThick: { value: 0.02 }, uTexel: { value: 1 / 1024 }, uLod: { value: 0 }, uSun: { value: new T.Vector3(0.12, -0.06, -1).normalize() }, uDusk: { value: 1 }, uAge: { value: 1 }, uFilm: { value: 1 }, uShow: { value: 1 }, uLift: { value: 0 }, uBehind: { value: null }, uSee: { value: 0 }, uLook: { value: 0 },
  }
  private fill: Fill
  constructor(steps: number) {
    this.fill = new Fill(/* glsl */`#define STEPS ${steps}
${SKY}
uniform sampler2D uForm; uniform float uWhole, uScale, uThick, uTexel, uLod, uAge, uFilm, uShow, uLook, uLift, uSee; uniform sampler2D uBehind; uniform mat3 uTurn; uniform vec3 uEye; uniform vec2 uLens, uMiddle; varying vec2 vUv;
vec2 at(vec2 p) { p *= uScale; return mix(p, p * .5 + .5, uWhole); }
vec4 soft(vec2 p, float lod) { vec2 q = abs(p * uScale); return textureLod(uForm, at(p), uLod + lod) * step(max(q.x, q.y), .995); }
vec4 form(vec2 p) { return soft(p, 0.); }
/** Half the thickness at p. Edges are rounded off, first sharply, then over about the thickness of the ice. */
float tall(vec2 p) {
  float near = clamp(form(p).g * 2. - 1., 0., 1.), wide = clamp(soft(p, 2.4).g * 2.2 - 1.1, 0., 1.), a = soft(p, 1.3).a, b = soft(p, 3.2).a;
  return uThick * (.5 + .55 * (a - 1.) + .3 * (b - 1.)) * (.5 * sqrt(near * (2. - near)) + .5 * sqrt(wide * (2. - wide)));
}
vec3 facing(vec2 p, float s) { float e = uTexel / uScale * 1.3 * exp2(uLod); vec2 g = vec2(tall(p + vec2(e, 0.)) - tall(p - vec2(e, 0.)), tall(p + vec2(0., e)) - tall(p - vec2(0., e))) / (2. * e); return normalize(vec3(-g, 1.) * vec3(1., 1., s)); }
vec3 world(vec3 v) { return uTurn * v; }
float mirror(float c) { float r = .0181; return r + (1. - r) * pow(clamp(1. - c, 0., 1.), 5.); }
vec3 rainbow(float microns, float c) {
  // Two reflections from the faces of a thin gap of air, added as waves, for red, green and blue light.
  vec3 turns = 2. * microns * c / vec3(.61, .54, .46), fade = exp(-pow(turns * .26, vec3(2.)));
  return 1. - cos(6.2831853 * turns) * fade;
}
void main() {
  vec2 s = (vUv * 2. - 1. - uMiddle) * uLens; vec3 rd = normalize(vec3(s, -1.)) * uTurn, ro = uEye * uTurn - vec3(0., 0., uLift);
  float top = uThick * 1.9, side = rd.z < 0. ? 1. : -1., t0 = (side * top - ro.z) / rd.z, t1 = (-side * top - ro.z) / rd.z;
  vec2 lim = (ro + rd * mix(t0, t1, .5)).xy; if (dot(lim, lim) * uScale * uScale > 1.7) discard;
  float t = t0, dt = (t1 - t0) / float(STEPS), hit = -1.; vec3 p;
  for (int k = 0; k <= STEPS; k++) { p = ro + rd * t; if (form(p.xy).g > .5 && abs(p.z) < tall(p.xy)) { hit = t; break; } t += dt; }
  // Cover from the sheet through the middle gives a clean outline; the walls add the rest.
  float cover = form(lim).g, wide = max(fwidth(cover), 1e-3), flat_ = clamp((cover - .5) / wide + .5, 0., 1.);
  if (hit < 0.) { if (flat_ <= 0.) discard; t = mix(t0, t1, .5); p = ro + rd * t; }
  else { float a = t - dt, b = t; for (int k = 0; k < 5; k++) { float m = .5 * (a + b); p = ro + rd * m; if (abs(p.z) < tall(p.xy) && form(p.xy).g > .5) b = m; else a = m; } t = b; p = ro + rd * t; flat_ = 1.; }
  float up = p.z >= 0. ? 1. : -1.; if (hit < 0.) up = side;
  vec3 n = facing(p.xy, up); if (dot(n, rd) > 0.) n = normalize(n - rd * (dot(n, rd) + .02));
  float c1 = clamp(-dot(rd, n), 0., 1.), shine = mirror(c1); vec3 back = reflect(rd, n), inside = refract(rd, n, 1. / 1.31);
  // Across the ice to the other face.
  float down = -up, len = 0.; for (int k = 0; k < 3; k++) { vec3 q = p + inside * len; len = clamp((down * tall(q.xy) - p.z) / (abs(inside.z) < .08 ? .08 * sign(inside.z + 1e-6) : inside.z), 0., uThick * 9.); }
  vec3 q = p + inside * len, m = facing(q.xy, down); if (dot(m, inside) < 0.) m = normalize(m - inside * (dot(m, inside) - .02));
  vec3 light = vec3(0.);
  // Red bends a little less than blue; the difference is drawn four times too large so that it can be seen.
  for (int k = 0; k < 3; k++) {
    float nn = 1.29 + .02 * float(k); vec3 pick = vec3(k == 0, k == 1, k == 2), o = refract(inside, -m, nn); float keep = 1.;
    if (dot(o, o) < .01) { vec3 r = reflect(inside, -m); vec3 w = facing(q.xy + r.xy * uThick * 2., -down); o = refract(r, -w, nn); keep = .8; if (dot(o, o) < .01) { o = r; keep = .55; } }
    else keep = 1. - mirror(clamp(dot(o, m), 0., 1.));
    vec3 d = world(o), far = sky(d) + sun(d, .05);
    // What stands behind the plate is seen through it, shifted by the bend.
    if (uSee > .5) { vec2 off = d.xy / max(-d.z, .2) - s, uv = vUv + off * .5 / uLens * .25; far = mix(far, texture2D(uBehind, uv).rgb, smoothstep(.3, .12, length(off))); }
    light += pick * keep * far;
  }
  light *= (1. - shine) * mix(vec3(1.), vec3(.93, .975, 1.), clamp(len / uThick * .3, 0., 1.));
  vec3 rb = world(back); vec3 front = sky(rb) + sun(rb, .06); light += shine * front;
  // The far face mirrors the front light too, through the ice.
  vec3 r2 = refract(reflect(inside, -m), -n, 1.31); if (dot(r2, r2) > .01) { vec3 d2 = world(r2); light += .03 * (sky(d2) + sun(d2, .06)); }
  // A thin gap of air between two layers near the middle, as in many plates: it shows the colours of a soap film.
  float gap = soft(p.xy, 3.5).b / max(uAge, 1e-3), where = smoothstep(.42, .1, gap) * smoothstep(.6, .95, soft(p.xy, 3.).g);
  light += uFilm * where * rainbow(.16 + gap * 2.1 + .1 * soft(p.xy, 2.).a, c1) * front * .055;
  if (uLook > .5) light = uLook < 1.5 ? n * .5 + .5 : uLook < 2.5 ? vec3(tall(p.xy) / uThick) : vec3(soft(p.xy, 0.).b / uAge);
  gl_FragColor = vec4(min(light, vec3(40.)), 1.) * flat_ * uShow;
}`, this.uniforms, over)
  }
  draw(gl: T.WebGLRenderer, form: Form, pose: Pose, lens: T.Vector2, cellsPerUnit: number, tall: number, { show = 1, lift = 0, behind = null as T.Texture | null } = {}) {
    const u = this.uniforms; u.uForm.value = form.target.texture; u.uWhole.value = form.whole ? 1 : 0; u.uScale.value = cellsPerUnit / form.reach; u.uTexel.value = (form.whole ? 2 : 1) / form.size
    // Texels of the form under one pixel of the screen.
    u.uLod.value = Math.max(0, Math.log2(((form.size / (form.whole ? 2 : 1)) * u.uScale.value * 2 * lens.y * pose.away) / tall))
    u.uTurn.value.copy(pose.turn); u.uEye.value.set(0, 0, pose.away); u.uLens.value.copy(lens); u.uMiddle.value.set(pose.x, pose.y); u.uShow.value = show; u.uLift.value = lift; u.uBehind.value = behind; u.uSee.value = behind ? 1 : 0; this.fill.draw(gl)
  }
  dispose() { this.fill.dispose() }
}

export class Backdrop {
  readonly uniforms: Record<string, T.IUniform> = { uSun: { value: new T.Vector3(0.12, -0.06, -1).normalize() }, uDusk: { value: 1 }, uLens: { value: new T.Vector2() }, uMiddle: { value: new T.Vector2() }, uTime: { value: 0 }, uLand: { value: 0 }, uFlakes: { value: 1 } }
  private fill = new Fill(/* glsl */`${SKY}
uniform vec2 uLens, uMiddle; uniform float uTime, uLand, uFlakes; varying vec2 vUv;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
/** Snow far behind, out of focus: every flake is a soft disc of the light around it. */
float snow(vec2 p, float size, float wide, float fall) {
  p.y += uTime * fall; p.x += sin(uTime * .11 + p.y * 1.7) * .06; vec2 c = floor(p / size), sum = vec2(0.); float all = 0.;
  for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) { vec2 k = c + vec2(a, b); float h = hash(k), g = hash(k + 7.7), r = wide * (.55 + .75 * g); if (h > .62) continue; vec2 at = (k + .5 + (vec2(hash(k + 1.3), hash(k + 2.9)) - .5) * .8) * size; float d = length(p - at) / r; all += (smoothstep(1., .82, d) * (.62 + .38 * d * d)) * (.35 + .65 * g); }
  return all;
}
void main() {
  vec2 s = (vUv * 2. - 1. - uMiddle) * uLens; vec3 d = normalize(vec3(s, -1.)); vec3 c = dusk(d) * .8;
  float far = snow(s, .05, .0062, .006), mid = snow(s + 3.1, .115, .016, .013), near = snow(s + 9.4, .3, .043, .03);
  vec3 lit = dusk(normalize(d + vec3(0., .12, 0.))) * .55 + vec3(.05, .08, .14);
  c += lit * (far * .3 + mid * .3 + near * .2) * uFlakes;
  if (uLand > .001) {
    // The edge of a wood in the last light, row behind row, each one paler than the one before it.
    vec2 q = (vUv * 2. - 1.) * uLens / uLens.y; vec3 w = c;
    for (int k = 0; k < 4; k++) {
      float f = float(k), wide = mix(.055, .21, f / 3.), x = q.x / wide + f * 17.3, base = -.50 - .115 * f + .06 * sin(q.x * (1.1 + f * .5) + f * 2.), top = -9.;
      for (int n = -1; n <= 1; n++) { float id = floor(x) + float(n), h = hash(vec2(id, f + 3.)), cx = id + .5 + (hash(vec2(id, f + 9.)) - .5) * .7, high = wide * (1.5 + 2.3 * h), y = (q.y - base) / high, dx = abs(x - cx); float tier = fract(clamp(y, 0., .999) * (5. + 3. * h)), half_ = (1. - y) * .52 * (.62 + .38 * (1. - tier)); top = max(top, smoothstep(.10, -.02, dx - half_) * step(y, 1.) * step(-1., y)); }
      float in_ = max(top, smoothstep(.03, -.01, q.y - base)); vec3 dark = mix(vec3(.10, .115, .24) + c * .34, vec3(.008, .013, .03), smoothstep(-.4, 3., f)); w = mix(w, dark, clamp(in_, 0., 1.) * mix(.62, .97, f / 3.));
    }
    c = mix(c, w, uLand);
  }
  gl_FragColor = vec4(c, 1.);
}`, this.uniforms)
  draw(gl: T.WebGLRenderer, lens: T.Vector2, x: number, y: number) { this.uniforms.uLens.value.copy(lens); this.uniforms.uMiddle.value.set(x, y); this.fill.draw(gl) }
  dispose() { this.fill.dispose() }
}
