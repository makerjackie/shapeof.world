/** Every surface breathes the same air: one haze, one sun, one patch of sky. Colours are linear until the last pass. */
import { BELTS, METRES_PER_DEGREE } from '../model'
import { DWARF, TIP } from './trees'

export const air = /* glsl */`
  uniform vec3 uSun, uSunCol, uSkyCol, uHazeCool, uHazeWarm; uniform vec4 uAir; // clear, low, scale, cloud around the camera
  uniform float uTime, uWind, uWarm;
  float hash(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  // Both kinds of noise are worked out once and looked up: red has four sizes added together, green has one.
  uniform sampler2D uNoise;
  float noise(vec2 p) { return texture2D(uNoise, p / 32.).g; }
  float fbm(vec2 p) { return texture2D(uNoise, p / 32.).r; }
  vec3 haze(vec3 rd) {
    float mu = max(dot(rd, uSun), 0.), low = 1. - smoothstep(-.05, .4, rd.y);
    return mix(uHazeCool, uHazeWarm, clamp(pow(mu, 5.) * .85 + low * .1, 0., 1.)) + uSunCol * (.05 * pow(mu, 9.) + .10 * pow(mu, 60.));
  }
  float depth(vec3 ro, vec3 rd, float t) {
    float k = rd.y / uAir.z, f = abs(k * t) < .001 ? t : (1. - exp(-k * t)) / k;
    return t * (uAir.x + uAir.w) + uAir.y * exp(-(ro.y - 700.) / uAir.z) * f;
  }
  vec3 inAir(vec3 colour, vec3 at) {
    vec3 d = at - cameraPosition; float t = length(d); vec3 rd = d / t;
    vec3 clear = exp(-depth(cameraPosition, rd, t) * vec3(.78, 1., 1.3));
    return colour * clear + haze(rd) * (1. - clear);
  }
`
const belts = /* glsl */`
  const float BROAD = ${BELTS.conifer.toFixed(1)}, CONIFER = ${BELTS.birch.toFixed(1)}, LINE = ${BELTS.tundra.toFixed(1)}, LIFT = ${METRES_PER_DEGREE.toFixed(1)};
`
/** How the land runs across the view at a plant, so that what creeps can follow it. */
const lie = /* glsl */`
  uniform sampler2D uHeights; uniform vec4 uRegion;
  float lie(vec2 p, vec2 side) { vec2 s = side * 30.; return (texture2D(uHeights, (p + s - uRegion.xy) / uRegion.zw).r - texture2D(uHeights, (p - s - uRegion.xy) / uRegion.zw).r) / 60.; }
`

