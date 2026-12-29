/** GLSL for the stage. Two passes: the inside of a proton into a small square, then the whole picture. */

export const VERTEX = `#version 300 es
in vec2 a; out vec2 v; void main() { v = a * .5 + .5; gl_Position = vec4(a, 0., 1.); }`

/**
 * One proton, drawn as light and not as a thing: three small points and the restless field between them. The field is
 * noise shaped to look like the lumps of energy in lattice pictures of the strong force; it is not a calculation.
 */
export const PROTON = `#version 300 es
precision highp float; precision highp sampler3D;
in vec2 v; out vec4 o;
uniform sampler3D uNoise; uniform float uT, uE; uniform vec3 uQ[3]; uniform int uSteps;
float hash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float seg(vec3 p, vec3 a, vec3 b) { vec3 d = b - a; float h = clamp(dot(p - a, d) / dot(d, d), 0., 1.); return length(p - a - d * h); }
vec3 heat(float x) {
  vec3 c = mix(vec3(.20, .026, .022), vec3(.80, .15, .060), smoothstep(.0, .36, x));
  c = mix(c, vec3(1.15, .47, .15), smoothstep(.30, .68, x));
  return mix(c, vec3(1.42, 1.06, .66), smoothstep(.68, 1.05, x));
}
void main() {
  vec2 q = (v - .5) * 2.4; float r2 = dot(q, q);
  if (r2 > 1.18) { o = vec4(0.); return; }
  float h = sqrt(max(1.18 - r2, 0.)), dz = 2. * h / float(uSteps), z = h - dz * hash(gl_FragCoord.xy), through = 1.;
  vec3 sum = vec3(0.), mid = (uQ[0] + uQ[1] + uQ[2]) / 3.;
  for (int i = 0; i < uSteps; i++) {
    vec3 p = vec3(q, z); z -= dz;
    float r = length(p);
    vec3 w = texture(uNoise, p * .23 + vec3(.0, uT * .017, uT * .021)).rgb - .5;
    vec3 s = p * .44 + w * .24;
    float a = texture(uNoise, s + vec3(uT * .011, -uT * .015, uT * .009)).r, b = texture(uNoise, s * 2.1 - vec3(0., uT * .031, uT * .02) + w * .4).g;
    float f = a * .62 + b * .38, edge = 1. - smoothstep(.60 + .3 * a, 1.06, r);
    float lump = smoothstep(mix(.80, .45, uE), mix(.98, .76, uE), f) * edge;
    float skin = exp(-pow((r - .985) / .055, 2.));
    vec3 pw = p + w * .34;
    float tube = min(seg(pw, mid, uQ[0]), min(seg(pw, mid, uQ[1]), seg(pw, mid, uQ[2])));
    float cord = exp(-tube * tube * 46.) * (.35 + b) * edge;
    float haze = .12 * edge + .34 * skin;
    float dense = (lump * 2.3 + cord * 2.6 + haze) * uE;
    float take = 1. - exp(-dense * dz * 3.1);
    sum += through * take * heat(clamp(lump * .58 + cord * .62 + (b - .42) * .42 + (1. - r) * .06 + skin * .20, 0., 1.)) * (.55 + .72 * lump + 1.0 * cord);
    through *= 1. - take * .72;
  }
  sum *= .18 + 1.02 * uE;
  o = vec4(sqrt(clamp(sum / 4., 0., 1.)), 1. - through);
}`

