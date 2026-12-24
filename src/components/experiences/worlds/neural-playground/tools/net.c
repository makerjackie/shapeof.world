/*
 * The whole learner: a network that is given a place in the picture and answers with a colour.
 *
 *   place (x, y) -> W units -> W units -> W units -> colour (r, g, b), every unit is a sine
 *
 * All of its 2*W*W + 8*W + 3 numbers are learned. `build.sh` turns this file into art/net.wasm (four numbers at a
 * time) and art/net-plain.wasm (one at a time, for older browsers). Both give the same result to the last bit, and
 * so does every device: there is nothing here but +, *, / and sqrt.
 */
typedef float v4 __attribute__((vector_size(16)));
typedef int i4 __attribute__((vector_size(16)));
typedef unsigned u32;
#define API(name) __attribute__((export_name(#name)))
#define ALIGN __attribute__((aligned(16)))
#define WIDEST 128
#define MANY 2048          /* most places looked at in one go */
#define S 64               /* places worked on together */
#define V (S / 4)
#define NUMBERS (2 * WIDEST * WIDEST + 8 * WIDEST + 4)
#define PIXELS (320 * 320)

static float theta[NUMBERS] ALIGN, grad[NUMBERS] ALIGN, mean[NUMBERS] ALIGN, spread[NUMBERS] ALIGN;
static float place[MANY * 2] ALIGN, truth[MANY * 3] ALIGN;
static float picture[PIXELS * 3];            /* what it should paint, -1 to 1 */
static u32 shown[PIXELS]; static int shownCount; /* which pixels it is allowed to see */
static unsigned char canvas[PIXELS * 4];
static int W = 64, wide = 1, high = 1, steps = 0;
static u32 dice = 1;

typedef v4 Row[V];
static Row x0[2], h1[WIDEST], h2[WIDEST], h3[WIDEST], c1[WIDEST], c2[WIDEST], c3[WIDEST], out[4], miss[4], d1[WIDEST], d2[WIDEST], d3[WIDEST];
static float flipB[WIDEST * WIDEST] ALIGN, flipC[WIDEST * WIDEST] ALIGN, flipD[WIDEST * 4] ALIGN;

/* where each part sits in theta */
static float *A(float *t) { return t; }                                  /* W x 2 */
static float *a(float *t) { return t + 2 * W; }                          /* W */
static float *B(float *t) { return t + 3 * W; }                          /* W x W */
static float *b(float *t) { return t + 3 * W + W * W; }
static float *C(float *t) { return t + 4 * W + W * W; }                  /* W x W */
static float *c(float *t) { return t + 4 * W + 2 * W * W; }
static float *D(float *t) { return t + 5 * W + 2 * W * W; }              /* 3 x W */
static float *d(float *t) { return t + 8 * W + 2 * W * W; }              /* 3 */
static int count(void) { return 2 * W * W + 8 * W + 3; }

static inline v4 all(float v) { return (v4){v, v, v, v}; }
#ifdef __wasm_simd128__
static inline v4 root(v4 v) { return (v4)__builtin_wasm_sqrt_f32x4(v); }
#else
static inline v4 root(v4 v) { return (v4){__builtin_sqrtf(v[0]), __builtin_sqrtf(v[1]), __builtin_sqrtf(v[2]), __builtin_sqrtf(v[3])}; }
#endif

/* sine and cosine, good to about 2e-7 */
static inline void wave(v4 v, v4 *s, v4 *co) {
  const v4 magic = all(12582912.f); v4 n = v * all(0.318309886f) + magic; i4 odd = (i4)n << 31; n -= magic;
  v4 r = v - n * all(3.140625f); r = r - n * all(9.67653589793e-4f); v4 q = r * r;
  v4 si = r + r * q * (all(-.16666667f) + q * (all(.0083333310f) + q * (all(-.00019840874f) + q * (all(2.7525562e-6f) - q * all(2.3889859e-8f)))));
  v4 cc = all(1.f) + q * (all(-.5f) + q * (all(.041666638f) + q * (all(-.0013888378f) + q * (all(2.4760495e-5f) - q * all(2.6051615e-7f)))));
  *s = (v4)((i4)si ^ odd); *co = (v4)((i4)cc ^ odd);
}

