// Fire, meteors, blasts, earthquakes and tornadoes.
#pragma once
#include "physics.h"
#include "structure.h"
#include "water.h"

// ---------------- fire ----------------
static int burnList[MAXBURN];
static int nBurn = 0;
static float fireClock = 0;

static bool underWater(const Piece& p) {
  WaterSample w = waterAt(p.c.x, p.c.z);
  return w.depth > 0.1f && w.surf > p.c.y - p.ext.y + 0.2f;
}

static void ignite(int i) {
  Piece& p = P[i];
  if (p.state == S_GONE || p.burn > 0 || p.charr > 0.85f || nBurn >= MAXBURN) return;
  if (MATS[p.mat].flam <= 0.01f || underWater(p)) return;
  p.burn = 0.001f;
  burnList[nBurn++] = i;
  emit(E_IGNITE, p.c, len(p.he), p.mat);
}

struct Blast {
  bool active;
  Vec3 p;
  float front, rmax, power;
};
static Blast blasts[12];

static void addBlast(Vec3 p, float power, float rmax) {
  for (auto& b : blasts)
    if (!b.active) {
      b = Blast{true, p, 0.f, rmax, power};
      return;
    }
}

static void updateFire(float dt) {
  fireClock += dt;
  if (fireClock < 0.25f) return;
  float step = fireClock;
  fireClock = 0;
  int n = nBurn;
  for (int k = n - 1; k >= 0; k--) {
    int i = burnList[k];
    Piece& p = P[i];
    bool out = p.state == S_GONE;
    if (!out && underWater(p)) {
      emit(E_STEAM, p.c, len(p.he), p.mat);
      p.wet = 1;
      out = true;
    }
    if (!out) {
      const MatProps& m = MATS[p.mat];
      p.burn += step;
      p.charr = fminf_(1.f, p.charr + step * 0.075f);
      float life = 7.f + 9.f * fminf_(m.flam, 1.3f) + (float)(i % 7);
      if (p.mat == M_TANK && p.burn > 1.6f) {
        Vec3 at = p.c;
        removePiece(i);
        emit(E_BLAST_TANK, at, 1.f, M_TANK);
        addBlast(at, 0.55f, 24.f);
        out = true;
      } else {
        if (p.state == S_STATIC) {
          p.damage += step * 0.052f / m.strength * rng.r(0.3f, 1.6f);
          if (p.damage >= 1.f) {
            p.damage = 0;
            detachPiece(i, v3(rng.r(-1.5f, 1.5f), rng.r(-1, 1), rng.r(-1.5f, 1.5f)), rng.dir());
            if (p.state == S_GONE) out = true;
          }
        }
        // spread to what touches this piece, then to whatever is nearby
        if (p.state == S_STATIC && p.nbCount > 0) {
          int j = NB[p.nbStart + (int)(rng.f() * p.nbCount) % p.nbCount];
          if (rng.f() < 0.13f * MATS[P[j].mat].flam * (P[j].c.y > p.c.y ? 1.8f : 1.f)) ignite(j);
        }
        if (rng.f() < 0.045f) {
          // embers: jump a gap to something close by
          Vec3 q = p.c + v3(rng.r(-5, 5), rng.r(-2, 4), rng.r(-5, 5));
          int found = -1;
          auto take = [&](int j) {
            if (found < 0 && j != i && P[j].state != S_GONE && rng.f() < 0.35f * MATS[P[j].mat].flam) found = j;
          };
          if (rng.f() < 0.5f) dynQuery(q, v3(1, 1, 1), take);
          else gridQuery(gStatic, q, v3(1, 1, 1), take);
          if (found >= 0) ignite(found);
        }
        if (p.burn > life) {
          p.charr = 1;
          out = true;
        }
      }
    }
    if (out) {
      P[i].burn = 0;
      burnList[k] = burnList[--nBurn];
    }
  }
}

// ---------------- meteor ----------------
struct Meteor {
  bool active;
  Vec3 from, to, pos;
  float t, T, power;
};
static Meteor meteors[4];

