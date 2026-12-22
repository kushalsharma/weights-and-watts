// Piece transforms, spatial grids, body management and breaking.
#pragma once
#include "state.h"

// ---------------- spatial grid ----------------
constexpr float HC = 4.f;
constexpr int HX = 103, HY = 32, HZ = 103;
constexpr float HY0 = -20.f;
constexpr int NH = HX * HY * HZ;
constexpr int MAXE = MAXP * 14;

struct SGrid {
  int head[NH];
  int next[MAXE];
  int item[MAXE];
  int n;
  void clear() {
    __builtin_memset(head, 0xff, sizeof(head));
    n = 0;
  }
};
static SGrid gStatic;

// Loose debris is dense, so it gets its own finer, hashed grid. It is rebuilt every step as a
// counting sort, so each cell's entries (with their bounds inline) sit next to each other in memory.
constexpr float DC = 2.4f;
constexpr int DN = 1 << 16;
struct DEntry {
  float mnx, mny, mnz, mxx, mxy, mxz;
  int id;
};
static int dStart[DN + 1];
static DEntry dEntry[MAXE];
static int dList[MAXP];
static int dN = 0;
INL int dcell(float v) { return (int)ffloor(v * (1.f / DC)); }
INL int dhash(int x, int y, int z) {
  return (int)(((unsigned)x * 73856093u ^ (unsigned)y * 19349663u ^ (unsigned)z * 83492791u) & (DN - 1));
}
static int stamp[MAXP];
static int stampCur = 0;

INL int hcx(float x) { return clampi((int)ffloor((x - WX0) / HC), 0, HX - 1); }
INL int hcy(float y) { return clampi((int)ffloor((y - HY0) / HC), 0, HY - 1); }
INL int hcz(float z) { return clampi((int)ffloor((z - WZ0) / HC), 0, HZ - 1); }

static void gridInsert(SGrid& g, int id) {
  const Piece& p = P[id];
  int x0 = hcx(p.c.x - p.ext.x), x1 = hcx(p.c.x + p.ext.x);
  int y0 = hcy(p.c.y - p.ext.y), y1 = hcy(p.c.y + p.ext.y);
  int z0 = hcz(p.c.z - p.ext.z), z1 = hcz(p.c.z + p.ext.z);
  for (int y = y0; y <= y1; y++)
    for (int z = z0; z <= z1; z++)
      for (int x = x0; x <= x1; x++) {
        if (g.n >= MAXE) return;
        int h = (y * HZ + z) * HX + x;
        g.item[g.n] = id;
        g.next[g.n] = g.head[h];
        g.head[h] = g.n++;
      }
}

// Calls fn(id) once for each piece whose cells overlap the box.
template <class F>
static void gridQuery(const SGrid& g, Vec3 c, Vec3 ext, F fn) {
  stampCur++;
  int x0 = hcx(c.x - ext.x), x1 = hcx(c.x + ext.x);
  int y0 = hcy(c.y - ext.y), y1 = hcy(c.y + ext.y);
  int z0 = hcz(c.z - ext.z), z1 = hcz(c.z + ext.z);
  int mine = stampCur;
  for (int y = y0; y <= y1; y++)
    for (int z = z0; z <= z1; z++)
      for (int x = x0; x <= x1; x++)
        for (int e = g.head[(y * HZ + z) * HX + x]; e >= 0; e = g.next[e]) {
          int id = g.item[e];
          if (stamp[id] == mine) continue;
          stamp[id] = mine;
          fn(id);
        }
}

