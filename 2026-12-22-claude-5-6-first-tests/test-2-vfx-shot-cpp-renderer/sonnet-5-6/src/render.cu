// Offline renderer for the shot. usage: render --out DIR [--frames a-b|i,j,k] [--scale n] [--spp n]
#include <sys/stat.h>
#include <chrono>
#include <cstring>
#include <future>
#include <string>
#include <vector>
#include "ocean.h"
#include "post.cuh"

// ---------------------------------------------------------------- environment for reflections
#define ENVW 1024
#define ENVH 320

DEV V3 background(V3 d, V3 cl, float ct) {
  V3 sky = mix(hazeColor(d), skyColor(d), sstep(0.0f, 0.09f, d.y));
  return cl + sky * ct;
}
__global__ void envKernel(float4* out) {
  int x = blockIdx.x * blockDim.x + threadIdx.x, y = blockIdx.y * blockDim.y + threadIdx.y;
  if (x >= ENVW || y >= ENVH) return;
  float az = ((x + 0.5f) / ENVW - 0.5f) * 2 * PI;
  float v = (y + 0.5f) / ENVH;
  float el = v * v * PI / 2;
  V3 d(sinf(az) * cosf(el), sinf(el), cosf(az) * cosf(el));
  V3 L1, L; float T1, T;
  marchClouds(V3(0, 4, 150), d, hashf(hash3i(x, y, 5)), 0, L1, T1, L, T);
  V3 c = background(d, L, T);
  out[y * ENVW + x] = make_float4(c.x, c.y, c.z, 0);
}
__global__ void envDown(const float4* src, int sw, float4* dst, int dw, int dh) {
  int x = blockIdx.x * blockDim.x + threadIdx.x, y = blockIdx.y * blockDim.y + threadIdx.y;
  if (x >= dw || y >= dh) return;
  float4 a = src[(2 * y) * sw + 2 * x], b = src[(2 * y) * sw + 2 * x + 1], c = src[(2 * y + 1) * sw + 2 * x], d = src[(2 * y + 1) * sw + 2 * x + 1];
  dst[y * dw + x] = make_float4((a.x + b.x + c.x + d.x) / 4, (a.y + b.y + c.y + d.y) / 4, (a.z + b.z + c.z + d.z) / 4, 0);
}
DEV V3 envLookup(V3 d, float lod) {
  float u = atan2f(d.x, d.z) / (2 * PI) + 0.5f;
  float v = sqrtf(asinf(clampf(d.y, 0.f, 1.f)) / (PI / 2));
  int l0 = (int)lod;
  float f = lod - l0;
  float v0 = clampf(v, 0.5f / (ENVH >> l0), 1 - 0.5f / (ENVH >> l0)), v1 = clampf(v, 0.5f / (ENVH >> (l0 + 1)), 1 - 0.5f / (ENVH >> (l0 + 1)));
  float4 a = tex2D<float4>(F.env[l0], u, v0), b = tex2D<float4>(F.env[l0 + 1], u, v1);
  return mix(V3(a.x, a.y, a.z), V3(b.x, b.y, b.z), f);
}

// ---------------------------------------------------------------- half resolution clouds
__global__ void cloudKernel(float4* A, float4* B, int cw, int ch, int x0, int y0) {
  int x = x0 + blockIdx.x * blockDim.x + threadIdx.x, y = y0 + blockIdx.y * blockDim.y + threadIdx.y;
  if (x >= cw || y >= ch) return;
  const scene::Cam& c = F.camMid;
  float aspect = (float)F.W / F.H;
  V3 L1s(0), Ls(0);
  float T1s = 0, Ts = 0;
  const int N = 8;
  float h = hashf(hash3i(x, y, F.frame));
  for (int s = 0; s < N; s++) {
    float jx = fractf(h * 7.31f + s * 0.7548776662f), jy = fractf(h * 3.77f + s * 0.5698402909f);
    float sx = (x + jx) / cw * 2 - 1, sy = 1 - (y + jy) / ch * 2;
    V3 d = norm(c.fwd + c.right * (sx * aspect * c.th) + c.up * (sy * c.th));
    float t0, t1, split = 0;
    if (trailInterval(c.pos, d, 1e8f, t0, t1)) split = 0.5f * (t0 + t1);
    float ign = hashf(hash3i(x, y, F.frame + 7777));
    V3 L1, L; float T1, T;
    marchClouds(c.pos, d, fractf(ign + (float)s / N), split, L1, T1, L, T);
    L1s += L1; Ls += L; T1s += T1; Ts += T;
  }
  L1s = L1s / N; Ls = Ls / N;
  A[y * cw + x] = make_float4(L1s.x, L1s.y, L1s.z, T1s / N);
  B[y * cw + x] = make_float4(Ls.x, Ls.y, Ls.z, Ts / N);
}

