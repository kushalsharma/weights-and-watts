// Opaque things: the sea, the lighthouse on its rocks, the meteor's core.
#pragma once
#include "clouds.cuh"

// ---------------------------------------------------------------- water
DEV float shockHeight(float x, float z) {
  if (F.tau <= 0) return 0;
  V3 I = scene::impactPos();
  float dx = x - I.x, dz = z - I.z;
  float r = sqrtf(dx * dx + dz * dz);
  float h = 0;
  float R = F.shockR, A = F.shockA;
  float w = 6.f + R * 0.022f;
  float u = (r - R) / w;
  if (u < 5) {
    float wob = 1 + 0.35f * (vnoise(V3(x * 0.045f, z * 0.045f, F.t * 0.8f)) - 0.5f);
    h += A * wob * expf(-u * u) - 0.45f * A * expf(-(u + 2) * (u + 2) * 0.4f);
    if (u < 0) h += 0.24f * A * sinf((r - R) * 0.23f) * expf((r - R) / 75.f);
  }
  if (F.tau < 5) {  // crater and its rim
    float cr = 24.f + 13.f * F.tau;
    float q = r / cr;
    float k = expf(-F.tau * 0.75f) * sstep(0.f, 0.1f, F.tau);
    h -= 20.f * k * expf(-q * q * q * q);
    h += 10.f * k * expf(-(q - 1.25f) * (q - 1.25f) * 14.f);
  }
  return h;
}
DEV float oceanH(int c, float x, float z) {
  return tex2D<float>(F.oceanH[c], x / F.oceanL[c] + 0.5f / 256, z / F.oceanL[c] + 0.5f / 256);
}
DEV float waterH(float x, float z) { return oceanH(0, x, z) + oceanH(1, x, z) + shockHeight(x, z); }

DEV bool traceWater(V3 o, V3 d, float& tHit) {
  if (d.y > -0.00012f) return false;
  float hmax = 6.f + (F.tau > 0 ? F.shockA * 1.6f + 6 : 0), hmin = -30.f;
  float tPlane = o.y / -d.y;
  float t = fmaxf(0.1f, (o.y - hmax) / -d.y);
  if (t > 2500) { tHit = tPlane; return true; }
  float t1 = (o.y - hmin) / -d.y;
  float prevT = t;
  V3 p = o + d * t;
  float diff = p.y - waterH(p.x, p.z);
  if (diff < 0) t = 0.1f, prevT = t;
  for (int i = 0; i < 220 && t < t1; i++) {
    float step = fmaxf(diff * 0.45f / (-d.y + 0.16f), 0.05f + t * 0.0022f);
    if (F.tau > 0 && F.tau < 5) step = fminf(step, 6.f + t * 0.004f);
    t += step;
    p = o + d * t;
    diff = p.y - waterH(p.x, p.z);
    if (diff < 0) {
      float a = prevT, b = t;
      for (int k = 0; k < 7; k++) {
        float m = 0.5f * (a + b);
        V3 q = o + d * m;
        (q.y - waterH(q.x, q.z) < 0 ? b : a) = m;
      }
      tHit = 0.5f * (a + b);
      return true;
    }
    prevT = t;
  }
  tHit = tPlane;
  return true;
}

// filtered slopes; `foot` is the pixel footprint in metres
DEV void waterSlopes(float x, float z, float foot, float& sx, float& sz, float& var, float& foam) {
  sx = sz = var = foam = 0;
  for (int c = 0; c < 3; c++) {
    float cell = F.oceanL[c] / 256.f;
    float lv = clampf(log2f(fmaxf(foot / cell, 1.f)), 0.f, 7.999f);
    int l0 = (int)lv;
    float fr = lv - l0;
    float u = x / F.oceanL[c] + 0.5f / 256, v = z / F.oceanL[c] + 0.5f / 256;
    float4 a = tex2D<float4>(F.oceanN[c][l0], u, v), b = tex2D<float4>(F.oceanN[c][l0 + 1], u, v);
    float ax = mixf(a.x, b.x, fr), az = mixf(a.y, b.y, fr);
    sx += ax; sz += az;
    var += fmaxf(0.f, mixf(a.z, b.z, fr) - ax * ax - az * az);
    if (c < 2) foam += mixf(a.w, b.w, fr) * (c == 0 ? 1.f : 0.55f);
  }
}