export const treeVertex = /* glsl */`
  attribute vec3 aRoot; attribute vec4 aDice; attribute vec3 aGround; // sun, open, size
  varying vec2 vUv; varying vec3 vAt; varying vec4 vLit; varying vec3 vTint;
  uniform vec4 uGrid; uniform vec2 uNear;
  ${air}${belts}${lie}
  // The west wind, on its way to the lake.
  const vec2 WIND = vec2(-.38, -.925);
  void main() {
    float cool = aRoot.y - uWarm * LIFT, e = cool + (aDice.w - .5) * mix(120., 44., smoothstep(1800., 1950., cool)), kind, tall, keep = 1., r = aDice.x;
    if (e < BROAD) {
      kind = r < .36 ? 0. : r < .63 ? 1. : r < .82 ? 2. : 3.;
      tall = (kind > 2.5 ? 31. : kind > 1.5 ? 20. : 24.) * (1. - .12 * smoothstep(700., BROAD, e)) * (1. - smoothstep(BROAD - 24., BROAD, e));
    } else if (e < CONIFER) {
      kind = r < .5 ? 4. : r < .82 ? 5. : 6.;
      tall = mix(27., 14., smoothstep(BROAD, CONIFER, e)) * (kind > 4.5 && kind < 5.5 ? .86 : 1.) * smoothstep(BROAD, BROAD + 24., e) * (1. - smoothstep(CONIFER - 22., CONIFER, e));
    } else {
      kind = e > LINE - 120. + (r - .5) * 90. ? 8. : 7.;
      // The last birches stand in groups, with open ground between them.
      keep = 1. - .5 * smoothstep(LINE - 160., LINE + 10., e); keep *= mix(1., smoothstep(.34, .52, noise(aRoot.xz / 19.)), smoothstep(LINE - 130., LINE - 20., e));
      tall = (kind > 7.5 ? mix(3.5, 1.9, smoothstep(LINE - 130., LINE + 15., e)) : mix(10.5, 5., smoothstep(CONIFER, LINE - 80., e))) * smoothstep(CONIFER, CONIFER + 18., e) * (1. - smoothstep(LINE + 8., LINE + 24., e));
    }
    if (aDice.z > keep) tall = 0.;
    tall *= (.7 + .52 * aDice.y) * aGround.z;
    float row = kind > 6.5 ? floor(clamp((9. - tall) / 2.2, 0., 2.)) : floor(aDice.y * 2.999);
    vec3 away = aRoot - cameraPosition; float far = length(away.xz);
    if (kind > 7.5) row = floor(aDice.y * 2.999);
    tall *= kind > 7.5 ? smoothstep(5., 8., far) : smoothstep(uNear.x, uNear.y, far);
    vec2 side = normalize(vec2(-away.z, away.x));
    float frame = tall * 1.05, x = position.x * frame * .6667 * (aDice.z > keep * .5 ? 1. : -1.), y = position.y;
    // Birches lean with the wind whichever way they are looked at, so they are never mirrored by chance.
    float blow = -dot(side, WIND), lee = (blow < 0. ? -1. : 1.) * clamp(abs(blow) * 1.5, .42, 1.), sink = .5;
    if (kind > 6.5) { frame = tall * (row > 1.5 ? 2.2 : row > .5 ? 1.5 : 1.15); x = position.x * frame * .6667 * lee; }
    if (kind > 7.5) { float s = tall / ${DWARF.tall.toFixed(2)}; frame = s * ${DWARF.high.toFixed(2)}; x = (position.x * ${(DWARF.half * 2).toFixed(2)} - ${DWARF.root.toFixed(2)}) * s * lee; sink = .1; }
    vec3 at = aRoot + vec3(side.x * x, y * frame - sink, side.y * x);
    if (kind > 7.5) at.y += clamp(lie(aRoot.xz, side), -.9, .9) * x * .8;
    float gust = sin(uTime * .9 + aRoot.x * .021 + aRoot.z * .017) * .6 + sin(uTime * 2.1 + aRoot.x * .09) * .4;
    at.xz += side * (gust + .7) * uWind * y * y * frame * .018;
    vAt = at; vUv = (vec2(position.x + .5, y) + vec2(kind, row)) * uGrid.xy;
    float lone = max(aGround.y, smoothstep(6.5, 7.5, kind) * .9);
    vLit = vec4(aGround.x, mix(smoothstep(.2, .72, y), 1., lone), mix(mix(.3, 1., y), 1., lone * .7), y);
    float hue = fract(aDice.x * 37.7) - .5;
    vTint = vec3(1. + hue * .34, 1. + hue * .06, 1. - hue * .3) * (.84 + .34 * aDice.y) * (1. + .4 * step(6.5, kind) * smoothstep(250., 800., far));
    gl_Position = tall < .05 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(at, 1.);
  }`
export const treeFragment = /* glsl */`
  varying vec2 vUv; varying vec3 vAt; varying vec4 vLit; varying vec3 vTint;
  uniform sampler2D uSunMap, uSkyMap; uniform vec4 uGrid;
  ${air}
  void main() {
    vec2 uv = vUv; vec2 px = uv / uGrid.zw; float blur = max(0., .5 * log2(max(dot(dFdx(px), dFdx(px)), dot(dFdy(px), dFdy(px)))));
    float seen = texture2D(uSkyMap, uv).a * (1. + blur * .28);
    seen = (seen - .42) / max(fwidth(seen), .0001) + .5;
    if (seen < .02) discard;
    vec3 a = texture2D(uSunMap, uv).rgb, b = texture2D(uSkyMap, uv).rgb;
    vec3 colour = (a * a * uSunCol * vLit.x * vLit.y + b * b * uSkyCol * vLit.z) * vTint;
    gl_FragColor = vec4(inAir(colour, vAt), clamp(seen, 0., 1.));
  }`

