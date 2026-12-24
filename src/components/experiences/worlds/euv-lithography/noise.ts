/** Smooth noise for the shaders. */
export const noise = /* glsl */ `
  float hash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float cloud(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float speck(vec2 p) { return fract(sin(dot(mod(p, 1024.), vec2(12.9898, 78.233))) * 43758.5453); }
`

/** What shiny things reflect in the small places: a dark hall with amber lamps and one soft cool window. */
export const hall = /* glsl */ `
  vec3 hall(vec3 r) {
    vec3 c = mix(vec3(.012, .010, .028), vec3(.05, .035, .05), smoothstep(-.4, .7, r.y));
    c += vec3(1., .62, .28) * 1.1 * smoothstep(.80, .97, dot(r, normalize(vec3(.62, .62, .20)))) + vec3(.50, .56, .95) * .75 * smoothstep(.74, .98, dot(r, normalize(vec3(-.72, .52, .30))));
    return c + vec3(1., .75, .45) * .35 * smoothstep(.03, .0, abs(r.y - .42 - .06 * r.x)) * smoothstep(.1, -.6, r.z);
  }
`
