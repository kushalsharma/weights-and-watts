// Rigid bodies: contact generation (ground, standing structures, other debris) and a sequential impulse solver.
#pragma once
#include "world.h"

struct WaterSample {
  float surf, depth, u, v;
};
static WaterSample waterAt(float x, float z);  // water.h

struct Cand {
  Vec3 p, n;
  float depth;
  int piece;
};

static int hitList[512];
static Vec3 hitVel[512];
static int nHit = 0;

static int splitIdx[96];
static Vec3 splitAt[96];
static unsigned char splitHard[96];
static int nSplit = 0;
static float impactOf[MAXB];
static Vec3 impactPt[MAXB];

static void addContact(int bi, int bj, int pa, int pb, Vec3 pt, Vec3 n, float depth) {
  if (nContacts >= MAXC) return;
  Contact& c = C[nContacts++];
  c.a = bi;
  c.b = bj;
  c.pa = pa;
  c.pb = pb;
  c.ra = pt - B[bi].p;
  c.rb = bj >= 0 ? pt - B[bj].p : pt;
  c.n = n;
  c.depth = depth;
}

// keep the four deepest
static void emitCands(Cand* cd, int n, int bi, int bj, int pa, int pb) {
  int want = n < 4 ? n : 4;
  for (int k = 0; k < want; k++) {
    int best = k;
    for (int m = k + 1; m < n; m++)
      if (cd[m].depth > cd[best].depth) best = m;
    Cand t = cd[k];
    cd[k] = cd[best];
    cd[best] = t;
    addContact(bi, bj, pa, pb, cd[k].p, cd[k].n, cd[k].depth);
  }
}

// Corners are computed once per step and kept in structure-of-arrays form so that a whole
// box can be tested against another four corners at a time (wasm SIMD / SSE).
typedef float f4 __attribute__((vector_size(16)));
typedef int i4 __attribute__((vector_size(16)));
struct Corners {
  f4 x[2], y[2], z[2];
};
static Corners CR[MAXP];

static void cornersOf(const Piece& p, Corners& o) {
  Vec3 ex = p.ax * p.he.x, ey = p.ay * p.he.y, ez = p.az * p.he.z;
  const f4 sx = {-1, 1, -1, 1}, sz = {-1, -1, 1, 1};
  for (int h = 0; h < 2; h++) {
    float sy = h ? 1.f : -1.f;
    o.x[h] = (p.c.x + sy * ey.x) + sx * ex.x + sz * ez.x;
    o.y[h] = (p.c.y + sy * ey.y) + sx * ex.y + sz * ez.y;
    o.z[h] = (p.c.z + sy * ey.z) + sx * ex.z + sz * ez.z;
  }
}
INL Vec3 corner(const Corners& c, int k) { return v3(c.x[k >> 2][k & 3], c.y[k >> 2][k & 3], c.z[k >> 2][k & 3]); }

constexpr float MARGIN = 0.03f;

// Corners of `a` that lie inside box `b`. flip=true when the contact normal must point from a towards b.
INL void cornersInside(const Corners& corners, const Piece& a, const Piece& b, bool flip, Cand* cd, int& n) {
  float hx = b.he.x + MARGIN, hy = b.he.y + MARGIN, hz = b.he.z + MARGIN;
  bool haveSides = false;
  float sx = 1, sy = 1, sz = 1;
  for (int half = 0; half < 2; half++) {
    f4 dx = corners.x[half] - b.c.x, dy = corners.y[half] - b.c.y, dz = corners.z[half] - b.c.z;
    f4 lx = dx * b.ax.x + dy * b.ax.y + dz * b.ax.z;
    i4 in = (lx <= hx) & (lx >= -hx);
    f4 ly = dx * b.ay.x + dy * b.ay.y + dz * b.ay.z;
    in &= (ly <= hy) & (ly >= -hy);
    f4 lz = dx * b.az.x + dy * b.az.y + dz * b.az.z;
    in &= (lz <= hz) & (lz >= -hz);
    if (!(in[0] | in[1] | in[2] | in[3])) continue;
    if (!haveSides) {
      Vec3 rel = a.c - b.c;
      sx = dot(rel, b.ax) >= 0 ? 1.f : -1.f;
      sy = dot(rel, b.ay) >= 0 ? 1.f : -1.f;
      sz = dot(rel, b.az) >= 0 ? 1.f : -1.f;
      haveSides = true;
    }
    for (int k = 0; k < 4 && n < 16; k++) {
      if (!in[k]) continue;
      float px = b.he.x - sx * lx[k], py = b.he.y - sy * ly[k], pz = b.he.z - sz * lz[k];
      Vec3 nn;
      float dep;
      if (px <= py && px <= pz) {
        nn = b.ax * sx;
        dep = px;
      } else if (py <= pz) {
        nn = b.ay * sy;
        dep = py;
      } else {
        nn = b.az * sz;
        dep = pz;
      }
      cd[n].p = corner(corners, half * 4 + k);
      cd[n].n = flip ? -nn : nn;
      cd[n].depth = dep;
      n++;
    }
  }
}

