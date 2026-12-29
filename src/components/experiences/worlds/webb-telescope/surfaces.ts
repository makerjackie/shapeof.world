// The finishes are stored per vertex. One draw per rigid part is sufficient,
// even on the spacecraft bus with its radiators, cables, fabric and metal.
export const surfaceVertex = `
  #ifdef MEMBRANES
    uniform float lift[5];
  #endif
  attribute vec4 finish;
  varying vec4 coat;
  varying vec3 pos, local, N;
  varying vec2 st;
  void main() {
    vec4 p = modelMatrix * vec4(position, 1.);
    #ifdef MEMBRANES
      p.y += lift[int(finish.r*255.-211.5)];
    #endif
    pos = p.xyz;
    local = position;
    N = vec3(vec4(normalMatrix * normal, 0.) * viewMatrix);
    coat = finish;
    st = uv;
    gl_Position = projectionMatrix * viewMatrix * p;
  }
`

export const light = `
  varying vec4 coat;
  varying vec3 pos, local, N;
  varying vec2 st;
  uniform vec3 sun, centre;
  uniform mat4 sunView;
  uniform highp sampler2DShadow shadowDepth;
  uniform float texel, wrinkles, isolated, heat;
  uniform sampler2D foil, behind;
  uniform vec2 screenSize;
  const vec3 white = vec3(1.06,1.01,.947);
  const vec3 cool = vec3(.8,.84,1.);
  float sat(float x) { return clamp(x, 0., 1.); }
  float sq(float x) { return x*x; }
  float randomAt(vec2 pos) {
    vec3 v = fract(pos.xyx * vec3(.1031,.103,.0973));
    v += dot(v, v.yzx + 33.33);
    return fract((v.x+v.y)*v.z);
  }
  float exposure(vec3 face) {
    float cosA = dot(face, sun);
    if (cosA <= .001) return 0.;
    vec3 coord = (sunView * vec4(pos + face * .012, 1.)).xyz * .5 + .5;
    if (max(abs(coord.x-.5),abs(coord.y-.5))>.499) return 1.;
    coord.z -= .000023 + .00018 * (1.-cosA);
    vec2 t = vec2(.63,.22)*texel;
    return .25 * (texture(shadowDepth, coord + vec3(t,0.))
                + texture(shadowDepth, coord - vec3(t,0.))
                + texture(shadowDepth, coord + vec3(t.y,-t.x,0.))
                + texture(shadowDepth, coord - vec3(t.y,-t.x,0.)));
  }
  // A small shoulder on the highlights keeps the colour of the aluminised film.
  vec3 rolloff(vec3 c) {
    vec3 over = max(c - .77,vec3(0.));
    return min(c,vec3(.77)) + .23 * (1.- exp(-4.35 * over));
  }
  // Resolve occlusion before blending. A transparent truss would otherwise
  // show its back faces and the interior of every housing as it fades.
  vec4 hardwareColour(vec3 c) {
    if (isolated > 0.) c = mix(c,texture2D(behind,gl_FragCoord.xy/screenSize).rgb,isolated);
    return vec4(c,1.);
  }
  float grid(float x, float thickness) {
    float w = max(.001,fwidth(x));
    float d = abs(fract(x+.5)-.5);
    return (1.-smoothstep(thickness-.5*w,thickness+.5*w,d)) * sat(thickness*2./w);
  }
  vec3 fold(vec2 p) {
    return (texture2D(foil, p).rgb - .5) * wrinkles;
  }
  float reflection(vec3 r, float softness) {
    float a = r.y + .3*r.x + .22*r.z;
    float b = r.z - .65*r.x;
    float band = exp(-sq(a-.24)*18./softness);
    float stripe = exp(-sq(b+.48)*56./softness) * (.64-.35*r.y);
    return .125 + .24 * (r.x*.5+.5) + .53 * band + .68*stripe
      + .38 * exp(-sq(a+.426)*175./softness) + .18*exp(-sq(a-.22)*1100./softness);
  }
`

