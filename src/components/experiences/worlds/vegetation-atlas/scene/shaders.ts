/** Every surface breathes the same air: one haze, one sun, one patch of sky. Colours are linear until the last pass. */
import { BELTS, METRES_PER_DEGREE } from '../model'

export const air = /* glsl */`
  uniform vec3 uSun, uSunCol, uSkyCol, uHazeCool, uHazeWarm; uniform vec4 uAir; // clear, low, scale, cloud around the camera
  uniform float uTime, uWind, uWarm;
  float hash(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
  float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += noise(p) * a; p = p * 2.03 + 17.; a *= .5; } return s; }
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

export const treeVertex = /* glsl */`
  attribute vec3 aRoot; attribute vec4 aDice; attribute vec3 aGround; // sun, open, size
  varying vec2 vUv; varying vec3 vAt; varying vec4 vLit; varying vec3 vTint;
  uniform vec4 uGrid; uniform vec2 uNear;
  ${air}${belts}
  void main() {
    float e = aRoot.y + (aDice.w - .5) * 120. - uWarm * LIFT, kind, tall, keep = 1., r = aDice.x;
    if (e < BROAD) {
      kind = r < .36 ? 0. : r < .63 ? 1. : r < .82 ? 2. : 3.;
      tall = (kind > 2.5 ? 31. : kind > 1.5 ? 20. : 24.) * (1. - .12 * smoothstep(700., BROAD, e)) * (1. - smoothstep(BROAD - 24., BROAD, e));
    } else if (e < CONIFER) {
      kind = r < .5 ? 4. : r < .82 ? 5. : 6.;
      tall = mix(27., 14., smoothstep(BROAD, CONIFER, e)) * (kind > 4.5 && kind < 5.5 ? .86 : 1.) * smoothstep(BROAD, BROAD + 24., e) * (1. - smoothstep(CONIFER - 22., CONIFER, e));
    } else {
      kind = 7.; keep = 1. - .74 * smoothstep(CONIFER + 60., LINE + 30., e);
      tall = mix(10.5, 2.1, smoothstep(CONIFER, LINE - 10., e)) * smoothstep(CONIFER, CONIFER + 18., e) * (1. - smoothstep(LINE - 16., LINE + 22., e));
    }
    if (aDice.z > keep) tall = 0.;
    tall *= (.7 + .52 * aDice.y) * aGround.z;
    float row = kind > 6.5 ? floor(clamp((9. - tall) / 2.8, 0., 2.)) : floor(aDice.y * 2.999);
    vec3 away = aRoot - cameraPosition; float far = length(away.xz);
    tall *= smoothstep(uNear.x, uNear.y, far);
    vec2 side = normalize(vec2(-away.z, away.x));
    float frame = tall * 1.05, x = position.x * frame * .6667 * (aDice.z > keep * .5 ? 1. : -1.), y = position.y;
    if (kind > 6.5) { frame = tall * (row > 1.5 ? 2.2 : row > .5 ? 1.5 : 1.15); x = position.x * frame * .6667; }
    vec3 at = aRoot + vec3(side.x * x, y * frame - .5, side.y * x);
    float gust = sin(uTime * .9 + aRoot.x * .021 + aRoot.z * .017) * .6 + sin(uTime * 2.1 + aRoot.x * .09) * .4;
    at.xz += side * (gust + .7) * uWind * y * y * frame * .018;
    vAt = at; vUv = (vec2(position.x + .5, y) + vec2(kind, row)) * uGrid.xy;
    vLit = vec4(aGround.x, mix(smoothstep(.2, .72, y), 1., aGround.y), mix(mix(.3, 1., y), 1., aGround.y * .7), y);
    float hue = fract(aDice.x * 37.7) - .5;
    vTint = vec3(1. + hue * .34, 1. + hue * .06, 1. - hue * .3) * (.84 + .34 * aDice.y);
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
  void main() { vAt = position; vN = normal; vSun = aSun; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`
export const groundFragment = /* glsl */`
  varying vec3 vAt, vN; varying float vSun;
  ${air}${belts}
  // Rounded crowns packed together, for the forest too far away to draw tree by tree.
  vec4 crowns(vec2 p) {
    vec2 i = floor(p), f = fract(p), to = vec2(0.); float d = 9., id = 0.;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); float h = hash(i + g); vec2 o = g + .5 + .8 * (vec2(h, fract(h * 57.3)) - .5) - f; float q = dot(o, o) * (.8 + .6 * fract(h * 13.7)); if (q < d) { d = q; id = h; to = o; } }
    return vec4(d, id, to);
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
    vec3 floor_ = mix(vec3(.042, .034, .018), vec3(.045, .072, .018), smoothstep(.40, .56, patchy + rough * .9)) * (1. + 2.2 * rough + 2. * bits);
    // The far canopy, in the colour of the belt it belongs to.
    vec3 leaf = mix(vec3(.066, .125, .026), vec3(.017, .040, .023), smoothstep(BROAD - 50., BROAD + 50., e));
    leaf = mix(leaf, vec3(.085, .145, .038), smoothstep(CONIFER - 45., CONIFER + 45., e));
    vec4 c = crowns(p / 6.4); float dome = 1. - c.x * 1.3, sharp = 1. - smoothstep(1., 4.2, px), side = dot(c.zw, uSun.xz);
    float crown = mix(1., clamp(.72 + .5 * dome - 1.15 * side, .12, 2.), sharp);
    leaf *= crown * (.74 + .52 * mix(.5, c.y, sharp)) * (.72 + .6 * patchy);
    float far = smoothstep(160., 520., t);
    vec3 wood = mix(floor_, leaf, far);
    // Above the trees: brown heath, green moss and pale lichen in patches, then gravel, then volcanic rock.
    float mat = onto(vAt, w, 1. / 8.);
    vec3 heath = mix(vec3(.135, .108, .044), vec3(.082, .092, .034), smoothstep(.36, .6, patchy));
    heath = mix(heath, vec3(.115, .066, .036), smoothstep(.52, .66, mat) * .75);
    heath = mix(heath, vec3(.235, .215, .13), smoothstep(.55, .7, onto(vAt, w, 1. / 4.1)) * .6);
    heath *= 1. + 2.1 * rough + 1.8 * bits;
    float bed = fbm(vec2((p.x + p.y) / 60., vAt.y / 9. + broad * 6.));
    vec3 stone = mix(vec3(.135, .125, .118), vec3(.27, .245, .21), bed) * (1. + 2.4 * rough + 1.6 * bits);
    float pit = smoothstep(4180., 4260., vAt.x) * (1. - smoothstep(2650., 2700., vAt.y));
    float bare = smoothstep(.42, .56, steep * .95 + (patchy - .47) * .7 + (mat - .47) * .3 + smoothstep(LINE + 260., 2760., vAt.y) * .5 + pit * .34);
    vec3 open = mix(heath, stone, bare);
    // Last winter's snow stays in hollows until midsummer.
    float hollow = fbm(p / 105. + 9.), drift = smoothstep(2140., 2660., vAt.y - uWarm * LIFT * .9);
    float snow = smoothstep(.665, .685, hollow * .62 + drift * .3 + n.y * .07 + rough * .05 - .015 * vSun) * smoothstep(.1, .25, drift) * (1. - smoothstep(.40, .5, steep + rough * .1));
    vec3 colour = mix(open, wood, forest);
    vec3 m = normalize(n + (vec3(rough, 0., bits) * 2.2 + vec3(bits, 0., rough)) * (1. - forest * far));
    float face = max(0., dot(m, uSun)), soft = forest * far;
    vec3 sun = uSunCol * vSun * mix(face, .16 + .62 * face, soft);
    vec3 sky = uSkyCol * (.42 + .58 * max(m.y, 0.)) * mix(1., .5, forest * (1. - far));
    colour = max(colour, 0.) * (sun + sky);
    colour = mix(colour, vec3(.84, .89, .95) * (uSunCol * vSun * max(0., dot(n, uSun)) * .8 + uSkyCol * .9), snow);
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
  uniform vec3 uZenith;
  void main() {
    vec3 rd = normalize(vAt - cameraPosition); vec2 p = vAt.xz; float t = length(vAt - cameraPosition);
    float w = noise(p / 7. + uTime * .5) + noise(p / 3.1 - uTime * .7), breeze = fbm(p / 260. + uTime * .01);
    vec3 n = normalize(vec3((w - 1.) * .05 * (.4 + breeze), 1., (noise(p / 5. + 9. + uTime * .4) - .5) * .07 * (.4 + breeze)));
    vec3 r = reflect(rd, n); float fresnel = .02 + .98 * pow(1. - max(0., dot(-rd, n)), 5.);
    vec3 mirror = mix(vec3(.10, .10, .095), mix(haze(r), uZenith, 1. - exp(-max(r.y, 0.) * 3.)), smoothstep(.10, .34, r.y + (fbm(p / 300.) - .5) * .1));
    vec3 deep = mix(vec3(.006, .045, .085), vec3(.012, .085, .11), breeze);
    vec3 colour = mix(deep * (uSkyCol * 1.6 + uSunCol * .25), mirror, clamp(fresnel + .06, 0., 1.)) + uSunCol * pow(max(0., dot(r, uSun)), 260.) * 1.5;
    gl_FragColor = vec4(inAir(colour, vAt), 1.);
  }`

/** Low plants and stones near the path. */
export const lowVertex = /* glsl */`
  attribute vec3 aRoot; attribute vec4 aDice; attribute vec2 aGround; // sun, size
  varying vec2 vUv; varying vec3 vAt; varying vec4 vLit; varying vec3 vTint; uniform vec4 uGrid;
  ${air}${belts}
  void main() {
    float e = aRoot.y + (aDice.w - .5) * 90. - uWarm * LIFT, kind, r = aDice.x;
    // Plants keep to patches of their own kind.
    float patch_ = noise(aRoot.xz / 7.); r = fract(patch_ * 2.3 + r * .42);
    if (e < BROAD + 60.) kind = r < .66 ? 0. : r < .74 ? 1. : 2.;
    else if (e < CONIFER + 40.) kind = r < .4 ? 0. : r < .84 ? 6. : r < .86 ? 1. : 2.;
    else if (e < LINE) kind = r < .3 ? 2. : r < .36 ? 1. : r < .8 ? 3. : 6.;
    else kind = r < .24 ? 3. : r < .5 ? 6. : r < .68 ? 4. : r < .84 ? 2. : r < .94 ? 7. : 5.;
    float tall = (kind < .5 ? .8 : kind < 1.5 ? 1.35 : kind < 2.5 ? .42 : kind < 3.5 ? .62 : kind < 4.5 ? .42 : kind < 5.5 ? .36 : kind < 6.5 ? .44 : .38) * (.65 + .7 * aDice.y) * aGround.y;
    if (e > LINE) tall *= (1. - .25 * smoothstep(2380., 2660., e)) * step(aDice.z, 1.1 - .72 * smoothstep(2200., 2600., e)) * step(.34 - .2 * smoothstep(2650., 2690., aRoot.y), noise(aRoot.xz / 11. + 40.));
    vec3 away = aRoot - cameraPosition; float far = length(away.xz);
    tall *= smoothstep(1.2, 2.6, far) * (1. - smoothstep(60., 125., far));
    vec2 side = normalize(vec2(-away.z, away.x)); float x = position.x * tall * .85, y = position.y;
    vec3 at = aRoot + vec3(side.x * x, y * tall * 1.05 - .04, side.y * x);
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
    vec3 n = normalize(vN); float g = fbm(vAt.xz * 3. + vAt.y * 2.), l = noise(vAt.xz * 5. + vAt.y * 7.);
    vec3 c = mix(vec3(.13, .12, .11), vec3(.25, .23, .2), g); c = mix(c, vec3(.2, .22, .1), smoothstep(.62, .8, l) * smoothstep(.2, .8, n.y));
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
