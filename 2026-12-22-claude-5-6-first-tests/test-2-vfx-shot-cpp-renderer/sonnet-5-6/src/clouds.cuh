// Storm cloud deck: density, lighting (moon, meteor, fireball, lightning) and the sky behind it.
#pragma once
#include "gpu_base.cuh"

#define CB scene::CLOUD_BASE
#define CT scene::CLOUD_TOP

DEV float cloudDensity(V3 p, bool detail) {
  float h = (p.y - CB) / (CT - CB);
  if (h <= 0 || h >= 1) return 0;
  V3 q = p + V3(9.f, 0, -14.f) * F.t;
  float4 w = tex2D<float4>(F.weather, q.x / 3400.f, q.z / 3400.f);
  V3 uv = V3(q.x, q.y * 0.95f, q.z) * (1.f / 1050.f);
  float4 n = t3(F.noiseBase, uv);
  float wf = n.y * 0.625f + n.z * 0.25f + n.w * 0.125f;
  float shape = sat(remapf(n.x, wf - 1, 1, 0, 1));
  float cov = sat(0.46f + 1.35f * (w.x - 0.5f) + 0.20f * w.y);
  float profile = sstep(0.f, 0.09f, h) * (1 - sstep(0.45f, 1.0f, h));
  float d = sat(remapf(shape * (0.35f + 0.65f * profile), 1 - cov, 1, 0, 1)) * sstep(0.f, 0.05f, h) * (1 - sstep(0.85f, 1.f, h));
  if (d <= 0) return 0;
  if (detail) {
    float4 dn = t3(F.noiseDetail, q * (1.f / 165.f) + V3(n.y, n.z, n.w) * 0.45f);
    float df = dn.x * 0.625f + dn.y * 0.25f + dn.z * 0.125f;
    float m = mixf(df, 1 - df, sat(h * 4));
    d = sat(remapf(d, m * 0.58f, 1, 0, 1) * 1.9f);
    if (d > 0) {  // fine wisps
      float4 fn = t3(F.noiseDetail, q * (1.f / 57.f) + V3(dn.y, dn.z, dn.x) * 0.3f);
      d = sat(remapf(d, (1 - (fn.x * 0.65f + fn.y * 0.35f)) * 0.30f, 1, 0, 1));
    }
  }
  // the hole the meteor punches, widening behind it
  V3 rel = p - scene::impactPos();
  V3 a = -scene::meteorDir();
  float s = dot(rel, a);
  if (s > F.sHead - 25) {
    float r = len(rel - a * s);
    float age = fmaxf(0.f, s - F.sHead) / scene::METEOR_SPEED + fmaxf(0.f, F.tau);
    float R = 34.f + 105.f * (1 - expf(-age * 1.2f)) + 9.f * age;
    if (r < R * 2.0f) {
      float4 dn = t3(F.noiseBase, (p - a * (age * 30.f)) * (1.f / 260.f));
      float rr = r + (dn.x - 0.5f) * 85.f;
      float open = sstep(R * 0.6f, R * 1.1f, rr);
      float rim = expf(-((rr - R * 1.25f) * (rr - R * 1.25f)) / (R * R * 0.08f));
      d = d * open * (1 + 1.1f * rim);
    }
  }
  if (F.tau > 0 && F.tau < 3.5f) {  // blast wave parting the deck
    float x = (len(rel) - F.airR) / 45.f;
    d *= 1 - 0.75f * expf(-x * x) * sat(1.3f - F.tau * 0.35f);
  }
  return d;
}

DEV float hg(float c, float g) {
  float g2 = g * g;
  return (1 - g2) / (4 * PI * powf(1 + g2 - 2 * g * c, 1.5f));
}
// scattering toward the eye for light arriving after optical depth tau (cheap multiple scattering)
DEV float msPhase(float tau, float c) {
  float r = 0, a = 1, b = 1, g = 1;
  for (int i = 0; i < 3; i++) {
    r += a * (0.75f * hg(c, 0.55f * g) + 0.25f * hg(c, -0.2f * g)) * expf(-b * tau);
    a *= 0.55f; b *= 0.3f; g *= 0.5f;
  }
  return r * 4 * PI;  // ~1 for an unshadowed isotropic sample
}
#define CLOUD_SIGMA 0.055f
DEV float tauToward(V3 p, V3 dir, float dist, int n, float jit) {
  // exponentially spaced samples
  float tau = 0, prev = 0;
  for (int i = 1; i <= n; i++) {
    float u = (float)i / n;
    float cur = dist * u * u;
    float m = prev + (cur - prev) * jit;
    tau += cloudDensity(p + dir * m, i <= 2) * (cur - prev);
    prev = cur;
  }
  return tau * CLOUD_SIGMA;
}

