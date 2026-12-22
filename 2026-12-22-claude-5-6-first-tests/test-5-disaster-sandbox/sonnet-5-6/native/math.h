// Minimal math for the simulation core. No libc: it builds freestanding for wasm and natively for tests.
#pragma once

#define INL inline __attribute__((always_inline))

INL float fsqrt(float x) { return __builtin_sqrtf(x); }
INL float fabsf_(float x) { return __builtin_fabsf(x); }
INL float ffloor(float x) { return __builtin_floorf(x); }
INL float fminf_(float a, float b) { return a < b ? a : b; }
INL float fmaxf_(float a, float b) { return a > b ? a : b; }
INL int imin(int a, int b) { return a < b ? a : b; }
INL int imax(int a, int b) { return a > b ? a : b; }
INL float clampf(float x, float a, float b) { return x < a ? a : (x > b ? b : x); }
INL int clampi(int x, int a, int b) { return x < a ? a : (x > b ? b : x); }
INL float lerpf(float a, float b, float t) { return a + (b - a) * t; }
INL float smooth01(float t) { t = clampf(t, 0.f, 1.f); return t * t * (3.f - 2.f * t); }

constexpr float PI_F = 3.14159265358979f;

INL float fsin(float x) {
  const float inv2pi = 0.15915494309f;
  float k = ffloor(x * inv2pi + 0.5f);
  x -= k * 6.28318530718f;
  if (x > 1.57079632679f) x = PI_F - x;
  if (x < -1.57079632679f) x = -PI_F - x;
  float x2 = x * x;
  return x * (1.f + x2 * (-0.16666667f + x2 * (0.0083333f + x2 * (-0.0001984f + x2 * 0.0000027f))));
}
INL float fcos(float x) { return fsin(x + 1.57079632679f); }

struct Vec3 {
  float x, y, z;
};
INL Vec3 v3(float x, float y, float z) { return Vec3{x, y, z}; }
INL Vec3 operator+(Vec3 a, Vec3 b) { return v3(a.x + b.x, a.y + b.y, a.z + b.z); }
INL Vec3 operator-(Vec3 a, Vec3 b) { return v3(a.x - b.x, a.y - b.y, a.z - b.z); }
INL Vec3 operator-(Vec3 a) { return v3(-a.x, -a.y, -a.z); }
INL Vec3 operator*(Vec3 a, float s) { return v3(a.x * s, a.y * s, a.z * s); }
INL Vec3 operator*(float s, Vec3 a) { return a * s; }
INL void operator+=(Vec3& a, Vec3 b) { a.x += b.x; a.y += b.y; a.z += b.z; }
INL void operator-=(Vec3& a, Vec3 b) { a.x -= b.x; a.y -= b.y; a.z -= b.z; }
INL void operator*=(Vec3& a, float s) { a.x *= s; a.y *= s; a.z *= s; }
INL float dot(Vec3 a, Vec3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
INL Vec3 cross(Vec3 a, Vec3 b) { return v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
INL float len2(Vec3 a) { return dot(a, a); }
INL float len(Vec3 a) { return fsqrt(dot(a, a)); }
INL Vec3 normalize(Vec3 a) {
  float l = len(a);
  return l > 1e-8f ? a * (1.f / l) : v3(0, 1, 0);
}

struct Quat {
  float x, y, z, w;
};
INL Quat qmul(Quat a, Quat b) {
  return Quat{a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
              a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
              a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
              a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z};
}
INL Quat qnorm(Quat q) {
  float l = fsqrt(q.x * q.x + q.y * q.y + q.z * q.z + q.w * q.w);
  if (!(l > 1e-8f)) return Quat{0, 0, 0, 1};
  float i = 1.f / l;
  return Quat{q.x * i, q.y * i, q.z * i, q.w * i};
}
// Columns of the rotation matrix.
INL void qaxes(Quat q, Vec3& ax, Vec3& ay, Vec3& az) {
  float x2 = q.x + q.x, y2 = q.y + q.y, z2 = q.z + q.z;
  float xx = q.x * x2, xy = q.x * y2, xz = q.x * z2;
  float yy = q.y * y2, yz = q.y * z2, zz = q.z * z2;
  float wx = q.w * x2, wy = q.w * y2, wz = q.w * z2;
  ax = v3(1.f - (yy + zz), xy + wz, xz - wy);
  ay = v3(xy - wz, 1.f - (xx + zz), yz + wx);
  az = v3(xz + wy, yz - wx, 1.f - (xx + yy));
}

// Symmetric 3x3 matrix.
struct Sym3 {
  float xx, yy, zz, xy, xz, yz;
};
INL Vec3 mul(const Sym3& m, Vec3 v) {
  return v3(m.xx * v.x + m.xy * v.y + m.xz * v.z, m.xy * v.x + m.yy * v.y + m.yz * v.z,
            m.xz * v.x + m.yz * v.y + m.zz * v.z);
}
// R * M * R^T where R has columns ax, ay, az.
INL Sym3 rotateSym(const Sym3& m, Vec3 ax, Vec3 ay, Vec3 az) {
  // T = R * M
  Vec3 t0 = ax * m.xx + ay * m.xy + az * m.xz;
  Vec3 t1 = ax * m.xy + ay * m.yy + az * m.yz;
  Vec3 t2 = ax * m.xz + ay * m.yz + az * m.zz;
  Sym3 r;
  r.xx = t0.x * ax.x + t1.x * ay.x + t2.x * az.x;
  r.yy = t0.y * ax.y + t1.y * ay.y + t2.y * az.y;
  r.zz = t0.z * ax.z + t1.z * ay.z + t2.z * az.z;
  r.xy = t0.x * ax.y + t1.x * ay.y + t2.x * az.y;
  r.xz = t0.x * ax.z + t1.x * ay.z + t2.x * az.z;
  r.yz = t0.y * ax.z + t1.y * ay.z + t2.y * az.z;
  return r;
}
INL Sym3 inverseSym(const Sym3& m) {
  float c0 = m.yy * m.zz - m.yz * m.yz;
  float c1 = m.xz * m.yz - m.xy * m.zz;
  float c2 = m.xy * m.yz - m.xz * m.yy;
  float det = m.xx * c0 + m.xy * c1 + m.xz * c2;
  float id = fabsf_(det) > 1e-12f ? 1.f / det : 0.f;
  Sym3 r;
  r.xx = c0 * id;
  r.xy = c1 * id;
  r.xz = c2 * id;
  r.yy = (m.xx * m.zz - m.xz * m.xz) * id;
  r.yz = (m.xy * m.xz - m.xx * m.yz) * id;
  r.zz = (m.xx * m.yy - m.xy * m.xy) * id;
  return r;
}

struct Rng {
  unsigned s;
  INL unsigned next() {
    s ^= s << 13;
    s ^= s >> 17;
    s ^= s << 5;
    return s;
  }
  INL float f() { return (next() >> 8) * (1.f / 16777216.f); }
  INL float r(float a, float b) { return a + (b - a) * f(); }
  INL Vec3 dir() {
    Vec3 v = v3(r(-1, 1), r(-1, 1), r(-1, 1));
    return normalize(v);
  }
};