export const metal = light + `
  void main() {
    vec3 n = normalize(N);
    vec3 eye = normalize(cameraPosition-pos);
    if (dot(n, eye) < 0.) n = -n;
    float vis = exposure(n);
    float kind = floor(coat.w+.5);
    vec3 color = coat.rgb;
    float noise = randomAt(floor(gl_FragCoord.xy)) - .5;
    float cavity = 1.;
    if (kind == 2.) {
      // Different, non-aligned scales break up repeats on the long pallets.
      vec2 q = vec2(local.x+.68*local.z, local.y-.81*local.z+.23*local.x);
      vec3 a = fold(q*.412), b = fold(q.yx*1.174);
      vec3 f = a + b*.46;
      n = normalize(n + vec3(f.x, f.y, .68*f.x-.81*f.y)*1.02);
      cavity = clamp(.922 + f.z*.68,.55,1.09);
    }
    float cosine = sat(dot(n,eye)), edge = pow(1.-cosine,3.);
    float diffuse = vis * sqrt(max(dot(n,sun),0.));
    vec3 r = reflect(-eye,n);
    float h = sat(dot(r,sun));
    float env = reflection(r, 1.);
    float bounce = .128 + .23*sat(dot(n,vec3(-.64,.36,.62))) + .025*n.y;
    vec3 base = cool*bounce + white*diffuse*.92;
    vec3 c;
    if (kind == 1.) {
      float lobe = .51 * pow(h,12.) + 2.7 * pow(h,85.);
      c = color * (.47*base + (.48*env + .13*edge) * (.78+.44*vis) + vis * lobe * white);
      c += .16*edge * (vis+.31);
    } else if (kind == 2.) {
      float gleam = (pow(h,3.)*.54 + pow(h,23.)*1.74 + 3.8*pow(h,170.))*vis;
      float bright = env * (.68 + .34*vis) + .19*edge;
      c = color * cavity * (bright * (.51+.79*env) + base*.32 + white*gleam);
      c += (edge*.18 + gleam*.073) * cavity;
      c += color * .25 * (.44+edge) * sat(n.y);
    } else if (kind == 3.) {
      float stitch = grid((local.y+local.x)*131.,.26);
      c = color * (.68*base+.155+.158*env+.13*stitch)
        + .212*edge*cool + .065*env + vis*white*(.118*pow(h,9.)+.39*pow(h,92.));
    } else if (kind == 4.) {
      float side = min(st.x,1.-st.x);
      float creases = exp(-side*15.);
      float turn = exp(-min(st.y,1.-st.y)*36.);
      float pad = .83-.27*creases-.08*turn+.024*grid(st.x*3.,.024);
      c = color * (.56*base + vec3(.09,.074,.062)) * (pad + noise*.081);
    } else if (kind == 5.) {
      vec2 q = st * vec2(28., 29.);
      float cell = max(grid(q.x,.028),grid(q.y,.042));
      float contact = grid(q.x*3.,.02);
      vec3 blue = color * (1.13 - .32*randomAt(floor(q))) + vec3(.14,.096,.08)*contact;
      c = mix(blue, vec3(.74,.55,.32),cell*.6)*(.45*env + base);
      c += cool * (.18*pow(h,22.) + .22*edge);
    } else if (kind == 7.) {
      float rib = grid(local.y*45.,.182);
      c = color * (.746*base + .35*env + .14*edge) * (.63+rib);
    } else if (kind == 9.) {
      float grain = noise*.019;
      float grazing = smoothstep(.0,.91,cosine);
      c = color * ((.70*cool*bounce + white*vis*pow(sat(dot(n,sun)),.72)*.921 + (.057+grain)*env)*(.91+.09*grazing)
         + white * vis * (.085*pow(h, 16.) + .28*pow(h,170.))) + .09 * edge * cool;
    } else {
      c = color * (.94*base + .086*env) + .116*edge*cool + .22*vis*pow(h,32.);
    }
    // The turned edge on the sunward side picks up a thin, warm line.
    // Keep the lit shell unchanged and the telescope in shade above the film.
    if (sun.y < 0.) {
      float facing = sat(dot(n,normalize(vec3(sun.x*5.,sun.y,sun.z))));
      float rim = (1.-smoothstep(.032,.43,cosine))*smoothstep(.012,.76,facing);
      c *= 1.-heat*.25*smoothstep(.74,2.,pos.y);
      if (kind == 5.) {
        vec2 border = min(st,1.-st);
        rim *= .035+.965*(1.-smoothstep(.001,.012,min(border.x,border.y)));
      }
      c += vec3(1.,.911,.737)*rim*(.68+.46*vis)*sat(-sun.y);
    }
    gl_FragColor = hardwareColour(rolloff(c)+noise*.006);
  }
`
