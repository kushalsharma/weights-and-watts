// Ballistic water particles -> density grid, and streak particles drawn straight into the frame.
#pragma once
#include "volumes.cuh"

#define N_SPLASH 4600000

DEV V3 ballistic(V3 p0, V3 v0, float k, float a, float grav = 9.81f) {  // gravity with linear drag
  V3 g(0, -grav, 0);
  V3 vt = g / k;
  return p0 + (v0 - vt) * ((1 - expf(-k * a)) / k) + vt * a;
}

__global__ void splatSplash(float* grid, float tau) {
  uint32_t i = blockIdx.x * blockDim.x + threadIdx.x;
  if (i >= N_SPLASH) return;
  uint32_t h = hashu(i + 12345);
  float r1 = hashf(h), r2 = hashf(h + 1), r3 = hashf(h + 2), r4 = hashf(h + 3), r5 = hashf(h + 4), r6 = hashf(h + 5), r7 = hashf(h + 6);
  float kind = (float)i / N_SPLASH;
  float th = 2 * PI * r1;
  float cx = cosf(th), cz = sinf(th);
  // coherent noise around the circle breaks the sheets into fingers
  float f1 = vnoise(V3(cx * 3.3f + 5, cz * 3.3f, 0.5f)), f2 = vnoise(V3(cx * 9.f, cz * 9.f + 3, 2.5f));
  float finger = sat((f1 * 0.65f + f2 * 0.5f - 0.3f) * 2.0f);
  V3 p0, v0;
  float k, t0, decay, weight = 1, grav = 9.81f;
  if (kind < 0.37f) {  // crown: a thin curtain (angle x launch speed), torn into fingers
    t0 = r2 * r2 * 0.30f;
    float tooth = powf(fabsf(sinf(th * 6.5f + 4.0f * f1)), 5.f);
    float f3 = vnoise(V3(cx * 23.f + 1, cz * 23.f, 4.5f));
    float spd = 42 + 34 * finger + 28 * tooth * (0.15f + 1.5f * f2) + 27 * f3;
    float along = 0.16f + 0.84f * powf(r5, 0.6f);
    float elev = (59 + 22 * (f2 - 0.5f) + 16 * (f3 - 0.5f) + (r4 - 0.5f) * 6) * PI / 180;
    float v = spd * along * (1 + (r6 - 0.5f) * 0.07f);
    float r0 = 14 + 4 * r3 + 24 * t0;
    p0 = V3(cx * r0, 0, cz * r0); v0 = V3(cx * cosf(elev), sinf(elev), cz * cosf(elev)) * v;
    k = 0.22f; decay = 0.11f + 0.09f * sstep(3.0f, 5.0f, tau); grav = 15.5f;
  } else if (kind < 0.73f) {  // central jet
    t0 = 0.22f + r2 * sqrtf(r2) * 2.1f;
    float s = (t0 - 0.22f) / 2.1f;
    float rad = sqrtf(r3);
    float r0 = rad * (19 - 7 * s);
    float lobe = vnoise(V3(cx * 2.5f, t0 * 2.3f, cz * 2.5f));
    float vy = (128 - 68 * s) * (0.5f + 0.5f * sqrtf(r5)) * (1 - 0.35f * rad * rad) * (0.8f + 0.4f * lobe);
    float vr = (1 + 8 * r4 * r4) * (0.4f + 1.2f * lobe);
    p0 = V3(cx * r0, 0, cz * r0); v0 = V3(cx * vr, vy, cz * vr);
    k = 0.17f + 0.14f * r6; decay = 0.11f; grav = 14;
  } else if (kind < 0.91f) {  // base surge
    t0 = r2 * 0.25f;
    float vr = (28 + 88 * powf(r4, 0.6f)) * (0.72f + 0.55f * finger);
    float vy = 1 + 17 * r5 * r5;
    p0 = V3(cx * 14, r3 * 2, cz * 14); v0 = V3(cx * vr, vy, cz * vr);
    k = 0.68f; decay = 0.20f; weight = 0.85f;
  } else {  // lingering steam and mist
    t0 = 0.1f + r2 * 1.6f;
    float vr = 5 + 30 * r4, vy = 6 + 42 * r5 * r5;
    float r0 = 25 * sqrtf(r3);
    p0 = V3(cx * r0, 0, cz * r0); v0 = V3(cx * vr, vy, cz * vr);
    k = 0.95f; decay = 0.07f; weight = 0.7f;
  }
  float a = tau - t0;
  if (a <= 0) return;
  V3 p = ballistic(p0, v0, k, a, grav);
  if (kind >= 0.91f) p.y += a * 5.5f;  // steam keeps rising
  // turbulence, coherent between neighbouring launches
  V3 q(cx * 6 + r5 * 3, v0.y * 0.07f + a * 0.55f, cz * 6 + t0 * 2);
  float amp = fminf(a, 5.f) * 2.6f;
  p += V3(vnoise(q) - 0.5f, vnoise(q + V3(19, 7, 3)) - 0.5f, vnoise(q + V3(5, 31, 11)) - 0.5f) * amp;
  V3 q2 = q * 3.3f;
  p += V3(vnoise(q2) - 0.5f, vnoise(q2 + V3(2, 9, 41)) - 0.5f, vnoise(q2 + V3(23, 1, 5)) - 0.5f) * (amp * 0.45f);
  p += V3(r6 - 0.5f, r7 - 0.5f, hashf(h + 7) - 0.5f) * (0.5f + a * 0.8f);
  if (p.y < 0) return;
  weight *= expf(-a * decay) * sstep(0.f, 0.08f, a);
  V3 I = scene::impactPos();
  float gx = (I.x + p.x - (I.x - 200)) / GVOX - 0.5f, gy = (p.y + 4) / GVOX - 0.5f, gz = (p.z + 200) / GVOX - 0.5f;
  int ix = (int)floorf(gx), iy = (int)floorf(gy), iz = (int)floorf(gz);
  if (ix < 0 || iy < 0 || iz < 0 || ix >= GNX - 1 || iy >= GNY - 1 || iz >= GNZ - 1) return;
  float fx = gx - ix, fy = gy - iy, fz = gz - iz;
  for (int c = 0; c < 8; c++) {
    int dx = c & 1, dy = (c >> 1) & 1, dz = c >> 2;
    float wt = (dx ? fx : 1 - fx) * (dy ? fy : 1 - fy) * (dz ? fz : 1 - fz) * weight;
    atomicAdd(&grid[((size_t)(iz + dz) * GNY + (iy + dy)) * GNX + ix + dx], wt);
  }
}

