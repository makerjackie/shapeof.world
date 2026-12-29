uniform sampler2D landscape, grove, camp, buildings;
uniform float ledge, relief;
in vec2 frameUV;
out vec4 fragment;
vec4 over(vec4 near, vec4 far) {
  float a = near.a + far.a * (1.-near.a);
  return vec4(mix(far.rgb,near.rgb,near.a/max(a,.0001)),a);
}
void main() {
  vec2 q = frameUV;
  vec3 p = ray(q * size);
  float y = 1. - q.y - ledge, ratio = size.x/size.y;
  if (p.z > .39 && y < -.35) discard;
  float h = degrees(asin(clamp(p.z,-1.,1.)));
  float az = atan(-p.y,p.x) / (2.*PI);
  vec2 uv = vec2(az, (.0625 - h / (360.*relief)) * 12.8);
  float lod = max(0., log2(float(textureSize(landscape,0).x) / (2.*PI*lens.z)));
  vec4 land = textureLod(landscape, uv, lod);
  float twilight = smoothstep(-17., 3., sunAlt) * (1. - stack);
  float toward = sq(sq(sat(.5+.5*dot(p,sun))));
  float haze = land.r;
  vec3 lit = vec3(.117,.133,.17) + vec3(.16,.19,.25) * moonGlow * (1. - stack);
  lit += twilight * mix(vec3(.33,.33,.46),vec3(.76,.36,.25),toward);
  vec3 base = vec3(.009,.01,.017);
  fragment = vec4(base + haze * lit * smoothstep(-4.,0.,h),land.a);

  if (city>.001) {
    fragment.rgb += city * vec3(.15,.10,.067) * textureLod(districts,vec2(q.x,.5),0.).g * smoothstep(-5.,3.,h);
    float scale = max(1.93,ratio);
    vec2 coord = vec2(.5+(q.x-.5)*ratio/scale,1.+(y-.137)*4096./(896.*scale));
    if (coord.y>0.) {
      float level = max(0.,log2(4096./(scale*size.y))-.62);
      vec4 facades = textureLod(buildings,coord,level);
      // A circuit serves a cluster of rooms, not a column of pixels.
      vec2 circuit = floor(coord * vec2(106.,64.));
      float delay = fract(sin(dot(circuit,vec2(1.349,3.1415))) * 2357.37);
      float litWindows = smoothstep(.24,.76,textureLod(districts,vec2(q.x+.034*(delay-.5),.5),0.).r);
      vec3 bloom = textureLod(buildings,coord,level+2.).rgb;
      float day = smoothstep(-7., 3., sunAlt)*(1.-stack);
      vec3 dusk = vec3(.037,.042,.068)*clamp(1.9-coord.y,.48,1.12)+day*vec3(.21,.24,.30);
      vec3 windows = (facades.rgb*1.06 + .28*bloom + vec3(.056,.032,.012)*coord.y)
        * (1.-.41*smoothstep(.57,1.,coord.y))
        * litWindows*(1.-day);
      fragment = over(vec4(dusk+windows,facades.a*city),fragment);
    }
  }

  // Near silhouettes. Keep needles at the resolution of the sensor.
  // At the equator, leave Polaris just above a low, distant ridge.
  // The observer stays on a near crest, clear of the flat horizon.
  y += .033*(1.-smoothstep(.05,.42,relief))*(1.-city)*exp(-sq((q.x-.677)/.129));
  float span = min(.272,ratio*.39);
  vec2 tree = vec2((q.x-1.)*ratio/span+.70, (y-.079)/span + 1.);
  if (tree.x >= 0. && tree.y >= 0. && tree.y <= 1.) {
    float coverage = textureLod(grove,tree, max(0.,log2(1024./(size.y*span))-.5)).r;
    fragment = over(vec4(base + .029 * lit, coverage),fragment);
  }
  if (y >= -.064) {
    vec4 front = textureLod(camp,vec2(q.x,(y+.064)/.16),max(0.,log2(3000./size.y)-.61));
    front.rgb += twilight*vec3(.022,.021,.026);
    fragment = over(front,fragment);
  }
}
