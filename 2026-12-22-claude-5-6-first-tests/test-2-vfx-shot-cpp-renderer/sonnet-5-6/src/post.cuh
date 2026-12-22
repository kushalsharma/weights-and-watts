// HDR image -> 8 bit frame: shock refraction, bloom, lens streak, exposure, tone map, grade, grain.
#pragma once
#include "particles.cuh"

DEV V3 fetch(const float4* img, int w, int h, int x, int y) {
  x = x < 0 ? 0 : (x >= w ? w - 1 : x); y = y < 0 ? 0 : (y >= h ? h - 1 : y);
  float4 c = img[y * w + x];
  return V3(c.x, c.y, c.z);
}
DEV V3 bil(const float4* img, int w, int h, float x, float y) {  // x,y in pixel-centre coordinates
  int ix = (int)floorf(x), iy = (int)floorf(y);
  float fx = x - ix, fy = y - iy;
  return mix(mix(fetch(img, w, h, ix, iy), fetch(img, w, h, ix + 1, iy), fx), mix(fetch(img, w, h, ix, iy + 1), fetch(img, w, h, ix + 1, iy + 1), fx), fy);
}
#define PIX2D(w, h) int x = blockIdx.x * blockDim.x + threadIdx.x, y = blockIdx.y * blockDim.y + threadIdx.y; if (x >= (w) || y >= (h)) return;

// add streaks and bend light around the expanding air shock
__global__ void compositeKernel(const float4* accum, const float* part, float4* out) {
  PIX2D(F.W, F.H)
  float sx = x, sy = y;
  if (F.tau > 0 && F.tau < 2.2f) {
    const scene::Cam& c = F.camMid;
    float aspect = (float)F.W / F.H;
    V3 d = norm(c.fwd + c.right * (((x + 0.5f) / F.W * 2 - 1) * aspect * c.th) + c.up * ((1 - (y + 0.5f) / F.H * 2) * c.th));
    V3 oc = scene::impactPos() - c.pos;
    float tc = dot(oc, d);
    if (tc > 0) {
      float b = len(oc - d * tc);
      float w = 14 + 22 * F.tau;
      float u = (b - F.airR) / w;
      float ix, iy, iz;
      if (fabsf(u) < 3 && project(c, scene::impactPos(), ix, iy, iz)) {
        float dx = x - ix, dy = y - iy, l = sqrtf(dx * dx + dy * dy) + 1;
        float amp = 17.f * F.H / 1080 * expf(-F.tau * 1.2f) * sstep(0.f, 0.08f, F.tau) * u * expf(-u * u) * 2.3f;
        sx -= dx / l * amp; sy -= dy / l * amp;
      }
    }
  }
  V3 v = bil(accum, F.W, F.H, sx, sy);
  int i = y * F.W + x;
  v += V3(part[i * 3], part[i * 3 + 1], part[i * 3 + 2]);
  if (!(v.x >= 0 && v.y >= 0 && v.z >= 0)) v = V3(0);
  out[i] = make_float4(v.x, v.y, v.z, 0);
}

__global__ void downKernel(const float4* src, int sw, int sh, float4* dst, int dw, int dh, int first) {
  PIX2D(dw, dh)
  float cx = (x + 0.5f) * sw / dw - 0.5f, cy = (y + 0.5f) * sh / dh - 0.5f;
  auto s = [&](float ox, float oy) {
    V3 c = bil(src, sw, sh, cx + ox, cy + oy);
    if (first) { float l = lum(c); if (l > 60) c *= 60 / l; }  // tame fireflies
    return c;
  };
  V3 r = s(0, 0) * 0.125f + (s(-2, -2) + s(2, -2) + s(-2, 2) + s(2, 2)) * 0.03125f + (s(0, -2) + s(-2, 0) + s(2, 0) + s(0, 2)) * 0.0625f +
         (s(-1, -1) + s(1, -1) + s(-1, 1) + s(1, 1)) * 0.125f;
  dst[y * dw + x] = make_float4(r.x, r.y, r.z, 0);
}
__global__ void upKernel(const float4* src, int sw, int sh, float4* dst, int dw, int dh) {
  PIX2D(dw, dh)
  float cx = (x + 0.5f) * sw / dw - 0.5f, cy = (y + 0.5f) * sh / dh - 0.5f;
  V3 r(0);
  for (int j = -1; j <= 1; j++)
    for (int i = -1; i <= 1; i++) r += bil(src, sw, sh, cx + i, cy + j) * ((2 - abs(i)) * (2 - abs(j)) / 16.f);
  float4 o = dst[y * dw + x];
  dst[y * dw + x] = make_float4(o.x + r.x, o.y + r.y, o.z + r.z, 0);
}
__global__ void streakKernel(const float4* src, float4* dst, int w, int h) {  // anamorphic flare
  PIX2D(w, h)
  V3 sum(0);
  float norm_ = 0;
  for (int i = -48; i <= 48; i++) {
    float wt = expf(-fabsf((float)i) / 17.f);
    V3 c = fetch(src, w, h, x + i * 2, y);
    float l = lum(c);
    sum += c * (wt * (l > 5 ? fminf((l - 5) / l, 1.f) * fminf(1.f, 30 / l) : 0));
    norm_ += wt;
  }
  sum = sum / norm_;
  dst[y * w + x] = make_float4(sum.x, sum.y, sum.z, 0);
}