export const groundVertex = /* glsl */`
  attribute float aSun; varying vec3 vAt, vN; varying float vSun;
  #ifdef FINE
  attribute float aBank; varying float vBank;
  #endif
  void main() {
    vAt = position; vN = normal; vSun = aSun; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
    #ifdef FINE
    vBank = aBank;
    #endif
  }`
export const groundFragment = /* glsl */`
  varying vec3 vAt, vN; varying float vSun; uniform vec3 uMiddle;
  #ifdef FINE
  varying float vBank; uniform vec2 uLook;
  #endif
  ${air}${belts}
  // Rounded crowns packed together, for the forest too far away to draw tree by tree.
  vec4 crowns(vec2 p) {
    vec2 i = floor(p), f = fract(p), to = vec2(0.); float d = 9., id = 0.;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); float h = hash(i + g); vec2 o = g + .5 + .8 * (vec2(h, fract(h * 57.3)) - .5) - f; float q = dot(o, o) * (.8 + .6 * fract(h * 13.7)); if (q < d) { d = q; id = h; to = o; } }
    return vec4(d, id, to);
  }
  // Two sizes of crown laid over each other, so no even grid of trees shows.
  vec4 canopy(vec2 p, float size) {
    p += (vec2(noise(p / 9.), noise(p / 9. + 31.)) - .5) * 6.;
    vec4 a = crowns(p / size), b = crowns(p / (size * .62) + 17.3); a.x = 1.05 - a.x * 2.1; b.x = .8 - b.x * 2.3 + .3 * (b.y - .5);
    return a.x > b.x ? a : b;
  }
  // Wind-carved ridges: long along the wind, sharp on the lee side.
  float carve(vec2 p) {
    vec2 q = vec2(dot(p, vec2(.38, .925)), dot(p, vec2(.925, -.38))); q.y += noise(q * vec2(.16, .3)) * 2.4;
    float a = noise(vec2(q.x * .23, q.y * 1.15)), b = noise(vec2(q.x * .7 + 9., q.y * 3.6));
    return pow(1. - abs(a * 2. - 1.), 1.7) * .24 + b * .06 + noise(q * vec2(.13, .2) + 4.) * .3;
  }
  // Noise laid on the slope from three sides, so cliffs do not smear it.
  float onto(vec3 at, vec3 w, float s) { return fbm(at.xz * s) * w.y + (w.x > .02 ? fbm(at.zy * s + 5.) * w.x : 0.) + (w.z > .02 ? fbm(at.xy * s + 9.) * w.z : 0.); }
  void main() {
    vec3 n = normalize(vN), rd = vAt - cameraPosition; float t = length(rd); rd /= t;
    vec3 w = pow(abs(n), vec3(3.)); w /= w.x + w.y + w.z;
    vec2 p = vAt.xz; float px = t * .0011;
    float broad = fbm(p / 170.), e = vAt.y + (broad - .47) * 230. - uWarm * LIFT, steep = 1. - n.y;
    float patchy = onto(vAt, w, 1. / 23.), fine = px < 1.4 ? mix(onto(vAt, w, 1.3), .47, smoothstep(.5, 1.4, px)) : .47, grit = px < .1 ? mix(onto(vAt, w, 7.), .47, smoothstep(.03, .1, px)) : .47;
    float forest = 1. - smoothstep(LINE - 110., LINE + 20., e), rough = fine - .47, bits = grit - .47;
    // Under the trees: needles, moss and shade.
    float far = smoothstep(160., 520., t);
    vec3 floor_ = mix(vec3(.042, .034, .018), vec3(.045, .072, .018), smoothstep(.36, .62, patchy + rough * .9)) * (1. + 2.2 * rough + 2. * bits);
    // The far canopy, in the colour of the belt it belongs to.
    vec3 leaf = mix(vec3(.066, .125, .026), vec3(.017, .040, .023), smoothstep(BROAD - 50., BROAD + 50., e));
    leaf = mix(leaf, vec3(.085, .145, .038), smoothstep(CONIFER - 45., CONIFER + 45., e));
    float sharp = 1. - smoothstep(.7, 2.6, px);
    if (forest * far * sharp > .004) {
      vec4 c = canopy(p, mix(5.6, 3.7, smoothstep(CONIFER - 60., LINE - 60., e))); float side = dot(c.zw, uSun.xz);
      leaf *= mix(1., clamp(.55 + .62 * smoothstep(-.35, .85, c.x) - .5 * side, .2, 1.7), sharp) * (.8 + .4 * mix(.5, c.y, sharp));
    }
    leaf *= (.72 + .6 * patchy) * mix(.66, 1.3, smoothstep(.3, .64, fbm(p / 12. + 3.)));
    vec3 wood = mix(floor_, leaf, far);
    // Above the trees: brown heath, green moss and pale lichen in patches, then gravel, then volcanic rock.
    float mat = onto(vAt, w, 1. / 8.) + rough * .34 + bits * .2; patchy += rough * .3 + bits * .22;
    vec3 heath = mix(vec3(.128, .112, .046), vec3(.074, .094, .032), smoothstep(.34, .62, patchy));
    heath = mix(heath, vec3(.115, .066, .036), smoothstep(.52, .66, mat) * .75);
    heath = mix(heath, vec3(.235, .215, .13), smoothstep(.55, .72, onto(vAt, w, 1. / 4.1) + rough * .4) * .6);
    heath *= 1. + 1.6 * rough + 1.6 * bits;
    // Close to, the heath is a mat of small stems with hollows in it.
    vec2 lump = vec2(0.); float close = 1. - smoothstep(.012, .06, px);
    if (close > .004) { vec2 q = p * 2.7 + rough * 1.5; float k = fbm(q), s = fbm(p * 11.); lump = vec2(k - fbm(q + vec2(.35, 0.)), k - fbm(q + vec2(0., .35))) * close; heath *= 1. + close * (1.6 * (k - .47) + 2.1 * (s - .47)); }
    vec3 stone = mix(vec3(.125, .115, .105), vec3(.265, .24, .20), smoothstep(.3, .66, onto(vAt, w, 1. / 34.))) * (1. + 2.2 * rough + 1.6 * bits);
    vec2 crag = vec2(0.); float gully = 0.;
    vec2 in_ = (p - uMiddle.xy) * vec2(1., uMiddle.z); float ring = length(in_), pit = 1. - smoothstep(1085., 1150., ring);
    if (pit > .01) {
      // The crater wall: dark lava, bands of ochre and rust, streaks washed down it, pale rubble at the foot.
      float a = atan(in_.y, in_.x) * 160., big = onto(vAt, w, 1. / 61.), mid = onto(vAt, w, 1. / 17.), streak = fbm(vec2(a * .8 + mid * 3., vAt.y / 190.)), wall = smoothstep(.24, .5, steep + (mid - .47) * .5);
      float grain = mid * .42 + streak * .34 + onto(vAt, w, 1. / 5.5) * .24; vec3 lava = mix(vec3(.088, .082, .08), vec3(.215, .195, .168), smoothstep(.34, .60, grain));
      lava = mix(lava, vec3(.255, .185, .11), smoothstep(.48, .70, big + (mid - .47) * .3) * .4); lava = mix(lava, vec3(.17, .098, .07), smoothstep(.52, .70, fbm(vec2(a / 30. + 7., vAt.y / 70.)) + (mid - .47) * .3) * .4);
      vec3 rubble = mix(vec3(.30, .275, .235), vec3(.17, .155, .135), smoothstep(.34, .64, streak * .6 + mid * .4));
      rubble = mix(rubble, vec3(.10, .115, .045), smoothstep(.5, .62, big) * .5 * (1. - smoothstep(2380., 2520., vAt.y)));
      stone = mix(stone, mix(rubble, lava, wall) * (1. + 1.2 * rough), pit); crag = vec2(mid - .47, big - .47) * pit * mix(.7, 2.6, wall); gully = pit * smoothstep(.60, .635, fbm(vec2(a / 6. + 3., vAt.y / 420.)) + (mid - .47) * .2 + .05 * smoothstep(2430., 2640., vAt.y)) * smoothstep(2290., 2400., vAt.y);
    }
    #ifdef FINE
    // Gravel underfoot at the top.
    vec4 chip = crowns(p * 8.5 + rough * 2.); float under = 1. - smoothstep(.007, .026, px); stone *= mix(.86, .5 + .55 * (1. - smoothstep(.05, .55, chip.x)) + .5 * (chip.y - .5), under);
    #endif
    float bare = smoothstep(.45, .62, steep * .95 + (patchy - .47) * .7 + (mat - .47) * .3 + smoothstep(LINE + 260., 2760., vAt.y) * .5 + pit * .34);
    // Low on the mountain only the steepest ground is bare.
    bare *= mix(.22, 1., max(smoothstep(LINE + 90., LINE + 380., vAt.y), smoothstep(.5, .6, steep)));
    vec3 open = mix(heath, stone, bare);
    // Last winter's snow stays in hollows until midsummer.
    float hollow = fbm(p / 105. + 9.), drift = smoothstep(2140., 2660., vAt.y - uWarm * LIFT * .9);
    float snow = smoothstep(.665, .685, hollow * .62 + drift * .3 + n.y * .07 + rough * .05 - .015 * vSun) * smoothstep(.1, .25, drift) * (1. - smoothstep(.40, .5, steep + rough * .1));
    // In the crater it lasts longest down the gullies.
    snow = max(snow, gully * (1. - smoothstep(.6, .72, steep)));
    #ifdef FINE
    float walk = length(p - uLook); snow = mix(smoothstep(-.012, .02, vBank + rough * .07 + bits * .04), snow, smoothstep(40., 80., walk));
    #endif
    vec3 colour = mix(open, wood, forest);
    vec3 m = normalize(n + (vec3(rough, 0., bits) * 2.2 + vec3(bits, 0., rough)) * (1. - forest * far) + vec3(crag.x, 0., crag.y) + vec3(lump.x, 0., lump.y) * (1. - bare * .6) * 2.6);
    float face = max(0., dot(m, uSun)), soft = forest * far;
    vec3 sun = uSunCol * vSun * mix(face, .16 + .62 * face, soft);
    vec3 sky = uSkyCol * (.42 + .58 * max(m.y, 0.)) * mix(1., .5, forest * (1. - far));
    colour = max(colour, 0.) * (sun + sky);
    if (snow > .003) {
      vec3 s = n; float shade = 1., ridge = 1. - smoothstep(.03, .16, px);
      if (ridge > .004) {
        float h = carve(p), k = .12; vec2 toSun = normalize(uSun.xz);
        s = normalize(n + vec3(h - carve(p + vec2(k, 0.)), 0., h - carve(p + vec2(0., k))) / k * ridge);
        shade = 1. - .75 * ridge * smoothstep(.0, .09, max(carve(p + toSun * .3) - h - .11, carve(p + toSun * .75) - h - .27));
      }
      // Sunlit snow is warm; its shadows hold the blue of the sky.
      vec3 white = vec3(.86, .88, .9) * (uSunCol * vSun * shade * max(0., dot(s, uSun)) * .8 + uSkyCol * vec3(.40, .47, .56) * (.5 + .5 * s.y));
      colour = mix(colour, white * (1. + .5 * rough * ridge), snow);
    }
    gl_FragColor = vec4(inAir(colour, vAt), 1.);
  }`

