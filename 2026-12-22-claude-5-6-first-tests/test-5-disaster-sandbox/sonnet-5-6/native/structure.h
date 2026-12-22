// Structural integrity: what is still held up, and what comes down when it is not.
#pragma once
#include "world.h"

constexpr int MAXLEV = 40;
static float cap0[MAXBUILD][MAXLEV];  // support capacity per storey as built
static float load0[MAXBUILD][MAXLEV]; // mass carried above each storey as built

static void buildAdjacency() {
  nNb = 0;
  for (int i = 0; i < nPieces; i++) {
    Piece& a = P[i];
    a.nbStart = nNb;
    a.nbCount = 0;
    if (a.state != S_STATIC) continue;
    Vec3 e = a.ext + v3(0.14f, 0.14f, 0.14f);
    gridQuery(gStatic, a.c, e, [&](int j) {
      if (j == i || nNb >= MAXNB || a.nbCount >= 40) return;
      Piece& b = P[j];
      if (b.building != a.building) return;
      Vec3 d = b.c - a.c;
      if (fabsf_(d.x) > e.x + b.ext.x || fabsf_(d.y) > e.y + b.ext.y || fabsf_(d.z) > e.z + b.ext.z) return;
      // reject corner-only contact: two of the three axes must really overlap
      int overlaps = (fabsf_(d.x) < a.ext.x + b.ext.x - 0.04f) + (fabsf_(d.y) < a.ext.y + b.ext.y - 0.04f) +
                     (fabsf_(d.z) < a.ext.z + b.ext.z - 0.04f);
      if (overlaps < 2) return;
      unsigned char rel = 1;
      if (b.c.y - b.ext.y >= a.c.y + a.ext.y - 0.2f) rel = 0;
      else if (b.c.y + b.ext.y <= a.c.y - a.ext.y + 0.2f) rel = 2;
      NB[nNb] = j;
      NBREL[nNb] = rel;
      nNb++;
      a.nbCount++;
    });
  }
}

static int sDist[MAXP];
static int sQueue[4][MAXP];

// Flood support out from the ground. Sideways spans cost 1, hanging costs 3, more than 3 falls.
static void computeSupport(const Building& bd) {
  int qn[4] = {0, 0, 0, 0};
  for (int i = bd.start; i < bd.start + bd.count; i++) {
    sDist[i] = 99;
    if (P[i].state == S_STATIC && (P[i].flags & F_ANCHOR)) {
      sDist[i] = 0;
      sQueue[0][qn[0]++] = i;
    }
  }
  for (int c = 0; c < 4; c++) {
    for (int h = 0; h < qn[c]; h++) {
      int u = sQueue[c][h];
      if (sDist[u] != c) continue;
      const Piece& p = P[u];
      for (int k = p.nbStart; k < p.nbStart + p.nbCount; k++) {
        int v = NB[k];
        if (P[v].state != S_STATIC) continue;
        int nd = c + (NBREL[k] == 0 ? 0 : (NBREL[k] == 1 ? 1 : 3));
        if (nd > 3 || nd >= sDist[v]) continue;
        sDist[v] = nd;
        if (qn[nd] < MAXP) sQueue[nd][qn[nd]++] = v;
      }
    }
  }
}

static void storeyLoads(const Building& bd, float* cap, float* load) {
  float massAt[MAXLEV];
  for (int l = 0; l < MAXLEV; l++) cap[l] = massAt[l] = 0;
  for (int i = bd.start; i < bd.start + bd.count; i++) {
    const Piece& p = P[i];
    if (p.state != S_STATIC) continue;
    int l = clampi(p.level, 0, MAXLEV - 1);
    massAt[l] += p.mass;
    if (p.flags & F_VSUPPORT) cap[l] += MATS[p.mat].strength * fmaxf_(p.ext.x, p.ext.z);
  }
  float above = 0;
  for (int l = MAXLEV - 1; l >= 0; l--) {
    above += massAt[l];
    load[l] = above;
  }
}

static void initStructures() {
  for (int b = 0; b < nBuildings; b++) {
    storeyLoads(BLD[b], cap0[b], load0[b]);
    BLD[b].dirty = 0;
    BLD[b].collapsed = 0;
    BLD[b].standing = BLD[b].count;
  }
}

static int fallList[MAXP];
static int fallKey[MAXP];
static int group[MAXP];