template <class F>
INL void dynCells(int id, F fn) {
  const Piece& p = P[id];
  int x0 = dcell(p.c.x - p.ext.x), x1 = dcell(p.c.x + p.ext.x);
  int y0 = dcell(p.c.y - p.ext.y), y1 = dcell(p.c.y + p.ext.y);
  int z0 = dcell(p.c.z - p.ext.z), z1 = dcell(p.c.z + p.ext.z);
  for (int y = y0; y <= y1; y++)
    for (int z = z0; z <= z1; z++)
      for (int x = x0; x <= x1; x++) fn(dhash(x, y, z));
}
// Fill the grid from dList[0..dN).
static void dynBuild() {
  __builtin_memset(dStart, 0, sizeof(dStart));
  int total = 0, use = 0;
  for (int k = 0; k < dN; k++) {
    int before = total;
    dynCells(dList[k], [&](int h) {
      dStart[h]++;
      total++;
    });
    if (total > MAXE) {
      dynCells(dList[k], [&](int h) { dStart[h]--; });
      total = before;
      break;
    }
    use = k + 1;
  }
  int run = 0;
  for (int h = 0; h < DN; h++) {
    run += dStart[h];
    dStart[h] = run;  // end of the cell; filling walks it back to the start
  }
  dStart[DN] = run;
  for (int k = 0; k < use; k++) {
    int id = dList[k];
    const Piece& p = P[id];
    DEntry e = {p.c.x - p.ext.x, p.c.y - p.ext.y, p.c.z - p.ext.z, p.c.x + p.ext.x, p.c.y + p.ext.y, p.c.z + p.ext.z, id};
    dynCells(id, [&](int h) { dEntry[--dStart[h]] = e; });
  }
}
// Calls fn(id) once for each loose piece whose bounds overlap the box.
template <class F>
static void dynQuery(Vec3 c, Vec3 ext, F fn) {
  int mine = ++stampCur;
  float mnx = c.x - ext.x, mny = c.y - ext.y, mnz = c.z - ext.z;
  float mxx = c.x + ext.x, mxy = c.y + ext.y, mxz = c.z + ext.z;
  int x0 = dcell(mnx), x1 = dcell(mxx), y0 = dcell(mny), y1 = dcell(mxy), z0 = dcell(mnz), z1 = dcell(mxz);
  for (int y = y0; y <= y1; y++)
    for (int z = z0; z <= z1; z++)
      for (int x = x0; x <= x1; x++) {
        int h = dhash(x, y, z);
        for (int k = dStart[h], end = dStart[h + 1]; k < end; k++) {
          const DEntry& e = dEntry[k];
          if (e.mnx > mxx || e.mxx < mnx || e.mnz > mxz || e.mxz < mnz || e.mny > mxy || e.mxy < mny) continue;
          if (stamp[e.id] == mine) continue;
          stamp[e.id] = mine;
          fn(e.id);
        }
      }
}

// ---------------- piece transforms ----------------
INL void pieceExtent(Piece& p) {
  p.ext.x = fabsf_(p.ax.x) * p.he.x + fabsf_(p.ay.x) * p.he.y + fabsf_(p.az.x) * p.he.z;
  p.ext.y = fabsf_(p.ax.y) * p.he.x + fabsf_(p.ay.y) * p.he.y + fabsf_(p.az.y) * p.he.z;
  p.ext.z = fabsf_(p.ax.z) * p.he.x + fabsf_(p.ay.z) * p.he.y + fabsf_(p.az.z) * p.he.z;
}
static void restTransform(Piece& p) {
  p.c = p.restP;
  qaxes(p.restQ, p.ax, p.ay, p.az);
  pieceExtent(p);
}
INL Quat pieceQuat(const Piece& p) { return p.state == S_BODY ? qnorm(qmul(B[p.body].q, p.lq)) : p.restQ; }
static void bodyPieceTransforms(const Body& b) {
  Vec3 ax, ay, az;
  qaxes(b.q, ax, ay, az);
  for (int i = b.head; i >= 0; i = P[i].nextInBody) {
    Piece& p = P[i];
    p.c = b.p + ax * p.lp.x + ay * p.lp.y + az * p.lp.z;
    Quat q = qmul(b.q, p.lq);
    qaxes(q, p.ax, p.ay, p.az);
    pieceExtent(p);
  }
}

static void rebuildStaticGrid() {
  gStatic.clear();
  for (int i = 0; i < nPieces; i++)
    if (P[i].state == S_STATIC) gridInsert(gStatic, i);
}

