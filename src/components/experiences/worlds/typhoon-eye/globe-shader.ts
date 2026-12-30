import { globeGeometry } from './shaders'

/** Same rays, coordinate frame and vortex as the near view. This pass
 * integrates a thin atmosphere and lit cloud shell around the whole Earth. */
export const globeFragment = globeGeometry + /* glsl */ `
uniform sampler2D uFirst, uBase, uCloud, uWide, uStorm, uPacific, uCoast;
uniform float uDetail, uLocal, uRegion, uPixel, uEyeRadius, uPacificMix, uCoastMix;
out vec4 outColor;

// Lambert azimuthal equal area, centred on Megi (tools/globe.py).
vec2 disc(vec3 n){ return .5+n.xz/(2.32*sqrt(1.+n.y)); }
float cover(vec2 uv) {
  float c = texture(uCloud,uv).r;
  if (uDetail<1.) c = mix(texture(uFirst,uv*vec2(1./3.,.5)+vec2(0.,.5)).r,c,uDetail);
  return c;
}
vec3 ground(vec2 uv) {
  vec3 c = texture(uBase,uv).rgb;
  if (uDetail<1.) c = mix(texture(uFirst,uv*vec2(1./3.,.5)).rgb,c,uDetail);
  return c;
}
// The left half stores visible opacity, the right half the IR heights.
// Keep their mip footprints inside the respective half of the atlas.
vec2 deck(vec2 xz, float lod) {
  vec2 uv = vec2(.25,.5)+xz/vec2(3200.,1600.);
  lod += log2(float(textureSize(uStorm,0).y)/1600.);
  return vec2(textureLod(uStorm,uv,lod).r,textureLod(uStorm,uv+vec2(.5,0.),lod).r);
}
float regional(vec2 xz, float y, float lod) {
  vec2 ll = latlon(vec3(xz.x,y,xz.y));
  vec2 uv = vec2(ll.y-102.,42.-ll.x)/48.;
  float fine = textureLod(uPacific,uv,max(0.,lod-1.75)).r;
  if (uPacificMix<1.) {
    float low = textureLod(uFirst,uv*vec2(2./3.,1.)+vec2(1./3.,0.),max(0.,lod-3.)).r;
    fine = mix(low,fine,uPacificMix);
  }
  // The regional mosaic overlaps wide.webp but filters sun glint and
  // uses the same gap fill as the full hemisphere.
  float broad = textureLod(uWide,vec2((ll.y-82.)/90.,(63.-ll.x)/90.),max(0.,lod-2.65)).r;
  return mix(fine,broad,uRegion*.21*ss(1150.,810.,length(xz)));
}
// Use the actual infrared roof plus the small rolls of the live volume.
// Finite differences grow with the footprint of a pixel on the shell.
float roof(vec2 p) { return textureLod(uWeather,mapFor(p),0.).g; }
float ridges(vec2 p, vec2 towards) {
  float here = roof(p);
  float up = roof(p+towards), down = roof(p-towards);
  return (down-up)*1.38 + .85*(here-.5*(up+down));
}
vec3 space(vec3 d) {
  vec2 grid = (d.xz+.1*d.y)*1024.;
  vec3 q = fract(floor(grid).xyx*vec3(.1031,.1030,.0973));
  q += dot(q,q.yzx+33.33);
  float seed = fract((q.x+q.y)*q.z);
  float star = ss(.99935,1.,seed)*exp(-18.*dot(fract(grid)-.5,fract(grid)-.5));
  return vec3(.010,.014,.022)+vec3(.47,.50,.56)*star;
}
void main() {
  vec3 d = rayFor(vUv), o = uCam+vec3(0.,R,0.);
  float closest = -dot(o,d);
  vec3 tangent = o+d*closest;
  float impact = length(tangent);
  float above = impact-R;
  float aa = max(.5,fwidth(impact)*.55);
  vec3 sky = space(d);
  if (above>260. || closest<0.) { outColor = vec4(sky,1.); return; }

  float front = sqrt(max(0.,R*R-impact*impact));
  float t = closest-front;
  vec3 n = normalize(o+d*t);
  float mu = dot(n,uSun), facing = max(0.,-dot(n,d));
  float sun = max(0.,mu), day = ss(-.12,.19,mu), light = sqrt(sun);
  vec3 tangentSun = uSun-mu*n;
  float km = max(.1,uPixel*t);
  vec2 uv = disc(n);
  vec3 land = ground(uv);
  if (n.y>.97 && uCoastMix>0.) {
    vec2 ll = latlon(n*R-vec3(0.,R,0.));
    vec2 coast = vec2(ll.y-118.,28.-ll.x)/18.;
    vec2 edge = abs(coast-.5);
    float near = ss(.49,.39,max(edge.x,edge.y))*ss(15.,5.,km);
    land = mix(land,textureLod(uCoast,coast,max(0.,log2(km*.53))).rgb,near*uCoastMix);
  }
  float dry = ss(.064,.17,max(land.r,land.g));
  float shine = pow(max(dot(n,normalize(uSun-d)),0.),125.);
  vec3 sea = vec3(.019,.105,.212)+land*vec3(.26,.38,.58)+vec3(.62,.53,.40)*shine;
  vec3 surface = mix(sea,land*vec3(1.18,1.12,1.13)+vec3(.016,.043,.071),dry);
  surface *= (.05+.95*day)*(.13+1.04*light);

  // The cloud shell intercepts the ray slightly before it hits the sea.
  float top = closest-sqrt(max(0.,(R+12.)*(R+12.)-impact*impact));
  vec3 cloud = o+d*top;
  vec2 cuv = disc(normalize(cloud));
  float c = cover(cuv);
  float shadow = cover(disc(normalize(n+tangentSun*(.0019/max(.16,mu)))));
  float edge = cover(disc(normalize(cloud+tangentSun*max(16.,km))));
  float relief = (c-edge)*.34;
  float r = length(cloud.xz);
  float heart = 0.;
  if (r<2300. && cloud.y>0.) {
    Flow f = materialAt(cloud.xz,12.);
    float lod = log2(km);
    if (r>525. || uLocal<1.) {
      float a = regional(f.a,cloud.y-R,lod);
      if(f.blend>0.) a = mix(a,regional(f.b,cloud.y-R,lod),f.blend);
      c = mix(c,a,ss(2300.,1900.,r));
    }
    if (r<755. && uLocal>0.) {
      vec2 high = deck(f.a,lod);
      if (f.blend>0.) high = mix(high,deck(f.b,lod),f.blend);
      float w = ss(755.,525.,r)*uLocal;
      vec2 towardsSun = tangentSun.xz*max(6.,km);
      float slope = high.y-deck(f.a+towardsSun,lod).y;
      if (f.blend>0.) slope = mix(slope,high.y-deck(f.b+towardsSun,lod).y,f.blend);
      vec2 foot = n.xz*R+tangentSun.xz*(12./max(.22,mu));
      Flow shadeFlow = materialAt(foot,12.);
      float shade = deck(shadeFlow.a,lod).x;
      if (shadeFlow.blend>0.) shade = mix(shade,deck(shadeFlow.b,lod).x,shadeFlow.blend);
      shadow = mix(shadow,shade,w);
      relief = mix(relief,slope*.78+(high.y-.68)*.21,w);
      heart = w*ss(.38,.86,high.y);
      if (r<425. && km<22.) {
        vec2 towards = normalize(tangentSun.xz)*max(3.,km);
        float bump = ridges(f.a, towards);
        if (f.blend>0.) bump = mix(bump,ridges(f.b,towards),f.blend);
        relief += bump*ss(425.,270.,r)*ss(22.,8.,km)*w;
      }
      c = mix(c,high.x,w);
    }
    // At a full hemisphere the 26 km opening would be subpixel on a
    // phone. Enforce a visible minimum only until the true edge resolves.
    float eye = max(uEyeRadius,2.04*km);
    float rim = max(.22*eye,km*.8);
    float gap = ss(eye-rim,eye+rim,r);
    c *= gap;
    float glint = dot(cloud.xz/max(r,1.),tangentSun.xz);
    relief -= (.16+.59*glint)*ss(eye+rim*3.,eye-rim,r);
    surface = mix(vec3(.088,.155,.235),surface,gap);
  }
  vec3 direct = mix(vec3(1.,.67,.45),vec3(1.,.98,.95),ss(0.,.55,mu));
  vec3 white = vec3(.116,.161,.207)*day + direct*(.09+.80*light)*day;
  // As the sun sinks towards the oblique close shot, the tops still
  // catch direct light long after the sea below them falls into shadow.
  white = mix(white,vec3(.985,.953,.925),.75*heart*ss(4250.,980.,t));
  white *= .83+.18*heart+clamp(relief,-.42,.16);
  vec3 color = mix(surface*(1.-.51*shadow),white,clamp(c*1.13,0.,1.));

  // A thin, blue, sunlit limb fades out into vacuum on the night side.
  float grazing = pow(1.-facing,3.4);
  vec3 air = mix(vec3(.061,.21,.44),vec3(.35,.68,1.),grazing);
  color = mix(color,air*(.18+.82*light),(.065+.82*grazing)*day);
  float illumination = ss(-.21,.22,dot(tangent,uSun)/R);
  float falloff = exp(-max(above,0.)/37.);
  vec3 halo = mix(vec3(.030,.224,.65),vec3(.52,.84,1.),falloff)*falloff;
  vec3 limb = sky+halo*illumination*(.59+.47*light);
  color = mix(color,limb,ss(-aa,aa,above));
  outColor = vec4(color,1.);
}`