export const skyVertex = 'varying vec3 vRay; void main() { vRay = (modelMatrix * vec4(position, 1.)).xyz - cameraPosition; gl_Position = (projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.)).xyww; }'
export const skyFragment = /* glsl */`
  varying vec3 vRay; ${air}
  uniform vec3 uZenith;
  float range(float a, float seed, float high) { return high * (.35 + .9 * noise(vec2(a * 5. + seed, seed)) + .3 * noise(vec2(a * 17., seed + 3.)) + .1 * noise(vec2(a * 61., seed))); }
  vec3 heaven(vec3 rd) {
    float mu = max(dot(rd, uSun), 0.), up = max(rd.y, 0.);
    vec3 c = mix(haze(rd), uZenith, 1. - exp(-up * 3.1));
    vec2 p = rd.xz / (up + .16); float wisps = fbm(p * vec2(1.1, 3.4) + vec2(uTime * .003, 4.)), fine = fbm(p * vec2(4., 9.) + 7.);
    float cloud = smoothstep(.46, .82, wisps + fine * .22 - .08) * smoothstep(.03, .22, rd.y) * .62;
    c = mix(c, uHazeCool * .55 + uSunCol * (.10 + .22 * pow(mu, 6.)), cloud);
    return c + uSunCol * (pow(mu, 420.) * .9 + smoothstep(.99955, .9998, mu) * 9.);
  }
  void main() {
    vec3 rd = normalize(vRay), c = heaven(rd);
    // Ridges beyond the edge of the model, each paler than the one in front.
    float a = atan(rd.x, -rd.z), tip = cameraPosition.y * .000012;
    for (int i = 0; i < 3; i++) { float f = float(i), top = range(a, f * 9.1 + 2., .052 - f * .011) - .012 - tip; float in_ = 1. - smoothstep(top - .0016, top + .0016, rd.y); c = mix(c, mix(haze(rd) , vec3(.10, .17, .19), .34 - (2. - f) * .13), in_ * .85); }
    gl_FragColor = vec4(c, 1.);
  }`