static void boxBox(int i, int j, int bi, int bj) {
  const Piece& a = P[i];
  const Piece& b = P[j];
  Vec3 d = a.c - b.c;
  if (fabsf_(d.x) > a.ext.x + b.ext.x + MARGIN || fabsf_(d.y) > a.ext.y + b.ext.y + MARGIN ||
      fabsf_(d.z) > a.ext.z + b.ext.z + MARGIN)
    return;
  Cand cd[16];
  int n = 0;
  cornersInside(CR[i], a, b, false, cd, n);
  cornersInside(CR[j], b, a, true, cd, n);
  if (n) emitCands(cd, n, bi, bj, i, j);
}

static void groundContacts(int i, int bi) {
  const Piece& p = P[i];
  float low = p.c.y - p.ext.y;
  float g = groundAt(p.c.x, p.c.z);
  if (low > g + 2.5f) return;
  Cand cd[8];
  int n = 0;
  for (int k = 0; k < 8; k++) {
    Vec3 q = corner(CR[i], k);
    float dep = groundAt(q.x, q.z) - q.y;
    if (dep > -0.05f) {
      cd[n].p = q;
      cd[n].n = groundNormal(q.x, q.z);
      cd[n].depth = dep;
      n++;
    }
  }
  if (n) emitCands(cd, n, bi, -1, i, -1);
}

static void generateContacts() {
  nContacts = 0;
  dN = 0;
  for (int b = 0; b < bodyHigh; b++) {
    if (!B[b].alive) continue;
    for (int i = B[b].head; i >= 0; i = P[i].nextInBody) {
      if (!B[b].lite) dList[dN++] = i;
      cornersOf(P[i], CR[i]);
    }
  }
  dynBuild();
  for (int b = 0; b < bodyHigh; b++) {
    Body& body = B[b];
    if (!body.alive || !body.awake) continue;
    for (int i = body.head; i >= 0; i = P[i].nextInBody) {
      const Piece& p = P[i];
      groundContacts(i, b);
      Vec3 ext = p.ext + v3(MARGIN, MARGIN, MARGIN);
      gridQuery(gStatic, p.c, ext, [&](int j) {
        const Piece& q = P[j];
        if (q.state != S_STATIC) return;
        Vec3 d = p.c - q.c;
        if (fabsf_(d.x) > p.ext.x + q.ext.x + MARGIN || fabsf_(d.y) > p.ext.y + q.ext.y + MARGIN ||
            fabsf_(d.z) > p.ext.z + q.ext.z + MARGIN)
          return;
        cornersOf(q, CR[j]);
        boxBox(i, j, b, -1);
      });
      if (B[b].lite) continue;
      dynQuery(p.c, ext, [&](int j) {
        const Piece& q = P[j];
        if (q.state != S_BODY || q.body == b) return;
        if (B[q.body].awake && j < i) return;  // handled from the other side
        boxBox(i, j, b, q.body);
      });
    }
  }
}

