// Per-frame state, texture helpers, procedural noise generation.
#pragma once
#include <cuda_runtime.h>
#include <cstdio>
#include <cstdlib>
#include "common.h"
#include "scene.h"

#define MAXS 16
#define CHECK(x) do { cudaError_t e_ = (x); if (e_ != cudaSuccess) { fprintf(stderr, "CUDA %s at %s:%d\n", cudaGetErrorString(e_), __FILE__, __LINE__); exit(1); } } while (0)

struct Frame {
  float t, tau;              // shot time, time since impact
  int frame, W, H, S;
  float pix;                 // angular size of a pixel (radians)
  scene::Cam cam[MAXS], camMid, camA, camB;
  float st[MAXS];            // time of each sample inside the shutter
  V3 mpos; float mI, mIs, sHead;  // meteor (mIs: what reaches the surface)
  V3 fbPos; float fbI, fbR;  // impact fireball
  V3 lPos; float lI;         // lightning
  V3 lampPos, lampD0, lampD1;
  float shockR, shockA, airR, lhHit;
  float exposure;
  cudaTextureObject_t noiseBase, noiseDetail, weather;
  cudaTextureObject_t oceanH[3], oceanN[3][9];
  float oceanL[3];
  cudaTextureObject_t splash, splashLight;
  cudaTextureObject_t env[5];
};
__constant__ Frame F;

// splash density grid (metres)
#define GNX 320
#define GNY 196
#define GNZ 320
#define GVOX 1.25f
DEV V3 gridMin() { return scene::impactPos() + V3(-200, -4, -200); }
DEV V3 gridSize() { return V3(GNX * GVOX, GNY * GVOX, GNZ * GVOX); }

#define METEOR_COL V3(1.0f, 0.43f, 0.13f)
#define FIRE_COL V3(1.0f, 0.40f, 0.11f)
#define BOLT_COL V3(0.55f, 0.66f, 1.0f)
#define LAMP_COL V3(1.0f, 0.80f, 0.50f)
#define MOON_COL V3(0.36f, 0.50f, 0.82f)

DEV float4 t3(cudaTextureObject_t t, V3 p) { return tex3D<float4>(t, p.x, p.y, p.z); }

// ------------------------------------------------------------ host: textures
struct Tex3 { cudaArray_t arr; cudaTextureObject_t tex; int w, h, d; size_t elem; };

static cudaTextureObject_t texFromArray(cudaArray_t arr, bool wrap) {
  cudaResourceDesc rd = {}; rd.resType = cudaResourceTypeArray; rd.res.array.array = arr;
  cudaTextureDesc td = {};
  td.addressMode[0] = td.addressMode[1] = td.addressMode[2] = wrap ? cudaAddressModeWrap : cudaAddressModeClamp;
  td.filterMode = cudaFilterModeLinear; td.readMode = cudaReadModeElementType; td.normalizedCoords = 1;
  cudaTextureObject_t t; CHECK(cudaCreateTextureObject(&t, &rd, &td, nullptr));
  return t;
}
template <class T> static Tex3 makeTex3(int w, int h, int d, bool wrap) {
  Tex3 t; t.w = w; t.h = h; t.d = d; t.elem = sizeof(T);
  cudaChannelFormatDesc cd = cudaCreateChannelDesc<T>();
  CHECK(cudaMalloc3DArray(&t.arr, &cd, make_cudaExtent(w, h, d)));
  t.tex = texFromArray(t.arr, wrap);
  return t;
}
static void upload3(const Tex3& t, void* src, cudaMemcpyKind kind) {
  cudaMemcpy3DParms p = {};
  p.srcPtr = make_cudaPitchedPtr(src, t.w * t.elem, t.w, t.h);
  p.dstArray = t.arr; p.extent = make_cudaExtent(t.w, t.h, t.d); p.kind = kind;
  CHECK(cudaMemcpy3D(&p));
}
struct Tex2 { cudaArray_t arr; cudaTextureObject_t tex; int w, h; size_t elem; };
template <class T> static Tex2 makeTex2(int w, int h, bool wrap) {
  Tex2 t; t.w = w; t.h = h; t.elem = sizeof(T);
  cudaChannelFormatDesc cd = cudaCreateChannelDesc<T>();
  CHECK(cudaMallocArray(&t.arr, &cd, w, h));
  t.tex = texFromArray(t.arr, wrap);
  return t;
}
static void upload2(const Tex2& t, const void* src, cudaMemcpyKind kind) {
  CHECK(cudaMemcpy2DToArray(t.arr, 0, 0, src, t.w * t.elem, t.w * t.elem, t.h, kind));
}

