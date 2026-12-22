// Shallow water on a 256x256 grid: finite volumes, HLL fluxes, hydrostatic reconstruction
// (stays at rest over uneven ground, handles wet/dry fronts). Standing walls raise the bed, so
// water flows around buildings until it breaks them.
#pragma once
#include "world.h"

static float Wh[NCELL], Whu[NCELL], Whv[NCELL];
static float Wob[NCELL];  // obstacle height from standing walls
static float Wzb[NCELL];  // effective bed
static float Wfoam[NCELL];
static float Wdh[NCELL], Wdu[NCELL], Wdv[NCELL];
static float Wu[NCELL], Wv[NCELL];
static bool waterActive = false;
static bool obstaclesDirty = true;
static float waterQuiet = 0;
static float maxWave = 8.f;

struct Tsunami {
  bool active;
  float t, cx, width, amp;
  float z0;  // seaward line the bore is pushed in from
};
static Tsunami tsu = {false, 0, 0, 0, 0, 160};

constexpr float HDRY = 0.01f;

static void waterReset() {
  for (int i = 0; i < NCELL; i++) {
    Wh[i] = fmaxf_(0.f, SEA - terr[i]);
    Whu[i] = Whv[i] = Wfoam[i] = Wu[i] = Wv[i] = 0;
  }
  waterActive = false;
  tsu.active = false;
  waterQuiet = 0;
}

static void waterWake() {
  if (!waterActive) {
    waterActive = true;
    obstaclesDirty = true;
    for (int i = 0; i < NCELL; i++) {
      Wh[i] = fmaxf_(0.f, SEA - terr[i]);
      Whu[i] = Whv[i] = Wfoam[i] = Wu[i] = Wv[i] = 0;
    }
  }
  waterQuiet = 0;
}

static void buildObstacles() {
  __builtin_memset(Wob, 0, sizeof(Wob));
  for (int i = 0; i < nPieces; i++) {
    const Piece& p = P[i];
    if (p.state != S_STATIC || !(p.flags & F_WALL) || p.level > 1) continue;
    int x0 = cellX(p.c.x - p.ext.x - 0.35f), x1 = cellX(p.c.x + p.ext.x + 0.35f);
    int z0 = cellZ(p.c.z - p.ext.z - 0.35f), z1 = cellZ(p.c.z + p.ext.z + 0.35f);
    // keep thin walls one cell thick so streets stay open
    if (p.ext.x < p.ext.z) x0 = x1 = cellX(p.c.x);
    else z0 = z1 = cellZ(p.c.z);
    float top = p.c.y + p.ext.y;
    for (int z = z0; z <= z1; z++)
      for (int x = x0; x <= x1; x++) {
        int c = z * GRID + x;
        float h = top - terr[c];
        if (h > Wob[c]) Wob[c] = fminf_(h, 14.f);
      }
  }
  obstaclesDirty = false;
}

struct Flux {
  float h, n, t;
};
INL Flux hll(float hL, float uL, float vL, float hR, float uR, float vR, float& smax) {
  if (hL <= 0.f && hR <= 0.f) return Flux{0, 0, 0};
  float cL = fsqrt(GRAV * hL), cR = fsqrt(GRAV * hR);
  float sL = fminf_(uL - cL, uR - cR), sR = fmaxf_(uL + cL, uR + cR);
  if (hL <= 0.f) sL = uR - 2.f * cR;
  if (hR <= 0.f) sR = uL + 2.f * cL;
  float a = fmaxf_(fabsf_(sL), fabsf_(sR));
  if (a > smax) smax = a;
  float qL = hL * uL, qR = hR * uR;
  float fL = qL * uL + 0.5f * GRAV * hL * hL, fR = qR * uR + 0.5f * GRAV * hR * hR;
  Flux F;
  if (sL >= 0.f) {
    F.h = qL;
    F.n = fL;
  } else if (sR <= 0.f) {
    F.h = qR;
    F.n = fR;
  } else {
    float inv = 1.f / (sR - sL);
    F.h = (sR * qL - sL * qR + sL * sR * (hR - hL)) * inv;
    F.n = (sR * fL - sL * fR + sL * sR * (qR - qL)) * inv;
  }
  F.t = F.h * (F.h > 0.f ? vL : vR);
  return F;
}

