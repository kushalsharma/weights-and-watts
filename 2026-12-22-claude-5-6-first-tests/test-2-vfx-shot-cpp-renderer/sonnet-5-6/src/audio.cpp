// Synthesises the whole soundtrack from noise and oscillators, timed by the same scene.h as the picture.
// usage: audio out.wav
#include <algorithm>
#include <cstdio>
#include <cstdlib>
#include <functional>
#include <random>
#include <vector>
#include "scene.h"

static const int SR = 48000;
static const int N = (int)(SR * scene::DUR);

struct Stereo {
  std::vector<float> l, r;
  Stereo() : l(N, 0), r(N, 0) {}
  void add(int i, float v, float pan) {
    if (i < 0 || i >= N) return;
    float a = (clampf(pan, -1, 1) + 1) * PI / 4;
    l[i] += v * cosf(a) * 1.414f;
    r[i] += v * sinf(a) * 1.414f;
  }
};

struct Biquad {  // RBJ cookbook
  float b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0, z1 = 0, z2 = 0;
  void set(int type, float f, float q) {  // 0 low, 1 high, 2 band
    f = clampf(f, 10, SR * 0.45f);
    float w = 2 * PI * f / SR, c = cosf(w), al = sinf(w) / (2 * q), a0 = 1 + al;
    if (type == 0) { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; }
    else if (type == 1) { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; }
    else { b0 = al; b1 = 0; b2 = -al; }
    b0 /= a0; b1 /= a0; b2 /= a0; a1 = -2 * c / a0; a2 = (1 - al) / a0;
  }
  float run(float x) {
    float y = b0 * x + z1;
    z1 = b1 * x - a1 * y + z2;
    z2 = b2 * x - a2 * y;
    return y;
  }
};

struct Noise {
  std::mt19937 g;
  std::uniform_real_distribution<float> d{-1, 1};
  explicit Noise(int seed) : g(seed) {}
  float operator()() { return d(g); }
  float u() { return 0.5f * d(g) + 0.5f; }
};

static float env(float t, float attack, float decay) { return t < 0 ? 0 : sat(t / attack) * expf(-fmaxf(0.f, t - attack) / decay); }
static float window(float t, float a, float b, float fade) { return sstep(a, a + fade, t) * (1 - sstep(b - fade, b, t)); }
static float smoothNoise(float x, float seed) { return vnoise(V3(x, seed, 0.5f)); }

static float panOf(V3 src, float t) {
  scene::Cam c = scene::camera(t);
  V3 d = norm(src - c.pos);
  return clampf(dot(d, c.right) * 1.25f, -0.9f, 0.9f);
}

