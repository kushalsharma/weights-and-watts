// Participating media other than cloud: meteor fire and smoke, impact column and fireball,
// shockwave spray, lighthouse beam, haze glow.
#pragma once
#include "surface.cuh"

struct Seg { V3 L; float T; float tIn; };
DEV Seg emptySeg() { Seg s; s.L = V3(0); s.T = 1; s.tIn = 1e9f; return s; }
DEV void over(V3& L, float& T, const Seg& s) { L += s.L * T; T *= s.T; }  // composite s behind (L,T)

DEV V3 fireColor(float T) {
  if (T <= 0.02f) return V3(0);
  V3 c = V3(0.8f, 0.07f, 0.008f) * (0.45f * sstep(0.02f, 0.4f, T));
  float o = sstep(0.28f, 0.95f, T);
  c += V3(1.7f, 0.46f, 0.05f) * (1.7f * o * o);
  float y = sstep(0.8f, 1.45f, T);
  c += V3(1.5f, 1.15f, 0.55f) * (6.5f * y * y);
  return c;
}

// ---------------------------------------------------------------- meteor trail and head
#define TRAIL_SMAX 1100.f
DEV bool trailInterval(V3 o, V3 d, float tmax, float& t0, float& t1) {
  if (F.t < 0 || F.tau > 8) return false;
  V3 A = scene::impactPos(), a = -scene::meteorDir();
  float ageMax = (TRAIL_SMAX - F.sHead) / scene::METEOR_SPEED + fmaxf(0.f, F.tau);
  float R = (6.5f + 17.f * sqrtf(ageMax)) * 1.15f + 10;
  V3 q = o - A;
  float s0 = dot(q, a), sd = dot(d, a);
  V3 p0 = q - a * s0, pd = d - a * sd;
  V3 drift(-6.f * fminf(ageMax, 6.f) * 0.5f, 0, 4.f * fminf(ageMax, 6.f) * 0.5f);
  p0 = p0 - drift * 0.5f;
  float qa = dot(pd, pd), qb = dot(p0, pd), qc = dot(p0, p0) - R * R;
  float disc = qb * qb - qa * qc;
  if (disc <= 0 || qa < 1e-8f) return false;
  float sq = sqrtf(disc);
  t0 = (-qb - sq) / qa; t1 = (-qb + sq) / qa;
  float smin_ = fmaxf(0.f, F.sHead - 22.f);
  if (fabsf(sd) > 1e-6f) {
    float ta = (smin_ - s0) / sd, tb = (TRAIL_SMAX - s0) / sd;
    t0 = fmaxf(t0, fminf(ta, tb)); t1 = fminf(t1, fmaxf(ta, tb));
  }
  t0 = fmaxf(t0, 0.f); t1 = fminf(t1, tmax);
  return t1 > t0;
}
DEV Seg marchTrail(V3 o, V3 d, float tmax, float jit, int nSteps, float ts, V3 head, float sHead) {
  Seg out = emptySeg();
  float t0, t1;
  if (!trailInterval(o, d, tmax, t0, t1)) return out;
  V3 A = scene::impactPos(), a = -scene::meteorDir();
  float tau = ts - scene::T_IMPACT;
  float base = fmaxf((t1 - t0) / nSteps, 1.3f);
  float t = t0 + base * jit;
  V3 L(0); float T = 1;
  for (int i = 0; i < nSteps * 2 && t < t1 && T > 0.015f; i++) {
    float ds = base;
    V3 p = o + d * t;
    V3 rel = p - A;
    float s = dot(rel, a), behind = s - sHead;
    float age = fmaxf(behind, 0.f) / scene::METEOR_SPEED + fmaxf(tau, 0.f);
    V3 drift = V3(-6.f, -1.5f, 4.f) * age;
    V3 perp = rel - a * s - drift * 0.5f;
    float r = len(perp);
    float R = 7.5f + 18.f * sqrtf(age);
    if (behind < -20 || s < -2 || r > R * 1.55f + 6) { t += ds * 1.6f; continue; }
    V3 q = p - drift;
    float4 n1 = t3(F.noiseBase, q * (1.f / 90.f) + V3(0.13f, F.t * 0.012f, 0.4f));
    float4 n2 = t3(F.noiseDetail, q * (1.f / (34.f + age * 7)) + V3(0, -F.t * 0.09f, 0));
    float tear = 1 + 0.35f * fmaxf(tau, 0.f);
    float rr = r + (n1.x - 0.62f) * R * 1.3f * tear + (n2.x * 0.6f + n2.y * 0.4f - 0.42f) * R * 1.15f;
    float dens = behind > -4 ? sstep(R * 1.02f, R * 0.4f, rr) * sstep(-4.f, 9.f, behind) : 0;
    float sig = dens * mixf(0.012f, 0.095f, sstep(0.05f, 0.8f, age)) * expf(-age * 0.14f - fmaxf(tau, 0.f) * 0.16f);
    V3 emit(0);
    if (dens > 0) {
      float temp = expf(-age / 0.62f) * (1.28f - 0.72f * sat(rr / R)) + (n2.z - 0.42f) * 0.75f * expf(-age / 1.0f);
      // embers still glowing deep in the smoke
      temp = fmaxf(temp, (n2.z - 0.62f) * 2.2f * expf(-age / 2.6f));
      emit = fireColor(temp) * (dens * 0.11f);
    }
    if (tau < 0 && behind < 48 && r < 36) {  // flame sheath around the head
      V3 hp = p - head;
      float4 fn = t3(F.noiseDetail, (hp - a * (F.t * 85.f)) * (1.f / 17.f));
      float frad = (15.5f + behind * 0.13f) * sstep(-13.f, 3.f, behind) * (1 - sstep(10.f, 48.f, behind));
      float fr = r + (fn.x - 0.45f) * (9.f + behind * 0.45f) + (fn.y - 0.5f) * (6.f + behind * 0.25f);
      if (fr < frad) {
        float fl = sstep(frad, frad * 0.3f, fr);
        float tongue = t3(F.noiseDetail, (hp - a * (F.t * 140.f)) * (1.f / 9.f)).x;
        emit += fireColor(1.30f - behind * 0.018f - fr * 0.030f + (tongue - 0.5f) * 1.3f) * (fl * 0.17f);
        sig += fl * 0.02f;
      }
    }
    if (sig > 0 || lum(emit) > 0) {
      V3 Li = V3(0.012f, 0.019f, 0.033f);
      if (tau < 0) { float dh = len(p - head) / 42.f; Li += METEOR_COL * (3.2f / (1 + dh * dh)); }
      else { V3 v = F.fbPos - p; Li += FIRE_COL * (F.fbI * 0.10f / (dot(v, v) + 3600.f)); }
      Li += BOLT_COL * (F.lI * 0.15f);
      float shade = 0.3f + 0.7f * sstep(0.1f, 0.95f, rr / R);
      float al = 1 - expf(-sig * ds);
      L += Li * (0.38f * shade * T * al) + emit * (T * ds);
      T *= 1 - al;
      if (out.tIn > 1e8f) out.tIn = t;
    }
    t += ds;
  }
  out.L = L; out.T = T;
  return out;
}

