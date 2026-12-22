// Simulation entry points. Built to WebAssembly for the browser (see build.sh) and natively for tests.
#include "hazards.h"

#ifdef __wasm__
#define API extern "C" __attribute__((visibility("default"), used))
#else
#define API extern "C"
#endif

constexpr int IN_STRIDE = 16;
static float IN[MAXP * IN_STRIDE];
static float RESON[MAXBUILD];

API float* sim_input() { return IN; }
API float* sim_terrain() { return terr; }
API float* sim_resonance() { return RESON; }
API float* sim_output() { return OUT; }
API int sim_out_size() { return OUT_SIZE; }

static void resetState() {
  nContacts = nNb = 0;
  nBodyFree = bodyHigh = 0;
  nBurn = 0;
  fireClock = 0;
  simTime = 0;
  nDetached = 0;
  staticDirty = true;
  obstaclesDirty = true;
  quake.active = false;
  for (auto& t : tornados) t.active = false;
  for (auto& m : meteors) m.active = false;
  for (auto& b : blasts) b.active = false;
  rng.s = 0x9e3779b9u;
  stampCur = 0;
  __builtin_memset(stamp, 0, sizeof(stamp));
  __builtin_memset(dStart, 0, sizeof(dStart));
}

// Input per piece: centre(3) half(3) quat(4) material building level flags strength kind.
// Pieces of one building must be contiguous and building ids must ascend.
API void sim_init(int n, int nb) {
  resetState();
  nPieces = imin(n, MAXP);
  nBuildings = imin(nb, MAXBUILD);
  for (int i = 0; i < NCELL; i++) terr0[i] = terr[i];
  terrainVersion++;
  for (int b = 0; b < nBuildings; b++) {
    BLD[b] = Building{};
    BLD[b].start = -1;
    BLD[b].resonance = RESON[b];
  }
  for (int i = 0; i < nPieces; i++) {
    const float* in = IN + i * IN_STRIDE;
    Piece& p = P[i];
    p = Piece{};
    p.restP = v3(in[0], in[1], in[2]);
    p.he = v3(in[3], in[4], in[5]);
    p.restQ = Quat{in[6], in[7], in[8], in[9]};
    p.mat = (int)in[10];
    p.building = (int)in[11];
    p.level = (int)in[12];
    p.flags = (int)in[13];
    p.strength = in[14];
    p.kind = (int)in[15];
    float vol = 8.f * p.he.x * p.he.y * p.he.z;
    p.mass = fmaxf_(40.f, vol * MATS[p.mat].density);
    p.state = S_STATIC;
    p.body = -1;
    p.nextInBody = -1;
    restTransform(p);
  }
  // building bounds
  for (int b = 0; b < nBuildings; b++) {
    Building& bd = BLD[b];
    float x0 = 1e9f, x1 = -1e9f, z0 = 1e9f, z1 = -1e9f, y0 = 1e9f, y1 = -1e9f;
    bd.count = 0;
    for (int i = 0; i < nPieces; i++) {
      const Piece& p = P[i];
      if (p.building != b) continue;
      if (bd.start < 0) bd.start = i;
      bd.count++;
      x0 = fminf_(x0, p.c.x - p.ext.x);
      x1 = fmaxf_(x1, p.c.x + p.ext.x);
      y0 = fminf_(y0, p.c.y - p.ext.y);
      y1 = fmaxf_(y1, p.c.y + p.ext.y);
      z0 = fminf_(z0, p.c.z - p.ext.z);
      z1 = fmaxf_(z1, p.c.z + p.ext.z);
    }
    if (bd.start < 0) bd.start = 0;
    bd.cx = (x0 + x1) * 0.5f;
    bd.cz = (z0 + z1) * 0.5f;
    bd.baseY = y0;
    bd.height = y1 - y0;
    bd.radius = fmaxf_(x1 - x0, z1 - z0) * 0.5f;
  }
  for (int i = 0; i < nPieces; i++)
    if (P[i].flags & F_FREE) {
      makeBody(&i, 1, v3(0, 0, 0), v3(0, 0, 0));
      B[P[i].body].awake = 0;
    }
  rebuildStaticGrid();
  staticDirty = false;
  buildAdjacency();
  initStructures();
  waterReset();
}

