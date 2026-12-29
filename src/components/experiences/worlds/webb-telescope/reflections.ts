import { light } from './surfaces'

// Trace the moving support and secondary assembly in each curved optical
// surface. This also works with the rods behind the camera or out of frame.
export const gold = light + `
  uniform vec3 support[8], secondary, earthAxis;
  uniform float earthSize, packed, sweep;
  uniform sampler2D stars, earth;
  const float pi = 3.141592654;
  vec2 sphereUv(vec3 p) {
    return vec2(.5 + atan(p.x,p.z) * .5/pi, .5 + asin(clamp(p.y,-1.,1.))/pi);
  }
  float rod(vec3 o, vec3 d, vec3 a, vec3 b, float width, inout float surface) {
    vec3 segment = b-a, v = segment - d * dot(segment,d);
    float t = sat(dot(o-a,v) / max(dot(v,v),.000001));
    vec3 h = a + t*segment - o;
    float s = dot(d,h);
    float r = length(h - s*d);
    float aa = max(fwidth(r)*.74,.002);
    float mask = step(.016,s) * (1.-smoothstep(width-aa,width+aa,r));
    surface = mix(surface, .063 + .705*pow(sat(r/width),3.) + .28*step(.93,fract(t*7.)), mask);
    return mask;
  }
  void main() {
    vec3 n = normalize(N), eye = normalize(cameraPosition-pos);
    if (dot(n, eye)<0.) { gl_FragColor = hardwareColour(vec3(.083)); return; }
    vec3 d = reflect(-eye, n);
    vec3 o = pos-centre;
    float id = floor(st.x+.5);
    float bias = randomAt(vec2(id,17.))-.5;
    float warmth = randomAt(vec2(id,41.))-.5;
    float nearEdge = 1.-sat(dot(eye,n));
    float sunshine = exposure(n);
    // Use a separate exposure for the faint light in the shadow of the shield.
    float h = d.y + d.x*.46 - d.z*.096 + bias*.048;
    float k = d.z - d.x*.85 + warmth*.086;
    float band = exp(-sq(h+.195)*72.);
    float broad = exp(-sq(k-.28)*6.98);
    float line = exp(-sq(k-.288)*347.);
    float l = .098 + .237*band + .138*line + .208*broad + .112*nearEdge + bias*.22;
    l += .197*pow(sat(dot(d,sun)),14.)*sunshine + .181*sunshine;
    l += .118 * exp(-sq(k-.605)*336.);
    l *= 1.-.54*exp(-sq(h+.286)*166.);
    l = max(.092,l);
    vec3 c = vec3(1.51*pow(l,.742), (1.064+.198*l+warmth*.066)*l, .025+.332*pow(l,1.49));
    c += vec3(.631,.53,.44)*exp(-sq(h+.11)*1839.);
    c += vec3(.5,.436,.309)*exp(-sq(h+.361)*271.);
    c += vec3(.245,.204,.158)*exp(-sq(h+.218)*1156.);
    c += vec3(.21,.16,.11)*exp(-sq(k-.677)*749.);
    // Earth's illuminated sphere, then the starlight behind it.
    float along = dot(earthAxis,d);
    vec3 radial = d * along - earthAxis;
    float off = length(radial) / max(earthSize,.00001);
    if (along > 0. && off < 1.03) {
      vec3 outward = normalize(radial - d * earthSize * sqrt(max(0.,1.-off*off)));
      vec2 uv = sphereUv(outward) + vec2(.07,.0);
      vec3 planet = texture2D(earth,uv).rgb;
      vec3 tint = vec3(1.15,.848,.32);
      float day = .314+1.06*sat(dot(outward,sun));
      float limb = .52*exp(-abs(off-1.)*94.);
      c = mix(c, tint * (mix(planet,vec3(dot(planet,vec3(.34,.58,.08))),.67)*day + limb + vec3(.259,.164,.056)), .783*(1.-smoothstep(.999,1.018,off)));
    } else {
      // Each off-axis patch looks out along its own reflected ray.
      // The catalogue is a point field. Preserve the narrow peaks of its stars.
      float star = texture2D(stars,sphereUv(d),-.65).r;
      c += vec3(1.,.958,.77) * smoothstep(.224,.632,star)*1.27;
    }
    // Approximate the silver return from the forward tray while it is upright.
    if (packed>0. && d.z>.01) {
      vec3 q = o + d * (.826-o.z) / d.z;
      float tray = (1.-smoothstep(.678,.722,abs(q.x))) * step(o.z,.826);
      vec3 wr = fold(q.xy*.86);
      vec3 reflected = vec3(1.49,1.05,.361) * (.72+wr.x*.394+wr.z*.244);
      c = mix(c,reflected,packed*tray*.72);
    }
    // A single travelling highlight across the joined parent surface.
    // Reflected struts occlude the return, including in the film below it.
    if (sweep >= 0.) {
      float x = o.x + .39*o.y - mix(-4.76,4.76,sweep) + (bias*.103+.12*d.y+.056*o.y*o.y);
      float beam = .42*exp(-sq(x)*1.97) + .72*exp(-sq(x)*21.) + .51*exp(-sq(x)*243.);
      c += vec3(1.,.918,.598)*beam;
    }
    float surface = 0., mask = 0.;
    for(int i=0; i<4; i++) {
      mask = max(mask,rod(o,d,support[i*2],support[i*2+1],i<2 ? .069 : .077, surface));
    }
    float detail = rod(o,d,secondary,secondary,.456,surface);
    detail = max(detail,rod(o,d,vec3(0.,0.,.04), vec3(0.,0.,.66),.376,surface));
    c = mix(c,vec3(1.,.667,.262)*surface,mask);
    c = mix(c,vec3(.173,.10,.04) * (.44 + surface),detail);
    // Sub-pixel glint at the edge of the polished bevel.
    float width = max(fwidth(st.y),.002);
    float lip = (1.-smoothstep(.0,.003+.72*width,st.y)) * min(1., .009 / width);
    float rim = .31 + .65*pow(sat(.5+.5*sin(3.6*d.y+7.*d.x+8.*d.z)),3.);
    c = mix(c,vec3(1.32,1.16,.79)*rim,lip*.84);
    c *= 1.-heat*.535;
    gl_FragColor = hardwareColour(rolloff(c)+(randomAt(gl_FragCoord.xy)-.5)*.008);
  }
`

