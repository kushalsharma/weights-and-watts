// GLSL shared by every surface: noise, sky, sun + shadow, fire light, fog.
export const NOISE = /* glsl */ `
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float hash13(vec3 p3){ p3 = fract(p3 * .1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash12(i), hash12(i+vec2(1,0)), f.x), mix(hash12(i+vec2(0,1)), hash12(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for(int i=0;i<4;i++){ s += a*vnoise(p); p = p*2.03 + 17.1; a *= .5; } return s; }
`;

export const SKY = /* glsl */ `
uniform vec3 uSunDir;
uniform float uStorm;
vec3 skyColor(vec3 d){
  float h = max(d.y, 0.0);
  vec3 zen = vec3(0.10, 0.27, 0.66), mid = vec3(0.32, 0.55, 0.86), hor = vec3(0.90, 0.74, 0.60);
  vec3 c = mix(hor, mid, smoothstep(0.0, 0.22, h));
  c = mix(c, zen, smoothstep(0.18, 0.75, h));
  float s = max(dot(d, uSunDir), 0.0);
  c += vec3(1.0, 0.62, 0.30) * (pow(s, 6.0) * 0.28 + pow(s, 64.0) * 0.5);
  c = mix(c, vec3(0.16, 0.17, 0.19) + vec3(0.05)*h, uStorm * 0.85);
  return c;
}
`;

export const LIGHT = /* glsl */ `
uniform vec3 uSunColor;
uniform vec3 uAmbSky;
uniform vec3 uAmbGround;
uniform highp sampler2DShadow uShadowMap;
uniform mat4 uShadowMatrix;
uniform float uShadowTexel;
uniform float uFogDensity;
uniform vec4 uLightPos[8];
uniform vec3 uLightColor[8];

float shadowAt(vec3 wp, vec3 n){
  vec4 sc = uShadowMatrix * vec4(wp + n * 0.16, 1.0);
  vec3 p = sc.xyz;
  if (p.x <= 0.0 || p.x >= 1.0 || p.y <= 0.0 || p.y >= 1.0 || p.z >= 1.0) return 1.0;
  float t = uShadowTexel;
  float z = p.z - 0.0004;
  float s = texture(uShadowMap, vec3(p.xy + vec2(-0.7, -0.3)*t, z))
          + texture(uShadowMap, vec3(p.xy + vec2( 0.3, -0.7)*t, z))
          + texture(uShadowMap, vec3(p.xy + vec2( 0.7,  0.3)*t, z))
          + texture(uShadowMap, vec3(p.xy + vec2(-0.3,  0.7)*t, z));
  return s * 0.25;
}
vec3 pointLights(vec3 wp, vec3 n){
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    float r = uLightPos[i].w;
    if (r <= 0.0) continue;
    vec3 L = uLightPos[i].xyz - wp;
    float d = length(L);
    float a = clamp(1.0 - d / r, 0.0, 1.0);
    if (a <= 0.0) continue;
    sum += uLightColor[i] * a * a * (0.25 + 0.75 * max(dot(n, L / max(d, 0.01)), 0.0));
  }
  return sum;
}
vec3 shade(vec3 albedo, vec3 n, vec3 wp, float ao){
  float ndl = max(dot(n, uSunDir), 0.0);
  float sh = ndl > 0.0 ? shadowAt(wp, n) : 0.0;
  vec3 amb = mix(uAmbGround, uAmbSky, n.y * 0.5 + 0.5);
  // warm bounce off the sunlit city
  amb += uSunColor * 0.045 * max(dot(n, vec3(-uSunDir.x, 0.25, -uSunDir.z)), 0.0);
  return albedo * (uSunColor * ndl * sh + amb * ao + pointLights(wp, n));
}
vec3 applyFog(vec3 col, vec3 wp){
  vec3 v = wp - cameraPosition;
  float d = length(v);
  float f = 1.0 - exp(-max(d - 180.0, 0.0) * uFogDensity);
  vec3 dir = v / max(d, 0.001);
  vec3 fc = skyColor(normalize(vec3(dir.x, 0.035, dir.z)));
  return mix(col, fc, f);
}
`;

// Ground shaking: the same field moves terrain and standing buildings so they stay together.
export const QUAKE = /* glsl */ `
uniform vec4 uQuake; // epicentre x, z, time, amplitude
vec3 quakeOffset(vec3 p){
  if (uQuake.w <= 0.0) return vec3(0.0);
  vec2 d = p.xz - uQuake.xy;
  float r = length(d);
  float t = uQuake.z - r / 130.0;
  if (t <= 0.0) return vec3(0.0);
  float a = uQuake.w / (1.0 + pow(r / 95.0, 2.0)) * smoothstep(0.0, 1.0, t);
  float sway = 1.0 + max(p.y, 0.0) * 0.09;
  return vec3(sin(t * 17.0 + p.z * 0.05) * 0.26 + sin(t * 7.3) * 0.16,
              sin(t * 21.0 + p.x * 0.21 + p.z * 0.17) * 0.11 / sway,
              cos(t * 14.0 + p.x * 0.06) * 0.24) * a * sway;
}
`;

export const QUAT = /* glsl */ `
vec3 qrot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
`;