// ---------------- bodies ----------------
static int allocBody() {
  if (nBodyFree > 0) return bodyFree[--nBodyFree];
  if (bodyHigh < MAXB) return bodyHigh++;
  return -1;
}
static void freeBody(int i) {
  B[i].alive = 0;
  B[i].awake = 0;
  B[i].head = -1;
  bodyFree[nBodyFree++] = i;
}

// Builds one rigid body out of the listed pieces (using their current world boxes).
static int makeBody(const int* list, int n, Vec3 vel, Vec3 ang) {
  if (n <= 0) return -1;
  // read world orientations before a slot is (re)used: it may belong to one of these pieces
  static Quat wqs[MAXP];
  for (int k = 0; k < n; k++) wqs[k] = pieceQuat(P[list[k]]);
  int bi = allocBody();
  if (bi < 0) return -1;
  Body& b = B[bi];
  float m = 0;
  Vec3 com = v3(0, 0, 0);
  for (int k = 0; k < n; k++) {
    Piece& p = P[list[k]];
    com += p.c * p.mass;
    m += p.mass;
  }
  com *= 1.f / m;
  Sym3 I = {0, 0, 0, 0, 0, 0};
  float rad = 0;
  int head = -1;
  for (int k = n - 1; k >= 0; k--) {
    int id = list[k];
    Piece& p = P[id];
    Quat wq = wqs[k];
    Vec3 h = p.he;
    Sym3 loc = {p.mass / 3.f * (h.y * h.y + h.z * h.z), p.mass / 3.f * (h.x * h.x + h.z * h.z),
                p.mass / 3.f * (h.x * h.x + h.y * h.y), 0, 0, 0};
    Sym3 w = rotateSym(loc, p.ax, p.ay, p.az);
    Vec3 r = p.c - com;
    I.xx += w.xx + p.mass * (r.y * r.y + r.z * r.z);
    I.yy += w.yy + p.mass * (r.x * r.x + r.z * r.z);
    I.zz += w.zz + p.mass * (r.x * r.x + r.y * r.y);
    I.xy += w.xy - p.mass * r.x * r.y;
    I.xz += w.xz - p.mass * r.x * r.z;
    I.yz += w.yz - p.mass * r.y * r.z;
    float rr = len(r) + len(p.he);
    if (rr > rad) rad = rr;
    p.lp = r;
    p.lq = wq;
    p.state = S_BODY;
    p.body = bi;
    p.nextInBody = head;
    head = id;
  }
  b.p = com;
  b.q = Quat{0, 0, 0, 1};
  b.v = vel;
  b.w = ang;
  b.mass = m;
  b.invM = 1.f / m;
  b.invILocal = inverseSym(I);
  b.invI = b.invILocal;
  b.pv = b.pw = v3(0, 0, 0);
  b.sleepT = 0;
  b.age = 0;
  b.radius = rad;
  b.head = head;
  b.count = n;
  b.alive = 1;
  b.awake = 1;
  b.touching = 0;
  b.wake = 0;
  b.lite = 0;
  return bi;
}

static void wakeBody(int i) {
  Body& b = B[i];
  if (!b.alive) return;
  b.awake = 1;
  b.sleepT = 0;
}

static void wakeAround(Vec3 p, float r) {
  for (int i = 0; i < bodyHigh; i++) {
    Body& b = B[i];
    if (!b.alive || b.awake) continue;
    Vec3 d = b.p - p;
    if (len2(d) < (r + b.radius) * (r + b.radius)) wakeBody(i);
  }
}

static void markDirty(int building) {
  if (building >= 0) BLD[building].dirty = 1;
  staticDirty = true;
}

// Remove a piece for good (vaporised or shattered).
static void removePiece(int i) {
  Piece& p = P[i];
  if (p.state == S_GONE) return;
  if (p.state == S_STATIC) {
    markDirty(p.building);
    nDetached++;
  } else {
    Body& b = B[p.body];
    int* link = &b.head;
    while (*link >= 0 && *link != i) link = &P[*link].nextInBody;
    if (*link == i) *link = p.nextInBody;
    b.count--;
    b.mass -= p.mass;
    if (b.count <= 0)
      freeBody(p.body);
    else
      b.invM = 1.f / fmaxf_(b.mass, 1.f);
  }
  p.state = S_GONE;
  p.burn = 0;
}