int main(int argc, char** argv) {
  const char* out = argc > 1 ? argv[1] : "audio.wav";
  Stereo dry, wet;  // wet = reverb send
  const float TI = scene::T_IMPACT, TB = scene::breakTime(), TA = scene::blastArrival();
  const V3 I = scene::impactPos(), LH = scene::lighthousePos();
  const float lhWave = scene::waterShockArrival(len(I - LH) - 30.f) + len(LH - scene::camera(8.5f).pos) / scene::SOUND_SPEED * 0.6f;
  const float camWave = scene::waterShockArrival(len(I - scene::camera(10.0f).pos * V3(1, 0, 1)));
  // the world holds its breath between the flash and the blast
  auto hush = [&](float t) { return 1 - 0.6f * window(t, TI + 0.05f, TA + 0.1f, 0.12f); };

  // ---- sea and wind
  for (int ch = 0; ch < 2; ch++) {
    Noise n(11 + ch), w(23 + ch), s(31 + ch);
    Biquad lp, lp2, wind, windHi, surf, seaHp;
    seaHp.set(1, 70, 0.7f);
    float brown = 0;
    float pan = ch ? 0.75f : -0.75f;
    for (int i = 0; i < N; i++) {
      float t = (float)i / SR;
      if (i % 64 == 0) {
        lp.set(0, 380 + 260 * smoothNoise(t * 0.7f, ch + 1), 0.6f);
        lp2.set(0, 1800, 0.6f);
        wind.set(2, 260 + 420 * smoothNoise(t * 0.55f, ch + 4), 1.6f);
        windHi.set(2, 900 + 900 * smoothNoise(t * 0.9f, ch + 7), 5.0f);
        surf.set(2, 1100 + 900 * smoothNoise(t * 1.3f, ch + 9), 0.8f);
      }
      brown = brown * 0.988f + n() * 0.09f;
      float swell = 0.55f + 0.45f * sinf(2 * PI * (t / 3.7f + ch * 0.23f)) * smoothNoise(t * 0.4f, 12);
      float sea = seaHp.run(lp.run(brown)) * 0.15f * swell + lp2.run(n()) * 0.028f * swell;
      float gust = 0.4f + 0.9f * powf(smoothNoise(t * 0.8f, 3 + ch), 2.f);
      float wx = w();
      float wv = wind.run(wx) * 0.17f * gust + windHi.run(wx) * 0.030f * gust * gust;
      float wash = powf(sat(sinf(2 * PI * (t / 2.6f + ch * 0.4f)) * 0.5f + 0.5f), 3.f);
      float sf = surf.run(s()) * 0.05f * wash * (ch ? 0.4f : 1.f);
      dry.add(i, (sea + wv + sf) * hush(t), pan);
    }
  }
  // ---- rain
  for (int ch = 0; ch < 2; ch++) {
    Noise n(41 + ch);
    Biquad hp, tick;
    hp.set(1, 4200, 0.7f);
    tick.set(2, 2600, 6);
    for (int i = 0; i < N; i++) {
      float t = (float)i / SR;
      float x = hp.run(n()) * 0.020f;
      float k = n.u() < 0.0011f ? n() * 0.5f : 0;
      dry.add(i, (x + tick.run(k) * 0.35f) * hush(t), ch ? 0.9f : -0.9f);
    }
  }
  // ---- thunder
  auto thunder = [&](float t0, float gain, float pan, int seed) {
    Noise n(seed), m(seed + 1);
    Biquad low, crack, mid;
    crack.set(1, 1400, 0.7f);
    float brown = 0;
    int i0 = (int)(t0 * SR);
    for (int i = std::max(0, i0); i < N; i++) {
      float t = (float)(i - i0) / SR;
      if (i % 64 == 0) { low.set(0, 90 + 650 * expf(-t * 3.5f), 0.7f); mid.set(2, 240, 0.8f); }
      brown = brown * 0.997f + n() * 0.08f;
      float am = 0.35f + 1.3f * powf(smoothNoise(t * 9, (float)seed), 2.f);
      float rumble = (low.run(brown) * 0.75f + mid.run(n()) * 0.16f * expf(-t * 1.6f)) * env(t, 0.03f, 0.75f) * am;
      float cr = crack.run(m()) * env(t, 0.004f, 0.09f) * (smoothNoise(t * 60, seed + 2.f) > 0.45f ? 0.7f : 0.15f);
      float v = (rumble + cr * 0.55f) * gain;
      dry.add(i, v, pan);
      wet.add(i, v * 0.6f, -pan * 0.5f);
    }
  };
  for (int k = 0; k < scene::N_LIGHTNING; k++) {
    scene::Lightning L = scene::lightningEvent(k);
    thunder(L.t + 0.22f + 0.07f * k, 1.25f * L.power * (k == 2 ? 0.7f : 1.f), panOf(L.p, L.t), 101 + k * 7);
  }
  // ---- foghorn somewhere off the point
  {
    Biquad lp;
    lp.set(0, 620, 0.8f);
    float ph[3] = {0, 0, 0};
    for (int i = 0; i < N; i++) {
      float t = (float)i / SR - 0.95f;
      float e = window(t, 0, 1.55f, 0.18f);
      if (e <= 0) continue;
      float f = t < 0.85f ? 146.8f : 110.0f;
      float v = 0;
      for (int k = 0; k < 3; k++) {
        ph[k] += f * (1 + 0.004f * (k - 1)) / SR;
        v += 2 * fractf(ph[k]) - 1;
      }
      v = lp.run(v) * 0.085f * e * (t > 0.78f && t < 0.9f ? 0.35f : 1.f);
      dry.add(i, v * 0.45f, panOf(LH, 1.5f));
      wet.add(i, v * 1.1f, panOf(LH, 1.5f));
    }
  }
  // ---- tension under the approach
  {
    float p1 = 0, p2 = 0, p3 = 0;
    for (int i = 0; i < N; i++) {
      float t = (float)i / SR;
      float e = sstep(0.0f, TI, t);
      e = e * e * (t < TI ? 1.f : expf(-(t - TI) * 30));
      float f = 55.0f * (1 + 0.35f * sstep(3.0f, TI, t));
      p1 += f / SR; p2 += f * 1.503f / SR; p3 += f * 2.01f / SR;
      float v = (sinf(2 * PI * p1) + 0.55f * sinf(2 * PI * p2) + 0.3f * sinf(2 * PI * p3)) * 0.050f * e * (0.85f + 0.15f * sinf(2 * PI * t * (2 + 5 * e)));
      dry.add(i, v, 0);
    }
  }
  // ---- the meteor: muffled inside the cloud, then tearing air
  {
    Noise n(201), c(202), n2(203);
    Biquad muff, roar, body, crackle, hiss;
    float brown = 0, ph1 = 0, ph2 = 0, pan = 0, gain = 0, dop = 1;
    for (int i = 0; i < (int)((TI + 0.05f) * SR) && i < N; i++) {
      float t = (float)i / SR;
      float open = sstep(TB - 0.15f, TB + 0.35f, t);
      if (i % 64 == 0) {
        V3 m = scene::meteorPos(t);
        scene::Cam cam = scene::camera(t);
        float d = len(m - cam.pos);
        float vr = -dot(scene::meteorDir() * scene::METEOR_SPEED, norm(m - cam.pos));
        dop = scene::SOUND_SPEED / (scene::SOUND_SPEED - clampf(vr, -200, 220));
        pan = panOf(m, t);
        gain = clampf(420.f / d, 0.15f, 1.25f) * sstep(0.5f, 3.0f, t) * (1 + 0.5f * sstep(4.5f, TI, t));
        muff.set(0, (130 + 2600 * open * sstep(TB, TI, t) + 700 * open) * dop, 0.7f);
        roar.set(2, 420 * dop, 0.9f);
        body.set(0, 120 * dop, 0.9f);
        crackle.set(2, 1900 * dop, 1.2f);
        hiss.set(1, 2500 * dop, 0.7f);
      }
      brown = brown * 0.995f + n() * 0.1f;
      float flutter = 0.7f + 0.6f * smoothNoise(t * 17, 5);
      float v = muff.run(roar.run(n()) * 1.0f * flutter + body.run(brown) * 0.7f) * 0.55f;
      float k = c.u() < 0.0025f * (1 + 3 * sstep(TB, TI, t)) ? c() * 3.0f : 0;
      v += crackle.run(k) * 0.55f * open;
      v += hiss.run(n2()) * 0.07f * open * sstep(TB, TI, t) * flutter;
      ph1 += (58 + 26 * sstep(TB, TI, t)) * dop / SR;
      ph2 += (87.5f + 40 * sstep(TB, TI, t)) * dop / SR;
      v += tanhf(2.5f * (sinf(2 * PI * ph1) + 0.7f * sinf(2 * PI * ph2 + 2 * sinf(2 * PI * ph1 * 0.5f)))) * 0.055f * open;
      float cut = 1 - sstep(TI - 0.02f, TI + 0.03f, t);
      dry.add(i, v * gain * cut, pan);
      wet.add(i, v * gain * cut * 0.25f, pan);
    }
  }
  // ---- generic explosion / crash builder
  auto burst = [&](float t0, float gain, float pan, float cutHi, float cutLo, float sweep, float decay, float subF, float subGain, int seed) {
    Noise n(seed), m(seed + 1), m2(seed + 2);
    Biquad lp, lp2, mid;
    float brown = 0, ph = 0;
    int i0 = (int)(t0 * SR);
    for (int i = std::max(0, i0); i < N; i++) {
      float t = (float)(i - i0) / SR;
      if (i % 32 == 0) {
        float f = cutLo + (cutHi - cutLo) * expf(-t / sweep);
        lp.set(0, f, 0.6f);
        lp2.set(0, f * 1.6f, 0.6f);
        mid.set(2, 180, 0.7f);
      }
      brown = brown * 0.996f + n() * 0.09f;
      float am = 0.6f + 0.8f * smoothNoise(t * 13, (float)seed);
      float nz = lp.run(m() * 0.55f + brown * 0.9f) * env(t, 0.006f, decay) * am;
      nz += mid.run(m2()) * 0.45f * env(t, 0.01f, decay * 1.6f) * am;
      float f = subF * (0.5f + 0.5f * expf(-t * 2.2f)) + subF * 1.2f * expf(-t * 18);
      ph += f / SR;
      float sub = sinf(2 * PI * ph) * env(t, 0.008f, decay * 0.9f) * subGain;
      float v = tanhf((lp2.run(nz) * 1.4f + sub) * 1.3f) * gain;
      dry.add(i, v, pan);
      wet.add(i, v * 0.45f, -pan * 0.6f);
    }
  };
  // punching out of the cloud deck
  burst(TB + 0.06f, 0.34f, panOf(scene::meteorPos(TB), TB), 6500, 160, 0.22f, 0.45f, 62, 0.5f, 301);
  // impact: ground thump with the flash, then the blast when it reaches the lens
  burst(TI, 0.50f, panOf(I, TI), 240, 70, 0.3f, 0.42f, 44, 1.2f, 311);
  burst(TA, 1.05f, -0.25f, 9000, 140, 0.42f, 0.95f, 52, 0.8f, 321);
  burst(TA + 0.012f, 0.70f, 0.45f, 5000, 120, 0.6f, 1.10f, 43, 0.45f, 331);
  burst(TA + 0.55f, 0.30f, 0.6f, 900, 90, 0.5f, 0.9f, 40, 0.5f, 341);  // echo off the deck
  // the ring hits the rocks, then sweeps past the camera
  burst(lhWave, 0.40f, panOf(LH, lhWave), 5200, 500, 0.5f, 0.55f, 55, 0.45f, 351);
  // ---- the column of water roaring, then raining back
  for (int ch = 0; ch < 2; ch++) {
    Noise n(401 + ch), c(411 + ch);
    Biquad bp, hp, drop, lo;
    float brown = 0;
    for (int i = (int)(TA * SR); i < N; i++) {
      float t = (float)i / SR, u = t - TA;
      if (i % 64 == 0) {
        bp.set(2, 1500 - 700 * sat(u / 3), 0.5f);
        hp.set(1, 3200, 0.7f);
        drop.set(2, 1400 + 2200 * smoothNoise(t * 40, ch + 20.f), 4);
        lo.set(0, 210, 0.7f);
      }
      brown = brown * 0.996f + n() * 0.09f;
      float roar = bp.run(n()) * 0.20f * sstep(0, 0.7f, u) * expf(-fmaxf(0.f, u - 1.2f) / 2.8f) * (0.75f + 0.5f * smoothNoise(t * 7, ch + 30.f));
      float rumble = lo.run(brown) * 0.13f * expf(-u / 3.0f) * sstep(0, 0.4f, u);
      float fall = sstep(8.9f, 10.4f, t);
      float k = c.u() < 0.012f * fall ? c() * 1.2f : 0;
      float patter = drop.run(k) * 0.55f + hp.run(c()) * 0.045f * fall;
      dry.add(i, roar + rumble + patter, ch ? 0.55f : -0.35f);
      wet.add(i, (roar + patter) * 0.2f, ch ? -0.5f : 0.5f);
    }
  }
  // the wash going by
  for (int ch = 0; ch < 2; ch++) {
    Noise n(501 + ch);
    Biquad bp;
    for (int i = 0; i < N; i++) {
      float t = (float)i / SR, u = t - camWave - ch * 0.07f;
      if (u < -0.7f) continue;
      if (i % 32 == 0) bp.set(2, 350 + 2400 * expf(-fabsf(u) * 2.0f), 0.8f);
      float e = u < 0 ? expf(u * 6) : expf(-u * 1.9f);
      float v = bp.run(n()) * 0.55f * e;
      dry.add(i, v, ch ? 0.85f : -0.85f);
      wet.add(i, v * 0.3f, ch ? -0.4f : 0.4f);
    }
  }

  // ---- reverb (Schroeder) and master
  for (int ch = 0; ch < 2; ch++) {
    std::vector<float>& in = ch ? wet.r : wet.l;
    std::vector<float>& o = ch ? dry.r : dry.l;
    std::vector<float> sum(N, 0);
    const int comb[6] = {1687, 2053, 2389, 2797, 3251, 3697};
    for (int k = 0; k < 6; k++) {
      int D = comb[k] + ch * 67;
      std::vector<float> buf(D, 0);
      float lpz = 0;
      for (int i = 0; i < N; i++) {
        float y = buf[i % D];
        lpz = y * 0.55f + lpz * 0.45f;
        buf[i % D] = in[i] + lpz * 0.84f;
        sum[i] += y / 6;
      }
    }
    for (int D : {556 + ch * 23, 225 + ch * 11}) {
      std::vector<float> buf(D, 0);
      for (int i = 0; i < N; i++) {
        float b = buf[i % D], y = -0.6f * sum[i] + b;
        buf[i % D] = sum[i] + 0.6f * y;
        sum[i] = y;
      }
    }
    for (int i = 0; i < N; i++) o[i] += sum[i] * 0.55f;
  }
  // DC blocker, soft limiter, fades
  float peak = 0;
  for (auto* v : {&dry.l, &dry.r}) {
    Biquad hp, hp2;
    hp.set(1, 32, 0.707f);
    hp2.set(1, 32, 0.707f);
    for (int i = 0; i < N; i++) {
      float t = (float)i / SR;
      float x = hp2.run(hp.run((*v)[i])) * 0.72f;
      float a = fabsf(x), lim = a < 0.55f ? a : 0.55f + 0.42f * tanhf((a - 0.55f) / 0.42f);
      (*v)[i] = copysignf(lim, x) * sstep(0.f, 0.25f, t) * (1 - sstep(scene::DUR - 0.55f, scene::DUR, t));
      peak = fmaxf(peak, fabsf((*v)[i]));
    }
  }
  float g = 0.89f / fmaxf(peak, 1e-6f);

  FILE* fp = fopen(out, "wb");
  if (!fp) { perror(out); return 1; }
  auto u32 = [&](uint32_t v) { fwrite(&v, 4, 1, fp); };
  auto u16 = [&](uint16_t v) { fwrite(&v, 2, 1, fp); };
  fwrite("RIFF", 4, 1, fp); u32(36 + N * 4); fwrite("WAVEfmt ", 8, 1, fp);
  u32(16); u16(1); u16(2); u32(SR); u32(SR * 4); u16(4); u16(16);
  fwrite("data", 4, 1, fp); u32(N * 4);
  Noise dith(999);
  for (int i = 0; i < N; i++)
    for (float v : {dry.l[i], dry.r[i]}) u16((uint16_t)(int16_t)lrintf(clampf(v * g * 32767 + (dith() + dith()) * 0.5f, -32767, 32767)));
  fclose(fp);
  fprintf(stderr, "wrote %s  (cloud exit %.2fs, impact %.2fs, blast %.2fs, wave at rocks %.2fs, past camera %.2fs)\n", out, TB, TI, TA, lhWave, camWave);
}