// transmittance of every (coarse) voxel toward the fireball and toward the sky
__global__ void splashLightKernel(float2* out, int z, float ts) {
  int x = blockIdx.x * blockDim.x + threadIdx.x, y = blockIdx.y * blockDim.y + threadIdx.y;
  const int nx = GNX / 2, ny = GNY / 2;
  if (x >= nx || y >= ny) return;
  V3 gmin = gridMin(), gsz = gridSize();
  V3 p = gmin + V3((x + 0.5f) * 2 * GVOX, (y + 0.5f) * 2 * GVOX, (z + 0.5f) * 2 * GVOX);
  V3 fb = scene::fireballPos(ts);
  V3 v = fb - p;
  float dist = len(v);
  V3 l = v / fmaxf(dist, 1.f);
  auto dens = [&](V3 q) {
    V3 u((q.x - gmin.x) / gsz.x, (q.y - gmin.y) / gsz.y, (q.z - gmin.z) / gsz.z);
    return fminf(tex3D<float>(F.splash, u.x, u.y, u.z), 40.f) * 0.05f;
  };
  float tau = 0;
  float reach = fmaxf(0.f, dist - 12.f);
  for (int i = 0; i < 28; i++) tau += dens(p + l * (reach * (i + 0.5f) / 28)) * (reach / 28);
  float up = 0;
  for (int i = 0; i < 10; i++) up += dens(p + V3(0, 4.f + i * 8.f, 0)) * 8.f;
  out[((size_t)z * ny + y) * nx + x] = make_float2(0.75f * expf(-tau * 0.35f) + 0.25f * expf(-tau * 0.06f), expf(-up * 0.12f));
}