INL void interfaceFlux(int L, int R, float* un, float* ut, float* dn, float* dt_, float lam, float& smax) {
  float hL = Wh[L], hR = Wh[R];
  if (hL < HDRY && hR < HDRY) return;
  float zL = Wzb[L], zR = Wzb[R];
  float zs = fmaxf_(zL, zR);
  float hLs = fmaxf_(0.f, hL + zL - zs), hRs = fmaxf_(0.f, hR + zR - zs);
  Flux F = hll(hLs, un[L], ut[L], hRs, un[R], ut[R], smax);
  float corrL = 0.5f * GRAV * (hL * hL - hLs * hLs);
  float corrR = 0.5f * GRAV * (hR * hR - hRs * hRs);
  Wdh[L] -= lam * F.h;
  dn[L] -= lam * (F.n + corrL);
  dt_[L] -= lam * F.t;
  Wdh[R] += lam * F.h;
  dn[R] += lam * (F.n + corrR);
  dt_[R] += lam * F.t;
}

static float waterSmax = 12.f;

static void waterSubstep(float dt) {
  float lam = dt / CELL;
  __builtin_memset(Wdh, 0, sizeof(Wdh));
  __builtin_memset(Wdu, 0, sizeof(Wdu));
  __builtin_memset(Wdv, 0, sizeof(Wdv));
  float smax = 1.f;
  for (int k = 0; k < GRID; k++) {
    int row = k * GRID;
    for (int i = 0; i < GRID - 1; i++) interfaceFlux(row + i, row + i + 1, Wu, Wv, Wdu, Wdv, lam, smax);
  }
  for (int k = 0; k < GRID - 1; k++) {
    int row = k * GRID;
    for (int i = 0; i < GRID; i++) interfaceFlux(row + i, row + i + GRID, Wv, Wu, Wdv, Wdu, lam, smax);
  }
  waterSmax = smax;
  float fric = 0.018f * dt;
  for (int c = 0; c < NCELL; c++) {
    float h = Wh[c] + Wdh[c];
    float hu = Whu[c] + Wdu[c], hv = Whv[c] + Wdv[c];
    if (!(h > 0.f)) h = 0.f;
    float u = 0, v = 0;
    if (h > HDRY) {
      float ih = 1.f / h;
      u = hu * ih;
      v = hv * ih;
      // bottom friction, much stronger in thin sheets
      float damp = 1.f / (1.f + fric * fsqrt(u * u + v * v) / (h * (h < 1.f ? h + 0.15f : 1.f) + 0.05f) * 3.f);
      u *= damp;
      v *= damp;
      float s2 = u * u + v * v;
      if (s2 > 28.f * 28.f) {
        float s = 28.f / fsqrt(s2);
        u *= s;
        v *= s;
      }
      hu = u * h;
      hv = v * h;
    } else {
      hu = hv = 0;
    }
    Wh[c] = h;
    Whu[c] = hu;
    Whv[c] = hv;
    Wu[c] = u;
    Wv[c] = v;
  }
}

static void applyBoundaries(float dt) {
  // soak away on land, absorb waves at the far edges
  float soak = (tsu.active ? 0.02f : 0.11f) * dt;
  for (int k = 0; k < GRID; k++) {
    float z = WZ0 + (k + 0.5f) * CELL;
    for (int i = 0; i < GRID; i++) {
      int c = k * GRID + i;
      int edge = imin(imin(i, GRID - 1 - i), imin(k, GRID - 1 - k));
      float rest = fmaxf_(0.f, SEA - terr[c]);
      int fringe = (k > GRID - 16 && GRID - 1 - k < edge + 1) ? 15 : 7;  // wider beach at the seaward edge
      if (edge < fringe) {
        float r = clampf((fringe - edge) * 0.9f * dt, 0.f, 0.4f);
        Wh[c] += (rest - Wh[c]) * r;
        Whu[c] *= 1.f - r;
        Whv[c] *= 1.f - r;
      } else if (rest <= 0.f && Wh[c] > 0.f && z < 100.f) {
        Wh[c] = fmaxf_(0.f, Wh[c] - soak * (Wh[c] < 0.4f ? 2.5f : 1.f));
      }
    }
  }
}

