/** The light around the crystal: a winter dusk with the sun low behind it. The same light is seen directly, through the ice and in its reflections. */
export const SKY = /* glsl */`
uniform vec3 uSun; uniform float uDusk;
const vec3 ICE_BLUE = vec3(.62, .82, 1.);
float blob(vec3 d, vec3 at, float wide) { return exp(-max(1. - dot(d, at), 0.) * wide); }
/** The sky as one looks at it, along d. z points at the viewer; the sun stands behind the crystal. */
vec3 dusk(vec3 d) {
  float behind = clamp(-d.z, 0., 1.), up = d.y;
  vec3 c = mix(vec3(.008, .017, .046), vec3(.022, .062, .17), smoothstep(-.6, .5, up));
  // The glow around the sun: peach in the middle, rose, then violet into blue.
  float g = dot(d, uSun) - 1.;
  c += vec3(1.7, .84, .36) * exp(g * 80.) * .46;
  c += vec3(.95, .33, .30) * exp(g * 24.) * .25;
  c += vec3(.12, .18, .55) * exp(g * 5.5) * .34;
  // Clear cold sky higher up, a dark wood along the ground, pale snow below it.
  c += vec3(.10, .36, .74) * exp(-pow((up - .44) * 3.6, 2.)) * (.3 + .7 * behind) * .9;
  float wood = smoothstep(-.115, -.2, up) * smoothstep(-.62, -.3, up); c *= 1. - wood * .86 * (1. - .4 * exp(g * 20.));
  c += vec3(.1, .17, .3) * smoothstep(-.34, -.62, up) * .8;
  return c * uDusk;
}
/** All the light that reaches the ice. */
vec3 sky(vec3 d) {
  // Two bright breaks in the cloud, outside the picture. The bent edges of the ice catch them.
  vec3 c = vec3(0.); c += vec3(2.6, 3.7, 4.8) * smoothstep(.17, .07, length((d.xy - vec2(-.33, .38)) * vec2(.8, 1.2))) * step(d.z, 0.) * .8;
  c += vec3(4.6, 2.3, .95) * smoothstep(.15, .05, length((d.xy - vec2(.45, .06)) * vec2(1.2, .8))) * step(d.z, 0.) * .75;
  // The sky in front, over the viewer's shoulder: this is what the flat faces mirror.
  c += vec3(3.0, 3.5, 4.2) * smoothstep(.42, .2, length((d.xy - vec2(.40, .66)) * vec2(1., 1.15))) * step(0., d.z) * 1.3;
  c += vec3(3.2, 2.1, 1.4) * smoothstep(.24, .08, length(d.xy - vec2(-.5, .16))) * step(0., d.z) * .9;
  return dusk(d) + c * uDusk;
}
/** The sun itself, small and very bright. */
vec3 sun(vec3 d, float wide) { return vec3(1., .8, .58) * 26. * smoothstep(cos(wide * 1.6), cos(wide * .7), dot(d, uSun)) * uDusk; }
`