// ---------------------------------------------------------------- lighthouse and rocks
DEV float sdBox(V3 p, V3 b) {
  V3 q(fabsf(p.x) - b.x, fabsf(p.y) - b.y, fabsf(p.z) - b.z);
  V3 m(fmaxf(q.x, 0.f), fmaxf(q.y, 0.f), fmaxf(q.z, 0.f));
  return len(m) + fminf(fmaxf(q.x, fmaxf(q.y, q.z)), 0.f);
}
DEV float sdCone(V3 p, float y0, float y1, float r0, float r1) {  // vertical truncated cone
  float u = sat((p.y - y0) / (y1 - y0));
  float r = mixf(r0, r1, u);
  float a = sqrtf(p.x * p.x + p.z * p.z) - r;
  float b = fmaxf(y0 - p.y, p.y - y1);
  return fminf(fmaxf(a, b), 0.f) + sqrtf(fmaxf(a, 0.f) * fmaxf(a, 0.f) + fmaxf(b, 0.f) * fmaxf(b, 0.f));
}
DEV float sdEll(V3 p, V3 r) {
  float k0 = len(V3(p.x / r.x, p.y / r.y, p.z / r.z));
  float k1 = len(V3(p.x / (r.x * r.x), p.y / (r.y * r.y), p.z / (r.z * r.z)));
  return k0 * (k0 - 1) / fmaxf(k1, 1e-6f);
}
DEV float smin(float a, float b, float k) {
  float h = sat(0.5f + 0.5f * (b - a) / k);
  return mixf(b, a, h) - k * h * (1 - h);
}

DEV float sdRock(V3 q) {
  float d = sdEll(q - V3(0, -1.5f, 0), V3(33, 11, 25));
  d = smin(d, sdEll(q - V3(24, -1, -10), V3(11, 8, 10)), 3);
  d = smin(d, sdEll(q - V3(-27, -1, 8), V3(12, 7, 13)), 3);
  d = smin(d, sdEll(q - V3(7, -1.5f, -27), V3(8, 5.5f, 8)), 1);
  d = smin(d, sdEll(q - V3(-18, -2, -22), V3(6, 5, 6)), 1);
  if (d > 9) return d - 6;
  float n1 = t3(F.noiseBase, q * (1.f / 41.f)).x, n2 = t3(F.noiseBase, q * (1.f / 13.f)).y, n3 = t3(F.noiseDetail, q * (1.f / 7.f)).y;
  d += (n1 - 0.55f) * 10.f + (0.45f - n2) * 3.6f + (0.4f - n3) * 1.1f;
  // flattened crown for the buildings
  float top = q.y - (7.4f + (n2 - 0.4f) * 1.6f);
  float flat = -smin(-d, -top, 1.5f);
  return flat * 0.72f;
}

enum { M_ROCK, M_WHITE, M_RED, M_METAL, M_GLASS, M_ROOF, M_WALL, M_WINDOW };