/** A sea of cloud lying in the valleys, seen from below as a thin band and from above as a floor. */
export const cloudVertex = 'varying vec3 vAt; void main() { vAt = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.); }'
export const cloudFragment = /* glsl */`
  varying vec3 vAt; ${air}
  uniform sampler2D uHeights; uniform vec4 uRegion; uniform float uLayer, uMist, uUnder;
  void main() {
    vec2 p = vAt.xz + vec2(-uTime * 3.2, uTime * 1.1), uv = (vAt.xz - uRegion.xy) / uRegion.zw;
    float ground = texture2D(uHeights, clamp(uv, 0., 1.)).r, big = fbm(p / 900.), small = fbm(p / 210. + big * 2.);
    float body = big * .62 + small * .46, clear = vAt.y - ground;
    float cover = smoothstep(.40 + uLayer * .10, .64 + uLayer * .08, body + .16 * smoothstep(0., 420., clear));
    cover *= smoothstep(0., 70. + 90. * small, clear) * mix(1., 1. - smoothstep(60., 330., clear), uUnder);
    float edge = smoothstep(9000., 5200., length(vAt.xz - cameraPosition.xz)) , near = smoothstep(20., 260., length(vAt - cameraPosition));
    vec2 s = uSun.xz * 90.; float lit = clamp(.55 + (body - (fbm((p + s) / 900.) * .62 + fbm((p + s) / 210. + big * 2.) * .46)) * 3.2, 0., 1.3);
    vec3 d = normalize(vAt - cameraPosition); float mu = max(dot(d, uSun), 0.);
    vec3 colour = uSkyCol * (.72 + .3 * uLayer) + uSunCol * (.10 + .3 * lit + .3 * pow(mu, 8.));
    gl_FragColor = vec4(inAir(colour, vAt), cover * near * uMist * mix(.35, 1., edge));
  }`