// ---------------------------------------------------------------- punching out of the deck
DEV Seg marchBreak(V3 o, V3 d, float tmax, float jit, float ts) {
  Seg out = emptySeg();
  float v = ts - scene::breakTime();
  if (v <= 0 || v > 6) return out;
  V3 E = scene::meteorPos(scene::breakTime()), md = scene::meteorDir();
  float R = 30 + 210 * (1 - expf(-v * 1.0f)) + 18 * v, tube = 17 + 12 * v;
  float tongue = fminf(160.f * powf(v, 0.7f), 250.f);
  float bound = fmaxf(R + tube * 2, tongue + 40);
  V3 oc = o - E;
  float B = dot(oc, d), disc = B * B - dot(oc, oc) + bound * bound;
  if (disc <= 0) return out;
  float a = fmaxf(0.f, -B - sqrtf(disc)), b = fminf(tmax, -B + sqrtf(disc));
  if (b <= a) return out;
  const int N = 80;
  float ds = (b - a) / N;
  float fadeR = expf(-v * 0.62f) * sstep(0.f, 0.15f, v), fadeT = expf(-v * 0.30f) * sstep(0.f, 0.25f, v);
  for (int i = 0; i < N && out.T > 0.02f; i++) {
    float t = a + ds * (i + jit);
    V3 p = o + d * t, q = p - E;
    float rad = sqrtf(q.x * q.x + q.z * q.z);
    float ang = atan2f(q.z, q.x);
    float lumpy = vnoise(V3(cosf(ang) * 2.6f + 7, sinf(ang) * 2.6f, v * 0.7f));
    float Rl = R * (0.76f + 0.48f * lumpy);
    float ragged = sstep(0.18f, 0.72f, vnoise(V3(cosf(ang) * 4.5f, sinf(ang) * 4.5f + 3, v * 0.9f)));
    float dtor = sqrtf((rad - Rl) * (rad - Rl) + (q.y + 14) * (q.y + 14) * 2.2f);
    float along = dot(q, md);
    float rt = len(q - md * along);
    float Rt = 17 + 30 * sat(1 - along / tongue);
    bool inRing = dtor < tube * 2.6f, inTongue = along > -10 && along < tongue && rt < Rt * 2.2f;
    if (!inRing && !inTongue) continue;
    float4 n1 = t3(F.noiseDetail, (p - md * (v * 25.f)) * (1.f / 74.f));
    float n2 = t3(F.noiseDetail, p * (1.f / 27.f)).y;
    float n = n1.x * 0.55f + n1.y * 0.3f + n2 * 0.25f - 0.05f;
    float sig = 0;
    if (inRing) sig += sstep(tube, tube * 0.15f, dtor + (n - 0.5f) * tube * 4.4f) * (0.012f + 0.085f * ragged) * fadeR;
    if (inTongue) sig += sstep(Rt, Rt * 0.25f, rt + (n - 0.52f) * 75.f) * sstep(tongue, tongue * 0.35f, along) * 0.040f * fadeT;
    if (sig < 0.0004f) continue;
    V3 Li = V3(0.020f, 0.032f, 0.058f);
    if (F.mI > 0) { float dh = len(p - F.mpos) / 130.f; Li += METEOR_COL * (3.0f / (1 + dh * dh)); }
    else { V3 f = F.fbPos - p; Li += FIRE_COL * (F.fbI * 0.14f / (dot(f, f) + 3600.f)); }
    // the side of the collar facing away from the fire stays in shadow
    Li *= 0.35f + 0.65f * sstep(20.f, -35.f, q.y + 14);
    float al = 1 - expf(-sig * ds);
    out.L += Li * (0.85f * out.T * al);
    out.T *= 1 - al;
    if (out.tIn > 1e8f) out.tIn = t;
  }
  return out;
}

