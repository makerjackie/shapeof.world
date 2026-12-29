// A lamp is a single point even at high DPR. Its aperture, roll-off and
// switch-off time belong to the room, never to a block of screen pixels.
layout(location=0) in vec3 record;
uniform float ledge;
uniform vec4 swept[96];
out vec3 emission;
out vec2 aperture;
out float widthPx;
void main() {
  float aspect = size.x / size.y, span = max(1.93, aspect);
  float x = .5 + ((mod(record.x,4096.)+.5)/4096.-cityCenter(aspect))*span/aspect;
  float y = ledge + .137 + (mod(record.y,1024.)+.5-896.) * span/4096.;
  gl_Position = vec4(2.);
  gl_Position.w = 1.;
  gl_PointSize = 1.;
  if (x < -.04 || x > 1.04 || y > 1.04) return;

  float seed = floor(record.z/256.)/255.;
  float neighbour = fract(seed * 81.61);
  // Irregular edge, with a longer tail of late windows. Sampling a
  // shifted address still gives each lamp one monotone on/off state.
  float dx = (.019 + .046 * pow(seed, 4.)) * (2.*neighbour-1.);
  int i = int(clamp(floor((x + dx) * 96.),0.,95.));
  float flux = mod(record.z,256.) / 188.;
  if (texelFetch(districts,ivec2(i,0),0).r < .5) {
    vec4 touch = swept[i];
    vec2 offset = vec2((x - clamp(x,touch.z,touch.w)) * aspect, y - touch.y);
    float delay = .20 * sat(length(offset) * 5.) + .114*seed + .325 * pow(seed,22.);
    flux *= 1. - smoothstep(delay,delay+.045,moment - touch.x);
  }
  if (flux <= 0.) return;

  float tint = floor(record.x/4096.);
  vec3 warm = mix(vec3(1.,.54,.25),vec3(1.,.891,.696),tint/9.);
  vec3 cold = mix(vec3(1.,.99,.94),vec3(.55,.75,1.),(tint-9.)/6.);
  vec3 colour = tint < .5 ? vec3(1.,.18,.046) : tint <= 9. ? warm : cold;
  float pitch = size.y * span / 4096.;
  aperture = (vec2(mod(floor(record.y/1024.),8.),floor(record.y/8192.)) + 1.) * pitch / 2.3;
  float daylight = (1. - stack) * smoothstep(-7.,3.,sunAlt);
  // Roll off the brightest rooms before additive blending turns
  // their warm and cool panes into identical white dots.
  float energy = flux / (1. + .22 * flux * flux);
  emission = colour * energy * city * (1.-daylight);
  widthPx = ceil(max(aperture.x,aperture.y)+8.*dpr);
  gl_PointSize = widthPx;
  gl_Position = vec4(2.*x-1., 1.-2.*y, 0., 1.);
}