static void tsunamiSource(float dt) {
  if (!tsu.active) return;
  tsu.t += dt;
  float t = tsu.t;
  // the sea draws back first, then the bore comes in
  float a;
  if (t < 1.1f) a = -0.22f * fsin(PI_F * t / 1.1f);
  else if (t < 2.2f) a = smooth01((t - 1.1f) / 1.1f);
  else if (t < 4.8f) a = 1.f;
  else a = 1.f - smooth01((t - 4.8f) / 1.6f);
  if (t > 6.4f) {
    tsu.active = false;
    return;
  }
  int k0 = cellZ(tsu.z0), k1 = cellZ(tsu.z0 + 18.f);
  for (int k = k0; k <= k1; k++)
    for (int i = 0; i < GRID; i++) {
      float x = WX0 + (i + 0.5f) * CELL;
      float m = smooth01(1.f - (fabsf_(x - tsu.cx) - tsu.width * 0.5f) / 30.f);
      if (m <= 0.f) continue;
      int c = k * GRID + i;
      float depth = fmaxf_(0.f, SEA - Wzb[c]);
      if (depth < 1.f) continue;
      float eta = tsu.amp * a * m;
      float h = fmaxf_(0.f, depth + eta);
      float vel = -eta * fsqrt(GRAV / depth);
      float w = clampf(dt * 14.f, 0.f, 1.f);
      Wh[c] += (h - Wh[c]) * w;
      Whv[c] += (h * vel - Whv[c]) * w;
      Wv[c] = Wh[c] > HDRY ? Whv[c] / Wh[c] : 0.f;
    }
}

static void waterStep(float dt) {
  if (!waterActive) return;
  if (obstaclesDirty) buildObstacles();
  for (int c = 0; c < NCELL; c++) {
    float zb = terr[c] + Wob[c];
    Wzb[c] = zb;
  }
  tsunamiSource(dt);
  int sub = 1 + (int)(dt * (waterSmax * 1.15f) / (0.45f * CELL));
  if (sub > 3) sub = 3;
  float sdt = fminf_(dt / sub, 0.42f * CELL / fmaxf_(waterSmax, 1.f));
  for (int s = 0; s < sub; s++) waterSubstep(sdt);
  applyBoundaries(dt);

  // foam, and notice when everything has calmed down again
  float decay = 1.f - 0.6f * dt;
  float maxSp = 0, land = 0;
  for (int k = 1; k < GRID - 1; k++)
    for (int i = 1; i < GRID - 1; i++) {
      int c = k * GRID + i;
      float h = Wh[c];
      float f = Wfoam[c] * decay;
      if (h > 0.05f) {
        float sp = Wu[c] * Wu[c] + Wv[c] * Wv[c];
        if (sp > maxSp) maxSp = sp;
        // foam where water piles into itself (a breaking front) or stands very steeply
        float conv = -(Wu[c + 1] - Wu[c - 1] + Wv[c + GRID] - Wv[c - GRID]);
        float steep = 0.f;
        if (Wh[c + GRID] > 0.05f && Wh[c - GRID] > 0.05f)
          steep = fabsf_((Wh[c + GRID] + Wzb[c + GRID]) - (Wh[c - GRID] + Wzb[c - GRID])) / (2.f * CELL);
        float gen = fmaxf_(0.f, conv - 1.3f) * 0.45f + (steep < 3.f ? fmaxf_(0.f, steep - 0.38f) * 1.3f : 0.f);
        if (terr[c] > SEA && h < 0.45f && sp > 6.f) gen += 0.25f;
        f = fminf_(1.f, f + gen * dt * 3.f);
        if (terr[c] > SEA + 0.6f && h > land) land = h;
      }
      Wfoam[c] = f;
    }
  if (!tsu.active && maxSp < 0.5f && land < 0.12f) {
    waterQuiet += dt;
    if (waterQuiet > 3.f) {
      for (int c = 0; c < NCELL; c++) Wfoam[c] = 0;
      waterActive = false;
    }
  } else {
    waterQuiet = 0;
  }
}