// ---------------------------------------------------------------- impact: water column, fireball, steam
DEV Seg marchImpact(V3 o, V3 d, float tmax, float jit, float stepScale, float ts) {
  Seg out = emptySeg();
  float tau = ts - scene::T_IMPACT;
  if (tau <= 0) return out;
  V3 gmin = gridMin(), gsz = gridSize();
  float t0, t1;
  if (!boxHit(o, d, gmin, gmin + gsz, t0, t1)) return out;
  t1 = fminf(t1, tmax);
  if (t1 <= t0) return out;
  V3 fb = scene::fireballPos(ts);
  float R = scene::fireballRadius(ts);
  float cool = expf(-tau / 1.7f);
    V3 L(0); float T = 1;
  float fine = 1.7f * stepScale, coarse = 4.6f * stepScale;
  float t = t0 + fine * jit;
  for (int i = 0; i < 420 && t < t1 && T > 0.012f; i++) {
    V3 p = o + d * t;
    V3 u((p.x - gmin.x) / gsz.x, (p.y - gmin.y) / gsz.y, (p.z - gmin.z) / gsz.z);
    float w = tex3D<float>(F.splash, u.x, u.y, u.z);
    V3 fv = p - fb;
    fv.y *= 1 + 0.45f * sstep(0.6f, 2.5f, tau);  // flattens into a cap as it climbs
    float fr = len(fv) / R;
    if (w < 0.03f && fr > 1.75f) { t += coarse; continue; }
    float ds = fine;
    float sw = 0, ss = 0;
    V3 emit(0);
    if (w >= 0.03f) {
      float4 dn = t3(F.noiseDetail, (p + V3(0, -tau * 7, 0)) * (1.f / 31.f));
      float4 d2 = t3(F.noiseDetail, p * (1.f / 9.f) + V3(0.3f, -tau * 0.4f, 0.1f));
      float nn = dn.x * 0.55f + dn.y * 0.3f + dn.z * 0.15f;
      float4 d3 = t3(F.noiseDetail, V3(p.x * (1 / 13.f), (p.y - tau * 30) * (1 / 46.f), p.z * (1 / 13.f)));  // falling streaks
      float k = sstep(0.36f, 0.78f, nn * 0.45f + d2.x * 0.35f + d3.y * 0.35f);
      sw = fmaxf(0.f, fminf(w, 40.f) * (0.07f + 2.4f * k) - 0.16f) * 0.058f;
    }
    if (fr < 1.75f) {
      V3 wp = fv / R;
      V3 scroll(0, -tau * 0.22f, 0);
      float4 n1 = t3(F.noiseBase, wp * 0.47f + scroll * 0.4f + V3(0.2f, 0.7f, 0.4f));
      float4 n2 = t3(F.noiseDetail, wp * 1.15f + scroll);
      float rr = fr + (n1.x - 0.66f) * 1.35f + (n2.x * 0.55f + n2.y * 0.45f - 0.45f) * 0.8f;
      float4 n3 = t3(F.noiseDetail, wp * 3.1f + scroll * 2.2f);
      rr += (n3.y - 0.45f) * 0.28f;
      float df = sstep(1.05f, 0.80f, rr) * sstep(-3.f, 7.f, p.y);
      if (df > 0) {
        float cell = n2.x * 0.55f + n3.x * 0.45f;  // bright billows separated by soot
        float temp = (1.1f - rr * 0.45f) * (0.35f + 0.85f * cool) + (cell - 0.52f) * 3.6f - (1 - cool) * 0.2f;
        emit = fireColor(temp) * (df * 0.085f * (0.12f + 0.88f * expf(-tau / 1.15f)));
        ss = df * (0.02f + 0.075f * sstep(0.2f, 1.6f, tau)) * (1.7f - 1.4f * sat(temp));
      }
      if (tau < 0.45f) {
        V3 dir = fv * (1.f / fmaxf(len(fv), 1.f));
        float spikes = t3(F.noiseDetail, dir * 1.3f + V3(0.3f, tau * 0.8f, 0.6f)).x;
        float frr = fr * (1.75f - 1.5f * spikes) + (t3(F.noiseDetail, p * (1.f / 21.f)).y - 0.45f) * 1.3f;
        emit += V3(1.0f, 0.80f, 0.55f) * (3.2f * expf(-tau * 11) * sstep(1.9f, 0.1f, frr));
      }
    }
    float sig = sw + ss;
    if (sig > 0.0008f || lum(emit) > 0.0005f) {
      float2 lt = tex3D<float2>(F.splashLight, u.x, u.y, u.z);
      V3 v = fb - p;
      float d2 = dot(v, v);
      float E = 6.0f * (0.28f + 0.2f * expf(-tau * 0.6f)) / (1 + d2 / (62.f * 62.f));
      V3 Li = FIRE_COL * (E * (0.07f + 0.93f * lt.x));
      Li += V3(0.055f, 0.085f, 0.140f) * (0.25f + 1.3f * lt.y) + BOLT_COL * (F.lI * 0.4f);
      float cth = dot(d, v) / sqrtf(d2 + 1);
      float fwd = 0.65f + 1.6f * powf(sat(0.5f + 0.5f * cth), 6.f);
      float al = 1 - expf(-sig * ds);
      float inv = sig > 1e-6f ? 1 / sig : 0;
      L += Li * (T * al * fwd * (sw * 0.85f + ss * 0.22f) * inv) + emit * (T * ds);
      T *= 1 - al;
      if (out.tIn > 1e8f) out.tIn = t;
    }
    t += ds;
  }
  out.L = L; out.T = T;
  return out;
}

