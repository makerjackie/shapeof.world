#define NEARSEA 1
constant float SMAX = 48.0;
constant float TOP = 17.4;
inline float wallR(float h) {
  float t = max(0., h - 12.0);
  return 9.5 + .1 * h + .018 * h * h + .42 * t * t;
}
inline float3 spin(float3 p, float f) {
  float2 cs = float2(cos(f), sin(f));
  return float3(cs.x * p.x - cs.y * p.z, p.y, cs.y * p.x + cs.x * p.z);
}

/* The storm with its southern half lifted away. Three kinds of cloud: boiling towers (the wall of the
 * eye, one rain band), the layered shield they feed, rain hanging below. */
inline float cloud(float3 p, T3 A, T3 B, T2 M, T2 F, constant Cfg &c, thread float &skip) {
  skip = 0;
  float r2 = dot(p.xz, p.xz), h = p.y + r2 / 12742, r = sqrt(r2);
  if (h > TOP) {
    skip = max(h - TOP, .02);
    return 0;
  }
  if (h < 0) return 0;
  if (p.z > 3.2 && h > 1.9) {
    skip = max(min(p.z - 3., 1e3) * .9, .004);
    return 0;
  }
  float3 o = float3(p.x, h, p.z);
  float d0 = (r - wallR(h)) * .93;
  float dens = 0, sk = 1e3;
  if (p.z < 3.2) {
    if (d0 < -2.2)
      sk = min(sk, max((-d0 - 2.2) * .75, .004));
    else {
      float3 q = spin(o, -.072 * h);
      float4 w = B.sample(S, q * float3(1, .5, 1) / 12.);
      float up = ss(9.8, 14.6, h) * (1 - ss(19., 27., r));
      float act = ss(-.10, .12, w.w + .20 - .012 * h + .40 * w.x) * (1 - .8 * up);
      float3 q1 = q + w.xyz * float3(1.7, 1.2, 1.7);
      float ridge = .6 * A.sample(S, q1 * float3(1, .20, 1) / 11.).b +
                    .55 * A.sample(S, q1 * float3(1, .24, 1) / 5.3 + .6).b;
      float b1 = A.sample(S, q1 * float3(1, .55, 1) / 4.2 + .31).g,
            bm = A.sample(S, (mix(q1, o + w.xyz * 1.2, .4)) * float3(1, .7, 1) / 2.7 + .63).g;
      float rough = mix(.28, 1.40, act) * b1 + mix(.05, .85, act) * bm;
      float eye = d0 + (1.10 * ridge + rough + .50 * (act - .6)) * (1 - .72 * up);  // outside the opening
      float az = atan2(p.x, -p.z);
      // towers
      float wide = 6.2 + 1.6 * w.y - .10 * h;
      float t1 = min(wallR(h) + wide - r, 15.3 - h + 1.1 * b1);
      float rb = 33.5 + 4.2 * az * .5 + .30 * h + 1.6 * w.z;
      float t2 = min((3.1 + 1.4 * w.y - .10 * h - abs(r - rb)) * .9, (11.6 + 2. * w.x - h) * .8);
      float tow = max(t1, t2) + .45 * ridge + .95 * b1 + .75 * bm;
      // the shield: layered, thinner and softer, sagging where rain falls out
      float3 s1 = spin(o, -1.15 * log(max(r, 6.) / 20.));
      float4 l1 = B.sample(S, s1 * float3(1 / 21., 1 / 3.1, 1 / 21.) + w.xyz * .05),
             l2 = B.sample(S, s1 * float3(1 / 8., 1 / 1.15, 1 / 8.) + .37 + w.xyz * .08);
      float lay = l1.x + .55 * l2.y;
      float top = 15.3 - 1.7 * ss(22., 70., r) - h + .8 * lay + .35 * b1 * act;
      float base = h - (5.4 + 1.2 * ss(24., 60., r) + 1.6 * w.x + .8 * l1.z);
      float shi = min(top, base * .7 + .9 * lay);
      float cutT = -p.z - .2 + (1.25 * b1 + .95 * bm + .45 * ridge),
            cutS = -p.z - .2 + (.9 * lay + .45 * bm + .3 * w.x);
      float dT = min(min(eye, tow), cutT), dS = min(min(eye, shi), cutS);
      float near = max(dT, dS);
      if (near > -.7 && dT < .9) {
        float3 w2 = B.sample(S, q1 / 2.1).xyz;
        float3 q2 = mix(q1, o + w.xyz * 1.2, .65) + w2 * .30;
        float b2 = A.sample(S, q2 * float3(1, .85, 1) / 1.25 + .17).g, b3 = A.sample(S, q2 / .42 + .43).g;
        float n = (mix(.22, .72, act) * b2 + mix(.08, .30, act) * b3) * (1 - .45 * up);
        dT += n;
        dS += n * .35;
      }
      float sT = SMAX * mix(1., .12, up) * ss(0., mix(mix(.16, .035, act), 1., up * up), dT);
      float sS = (9. + 9. * ss(-.3, .4, lay)) * mix(1., .5, up) * ss(0., .85, dS);
      dens = max(sT, sS);
      sk = min(sk, near < 0 ? max(-near * .3, .004) : .004);
      // rain
      if (dens <= 0 && p.z < .6 && h < 8.) {
        float3 k = spin(o, -.05 * h);
        float cur = saturate(.40 + 2.1 * B.sample(S, float3(k.x, h * .07, k.z) / 8. + .3).y +
                             1.3 * B.sample(S, float3(k.x, h * .09, k.z) / 2.4 + .1).z);
        float under = ss(-.3, .9, eye) * (1 - ss(.2, 1.6, base)) * ss(.6, -1.6, p.z);
        float much = .16 + .95 * max(exp(-pow((r - rb) / 4., 2)), exp(-pow((r - 15.5) / 4.5, 2)));
        dens = max(dens, (.03 + cur * cur * much) * under * (1 - ss(55., 80., r)));
        if (dens > 0) sk = .3;
      }
    }
  } else
    sk = min(sk, max(p.z - 3., .05));
  bool in = r < 13;
  if (h < 1.9 &&
      (in ? p.z < 2.6 : p.z > -2.)) {  // heaped low cloud in the eye, a few over the open sea in front
    float3 q = spin(o, .36 * min(r, 14.));
    float big = B.sample(S, float3(q.x, .2, q.z) / 6.8).x,
          mid = B.sample(S, float3(q.x, .9, q.z) / 2.3).y;
    float cov =
        1.05 * big + .70 * mid +
        (in ? .70 * ss(6.2, 10.8, r) - .10 - 1.4 * ss(.4, 2.4, p.z) : -.47 - .25 * ss(20., 40., p.z));
    float3 o1 = o + B.sample(S, o / 2.9 + .2).xyz * .45;
    float dm = A.sample(S, float3(o1.x, .35 + .12 * h, o1.z) / 2.2 + .2).g,
          dn = A.sample(S, float3(o1.x, .6 + .3 * h, o1.z) / 1.02 + .5).b;
    float y = (h - .42) / .70;
    float d = min((cov + .72 * dm + .66 * dn - .95 * y * sqrt(max(y, 0.))) * .46, (h - .40) * 1.1);
    if (d > -.4 && d < .5) {
      float b2 = A.sample(S, o1 / .80 + .17).g, b3 = A.sample(S, o1 / .22 + .43).g;
      d += ss(.35, .6, h) * (.33 * b2 + .12 * b3);
    }
    dens = max(dens, 38 * ss(0., .10, d));
    sk = min(sk, d < 0 ? max(-d * .3, .004) : .004);
  } else if (h >= 1.9)
    sk = min(sk, max(h - 1.85, .004));
  else
    sk = min(sk, .25);
  if (dens <= 0) skip = clamp(sk, .004, 40.);
  return dens;
}
inline void seaLook(float3 p, float3 d, float dist, bool prim, T3 B, T3 A, constant Cfg &c,
                    thread float3 &alb, thread float &foam) {
  alb = float3(.010, .027, .056);
  foam = .02;
  float r = length(p.xz);
  if (prim) {
    float3 q = spin(p, .12 * min(r, 60.));
    float2 u = q.xz;
    float gust =
        B.sample(S, float3(u.x, .1, u.y) / 4.1).x + .6 * B.sample(S, float3(u.x, .6, u.y) / 1.3).y;
    float n = A.sample(S, float3(p.x, .2, p.z) / .50).b +
              .75 * A.sample(S, float3(p.x, .7, p.z) / .19).a +
              .35 * A.sample(S, float3(p.x, .3, p.z) / .07).a;
    float px = dist * .0016;
    float cover =
        .012 + .05 * ss(8., 12., r) * (1 - ss(17., 30., r)) + .022 * ss(5, 11, r) + .02 * max(gust, 0.);
    float f = ss(.46 - px, .62 + px, n + cover * 2.);
    foam = f * .5;
    alb = mix(alb * (1 + .6 * gust), float3(.42, .52, .60), foam);
  }
}
