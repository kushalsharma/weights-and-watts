// The shot: timing, positions, camera move. Included by both the renderer and the sound synth,
// so that picture and audio are driven by one timeline. Units are metres and seconds, y is up.
#pragma once
#include "common.h"

namespace scene {

constexpr float FPS = 24.0f;
constexpr float DUR = 12.0f;
constexpr float T_IMPACT = 6.6f;
constexpr float METEOR_SPEED = 150.0f;
constexpr float CLOUD_BASE = 330.0f;
constexpr float CLOUD_TOP = 900.0f;
constexpr float SOUND_SPEED = 340.0f;

HD V3 impactPos() { return V3(45, 0, 520); }
HD V3 meteorDir() { return norm(V3(-0.52f, -0.72f, -0.46f)); }
HD V3 lighthousePos() { return V3(-58, 0, 232); }
HD V3 lampPos() { return lighthousePos() + V3(0, 41.6f, 0); }
HD V3 moonDir() { return norm(V3(-0.42f, 0.50f, 0.76f)); }
// Distance still to travel along the path (0 once it has hit).
HD float meteorS(float t) { return fmaxf(0.f, METEOR_SPEED * (T_IMPACT - t)); }
HD V3 meteorPos(float t) { return impactPos() - meteorDir() * meteorS(t); }
// Time at which the meteor leaves the underside of the cloud deck.
HD float breakTime() { return T_IMPACT - (CLOUD_BASE + 10.f) / (-meteorDir().y * METEOR_SPEED); }

HD float meteorIntensity(float t) {
  if (t >= T_IMPACT) return 0;
  return 2.3e5f * (0.10f + 0.90f * sstep(0.3f, 3.4f, t)) * (1.f + 0.25f * sstep(4.5f, 6.5f, t));
}

// Blast wave through the air (speed of sound) and the ring it drives across the water.
HD float airShockRadius(float t) { return fmaxf(0.f, t - T_IMPACT) * SOUND_SPEED; }
HD float waterShockRadius(float t) {
  float u = fmaxf(0.f, t - T_IMPACT);
  return 18.f + 112.f * u + 55.f * (1.f - expf(-u * 2.2f));
}
// First time the water ring reaches a horizontal distance d from the impact.
HD float waterShockArrival(float d) {
  float lo = T_IMPACT, hi = T_IMPACT + 30;
  for (int i = 0; i < 40; i++) { float m = 0.5f * (lo + hi); (waterShockRadius(m) < d ? lo : hi) = m; }
  return lo;
}

HD V3 fireballPos(float t) {
  float u = fmaxf(0.f, t - T_IMPACT);
  return impactPos() + V3(0, 10.f + 40.f * powf(u, 0.85f), 0);
}
HD float fireballRadius(float t) {
  float u = fmaxf(0.f, t - T_IMPACT);
  return 18.f + 36.f * (1.f - expf(-u * 2.6f)) + 5.5f * u;
}
HD float fireballIntensity(float t) {
  float u = t - T_IMPACT;
  if (u < 0) return 0;
  return 2.6e6f * expf(-u * 9.f) + 4.6e5f * expf(-u * 0.30f);
}

struct Lightning { float t; V3 p; float power; };
HD Lightning lightningEvent(int i) {
  Lightning L[3] = {{0.42f, V3(-940, 500, 1500), 1.0f}, {1.78f, V3(330, 470, 1150), 0.7f}, {10.95f, V3(820, 520, 1650), 0.9f}};
  return L[i];
}
constexpr int N_LIGHTNING = 3;
HD float lightningEnv(float dt) {
  if (dt < 0) return 0;
  float e = expf(-dt * 17.f);
  if (dt > 0.10f) e += 0.75f * expf(-(dt - 0.10f) * 24.f);
  if (dt > 0.24f) e += 0.55f * expf(-(dt - 0.24f) * 12.f);
  return e;
}

HD V3 lampDir(float t, int k) {
  float a = -3.09f + 2 * PI * t / 7.0f + (k ? PI : 0.f);
  return V3(cosf(a), -0.015f, sinf(a));
}

// ---------------------------------------------------------------- camera
struct Cam { V3 pos, fwd, right, up; float th; };  // th = tan(vertical fov / 2)

struct Key { float t, x, y, z, yaw, pitch, fov; };

inline float spline(const Key* k, int n, float t, float Key::*m) {
  int i = 0;
  while (i < n - 2 && t > k[i + 1].t) i++;
  auto tangent = [&](int j) {
    int a = j > 0 ? j - 1 : j, b = j < n - 1 ? j + 1 : j;
    return (k[b].*m - k[a].*m) / (k[b].t - k[a].t);
  };
  float h = k[i + 1].t - k[i].t, u = (t - k[i].t) / h, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * (k[i].*m) + (u3 - 2 * u2 + u) * h * tangent(i) +
         (-2 * u3 + 3 * u2) * (k[i + 1].*m) + (u3 - u2) * h * tangent(i + 1);
}

// Time the blast reaches the lens.
inline float blastArrival() { return T_IMPACT + len(impactPos() - V3(-8, 16, 82)) / SOUND_SPEED; }

inline Cam camera(float t) {
  static const Key k[] = {
      //  t      x     y     z     yaw   pitch  vfov
      {0.0f, 12, 13, -34, 4.0f, 16.0f, 50}, {1.6f, 9, 13.5f, -18, 6.0f, 18.5f, 50},
      {3.2f, 4, 14, 6, 9.5f, 19.5f, 50},    {4.8f, -3, 13.5f, 38, 6.5f, 13.0f, 47},
      {6.6f, -10, 13, 70, 0.5f, 7.8f, 44},  {8.2f, -10, 15, 88, -2.5f, 8.8f, 46},
      {10.0f, -6, 20, 101, -4.0f, 8.8f, 49}, {12.0f, -1, 27, 113, -5.0f, 8.4f, 51}};
  const int n = sizeof(k) / sizeof(k[0]);
  Cam c;
  c.pos = V3(spline(k, n, t, &Key::x), spline(k, n, t, &Key::y), spline(k, n, t, &Key::z));
  float yaw = spline(k, n, t, &Key::yaw), pitch = spline(k, n, t, &Key::pitch), fov = spline(k, n, t, &Key::fov);
  float roll = 0;
  // operator breathing
  yaw += 0.16f * sinf(t * 1.9f) + 0.09f * sinf(t * 4.3f + 1);
  pitch += 0.12f * sinf(t * 2.3f + 2) + 0.07f * sinf(t * 5.1f);
  // ground thump at impact, then the blast
  auto shake = [&](float t0, float amp, float decay) {
    float u = t - t0;
    if (u < 0) return;
    float e = amp * expf(-u * decay) * sat(u * 30);
    yaw += e * (sinf(u * 47) + 0.6f * sinf(u * 83 + 1));
    pitch += e * (sinf(u * 59 + 2) + 0.6f * sinf(u * 97));
    roll += e * 0.8f * sinf(u * 37 + 0.5f);
    c.pos.y += e * 0.5f * sinf(u * 53);
  };
  shake(T_IMPACT, 0.16f, 4.0f);
  shake(blastArrival(), 0.85f, 2.6f);
  float wa = waterShockArrival(len(impactPos() - V3(-2, 0, 90)));
  shake(wa, 0.28f, 2.4f);
  float cy = cosf(yaw * PI / 180), sy = sinf(yaw * PI / 180), cp = cosf(pitch * PI / 180), sp = sinf(pitch * PI / 180);
  c.fwd = V3(sy * cp, sp, cy * cp);
  V3 r = V3(cy, 0, -sy), u = cross(c.fwd, r);
  float cr = cosf(roll * PI / 180), sr = sinf(roll * PI / 180);
  c.right = r * cr + u * sr;
  c.up = u * cr - r * sr;
  c.th = tanf(fov * PI / 360);
  return c;
}

}  // namespace scene