API void sim_meteor(float x, float y, float z, float power) {
  for (auto& m : meteors)
    if (!m.active) {
      m.active = true;
      m.to = v3(x, y, z);
      // comes in steeply from over the sea
      m.from = v3(x + rng.r(-90, 90), y + 165.f, z + rng.r(70, 140));
      m.pos = m.from;
      m.t = 0;
      m.T = 2.1f;
      m.power = power;
      return;
    }
}
API void sim_quake(float x, float z, float power) { quake = Quake{true, x, z, 0, 13.f + 3.f * power, power}; }
API void sim_tornado(float x, float z, float power) {
  for (auto& t : tornados)
    if (!t.active) {
      float dx = -x, dz = -30.f - z, l = fsqrt(dx * dx + dz * dz) + 1.f;
      t = Tornado{true, x, z, dx / l * 4.f, dz / l * 4.f, 0, 30.f, power};
      return;
    }
}
API void sim_tsunami(float x, float z, float power) {
  waterWake();
  // the further out to sea you click, the further out the wave starts
  tsu = Tsunami{true, 0, clampf(x, -150.f, 150.f), 100.f + 70.f * power, 4.4f + 5.2f * power, clampf(z + 30.f, 134.f, 178.f)};
}
// Used by tests and the demo: set a piece alight.
API void sim_ignite(int i) {
  if (i >= 0 && i < nPieces) ignite(i);
}

static void writeOutput() {
  OUT[0] = (float)nPieces;
  OUT[1] = (float)nAwake;
  OUT[2] = (float)nBodies;
  OUT[3] = (float)nEvents;
  int burnOut = imin(nBurn, MAXBURNOUT);
  OUT[4] = (float)burnOut;
  OUT[5] = (float)terrainVersion;
  OUT[6] = waterActive ? 1.f : 0.f;
  OUT[7] = simTime;
  OUT[8] = (float)nContacts;
  OUT[9] = (float)nDetached;
  for (int k = 0; k < 4; k++) {
    float* o = OUT + 16 + k * 7;
    const Meteor& m = meteors[k];
    o[0] = m.active;
    o[1] = m.pos.x;
    o[2] = m.pos.y;
    o[3] = m.pos.z;
    o[4] = m.power;
    o[5] = m.active ? m.t / m.T : 0;
  }
  for (int k = 0; k < 3; k++) {
    float* o = OUT + 48 + k * 7;
    const Tornado& t = tornados[k];
    o[0] = t.active;
    o[1] = t.x;
    o[2] = t.z;
    o[3] = t.power;
    o[4] = t.t;
    o[5] = t.dur;
    o[6] = groundAt(t.x, t.z);
  }
  OUT[72] = quake.active;
  OUT[73] = quake.x;
  OUT[74] = quake.z;
  OUT[75] = quake.t;
  OUT[76] = quake.dur;
  OUT[77] = quake.power;
  OUT[80] = tsu.active;
  OUT[81] = tsu.t;
  OUT[82] = tsu.cx;
  OUT[83] = tsu.width;
  OUT[84] = tsu.amp;

  for (int i = 0; i < nPieces; i++) {
    const Piece& p = P[i];
    float* o = OUT + OFF_PIECES + i * PSTRIDE;
    if (p.state == S_GONE) {
      o[0] = o[2] = 0;
      o[1] = -1000.f;
      o[3] = 0;
      o[4] = o[5] = o[6] = 0;
      o[7] = 1;
      continue;
    }
    Quat q = pieceQuat(p);
    o[0] = p.c.x;
    o[1] = p.c.y;
    o[2] = p.c.z;
    o[3] = fminf_(p.charr, 0.999f) + (p.burn > 0 ? 2.f : 0.f) + (p.wet > 0.5f ? 4.f : 0.f) +
           (p.state == S_STATIC ? 8.f : 0.f);
    o[4] = q.x;
    o[5] = q.y;
    o[6] = q.z;
    o[7] = q.w;
  }
  for (int k = 0; k < burnOut; k++) {
    const Piece& p = P[burnList[k]];
    float* o = OUT + OFF_BURN + k * 4;
    o[0] = p.c.x;
    o[1] = p.c.y;
    o[2] = p.c.z;
    o[3] = fminf_(1.f, p.burn * 0.8f) * clampf(len(p.he) * 0.6f, 0.5f, 2.2f);
  }
  if (waterActive) {
    for (int k = 0; k < GRID; k++)
      for (int i = 0; i < GRID; i++) {
        int c = k * GRID + i;
        float* o = OUT + OFF_WATER + c * 4;
        float h = Wh[c];
        if (h > 0.03f) {
          o[0] = terr[c] + Wob[c] + h;
          o[1] = h;
          o[2] = Wfoam[c];
          o[3] = fsqrt(Wu[c] * Wu[c] + Wv[c] * Wv[c]);
        } else {
          // dry: borrow the level of a wet neighbour so shorelines stay smooth
          float best = -1000.f;
          float foam = 0;
          if (i > 0 && Wh[c - 1] > 0.03f) best = fmaxf_(best, terr[c - 1] + Wh[c - 1]), foam = Wfoam[c - 1];
          if (i < GRID - 1 && Wh[c + 1] > 0.03f) best = fmaxf_(best, terr[c + 1] + Wh[c + 1]), foam = Wfoam[c + 1];
          if (k > 0 && Wh[c - GRID] > 0.03f) best = fmaxf_(best, terr[c - GRID] + Wh[c - GRID]), foam = Wfoam[c - GRID];
          if (k < GRID - 1 && Wh[c + GRID] > 0.03f) best = fmaxf_(best, terr[c + GRID] + Wh[c + GRID]), foam = Wfoam[c + GRID];
          o[0] = best > -999.f ? fminf_(best, terr[c] + (Wob[c] > 0 ? 30.f : 0.25f)) : terr[c] - 0.7f;
          o[1] = best > -999.f && Wob[c] > 0 ? 0.5f : 0.f;
          o[2] = foam;
          o[3] = 0;
        }
      }
  }
  __builtin_memcpy(OUT + OFF_TERRAIN, terr, sizeof(terr));
}