// ---------------------------------------------------------------- wall of spray on the shock ring
DEV void ringSegment(V3 o, V3 d, float a, float b, float jit, int n, float tau, V3& L, float& T, float& tIn) {
  if (b <= a) return;
  V3 I = scene::impactPos();
  float R = F.shockR, w = 5.f + R * 0.02f;
  float Hs = 3.f + 17.f * sqrtf(70.f / fmaxf(R, 70.f));
  float ds = (b - a) / n;
  if (ds > w * 0.8f) { n = (int)fminf((float)n * 3, (b - a) / (w * 0.8f) + 1); ds = (b - a) / n; }
  for (int i = 0; i < n && T > 0.02f; i++) {
    float t = a + ds * (i + jit);
    V3 p = o + d * t;
    float dx = p.x - I.x, dz = p.z - I.z;
    float x = (sqrtf(dx * dx + dz * dz) - R) / w;
    if (x > 1.8f || x < -4 || p.y < -4 || p.y > Hs * 1.7f) continue;
    float prof = x > 0 ? expf(-x * x * 2) : expf(-x * x * 0.22f);
    float4 big = t3(F.noiseBase, V3(p.x, F.t * 6, p.z) * (1.f / 170.f));
    float hh = Hs * sat(0.12f + 1.7f * sstep(0.25f, 0.8f, big.y));
    float hn = sat(1 - fmaxf(p.y, 0.f) / hh);
    if (hn <= 0) continue;
    float n1 = t3(F.noiseDetail, (p + V3(0, -F.t * 7, 0)) * (1.f / 27.f)).x;
    float n2 = t3(F.noiseDetail, p * (1.f / 8.f)).y;
    float n3 = t3(F.noiseDetail, (p + V3(0, F.t * 3, 0)) * (1.f / 3.1f)).y;
    float clump = sstep(0.42f, 0.82f, n1 * 0.6f + n2 * 0.4f + n3 * 0.3f - 0.13f);
    float sig = prof * hn * sqrtf(hn) * clump * 0.42f * sstep(0.f, 0.2f, tau) * expf(-tau * 0.10f);
    if (sig < 0.001f) continue;
    V3 v = F.fbPos - p;
    V3 Li = V3(0.030f, 0.048f, 0.082f) + FIRE_COL * (F.fbI / (dot(v, v) + 22500.f) * 0.34f) + BOLT_COL * (F.lI * 0.3f);
    float cth = dot(d, norm(v));
    Li *= 0.8f + 1.1f * powf(sat(0.5f + 0.5f * cth), 5.f);
    float al = 1 - expf(-sig * ds);
    L += Li * (0.8f * T * al);
    T *= 1 - al;
    if (tIn > 1e8f) tIn = t;
  }
}
DEV bool circleHit(float ox, float oz, float dx, float dz, float R, float& a, float& b) {
  float A = dx * dx + dz * dz, B = ox * dx + oz * dz, C = ox * ox + oz * oz - R * R;
  float disc = B * B - A * C;
  if (disc <= 0 || A < 1e-9f) return false;
  float s = sqrtf(disc);
  a = (-B - s) / A; b = (-B + s) / A;
  return true;
}
DEV Seg marchSpray(V3 o, V3 d, float tmax, float jit, float ts) {
  Seg out = emptySeg();
  float tau = ts - scene::T_IMPACT;
  if (tau <= 0) return out;
  V3 I = scene::impactPos();
  float R = F.shockR, w = 5.f + R * 0.02f;
  float Hs = 3.f + 17.f * sqrtf(70.f / fmaxf(R, 70.f));
  // the slab the wall lives in
  float ya = (-4 - o.y) / (fabsf(d.y) < 1e-5f ? 1e-5f : d.y), yb = (Hs * 1.7f - o.y) / (fabsf(d.y) < 1e-5f ? 1e-5f : d.y);
  float s0 = fmaxf(0.f, fminf(ya, yb)), s1 = fminf(tmax, fmaxf(ya, yb));
  float oa, ob;
  if (s1 > s0 && circleHit(o.x - I.x, o.z - I.z, d.x, d.z, R + 1.8f * w, oa, ob)) {
    float a = fmaxf(s0, oa), b = fminf(s1, ob);
    float ia, ib;
    if (R > 4 * w && circleHit(o.x - I.x, o.z - I.z, d.x, d.z, R - 4 * w, ia, ib)) {
      ringSegment(o, d, a, fminf(b, ia), jit, 26, tau, out.L, out.T, out.tIn);
      ringSegment(o, d, fmaxf(a, ib), b, jit, 26, tau, out.L, out.T, out.tIn);
    } else
      ringSegment(o, d, a, b, jit, 44, tau, out.L, out.T, out.tIn);
  }
  return out;
}