static void carveCrater(Vec3 at, float R, float depth) {
  int x0 = cellX(at.x - R * 1.8f), x1 = cellX(at.x + R * 1.8f);
  int z0 = cellZ(at.z - R * 1.8f), z1 = cellZ(at.z + R * 1.8f);
  for (int k = z0; k <= z1; k++)
    for (int i = x0; i <= x1; i++) {
      float dx = WX0 + (i + 0.5f) * CELL - at.x, dz = WZ0 + (k + 0.5f) * CELL - at.z;
      float r = fsqrt(dx * dx + dz * dz) / R;
      int c = k * GRID + i;
      float d = 0;
      if (r < 1.f) d = -depth * (1.f - r * r) + depth * 0.22f * r * r * r;
      else if (r < 1.7f) d = depth * 0.22f * (1.f - smooth01((r - 1.f) / 0.7f));
      if (d != 0) d *= 1.f + (rng.f() - 0.5f) * 0.35f;
      terr[c] = fmaxf_(terr[c] + d, -22.f);
    }
  terrainVersion++;
  obstaclesDirty = true;
}

static void blastStep(Blast& bl, float dt) {
  float r0 = bl.front;
  bl.front += (130.f - 60.f * fminf_(1.f, bl.front / bl.rmax)) * dt;
  float r1 = fminf_(bl.front, bl.rmax);
  float pw = bl.power;
  float core = bl.rmax * 0.30f;
  Vec3 at = bl.p;

  for (int i = 0; i < nPieces; i++) {
    Piece& p = P[i];
    if (p.state != S_STATIC) continue;
    Vec3 d = p.c - at;
    float dist = len(d);
    if (dist <= r0 || dist > r1) continue;
    float fall = 1.f - dist / bl.rmax;
    Vec3 dir = d * (1.f / fmaxf_(dist, 0.5f));
    if (dist < core * 1.5f && rng.f() < 0.55f * MATS[p.mat].flam + 0.06f) ignite(i);
    if (dist < core) {
      Vec3 vel = dir * (20.f + 30.f * (1.f - dist / core)) * fsqrt(pw) + v3(0, rng.r(6, 20), 0) + rng.dir() * 6.f;
      if (dist < core * 0.45f && rng.f() < 0.45f) {
        emit(E_DETACH, p.c, len(p.he), p.mat, vel.x, vel.z);
        removePiece(i);
        continue;
      }
      detachPiece(i, vel, rng.dir() * rng.r(1, 6));
    } else {
      float prob = fall * fall * 1.5f * pw / MATS[p.mat].strength;
      if (rng.f() < prob) {
        Vec3 vel = dir * (26.f * fall + 3.f) + v3(0, rng.r(1, 8) * fall, 0);
        detachPiece(i, vel, rng.dir() * rng.r(0.5f, 3));
      } else {
        p.damage += fall * fall * 0.7f * pw;
        if (p.damage >= 1.f) {
          p.damage = 0;
          detachPiece(i, dir * 5.f, rng.dir());
        }
      }
    }
  }
  for (int i = 0; i < bodyHigh; i++) {
    Body& b = B[i];
    if (!b.alive) continue;
    Vec3 d = b.p - at;
    float dist = len(d);
    if (dist <= r0 || dist > r1) continue;
    float fall = 1.f - dist / bl.rmax;
    float light = clampf(9000.f / (b.mass + 3000.f), 0.35f, 1.6f);
    Vec3 dir = d * (1.f / fmaxf_(dist, 0.5f));
    wakeBody(i);
    b.age = 0;
    b.v += (dir * 30.f * fall * fall + v3(0, 14.f * fall * fall, 0)) * (pw * light);
    b.w += rng.dir() * (4.f * fall);
    if (dist < core && rng.f() < 0.3f && b.head >= 0) ignite(b.head);
  }
  if (bl.front >= bl.rmax) bl.active = false;
}

// Anything the falling rock touches on the way down is torn off.
static void meteorPlough(const Meteor& m) {
  float r = 2.f + 2.4f * m.power;
  Vec3 dir = normalize(m.to - m.from);
  for (int i = 0; i < nPieces; i++) {
    Piece& p = P[i];
    if (p.state != S_STATIC) continue;
    Vec3 d = p.c - m.pos;
    if (len2(d) > (r + 1.5f) * (r + 1.5f)) continue;
    detachPiece(i, dir * rng.r(14, 30) + normalize(d) * rng.r(8, 22), rng.dir() * 4.f);
    ignite(i);
  }
}