API void sim_step(float dt) {
  dt = clampf(dt, 0.0005f, 1.f / 40.f);
  simTime += dt;
  nEvents = 0;
  __builtin_memset(evCount, 0, sizeof(evCount));

  for (auto& m : meteors) {
    if (!m.active) continue;
    m.t += dt;
    float k = clampf(m.t / m.T, 0.f, 1.f);
    m.pos = m.from + (m.to - m.from) * (k * (0.55f + 0.45f * k));
    if (m.pos.y < 110.f) meteorPlough(m);
    if (m.t >= m.T) {
      m.active = false;
      meteorImpact(m);
    }
  }
  if (staticDirty) {
    rebuildStaticGrid();
    obstaclesDirty = true;
    staticDirty = false;
  }
  for (auto& b : blasts)
    if (b.active) blastStep(b, dt);
  quakeStep(dt);
  for (auto& t : tornados) tornadoStep(t, dt);
  updateFire(dt);
  resolveStructures();
  if (staticDirty) {
    rebuildStaticGrid();
    obstaclesDirty = true;
    staticDirty = false;
    // debris that was resting on something that just broke must fall
    static float wakeClock = 0;
    wakeClock += dt;
    if (wakeClock > 0.25f) {
      wakeClock = 0;
      for (int i = 0; i < bodyHigh; i++) {
        Body& bb = B[i];
        if (!bb.alive || bb.awake) continue;
        if (bb.p.y - bb.radius > groundAt(bb.p.x, bb.p.z) + 1.2f) wakeBody(i);
      }
    }
  }
  waterStep(dt);
  waterDamage(dt);
  physicsStep(dt);
  writeOutput();
}

// publish the rest state without advancing time (used right after init)
API void sim_publish() {
  nEvents = 0;
  nAwake = 0;
  writeOutput();
}