static void shatter(int i, Vec3 vel) {
  emit(E_GLASS, P[i].c, fmaxf_(P[i].he.x, P[i].he.z) + P[i].he.y, P[i].mat, vel.x, vel.z);
  removePiece(i);
}

INL bool isGlass(int mat) { return mat == M_GLASS || mat == M_SHOPGLASS; }

// Tear a standing piece off its structure.
static void detachPiece(int i, Vec3 vel, Vec3 ang) {
  Piece& p = P[i];
  if (p.state != S_STATIC) return;
  if (isGlass(p.mat) && rng.f() < 0.82f) {
    shatter(i, vel);
    return;
  }
  markDirty(p.building);
  nDetached++;
  emit(E_DETACH, p.c, len(p.he), p.mat, vel.x, vel.z);
  makeBody(&i, 1, vel, ang);
}

// ---------------- breaking apart compound bodies ----------------
static int tmpList[MAXP];
static int tmpList2[MAXP];

// hard = shatter into single pieces; otherwise split in two around the impact point.
static void splitBody(int bi, Vec3 at, bool hard) {
  Body& b = B[bi];
  if (!b.alive || b.count < 2) return;
  int n = 0;
  for (int i = b.head; i >= 0; i = P[i].nextInBody) tmpList[n++] = i;
  Vec3 v = b.v, w = b.w, com = b.p;
  // Bake world orientations in, so the slot can be reused while pieces are still being re-homed.
  for (int k = 0; k < n; k++) P[tmpList[k]].lq = pieceQuat(P[tmpList[k]]);
  b.q = Quat{0, 0, 0, 1};
  freeBody(bi);  // every piece below is re-homed or removed
  if (hard) {
    for (int k = 0; k < n; k++) {
      int id = tmpList[k];
      Piece& p = P[id];
      Vec3 pv = v + cross(w, p.c - com) + rng.dir() * 1.2f;
      if (isGlass(p.mat)) {
        p.state = S_GONE;
        emit(E_GLASS, p.c, len(p.he), p.mat, pv.x, pv.z);
        continue;
      }
      makeBody(&id, 1, pv, w + rng.dir() * 1.5f);
    }
    return;
  }
  Vec3 nrm = normalize(v3(rng.r(-1, 1), rng.r(-0.6f, 0.6f), rng.r(-1, 1)));
  Vec3 mid = v3(0, 0, 0);
  for (int k = 0; k < n; k++) mid += P[tmpList[k]].c;
  mid *= 1.f / n;
  mid = mid * 0.6f + at * 0.4f;
  int na = 0, nb = 0;
  for (int k = 0; k < n; k++) {
    int id = tmpList[k];
    if (dot(P[id].c - mid, nrm) > 0.f) tmpList[na++] = id;
    else tmpList2[nb++] = id;
  }
  if (na == 0 || nb == 0) {
    // the plane missed: cut the list in half instead
    int total = na + nb;
    if (na == 0)
      for (int k = 0; k < nb; k++) tmpList[k] = tmpList2[k];
    na = total / 2;
    nb = total - na;
    for (int k = 0; k < nb; k++) tmpList2[k] = tmpList[na + k];
  }
  int* lists[2] = {tmpList, tmpList2};
  int cnt[2] = {na, nb};
  for (int s = 0; s < 2; s++) {
    if (!cnt[s]) continue;
    Vec3 c = v3(0, 0, 0);
    float m = 0;
    for (int k = 0; k < cnt[s]; k++) {
      c += P[lists[s][k]].c * P[lists[s][k]].mass;
      m += P[lists[s][k]].mass;
    }
    c *= 1.f / m;
    Vec3 nv = v + cross(w, c - com) + nrm * (s == 0 ? 0.6f : -0.6f);
    makeBody(lists[s], cnt[s], nv, w);
  }
}
