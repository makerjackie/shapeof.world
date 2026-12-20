/** The colour of the glass over the die (illustrative, see SOURCES.md): one oxide film over silicon,
 * whose thickness is set per block of the layout's hierarchy, so the colours come in blocks, as in an
 * optical micrograph. The padframe and the user area blue-violet, the management logic and the
 * housekeeping block teal-green, the three RAM blocks mauve. The whole-die picture and the corner's
 * real 3D window use this same function, so the window never shows a seam. */
export const FILM_GLSL = /* glsl */`
uniform vec4 uBlocks[6];
float czFilmHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float czFilmNoise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(czFilmHash(i), czFilmHash(i + vec2(1, 0)), u.x), mix(czFilmHash(i + vec2(0, 1)), czFilmHash(i + vec2(1, 1)), u.x), u.y); }
float czBlockIn(vec2 p, vec4 r, float f) { vec2 d = min(p - r.xy, r.zw - p); return smoothstep(-f, f, min(d.x, d.y)); }
/** Glass thickness (nm) at a point of the window frame (µm). */
float czThick(vec2 p) {
  float user = czBlockIn(p, uBlocks[0], 10.0);
  float ram = max(max(czBlockIn(p, uBlocks[1], 6.0), czBlockIn(p, uBlocks[2], 6.0)), czBlockIn(p, uBlocks[3], 6.0));
  float hk = czBlockIn(p, uBlocks[4], 6.0);
  float core = czBlockIn(p, uBlocks[5], 12.0);
  float logic = core * (1.0 - user) * (1.0 - ram) * (1.0 - hk);
  float ring = 1.0 - core;
  float d = 360.0 * ring + 352.0 * user + 312.0 * ram + 428.0 * hk + 420.0 * logic;
  // Polishing is never perfectly even: a slow drift over hundreds of micrometres.
  return d + 16.0 * (czFilmNoise(p / 210.0) - 0.5) + 9.0 * sin(p.x / 260.0 + p.y / 330.0);
}
/** Reflectance of the film on silicon (Airy sum of two interfaces) at three wavelengths;
 * ct is the cosine of the angle inside the glass (n 1.46). About 0.09 to 0.35 per channel. */
vec3 czOxide(float d, float ct) {
  const float r1 = -0.187, r2 = -0.455;
  vec3 c = cos(12.566 * 1.46 * d * ct / vec3(640.0, 540.0, 455.0));
  return (r1 * r1 + r2 * r2 + 2.0 * r1 * r2 * c) / (1.0 + r1 * r1 * r2 * r2 + 2.0 * r1 * r2 * c);
}
/** Cosine inside the glass from the cosine in air. */
float czInside(float ci) { return sqrt(1.0 - (1.0 - ci * ci) / 2.1316); }
`