static WaterSample waterAt(float x, float z) {
  int i = cellX(x), k = cellZ(z);
  int c = k * GRID + i;
  if (!waterActive) {
    float d = SEA - groundAt(x, z);
    return d > 0 ? WaterSample{SEA, d, 0, 0} : WaterSample{-100, 0, 0, 0};
  }
  // beside a standing wall the cell itself is solid: look at the neighbours
  if (Wh[c] < 0.05f && Wob[c] > 0.f) {
    static const int off[4] = {1, -1, GRID, -GRID};
    int best = c;
    for (int n = 0; n < 4; n++) {
      int d = clampi(c + off[n], 0, NCELL - 1);
      if (Wh[d] > Wh[best]) best = d;
    }
    c = best;
  }
  if (Wh[c] < 0.02f) return WaterSample{-100, 0, 0, 0};
  return WaterSample{terr[c] + Wob[c] + Wh[c], Wh[c], Wu[c], Wv[c]};
}

// Moving water loads standing pieces and wakes loose ones.
static void waterDamage(float dt) {
  if (!waterActive) return;
  static int phase = 0;
  phase = (phase + 1) % 3;
  for (int i = phase; i < nPieces; i += 3) {
    Piece& p = P[i];
    if (p.state != S_STATIC) continue;
    float low = p.c.y - p.ext.y;
    if (low > 14.f) continue;
    float best = 0, bu = 0, bv = 0, deep = 0;
    float ox = p.ext.x + CELL, oz = p.ext.z + CELL;
    const float sx[4] = {ox, -ox, 0, 0}, sz[4] = {0, 0, oz, -oz};
    for (int n = 0; n < 4; n++) {
      int c = cellZ(p.c.z + sz[n]) * GRID + cellX(p.c.x + sx[n]);
      float h = Wh[c];
      if (h < 0.15f) continue;
      float surf = terr[c] + Wob[c] + h;
      float d = surf - low;
      if (d <= 0) continue;
      float sp = Wu[c] * Wu[c] + Wv[c] * Wv[c];
      // momentum flux does the breaking; a deep still pool barely loads a wall
      float load = fminf_(d, 4.f) * (sp + 0.5f * fminf_(d, 4.f));
      if (load > best) {
        best = load;
        bu = Wu[c];
        bv = Wv[c];
        deep = d;
      }
    }
    if (deep > p.ext.y) p.wet = 1.f;
    float thresh = 80.f * MATS[p.mat].strength;
    if (best > thresh) {
      p.damage += dt * 3.f * (best / thresh - 0.8f) * rng.r(0.2f, 1.6f);
      if (p.damage >= 1.f) {
        p.damage = 0;
        detachPiece(i, v3(bu * 0.7f, rng.r(0, 2.f), bv * 0.7f), rng.dir() * 1.2f);
      }
    }
  }
  for (int i = phase; i < bodyHigh; i += 3) {
    Body& b = B[i];
    if (!b.alive || b.awake) continue;
    WaterSample ws = waterAt(b.p.x, b.p.z);
    if (ws.depth > 0.3f && ws.surf > b.p.y - 0.4f && ws.u * ws.u + ws.v * ws.v > (b.head >= 0 && MATS[P[b.head].mat].density < 800 ? 3.f : 22.f)) wakeBody(i);
  }
}