// ------------------------------------------------------------ device: tileable noise
DEV int wrapi(int i, int p) { int r = i % p; return r < 0 ? r + p : r; }
DEV float gradDot(int ix, int iy, int iz, float x, float y, float z, int seed) {
  uint32_t h = hash3i(ix + seed * 131, iy, iz) & 15;
  float u = h < 8 ? x : y, v = h < 4 ? y : (h == 12 || h == 14 ? x : z);
  return ((h & 1) ? -u : u) + ((h & 2) ? -v : v);
}
DEV float perlinT(V3 p, int per, int seed) {
  int x0 = (int)floorf(p.x), y0 = (int)floorf(p.y), z0 = (int)floorf(p.z);
  float x = p.x - x0, y = p.y - y0, z = p.z - z0;
  float u = x * x * x * (x * (x * 6 - 15) + 10), v = y * y * y * (y * (y * 6 - 15) + 10), w = z * z * z * (z * (z * 6 - 15) + 10);
  float c[8];
  for (int i = 0; i < 8; i++) {
    int dx = i & 1, dy = (i >> 1) & 1, dz = i >> 2;
    c[i] = gradDot(wrapi(x0 + dx, per), wrapi(y0 + dy, per), wrapi(z0 + dz, per), x - dx, y - dy, z - dz, seed);
  }
  return mixf(mixf(mixf(c[0], c[1], u), mixf(c[2], c[3], u), v), mixf(mixf(c[4], c[5], u), mixf(c[6], c[7], u), v), w);
}
DEV float worleyT(V3 p, int per, int seed) {  // 1 at feature points, 0 far away
  int x0 = (int)floorf(p.x), y0 = (int)floorf(p.y), z0 = (int)floorf(p.z);
  float best = 9;
  for (int dz = -1; dz <= 1; dz++)
    for (int dy = -1; dy <= 1; dy++)
      for (int dx = -1; dx <= 1; dx++) {
        int cx = x0 + dx, cy = y0 + dy, cz = z0 + dz;
        uint32_t h = hash3i(wrapi(cx, per) + seed * 977, wrapi(cy, per), wrapi(cz, per));
        V3 f(cx + hashf(h), cy + hashf(h + 1), cz + hashf(h + 2));
        V3 d = f - p;
        best = fminf(best, dot(d, d));
      }
  return 1 - sat(sqrtf(best));
}
DEV float worleyFbm(V3 uv, int f, int seed) {
  return worleyT(uv * (float)f, f, seed) * 0.625f + worleyT(uv * (float)(f * 2), f * 2, seed) * 0.25f + worleyT(uv * (float)(f * 4), f * 4, seed) * 0.125f;
}

__global__ void genBaseNoise(float4* out, int N) {
  int i = blockIdx.x * blockDim.x + threadIdx.x;
  if (i >= N * N * N) return;
  V3 uv((i % N + 0.5f) / N, ((i / N) % N + 0.5f) / N, (i / (N * N) + 0.5f) / N);
  float pf = 0, a = 0.55f;
  for (int o = 0, f = 4; o < 5; o++, f *= 2, a *= 0.55f) pf += a * perlinT(uv * (float)f, f, 1);
  pf = sat(pf * 0.85f + 0.5f);
  float w4 = worleyFbm(uv, 4, 2), w8 = worleyFbm(uv, 8, 3), w16 = worleyFbm(uv, 16, 4);
  float pw = sat(remapf(pf, 0, 1, w4, 1));
  out[i] = make_float4(pw, w4, w8, w16);
}
__global__ void genDetailNoise(float4* out, int N) {
  int i = blockIdx.x * blockDim.x + threadIdx.x;
  if (i >= N * N * N) return;
  V3 uv((i % N + 0.5f) / N, ((i / N) % N + 0.5f) / N, (i / (N * N) + 0.5f) / N);
  float pf = 0, a = 0.6f;
  for (int o = 0, f = 3; o < 4; o++, f *= 2, a *= 0.55f) pf += a * perlinT(uv * (float)f, f, 9);
  out[i] = make_float4(worleyFbm(uv, 3, 5), worleyFbm(uv, 6, 6), worleyFbm(uv, 12, 7), sat(pf * 0.8f + 0.5f));
}
__global__ void genWeather(float4* out, int N) {
  int i = blockIdx.x * blockDim.x + threadIdx.x;
  if (i >= N * N) return;
  V3 uv((i % N + 0.5f) / N, (i / N + 0.5f) / N, 0.37f);
  float pf = 0, a = 0.6f;
  for (int o = 0, f = 4; o < 5; o++, f *= 2, a *= 0.55f) pf += a * perlinT(V3(uv.x * f, uv.y * f, 0.37f), f, 21);
  float w = worleyT(V3(uv.x * 6, uv.y * 6, 0.5f), 6, 22);
  out[i] = make_float4(sat(pf * 0.9f + 0.5f), w, 0, 0);
}
