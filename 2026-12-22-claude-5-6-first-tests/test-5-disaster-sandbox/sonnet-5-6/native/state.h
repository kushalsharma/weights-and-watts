// Global simulation state. Everything is statically allocated: no allocator, no GC pauses, flat cost.
#pragma once
#include "math.h"

// ---- world constants (mirrored in public/js/layout.js) ----
constexpr int GRID = 256;
constexpr int NCELL = GRID * GRID;
constexpr float CELL = 1.6f;
constexpr float WX0 = -204.8f;
constexpr float WZ0 = -174.8f;
constexpr float SEA = -1.5f;
constexpr float GRAV = 9.81f;

constexpr int MAXP = 24000;           // pieces
constexpr int MAXB = MAXP;            // rigid bodies
constexpr int MAXBUILD = 1200;        // structures
constexpr int MAXNB = MAXP * 18;      // adjacency entries
constexpr int MAXC = 140000;          // contacts per step
constexpr int MAXEV = 1024;           // events per step
constexpr int MAXBURNOUT = 1024;      // burning pieces reported
constexpr int MAXBURN = 900;          // simultaneously burning pieces

// output buffer layout (floats)
constexpr int HDR = 128;
constexpr int PSTRIDE = 8;
constexpr int OFF_PIECES = HDR;
constexpr int OFF_EVENTS = OFF_PIECES + MAXP * PSTRIDE;
constexpr int OFF_BURN = OFF_EVENTS + MAXEV * 8;
constexpr int OFF_WATER = OFF_BURN + MAXBURNOUT * 4;
constexpr int OFF_TERRAIN = OFF_WATER + NCELL * 4;
constexpr int OUT_SIZE = OFF_TERRAIN + NCELL;

enum Mat {
  M_CONCRETE, M_BRICK, M_GLASS, M_PLASTER, M_SLAB, M_COLUMN, M_ROOFTILE, M_METAL,
  M_WOOD, M_FOLIAGE, M_CAR, M_CONTAINER, M_BOAT, M_POLE, M_STONE, M_ROOFTOP,
  M_TANK, M_SHOPGLASS, M_COUNT
};

struct MatProps {
  float density;   // kg/m3 (bulk, pieces are hollow-ish)
  float strength;  // resistance to disaster damage
  float flam;      // chance weight to catch and pass on fire
  float friction;
  float windDrag;  // how strongly wind grabs it
};

static const MatProps MATS[M_COUNT] = {
    {1900, 1.35f, 0.25f, 0.75f, 1.0f},  // concrete wall
    {1800, 1.00f, 0.35f, 0.80f, 1.0f},  // brick
    {700, 0.30f, 0.10f, 0.45f, 1.8f},   // glass curtain wall
    {700, 0.70f, 0.80f, 0.70f, 1.5f},   // plaster house wall
    {2000, 1.60f, 0.20f, 0.75f, 0.8f},  // slab
    {2400, 2.20f, 0.10f, 0.75f, 0.6f},  // column
    {600, 0.55f, 0.70f, 0.70f, 2.2f},   // roof tiles
    {550, 0.75f, 0.15f, 0.55f, 1.9f},   // metal cladding
    {600, 0.80f, 1.00f, 0.80f, 1.0f},   // wood trunk
    {180, 0.45f, 1.20f, 0.80f, 2.4f},   // foliage
    {350, 1.00f, 0.55f, 0.55f, 1.4f},   // car
    {260, 1.00f, 0.15f, 0.55f, 1.3f},   // container
    {280, 1.00f, 0.60f, 0.50f, 1.4f},   // boat
    {900, 0.60f, 0.00f, 0.60f, 0.5f},   // pole
    {2400, 1.90f, 0.02f, 0.80f, 0.7f},  // stone
    {500, 0.80f, 0.30f, 0.60f, 1.3f},   // rooftop units
    {600, 0.90f, 1.60f, 0.60f, 0.8f},   // fuel tank
    {700, 0.28f, 0.30f, 0.45f, 1.8f},   // shop glass
};

enum PieceFlags {
  F_ANCHOR = 1,     // touches the ground: a support root
  F_FREE = 2,       // starts as a loose body (cars, boats, containers)
  F_VSUPPORT = 4,   // vertical load path (walls, columns)
  F_WALL = 8,       // blocks water while standing
};

