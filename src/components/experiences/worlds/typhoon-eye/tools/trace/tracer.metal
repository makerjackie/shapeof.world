struct Cfg {
  float4 cam, right, up, fwd, sun;
  float4 a;
  uint4 dim;
  uint4 tile;
  float4 b;
  float4 c;
};
constexpr sampler S(filter::linear, address::repeat);
constexpr sampler SC(filter::linear, address::clamp_to_edge);
typedef texture3d<float, access::sample> T3;
typedef texture2d<float, access::sample> T2;
constant float PI = 3.14159265;
inline float ss(float a, float b, float x) {
  float t = saturate((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
inline uint rnd(thread uint &s) {
  s = s * 747796405u + 2891336453u;
  uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
  return (w >> 22u) ^ w;
}
inline float U(thread uint &s) {
  return float(rnd(s) >> 8) * (1.0 / 16777216.0);
}
inline float height(float3 p) {
  return p.y + dot(p.xz, p.xz) / 12742.0;
}

/*FIELD*/

/* ---- air ---- */
#ifdef SPACE
constant float3 BR =
    float3(5.6, 15.2, 25.5) * 1e-3;  // blue as a camera takes it, broad rather than one violet line
#else
constant float3 BR = float3(5.8, 13.5, 33.1) * 1e-3;
#endif
#ifdef SPACE
constant float3 BO = 0;  // ozone would turn the far clouds pink, which no camera in orbit shows
#else
constant float3 BO = float3(.65, 1.88, .085) * 1e-3;
#endif
inline float3 airTau(float h, float mu) {  // to the top of the air, plane-parallel with a soft horizon
  float m = 1 / (max(mu, 0.) + .15 * pow(93.9 - acos(clamp(mu, 0., 1.)) * 57.2958, -1.253));
  return (BR * 8 * exp(-h / 8) + BO * 30 * (1 - ss(10, 35, h)) + .004 * 1.2 * exp(-h / 1.2)) * m;
}
inline float3 sunAt(constant Cfg &c, float h) {
  return c.b.x * float3(1.0, .985, .955) * exp(-airTau(max(h, 0.f), c.sun.y));
}
inline float3 sunP(constant Cfg &c, float3 p) {
  float3 u = normalize(float3(p.x / 6371, 1, p.z / 6371));
  return c.b.x * float3(1.0, .985, .955) * exp(-airTau(max(height(p), 0.f), dot(u, c.sun.xyz)));
}
inline float phR(float m) {
  return .0596831 * (1 + m * m);
}
inline float hg(float m, float g) {
  float k = 1 + g * g - 2 * g * m;
  return .0795775 * (1 - g * g) / (k * sqrt(k));
}
inline float3 skyRad(constant Cfg &c, float3 d, float alt) {
  float3 L = 0, T = 1;
  float R = 6371;
  float3 o = float3(0, R + alt, 0);
  float b = dot(o, d), q = b * b - (dot(o, o) - (R + 90) * (R + 90));
  float t1 = -b + sqrt(max(q, 0.));
  float qg = b * b - (dot(o, o) - R * R);
  if (qg > 0 && -b - sqrt(qg) > 0) t1 = -b - sqrt(qg);
  int n = 40;
  float m = dot(d, c.sun.xyz), prev = 0;
  for (int i = 0; i < n; i++) {
    float u = (i + 1.) / n;
    float t = t1 * u * u;
    float dt = t - prev;
    float3 p = o + d * (prev + dt * .5);
    prev = t;
    float h = length(p) - R;
    if (h < 0) break;
    float3 br = BR * exp(-h / 8);
    float bm = .004 * exp(-h / 1.2);
    float3 ext = br + bm + BO * (1 - ss(10, 20, abs(h - 25)));
    float3 a = exp(-ext * dt);
    float mu = dot(normalize(p), c.sun.xyz);
    float3 E = c.b.x * float3(1, .985, .955) * exp(-airTau(h, mu));
    float3 s = E * (br * phR(m) + bm * (.7 * hg(m, .76) + .3 * .0796)) +
               br * c.b.x * .0796 * .32 * float3(.75, .9, 1.0);
    L += T * s * (1 - a) / max(ext, 1e-7);
    T *= a;
  }
  return L;
}
kernel void bakeSky(texture2d<float, access::write> t [[texture(0)]], constant Cfg &c [[buffer(0)]],
                    uint2 id [[thread_position_in_grid]]) {
  float2 uv = (float2(id) + .5) / float2(t.get_width(), t.get_height());
  float ph = uv.x * 2 * PI, v = uv.y * 2 - 1;
  float el = sign(v) * v * v * PI / 2;
  t.write(float4(skyRad(c, float3(cos(el) * sin(ph), sin(el), cos(el) * cos(ph)), max(c.b.z, .02)), 1),
          id);
}
inline float3 sky(T2 t, float3 d) {
  const float G = 1.0;
  float el = asin(clamp(d.y, -1., 1.));
  float v = sign(el) * sqrt(abs(el) / (PI / 2));
  float ph = atan2(d.x, d.z) / (2 * PI);
  return t.sample(SC, float2(fract(ph), v * .5 + .5)).rgb * G;
}

/* ---- medium walk ---- */
inline float walk(float3 o, float3 d, float tmax, float k, thread uint &s, T3 A, T3 B, T2 M, T2 F,
                  constant Cfg &c, thread bool &hit) {
  float t = 0;
  hit = false;
  float sm = SMAX * c.a.x * k, skip;
  if (cloud(o, A, B, M, F, c, skip) <= 0) t = skip;
  for (int i = 0; i < 900; i++) {
    t -= log(1 - U(s)) / sm;
    if (t > tmax) return tmax;
    float3 p = o + d * t;
    if (d.y >= 0 && height(p) > TOP) return tmax;
    float sg = cloud(p, A, B, M, F, c, skip);
    if (sg <= 0)
      t += skip;
    else if (U(s) * SMAX < sg) {
      hit = true;
      return t;
    }
  }
#ifndef INTERIOR
  if (height(o + d * t) > TOP - .2) return tmax; /* skimming along the top of the box */
#endif
  hit = true;
  return t;
}
/* light left after the cloud between a point and the sun */
inline float see(float3 o, float3 d, float k, thread uint &s, T3 A, T3 B, T2 M, T2 F, constant Cfg &c) {
  float t = 0, T = 1;
  float sm = SMAX * c.a.x * k;
  for (int i = 0; i < 500; i++) {
    t -= log(1 - U(s)) / sm;
    float3 p = o + d * t;
    float h = height(p);
    if (h > TOP) return T;
    if (h < 0) return 0;
    float skip;
    float sg = cloud(p, A, B, M, F, c, skip);
    if (sg <= 0) {
      t += skip;
      continue;
    }
    T *= 1 - sg / SMAX;
    if (T < .1) {
      if (U(s) > .35) return 0;
      T /= .35;
    }
  }
  return 0;
}
inline float3 turn(float3 d, float m, float ph) {
  float s = sqrt(max(0., 1 - m * m));
  float3 u = normalize(cross(abs(d.y) < .99 ? float3(0, 1, 0) : float3(1, 0, 0), d)), v = cross(d, u);
  return normalize(d * m + s * (u * cos(ph) + v * sin(ph)));
}
inline float pick(float g, float u) {
  if (abs(g) < .01) return 1 - 2 * u;
  float q = (1 - g * g) / (1 - g + 2 * g * u);
  return (1 + g * g - q * q) / (2 * g);
}

inline float3 air(constant Cfg &c, float3 o, float3 d, float t,
                  thread float3 &T) {  // blue air between the eye and the cloud
  float3 L = 0;
  T = 1;
  int n = 8;
  float dt = t / n, m = dot(d, c.sun.xyz);
  for (int i = 0; i < n; i++) {
    float h = max(height(o + d * (i + .5) * dt), 0.f);
    float3 br = BR * exp(-h / 8);
    float bm = c.c.x * exp(-h / c.c.y);
    float3 e = exp(-(br + bm) * dt);
    float3 E = sunAt(c, h);
    L += T * (1 - e) / (br + bm) *
         (E * (br * phR(m) + bm * (.6 * hg(m, .7) + .4 * .0796)) * c.c.z +
          (br + bm) * c.b.x * .0796 * c.c.w * float3(.8, .92, 1.));
    T *= e;
  }
  return L;
}

/* the same air seen from outside it: enter at 80 km, stop at a cloud, the sea or the far side */
inline float3 airFar(constant Cfg &c, float3 o, float3 d, float t1, bool stop, thread float3 &T) {
  float A = dot(d.xz, d.xz) / 12742.0, Bq = d.y + dot(o.xz, d.xz) / 6371.0, C = height(o) - 80;
  float q = Bq * Bq - 4 * A * C;
  T = 1;
  if (q <= 0) return 0;
  float t0 = max((-Bq - sqrt(q)) / (2 * A), 0.);
  if (!stop) t1 = (-Bq + sqrt(q)) / (2 * A);
  if (t1 <= t0) return 0;
  float3 L = 0;
  int n = stop ? 28 : 64;
  float prev = t0, m = dot(d, c.sun.xyz);
  for (int i = 0; i < n; i++) {
    float u = (i + 1.) / n;
    float t = stop ? t1 - (t1 - t0) * (1 - u) * (1 - u) : t0 + (t1 - t0) * u;
    float dt = t - prev;
    float3 p = o + d * (prev + dt * .5);
    prev = t;
    float h = max(height(p), 0.f);
    float3 br = BR * exp(-h / 8);
    float bm = c.c.x * .35 * exp(-h / 1.6);
    float3 ext = br + bm + BO * (1 - ss(10, 20, abs(h - 25)));
    float3 e = exp(-ext * dt);
    float3 E = sunP(c, p);
    L += T * (1 - e) / max(ext, 1e-8) *
         (E * (br * phR(m) + bm * (.6 * hg(m, .7) + .4 * .0796)) + br * E * .0796 * c.c.w);
    T *= e;
  }
  return L;
}
inline float seaHit(float3 o, float3 d) {
  if (d.y > -1e-4 && height(o) < 30) {
  }
  float b = 2 * (d.y + dot(o.xz, d.xz) / 6371.0), a = dot(d.xz, d.xz) / 12742.0 * 4,
        cc = height(o);  // a t^2/4 + b t/2 + c = 0
  float A = a / 4, Bq = b / 2;
  float q = Bq * Bq - 4 * A * cc;
  if (q < 0) return 1e9;
  float t;
  if (A < 1e-9)
    t = -cc / Bq;
  else
    t = (-Bq - sqrt(q)) / (2 * A);
  return t > 1e-4 ? t : 1e9;
}

kernel void trace(constant Cfg &c [[buffer(0)]], device float4 *out [[buffer(1)]],
                  device float2 *dep [[buffer(2)]], device float4 *aux [[buffer(3)]], T3 A [[texture(0)]],
                  T3 B [[texture(1)]], T2 SK [[texture(2)]], T2 M [[texture(3)]], T2 F [[texture(4)]],
                  uint2 gid [[thread_position_in_grid]]) {
  uint2 px = gid + c.tile.xy;
  if (px.x >= c.dim.x || px.y >= c.dim.y) return;
  uint idx = px.y * c.dim.x + px.x;
  uint s = (px.x * 1973u + px.y * 9277u + c.tile.w * 26699u) | 1u;
  rnd(s);
  s ^= px.y * 7919u;
  rnd(s);
  float4 acc = 0;
  float2 dd = 0;
  float3 nn0 = 0; /* which way the first cloud faces: tells the denoiser real detail from noise */
  float G = c.a.y;
  for (uint k = 0; k < c.tile.z; k++) {
    float2 uv = (float2(px) + float2(U(s), U(s))) / float2(c.dim.xy);
    float3 d;
#ifdef INTERIOR
    if (c.dim.z == 1u) {
      float ph = (uv.x - .5) * 2 * PI, el = (.5 - uv.y) * PI;
      d = float3(cos(el) * sin(ph), sin(el), -cos(el) * cos(ph));
    }
#else
    if (c.dim.z == 1u) {
      float ph = mix(c.right.x, c.right.y, uv.x),
            el = mix(c.right.z, c.right.w, uv.y); /* a window of the whole round view */
      d = float3(cos(el) * sin(ph), sin(el), -cos(el) * cos(ph));
    }
#endif
    else {
      float2 q = (uv * 2 - 1);
      d = normalize(c.fwd.xyz + c.right.xyz * q.x * c.right.w - c.up.xyz * q.y * c.up.w);
    }
    float3 o = c.cam.xyz, L = 0, T = 1;
    int n = 0;
    bool first = true;
    float gl = 1;
    int seaN = 0;
    float far = 0;
    for (int bounce = 0; bounce < int(c.dim.w); bounce++) {
      float gp = n < 2 ? G : G * max(0., 1 - (n - 1) / 8.);
      float kk = (1 - G) / (1 - gp);
      if (n > 0 && n < 2) kk = 1;
      float ts = seaHit(o, d);
      bool hit;
      float t = walk(o, d, min(ts, c.a.w), kk, s, A, B, M, F, c, hit);
      bool sea = !hit && ts < c.a.w && t >= ts * .9999;
      if (first) {
        first = false;
        float3 Ta;
        float len = hit ? t : sea ? ts : 0;
        if (len > 0) {
          float3 a = o.y > 40 ? airFar(c, o, d, len, true, Ta) : air(c, o, d, len, Ta);
          L += a;
          T *= Ta;
          dd += float2(1 / len, 1);
        } else
          dd += float2(0, 1);
        far = len;
        if (!hit && !sea && o.y > 40) {
          float3 Ts;
          L += airFar(c, o, d, 0, false, Ts);
          break;
        }
        if (!hit && !sea) {
          L += sky(SK, d);
          float m = dot(d, c.sun.xyz);
          if (m > .99998) L += c.b.w * sunAt(c, o.y + 0.);
          break;
        }
      } else if (!hit && !sea) {
        L += T * sky(SK, d);
        break;
      }
      if (hit) {
        o += d * t;
        float h = height(o);
#ifndef INTERIOR
        if (n == 0 && seaN == 0 && c.b.w < .5) {
          float e = clamp(far * .0022, .012, 2.), sk;
          float3 g = float3(cloud(o + float3(e, 0, 0), A, B, M, F, c, sk) -
                                cloud(o - float3(e, 0, 0), A, B, M, F, c, sk),
                            cloud(o + float3(0, e, 0), A, B, M, F, c, sk) -
                                cloud(o - float3(0, e, 0), A, B, M, F, c, sk),
                            cloud(o + float3(0, 0, e), A, B, M, F, c, sk) -
                                cloud(o - float3(0, 0, e), A, B, M, F, c, sk));
          float l = length(g);
          nn0 += l > 1e-3 ? -g / l : -d;
        }
#endif
        float m = dot(d, c.sun.xyz);
        float ph = gp > .05 ? .88 * hg(m, gp) + .12 * hg(m, -.25) : .0795775;
#ifdef INTERIOR
        float v = see(o, c.sun.xyz, kk, s, A, B, M, F, c);
        if (v > 0) {
          float3 add = T * v * ph * sunAt(c, h);
          L += min(add, float3(n == 0 ? 40. : 12.));
        }
#else
        float v = see(o, c.sun.xyz, kk, s, A, B, M, F, c);
        if (v > 0) {
          float3 add = T * v * ph * sunP(c, o);
          L += min(add, float3(n == 0 ? 40. : 12.));
        }
#endif
        float mu = (gp > .05 && U(s) < .88) ? pick(gp, U(s)) : gp > .05 ? pick(-.25, U(s)) : 1 - 2 * U(s);
        d = turn(d, mu, U(s) * 2 * PI);
        n++;
        T *= c.b.y;
      } else {
        o += d * ts;
        o.y += 2e-3;
        float3 alb;
        float foam;
        seaLook(o, d, far, n == 0 && seaN == 0, B, A, c, alb, foam);
        if (seaN++ > 2) break;
#ifdef INTERIOR
        float3 sl = c.sun.xyz;
        float v = see(o, sl, 1, s, A, B, M, F, c);
        float3 E = sunAt(c, 0) * v * max(sl.y, 0.);
        L += T * alb / PI * E;
#else
        float3 sl = c.sun.xyz;
        float v = see(o, sl, 1, s, A, B, M, F, c);
        float3 up3 = normalize(float3(o.x / 6371, 1, o.z / 6371));
        float3 E = sunP(c, o) * v * max(dot(sl, up3), 0.);
        L += T * alb / PI * E;
#endif
        // glitter from the slopes of the waves
#ifdef INTERIOR
        float3 hv = normalize(sl - d);
        float s2 = c.b.w >= 0 ? .055 : .03;
        float tn = (1 - hv.y * hv.y) / (hv.y * hv.y);
        float F = .02 + .98 * pow(clamp(1 - dot(hv, sl), 0., 1.), 5.);
        L += T * (1 - foam) * .6 * sunAt(c, 0) * v * F * exp(-tn / s2) /
             (PI * s2 * 4 * pow(hv.y, 4.) * max(-d.y, .08));
#else
        float3 hv = normalize(sl - d);
        float s2 = .055;
        float hy = max(dot(hv, up3), 1e-3);
        float tn = (1 - hy * hy) / (hy * hy);
        float F = .02 + .98 * pow(clamp(1 - dot(hv, sl), 0., 1.), 5.);
        L += T * (1 - foam) * .6 * sunAt(c, 0) * v * F * exp(-tn / s2) /
             (PI * s2 * 4 * pow(hy, 4.) * max(-dot(d, up3), .08));
#endif
        float r1 = sqrt(-log(1 - U(s) * .98) * s2 * .7), a1 = U(s) * 2 * PI;
        float3 nn = normalize(float3(r1 * cos(a1), 1, r1 * sin(a1)));
        float f = (.02 + .98 * pow(clamp(1 + dot(d, nn), 0., 1.), 5.)) * (1 - foam);
        float pf = clamp(f + .25, .25, .75);
        if (U(s) < pf) {
          T *= f / pf;
          d = reflect(d, nn);
          if (d.y < .01) d.y = .01;
          d = normalize(d);
        } else {
          T *= alb / (1 - pf);
          float z = sqrt(U(s)), a2 = U(s) * 2 * PI, q = sqrt(1 - z * z);
          d = float3(q * cos(a2), z, q * sin(a2));
        }
        n = max(n, 1);
      }
      if (max3(T.x, T.y, T.z) < .02) break;
      if (bounce == int(c.dim.w) - 1) L += T * .45 * c.b.x / PI;
    }
    if (any(isnan(L)) || any(isinf(L))) L = 0;
    acc += float4(min(L, float3(60)), 1);
  }
  out[idx] += acc;
  dep[idx] += dd;
  aux[idx] += float4(nn0, float(c.tile.z));
}