// spray thrown up where the ring strikes the lighthouse rocks
DEV Seg marchBurst(V3 o, V3 d, float tmax, float jit, float ts) {
  Seg out = emptySeg();
  float v = ts - F.lhHit;
  if (v <= 0 || v > 3.4f) return out;
  V3 lh = scene::lighthousePos();
  V3 dir = scene::impactPos() - lh; dir.y = 0; dir = norm(dir);
  V3 tg(-dir.z, 0, dir.x);
  V3 c = lh + dir * 29.f;
  float H = fmaxf(2.f, 40.f * v * 2.3f * expf(-v * 1.15f));
  float rx = 11 + 8 * v;
  V3 oc = o - (c + V3(0, H * 0.4f, 0));
  float B = dot(oc, d), rad = fmaxf(rx * 2.6f, H * 1.2f);
  float disc = B * B - dot(oc, oc) + rad * rad;
  if (disc <= 0) return out;
  float a = fmaxf(0.f, -B - sqrtf(disc)), b = fminf(tmax, -B + sqrtf(disc));
  if (b <= a) return out;
  float ds = (b - a) / 44;
  for (int i = 0; i < 44 && out.T > 0.02f; i++) {
    float t = a + ds * (i + jit);
    V3 p = o + d * t, q = p - c;
    if (p.y < -2) continue;
    float e = len(V3(dot(q, tg) / (rx * 2.1f), fmaxf(p.y, 0.f) / H, dot(q, dir) / rx));
    if (e > 1.8f) continue;
    float n = t3(F.noiseDetail, (p + V3(0, -v * 14, 0)) * (1.f / 23.f)).x * 0.65f + t3(F.noiseDetail, p * (1.f / 6.5f)).y * 0.45f;
    e += (n - 0.55f) * 1.9f;
    float sig = sstep(1.05f, 0.4f, e) * 0.20f * expf(-v * 0.75f) * sstep(0.f, 0.12f, v);
    if (sig < 0.001f) continue;
    V3 f = F.fbPos - p, m = F.lampPos - p;
    V3 Li = V3(0.030f, 0.048f, 0.082f) + FIRE_COL * (F.fbI / (dot(f, f) + 22500.f) * 0.45f) + LAMP_COL * (60.f / (dot(m, m) + 100.f));
    float al = 1 - expf(-sig * ds);
    out.L += Li * (0.8f * out.T * al);
    out.T *= 1 - al;
    if (out.tIn > 1e8f) out.tIn = t;
  }
  return out;
}

