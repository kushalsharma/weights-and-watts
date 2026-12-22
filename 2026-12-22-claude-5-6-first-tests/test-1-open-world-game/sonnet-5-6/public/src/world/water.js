// The water surface: ripples, sky reflection, sun glitter, depth tint, shore foam and rain rings.
import * as THREE from 'three';
import { U } from '../render/shared.js';

const vertex = /* glsl */`
attribute float depth;
uniform float uTime;
varying float vDepth;
varying vec3 vWorld;
void main() {
  vec4 wp = modelMatrix * vec4( position, 1.0 );
  float k = clamp( depth * 0.8, 0.0, 1.0 );
  wp.y += ( sin( wp.x * 0.31 + uTime * 1.25 ) * 0.05 + sin( wp.z * 0.23 - uTime * 0.95 + wp.x * 0.11 ) * 0.055 ) * k;
  vWorld = wp.xyz;
  vDepth = depth;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const fragment = /* glsl */`
uniform float uTime, uRain, uCloudCover, uCloudShadow, fogDensity;
uniform vec3 uSunDir, uSunColor, uSunFog, uZenith, uHorizon, fogColor;
uniform vec2 uWind, uCloudOffset;
uniform sampler2D uNormals, uNoise;
varying float vDepth;
varying vec3 vWorld;

float hash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }

vec2 rainRipple( vec2 p, float t ) {
  vec2 cell = floor( p );
  vec2 sum = vec2( 0.0 );
  for ( int j = -1; j <= 1; j ++ ) {
    for ( int i = -1; i <= 1; i ++ ) {
      vec2 c = cell + vec2( float( i ), float( j ) );
      float h = hash( c );
      vec2 centre = c + vec2( hash( c + 3.1 ), hash( c + 7.7 ) );
      float life = fract( t * ( 0.8 + h * 0.5 ) + h );
      vec2 d = p - centre;
      float r = length( d );
      float ring = sin( ( r - life * 1.1 ) * 26.0 ) * smoothstep( 0.16, 0.0, abs( r - life * 1.1 ) );
      sum += d / max( r, 0.001 ) * ring * ( 1.0 - life );
    }
  }
  return sum;
}