DEV float sdIsland(V3 q, int& mat) {
  float d = sdRock(q);
  mat = M_ROCK;
  auto add = [&](float e, int m) { if (e < d) { d = e; mat = m; } };
  float rad = sqrtf(q.x * q.x + q.z * q.z);
  // outside the tower's cylinder, never step further than the distance to it
  if (rad >= 14) add(fmaxf(rad - 8.f, q.y - 52.f), M_ROCK);
  else {
    float ang = atan2f(q.z, q.x);
    add(sdCone(q, 4.f, 8.6f, 7.4f, 7.0f), M_WALL);
    int band = (int)floorf((q.y - 8.6f) / 6.1f);
    add(sdCone(q, 8.6f, 38.f, 6.0f, 4.15f), (band & 1) ? M_RED : M_WHITE);
    add(sdCone(q, 37.6f, 39.0f, 5.0f, 5.9f), M_METAL);
    add(sdCone(q, 39.0f, 43.6f, 3.1f, 3.1f), M_GLASS);
    add(sdCone(q, 43.4f, 44.2f, 3.8f, 3.8f), M_METAL);
    add(sdCone(q, 44.0f, 47.4f, 3.55f, 0.2f), M_ROOF);
    add(len(q - V3(0, 47.7f, 0)) - 0.55f, M_METAL);
    add(sdCone(q, 47.8f, 50.6f, 0.14f, 0.08f), M_METAL);
    // gallery railing
    float sector = 2 * PI / 20;
    float a2 = ang - sector * floorf(ang / sector + 0.5f);
    V3 lp(rad * cosf(a2) - 5.5f, q.y - 39.7f, rad * sinf(a2));
    add(fmaxf(sqrtf(lp.x * lp.x + lp.z * lp.z) - 0.13f, fabsf(lp.y) - 0.75f), M_METAL);
    add(sqrtf((rad - 5.5f) * (rad - 5.5f) + (q.y - 40.45f) * (q.y - 40.45f)) - 0.17f, M_METAL);
    // lantern mullions
    float s2 = 2 * PI / 10;
    float a3 = ang - s2 * floorf(ang / s2 + 0.5f);
    V3 mp(rad * cosf(a3) - 3.12f, q.y - 41.3f, rad * sinf(a3));
    add(sdBox(mp, V3(0.14f, 2.3f, 0.16f)), M_METAL);
  }
  if (sdBox(q - V3(14, 11, -2), V3(11, 8, 9)) < d) {  // keeper's house
    add(sdBox(q - V3(14.5f, 9.0f, -2), V3(6.6f, 2.9f, 4.2f)), M_WALL);
    V3 h = q - V3(14.5f, 11.8f, -2);
    float roof = fmaxf(fmaxf((fabsf(h.z) * 0.6f + h.y * 0.8f) - 2.85f, -h.y), fabsf(h.x) - 7.0f);
    add(roof, M_ROOF);
    add(sdBox(q - V3(18.5f, 14.0f, -2), V3(0.7f, 1.7f, 0.7f)), M_WALL);
    for (int i = 0; i < 3; i++) add(sdBox(q - V3(10.6f + i * 3.9f, 9.3f, -6.2f), V3(0.75f, 0.95f, 0.12f)), i == 1 ? M_METAL : M_WINDOW);
  }
  return d;
}

DEV bool boxHit(V3 o, V3 d, V3 bmin, V3 bmax, float& t0, float& t1) {
  V3 inv(1 / d.x, 1 / d.y, 1 / d.z);
  V3 a = (bmin - o) * inv, b = (bmax - o) * inv;
  t0 = fmaxf(fmaxf(fminf(a.x, b.x), fminf(a.y, b.y)), fminf(a.z, b.z));
  t1 = fminf(fminf(fmaxf(a.x, b.x), fmaxf(a.y, b.y)), fmaxf(a.z, b.z));
  t0 = fmaxf(t0, 0.f);
  return t1 > t0;
}
DEV bool traceIsland(V3 o, V3 d, float tmax, int steps, float& tHit, int& mat) {
  V3 lh = scene::lighthousePos();
  float t0, t1;
  if (!boxHit(o, d, lh + V3(-46, -6, -40), lh + V3(44, 51, 30), t0, t1)) return false;
  t1 = fminf(t1, tmax);
  float t = t0;
  for (int i = 0; i < steps && t < t1; i++) {
    float e = sdIsland(o + d * t - lh, mat);
    if (e < 0.02f + t * F.pix * 0.25f) { tHit = t; return true; }
    t += e * 0.9f;
  }
  return false;
}
DEV float softShadowIsland(V3 p, V3 l, float maxd, float k) {  // p is world space
  V3 lh = scene::lighthousePos();
  float t0, t1;
  if (!boxHit(p, l, lh + V3(-46, -6, -40), lh + V3(44, 51, 30), t0, t1)) return 1;
  t1 = fminf(t1, maxd);
  float res = 1, t = 0.35f;
  int mat;
  for (int i = 0; i < 48 && t < t1; i++) {
    float e = sdIsland(p + l * t - lh, mat);
    if (e < 0.01f) return 0;
    res = fminf(res, k * e / t);
    t += clampf(e, 0.12f, 6.f);
  }
  return sat(res);
}

