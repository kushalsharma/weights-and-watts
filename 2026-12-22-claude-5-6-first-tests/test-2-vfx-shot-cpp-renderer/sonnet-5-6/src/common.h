// Vector math and small helpers shared by the renderer (CUDA) and the sound synth (g++).
#pragma once
#include <math.h>
#include <stdint.h>

#ifdef __CUDACC__
#include <cuda_runtime.h>
#define HD __host__ __device__ inline
#define DEV __device__ inline
#else
#define HD inline
#endif

#define PI 3.14159265358979f

struct V3 {
  float x, y, z;
  V3() = default;
  HD V3(float a) : x(a), y(a), z(a) {}
  HD V3(float a, float b, float c) : x(a), y(b), z(c) {}
};
HD V3 operator+(V3 a, V3 b) { return V3(a.x + b.x, a.y + b.y, a.z + b.z); }
HD V3 operator-(V3 a, V3 b) { return V3(a.x - b.x, a.y - b.y, a.z - b.z); }
HD V3 operator-(V3 a) { return V3(-a.x, -a.y, -a.z); }
HD V3 operator*(V3 a, V3 b) { return V3(a.x * b.x, a.y * b.y, a.z * b.z); }
HD V3 operator*(V3 a, float s) { return V3(a.x * s, a.y * s, a.z * s); }
HD V3 operator*(float s, V3 a) { return a * s; }
HD V3 operator/(V3 a, float s) { return a * (1.0f / s); }
HD V3& operator+=(V3& a, V3 b) { a = a + b; return a; }
HD V3& operator*=(V3& a, float s) { a = a * s; return a; }
HD V3& operator*=(V3& a, V3 s) { a = a * s; return a; }
HD float dot(V3 a, V3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
HD V3 cross(V3 a, V3 b) { return V3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
HD float len(V3 a) { return sqrtf(dot(a, a)); }
HD V3 norm(V3 a) { return a * (1.0f / fmaxf(len(a), 1e-8f)); }
HD float clampf(float x, float a, float b) { return fminf(fmaxf(x, a), b); }
HD float sat(float x) { return clampf(x, 0.f, 1.f); }
HD float mixf(float a, float b, float t) { return a + (b - a) * t; }
HD V3 mix(V3 a, V3 b, float t) { return a + (b - a) * t; }
HD float sstep(float a, float b, float x) { float t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); }
HD float fractf(float x) { return x - floorf(x); }
HD float remapf(float x, float a, float b, float c, float d) { return c + (x - a) / (b - a) * (d - c); }
HD V3 expv(V3 a) { return V3(expf(a.x), expf(a.y), expf(a.z)); }
HD V3 reflectv(V3 d, V3 n) { return d - n * (2 * dot(d, n)); }
HD float lum(V3 c) { return dot(c, V3(0.2126f, 0.7152f, 0.0722f)); }

HD uint32_t hashu(uint32_t x) {
  x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; x ^= x >> 16;
  return x;
}
HD float hashf(uint32_t x) { return (hashu(x) >> 8) * (1.0f / 16777216.0f); }
HD uint32_t hash3i(int x, int y, int z) { return hashu((uint32_t)x + hashu((uint32_t)y + hashu((uint32_t)z))); }

// Cheap tileless value noise (used where a texture would repeat visibly).
HD float vnoise(V3 p) {
  float fx = floorf(p.x), fy = floorf(p.y), fz = floorf(p.z);
  int ix = (int)fx, iy = (int)fy, iz = (int)fz;
  float x = p.x - fx, y = p.y - fy, z = p.z - fz;
  x = x * x * (3 - 2 * x); y = y * y * (3 - 2 * y); z = z * z * (3 - 2 * z);
  float v[8];
  for (int i = 0; i < 8; i++) v[i] = (hash3i(ix + (i & 1), iy + ((i >> 1) & 1), iz + (i >> 2)) >> 8) * (1.0f / 16777216.0f);
  return mixf(mixf(mixf(v[0], v[1], x), mixf(v[2], v[3], x), y), mixf(mixf(v[4], v[5], x), mixf(v[6], v[7], x), y), z);
}