// ---------------------------------------------------------------- streaks
struct Streak { V3 a, b, col; float r; };  // positions at shutter open/close, radius in metres
enum { P_SPARK, P_DEBRIS, P_DROP, P_RAIN, P_BURST, P_BOLT };

DEV bool makeStreak(int type, uint32_t i, Streak& s) {
  uint32_t h = hashu(i * 7u + type * 1000003u);
  float r1 = hashf(h), r2 = hashf(h + 1), r3 = hashf(h + 2), r4 = hashf(h + 3), r5 = hashf(h + 4), r6 = hashf(h + 5);
  float ta = F.t - 0.5f / scene::FPS * 0.55f, tb = F.t + 0.5f / scene::FPS * 0.55f;
  float th = 2 * PI * r1;
  float cz = 2 * r2 - 1, sz = sqrtf(fmaxf(0.f, 1 - cz * cz));
  V3 sph(sz * cosf(th), cz, sz * sinf(th));
  if (type == P_SPARK) {
    float born = r3 * (scene::T_IMPACT - 0.05f);
    float life = 0.35f + 2.0f * r4 * r4;
    float a = F.t - born;
    if (a < 0.02f || a > life) return false;
    V3 p0 = scene::meteorPos(born);
    if (p0.y > scene::CLOUD_BASE - 10) return false;
    p0 += sph * 6.f;
    V3 v0 = scene::meteorDir() * (scene::METEOR_SPEED * (0.1f + 0.55f * r5)) + sph * (10 + 34 * r6);
    s.a = ballistic(p0, v0, 1.5f, fmaxf(0.f, ta - born));
    s.b = ballistic(p0, v0, 1.5f, tb - born);
    float u = a / life;
    s.col = fireColor(1.35f - 1.0f * u) * (1.7f * (1 - u * u));
    s.r = 0.14f + 0.42f * r5 * r5 * r5;
  } else if (type == P_DEBRIS) {
    float born = scene::T_IMPACT + 0.3f * r3 * r3;
    float a = F.t - born, life = 0.7f + 3.4f * r4 * r4;
    if (a < 0 || a > life) return false;
    float up = 0.15f + 0.85f * r2;
    float hor = sqrtf(1 - up * up);
    V3 dir(hor * cosf(th), up, hor * sinf(th));
    V3 p0 = scene::impactPos() + dir * 12.f;
    V3 v0 = dir * (30 + 95 * r5 * r5);
    s.a = ballistic(p0, v0, 0.42f, fmaxf(0.f, ta - born));
    s.b = ballistic(p0, v0, 0.42f, tb - born);
    if (s.b.y < 0) return false;
    float u = a / life;
    s.col = fireColor(1.4f - 1.15f * u) * (1.0f * (1 - u));
    s.r = 0.09f + 0.75f * r6 * r6 * r6 * r6 * r6;
  } else if (type == P_DROP) {
    float born = scene::T_IMPACT + 1.4f * r3 * r3;
    float a = F.t - born;
    if (a < 0 || a > 6.5f) return false;
    float up = 0.45f + 0.55f * r2;
    float hor = sqrtf(1 - up * up);
    V3 dir(hor * cosf(th), up, hor * sinf(th));
    V3 p0 = scene::impactPos() + V3(dir.x, 0, dir.z) * 20.f;
    V3 v0 = dir * (28 + 92 * r5);
    float k = 0.14f + 0.2f * r4;
    s.a = ballistic(p0, v0, k, fmaxf(0.f, ta - born));
    s.b = ballistic(p0, v0, k, tb - born);
    if (s.b.y < 0) return false;
    V3 v = F.fbPos - s.b;
    s.col = (FIRE_COL * (F.fbI / (dot(v, v) + 9000.f) * 0.022f) + V3(0.05f, 0.08f, 0.13f)) * (0.55f * (1 - 0.85f * sstep(2.0f, 4.5f, a)));
    s.r = 0.09f + 0.30f * r6 * r6 * r6;
  } else if (type == P_RAIN) {
    V3 box(70, 34, 90);
    V3 vel(3.2f, -19.f - 5 * r4, -3.0f);
    V3 cam = F.camMid.pos;
    V3 lo = cam + F.camMid.fwd * 36.f - box * 0.5f;
    V3 p = V3(r1 * box.x, r2 * box.y, r3 * box.z) + vel * F.t;
    p = V3(lo.x + fractf((p.x - lo.x) / box.x) * box.x, lo.y + fractf((p.y - lo.y) / box.y) * box.y, lo.z + fractf((p.z - lo.z) / box.z) * box.z);
    if (p.y < 0.2f || dot(p - cam, F.camMid.fwd) < 3.f) return false;
    s.a = p - vel * (0.5f / scene::FPS); s.b = p;
    V3 col(0.020f, 0.030f, 0.048f);
    if (F.mIs > 0) { V3 v = F.mpos - p; col += METEOR_COL * (F.mIs / (dot(v, v) + 1600.f) * 0.085f); }
    V3 f = F.fbPos - p; col += FIRE_COL * (F.fbI / (dot(f, f) + 9000.f) * 0.05f);
    col += BOLT_COL * (F.lI * 0.20f);
    V3 w = p - F.lampPos; float dl = len(w);
    float c = fmaxf(dot(w, F.lampD0), dot(w, F.lampD1)) / dl;
    col += LAMP_COL * (sstep(0.994f, 0.9996f, c) * 12.f / (1 + dl * 0.05f));
    s.col = col * 0.55f;
    s.r = 0.011f;
  } else if (type == P_BURST) {
    float born = F.lhHit + 0.5f * r3;
    float a = F.t - born, life = 1.4f + 1.4f * r6;
    if (a < 0 || a > life) return false;
    V3 lh = scene::lighthousePos();
    V3 dir = scene::impactPos() - lh; dir.y = 0; dir = norm(dir);
    V3 tg(-dir.z, 0, dir.x);
    V3 p0 = lh + dir * (25.f + 6 * r6) + tg * ((r1 - 0.5f) * 40.f);
    V3 v0 = V3(0, 18 + 34 * r2, 0) + dir * (-14.f + 16 * r4) + tg * ((r5 - 0.5f) * 20);
    s.a = ballistic(p0, v0, 0.35f, fmaxf(0.f, ta - born));
    s.b = ballistic(p0, v0, 0.35f, tb - born);
    if (s.b.y < 0) return false;
    V3 v = F.fbPos - s.b, m = F.lampPos - s.b;
    s.col = (V3(0.06f, 0.09f, 0.14f) + FIRE_COL * (F.fbI / (dot(v, v) + 22500.f) * 0.2f) + LAMP_COL * (40.f / (dot(m, m) + 100.f))) * (0.8f * sat(1.3f * (1 - a / life)));
    s.r = 0.05f + 0.20f * r6 * r6 * r6;
  } else {  // forked lightning, three events
    int ev = i / 1400, k = i % 1400;
    if (ev >= scene::N_LIGHTNING) return false;
    scene::Lightning L = scene::lightningEvent(ev);
    float e = scene::lightningEnv(F.t - L.t);
    if (e < 0.03f) return false;
    V3 top = V3(L.p.x, scene::CLOUD_BASE + 70, L.p.z), bot(L.p.x + 130 * (ev == 1 ? -1.f : 1.f), 0, L.p.z - 60);
    float u0, u1, amp = 1, wid = 1;
    V3 off(0);
    int br = 0;
    if (k < 700) { u0 = k / 700.f; u1 = (k + 1) / 700.f; }
    else {
      br = 1 + (k - 700) / 100;
      int j = (k - 700) % 100;
      float start = 0.12f + 0.65f * hashf(ev * 91 + br);
      u0 = start + j / 100.f * 0.22f; u1 = start + (j + 1) / 100.f * 0.22f;
      amp = 0.35f * (1 - j / 110.f); wid = 0.55f;
    }
    auto path = [&](float u) {
      V3 p = mix(top, bot, u);
      float a = 75, f = 7;
      for (int o = 0; o < 5; o++, a *= 0.5f, f *= 2.3f) {  // piecewise linear, so it kinks
        float x = u * f; int k0 = (int)x; float fr = x - k0;
        auto knot = [&](int k, int ch) { return hashf(hash3i(k, ev * 13 + ch, o)) - 0.5f; };
        p.x += mixf(knot(k0, 1), knot(k0 + 1, 1), fr) * 1.5f * a;
        p.y += mixf(knot(k0, 5), knot(k0 + 1, 5), fr) * a * 0.5f;
      }
      return p;
    };
    s.a = path(u0); s.b = path(u1);
    if (br) {
      float start = 0.12f + 0.65f * hashf(ev * 91 + br);
      float w0 = u0 - start, w1 = u1 - start;
      float dir = hashf(ev * 17 + br) > 0.5f ? 1.f : -1.f;
      V3 base = path(start);
      auto kink = [&](float x, int ch) {
        int k0 = (int)x; float fr = x - k0;
        return mixf(hashf(hash3i(k0, br * 7 + ch, ev)), hashf(hash3i(k0 + 1, br * 7 + ch, ev)), fr) - 0.5f;
      };
      auto branch = [&](float w) {
        return base + V3(dir * w * 620 + kink(w * 55, 1) * 34 + kink(w * 150, 2) * 13, -w * 480 + kink(w * 70, 3) * 30 + kink(w * 190, 4) * 11, 0);
      };
      s.a = branch(w0); s.b = branch(w1);
    }
    if (s.a.y < 0 || s.b.y < 0) return false;
    s.col = BOLT_COL * (e * L.power * 14.f * amp * sstep(0.f, 0.12f, (scene::CLOUD_BASE + 75 - s.a.y) / 200.f));
    s.r = 1.5f * wid;
  }
  return true;
}