/* to = weights (rows x cols) * from + shift */
static void through(Row *to, const float *m, const Row *from, const float *shift, int rows, int cols) {
  for (int j = 0; j < rows; j += 2) for (int s = 0; s < V; s += 4) {
    const float *p = m + j * cols, *q = p + cols; v4 k = all(shift ? shift[j] : 0), l = all(shift ? shift[j + 1] : 0);
    v4 r0 = k, r1 = k, r2 = k, r3 = k, t0 = l, t1 = l, t2 = l, t3 = l;
    for (int i = 0; i < cols; i++) {
      const v4 *f = from[i] + s; v4 u = all(p[i]), w = all(q[i]), f0 = f[0], f1 = f[1], f2 = f[2], f3 = f[3];
      r0 += u * f0; r1 += u * f1; r2 += u * f2; r3 += u * f3; t0 += w * f0; t1 += w * f1; t2 += w * f2; t3 += w * f3;
    }
    v4 *y = to[j] + s, *z = to[j + 1] + s; y[0] = r0; y[1] = r1; y[2] = r2; y[3] = r3; z[0] = t0; z[1] = t1; z[2] = t2; z[3] = t3;
  }
}
/* g (rows x cols) += how much each weight is to blame, summed over the places */
static void blame(float *g, const Row *wrong, const Row *from, int rows, int cols) {
  for (int j = 0; j < rows; j++) for (int i = 0; i < cols; i += 4) {
    v4 r0 = {0}, r1 = {0}, r2 = {0}, r3 = {0};
    for (int s = 0; s < V; s++) { v4 e = wrong[j][s]; r0 += e * from[i][s]; r1 += e * from[i + 1][s]; r2 += e * from[i + 2][s]; r3 += e * from[i + 3][s]; }
    v4 p = __builtin_shufflevector(r0, r1, 0, 4, 1, 5) + __builtin_shufflevector(r0, r1, 2, 6, 3, 7), q = __builtin_shufflevector(r2, r3, 0, 4, 1, 5) + __builtin_shufflevector(r2, r3, 2, 6, 3, 7);
    *(v4 *)(g + j * cols + i) += __builtin_shufflevector(p, q, 0, 1, 4, 5) + __builtin_shufflevector(p, q, 2, 3, 6, 7);
  }
}
static inline float sum(const v4 *r) { v4 t = {0}; for (int s = 0; s < V; s++) t += r[s]; return t[0] + t[1] + t[2] + t[3]; }
static void flip(float *to, const float *m, int rows, int cols) { for (int j = 0; j < rows; j++) for (int i = 0; i < cols; i++) to[i * rows + j] = m[j * cols + i]; }

static void forward(void) {
  float *t = theta; const float *w = A(t), *k = a(t);
  for (int j = 0; j < W; j++) { v4 p = all(w[2 * j]), q = all(w[2 * j + 1]), r = all(k[j]); for (int s = 0; s < V; s++) wave(p * x0[0][s] + q * x0[1][s] + r, &h1[j][s], &c1[j][s]); }
  through(h2, B(t), h1, b(t), W, W); for (int j = 0; j < W; j++) for (int s = 0; s < V; s++) wave(h2[j][s], &h2[j][s], &c2[j][s]);
  through(h3, C(t), h2, c(t), W, W); for (int j = 0; j < W; j++) for (int s = 0; s < V; s++) wave(h3[j][s], &h3[j][s], &c3[j][s]);
  for (int j = 0; j < 3; j++) { const float *m = D(t) + j * W; for (int s = 0; s < V; s++) out[j][s] = all(d(t)[j]); for (int i = 0; i < W; i++) { v4 u = all(m[i]); for (int s = 0; s < V; s++) out[j][s] += u * h3[i][s]; } }
}
static void load(int from, int n) {
  for (int s = 0; s < S; s++) { int i = from + s < n ? from + s : n - 1; ((float *)x0[0])[s] = place[2 * i]; ((float *)x0[1])[s] = place[2 * i + 1]; }
}
/* Compares the answers with the truth at n places. With `learn`, also finds out which way each number should move. */
static float compare(int n, int learn) {
  float total = 0; const float share = 2.f / (3 * n);
  if (learn) { for (int i = 0; i < count(); i++) grad[i] = 0; flip(flipB, B(theta), W, W); flip(flipC, C(theta), W, W); for (int j = 0; j < 3; j++) for (int i = 0; i < W; i++) flipD[i * 3 + j] = D(theta)[j * W + i]; }
  for (int at = 0; at < n; at += S) {
    load(at, n); forward();
    for (int j = 0; j < 3; j++) for (int s = 0; s < S; s++) { float e = at + s < n ? ((float *)out[j])[s] - truth[3 * (at + s) + j] : 0; total += e * e; ((float *)miss[j])[s] = e * share; }
    if (!learn) continue;
    float *g = grad;
    for (int j = 0; j < 3; j++) d(g)[j] += sum(miss[j]);
    blame(D(g), miss, h3, 3, W);
    for (int j = 0; j < W; j++) { v4 p = all(flipD[3 * j]), q = all(flipD[3 * j + 1]), r = all(flipD[3 * j + 2]); for (int s = 0; s < V; s++) d3[j][s] = (p * miss[0][s] + q * miss[1][s] + r * miss[2][s]) * c3[j][s]; }
    blame(C(g), d3, h2, W, W); for (int j = 0; j < W; j++) c(g)[j] += sum(d3[j]);
    through(d2, flipC, d3, 0, W, W); for (int j = 0; j < W; j++) for (int s = 0; s < V; s++) d2[j][s] *= c2[j][s];
    blame(B(g), d2, h1, W, W); for (int j = 0; j < W; j++) b(g)[j] += sum(d2[j]);
    through(d1, flipB, d2, 0, W, W);
    for (int j = 0; j < W; j++) { v4 p = {0}, q = {0}; for (int s = 0; s < V; s++) { d1[j][s] *= c1[j][s]; p += d1[j][s] * x0[0][s]; q += d1[j][s] * x0[1][s]; } A(g)[2 * j] += p[0] + p[1] + p[2] + p[3]; A(g)[2 * j + 1] += q[0] + q[1] + q[2] + q[3]; a(g)[j] += sum(d1[j]); }
  }
  return total / (3 * n);
}

