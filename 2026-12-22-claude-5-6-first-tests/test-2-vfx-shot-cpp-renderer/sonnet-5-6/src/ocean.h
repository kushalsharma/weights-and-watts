// Spectral ocean (Tessendorf) with our own FFT. Runs on the CPU once per frame.
#pragma once
#include <complex>
#include <random>
#include <vector>
#include "common.h"

struct Ocean {
  static const int N = 256, NC = 3, NL = 9;
  typedef std::complex<float> C;
  const float L[NC] = {431.f, 97.f, 21.3f};
  const float rms[NC] = {0.72f, 0.17f, 0.032f};
  const float chop[NC] = {1.05f, 1.15f, 0.9f};
  std::vector<C> h0[NC];
  std::vector<float> height[NC];          // N*N
  std::vector<float> nrm[NC][NL];         // (slope x, slope z, slope^2, foam) per mip

  static void fft(C* a, int stride) {  // inverse, unnormalised, radix-2
    C b[N];
    for (int i = 0, j = 0; i < N; i++) {
      b[j] = a[i * stride];
      int bit = N >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
    }
    static std::vector<C> tw;
    if (tw.empty()) {
      tw.resize(N / 2);
      for (int i = 0; i < N / 2; i++) tw[i] = C(cosf(2 * PI * i / N), sinf(2 * PI * i / N));
    }
    for (int len = 2; len <= N; len <<= 1)
      for (int i = 0; i < N; i += len)
        for (int k = 0; k < len / 2; k++) {
          C u = b[i + k], v = b[i + k + len / 2] * tw[k * (N / len)];
          b[i + k] = u + v;
          b[i + k + len / 2] = u - v;
        }
    for (int i = 0; i < N; i++) a[i * stride] = b[i];
  }
  static void fft2(std::vector<C>& a) {
#pragma omp parallel for
    for (int y = 0; y < N; y++) fft(&a[y * N], 1);
#pragma omp parallel for
    for (int x = 0; x < N; x++) fft(&a[x], N);
  }

  static void kvec(int i, int j, float L, float& kx, float& kz) {
    kx = 2 * PI * (i < N / 2 ? i : i - N) / L;
    kz = 2 * PI * (j < N / 2 ? j : j - N) / L;
  }

  void init() {
    { std::vector<C> tmp(N * N, C(0, 0)); fft(tmp.data(), 1); }  // build twiddles before threading
    std::mt19937 rng(7);
    std::normal_distribution<float> g(0, 1);
    const float V = 17.f, Lw = V * V / 9.81f;
    const float wx = 0.45f, wz = -0.89f;  // wind blows toward the camera
    const float lam[NC + 1] = {1e9f, 16.f, 3.5f, 0.f};
    for (int c = 0; c < NC; c++) {
      h0[c].assign(N * N, C(0, 0));
      double energy = 0;
      for (int j = 0; j < N; j++)
        for (int i = 0; i < N; i++) {
          float kx, kz;
          kvec(i, j, L[c], kx, kz);
          float k = sqrtf(kx * kx + kz * kz);
          float a = g(rng), b = g(rng);
          if (k < 1e-6f) continue;
          float wl = 2 * PI / k;
          if (wl > lam[c] || wl <= lam[c + 1]) continue;
          float d = (kx * wx + kz * wz) / k;
          float P = expf(-1.f / (k * Lw * k * Lw)) / (k * k * k * k) * (0.12f + 0.88f * d * d) * (d < 0 ? 0.2f : 1.f);
          P *= expf(-k * k * 0.03f * 0.03f);
          h0[c][j * N + i] = C(a, b) * sqrtf(P * 0.5f);
          energy += 2.0 * std::norm(h0[c][j * N + i]);
        }
      float s = rms[c] / sqrtf((float)energy + 1e-20f);
      for (auto& v : h0[c]) v *= s;
      height[c].assign(N * N, 0);
    }
  }

  static float samp(const std::vector<float>& f, float x, float y) {
    int ix = (int)floorf(x), iy = (int)floorf(y);
    float fx = x - ix, fy = y - iy;
    auto at = [&](int a, int b) { return f[((b & (N - 1)) * N) + (a & (N - 1))]; };
    return mixf(mixf(at(ix, iy), at(ix + 1, iy), fx), mixf(at(ix, iy + 1), at(ix + 1, iy + 1), fx), fy);
  }