export const lakeFragment = /* glsl */`
  varying vec3 vAt; ${air}
  uniform vec3 uZenith, uMiddle;
  void main() {
    vec3 rd = normalize(vAt - cameraPosition); vec2 p = vAt.xz; float t = length(vAt - cameraPosition);
    float w = noise(p / 7. + uTime * .5) + noise(p / 3.1 - uTime * .7), breeze = fbm(p / 260. + uTime * .01);
    vec3 n = normalize(vec3((w - 1.) * .05 * (.4 + breeze), 1., (noise(p / 5. + 9. + uTime * .4) - .5) * .07 * (.4 + breeze)));
    vec3 r = reflect(rd, n); float fresnel = .02 + .98 * pow(1. - max(0., dot(-rd, n)), 5.);
    vec3 mirror = mix(vec3(.10, .10, .095), mix(haze(r), uZenith, 1. - exp(-max(r.y, 0.) * 3.)), smoothstep(.27, .50, r.y + (fbm(vec2(p.x - p.y, p.x + p.y) / vec2(90., 700.)) - .47) * .34));
    vec3 deep = mix(vec3(.004, .034, .078), vec3(.010, .070, .105), breeze); deep = mix(deep, vec3(.05, .19, .18), smoothstep(610., 735., length((p - uMiddle.xy) * vec2(1., uMiddle.z)) + (breeze - .47) * 90.) * .8);
    vec3 colour = mix(deep * (uSkyCol * 1.05 + uSunCol * .14), mirror, clamp(fresnel * 1.5 + .05, 0., 1.)) + uSunCol * pow(max(0., dot(r, uSun)), 260.) * 1.5;
    gl_FragColor = vec4(inAir(colour, vAt), 1.);
  }`