export const PICTURE = `#version 300 es
precision highp float; precision highp sampler3D;
in vec2 v; out vec4 o;
uniform vec2 uRes; uniform float uT; uniform sampler3D uNoise; uniform float uGlow;
uniform sampler2D uDay, uBare, uLit, uBall, uP0, uP1;
uniform vec3 uBox;      // the bathroom picture: left, top, width in pixels
uniform float uAspect;
uniform vec4 uRoom;     // daylight, feet, light of the ball, how much of the room is here
uniform vec3 uDawn;     // colour of the daylight
uniform vec2 uDial, uDialX, uDialY; uniform vec3 uHand; // needle: angle, length, hidden
uniform vec2 uC;        // where the dive goes in
uniform float uRush;    // speed, as blur along the way
uniform float uBath;    // how much of the bathroom is still in the dive
uniform vec4 uA, uB;    // plates: size in pixels, strength, gain, soft
uniform vec4 uAir;      // atom: how far in, dark, dust, spark in pixels
uniform float uZoom;
uniform vec4 uNucleon[16]; uniform int uNucleons; uniform float uNucleus;
uniform vec4 uOrb;      // proton: x, y, radius, strength
uniform vec4 uQuark[3]; uniform float uBeads; uniform float uEnergy; uniform float uFlash;

vec3 lin(vec3 c) { return c * (c * (c * .305306011 + .682171111) + .012522878); }
vec3 dis(vec3 c) { return mix(12.92 * c, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 hash2(vec2 p) { float n = hash(p); return vec2(n, hash(p + n + 7.1)); }

/** Past the edge of the picture its outer strip of tiles is folded back and forth, so that no second dial turns up. */
vec2 tiled(vec2 uv) {
  vec2 past = max(-uv, uv - 1.), back = .2 - abs(mod(max(past, 0.), .4) - .2);
  return mix(uv, mix(back, 1. - back, step(.5, uv)), step(0., past));
}
vec3 room(vec2 px, float day, float feet, float lit) {
  vec2 uv = tiled((px - uBox.xy) / vec2(uBox.z, uBox.z * uAspect)); vec3 c = vec3(0.);
  if (day > .001) {
    if (feet > .001) c += lin(texture(uDay, uv).rgb) * feet;
    if (feet < .999) c += lin(texture(uBare, uv).rgb) * (1. - feet);
    c *= day * uDawn;
  }
  // The feet are where the day picture is brighter than the same floor with nobody on it.
  float glow = min(uGlow * 1.6, 1.); vec3 lookat = glow > .001 ? lin(texture(uDay, uv).rgb) : vec3(0.); float seen = lookat.r;
  float skin = glow > .001 ? smoothstep(.02, .12, seen - lin(texture(uBare, uv).rgb).r) * (1. - smoothstep(.070, .080, abs(uv.x - .5))) * smoothstep(.465, .48, uv.y) * smoothstep(1.4, 1.75, seen / max(lookat.b, .001)) : 0.;
  if (lit > .001) c += lin(texture(uLit, uv).rgb) * lit * (1. - skin * glow) * mix(1., exp(-dot((uv - vec2(.5, .53)) * vec2(1., uAspect), (uv - vec2(.5, .53)) * vec2(1., uAspect)) / .0052) * (1. - smoothstep(.54, .66, uv.y)), glow);
  if (skin > .001) {
    vec3 q = vec3(uv * vec2(7., 7. * uAspect), uT * .055); float churn = texture(uNoise, q).r * .7 + texture(uNoise, q * 2.1 + .3).g * .3;
    c += mix(vec3(.95, .25, .055), vec3(1.25, .62, .20), smoothstep(.36, .76, churn)) * skin * uGlow * (.46 + .54 * smoothstep(.28, .76, churn)) * (.35 + 1.1 * seen);
  }
  // the needle, laid on the dial of the picture
  vec2 d = uv - uDial; float det = uDialX.x * uDialY.y - uDialX.y * uDialY.x;
  vec2 p = vec2(d.x * uDialY.y - d.y * uDialY.x, uDialX.x * d.y - uDialX.y * d.x) / det;
  if (dot(p, p) < 3.4) {
    vec2 dir = vec2(cos(uHand.x), sin(uHand.x)); float aa = 1.2 / (uBox.z * length(uDialX));
    for (int k = 0; k < 2; k++) {
      vec2 g = k == 0 ? p - mix(vec2(-.010, .062), vec2(.034, -.040), clamp(day * 1.6, 0., 1.)) : p;
      float along = dot(g, dir), side = abs(dot(g, vec2(-dir.y, dir.x))), soft = k == 0 ? .034 : aa;
      float wide = mix(.030, .010, clamp(along / uHand.y, 0., 1.)); if (along < 0.) wide = mix(.030, .052, clamp(-along / .36, 0., 1.));
      float body = (1. - smoothstep(wide - soft, wide + soft, side)) * smoothstep(-.37 - soft, -.37 + soft, along) * (1. - smoothstep(uHand.y - soft, uHand.y + soft, along));
      float hub = 1. - smoothstep(.098 - soft, .098 + soft, length(g)); float all = max(body, hub);
      if (k == 0) c *= 1. - .42 * all;
      else {
        vec3 paint = mix(vec3(.60, .055, .030), vec3(.10, .11, .115), hub); float light = dot(c, vec3(.3, .5, .2));
        paint *= 1. + .5 * smoothstep(.03, -.03, dot(g, vec2(-dir.y, dir.x))) ; vec3 dark = c / max(light, .001);
        c = mix(c, paint * (light * 1.25 * mix(vec3(1.), dark, .5) + .002), all);
      }
    }
  }
  return c;
}

vec3 plate(vec3 c, sampler2D t, vec4 a, vec2 px) {
  if (a.y <= .001) return c;
  vec2 uv = (px - uC) / a.x + .5; float r = length(uv - .5), m = a.y * (1. - smoothstep(a.w, .5, r));
  if (m <= .001) return c;
  return mix(c, lin(texture(t, uv).rgb) * a.z, m);
}

/** Points that keep coming towards you: where an electron might be found. Placed at random. */
float dust(vec2 px) {
  float sum = 0.;
  for (int k = 0; k < 4; k++) {
    float f = fract(uZoom * .8 + float(k) * .25), big = 34. * exp2(f * 5.2); vec2 g = (px - uC) / big + float(k) * 17.3, id = floor(g), at = hash2(id) * .8 + .1;
    float d = length(g - id - at) * big, s = (1.2 + 2.8 * f) * max(min(uRes.x, uRes.y) / 900., .8); sum += sin(3.1416 * f) * (1. - smoothstep(s * .3, s * 1.6, d)) * step(.22, hash(id + 3.7));
  }
  return sum;
}

void main() {
  vec2 px = vec2(v.x, 1. - v.y) * uRes; vec3 c = vec3(0.); float away = 1. - uRoom.w, n = hash(px + fract(uT) * 61.);
  float span = min(uRes.x, uRes.y);
  if (away > .001) {
    vec3 inside = vec3(0.); float taps = uRush > .004 ? 7. : 1.;
    for (float i = 0.; i < taps; i++) {
      vec2 q = uC + (px - uC) * (1. - uRush * (i + (taps > 1. ? n : 0.)) / taps);
      vec3 s = uBath > .001 ? room(q, 1., 1., 0.) : vec3(.9, .7, .55);
      s = plate(s, uP0, uA, q); s = plate(s, uP1, uB, q); inside += s / taps;
    }
    if (uAir.x > .001) {
      float r = length(px - uC) / span;
      vec3 coral = mix(vec3(.86, .20, .10), vec3(.93, .36, .20), smoothstep(.9, .1, r)), night = mix(vec3(.030, .012, .016), vec3(.012, .005, .008), smoothstep(.0, .9, r));
      vec3 wine = mix(vec3(.40, .070, .050), vec3(.15, .020, .026), smoothstep(.0, .85, r));
      vec3 air = mix(mix(coral, wine, smoothstep(.0, .55, uAir.y)), night, smoothstep(.35, 1., uAir.y));
      air += dust(px) * uAir.z * mix(vec3(1.0, .42, .24), vec3(.62, .31, .17), uAir.y);
      inside = mix(inside, air, uAir.x);
    }
    if (uAir.w > 0.) {
      float d = length(px - uC); float e = d / max(span / 900., .8), ping = fract(uT * .32), ring = 22. + 34. * ping;
      inside += vec3(1.5, .72, .24) * uAir.w * (1.2 / (1. + e * e * .022) + .55 * (1. - ping) * smoothstep(.02, .14, ping) * exp(-pow((e - ring) / 1.5, 2.)));
      inside = mix(inside, vec3(1., .93, .78), uAir.w * (1. - smoothstep(3.6, 5.2, e)));
    }
    if (uNucleus > .001) {
      float d = length(px - uC) / span; inside += vec3(.55, .17, .05) * uNucleus * exp(-d * d * 7.) * .28;
      for (int i = 0; i < uNucleons; i++) {
        vec4 b = uNucleon[i]; vec2 q = (px - b.xy) / b.z; float r2 = dot(q, q); if (r2 > 1.3) continue;
        float a = b.w, s = sin(a), k = cos(a), kind = step(0., a); vec4 t = texture(uBall, (mat2(k, s, -s, k) * q) / 2.4 + .5);
        vec3 glow = t.rgb * t.rgb * 4.; float z = sqrt(max(1. - r2, 0.)), solid = 1. - smoothstep(.86, 1.08, sqrt(r2));
        vec3 body = mix(vec3(.30, .13, .10), vec3(.42, .12, .04), kind) * (.35 + .65 * z); vec3 tint = mix(vec3(.62, .50, .52), vec3(1.), kind);
        inside = mix(inside, body + glow * tint * .85, solid * uNucleus * mix(.86, .97, z));
      }
    }
    c = inside;
  }
  if (uRoom.w > .001) c = mix(c, room(px, uRoom.x, uRoom.y, uRoom.z), uRoom.w);
  if (uOrb.w > .001) {
    vec2 q = (px - uOrb.xy) / uOrb.z; float r = length(q);
    c += vec3(1., .42, .12) * uOrb.w * uEnergy * (.30 * exp(-max(r - .92, 0.) * 2.6) * smoothstep(.55, 1.05, r) + .05 * exp(-r * .9));
    if (r < 1.2) { vec4 t = texture(uBall, vec2(q.x, -q.y) / 2.4 + .5); c = c * (1. - t.a * .86 * uOrb.w) + t.rgb * t.rgb * 4. * uOrb.w; }
  }
  if (uBeads > .001) for (int i = 0; i < 3; i++) {
    vec4 b = uQuark[i]; float d = length(px - b.xy), r = b.z; vec3 hue = i == 2 ? vec3(1., .34, .20) : vec3(1., .86, .62);
    float core = 1. - smoothstep(r - 1.2, r + .6, d); vec2 q = (px - b.xy) / r; float z = sqrt(max(1. - dot(q, q), 0.)), shade = .42 + .58 * max(dot(vec3(q.x, -q.y, z), normalize(vec3(-.45, .6, .7))), 0.);
    c *= 1. - uBeads * uEnergy * .80 * exp(-pow(d / (r * 1.9), 4.));
    c += hue * uBeads * (1. - uEnergy) * .16 * exp(-d * d / (r * r * 9.));
    if (d < r + 2.) c = mix(c, hue * (.16 + .72 * shade) + .30 * pow(clamp(dot(vec3(q.x, -q.y, z), normalize(vec3(-.40, .55, .75))), 0., 1.), 24.), core * uBeads);
  }
  c += vec3(1.0, .66, .34) * uFlash;
  c = mix(c, .82 + .18 * tanh((c - .82) / .18), step(.82, c));
  c = dis(clamp(c, 0., 1.)); c += (n - .5) * .014;
  o = vec4(c, 1.);
}`