static void solveContacts(float dt) {
  float idt = 1.f / dt;
  for (int k = 0; k < nContacts; k++) {
    Contact& c = C[k];
    Body& a = B[c.a];
    Body* b = c.b >= 0 ? &B[c.b] : nullptr;
    bool bDyn = b && b->awake;
    Vec3 va = a.v + cross(a.w, c.ra);
    Vec3 vb = b ? b->v + cross(b->w, c.rb) : v3(0, 0, 0);
    Vec3 rv = va - vb;
    float vn = dot(rv, c.n);
    // tangent basis aligned with sliding direction
    Vec3 t = rv - c.n * vn;
    if (len2(t) > 1e-4f) c.t1 = normalize(t);
    else c.t1 = normalize(fabsf_(c.n.y) < 0.9f ? cross(c.n, v3(0, 1, 0)) : cross(c.n, v3(1, 0, 0)));
    c.t2 = cross(c.n, c.t1);
    auto effMass = [&](Vec3 dir) {
      Vec3 rn = cross(c.ra, dir);
      float k1 = a.invM + dot(mul(a.invI, rn), rn);
      if (bDyn) {
        Vec3 rm = cross(c.rb, dir);
        k1 += b->invM + dot(mul(b->invI, rm), rm);
      }
      return k1 > 1e-9f ? 1.f / k1 : 0.f;
    };
    c.mn = effMass(c.n);
    c.mt1 = effMass(c.t1);
    c.mt2 = effMass(c.t2);
    c.jn = c.jt1 = c.jt2 = c.jp = 0;
    c.bounce = vn < -3.f ? -0.12f * vn : 0.f;
    if (c.depth < 0) c.bounce = c.depth * idt;  // speculative: may close the gap, no further
    c.mu = MATS[P[c.pa].mat].friction;

    float speed = -vn;
    if (speed > 2.5f && c.depth > -0.02f) {
      if (speed > impactOf[c.a]) {
        impactOf[c.a] = speed;
        impactPt[c.a] = a.p + c.ra;
      }
      if (bDyn && speed > impactOf[c.b]) {
        impactOf[c.b] = speed;
        impactPt[c.b] = a.p + c.ra;
      }
      // heavy, fast debris damages what it lands on
      if (c.b < 0 && c.pb >= 0 && speed > 5.5f && nHit < 512) {
        float hurt = speed * fminf_(a.mass, 40000.f) / (90000.f * MATS[P[c.pb].mat].strength);
        P[c.pb].damage += hurt * 0.5f;
        if (P[c.pb].damage >= 1.f) {
          P[c.pb].damage = 0;
          hitList[nHit] = c.pb;
          hitVel[nHit] = a.v * 0.45f;
          nHit++;
        }
      }
    }
    if (b && !b->awake && speed > 1.6f) b->wake = 1;
    a.touching = 1;
    if (b) b->touching = 1;
  }

  int iters = nContacts > 26000 ? 4 : (nContacts > 12000 ? 5 : 7);
  for (int it = 0; it < iters; it++) {
    bool fwd = !(it & 1);
    for (int kk = 0; kk < nContacts; kk++) {
      Contact& c = C[fwd ? kk : nContacts - 1 - kk];
      Body& a = B[c.a];
      Body* b = c.b >= 0 ? &B[c.b] : nullptr;
      bool bDyn = b && b->awake;
      auto apply = [&](Vec3 j) {
        a.v += j * a.invM;
        a.w += mul(a.invI, cross(c.ra, j));
        if (bDyn) {
          b->v -= j * b->invM;
          b->w -= mul(b->invI, cross(c.rb, j));
        }
      };
      auto relv = [&]() {
        Vec3 r = a.v + cross(a.w, c.ra);
        if (bDyn) r -= b->v + cross(b->w, c.rb);
        return r;
      };
      float vn = dot(relv(), c.n);
      float dj = (c.bounce - vn) * c.mn;
      float nj = fmaxf_(0.f, c.jn + dj);
      dj = nj - c.jn;
      c.jn = nj;
      if (dj != 0.f) apply(c.n * dj);

      float maxf = c.mu * c.jn;
      Vec3 r = relv();
      float d1 = -dot(r, c.t1) * c.mt1;
      float t1 = clampf(c.jt1 + d1, -maxf, maxf);
      d1 = t1 - c.jt1;
      c.jt1 = t1;
      float d2 = -dot(r, c.t2) * c.mt2;
      float t2 = clampf(c.jt2 + d2, -maxf, maxf);
      d2 = t2 - c.jt2;
      c.jt2 = t2;
      apply(c.t1 * d1 + c.t2 * d2);

      // position correction on separate pseudo velocities so it never adds energy
      float bias = clampf(c.depth - 0.015f, 0.f, 0.8f) * 0.22f * idt;
      if (bias > 0.f && it < 3) {
        Vec3 pr = a.pv + cross(a.pw, c.ra);
        if (bDyn) pr -= b->pv + cross(b->pw, c.rb);
        float dp = (fminf_(bias, 4.f) - dot(pr, c.n)) * c.mn;
        float np = fmaxf_(0.f, c.jp + dp);
        dp = np - c.jp;
        c.jp = np;
        Vec3 j = c.n * dp;
        a.pv += j * a.invM;
        a.pw += mul(a.invI, cross(c.ra, j));
        if (bDyn) {
          b->pv -= j * b->invM;
          b->pw -= mul(b->invI, cross(c.rb, j));
        }
      }
    }
  }
}