/** Low plants and stones near the path. */
export const lowVertex = /* glsl */`
  attribute vec3 aRoot; attribute vec4 aDice; attribute vec2 aGround; // sun, size
  varying vec2 vUv; varying vec3 vAt; varying vec4 vLit; varying vec3 vTint; uniform vec4 uGrid;
  ${air}${belts}${lie}
  void main() {
    float e = aRoot.y + (aDice.w - .5) * 90. - uWarm * LIFT, kind, r = aDice.x;
    // Plants keep to patches of their own kind.
    float patch_ = noise(aRoot.xz / 7.); r = fract(patch_ * 2.3 + r * .42);
    if (e < BROAD + 60.) kind = r < .66 ? 0. : r < .74 ? 1. : 2.;
    else if (e < CONIFER + 40.) kind = r < .16 ? 0. : r < .9 ? 6. : r < .92 ? 1. : 2.;
    else if (e < LINE) kind = r < .16 ? 2. : r < .2 ? 1. : r < .62 ? 3. : 6.;
    else if (aRoot.y < 2550.) kind = r < .3 ? 3. : r < .6 ? 6. : r < .8 ? 4. : r < .86 ? 2. : r < .95 ? 7. : 5.;
    else kind = r < .08 ? 3. : r < .36 ? 6. : r < .7 ? 4. : r < .76 ? 2. : r < .92 ? 7. : 5.;
    float tall = (kind < .5 ? .8 : kind < 1.5 ? (e > CONIFER ? .8 : 1.35) : kind < 2.5 ? .3 : kind < 3.5 ? .62 : kind < 4.5 ? .42 : kind < 5.5 ? .36 : kind < 6.5 ? .44 : .38) * (.65 + .7 * aDice.y) * aGround.y;
    if (e > LINE) tall *= (1. - .25 * smoothstep(2380., 2660., e)) * step(aDice.z, 1.1 - .72 * smoothstep(2200., 2600., e)) * step(.34 - .2 * smoothstep(2650., 2690., aRoot.y), noise(aRoot.xz / 11. + 40.));
    vec3 away = aRoot - cameraPosition; float far = length(away.xz);
    tall *= smoothstep(1.2, 2.6, far) * (1. - smoothstep(60., 125., far));
    vec2 side = normalize(vec2(-away.z, away.x)); float x = position.x * tall * .85, y = position.y;
    // Mats spread wide and lie back on the slope; ferns, sedges and poppies stand.
    float lies = step(2.5, kind) * (1. - step(4.5, kind)) + step(5.5, kind), lean = kind < .5 ? .5 : mix(.2, .72, lies), up = (y - .09) * tall * 1.18; x *= kind < .5 ? 1.45 : mix(kind < 1.5 && e > CONIFER ? 1.75 : 1.1, 1.5, lies);
    vec3 at = aRoot + vec3(side.x * x, up * cos(lean) - .02, side.y * x); at.xz += normalize(away.xz) * up * sin(lean);
    if (aRoot.y < 2600.) at.y += clamp(lie(aRoot.xz, side), -.9, .9) * x * mix(.6, 1., lies);
    at.xz += side * sin(uTime * 2.6 + aRoot.x * .6 + aRoot.z * .4) * uWind * y * y * tall * .05;
    vAt = at; vUv = (vec2(position.x + .5, y) + vec2(kind, 0.)) * uGrid.xy;
    vLit = vec4(aGround.x, smoothstep(0., .55, y), mix(.42, 1., y), y);
    vTint = vec3(.86 + .28 * aDice.y);
    gl_Position = tall < .03 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(at, 1.);
  }`
