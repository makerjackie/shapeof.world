/**
 * 画面用的着色器。三遍准备、一遍上色：
 *   mix    把前后两张地形匀成现在这一张，动起来才顺；
 *   relief 放大到一千多格宽：插出光滑的坡，沿着坡向加上小冲沟，河床压低一点；
 *   light  每个点的朝向、照不照得到太阳、天空露出多少；
 *   land   按高度和坡度铺草、树、岩石、碎石和雪，画河、海、雾。
 * 小冲沟只画给眼睛看，山有多高、河走哪里都来自 landscape-model.ts。
 */

const HEAD = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
`

export const SCREEN = HEAD + /* glsl */ `
in vec3 position;
out vec2 vAt;
void main() { vAt = position.xy; gl_Position = vec4(position.xy, 1., 1.); }
`

/** 可以平铺的噪声。红绿是大块的起伏，蓝是百来米的，透明通道是最细的。 */
export const NOISE = HEAD + /* glsl */ `
uniform float uWide;
out vec4 outColor;
float dot2(uvec2 v, float seed) { v += uint(seed) * 7919u; v = v * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; v.x += v.y * 1664525u; return float((v.x ^ (v.x >> 16u)) & 65535u) / 65535.; }
float wave(vec2 p, float cells, float seed) {
  p *= cells; vec2 i = floor(p), f = p - i; f = f * f * f * (f * (f * 6. - 15.) + 10.);
  uvec2 a = uvec2(mod(i, cells)), b = uvec2(mod(i + 1., cells));
  return mix(mix(dot2(a, seed), dot2(uvec2(b.x, a.y), seed), f.x), mix(dot2(uvec2(a.x, b.y), seed), dot2(b, seed), f.x), f.y);
}
float layers(vec2 p, float cells, int count, float seed) {
  float sum = 0., weight = .5, all = 0.;
  for (int i = 0; i < count; i++) { sum += wave(p, cells, seed + float(i)) * weight; all += weight; weight *= .54; cells *= 2.; }
  return clamp((sum / all - .5) * 1.7 + .5, 0., 1.);
}
void main() {
  vec2 p = gl_FragCoord.xy / uWide;
  outColor = vec4(layers(p, 8., 6, 3.), layers(p, 5., 6, 29.), layers(p, 24., 4, 53.), layers(p, 64., 3, 71.));
}
`

/** 半精度浮点存不下 4000 米又分得清几厘米，所以把高度拆成两个数。 */
export const MIX = HEAD + /* glsl */ `
uniform sampler2D uBefore, uAfter;
uniform float uBlend;
out vec4 outColor;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  vec4 m = mix(texelFetch(uBefore, c, 0), texelFetch(uAfter, c, 0), uBlend);
  float hi = floor(m.r / 32.) * 32.;
  outColor = vec4(hi, m.r - hi, m.g, clamp(m.b / 40., 0., 1.) - 2. * m.a);
}
`

/** 河：离最近的一段河有多远（格），这段河有多大（log10 汇水面积）。 */
const RIVER = /* glsl */ `
vec2 wander(vec2 g) { vec2 q = g * uCell * .00017; return g + vec2(textureLod(uNoise, q, 0.).b - .5, textureLod(uNoise, q.yx + .37, 0.).b - .5) * .8; }
vec2 nearestRiver(vec2 g, float least) {
  ivec2 c = ivec2(floor(g + .5)), top = ivec2(uSize) - 1;
  vec2 best = vec2(9., 0.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 at = clamp(c + ivec2(x, y), ivec2(0), top);
    float size = texelFetch(uLand, at, 0).b;
    if (size < least) continue;
    vec4 seg = texelFetch(uRiver, at, 0);
    vec2 a = seg.xy, ab = seg.zw - seg.xy, p = g - vec2(at) - a;
    float d = length(p - ab * clamp(dot(p, ab) / max(dot(ab, ab), 1e-6), 0., 1.));
    // 大河盖住小河：按各自的宽度比远近。
    d -= (size - 6.) * .035;
    if (d < best.x) best = vec2(d, size);
  }
  return best;
}
`

export const RELIEF = HEAD + /* glsl */ `
uniform sampler2D uLand, uRiver, uNoise;
uniform float uSize, uWide, uCell, uGully;
out vec4 outColor;
${RIVER}
vec4 smoothW(float t) { float s = 1. - t; return vec4(s * s * s, 3. * t * t * t - 6. * t * t + 4., 3. * s * s * s - 6. * s * s + 4., t * t * t) / 6.; }
vec4 smoothD(float t) { float s = 1. - t; return vec4(-s * s, 3. * t * t - 4. * t, -3. * s * s + 4. * s, t * t) / 2.; }
vec4 sharpW(float t) { return vec4(((-t + 2.) * t - 1.) * t, (3. * t - 5.) * t * t + 2., ((-3. * t + 4.) * t + 1.) * t, (t - 1.) * t * t) / 2.; }
vec2 rnd(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
/** 顺着坡向排开的沟：附近几个格子各出一组波纹，波峰都沿着坡往下。 */
float gully(vec2 p, vec2 down) {
  vec2 across = vec2(-down.y, down.x), ip = floor(p), fp = p - ip, sum = vec2(0.);
  for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) {
    vec2 o = vec2(float(x), float(y)), v = fp - o - rnd(ip + o) * .8 + .4;
    float w = exp(-dot(v, v) * 1.7), a = dot(v, across) * 5.2;
    sum += w * vec2(cos(a), sin(a));
  }
  return sum.x / (length(sum) + .12);
}
void main() {
  vec2 g = gl_FragCoord.xy / uWide * (uSize - 1.), b = floor(g), f = g - b;
  vec4 wx = mix(smoothW(f.x), sharpW(f.x), .55), wy = mix(smoothW(f.y), sharpW(f.y), .55), dx = smoothD(f.x), dy = smoothD(f.y), sx = smoothW(f.x), sy = smoothW(f.y);
  float h = 0., soil = 0.; vec2 fall = vec2(0.);
  ivec2 at = ivec2(b), top = ivec2(uSize) - 1;
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) {
    vec4 t = texelFetch(uLand, clamp(at + ivec2(x - 1, y - 1), ivec2(0), top), 0);
    float z = t.r + t.g;
    h += z * wx[x] * wy[y]; soil += t.a * sx[x] * sy[y];
    fall += z * vec2(dx[x] * sy[y], sx[x] * dy[y]);
  }
  fall /= uCell;
  float steep = length(fall), on = smoothstep(.1, .5, steep) * smoothstep(20., 160., h) * uGully;
  vec2 river = nearestRiver(wander(g), 6.3);
  float valley = exp(-max(river.x, 0.) * max(river.x, 0.) * 3.2) * smoothstep(6.3, 7.4, river.y);
  if (on > .01) {
    vec2 km = g * uCell / 1000., down = fall / max(steep, 1e-4);
    float one = gully(km * 2.5, down), two = gully(km * 5.6 + 7.3, normalize(down + vec2(-down.y, down.x) * one * .5));
    h += on * (1. - valley * .8) * min(steep, .9) * (one * 46. + two * 21.);
  }
  // 插值会把谷底垫高，这里再挖回来。
  h -= valley * mix(4., 42., smoothstep(80., 700., h));
  float hi = floor(h / 32.) * 32.;
  outColor = vec4(hi, h - hi, exp(-max(river.x, 0.) * 1.6) * smoothstep(6.3, 7.2, river.y), soil);
}
`

const HEIGHT = /* glsl */ `
float heightKm(vec2 uv, float lod) { vec2 t = textureLod(uRelief, uv, lod).rg; return max(t.r + t.g, 0.) * uTall * .001; }
`

export const LIGHT = HEAD + /* glsl */ `
uniform sampler2D uRelief;
uniform float uWide, uSpan, uTall;
uniform vec3 uSun;
uniform int uReach;
out vec4 outColor;
${HEIGHT}
void main() {
  float px = 1. / uWide, km = uSpan * px; vec2 uv = gl_FragCoord.xy * px;
  float h = heightKm(uv, 0.);
  vec3 n = normalize(vec3(heightKm(uv - vec2(px, 0.), 0.) - heightKm(uv + vec2(px, 0.), 0.), 2. * km, heightKm(uv - vec2(0., px), 0.) - heightKm(uv + vec2(0., px), 0.)));
  // 影子：朝着太阳一路看过去，山有没有挡住。越远边缘越虚。
  vec2 toSun = normalize(uSun.xz); float rise = uSun.y / length(uSun.xz), t = km * 1.6, open = 1.;
  for (int i = 0; i < uReach; i++) {
    vec2 at = uv + toSun * t / uSpan;
    if (at.x < 0. || at.y < 0. || at.x > 1. || at.y > 1.) break;
    float gap = h + km * .25 + t * rise - heightKm(at, 0.);
    open = min(open, .5 + gap / (t * .075 + km * .4));
    if (open <= 0.) break;
    t *= 1.115;
  }
  // 天空露出多少：八个方向，各找最高的一道山脊。
  float sky = 0.;
  for (int k = 0; k < 8; k++) {
    float a = (float(k) + .5) * .7854; vec2 d = vec2(cos(a), sin(a)); float high = 0., r = km * 2.;
    for (int i = 0; i < 6; i++) { high = max(high, (heightKm(uv + d * r / uSpan, float(i) * .55) - h) / r); r *= 1.95; }
    sky += 1. - high / sqrt(1. + high * high);
  }
  outColor = vec4(n.x, n.z, smoothstep(0., 1., clamp(open, 0., 1.)), sky / 8.);
}
`

/** 天空、空气和调色，几个着色器共用。 */
const AIR = /* glsl */ `
uniform vec3 uSun;
uniform float uStorm;
vec3 skyAt(vec3 d) {
  float up = clamp(d.y, 0., 1.), toward = max(dot(d, uSun), 0.), level = pow(max(dot(normalize(vec3(d.x, 0., d.z) + 1e-5), normalize(vec3(uSun.x, 0., uSun.z))), 0.), 3.);
  vec3 clear = mix(vec3(.79, .80, .79), vec3(.38, .49, .60), smoothstep(0., .55, up));
  clear += vec3(1., .84, .62) * (level * .16 * exp(-up * 5.) + pow(toward, 14.) * .24);
  vec3 wet = mix(vec3(.46, .49, .51), vec3(.27, .31, .345), smoothstep(0., .45, up));
  return mix(clear, wet, uStorm);
}
vec3 finish(vec3 c) {
  float p = max(c.r, max(c.g, c.b)); const float s = .7;
  if (p > s) { float d = 1. - s, q = 1. - d * d / (p + d - s); c *= q / p; c = mix(c, vec3(q), 1. - 1. / (.12 * (p - q) + 1.)); }
  c = pow(max(c, 0.), vec3(1. / 2.2));
  c = mix(c, c * c * (3. - 2. * c), .22);
  return c + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.;
}
`

export const SKY = HEAD + /* glsl */ `
in vec2 vAt;
uniform mat4 uLook;
uniform sampler2D uNoise;
uniform float uTime;
out vec4 outColor;
${AIR}
void main() {
  vec4 far = uLook * vec4(vAt, 1., 1.), near = uLook * vec4(vAt, -1., 1.);
  vec3 d = normalize(far.xyz / far.w - near.xyz / near.w), c = skyAt(d);
  if (d.y > .001) {
    vec2 p = d.xz / (d.y + .22) * .055 + uTime * vec2(.0011, .0004);
    float a = texture(uNoise, p).r * .62 + texture(uNoise, p.yx * 2.3 + .3).g * .38;
    float cloud = smoothstep(.38, .72, a) * smoothstep(0., .14, d.y);
    c = mix(c, mix(vec3(.97, .945, .91), vec3(.40, .44, .47), uStorm), cloud * .8);
  }
  outColor = vec4(finish(c), 1.);
}
`

export const LAND_VERTEX = HEAD + /* glsl */ `
in vec3 position;
uniform mat4 projectionMatrix, viewMatrix;
uniform sampler2D uRelief;
uniform float uSpan, uTall, uLod;
out vec3 vPos;
out vec2 vUv;
${HEIGHT}
void main() {
  vUv = position.xy;
  float h = position.z > .5 ? heightKm(vUv, uLod) : 0.;
  vPos = vec3((vUv.x - .5) * uSpan, h, (vUv.y - .5) * uSpan);
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.);
}
`

export const LAND = HEAD + /* glsl */ `
in vec3 vPos;
in vec2 vUv;
uniform sampler2D uRelief, uLight, uLand, uRiver, uNoise;
uniform vec3 uCam;
uniform float uSize, uCell, uSpan, uTall, uTime, uMist, uHaze;
uniform vec4 uHand;   // 手按的地方 x、z（公里），圆的半径，显示多少
uniform float uLines; // 等高线显示多少
uniform float uFlow;  // 把河画得更清楚，讲河网的时候用
out vec4 outColor;
${RIVER}
${HEIGHT}
${AIR}
uniform float uKey, uFill;
vec3 water(vec3 ray, float shade, float ripple) {
  vec3 n = normalize(vec3(ripple * .05, 1., ripple * .04)), r = reflect(ray, n); r.y = abs(r.y);
  float f = .02 + .98 * pow(1. - max(dot(-ray, n), 0.), 5.);
  vec3 c = mix(vec3(.10, .135, .14), skyAt(r), clamp(f + .52, 0., 1.));
  return c + vec3(1., .88, .7) * pow(max(dot(r, uSun), 0.), 90.) * 1.6 * shade * (1. - uStorm);
}
void main() {
  bool inside = vUv.x > 0. && vUv.y > 0. && vUv.x < 1. && vUv.y < 1.;
  // 先取样再挑：在分支里取样，边界上会挑错粗细，天边就多出一排短线。
  vec4 H = texture(uRelief, vUv), L = texture(uLight, vUv);
  if (!inside) { H = vec4(-32., 8., 0., 0.); L = vec4(0., 0., 1., 1.); }
  float h = H.r + H.g;
  vec3 ray = vPos - uCam; float far = length(ray); ray /= far;
  vec3 n = vec3(L.x, sqrt(max(1. - dot(L.xy, L.xy), .02)), L.y), sun = vec3(1., .84, .64) * uKey * mix(1., .16, uStorm);
  float slope = length(n.xz) / n.y / uTall, shade = mix(L.z, .5 + .5 * L.z, uStorm), open = L.w;
  vec2 p = vPos.xz;
  // 每种粗细取两处，转开角度，看不出重复。
  vec2 p2 = mat2(.54, -.84, .84, .54) * p, p3 = mat2(-.36, .93, -.93, -.36) * p;
  vec4 a = vec4(texture(uNoise, p * .043).rg, texture(uNoise, p2 * .049 + .5).rg);
  vec4 b = vec4(texture(uNoise, p3 * .121 + a.rg * .05).rg, texture(uNoise, p * .107 + .3).rg);
  vec3 c = vec3(texture(uNoise, p2 * .27).b, texture(uNoise, p3 * .23 + .6).b, texture(uNoise, p * .19 + .1).b);
  vec3 e = vec3(texture(uNoise, p * .25).a, texture(uNoise, p2 * .29 + .2).a, texture(uNoise, p3 * .22 + .7).a);
  // 近处才看得见的细纹：树冠、石头。
  vec2 grit = (vec2(texture(uNoise, p * .83).a, texture(uNoise, p2 * 1.07 + .4).a) - .5) * smoothstep(48., 14., far);
  vec3 color;
  float land = smoothstep(-1.2, 1.2, h + (c.r - .5) * 5.);
  if (land > 0.) {
    float soil = max(H.a, 0.), hard = clamp(-H.a * .5, 0., 1.), rough = c.b - .5;
    // 从下往上：河边的湿草、林子、高处的草坡、岩石和碎石、雪。
    float line = 1750. + (a.r - .5) * 1100. + (b.g - .5) * 500.;
    float wood = smoothstep(line + 160., line - 260., h) * smoothstep(1.15, .72, slope + rough * .3) * smoothstep(.45, .64, b.r * .30 + a.g * .30 + c.r * .15 + e.g * .10 + H.b * .30 + smoothstep(.06, .45, slope) * .22 + grit.x * .16);
    vec3 grass = mix(vec3(.148, .162, .080), vec3(.205, .190, .108), smoothstep(.25, .75, a.b * .6 + c.g * .4));
    grass = mix(grass, vec3(.215, .19, .125), smoothstep(1300., 2500., h));
    grass = mix(grass, vec3(.115, .15, .065), H.b * .5 * smoothstep(700., 100., h));
    vec3 trees = mix(vec3(.036, .056, .030), vec3(.068, .088, .040), c.r) * (.6 + e.r * .8 + grit.x * 1.3);
    vec3 stone = mix(vec3(.150, .138, .128), vec3(.285, .262, .238), smoothstep(.25, .75, c.g * .6 + e.g * .4));
    // 岩层：一道一道，稍微斜着。
    stone *= .86 + .28 * smoothstep(.35, .65, texture(uNoise, vec2(h * .0021 + p.x * .02, h * .0009 + p.y * .013)).g);
    vec3 loose = mix(vec3(.30, .285, .262), vec3(.37, .35, .32), c.r);
    float bare = smoothstep(.70, .98, slope + rough * .5 + (h - 1500.) / 4200.);
    float scree = smoothstep(.34, .55, slope) * smoothstep(line - 100., line + 500., h) * (1. - bare) * smoothstep(.35, .6, c.g + (1. - open) * .5);
    vec3 ground = mix(grass, loose, scree);
    ground = mix(ground, trees, wood * (1. - bare));
    ground = mix(ground, stone, max(bare, hard * .9));
    // 画上去的硬岩：深色，一块一块裂开，边缘不齐。
    hard = smoothstep(.34, .52, hard + (c.g - .5) * .35 + (e.b - .5) * .25);
    float crack = smoothstep(.0, .10, abs(c.r - .5)) * smoothstep(.0, .08, abs(c.b - .5));
    ground = mix(ground, vec3(.092, .095, .102) * (.55 + e.g * .7) * (.45 + .55 * crack), hard * .92);
    ground *= 1. + grit.y * .7;
    // 冲出来的砂石：山脚的扇子，河两边的滩。
    float fan = smoothstep(.10, .8, soil * (.55 + b.b * .9)) * smoothstep(.16, .05, slope);
    float bar = smoothstep(.62, .95, H.b + (c.r - .5) * .25) * smoothstep(1300., 300., h) * smoothstep(.3, .1, slope);
    ground = mix(ground, vec3(.40, .375, .32) * (.82 + c.b * .36), max(fan * .62, bar * .8) * (1. - hard));
    // 雪停在够高、又不太陡的地方，沟里留得久一些。
    float snowline = 2750. + (a.b - .5) * 500. + (c.r - .5) * 420. - (1. - open) * 700.;
    float snow = smoothstep(-120., 170., h - snowline) * smoothstep(1.25, .8, slope + rough * .5);
    ground = mix(ground, vec3(.86, .885, .92), snow);
    vec3 bump = vec3(c.r - .5, 0., c.g - .5) * .5 + vec3(e.r - .5, 0., e.g - .5) * .7 + vec3(grit.x, 0., grit.y) * .9;
    vec3 m = normalize(n + bump * mix(mix(.35, 1.1, wood), .9, bare) * (1. - snow * .8) * smoothstep(60., 14., far));
    vec3 sky = mix(vec3(.50, .63, .80), vec3(.50, .56, .62), uStorm) * uFill, below = sky * vec3(.42, .36, .28);
    vec3 fill = (mix(below, sky, .5 + .5 * m.y) + sky * max(dot(m, vec3(.66, .30, .69)), 0.) * .42) * open * open;
    color = ground * (max(dot(m, uSun), 0.) * shade * sun + fill);
    // 林子和草逆着光会透亮。
    color *= mix(vec3(1.), vec3(.60, .66, .72), uStorm);
    color += ground * vec3(1., .9, .55) * pow(max(dot(ray, uSun), 0.), 4.) * shade * (1. - bare) * (1. - snow) * .5 * (1. - uStorm);
    if (H.b > .22 - uFlow * .12) {
      vec2 g = vUv * (uSize - 1.), r = nearestRiver(wander(g), 6.2 - uFlow * .1);
      float px = max(fwidth(g.x) + fwidth(g.y), 1e-4) * .5, wide = (.010 + .027 * pow(10., (r.y - 6.3) * .36)) * (1. + uFlow * .55);
      // 离得远的河比一个像素还细，就让它淡，不让它闪。
      float edge = r.x + (r.y - 6.) * .035, cover = smoothstep(wide + px * .7, wide - px * .7, edge) * smoothstep(6.2 - uFlow * .1, 6.55 - uFlow * .2, r.y) * min(1., .25 + uFlow * .3 + wide / px);
      color *= 1. - .35 * smoothstep(wide + .22, wide, edge) * smoothstep(6.4, 7., r.y);
      color = mix(color, water(ray, shade, e.b - .5), cover * .94);
    }
  } else color = vec3(0.);
  if (land < 1.) {
    float w = texture(uNoise, p * .31 + uTime * .004).a + texture(uNoise, p2 * .27 - uTime * .005).b - 1.;
    vec3 sea = water(ray, shade, w * smoothstep(60., 10., far));
    sea = mix(sea, vec3(.36, .37, .33), smoothstep(-22., 0., h) * .35);
    color = mix(sea, color, land);
  }
  if (uLines > .01 && inside) {
    float d = length(p - uHand.xy), near = smoothstep(5.2, 2.2, d), k = heightKm(vUv, 2.6) * 10. / uTall, px = max(fwidth(k), 1e-4), l = abs(fract(k - .5) - .5) / px, big = abs(fract(k / 5. - .5) - .5) / (px / 5.);
    float line = max(smoothstep(1.3, .3, l) * .15 * smoothstep(.4, .1, px), smoothstep(1.4, .4, big) * .32);
    color = mix(color, vec3(1.), line * near * uLines * land);
  }
  if (uHand.w > .01) {
    float d = length(p - uHand.xy) - uHand.z, px = fwidth(d);
    color = mix(color, vec3(1.), smoothstep(2.0, .8, abs(d) / px) * uHand.w * .95);
  }
  // 空气：越远越淡，融进天边。
  vec3 level = normalize(vec3(ray.x, 0.02, ray.z)), air = skyAt(level);
  float thin = exp(-max(vPos.y, 0.) * .2);
  color = mix(color, air, 1. - exp(-pow(far * uHaze * (1. + uStorm * .12), 2.4) * (.4 + .6 * thin)));
  // 远处的雨幕：一道一道挂下来。
  if (uStorm > .01) {
    float round = atan(ray.x, -ray.z), veil = smoothstep(.45, .8, texture(uNoise, vec2(round * .9 + uTime * .006, .3)).r) * (.55 + .45 * texture(uNoise, vec2(round * 7., ray.y * .5 + uTime * .16)).g);
    color = mix(color, air * .96, veil * smoothstep(12., 38., far) * uStorm * .6);
  }
  // 雾：贴着谷底的一层，山脊露在外面。这一层很薄，视线穿过它的长度直接写得出来。
  if (uMist > .01) {
    float floorKm = inside ? heightKm(vUv, 5.2) : 0., up = vPos.y - floorKm * .82, dip = max(-ray.y, .16);
    vec2 q = p - ray.xz * .5;
    float puff = texture(uNoise, q * .034 + uTime * vec2(.0016, .0007)).r * .58 + texture(uNoise, q * .11 - uTime * vec2(.0031, .001)).g * .42;
    float where = .04 + .80 * smoothstep(.10, .60, floorKm) + .55 * smoothstep(30., 52., far);
    float through = (max(-up, 0.) + exp(-max(up, 0.) * 7.) / 7.) / dip;
    float thick = through * smoothstep(.42, .72, puff) * where * uMist * 2.9 * (1. - smoothstep(44., 80., far));
    vec3 white = mix(vec3(.58, .65, .72), vec3(1.02, .95, .86), (.25 + .75 * shade) * (1. - uStorm) * .85) * mix(1., .80, uStorm);
    color = mix(color, mix(white, air, smoothstep(24., 60., far)), 1. - exp(-thick));
  }
  outColor = vec4(finish(color), 1.);
}
`

export const RAIN_VERTEX = HEAD + /* glsl */ `
in vec3 position;
in vec4 drop;
uniform float uTime, uAspect, uSlant;
out float vAlong;
out float vNear;
void main() {
  float near = .35 + drop.z * drop.z, y = fract(drop.y - uTime * (1.5 + near * 2.1)) * 2.8 - 1.4, len = .05 + near * .15;
  vec2 dir = normalize(vec2(uSlant, -1.)), side = vec2(-dir.y, dir.x);
  vec2 at = vec2((drop.x * 2.5 - 1.25) * uAspect, y) + dir * position.y * len + side * position.x * (.0007 + near * .0009);
  vAlong = position.y; vNear = near;
  gl_Position = vec4(at.x / uAspect, at.y, 0., 1.);
}
`

export const RAIN = HEAD + /* glsl */ `
in float vAlong;
in float vNear;
uniform float uShow;
out vec4 outColor;
void main() { outColor = vec4(vec3(.94, .96, .98), uShow * smoothstep(0., .9, vAlong) * (.16 + vNear * .34)); }
`
