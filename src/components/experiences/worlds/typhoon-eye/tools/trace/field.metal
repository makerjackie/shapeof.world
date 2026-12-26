constant float SMAX = 48.0;
constant float TOP = 17.0;
inline float wallR(float h) {
  float t = max(0., h - 12.0);
  return 9.5 + .1 * h + .018 * h * h + .42 * t * t;
}
inline float3 spin(float3 p, float f) {
  float2 cs = float2(cos(f), sin(f));
  return float3(cs.x * p.x - cs.y * p.z, p.y, cs.y * p.x + cs.x * p.z);
}
inline float cloud(float3 p, T3 A, T3 B, T2 M, T2 F, constant Cfg &c, thread float &skip) {
  skip = 0;
  float r2 = dot(p.xz, p.xz), h = p.y + r2 / 12742, r = sqrt(r2);
  if (h > TOP) {
    skip = max(h - TOP, .02);
    return 0;
  }
  if (h < 0) return 0;
  float d0 = (r - wallR(h)) * .93;
  const float reach = 2.1;
  float sw = max((-d0 - reach) * .75, 0.), sf = r < 13 ? max(h - 2.1, 0.) : 1e3,
        dens = 0;  // how far the wall and the low clouds are at least
  if (sw <= 0) {
    if (d0 > 2.8 && h < 13.) return SMAX;
    float3 o = float3(p.x, h, p.z), q = spin(o, -.072 * h);
    float4 w = B.sample(S, q * float3(1, .5, 1) / 12.);
    float up = ss(9.8, 14.6, h);
    float act = ss(-.10, .12, w.w + .20 - .012 * h + .40 * w.x) * (1 - .8 * up);
    float3 q1 = q + w.xyz * float3(1.7, 1.2, 1.7);
    float ridge =
        .6 * A.sample(S, q1 * float3(1, .20, 1) / 11.).b +
        .55 * A.sample(S, q1 * float3(1, .24, 1) / 5.3 + .6).b;  // leaning columns, 1.3 to 3 km apart
    float b1 =
        A.sample(S, q1 * float3(1, .55, 1) / 4.2 + .31).g;  // towers of about 1 km with domes on them
    float bm = A.sample(S, (mix(q1, o + w.xyz * 1.2, .4)) * float3(1, .7, 1) / 2.7 + .63)
                   .g;  // half-size heads between the towers and the crumbs
    float d =
        d0 + (1.10 * ridge + mix(.28, 1.40, act) * b1 + mix(.05, .85, act) * bm + .50 * (act - .6)) *
                 (1 - .72 * up);
#ifdef INTERIOR
    float soft = mix(.34, .026, act);
#else
    float soft = mix(.17, .022, act);
#endif
    if (d > -.8 && d < soft + .75) {
      float3 w2 = B.sample(S, q1 / 2.1).xyz;
      float3 q2 = mix(q1, o + w.xyz * 1.2, .65) + w2 * .30;
      float b2 = A.sample(S, q2 * float3(1, .85, 1) / 1.25 + .17).g, b3 = A.sample(S, q2 / .34 + .43).g;
      float n = B.sample(S, q2 / 1.4 + .7).x;
#ifdef INTERIOR
      d += (mix(.18, .80, act) * b2 + mix(.06, .27, act) * b3 + mix(.22, .10, act) * n) * (1 - .55 * up);
      if (d < 0) sw = max(-d * .33, .004);
    }
#else
      float b4 = A.sample(S, q2 / .115 + .71).g;
      d += (mix(.30, .80, act) * b2 + mix(.13, .28, act) * b3 + mix(.05, .09, act) * b4 +
            mix(.20, .10, act) * n) *
           (1 - .55 * up);
      if (d < 0) sw = max(-d * .33, .004);
    }
#endif
    else if (d <= -.8)
      sw = (-d - .6) * .42;
    float t = 15.3 + .5 * ridge + .25 * b1 - h;
    float body = min(d, t * 1.3);
    soft = mix(soft, 1.15, up * up);
    dens = SMAX * mix(1., .075, up) * ss(0., soft, body);
    // the feathered edge: thin ice cloud blown out over the rim
    if (h > 12.2) {
      float az = atan2(o.x, o.z) * 15. - 7. * log(max(r, 1.) / 15.);
      float f1 = .9 * B.sample(S, float3(az / 31.4159, h / 8., r / 7.)).x +
                 .7 * B.sample(S, float3(az / 11.781, h / 4., r / 2.9) + .3).y +
                 .35 * A.sample(S, float3(az / 5.89, h / 2., r / 1.3) + .1).r;
      float lay = ss(12.4, 14.4, h) * (1 - ss(15.6, 16.9, h));
      float in = ss(-1.6, 1.3, d0 + 1.5 * f1 + .35 * (h - 14.));
      dens = max(dens, .95 * lay * in * saturate(.22 + 1.9 * f1));
      sw = in > 0 ? min(sw, .12) : min(sw, .3);
    }
  }
  if (sf <= 0) {
    float3 q = spin(float3(p.x, h, p.z), .36 * r), o = float3(p.x, h, p.z);
    float big = B.sample(S, float3(q.x, .2, q.z) / 6.8).x,
          mid = B.sample(S, float3(q.x, .9, q.z) / 2.3).y;
    float cov = 1.05 * big + .70 * mid + .75 * ss(6.2, 10.8, r) - .07;
    float3 wv = B.sample(S, o / 2.9 + .2).xyz;
    float3 o1 = o + wv * .45;
    float dm = A.sample(S, float3(o1.x, .35 + .12 * h, o1.z) / 2.2 + .2).g,
          dn = A.sample(S, float3(o1.x, .6 + .3 * h, o1.z) / 1.02 + .5).b;
    float y = (h - .42) / .70;
    float cc = cov + .72 * dm + .66 * dn;  // wide foot, narrower heads
    float d = min((cc - .95 * y * sqrt(max(y, 0.))) * .46, (h - .40) * 1.1);
#ifdef INTERIOR
    if (d > -.4 && d < .5) {
      float3 w2 = B.sample(S, o1 / 1.1).xyz;
      float3 q2 = o1 + w2 * .12;
      float b2 = A.sample(S, q2 / .80 + .17).g, b3 = A.sample(S, q2 / .22 + .43).g;
      float k = ss(.35, .6, h);
      d += k * (.33 * b2 + .12 * b3) + .09 * w2.x;
      if (d < 0) sf = max(-d * .3, .004);
    }
#else
    if (d > -.4 && d < .5) {
      float3 w2 = B.sample(S, o1 / 1.1).xyz;
      float3 q2 = o1 + w2 * .12;
      float b2 = A.sample(S, q2 / .80 + .17).g, b3 = A.sample(S, q2 / .22 + .43).g;
      float k = ss(.35, .6, h);
      float b4 = A.sample(S, q2 / .075 + .71).g;
      d += k * (.34 * b2 + .17 * b3 + .06 * b4) + .09 * w2.x;
      if (d < 0) sf = max(-d * .3, .004);
    }
#endif
    else if (d <= -.4)
      sf = (-d - .28) * .5;
#ifdef INTERIOR
    dens = max(dens, 34 * ss(0., .12, d));
  }
#else
    dens = max(dens, 44 * ss(0., .075, d));
  }
#endif
  if (dens <= 0) skip = max(min(sw, sf), .004);
  return dens;
}
inline void seaLook(float3 p, float3 d, float dist, bool prim, T3 B, T3 A, constant Cfg &c,
                    thread float3 &alb, thread float &foam) {
  alb = float3(.010, .027, .056);
  foam = .02;
  float r = length(p.xz);
  if (prim) {
    float3 q = spin(p, .12 * r);
    float2 u = q.xz;
    float gust =
        B.sample(S, float3(u.x, .1, u.y) / 4.1).x + .6 * B.sample(S, float3(u.x, .6, u.y) / 1.3).y;
    float n = A.sample(S, float3(p.x, .2, p.z) / .50).b +
              .75 * A.sample(S, float3(p.x, .7, p.z) / .19).a +
              .35 * A.sample(S, float3(p.x, .3, p.z) / .07).a;
    float px = dist * .0016;
    float cover = .012 + .022 * ss(5, 11, r) + .02 * max(gust, 0.);
    float f = ss(.46 - px, .62 + px, n + cover * 2.);
    foam = f * .5;
    alb = mix(alb * (1 + .6 * gust), float3(.42, .52, .60), foam);
  }
}