export const stoneVertex = /* glsl */`
  attribute vec4 aRoot; attribute vec4 aDice; varying vec3 vAt, vN; varying float vSun;
  void main() {
    float a = aDice.x * 6.28, c = cos(a), s = sin(a); mat2 m = mat2(c, s, -s, c); vec3 p = position * vec3(1., .5 + .4 * aDice.y, .75 + .3 * aDice.z), n = normal;
    p.xz = m * p.xz; n.xz = m * n.xz; vAt = aRoot.xyz + p * aRoot.w; vN = n; vSun = aDice.w; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
  }`
export const stoneFragment = /* glsl */`
  varying vec3 vAt, vN; varying float vSun; ${air}
  void main() {
    vec3 n = normalize(normalize(vN) + normalize(cross(dFdx(vAt), dFdy(vAt))) * 1.4); float g = fbm(vAt.xz * 5. + vAt.y * 4.), l = noise(vAt.xz * 9. + vAt.y * 11.);
    n = normalize(n + (vec3(g, noise(vAt.zy * 14.), noise(vAt.xy * 13.)) - .5) * .7);
    vec3 c = mix(vec3(.13, .12, .11), vec3(.25, .23, .2), g); c = mix(c, vec3(.2, .22, .1), smoothstep(.62, .8, l) * smoothstep(.2, .8, n.y)); c = mix(c, vec3(.36, .19, .05), smoothstep(.8, .9, noise(vAt.xz * 13. + vAt.y * 9. + 5.)) * .8);
    gl_FragColor = vec4(inAir(c * (uSunCol * max(0., dot(n, uSun)) * vSun + uSkyCol * (.45 + .5 * n.y)), vAt), 1.);
  }`

export const flat = 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }'
/** Light that streams between the trees: the bright sky around the sun, smeared away from it. */
export const beamFragment = /* glsl */`
  varying vec2 vUv; uniform sampler2D uPicture; uniform vec3 uSource; uniform float uFirst;
  void main() {
    vec2 to = (uSource.xy - vUv) * (uFirst > .5 ? .22 : .9) / 10.; vec2 p = vUv; vec3 sum = vec3(0.); float w = 1., all = 0.;
    for (int i = 0; i < 10; i++) { vec3 c = texture2D(uPicture, p).rgb; if (uFirst > .5) c = max(vec3(0.), min(c, vec3(4.)) - .82); sum += c * w; all += w; w *= .93; p += to; }
    gl_FragColor = vec4(sum / all, 1.);
  }`
export const lastFragment = /* glsl */`
  varying vec2 vUv; uniform sampler2D uPicture, uBeams; uniform float uBeam, uAspect;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  vec3 film(vec3 x) { return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
  void main() {
    vec3 c = texture2D(uPicture, vUv).rgb + texture2D(uBeams, vUv).rgb * uBeam;
    vec2 q = (vUv - .5) * vec2(min(uAspect, 1.4), 1.); c *= 1. - .3 * dot(q, q);
    c = film(c * .82);
    float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, 1.12);
    c = pow(max(c, 0.), vec3(1. / 2.2));
    gl_FragColor = vec4(c + (hash(gl_FragCoord.xy) - .5) / 255., 1.);
  }`
