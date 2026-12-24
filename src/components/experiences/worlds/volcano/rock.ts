/** What the cut shows: layer upon layer of old lava and ash, older ground below, and the place where the melt waits. Colours are chosen, the order of things is not; see SOURCE.md. */
export const rockGlsl = /* glsl */`
uniform sampler3D uNoise, uCells; uniform float uTime, uHot;
float rhash(float n) { return fract(sin(n * 127.1 + 11.7) * 43758.5453); }
float rn(vec3 p) { return texture(uNoise, p).r; }
/** Layers of a cone that grew by piling up. r is the way out from the middle, y is up, in kilometres. */
vec3 rockLayers(float r, float y, float side, out float bump) {
  vec3 q = vec3(r, y, side * 3.7); float warp = rn(q * .21) - .5, warp2 = rn(q * .83 + 3.) - .5, step_ = length(fwidth(q)), fine = rn(q * 3.1) - .5, grit = (rn(q * 11.) - .5) * smoothstep(.10, .03, step_ * 11.), speck = (texture(uNoise, q * 23.).g - .5) * smoothstep(.10, .03, step_ * 23.); vec3 c; bump = grit * .5 + speck * .5;
  float cone = (y + .12) * exp(r / 3.35) + warp * .30 + warp2 * .07, deep = smoothstep(.06, -.10, y + warp * .22 - .05);
  // Above the old ground: lava that ran down the outside, and ash that fell in between.
  { float t = cone * 8.5 + (rn(vec3(r * .35, .2, side)) - .5) * 1.2, id = floor(t), f = t - id, kind = rhash(id), next = rhash(id + 40.), lens = smoothstep(.40, .56, rn(vec3(r * .32, id * 1.7, side))) * step(.42, kind); float lava = smoothstep(.0, .06, lens * .92 - abs(f - .5) * 2. + fine * .22);
    vec3 ash = mix(vec3(.50, .36, .22), vec3(.66, .52, .36), next); if (next > .72) ash = vec3(.52, .20, .11); if (next < .16) ash = vec3(.36, .33, .37); if (next > .42 && next < .5) ash = vec3(.80, .71, .55);
    float beds = rn(vec3(r * .22, t * .83, side)) + .45 * (rn(vec3(r * .5, t * 2.7, side + .3)) - .5); ash *= .52 + .95 * beds + fine * .45;
    vec3 flow = mix(vec3(.145, .135, .150), vec3(.225, .175, .165), next); float crack = abs(fract(r * 19. + fine * 3.4 + warp2 * 5. + rhash(id) * 9.) - .5); flow *= .66 + .40 * smoothstep(.0, .16, crack + fine * .12) + grit * 1.1 + fine * .4; flow = mix(flow, vec3(.40, .125, .07), smoothstep(.30, .10, f + fine * .5) * .8);
    c = mix(ash, flow, lava); float seam = min(f, 1. - f) / 8.5; c *= mix(.62, 1., smoothstep(.0, .012, seam * exp(-r / 3.35))); bump += lava * .5 + beds * .3; }
  if (deep > 0.) {
    // The ground that was here before the mountain: beds laid down in water, bent a little, then hard old rock.
    float fold = y + .20 * sin(r * .62 + side * 1.3 + .4) + warp * .34 + warp2 * .05 + .30 * exp(-r * 1.1), t = fold * 4.6 + (rn(vec3(r * .13, .4, side)) - .5) * 1.1, id = floor(t), f = t - id, k = rhash(id + 71.); vec3 bed = k < .3 ? vec3(.22, .29, .32) : k < .55 ? vec3(.55, .42, .27) : k < .78 ? vec3(.37, .22, .19) : vec3(.62, .55, .44);
    float lam = rn(vec3(r * .17, t * 1.3, side)) + .5 * (rn(vec3(r * .4, t * 4.1, side)) - .5); bed *= .50 + .95 * lam + fine * .4 + grit * .3; bed *= mix(.6, 1., smoothstep(0., .07, min(f, 1. - f)));
    float swirl = rn(vec3(r * .45 + warp * 1.6, fold * 1.9 + warp2 * .5, side)) + .5 * (rn(vec3(r * 1.1 + warp * 2.2, fold * 5.2, side)) - .5); vec3 old = mix(vec3(.17, .125, .150), vec3(.40, .285, .275), smoothstep(.32, .68, swirl)); old = mix(old, vec3(.62, .50, .46), smoothstep(.62, .70, swirl) * .55); old = mix(old, vec3(.55, .43, .41), smoothstep(.14, .34, speck) * .35); old *= .82 + grit * .9 + fine * .5;
    c = mix(c, mix(bed, old, smoothstep(-.95, -1.25, y + warp * .5)), deep); }
  // Cracks that once carried melt and froze shut.
  for (int k = 0; k < 4; k++) { float f = float(k), lean = .30 + f * .37 + side * .11, d = abs(r - lean * (y + 2.0) * .8 - .1 - warp2 * .5) * .8, w = .017 + .012 * rhash(f + side * 5.); if (k == 3) d = abs(y + .62 + warp * .5 - r * .05) + max(0., r - 2.6); c = mix(c, vec3(.17, .185, .175) * (.9 + grit), smoothstep(w, w * .55, d) * step(rhash(f * 3. + side), .8)); }
  return c;
}
/** Red heat, by a temperature between 0 and 1. */
vec3 ember(float t) { t = clamp(t, 0., 1.); return vec3(1.75, .37, .040) * t * t + vec3(1.0, .82, .24) * t * t * t * t * t * 1.25; }`