DEV float rrt(float v) { return (v * (v + 0.0245786f) - 0.000090537f) / (v * (0.983729f * v + 0.4329510f) + 0.238081f); }
DEV V3 aces(V3 c) {
  V3 i(0.59719f * c.x + 0.35458f * c.y + 0.04823f * c.z, 0.07600f * c.x + 0.90834f * c.y + 0.01566f * c.z, 0.02840f * c.x + 0.13383f * c.y + 0.83777f * c.z);
  V3 r(rrt(i.x), rrt(i.y), rrt(i.z));
  return V3(sat(1.60475f * r.x - 0.53108f * r.y - 0.07367f * r.z), sat(-0.10208f * r.x + 1.10813f * r.y - 0.00605f * r.z),
            sat(-0.00327f * r.x - 0.07276f * r.y + 1.07602f * r.z));
}
DEV float srgb(float c) { return c <= 0.0031308f ? 12.92f * c : 1.055f * powf(c, 1 / 2.4f) - 0.055f; }

__global__ void finalKernel(const float4* hdr, const float4* bloom, int bw, int bh, int levels, const float4* streak, int kw, int kh, unsigned char* out) {
  PIX2D(F.W, F.H)
  float u = (x + 0.5f) / F.W - 0.5f, v = (y + 0.5f) / F.H - 0.5f;
  float r2 = u * u * 3.16f + v * v;
  float ca = 0.0016f * r2;
  float px = x + 0.5f, py = y + 0.5f;
  V3 c;
  c.x = bil(hdr, F.W, F.H, px + u * ca * F.W - 0.5f, py + v * ca * F.H - 0.5f).x;
  c.y = fetch(hdr, F.W, F.H, x, y).y;
  c.z = bil(hdr, F.W, F.H, px - u * ca * F.W - 0.5f, py - v * ca * F.H - 0.5f).z;
  V3 b = bil(bloom, bw, bh, px * bw / F.W - 0.5f, py * bh / F.H - 0.5f) / (float)levels;
  c = mix(c, b, 0.085f);
  V3 s = bil(streak, kw, kh, px * kw / F.W - 0.5f, py * kh / F.H - 0.5f);
  c += s * V3(0.45f, 0.62f, 1.0f) * 0.11f;
  c *= F.exposure * (1 - 0.30f * sat(r2 * 0.9f));
  c = aces(c * 1.25f);
  // grade: cool shadows, a touch of contrast
  float l = lum(c);
  c += V3(-0.0006f, 0.0008f, 0.0032f) * sat(1 - l * 5);
  c = V3(srgb(sat(c.x)), srgb(sat(c.y)), srgb(sat(c.z)));
  // film grain + dither
  uint32_t h = hash3i(x, y, F.frame * 3 + 1);
  float g = (hashf(h) + hashf(h + 1) - 1) * 0.020f * (1 - 0.65f * lum(c));
  float fadeIn = sstep(-0.05f, 0.45f, F.t), fadeOut = 1 - sstep(11.55f, 12.0f, F.t);
  c = (c + V3(g)) * (fadeIn * fadeOut);
  float d = hashf(h + 2);
  int i = (y * F.W + x) * 3;
  out[i] = (unsigned char)clampf(c.x * 255 + d, 0, 255);
  out[i + 1] = (unsigned char)clampf(c.y * 255 + d, 0, 255);
  out[i + 2] = (unsigned char)clampf(c.z * 255 + d, 0, 255);
}