// ---------------------------------------------------------------- water shading
DEV V3 shadeWater(V3 o, V3 d, float t, float ts, float jit, V3 mp, float sH) {
  V3 p = o + d * t;
  float foot = t * F.pix / sqrtf(fmaxf(-d.y, 0.015f));
  float sx, sz, var, foam;
  waterSlopes(p.x, p.z, foot, sx, sz, var, foam);
  V3 I = scene::impactPos();
  float rx = p.x - I.x, rz = p.z - I.z, r = sqrtf(rx * rx + rz * rz);
  if (F.tau > 0) {
    float e = 0.5f + foot * 0.4f;
    sx += (shockHeight(p.x + e, p.z) - shockHeight(p.x - e, p.z)) / (2 * e);
    sz += (shockHeight(p.x, p.z + e) - shockHeight(p.x, p.z - e)) / (2 * e);
  }
  V3 N = norm(V3(-sx, 1, -sz));
  V3 V = -d;
  float nv = dot(N, V);
  if (nv < 0.07f) { N = norm(N + V * (0.07f - nv)); nv = fmaxf(dot(N, V), 0.02f); }
  float Fr = 0.02f + 0.98f * powf(1 - sat(nv), 5.f);
  Fr = fminf(Fr, 0.55f);
  V3 R = reflectv(d, N);
  if (R.y < 0.02f) { R.y = 0.02f + (0.02f - R.y) * 0.4f; R = norm(R); }
  float alpha = sqrtf(0.0030f + var * 1.4f);
  V3 refl = envLookup(R, clampf(alpha * 10.f, 0.f, 3.99f));
  {
    V3 q = p + V3(0, 0.3f, 0);
    Seg a = marchImpact(q, R, 1e4f, jit, 2.6f, ts), b = marchTrail(q, R, 1e4f, jit, 30, ts, mp, sH), c = marchBurst(q, R, 1e4f, jit, ts);
    V3 L(0); float T = 1;
    if (a.tIn < b.tIn) { over(L, T, c); over(L, T, a); over(L, T, b); }
    else { over(L, T, c); over(L, T, b); over(L, T, a); }
    refl = L + refl * T;
    float th; int mat;
    if (traceIsland(q, R, 1e4f, 40, th, mat)) refl = shadeIsland(q + R * th, R, th + t, mat, false);
  }

  V3 spec(0), foamLight(0);
  float crest = sat(p.y * 0.4f + 0.25f);
  V3 body = V3(0.0010f, 0.0046f, 0.0066f) + BOLT_COL * (F.lI * 0.006f);
  auto light = [&](V3 lp, float I_, V3 col, float soft, float rsrc, float wSpec) {
    V3 v = lp - p;
    float d2 = dot(v, v), dist = sqrtf(d2);
    V3 L = v / dist;
    V3 E = col * (I_ / (d2 + soft * soft));
    float nl = sat(dot(N, L));
    V3 H = norm(V + L);
    float nh = sat(dot(N, H)), vh = sat(dot(V, H));
    float ap = sat(alpha + rsrc / (2 * dist));
    float a2 = ap * ap, den = nh * nh * (a2 - 1) + 1;
    float D = a2 / (PI * den * den);
    float k = ap * 0.5f;
    float G = (nv / (nv * (1 - k) + k)) * (nl / (nl * (1 - k) + k));
    float Fh = 0.02f + 0.98f * powf(1 - vh, 5.f);
    spec += E * (D * Fh * G / (4 * fmaxf(nv, 0.08f)) * wSpec);
    body += E * V3(0.0035f, 0.011f, 0.012f) * ((0.25f + nl) * (0.4f + 1.3f * crest));
    foamLight += E * (0.25f + 0.75f * nl) / PI;
  };
  if (F.mIs > 0) light(mp, F.mIs, METEOR_COL, 40, 16, 1.0f);
  if (F.fbI > 0) light(F.fbPos, F.fbI, FIRE_COL, 140, F.fbR * 1.1f, 0.6f);
  if (F.lI > 0.01f) light(F.lPos, F.lI * 1.2e6f, BOLT_COL, 500, 120, 0.4f);
  light(F.lampPos, 2400.f, LAMP_COL, 6, 2.5f, 1.0f);
  light(p + scene::moonDir() * 1000.f, 0.11e6f, MOON_COL, 1, 14, 1.0f);

  V3 col = body * (1 - Fr) + refl * Fr + spec;

  // foam: whitecaps, shock ring, fallout around the impact, surf on the rocks
  // rotated, incommensurate tiles so the foam never lines up into a grid
  float wx = p.x * 0.80f - p.z * 0.60f, wz = p.x * 0.60f + p.z * 0.80f;
  float4 f1 = t3(F.noiseDetail, V3(p.x * (1 / 47.f), F.t * 0.03f, p.z * (1 / 47.f)));
  float4 f2 = t3(F.noiseDetail, V3(wx * (1 / 11.3f), F.t * 0.09f, wz * (1 / 11.3f)));
  float big = vnoise(V3(wz * 0.031f, F.t * 0.1f, wx * 0.031f));
  float pat = sstep(0.28f, 0.75f, f1.y * 0.45f + f2.y * 0.42f + big * 0.36f - 0.04f);
  pat = mixf(pat, 0.25f + 0.5f * big, sstep(180.f, 520.f, t));
  float4 f3 = t3(F.noiseDetail, V3(wz * (1 / 3.7f), F.t * 0.3f, wx * (1 / 3.7f)));
  pat = sat(pat + (f3.y - 0.45f) * 1.1f * (1 - sstep(60.f, 240.f, t)));
  float fm = sat(foam * 0.9f) * (0.35f + 0.65f * pat) * 0.75f;
  if (F.tau > 0) {
    float R_ = F.shockR, w = 6.f + R_ * 0.022f, u = (r - R_) / w;
    float ang = atan2f(rz, rx);
    float streak = vnoise(V3(ang * 38.f, r * 0.018f, 0.5f));
    float ring = u > 0 ? expf(-u * u * 1.3f) : expf(u * 0.55f);
    fm += ring * sat(0.1f + 1.5f * pat * (0.45f + 1.1f * streak)) * 0.85f * sat(1.25f - F.tau * 0.11f);
    float q = r / (48.f + 34.f * F.tau);
    fm += expf(-q * q * q * q) * sat(F.tau * 1.6f) * (0.2f + 0.8f * pat * (0.5f + streak)) * 0.8f;
  }
  {
    V3 lh = scene::lighthousePos();
    float ex = (p.x - lh.x) / 39.f, ez = (p.z - lh.z) / 31.f;
    float e = sqrtf(ex * ex + ez * ez);
    if (e < 1.8f) {
      float wash = 0.5f + 0.5f * sinf(e * 26.f - F.t * 3.1f + f1.x * 7.f);
      fm += sstep(1.55f, 0.95f, e) * pat * (0.45f + 0.75f * wash);
    }
  }
  fm = sat(fm);
  V3 foamCol = (V3(0.022f, 0.036f, 0.062f) + BOLT_COL * (F.lI * 0.12f) + foamLight * 0.8f + MOON_COL * 0.02f) * (0.75f + 0.35f * f2.x);
  return mix(col, foamCol, fm);
}