DEV V3 skyColor(V3 d) {
  float e = sat(d.y);
  V3 c = mix(V3(0.022f, 0.035f, 0.064f), V3(0.012f, 0.022f, 0.050f), sqrtf(e));
  float cm = dot(d, scene::moonDir());
  c += MOON_COL * (0.10f * powf(sat(cm), 60.f) + 0.5f * powf(sat(cm), 900.f) + sstep(0.99993f, 0.99997f, cm) * 4.0f);
  // stars
  V3 sp = d * 420.f;
  int ix = (int)floorf(sp.x), iy = (int)floorf(sp.y), iz = (int)floorf(sp.z);
  uint32_t h = hash3i(ix, iy, iz);
  if ((h & 63) == 0) {
    V3 f(ix + 0.2f + 0.6f * hashf(h + 1), iy + 0.2f + 0.6f * hashf(h + 2), iz + 0.2f + 0.6f * hashf(h + 3));
    float dd = len(sp - f);
    c += V3(0.6f, 0.7f, 0.9f) * (0.22f * powf(hashf(h + 4), 4.f) * expf(-dd * dd * 14.f) * sstep(0.02f, 0.2f, d.y));
  }
  return c;
}
DEV V3 hazeColor(V3 d) {
  V3 c(0.014f, 0.022f, 0.038f);
  // warm horizon glow toward the fire
  V3 toI = norm(scene::impactPos() - F.camMid.pos);
  float a = powf(sat(dot(norm(V3(d.x, 0, d.z)), norm(V3(toI.x, 0, toI.z)))), 6.f);
  c += FIRE_COL * (a * F.fbI * 1.2e-7f) + BOLT_COL * (F.lI * 0.012f);
  return c;
}

// L1/T1: cloud between the eye and `split`; L/T: the whole column.
DEV void marchClouds(V3 o, V3 d, float jit, float split, V3& L1, float& T1, V3& L, float& T) {
  L = V3(0); T = 1; L1 = V3(0); T1 = 1;
  if (d.y < 0.012f) return;
  float t0 = (CB - o.y) / d.y, t1 = (CT - o.y) / d.y;
  if (t0 > 16000) return;
  t1 = fminf(t1, t0 + 4200.f);
  V3 mdir = scene::moonDir();
  float cm = dot(d, mdir);
  float t = t0;
  float base = 9.5f + t0 * 0.0055f;
  t += base * jit;
  bool splitDone = false;
  float tfirst = -1;
  for (int it = 0; it < 220 && t < t1; it++) {
    float ds = base + (t - t0) * 0.016f;
    V3 p = o + d * t;
    if (!splitDone && t >= split) { L1 = L; T1 = T; splitDone = true; }
    float dens = cloudDensity(p, true);
    if (dens <= 0.001f) { t += ds * 1.5f; continue; }
    if (tfirst < 0) tfirst = t;
    float h = sat((p.y - CB) / (CT - CB));
    float tm = tauToward(p, mdir, 260, 5, jit);
    V3 Li = MOON_COL * (0.55f * msPhase(tm * 1.2f, cm));
    float above = cloudDensity(p + V3(0, 45, 0), false) + cloudDensity(p + V3(0, 130, 0), false);
    Li += mix(V3(0.0042f, 0.0072f, 0.0135f), V3(0.034f, 0.052f, 0.092f), h) * (0.22f + 1.25f * expf(-above * 2.4f));
    if (F.mI > 0) {
      V3 v = F.mpos - p; float d2 = dot(v, v);
      float E = F.mI / (d2 + 6500.f);
      if (E > 0.04f) {
        float dist = sqrtf(d2); V3 l = v / dist;
        float tau = tauToward(p, l, fminf(dist, 420.f), 7, jit);
        // shafts: the churning cloud right around the fire lets light out unevenly
        float shaft = t3(F.noiseDetail, l * 0.85f + V3(F.t * 0.11f, -F.t * 0.07f, 0.3f)).x;
        E *= mixf(1.f, 0.2f + 1.9f * sstep(0.22f, 0.72f, shaft), sstep(25.f, 90.f, dist));
        Li += METEOR_COL * (E * 0.14f * msPhase(tau * (1.7f + 1.3f * sstep(CB, CB + 120, F.mpos.y)), dot(d, l)));
      }
    }
    if (F.fbI > 0) {
      V3 v = F.fbPos - p; float d2 = dot(v, v);
      float E = F.fbI / (d2 + 3600.f);
      float dist = sqrtf(d2); V3 l = v / dist;
      float tau = tauToward(p, l, fminf(dist, 260.f), 4, jit);
      Li += FIRE_COL * (E * 0.14f * msPhase(tau * 1.3f, dot(d, l)));
    }
    if (F.lI > 0.01f) {
      V3 v = F.lPos - p; float d2 = dot(v, v);
      float E = F.lI * 2.2f / (1 + d2 / (330.f * 330.f));
      if (E > 0.01f) {
        float dist = sqrtf(d2); V3 l = v / dist;
        float tau = tauToward(p, l, fminf(dist, 300.f), 4, jit);
        Li += BOLT_COL * (E * msPhase(tau, dot(d, l) * 0.3f));
      }
    }
    float a = 1 - expf(-dens * CLOUD_SIGMA * ds);
    L += Li * (T * a);
    T *= 1 - a;
    if (T < 0.015f) { T = 0; break; }
    t += ds;
  }
  // distance haze
  if (tfirst > 0) {
    float k = 1 - expf(-tfirst / 9000.f);
    L = mix(L, hazeColor(d) * (1 - T), k);
  }
  if (!splitDone) { L1 = L; T1 = T; }
}