static void resolveBuilding(int b) {
  Building& bd = BLD[b];
  bd.dirty = 0;
  if (bd.count < 3) {
    computeSupport(bd);
    for (int i = bd.start; i < bd.start + bd.count; i++)
      if (P[i].state == S_STATIC && sDist[i] > 3) detachPiece(i, v3(rng.r(-1, 1), 0, rng.r(-1, 1)), rng.dir());
    return;
  }

  // 1. storey failure: a floor that has lost most of its supports cannot carry what is above it.
  float cap[MAXLEV], load[MAXLEV];
  storeyLoads(bd, cap, load);
  int failed = -1;
  for (int l = 0; l < MAXLEV; l++) {
    if (cap0[b][l] <= 0 || load0[b][l] <= 0 || load[l] < 1500.f) continue;
    float need = 0.46f * cap0[b][l] * (load[l] / load0[b][l]);
    if (cap[l] < need) {
      failed = l;
      break;
    }
  }
  Vec3 topple = v3(0, 0, 0);
  Vec3 pivot = v3(bd.cx, bd.baseY, bd.cz);
  float toppleRate = 0;
  if (failed >= 0) {
    // lean toward the side that lost its supports
    Vec3 remain = v3(0, 0, 0), all = v3(0, 0, 0);
    float wr = 0, wa = 0;
    for (int i = bd.start; i < bd.start + bd.count; i++) {
      Piece& p = P[i];
      if (p.level != failed || !(p.flags & F_VSUPPORT)) continue;
      all += p.restP;
      wa += 1;
      if (p.state == S_STATIC) {
        remain += p.c;
        wr += 1;
      }
    }
    Vec3 lean = v3(rng.r(-1, 1), 0, rng.r(-1, 1));
    if (wa > 0 && wr > 0) {
      Vec3 d = all * (1.f / wa) - remain * (1.f / wr);
      d.y = 0;
      lean = lean * 0.4f + d;
      pivot = remain * (1.f / wr);
    }
    lean = normalize(v3(lean.x, 0, lean.z));
    topple = cross(v3(0, 1, 0), lean);  // rotation axis that tips toward `lean`
    toppleRate = rng.r(0.10f, 0.26f);
    emit(E_COLLAPSE, v3(bd.cx, bd.baseY + failed * 3.2f, bd.cz), bd.radius, 0, bd.height, 0);
    bd.collapsed = 1;
    for (int i = bd.start; i < bd.start + bd.count; i++) {
      Piece& p = P[i];
      if (p.state == S_STATIC && p.level == failed && (p.flags & F_VSUPPORT))
        detachPiece(i, lean * rng.r(0.5f, 3.5f) + v3(rng.r(-1.5f, 1.5f), rng.r(-1, 0.5f), rng.r(-1.5f, 1.5f)), rng.dir() * 0.8f);
    }
    bd.dirty = 0;
  }

  // 2. whatever can no longer reach the ground falls, in chunks.
  computeSupport(bd);
  int n = 0;
  for (int i = bd.start; i < bd.start + bd.count; i++) {
    group[i] = -1;
    if (P[i].state == S_STATIC && sDist[i] > 3) {
      fallList[n++] = i;
    }
  }
  if (!n) return;
  staticDirty = true;

  float ox = rng.r(0, 9.f), oz = rng.r(0, 9.f);
  int oy = (int)(rng.f() * 3);
  bool big = n > 12;
  for (int k = 0; k < n; k++) {
    int i = fallList[k];
    const Piece& p = P[i];
    float s = 7.5f;
    int key = ((p.level + oy) / 2) * 10000 + ((int)ffloor((p.c.x + ox) / s) & 127) * 128 +
              ((int)ffloor((p.c.z + oz) / s) & 127);
    fallKey[i] = key;
  }
  for (int k = 0; k < n; k++) {
    int i = fallList[k];
    if (group[i] >= 0) continue;
    // connected component with the same chunk key
    int m = 0, h = 0;
    int limit = big ? 6 + (int)(rng.f() * 14) : 2 + (int)(rng.f() * 4);
    tmpList[m++] = i;
    group[i] = k;
    while (h < m && m < limit) {
      const Piece& p = P[tmpList[h++]];
      for (int e = p.nbStart; e < p.nbStart + p.nbCount && m < limit; e++) {
        int v = NB[e];
        if (P[v].state != S_STATIC || sDist[v] <= 3 || group[v] >= 0 || fallKey[v] != fallKey[i]) continue;
        group[v] = k;
        tmpList[m++] = v;
      }
    }
    // thin glass never survives the fall as part of a chunk
    int keep = 0;
    Vec3 com = v3(0, 0, 0);
    for (int j = 0; j < m; j++) {
      int id = tmpList[j];
      if (isGlass(P[id].mat) && rng.f() < 0.8f) {
        shatter(id, v3(0, -1, 0));
        continue;
      }
      nDetached++;
      com += P[id].c;
      tmpList[keep++] = id;
    }
    if (!keep) continue;
    com *= 1.f / keep;
    Vec3 w = topple * toppleRate;
    Vec3 v = cross(w, com - pivot);
    v += v3(rng.r(-0.7f, 0.7f), rng.r(-0.8f, 0.0f), rng.r(-0.7f, 0.7f));
    emit(E_DETACH, com, 1.5f + keep * 0.25f, P[tmpList[0]].mat, v.x, v.z);
    makeBody(tmpList, keep, v, w + rng.dir() * 0.25f);
  }
  markDirty(b);
  bd.dirty = 0;
}

static void resolveStructures() {
  static int cursor = 0;
  int budget = 10;  // spread mass failures over a few frames
  for (int k = 0; k < nBuildings && budget > 0; k++) {
    int b = (cursor + k) % nBuildings;
    if (BLD[b].dirty) {
      resolveBuilding(b);
      budget--;
      if (budget == 0) cursor = b + 1;
    }
  }
}
