#include <metal_stdlib>
using namespace metal;
inline uint3 pcg3(uint3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z;
  v.y += v.z * v.x;
  v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z;
  v.y += v.z * v.x;
  v.z += v.x * v.y;
  return v;
}
inline float3 h3(int3 c, int f, uint s) {
  c = ((c % f) + f) % f;
  return float3(pcg3(uint3(c) + uint3(s * 17u, s * 59u, s * 113u))) * (1.0 / 4294967295.0);
}
inline float worley(float3 p, int f, uint s) {
  p *= f;
  int3 c = int3(floor(p));
  float3 q = p - floor(p);
  float m = 9;
  for (int z = -1; z <= 1; z++)
    for (int y = -1; y <= 1; y++)
      for (int x = -1; x <= 1; x++) {
        int3 o = int3(x, y, z);
        float3 v = float3(o) + h3(c + o, f, s) - q;
        m = min(m, dot(v, v));
      }
  return sqrt(m);
}
inline float perlin(float3 p, int f, uint s) {
  p *= f;
  int3 c = int3(floor(p));
  float3 q = p - floor(p);
  float3 u = q * q * q * (q * (q * 6 - 15) + 10);
  float r = 0;
  for (int i = 0; i < 8; i++) {
    int3 o = int3(i & 1, (i >> 1) & 1, i >> 2);
    float3 g = normalize(h3(c + o, f, s) * 2 - 1 + 1e-5);
    float3 w = mix(1 - u, u, float3(o));
    r += w.x * w.y * w.z * dot(g, q - float3(o));
  }
  return r * 1.5;
}
inline float dome(float3 p, int f, uint s) {
  float w = worley(p, f, s);
  return .35 - w * w;
}
/* A: R smooth fractal, G three octaves of domes, B one octave of domes, A fine domes */
kernel void bakeA(texture3d<float, access::write> t [[texture(0)]],
                  uint3 id [[thread_position_in_grid]]) {
  float3 p = (float3(id) + .5) / float(t.get_width());
  float f = 0, a = .5;
  for (int o = 0; o < 4; o++) {
    f += a * perlin(p, 4 << o, uint(o + 1));
    a *= .5;
  }
  float w0 = dome(p, 4, 11), w1 = dome(p, 8, 12), w2 = dome(p, 16, 13), w3 = dome(p, 32, 14);
  t.write(float4(f, w0 * .60 + w1 * .32 + w2 * .17, w0, w2 * .64 + w3 * .36), id);
}
kernel void bakeB(texture3d<float, access::write> t [[texture(0)]],
                  uint3 id [[thread_position_in_grid]]) {
  float3 p = (float3(id) + .5) / float(t.get_width());
  float4 r = 0;
  for (int k = 0; k < 4; k++) {
    float a = .55;
    for (int o = 0; o < 4; o++) {
      r[k] += a * perlin(p, 3 << o, uint(31 + k * 7 + o));
      a *= .5;
    }
  }
  t.write(r, id);
}