  void update(float t) {
    for (int c = 0; c < NC; c++) {
      std::vector<C> H(N * N), X(N * N), Z(N * N);
      for (int j = 0; j < N; j++)
        for (int i = 0; i < N; i++) {
          float kx, kz;
          kvec(i, j, L[c], kx, kz);
          float k = sqrtf(kx * kx + kz * kz);
          int mi = (N - i) & (N - 1), mj = (N - j) & (N - 1);
          float w = sqrtf(9.81f * k) * t;
          C e(cosf(w), sinf(w));
          C h = h0[c][j * N + i] * e + std::conj(h0[c][mj * N + mi]) * std::conj(e);
          H[j * N + i] = h;
          C mih = C(h.imag(), -h.real());  // -i h
          X[j * N + i] = k > 1e-6f ? mih * (kx / k) : C(0, 0);
          Z[j * N + i] = k > 1e-6f ? mih * (kz / k) : C(0, 0);
        }
      fft2(H); fft2(X); fft2(Z);
      std::vector<float> h(N * N), dx(N * N), dz(N * N);
      for (int i = 0; i < N * N; i++) { h[i] = H[i].real(); dx[i] = -X[i].real() * chop[c]; dz[i] = -Z[i].real() * chop[c]; }
      const float cell = L[c] / N;
      std::vector<float> foam(N * N), jac(N * N);
      for (int y = 0; y < N; y++)
        for (int x = 0; x < N; x++) {
          auto id = [&](int a, int b) { return ((b & (N - 1)) * N) + (a & (N - 1)); };
          float a = 1 + (dx[id(x + 1, y)] - dx[id(x - 1, y)]) / (2 * cell);
          float b = 1 + (dz[id(x, y + 1)] - dz[id(x, y - 1)]) / (2 * cell);
          float m = (dx[id(x, y + 1)] - dx[id(x, y - 1)]) / (2 * cell);
          jac[id(x, y)] = a * b - m * m;
        }
      // Heightfield of the horizontally displaced surface: invert x = p + D(p).
#pragma omp parallel for
      for (int y = 0; y < N; y++)
        for (int x = 0; x < N; x++) {
          float px = (float)x, py = (float)y;
          for (int it = 0; it < 5; it++) {
            float nx = x - samp(dx, px, py) / cell, ny = y - samp(dz, px, py) / cell;
            px = 0.5f * (px + nx); py = 0.5f * (py + ny);
          }
          height[c][y * N + x] = samp(h, px, py);
          foam[y * N + x] = sat((0.48f - samp(jac, px, py)) * 2.2f);
        }
      nrm[c][0].assign(N * N * 4, 0);
      for (int y = 0; y < N; y++)
        for (int x = 0; x < N; x++) {
          auto at = [&](int a, int b) { return height[c][((b & (N - 1)) * N) + (a & (N - 1))]; };
          float sx = (at(x + 1, y) - at(x - 1, y)) / (2 * cell), sz = (at(x, y + 1) - at(x, y - 1)) / (2 * cell);
          float* o = &nrm[c][0][(y * N + x) * 4];
          o[0] = sx; o[1] = sz; o[2] = sx * sx + sz * sz; o[3] = foam[y * N + x];
        }
      for (int l = 1; l < NL; l++) {
        int n = N >> l;
        nrm[c][l].assign(n * n * 4, 0);
        for (int y = 0; y < n; y++)
          for (int x = 0; x < n; x++)
            for (int k = 0; k < 4; k++)
              nrm[c][l][(y * n + x) * 4 + k] = 0.25f * (nrm[c][l - 1][((2 * y) * 2 * n + 2 * x) * 4 + k] + nrm[c][l - 1][((2 * y) * 2 * n + 2 * x + 1) * 4 + k] +
                                                        nrm[c][l - 1][((2 * y + 1) * 2 * n + 2 * x) * 4 + k] + nrm[c][l - 1][((2 * y + 1) * 2 * n + 2 * x + 1) * 4 + k]);
      }
    }
  }
};