static void meteorImpact(const Meteor& m) {
  Vec3 at = m.to;
  float p = m.power;
  float R = 5.f + 7.f * p;
  float ground = groundAt(at.x, at.z);
  bool sea = ground < SEA - 0.8f;
  emit(E_METEOR, v3(at.x, fmaxf_(at.y, sea ? SEA : ground), at.z), p, sea ? 1 : 0);
  if (!sea) carveCrater(at, R, 2.2f + 2.6f * p);
  addBlast(at, p, 24.f + 34.f * p);
  wakeAround(at, R * 3.f);

  bool nearSea = at.z > 68.f || at.z + R * 2.f > 80.f;
  if (sea || nearSea || waterActive) {
    waterWake();
    float Rw = R * 1.6f;
    int x0 = cellX(at.x - Rw * 2), x1 = cellX(at.x + Rw * 2), z0 = cellZ(at.z - Rw * 2), z1 = cellZ(at.z + Rw * 2);
    for (int k = z0; k <= z1; k++)
      for (int i = x0; i <= x1; i++) {
        float dx = WX0 + (i + 0.5f) * CELL - at.x, dz = WZ0 + (k + 0.5f) * CELL - at.z;
        float r = fsqrt(dx * dx + dz * dz);
        int c = k * GRID + i;
        if (r > Rw * 2 || Wh[c] < 0.3f) continue;
        float q = r / Rw;
        float dh = q < 0.75f ? -fminf_(Wh[c] * 0.85f, 7.f * p * (1.f - q / 0.75f) + 1.f)
                             : (q < 1.6f ? 6.5f * p * fsin(PI_F * (q - 0.75f) / 0.85f) : 0.f);
        Wh[c] = fmaxf_(0.f, Wh[c] + dh);
        float sp = q < 2.f && r > 0.5f ? 9.f * p * fsin(PI_F * q / 2.f) / r : 0.f;
        Whu[c] += dx * sp * Wh[c];
        Whv[c] += dz * sp * Wh[c];
        if (Wh[c] > HDRY) {
          Wu[c] = Whu[c] / Wh[c];
          Wv[c] = Whv[c] / Wh[c];
        }
        Wfoam[c] = fminf_(1.f, Wfoam[c] + (q < 1.6f ? 0.8f : 0.f));
      }
  }
}

// ---------------- earthquake ----------------
struct Quake {
  bool active;
  float x, z, t, dur, power;
};
static Quake quake = {false, 0, 0, 0, 0, 0};

static float quakeEnv(float t) {
  if (t < 0) return 0;
  return smooth01(t / 1.4f) * (1.f - smooth01((t - (quake.dur - 3.5f)) / 3.5f));
}
static float quakeIntensity(float x, float z, float t) {
  float dx = x - quake.x, dz = z - quake.z;
  float d = fsqrt(dx * dx + dz * dz);
  float q = d / 95.f;
  return quake.power * quakeEnv(t - d / 130.f) / (1.f + q * q);
}

static void quakeStep(float dt) {
  if (!quake.active) return;
  quake.t += dt;
  if (quake.t > quake.dur + 2.f) {
    quake.active = false;
    return;
  }
  for (int b = 0; b < nBuildings; b++) {
    Building& bd = BLD[b];
    float I = quakeIntensity(bd.cx, bd.cz, quake.t);
    if (I < 0.03f) continue;
    float res = bd.resonance;
    float base = dt * I * I * res;
    for (int i = bd.start; i < bd.start + bd.count; i++) {
      Piece& p = P[i];
      if (p.state != S_STATIC) continue;
      float rate = 0.011f + 0.0016f * fminf_((float)p.level, 14.f);
      if (p.level == 0 && (p.flags & F_VSUPPORT)) rate = 0.032f * res;
      if (isGlass(p.mat)) rate = 0.09f;
      if (rng.f() < base * rate / MATS[p.mat].strength * 1.5f) {
        float ph = quake.t * 9.f + bd.cx;
        Vec3 vel = v3(fsin(ph) * 3.f * I + rng.r(-1, 1), rng.r(-0.5f, 0.5f), fcos(ph * 0.83f) * 3.f * I + rng.r(-1, 1));
        detachPiece(i, vel, rng.dir() * 0.8f);
      }
    }
  }
  // jolt the loose stuff
  for (int i = 0; i < bodyHigh; i++) {
    Body& b = B[i];
    if (!b.alive || rng.f() > dt * 5.f) continue;
    float I = quakeIntensity(b.p.x, b.p.z, quake.t);
    if (I < 0.15f) continue;
    if (b.p.y - b.radius > groundAt(b.p.x, b.p.z) + 2.f) continue;
    wakeBody(i);
    b.v += v3(rng.r(-2.2f, 2.2f), rng.r(0.2f, 2.0f), rng.r(-2.2f, 2.2f)) * I;
    b.w += rng.dir() * (0.7f * I);
  }
}