// The cold side sees the real optical assembly through a mirrored camera.
// Perturb the look-up by the woven folds; the reflection breaks up as the
// membrane loses tension. The two hot outer faces carry the silicon tint.
export const blanket = light + `
  uniform mat4 reflectedView;
  uniform sampler2D image;
  uniform float shine, tension;
  void main() {
    vec3 n = normalize(N), eye = normalize(cameraPosition-pos);
    bool cold = dot(eye,n) >= 0.;
    if (!cold) n = -n;
    float visible = exposure(n);
    float layer = floor(coat.r*255.-211.5);
    vec2 uv = abs(st);
    float edgeDistance = min(1.-uv.x,1.-uv.y);
    float nearRim = exp(-edgeDistance*27.);
    // Seams run in the material coordinates of the continuously folding sheet.
    float x = pos.x, z = pos.z;
    vec2 q = vec2(x + .13*z, z + pos.y);
    vec3 f = fold(q*.117 + layer*.127);
    // Three spreading folds from each end fitting and a gentler pair from
    // the transverse boom. The middle of the sheet is almost flat.
    vec2 side = sign(vec2(x,z));
    float along = max(.12, (z>0. ? 10.25 : 10.947)-abs(z));
    float across = max(.12, 7.08-abs(x));
    float a = atan(abs(x)-.59,along);
    float b = atan(abs(z),across);
    float fan = (.83*sin(a*24.+.52) + .23*sin(a*43.+2.8))
      * smoothstep(.0,.75,abs(x)) * (1.-smoothstep(.12,5.9,along));
    float pull = sin(b*13.-.7) * smoothstep(.0,.43,abs(z)) * (1.-smoothstep(.12,5.6,across));
    vec2 slope = side * (vec2(cos(a),sin(a))*fan + vec2(sin(b),cos(b))*pull);
    float sway = .71 + .29*cos(.94*z + .5*x + layer);
    vec2 tilt = slope*(.067-.014*tension)*sway + f.xy*(.084-.041*tension);
    vec3 wet = normalize(n + vec3(tilt.x, .008*f.z, tilt.y));
    float diffuse = visible*sqrt(sat(dot(wet,sun)));
    float edge = pow(1.-sat(dot(wet,eye)),3.);
    vec3 r = reflect(-eye,wet);
    float spec = sat(dot(sun,r));
    float broad = reflection(r,1.6);
    vec3 tint = !cold && layer<1.5 ? vec3(.978,.713,.816) : vec3(.89,.841,.888);
    float streaks = sin(r.y*6.5+r.x*2.2-r.z*3.6);
    float crease = streaks*.126 + .254*exp(-sq(r.y-.38)*119.) + .267*exp(-sq(r.z+.661)*106.);
    vec3 c = tint * max(.072, .123+.36*broad + .029*f.z + .114*edge + crease);
    c += vec3(.114,.114,.129) * pow(sat(.68+streaks*.38),3.);
    c += vec3(.17,.151,.171)*exp(-sq(r.x-.45)*93.);
    c += mix(tint,white,.32) * diffuse * (.516+.49*broad);
    c += white * visible * (pow(spec,12.)*.8 + pow(spec,110.)*2.7);
    if(cold && shine>.001) {
      vec3 p = pos + r * max(2.,length(centre-pos));
      vec4 clip = reflectedView * vec4(p,1.);
      vec2 tc = clip.xy / clip.w * .5 + .5;
      if(all(greaterThan(tc,vec2(0.))) && all(lessThan(tc,vec2(1.)))) {
        vec4 reflected = texture2D(image,tc,1.);
        c = c*(1.-.731*reflected.a*shine) + reflected.rgb * shine * .815;
      }
      c *= 1.-.44*exp(-.15*dot(pos.xz,pos.xz));
    }
    // Dark recesses between the five real sheets. The rim turns the light.
    if(cold && layer<3.5) c *= .197 + .92*nearRim;
    if(!cold && layer>.5) c *= .17 + .508*nearRim;
    float border = exp(-edgeDistance*137.);
    c = mix(c, vec3(.94,.899,.866),border*.608);
    c += vec3(1.,.916,.77) * border * (.68+.42*edge) * smoothstep(-.56,.94,-st.x) * tension;
    // An exposed stack in the thermal close-up. Let the cut edges catch
    // the grazing light and show the progressively colder layers.
    if(isolated>.001) {
      float facing = layer*.25;
      vec3 edgeTint = mix(vec3(1.,.437,.126),vec3(.824,.893,.986),sqrt(facing));
      float loss = exp(-layer*1.26);
      // At grazing incidence each sheet picks up a long, broken reflection
      // of its neighbour. Keep the first, sunlit film below saturation.
      float v = .84*r.y + .48*(r.x-.32) + .038*(x-.41*z) + .009*layer;
      float pool = .49*exp(-sq(v+.026)*27.) + .32*exp(-sq(v-.047)*161.);
      float glint = .21*exp(-sq(v+.142)*396.) + .15*exp(-sq(v-.23)*319.);
      float bounce = .061 + pool*.32 + glint*.59 + .072*edge;
      vec3 back = mix(vec3(.83,.571,.563),vec3(.777,.806,.948),facing);
      vec3 face = back*bounce + .16*c + .079*tint*pull;
      face += vec3(.352,.086,.007)*loss;
      if(layer<.5) {
        face = .161*c + vec3(1.02,.714,.622)*(.319+.58*pool+.99*glint+.14*edge);
        face += vec3(.204,.226,.291)*pool*pool;
      }
      face += edgeTint*(.22*nearRim+.62*border);
      c = mix(c,face,isolated);
    }
    float weld = grid(x*1.32,.009);
    c += tint * (weld * .016 + .17*grid(uv.x*.5+.5,.003) + .16*grid(uv.y*.5+.5,.002));
    gl_FragColor = vec4(rolloff(c),1.);
  }
`