DEV V3 shadeIsland(V3 p, V3 d, float t, int mat, bool shadows) {
  V3 lh = scene::lighthousePos();
  V3 q = p - lh;
  int m2;
  float e = fmaxf(0.03f, t * F.pix * 0.4f);
  V3 n = norm(V3(sdIsland(q + V3(e, 0, 0), m2) - sdIsland(q - V3(e, 0, 0), m2), sdIsland(q + V3(0, e, 0), m2) - sdIsland(q - V3(0, e, 0), m2),
                 sdIsland(q + V3(0, 0, e), m2) - sdIsland(q - V3(0, 0, e), m2)));
  float nz = t3(F.noiseDetail, q * (1.f / 3.3f)).w, nz2 = t3(F.noiseBase, q * (1.f / 9.f)).z;
  V3 alb;
  float spec = 0.04f, shin = 20;
  V3 emit(0);
  switch (mat) {
    case M_ROCK: {
      alb = mix(V3(0.035f, 0.032f, 0.030f), V3(0.17f, 0.145f, 0.12f), sat(nz * nz2 * 2.1f));
      float wet = 1 - sstep(1.0f, 4.5f, q.y);
      alb *= 1 - 0.6f * wet;
      spec = 0.03f + 0.2f * wet; shin = 30 + 100 * wet;
      // surf breaking on the rocks
      float sw = vnoise(V3(q.x * 0.11f, F.t * 0.9f, q.z * 0.11f));
      float surf = sstep(1.9f + 2.2f * sw, 0.2f, q.y) * sstep(0.3f, 0.75f, nz2 + sw * 0.3f);
      alb = mix(alb, V3(0.65f, 0.7f, 0.74f), surf);
    } break;
    case M_WHITE: alb = V3(0.74f, 0.72f, 0.66f) * (0.8f + 0.3f * nz); break;
    case M_RED: alb = V3(0.36f, 0.045f, 0.030f) * (0.8f + 0.35f * nz); break;
    case M_METAL: alb = V3(0.035f); spec = 0.25f; shin = 50; break;
    case M_ROOF: alb = V3(0.20f, 0.040f, 0.028f); spec = 0.35f; shin = 25; break;
    case M_WALL: alb = V3(0.42f, 0.38f, 0.32f) * (0.65f + 0.6f * nz); break;
    case M_GLASS: {
      alb = V3(0.02f);
      float facing = sat(-dot(n, d));
      float core = expf(-((q.y - 41.4f) * (q.y - 41.4f)) * 0.9f);
      emit = LAMP_COL * (0.75f + 0.35f * facing + 7.f * core * powf(facing, 6.f));
      spec = 0.4f; shin = 200;
    } break;
    case M_WINDOW: alb = V3(0.02f); emit = V3(1.0f, 0.55f, 0.2f) * (0.9f + 0.5f * nz2); break;
  }
  // tower windows
  if ((mat == M_WHITE || mat == M_RED) && q.z < 0) {
    float cx = fabsf(q.x - 0.8f);
    for (int i = 0; i < 3; i++) {
      float wy = 15.f + i * 8.4f;
      if (cx < 0.55f && fabsf(q.y - wy) < 1.0f) { alb = V3(0.02f); if (i == 1) emit = V3(1.0f, 0.6f, 0.25f) * 1.3f; }
    }
  }
  V3 col = emit;
  V3 pn = p + n * fmaxf(0.12f, e * 2);
  auto light = [&](V3 l, V3 E, float maxd, bool sh) {
    float nl = dot(n, l);
    if (nl <= 0 || lum(E) < 0.0008f) return;
    float s = (sh && shadows) ? softShadowIsland(pn, l, maxd, 14.f) : 1;
    V3 h = norm(l - d);
    float sp = spec * powf(sat(dot(n, h)), shin) * (shin + 8) / 8;
    col += E * (alb + V3(sp)) * (nl * s / PI);
  };
  light(scene::moonDir(), MOON_COL * 0.55f, 200, true);
  if (F.mIs > 0) { V3 v = F.mpos - p; float d2 = dot(v, v); light(v / sqrtf(d2), METEOR_COL * (F.mIs / (d2 + 1600.f)), sqrtf(d2), true); }
  if (F.fbI > 0) { V3 v = F.fbPos - p; float d2 = dot(v, v); light(v / sqrtf(d2), FIRE_COL * (F.fbI / (d2 + 3600.f)), sqrtf(d2), true); }
  if (F.lI > 0.01f) { V3 v = F.lPos - p; light(norm(v), BOLT_COL * (F.lI * 1.1f), 200, false); }
  {  // glow of the lantern on its own surroundings
    V3 v = F.lampPos - p; float d2 = dot(v, v);
    if (mat != M_GLASS) light(v / sqrtf(d2), LAMP_COL * (95.f / (d2 + 6.f)), sqrtf(d2) - 3.5f, false);
    V3 w = lh + V3(13, 9, -9) - p; float w2 = dot(w, w);
    light(w / sqrtf(w2), V3(1.0f, 0.55f, 0.22f) * (9.f / (w2 + 3.f)), 10, false);
  }
  V3 amb = mix(V3(0.006f, 0.010f, 0.017f), V3(0.035f, 0.052f, 0.090f), 0.5f + 0.5f * n.y);
  amb += BOLT_COL * (F.lI * 0.05f);
  if (F.fbI > 0) { V3 v = norm(F.fbPos - p); amb += FIRE_COL * (F.fbI * 2.0e-7f * (0.6f + 0.4f * dot(n, v))); }
  col += amb * alb;
  return col;
}