void main() {
  vec3 toEye = cameraPosition - vWorld;
  float dist = length( toEye );
  vec3 V = toEye / dist;
  float wind = length( uWind );
  vec2 flow = uWind * uTime * 0.012;
  vec2 n1 = texture2D( uNormals, vWorld.xz * 0.043 + flow + vec2( uTime * 0.008, 0.0 ) ).xy * 2.0 - 1.0;
  vec2 n2 = texture2D( uNormals, vWorld.xz * 0.117 - flow * 1.7 + vec2( 0.0, uTime * 0.021 ) ).xy * 2.0 - 1.0;
  vec2 n3 = texture2D( uNormals, vWorld.xz * 0.011 + flow * 0.4 ).xy * 2.0 - 1.0;
  float calm = 0.55 + wind * 0.5;
  float fade = 1.0 / ( 1.0 + dist * 0.006 );
  vec2 slope = ( n1 * 0.2 + n2 * 0.14 ) * calm * fade + n3 * 0.09;
  if ( uRain > 0.02 && dist < 55.0 ) slope += rainRipple( vWorld.xz * 1.3, uTime ) * 0.34 * uRain * ( 1.0 - dist / 55.0 );
  vec3 N = normalize( vec3( slope.x, 1.0, slope.y ) );

  float shadeQ = texture2D( uNoise, vWorld.xz * 0.0016 + uCloudOffset ).r;
  float shade = 1.0 - uCloudShadow * smoothstep( 0.62 - uCloudCover * 0.34, 0.80 - uCloudCover * 0.3, shadeQ );
  float day = clamp( uSunDir.y * 3.0 + 0.15, 0.0, 1.0 );
  vec3 color;
  float alpha;

  if ( cameraPosition.y < 0.0 ) {
    // seen from below: a bright window straight up, mirror-dark towards the edges
    vec3 up = normalize( -toEye );
    float window = smoothstep( 0.55, 0.82, up.y + slope.x * 0.6 + slope.y * 0.6 );
    color = mix( vec3( 0.012, 0.09, 0.11 ) * ( 0.2 + day ), uHorizon * 0.8 + uSunColor * 0.15 * day, window );
    alpha = mix( 0.92, 0.55, window );
  } else {
    float ndv = clamp( dot( N, V ), 0.0, 1.0 );
    float fres = 0.025 + 0.975 * pow( 1.0 - ndv, 5.0 );
    vec3 R = reflect( -V, N );
    R.y = abs( R.y );
    vec3 sky = mix( uHorizon, uZenith, pow( clamp( R.y, 0.0, 1.0 ), 0.55 ) );
    float cl = texture2D( uNoise, R.xz / ( R.y + 0.2 ) * 0.11 + uCloudOffset * 2.0 ).r;
    sky = mix( sky, uHorizon * 1.15, smoothstep( 0.72 - uCloudCover * 0.4, 0.9 - uCloudCover * 0.3, cl ) * 0.6 );
    float spec = pow( max( dot( R, uSunDir ), 0.0 ), 420.0 ) * 9.0 + pow( max( dot( R, uSunDir ), 0.0 ), 60.0 ) * 0.25;
    float d = max( vDepth, 0.0 );
    float murk = 1.0 - exp( -d * 0.42 / max( ndv, 0.35 ) );
    vec3 shallow = vec3( 0.09, 0.34, 0.3 );
    vec3 deep = vec3( 0.006, 0.055, 0.095 );
    vec3 body = mix( shallow, deep, smoothstep( 0.2, 0.95, murk ) ) * ( 0.16 + day * 0.92 ) * ( 0.75 + 0.25 * shade );
    color = mix( body, sky, fres ) + uSunColor * spec * shade * step( 0.0, uSunDir.y ) * ( 1.0 - uCloudCover * 0.75 );
    alpha = clamp( mix( 0.18, 0.95, murk ) + fres, 0.0, 1.0 );

    // foam lapping at the shore
    float fn = texture2D( uNoise, vWorld.xz * 0.14 + flow * 3.0 ).g;
    float edge = 1.0 - smoothstep( 0.0, 0.34, d + ( fn - 0.5 ) * 0.36 );
    float lines = smoothstep( 0.55, 0.95, sin( d * 11.0 - uTime * 1.9 + fn * 7.0 ) * 0.5 + 0.5 ) * ( 1.0 - smoothstep( 0.08, 0.8, d ) );
    float foam = clamp( edge * 0.62 + lines * 0.4, 0.0, 1.0 ) * smoothstep( 0.3, 0.62, texture2D( uNoise, vWorld.xz * 0.61 ).b + edge * 0.35 );
    color = mix( color, ( vec3( 0.55 ) + uSunColor * 0.3 ) * ( 0.12 + day * 0.9 ), foam * 0.85 );
    alpha = max( alpha, foam * 0.85 );
    alpha *= smoothstep( -0.12, 0.08, vDepth );
  }

  float fogH = fogDensity * dist;
  float fogFactor = max( 1.0 - exp( -fogH * fogH ), smoothstep( 1500.0, 2300.0, dist ) );
  float sunAmt = pow( max( dot( -V, uSunDir ), 0.0 ), 5.0 );
  color = mix( color, fogColor + uSunFog * sunAmt, fogFactor );
  alpha = max( alpha, fogFactor );
  gl_FragColor = vec4( color, alpha );
}`;

export function createWaterMaterial(normals) {
  const uniforms = {
    fogColor: { value: new THREE.Color() },
    fogDensity: { value: 0.001 },
    uNormals: { value: normals },
  };
  for (const k of ['uTime', 'uRain', 'uCloudCover', 'uCloudShadow', 'uSunDir', 'uSunColor', 'uSunFog',
    'uZenith', 'uHorizon', 'uWind', 'uCloudOffset', 'uNoise']) uniforms[k] = U[k];
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    side: THREE.DoubleSide,
    fog: true,
  });
}