static u32 roll(void) { dice ^= dice << 13; dice ^= dice >> 17; dice ^= dice << 5; return dice; }
static float around(float r) { return ((roll() >> 8) * (1.f / 8388608.f) - 1.f) * r; }

API(numbers) float *numbersAt(void) { return theta; }
API(slopes) float *slopesAt(void) { return grad; }
API(places) float *placesAt(void) { return place; }
API(truths) float *truthsAt(void) { return truth; }
API(picture) float *pictureAt(void) { return picture; }
API(shown) u32 *shownAt(void) { return shown; }
API(canvas) unsigned char *canvasAt(void) { return canvas; }
API(count) int countOf(void) { return count(); }

/* A network that knows nothing: every number is a throw of the dice. */
API(begin) void begin(int width, u32 seed, float finest) {
  W = width; steps = 0; dice = seed * 2654435761u | 1; for (int i = 0; i < 8; i++) roll();
  float mid = __builtin_sqrtf(6.f / W);
  for (int i = 0; i < count(); i++) mean[i] = spread[i] = 0;
  for (int i = 0; i < 2 * W; i++) A(theta)[i] = around(finest);
  for (int i = 0; i < W; i++) { a(theta)[i] = around(3.14159265f); b(theta)[i] = around(3.14159265f); c(theta)[i] = around(3.14159265f); }
  for (int i = 0; i < W * W; i++) B(theta)[i] = around(mid);
  for (int i = 0; i < W * W; i++) C(theta)[i] = around(mid);
  for (int i = 0; i < 3 * W; i++) D(theta)[i] = around(mid * .35f);
  for (int i = 0; i < 3; i++) d(theta)[i] = 0;
}
API(look) void look(int w, int h, int allowed) { wide = w; high = h; shownCount = allowed; }

/* Picks n places among those it may see. The picture is 2 high; its width follows from its shape. */
static void pick(int n) {
  float k = 2.f / high; for (int i = 0; i < n; i++) { u32 at = shown[(u32)(((unsigned long long)roll() * (u32)shownCount) >> 32)]; int x = at % wide, y = at / wide;
    place[2 * i] = (x + .5f - wide * .5f) * k; place[2 * i + 1] = (y + .5f) * k - 1.f; for (int j = 0; j < 3; j++) truth[3 * i + j] = picture[3 * at + j]; }
}
/* One step: look at n places, compare, and nudge every number a little (Adam). */
API(learn) float learn(int n, float rate) {
  pick(n); float e = compare(n, 1); steps++;
  float p1 = 1, p2 = 1; for (int i = 0; i < steps && i < 4000; i++) { p1 *= .9f; p2 *= .99f; }
  v4 r = all(rate * __builtin_sqrtf(1 - p2) / (1 - p1)), tiny = all(1e-8f); int n4 = (count() + 3) / 4;
  v4 *t = (v4 *)theta, *g = (v4 *)grad, *m = (v4 *)mean, *v = (v4 *)spread;
  for (int i = 0; i < n4; i++) { m[i] = m[i] * all(.9f) + g[i] * all(.1f); v[i] = v[i] * all(.99f) + g[i] * g[i] * all(.01f); t[i] -= r * m[i] / (root(v[i]) + tiny); }
  return e;
}
/* The same comparison without learning, at places put there by the caller. */
API(measure) float measure(int n, int learnToo) { return compare(n, learnToo); }

/* Paints the whole picture, for browsers without WebGL 2 and for checking the shader. */
API(paint) void paint(int w, int h, float aspect) {
  int n = w * h; for (int at = 0; at < n; at += S) {
    for (int s = 0; s < S; s++) { int i = at + s < n ? at + s : n - 1; ((float *)x0[0])[s] = ((i % w + .5f) * 2.f / w - 1.f) * aspect; ((float *)x0[1])[s] = (i / w + .5f) * 2.f / h - 1.f; }
    forward(); for (int s = 0; s < S && at + s < n; s++) { unsigned char *o = canvas + 4 * (at + s); for (int j = 0; j < 3; j++) { float v = ((float *)out[j])[s] * 127.5f + 128.f; o[j] = v < 0 ? 0 : v > 255 ? 255 : (unsigned char)v; } o[3] = 255; }
  }
}