// ---------------------------------------------------------------- haze
// integral of 1/(dist to light)^2 along the ray: the halo a point light makes in mist
DEV float lineGlow(V3 o, V3 d, float tmax, V3 lp, float soft) {
  V3 v = lp - o;
  float t0 = dot(v, d);
  float h = sqrtf(fmaxf(dot(v, v) - t0 * t0, 0.f) + soft * soft);
  return (atanf((tmax - t0) / h) - atanf(-t0 / h)) / h;
}
DEV V3 lampBeam(V3 o, V3 d, float tmax, float jit) {
  V3 lp = F.lampPos;
  V3 v = lp - o;
  float D = dot(v, d);
  float h = fmaxf(len(o + d * D - lp), 2.5f);
  float th0 = atanf((0 - D) / h), th1 = atanf((fminf(tmax, D + 650.f) - D) / h);
  if (th1 <= th0) return V3(0);
  const int N = 34;
  float sum0 = 0, sum1 = 0;
  for (int i = 0; i < N; i++) {
    float th = th0 + (th1 - th0) * (i + jit) / N;
    float tt = D + h * tanf(th);
    V3 p = o + d * tt, w = p - lp;
    float dist = len(w);
    if (dist < 3.5f) continue;
    float c0 = dot(w, F.lampD0) / dist, c1 = dot(w, F.lampD1) / dist;
    float k0 = sstep(0.9955f, 0.9997f, c0), k1 = sstep(0.9955f, 0.9997f, c1);
    if (k0 + k1 <= 0) continue;
    float mist = 0.35f + 1.3f * t3(F.noiseDetail, (p + V3(F.t * 5, F.t * 9, -F.t * 8)) * (1.f / 46.f)).w;
    float fall = expf(-dist / 280.f) * mist;
    sum0 += k0 * fall; sum1 += k1 * fall;
  }
  float scale = (th1 - th0) / h / N;
  auto ph = [&](V3 b) { float c = -dot(b, d); return 0.25f + hg(c, 0.6f) * 4 * PI * 0.45f; };
  return LAMP_COL * ((sum0 * ph(F.lampD0) + sum1 * ph(F.lampD1)) * scale * 3.6f);
}