static int nAwake = 0, nBodies = 0;
constexpr float AWAKE_BUDGET = 2000.f;

static void splashAt(const Body& b, float surf, float speed) {
  emit(E_SPLASH, v3(b.p.x, surf, b.p.z), fminf_(speed * 0.12f + b.radius * 0.4f, 6.f), 0, b.v.x, b.v.z);
}

static void physicsStep(float dt) {
  nHit = 0;
  nSplit = 0;
  const bool crowded = nAwake > 2500;
  nAwake = 0;
  nBodies = 0;
  for (int i = 0; i < bodyHigh; i++) {
    Body& b = B[i];
    impactOf[i] = 0;
    if (!b.alive) continue;
    nBodies++;
    if (b.wake) {
      wakeBody(i);
      b.wake = 0;
    }
    b.touching = 0;
    b.pv = b.pw = v3(0, 0, 0);
    b.lite = 0;
    if (!b.awake) continue;
    nAwake++;
    b.age += dt;
    b.v.y -= GRAV * dt;

    // water: buoyancy and drag towards the flow
    WaterSample ws = waterAt(b.p.x, b.p.z);
    int mat = P[b.head].mat;
    float ry = fmaxf_(0.3f, P[b.head].ext.y);
    float bottom = b.p.y - ry;
    bool afloat = ws.depth > 0.05f && ws.surf > bottom;
    if (crowded && b.count == 1 && b.radius < 1.6f && (afloat || len2(b.v) > 9.f)) b.lite = 1;
    if (afloat) {
      float sub = clampf((ws.surf - bottom) / (2.f * ry), 0.f, 1.f);
      float buoy = clampf(1000.f / MATS[mat].density, 0.2f, 1.9f);
      if (mat == M_CAR || mat == M_BOAT || mat == M_CONTAINER || mat == M_WOOD || mat == M_FOLIAGE) buoy = fmaxf_(buoy, 1.5f);
      b.v.y += GRAV * buoy * sub * dt;
      float k = (mat == M_CAR || mat == M_BOAT || mat == M_CONTAINER) ? 2.2f : 1.5f;
      k *= sub * clampf(2.5f / (b.radius + 0.5f), 0.35f, 1.6f);
      // drag is roughly quadratic: a slow sheet of water does not drag rubble around
      float rel = fsqrt((ws.u - b.v.x) * (ws.u - b.v.x) + (ws.v - b.v.z) * (ws.v - b.v.z));
      k *= clampf(rel / 5.f, 0.05f, 1.f) * clampf(buoy, 0.45f, 1.5f);
      float kk = clampf(k * dt, 0.f, 0.3f);
      b.v.x += (ws.u - b.v.x) * kk;
      b.v.z += (ws.v - b.v.z) * kk;
      b.v.y -= b.v.y * clampf(2.2f * sub * dt, 0.f, 0.3f);
      b.w *= 1.f - clampf(1.4f * sub * dt, 0.f, 0.2f);
      if (b.age > 0.1f && bottom > ws.surf - 2.f * ry * 0.3f && b.v.y < -5.f) splashAt(b, ws.surf, -b.v.y);
    }
    float sp = len2(b.v);
    if (sp > 85.f * 85.f) b.v *= 85.f / fsqrt(sp);
    float ws2 = len2(b.w);
    if (ws2 > 18.f * 18.f) b.w *= 18.f / fsqrt(ws2);
    b.w *= 1.f - 0.15f * dt;
    Vec3 ax, ay, az;
    qaxes(b.q, ax, ay, az);
    b.invI = rotateSym(b.invILocal, ax, ay, az);
  }

  generateContacts();
  solveContacts(dt);

  // crowded scenes settle harder so the frame time stays flat
  float crowd = clampf((nAwake - 1200) / 2600.f, 0.f, 1.f);
  float sleepV = 0.10f + crowd * 0.9f;
  float sleepTime = 0.7f - crowd * 0.45f;
  // hard budget: past it, the calmest resting bodies are frozen so the step time stays bounded
  float over = clampf((nAwake - AWAKE_BUDGET) / 500.f, 0.f, 6.f);
  float freezeV = over * 5.f;

  for (int i = 0; i < bodyHigh; i++) {
    Body& b = B[i];
    if (!b.alive || !b.awake) continue;
    if (b.touching) {
      float slow = len2(b.v) + len2(b.w);
      if (slow < 1.2f) {
        b.v *= 1.f - 1.6f * dt;
        b.w *= 1.f - 2.6f * dt;
      }
    }
    b.p += (b.v + b.pv) * dt;
    Vec3 w = b.w + b.pw;
    Quat dq = qmul(Quat{w.x, w.y, w.z, 0}, b.q);
    b.q.x += 0.5f * dt * dq.x;
    b.q.y += 0.5f * dt * dq.y;
    b.q.z += 0.5f * dt * dq.z;
    b.q.w += 0.5f * dt * dq.w;
    b.q = qnorm(b.q);

    // anything that escapes the world or goes non-finite is dropped
    if (!(b.p.y > -60.f && b.p.y < 400.f && fabsf_(b.p.x) < 420.f && fabsf_(b.p.z) < 420.f)) {
      for (int k = b.head; k >= 0; k = P[k].nextInBody) P[k].state = S_GONE;
      freeBody(i);
      continue;
    }
    bodyPieceTransforms(b);

    float spd = impactOf[i];
    if (spd > 3.5f) {
      float mag = spd * fsqrt(b.mass) * 0.012f;
      if (mag > 1.2f) emit(E_IMPACT, impactPt[i], mag, P[b.head].mat, b.v.x, b.v.z);
      if (b.count > 1 && spd > 5.f && nSplit < 96) {
        splitIdx[nSplit] = i;
        splitAt[nSplit] = impactPt[i];
        splitHard[nSplit] = spd > 13.f || (b.count <= 3 && spd > 8.f);
        nSplit++;
      } else if (b.count == 1 && isGlass(P[b.head].mat) && spd > 4.f) {
        shatter(b.head, b.v);
        continue;
      }
    }

    float r2 = fminf_(b.radius * b.radius, 9.f);
    if (b.touching && len2(b.v) < sleepV && len2(b.w) * r2 < sleepV * 2.f) {
      b.sleepT += dt;
      if (b.sleepT > sleepTime) {
        b.awake = 0;
        b.v = b.w = v3(0, 0, 0);
      }
    } else {
      b.sleepT = fmaxf_(0.f, b.sleepT - dt * 2.f);
    }
    if (over > 0.f && b.awake && b.touching && b.age > 1.2f && len2(b.v) < freezeV) {
      b.awake = 0;
      b.v = b.w = v3(0, 0, 0);
    }
    // long-lived jitter is put to rest
    if (b.age > 14.f && b.touching && len2(b.v) < 2.f) {
      b.awake = 0;
      b.v = b.w = v3(0, 0, 0);
    }
  }

  for (int k = 0; k < nSplit; k++) splitBody(splitIdx[k], splitAt[k], splitHard[k]);
  for (int k = 0; k < nHit; k++) detachPiece(hitList[k], hitVel[k], rng.dir() * 1.5f);
}