// ---------------------------------------------------------------- main pass, one shutter sample
__global__ void renderKernel(float4* accum, float* depth, const float4* cA, const float4* cB, int cw, int ch, int x0, int y0, int s) {
  int px = x0 + blockIdx.x * blockDim.x + threadIdx.x, py = y0 + blockIdx.y * blockDim.y + threadIdx.y;
  if (px >= F.W || py >= F.H) return;
  int idx = py * F.W + px;
  uint32_t h = hash3i(px, py, F.frame);
  float jx = fractf(hashf(h) + s * 0.7548776662f), jy = fractf(hashf(h + 1) + s * 0.5698402909f);
  float ign = hashf(hash3i(px, py, F.frame + 3333));
  float jm = fractf(ign + (float)s / F.S);
  const scene::Cam& c = F.cam[s];
  float aspect = (float)F.W / F.H;
  V3 d = norm(c.fwd + c.right * (((px + jx) / F.W * 2 - 1) * aspect * c.th) + c.up * ((1 - (py + jy) / F.H * 2) * c.th));
  V3 o = c.pos;
  float ts = F.st[s];
  V3 mp = scene::meteorPos(ts);
  float sH = scene::meteorS(ts);

  float tHit = 1e8f;
  int kind = 0, mat = 0;
  V3 rockCol;
  float tt; int m2;
  if (traceWater(o, d, tt)) { tHit = tt; kind = 1; }
  if (traceIsland(o, d, tHit, 140, tt, m2) && tt < tHit) { tHit = tt; kind = 2; mat = m2; }
  V3 rc;
  if (traceMeteor(o, d, ts, mp, tt, rc) && tt < tHit) { tHit = tt; kind = 3; rockCol = rc; }

  Seg tr = marchTrail(o, d, tHit, jm, 120, ts, mp, sH);
  Seg nr[4] = {marchImpact(o, d, tHit, jm, 1.f, ts), marchSpray(o, d, tHit, jm, ts), marchBurst(o, d, tHit, jm, ts), marchBreak(o, d, tHit, jm, ts)};
  for (int a = 0; a < 3; a++)
    for (int b = 0; b < 3 - a; b++)
      if (nr[b].tIn > nr[b + 1].tIn) { Seg tmp = nr[b]; nr[b] = nr[b + 1]; nr[b + 1] = tmp; }

  V3 far;
  if (kind == 0 || kind == 3) {
    // clouds, looked up where this direction falls in the half resolution buffer
    const scene::Cam& m = F.camMid;
    float z = dot(d, m.fwd);
    float u = (dot(d, m.right) / (z * m.th * aspect) + 1) * 0.5f * cw - 0.5f;
    float v = (1 - dot(d, m.up) / (z * m.th)) * 0.5f * ch - 0.5f;
    u = clampf(u, 0, cw - 1.001f); v = clampf(v, 0, ch - 1.001f);
    int ix = (int)u, iy = (int)v;
    float fx = u - ix, fy = v - iy;
    auto look = [&](const float4* b, float& a) {
      float4 p00 = b[iy * cw + ix], p10 = b[iy * cw + ix + 1], p01 = b[(iy + 1) * cw + ix], p11 = b[(iy + 1) * cw + ix + 1];
      a = mixf(mixf(p00.w, p10.w, fx), mixf(p01.w, p11.w, fx), fy);
      return mix(mix(V3(p00.x, p00.y, p00.z), V3(p10.x, p10.y, p10.z), fx), mix(V3(p01.x, p01.y, p01.z), V3(p11.x, p11.y, p11.z), fx), fy);
    };
    float T1, Tt;
    V3 L1 = look(cA, T1), Lt = look(cB, Tt);
    if (kind == 0) {
      V3 sky = mix(hazeColor(d), skyColor(d), sstep(0.0f, 0.09f, d.y));
      far = L1 + tr.L * T1 + (Lt - L1) * tr.T + sky * (tr.T * Tt);
    } else
      far = L1 + (tr.L + rockCol * tr.T) * T1;
  } else {
    V3 col = kind == 1 ? shadeWater(o, d, tHit, ts, jm, mp, sH) : shadeIsland(o + d * tHit, d, tHit, mat, true);
    float k = 1 - expf(-tHit * 0.00016f);
    col = mix(col, hazeColor(d), k);
    far = tr.L + col * tr.T;
  }
  V3 L(0);
  float T = 1;
  for (int a = 0; a < 4; a++) over(L, T, nr[a]);
  L += far * T;

  // halos in the haze, and the lighthouse beam
  float reach = fminf(tHit, 5000.f);
  if (F.mI > 0) L += METEOR_COL * (F.mI * 0.9e-5f * lineGlow(o, d, reach, mp, 24.f) * (0.12f + 0.88f * (1 - sstep(scene::CLOUD_BASE - 20, scene::CLOUD_BASE + 90, mp.y))));
  if (F.fbI > 0) L += FIRE_COL * (F.fbI * 0.45e-5f * lineGlow(o, d, reach, F.fbPos, F.fbR));
  L += LAMP_COL * (0.10f * lineGlow(o, d, reach, F.lampPos, 1.8f));
  L += lampBeam(o, d, tHit, jm);
  // condensation shell riding the blast wave
  if (F.tau > 0 && F.tau < 1.5f) {
    V3 I = scene::impactPos(), oc = o - I;
    float b = dot(oc, d), R = F.airR;
    float disc = R * R - (dot(oc, oc) - b * b);
    if (disc > 0) {
      float sq = sqrtf(disc), od = 0;
      for (int k = 0; k < 2; k++) {
        float t = -b + (k ? sq : -sq);
        if (t <= 0 || t > tHit) continue;
        V3 q = o + d * t;
        if (q.y < 0) continue;
        float ca = fmaxf(sq / R, 0.10f);
        float patchy = 0.4f + 1.2f * t3(F.noiseBase, (q - I) * (1.1f / fmaxf(R, 1.f))).y;
        od += 0.0085f / ca * patchy * (1 - sstep(60.f, 320.f, q.y));
      }
      od *= expf(-F.tau * 2.4f) * sstep(0.f, 0.06f, F.tau);
      V3 dc = V3(0.55f, 0.62f, 0.75f) * 0.35f + FIRE_COL * (0.9f * expf(-F.tau * 2.f));
      L = mix(L, dc, 1 - expf(-od));
    }
  }

  if (!(L.x >= 0 && L.y >= 0 && L.z >= 0)) L = V3(0);
  float w = 1.0f / F.S;
  if (s == 0) { accum[idx] = make_float4(L.x * w, L.y * w, L.z * w, 0); depth[idx] = tHit; }
  else { float4 a = accum[idx]; accum[idx] = make_float4(a.x + L.x * w, a.y + L.y * w, a.z + L.z * w, 0); }
}