DEV bool project(const scene::Cam& c, V3 p, float& x, float& y, float& z) {
  V3 q = p - c.pos;
  z = dot(q, c.fwd);
  if (z < 1.5f) return false;
  float aspect = (float)F.W / F.H;
  x = (dot(q, c.right) / (z * c.th * aspect) + 1) * 0.5f * F.W - 0.5f;
  y = (1 - dot(q, c.up) / (z * c.th)) * 0.5f * F.H - 0.5f;
  return true;
}

__global__ void drawStreaks(float* fb, const float* depth, int type, int count) {
  int i = blockIdx.x * blockDim.x + threadIdx.x;
  if (i >= count) return;
  Streak s;
  if (!makeStreak(type, i, s)) return;
  float x0, y0, z0, x1, y1, z1;
  if (!project(F.camA, s.a, x0, y0, z0) || !project(F.camB, s.b, x1, y1, z1)) return;
  float rpx = s.r / (0.5f * (z0 + z1) * F.camMid.th) * 0.5f * F.H;
  float sig = fmaxf(rpx, 0.65f);
  float dx = x1 - x0, dy = y1 - y0, L = sqrtf(dx * dx + dy * dy);
  if (L > 260) return;
  float alpha = fminf(1.f, (rpx / sig) * (rpx / sig)) * (3.14f * sig) / (3.14f * sig + 1.3f * L);
  if (alpha < 0.002f || lum(s.col) * alpha < 0.0006f) return;
  float ext = fminf(sig * 2.2f, 7.f);
  int bx0 = max(0, (int)floorf(fminf(x0, x1) - ext)), bx1 = min(F.W - 1, (int)ceilf(fmaxf(x0, x1) + ext));
  int by0 = max(0, (int)floorf(fminf(y0, y1) - ext)), by1 = min(F.H - 1, (int)ceilf(fmaxf(y0, y1) + ext));
  float dist = len(0.5f * (s.a + s.b) - F.camMid.pos);
  float il2 = 1 / fmaxf(L * L, 1e-4f);
  for (int y = by0; y <= by1; y++)
    for (int x = bx0; x <= bx1; x++) {
      if (dist > depth[y * F.W + x] * 1.002f + 1) continue;
      float u = sat(((x - x0) * dx + (y - y0) * dy) * il2);
      float ex = x - x0 - dx * u, ey = y - y0 - dy * u;
      float c = expf(-(ex * ex + ey * ey) / (sig * sig)) * alpha;
      if (c < 0.003f) continue;
      float* o = fb + (size_t)(y * F.W + x) * 3;
      atomicAdd(o, s.col.x * c); atomicAdd(o + 1, s.col.y * c); atomicAdd(o + 2, s.col.z * c);
    }
}