// ---------------------------------------------------------------- meteor core
#define ROCK_R 6.5f
DEV float sdMeteor(V3 p, float t) {
  float c = cosf(t * 2.1f), s = sinf(t * 2.1f);
  V3 q(c * p.x - s * p.y, s * p.x + c * p.y, p.z);
  float n = t3(F.noiseBase, q * (1.f / 19.f)).y, n2 = t3(F.noiseDetail, q * (1.f / 9.f)).x;
  return (len(p) - ROCK_R + (n - 0.5f) * 5.5f + (n2 - 0.5f) * 2.0f) * 0.7f;
}
DEV bool traceMeteor(V3 o, V3 d, float ts, V3 mp, float& tHit, V3& col) {
  if (ts >= scene::T_IMPACT) return false;
  V3 oc = o - mp;
  float b = dot(oc, d), c = dot(oc, oc) - 100.f;
  float disc = b * b - c;
  if (disc < 0) return false;
  float t = fmaxf(0.f, -b - sqrtf(disc)), t1 = -b + sqrtf(disc);
  for (int i = 0; i < 40 && t < t1; i++) {
    V3 p = o + d * t - mp;
    float e = sdMeteor(p, ts);
    if (e < 0.08f) {
      V3 n = norm(V3(sdMeteor(p + V3(.2f, 0, 0), ts) - e, sdMeteor(p + V3(0, .2f, 0), ts) - e, sdMeteor(p + V3(0, 0, .2f), ts) - e));
      float crack = t3(F.noiseDetail, p * (1.f / 6.f)).y;
      float hot = sat(dot(n, scene::meteorDir()) * 0.8f + 0.35f);
      float c1 = powf(sat((0.42f - crack) * 3.5f), 2.f);
      col = V3(1.0f, 0.32f, 0.06f) * (c1 * 7 + hot * hot * 9) + V3(1.0f, 0.8f, 0.5f) * (powf(hot, 6.f) * 12) + V3(0.02f, 0.008f, 0.004f);
      tHit = t;
      return true;
    }
    t += fmaxf(e, 0.1f);
  }
  return false;
}