// ---------------- tornado ----------------
struct Tornado {
  bool active;
  float x, z, vx, vz, t, dur, power;
};
static Tornado tornados[3];

static void tornadoStep(Tornado& tw, float dt) {
  if (!tw.active) return;
  tw.t += dt;
  if (tw.t > tw.dur) {
    tw.active = false;
    return;
  }
  // wander, and stay over the city
  tw.vx += (rng.f() - 0.5f) * 14.f * dt - (tw.x > 110 ? 2.f : (tw.x < -110 ? -2.f : 0.f)) * dt;
  tw.vz += (rng.f() - 0.5f) * 14.f * dt - (tw.z > 100 ? 2.f : (tw.z < -110 ? -2.f : 0.f)) * dt;
  float sp = fsqrt(tw.vx * tw.vx + tw.vz * tw.vz);
  if (sp > 7.f) {
    tw.vx *= 7.f / sp;
    tw.vz *= 7.f / sp;
  }
  tw.x += tw.vx * dt;
  tw.z += tw.vz * dt;

  float env = smooth01(tw.t / 2.5f) * (1.f - smooth01((tw.t - (tw.dur - 4.f)) / 4.f));
  float R = 30.f * tw.power, Rc = 8.f * tw.power, Vm = 36.f * fsqrt(tw.power) * env;
  if (Vm < 1.f) return;

  for (int i = 0; i < nPieces; i++) {
    Piece& p = P[i];
    if (p.state != S_STATIC) continue;
    float dx = p.c.x - tw.x, dz = p.c.z - tw.z;
    float r2 = dx * dx + dz * dz;
    if (r2 > R * R) continue;
    float r = fsqrt(r2) + 0.01f;
    float prof = r < Rc ? 0.55f + 0.45f * r / Rc : fsqrt(Rc / r) * (1.f - smooth01((r - R * 0.7f) / (R * 0.3f)));
    float V = prof * env;
    float expo = 0.45f + fminf_(p.c.y, 30.f) / 26.f;
    float load = V * V * MATS[p.mat].windDrag * expo / MATS[p.mat].strength;
    if (load < 0.12f) continue;
    if (rng.f() < dt * (load - 0.12f) * 0.42f * tw.power) {
      float ir = 1.f / r;
      Vec3 vel = v3(-dz * ir, 0, dx * ir) * (Vm * V * 0.5f) + v3(-dx * ir * 4.f, rng.r(2, 9), -dz * ir * 4.f);
      detachPiece(i, vel, rng.dir() * rng.r(1, 4));
    }
  }

  for (int i = 0; i < bodyHigh; i++) {
    Body& b = B[i];
    if (!b.alive) continue;
    float dx = b.p.x - tw.x, dz = b.p.z - tw.z;
    float r2 = dx * dx + dz * dz;
    float reach = R * 1.15f;
    if (r2 > reach * reach || b.p.y > 95.f) continue;
    float r = fsqrt(r2) + 0.01f, ir = 1.f / r;
    float prof = r < Rc ? r / Rc : fsqrt(Rc / r);
    float V = Vm * prof;
    int mat = P[b.head].mat;
    float light = clampf(5200.f / (b.mass + 2200.f), 0.45f, 1.5f);
    float drag = 1.35f * MATS[mat].windDrag * light * (1.f - smooth01((r - R * 0.75f) / (R * 0.4f)));
    if (drag * V < 2.5f) continue;
    if (!b.awake) wakeBody(i);
    b.age = 0;
    float h = b.p.y - groundAt(b.p.x, b.p.z);
    float inflow = h < 40.f ? (r > Rc * 1.3f ? 0.45f : -0.1f) : -0.5f;
    float up = r < Rc * 2.2f && h < 42.f ? 0.62f : (h < 8.f ? 0.25f : 0.02f);
    Vec3 tgt = v3(-dz * ir, 0, dx * ir) * V + v3(-dx * ir, 0, -dz * ir) * (V * inflow) + v3(0, V * up, 0);
    float k = clampf(drag * dt, 0.f, 0.25f);
    b.v += (tgt - b.v) * k;
    if (h < 34.f && r < Rc * 2.2f) b.v.y += GRAV * fminf_(1.f, drag * 0.55f) * dt;
    if (rng.f() < dt * 2.f) b.w += rng.dir() * 3.f;
  }
}
