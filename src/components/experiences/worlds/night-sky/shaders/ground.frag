uniform sampler2D landscape;
out vec4 fragment;
void main() {
  vec3 p = ray(gl_FragCoord.xy);
  if (p.z > .39) discard;
  float h = degrees(asin(clamp(p.z,-1.,1.)));
  float az = atan(-p.y,p.x) / (2.*PI);
  vec2 uv = vec2(az, (.0625 - h / 360.) * 12.8);
  float lod = max(0., log2(float(textureSize(landscape,0).x) / (2.*PI*lens.z)));
  vec4 land = textureLod(landscape, uv, lod);
  float twilight = smoothstep(-17., 3., sunAlt) * (1. - stack);
  float toward = sq(sq(sat(.5+.5*dot(p,sun))));
  float haze = land.r;
  vec3 lit = vec3(.117,.133,.17) + vec3(.16,.19,.25) * moonGlow * (1. - stack);
  lit += twilight * mix(vec3(.33,.33,.46),vec3(.76,.36,.25),toward);
  vec3 base = vec3(.009,.01,.017);
  fragment = vec4(base + haze * lit * smoothstep(-4.,0.,h),land.a);
}