// ================================================================ host
static double now() { return std::chrono::duration<double>(std::chrono::steady_clock::now().time_since_epoch()).count(); }

static float exposureAt(float t) {
  const float k[][2] = {{0, 2.3f}, {2.6f, 2.0f}, {3.5f, 1.45f}, {6.55f, 1.35f}, {6.66f, 2.1f}, {7.1f, 0.95f}, {8.8f, 1.2f}, {12, 1.85f}};
  const int n = 8;
  if (t <= k[0][0]) return k[0][1];
  for (int i = 0; i < n - 1; i++)
    if (t <= k[i + 1][0]) return mixf(k[i][1], k[i + 1][1], sstep(k[i][0], k[i + 1][0], t));
  return k[n - 1][1];
}

int main(int argc, char** argv) {
  std::string out = "frames", list;
  int scale = 1, S = 4;
  bool stats = false;
  for (int i = 1; i < argc; i++) {
    std::string a = argv[i];
    if (a == "--out") out = argv[++i];
    else if (a == "--frames") list = argv[++i];
    else if (a == "--scale") scale = atoi(argv[++i]);
    else if (a == "--spp") S = atoi(argv[++i]);
    else if (a == "--stats") stats = true;
  }
  S = S < 1 ? 1 : (S > MAXS ? MAXS : S);
  std::vector<int> frames;
  const int total = (int)(scene::FPS * scene::DUR);
  if (list.empty()) for (int i = 0; i < total; i++) frames.push_back(i);
  else {
    size_t p = 0;
    while (p < list.size()) {
      size_t q = list.find(',', p);
      if (q == std::string::npos) q = list.size();
      std::string part = list.substr(p, q - p);
      size_t dash = part.find('-');
      int a = atoi(part.c_str()), b = dash == std::string::npos ? a : atoi(part.c_str() + dash + 1);
      for (int f = a; f <= b; f++) frames.push_back(f);
      p = q + 1;
    }
  }
  mkdir(out.c_str(), 0755);
  const int W = 1920 / scale, H = 1080 / scale, cw = W, ch = H;
  double tStart = now();

  Frame f = {};
  // ---- procedural textures
  Tex3 nb = makeTex3<float4>(128, 128, 128, true), nd = makeTex3<float4>(96, 96, 96, true);
  Tex2 wt = makeTex2<float4>(512, 512, true);
  {
    float4* tmp;
    CHECK(cudaMalloc(&tmp, sizeof(float4) * 128 * 128 * 128));
    genBaseNoise<<<(128 * 128 * 128 + 255) / 256, 256>>>(tmp, 128); upload3(nb, tmp, cudaMemcpyDeviceToDevice);
    genDetailNoise<<<(96 * 96 * 96 + 255) / 256, 256>>>(tmp, 96); upload3(nd, tmp, cudaMemcpyDeviceToDevice);
    genWeather<<<(512 * 512 + 255) / 256, 256>>>(tmp, 512); upload2(wt, tmp, cudaMemcpyDeviceToDevice);
    CHECK(cudaGetLastError());
    cudaFree(tmp);
  }
  f.noiseBase = nb.tex; f.noiseDetail = nd.tex; f.weather = wt.tex;

  // ---- ocean
  static Ocean ocean;
  ocean.init();
  Tex2 oh[3], on[3][9];
  for (int c = 0; c < 3; c++) {
    oh[c] = makeTex2<float>(256, 256, true);
    f.oceanH[c] = oh[c].tex;
    f.oceanL[c] = ocean.L[c];
    for (int l = 0; l < 9; l++) { on[c][l] = makeTex2<float4>(256 >> l, 256 >> l, true); f.oceanN[c][l] = on[c][l].tex; }
  }

  // ---- splash volume
  float* grid; float2* lightBuf;
  CHECK(cudaMalloc(&grid, sizeof(float) * GNX * GNY * GNZ));
  CHECK(cudaMalloc(&lightBuf, sizeof(float2) * (GNX / 2) * (GNY / 2) * (GNZ / 2)));
  Tex3 gt = makeTex3<float>(GNX, GNY, GNZ, false), lt = makeTex3<float2>(GNX / 2, GNY / 2, GNZ / 2, false);
  f.splash = gt.tex; f.splashLight = lt.tex;

  // ---- environment map mips
  float4* env[5]; Tex2 envT[5];
  for (int l = 0; l < 5; l++) {
    CHECK(cudaMalloc(&env[l], sizeof(float4) * (ENVW >> l) * (ENVH >> l)));
    envT[l] = makeTex2<float4>(ENVW >> l, ENVH >> l, true);
    f.env[l] = envT[l].tex;
  }

  // ---- frame buffers
  float4 *cA, *cB, *accum, *hdr, *streak;
  float *depth, *part;
  unsigned char* ldr;
  CHECK(cudaMalloc(&cA, sizeof(float4) * cw * ch)); CHECK(cudaMalloc(&cB, sizeof(float4) * cw * ch));
  CHECK(cudaMalloc(&accum, sizeof(float4) * W * H)); CHECK(cudaMalloc(&hdr, sizeof(float4) * W * H));
  CHECK(cudaMalloc(&depth, sizeof(float) * W * H)); CHECK(cudaMalloc(&part, sizeof(float) * W * H * 3));
  CHECK(cudaMalloc(&ldr, (size_t)W * H * 3));
  const int NB = scale > 2 ? 5 : 7;
  float4* bl[8]; int bw[8], bh[8];
  for (int l = 0; l < NB; l++) {
    bw[l] = (l ? bw[l - 1] : W) / 2; bh[l] = (l ? bh[l - 1] : H) / 2;
    CHECK(cudaMalloc(&bl[l], sizeof(float4) * bw[l] * bh[l]));
  }
  CHECK(cudaMalloc(&streak, sizeof(float4) * bw[1] * bh[1]));
  std::vector<unsigned char> host((size_t)W * H * 3), hostW;
  std::future<void> writer;
  const dim3 blk(16, 8);
  auto grid2 = [&](int w, int h) { return dim3((w + 15) / 16, (h + 7) / 8); };
  float lhHit = scene::waterShockArrival(len(scene::impactPos() - scene::lighthousePos()) - 30.f);
  fprintf(stderr, "init %.1fs, %d frames at %dx%d, %d samples\n", now() - tStart, (int)frames.size(), W, H, S);

  for (size_t fi = 0; fi < frames.size(); fi++) {
    int fr = frames[fi];
    double t0 = now();
    float t = fr / scene::FPS;
    f.t = t; f.tau = t - scene::T_IMPACT; f.frame = fr; f.W = W; f.H = H; f.S = S;
    f.camMid = scene::camera(t);
    const float shutter = 0.5f / scene::FPS;
    f.camA = scene::camera(t - shutter * 0.55f); f.camB = scene::camera(t + shutter * 0.55f);
    for (int s = 0; s < S; s++) {
      f.st[s] = t + ((s + 0.5f) / S - 0.5f) * shutter;
      f.cam[s] = scene::camera(f.st[s]);
    }
    f.pix = 2 * f.camMid.th / H;
    f.mpos = scene::meteorPos(t); f.mI = scene::meteorIntensity(t); f.sHead = scene::meteorS(t);
    {
      float u = (t - scene::breakTime()) / 0.22f;
      f.mI *= (1 + 0.9f * expf(-u * u)) * (0.88f + 0.24f * vnoise(V3(t * 11.f, 0.5f, 0.5f)));
    }
    f.fbPos = scene::fireballPos(t); f.fbI = scene::fireballIntensity(t); f.fbR = scene::fireballRadius(t);
    // the deck hides most of it from the sea until it breaks through
    f.mIs = f.mI * (0.12f + 0.88f * (1 - sstep(scene::CLOUD_BASE - 10, scene::CLOUD_BASE + 110, f.mpos.y)));
    f.lI = 0; f.lPos = V3(0, 500, 1500);
    for (int i = 0; i < scene::N_LIGHTNING; i++) {
      scene::Lightning L = scene::lightningEvent(i);
      float e = scene::lightningEnv(t - L.t) * L.power;
      if (e > f.lI) { f.lI = e; f.lPos = L.p; }
    }
    f.lampPos = scene::lampPos(); f.lampD0 = scene::lampDir(t, 0); f.lampD1 = scene::lampDir(t, 1);
    f.shockR = scene::waterShockRadius(t);
    f.shockA = 11.5f * sqrtf(60.f / fmaxf(f.shockR, 60.f)) * sstep(0.f, 0.2f, f.tau);
    f.airR = scene::airShockRadius(t);
    f.lhHit = lhHit;
    f.exposure = exposureAt(t);

    ocean.update(t + 40.f);
    for (int c = 0; c < 3; c++) {
      upload2(oh[c], ocean.height[c].data(), cudaMemcpyHostToDevice);
      for (int l = 0; l < 9; l++) upload2(on[c][l], ocean.nrm[c][l].data(), cudaMemcpyHostToDevice);
    }
    CHECK(cudaMemcpyToSymbol(F, &f, sizeof f));
    double tOcean = now();

    if (f.tau > 0) {
      CHECK(cudaMemset(grid, 0, sizeof(float) * GNX * GNY * GNZ));
      splatSplash<<<(N_SPLASH + 255) / 256, 256>>>(grid, f.tau);
      upload3(gt, grid, cudaMemcpyDeviceToDevice);
      for (int z = 0; z < GNZ / 2; z++) splashLightKernel<<<grid2(GNX / 2, GNY / 2), blk>>>(lightBuf, z, t);
      upload3(lt, lightBuf, cudaMemcpyDeviceToDevice);
    }
    CHECK(cudaDeviceSynchronize());
    double tSim = now();

    envKernel<<<grid2(ENVW, ENVH), blk>>>(env[0]);
    for (int l = 1; l < 5; l++) envDown<<<grid2(ENVW >> l, ENVH >> l), blk>>>(env[l - 1], ENVW >> (l - 1), env[l], ENVW >> l, ENVH >> l);
    for (int l = 0; l < 5; l++) upload2(envT[l], env[l], cudaMemcpyDeviceToDevice);
    CHECK(cudaDeviceSynchronize());
    double tEnv = now();

    // small tiles keep each kernel launch short (the GPU also drives the desktop)
    for (int y = 0; y < ch; y += 136)
      for (int x = 0; x < cw; x += 320) {
        cloudKernel<<<grid2(320, 136), blk>>>(cA, cB, cw, ch, x, y);
        CHECK(cudaDeviceSynchronize());
      }
    double tCloud = now();

    for (int s = 0; s < S; s++)
      for (int y = 0; y < H; y += 136)
        for (int x = 0; x < W; x += 320) {
          renderKernel<<<grid2(320, 136), blk>>>(accum, depth, cA, cB, cw, ch, x, y, s);
          CHECK(cudaDeviceSynchronize());
        }
    double tMain = now();

    CHECK(cudaMemset(part, 0, sizeof(float) * W * H * 3));
    auto streaks = [&](int type, int n) { drawStreaks<<<(n + 255) / 256, 256>>>(part, depth, type, n); };
    streaks(P_SPARK, 36000);
    if (f.tau > 0) { streaks(P_DEBRIS, 1300); streaks(P_DROP, 11000); }
    streaks(P_RAIN, 26000);
    if (t > lhHit) streaks(P_BURST, 11000);
    streaks(P_BOLT, 1400 * scene::N_LIGHTNING);

    compositeKernel<<<grid2(W, H), blk>>>(accum, part, hdr);
    for (int l = 0; l < NB; l++) downKernel<<<grid2(bw[l], bh[l]), blk>>>(l ? bl[l - 1] : hdr, l ? bw[l - 1] : W, l ? bh[l - 1] : H, bl[l], bw[l], bh[l], l == 0);
    streakKernel<<<grid2(bw[1], bh[1]), blk>>>(bl[1], streak, bw[1], bh[1]);
    for (int l = NB - 2; l >= 0; l--) upKernel<<<grid2(bw[l], bh[l]), blk>>>(bl[l + 1], bw[l + 1], bh[l + 1], bl[l], bw[l], bh[l]);
    finalKernel<<<grid2(W, H), blk>>>(hdr, bl[0], bw[0], bh[0], NB, streak, bw[1], bh[1], ldr);
    CHECK(cudaGetLastError());
    CHECK(cudaMemcpy(host.data(), ldr, host.size(), cudaMemcpyDeviceToHost));

    if (writer.valid()) writer.get();
    hostW = host;
    char path[1024];
    snprintf(path, sizeof path, "%s/f%04d.ppm", out.c_str(), fr);
    writer = std::async(std::launch::async, [&hostW, W, H, p = std::string(path)]() {
      FILE* fp = fopen(p.c_str(), "wb");
      if (!fp) { perror(p.c_str()); exit(1); }
      fprintf(fp, "P6\n%d %d\n255\n", W, H);
      if (fwrite(hostW.data(), 1, hostW.size(), fp) != hostW.size()) { perror("write"); exit(1); }
      fclose(fp);
    });
    double t1 = now();
    if (stats)
      fprintf(stderr, "frame %3d: %.2fs  (ocean %.2f sim %.2f env %.2f cloud %.2f main %.2f post %.2f)\n", fr, t1 - t0, tOcean - t0, tSim - tOcean, tEnv - tSim,
              tCloud - tEnv, tMain - tCloud, t1 - tMain);
    else if (fi % 12 == 0 || fi + 1 == frames.size())
      fprintf(stderr, "frame %d/%d  %.2fs/frame  elapsed %.0fs\n", (int)fi + 1, (int)frames.size(), t1 - t0, t1 - tStart);
  }
  if (writer.valid()) writer.get();
  fprintf(stderr, "done in %.1fs\n", now() - tStart);
}