enum PieceState { S_STATIC = 0, S_BODY = 1, S_GONE = 2 };

struct Piece {
  Vec3 he, restP;
  Quat restQ;
  int mat, building, level, flags, kind;
  float strength, mass;
  int state, body, nextInBody;
  Vec3 lp;
  Quat lq;
  // cached world box
  Vec3 c, ax, ay, az, ext;
  float damage, burn, charr, wet, hp;
  int nbStart, nbCount;
};

struct Body {
  Vec3 p, v, w;
  Quat q;
  float invM, mass;
  Sym3 invILocal, invI;
  Vec3 pv, pw;  // split-impulse position correction
  float sleepT, radius, age;
  int head, count;
  unsigned char alive, awake, touching, wake;
  unsigned char lite;  // small flying or floating fragment in a crowded scene: no debris-debris contacts
};

struct Building {
  int start, count;      // pieces are contiguous per building
  float cx, cz, baseY, height, radius;
  float resonance;       // how badly this one takes a quake
  float mass0;
  unsigned char dirty, collapsed;
  int standing;
};

struct Contact {
  int a, b;  // body indices; b = -1 for the immovable world
  int pa, pb;
  Vec3 ra, rb, n, t1, t2;
  float depth, mn, mt1, mt2, jn, jt1, jt2, jp, bounce, mu;
};

static Piece P[MAXP];
static Body B[MAXB];
static Building BLD[MAXBUILD];
static int NB[MAXNB];
static unsigned char NBREL[MAXNB];  // 0: neighbour is above me, 1: beside, 2: below
static Contact C[MAXC];

static int nPieces = 0, nBuildings = 0, nNb = 0, nContacts = 0;
static int bodyFree[MAXB];
static int nBodyFree = 0, bodyHigh = 0;

static float terr[NCELL];   // ground height
static float terr0[NCELL];  // ground height as built
static int terrainVersion = 1;

static float OUT[OUT_SIZE];
static int nEvents = 0, nDetached = 0;
static float simTime = 0.f;
static bool staticDirty = true;
static Rng rng = {0x9e3779b9u};

INL int cellX(float x) { return clampi((int)ffloor((x - WX0) / CELL), 0, GRID - 1); }
INL int cellZ(float z) { return clampi((int)ffloor((z - WZ0) / CELL), 0, GRID - 1); }

// Bilinear ground height; samples live at cell centres.
INL float groundAt(float x, float z) {
  float fx = (x - WX0) / CELL - 0.5f, fz = (z - WZ0) / CELL - 0.5f;
  fx = clampf(fx, 0.f, GRID - 1.001f);
  fz = clampf(fz, 0.f, GRID - 1.001f);
  int i = (int)fx, k = (int)fz;
  float tx = fx - i, tz = fz - k;
  const float* r = terr + k * GRID + i;
  return lerpf(lerpf(r[0], r[1], tx), lerpf(r[GRID], r[GRID + 1], tx), tz);
}
INL Vec3 groundNormal(float x, float z) {
  float e = CELL * 0.6f;
  return normalize(v3(groundAt(x - e, z) - groundAt(x + e, z), 2.f * e, groundAt(x, z - e) - groundAt(x, z + e)));
}

enum EventType { E_DETACH = 1, E_IMPACT, E_GLASS, E_IGNITE, E_SPLASH, E_STEAM, E_METEOR, E_BLAST_TANK, E_COLLAPSE };
static int evCount[12];
INL void emit(int type, Vec3 p, float s, int mat, float vx = 0.f, float vz = 0.f) {
  static const int cap[12] = {0, 260, 260, 140, 60, 10, 90, 8, 16, 24, 0, 0};
  if (nEvents >= MAXEV || evCount[type] >= cap[type]) return;
  evCount[type]++;
  float* o = OUT + OFF_EVENTS + nEvents * 8;
  o[0] = (float)type;
  o[1] = p.x;
  o[2] = p.y;
  o[3] = p.z;
  o[4] = s;
  o[5] = (float)mat;
  o[6] = vx;
  o[7] = vz;
  nEvents++;
}
