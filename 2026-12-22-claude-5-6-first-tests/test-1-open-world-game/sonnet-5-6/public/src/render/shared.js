// Uniforms shared by every material, the atmospheric fog override, and the material patcher
// that adds wind, cloud shadows, wetness and level-of-detail fading to three.js materials.
import * as THREE from 'three';

export const U = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() },
  uSunColor: { value: new THREE.Color(1, 0.95, 0.85) },
  uSunFog: { value: new THREE.Color(0, 0, 0) },
  uWind: { value: new THREE.Vector2(0.8, 0.4) },
  uWindStr: { value: 0.5 },
  uWet: { value: 0 },
  uCloudShadow: { value: 0.35 },
  uCloudCover: { value: 0.35 },
  uCloudOffset: { value: new THREE.Vector2() },
  uPlayer: { value: new THREE.Vector3() },
  uTreeLod: { value: 190 },
  uGrassRadius: { value: 58 },
  uNoise: { value: null },
  uLeafGlow: { value: 1 },
  uZenith: { value: new THREE.Color(0.1, 0.3, 0.7) },
  uHorizon: { value: new THREE.Color(0.6, 0.75, 0.9) },
  uRain: { value: 0 },
};

const FOG_APPLY = /* glsl */`
  float fogDist = length( vFogRay );
  float fogY = cameraPosition.y + vFogRay.y;
  float fogH = fogDensity * fogDist * mix( 1.0, 0.42, smoothstep( 25.0, 190.0, fogY ) );
  float fogFactor = max( 1.0 - exp( - fogH * fogH ), smoothstep( 1500.0, 2300.0, fogDist ) );
  float sunAmt = pow( max( dot( vFogRay / max( fogDist, 0.001 ), uSunDir ), 0.0 ), 5.0 );
  vec3 fogTint = fogColor + uSunFog * sunAmt;
`;

export function installFog() {
  THREE.ShaderChunk.fog_pars_vertex = /* glsl */`
#ifdef USE_FOG
  varying vec3 vFogRay;
#endif`;
  THREE.ShaderChunk.fog_vertex = /* glsl */`
#ifdef USE_FOG
  vFogRay = transpose( mat3( viewMatrix ) ) * mvPosition.xyz;
#endif`;
  THREE.ShaderChunk.fog_pars_fragment = /* glsl */`
#ifdef USE_FOG
  uniform vec3 fogColor;
  uniform float fogDensity;
  uniform vec3 uSunDir;
  uniform vec3 uSunFog;
  varying vec3 vFogRay;
#endif`;
  THREE.ShaderChunk.fog_fragment = `
#ifdef USE_FOG
${FOG_APPLY}
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogTint, fogFactor );
#endif`;
}

const CLOUD_SHADE = /* glsl */`
  uniform sampler2D uNoise;
  uniform vec2 uCloudOffset;
  uniform float uCloudCover;
  uniform float uCloudShadow;
  float cloudShade( vec2 p ) {
    vec2 q = p * 0.0016 + uCloudOffset;
    float c = texture2D( uNoise, q ).r * 0.72 + texture2D( uNoise, q * 2.7 ).g * 0.28;
    return 1.0 - uCloudShadow * smoothstep( 0.62 - uCloudCover * 0.34, 0.80 - uCloudCover * 0.3, c );
  }
`;

// opts: { sway, grass, leaves, fade: 'near'|'far', terrain, shade (default true), wet (default true) }
export function patch(material, opts = {}) {
  const o = { shade: true, wet: true, ...opts };
  material.onBeforeCompile = (shader) => {
    for (const k in U) shader.uniforms[k] = U[k];
    let vs = shader.vertexShader;
    let fs = shader.fragmentShader;

    const head = [
      'varying vec3 vWorld;',
      'uniform float uTime;',
      'uniform vec2 uWind;',
      'uniform float uWindStr;',
      'uniform vec3 uPlayer;',
      'uniform float uTreeLod;',
      'uniform float uGrassRadius;',
    ];
    if (o.sway) head.push('attribute float aSway;', 'attribute float aTint;');
    if (o.fade) head.push('varying float vFade;');
    if (o.terrain) head.push('varying vec3 vWorldNormal;');
    vs = vs.replace('#include <common>', '#include <common>\n' + head.join('\n'));

    if (o.sway) {
      // instance colour tints foliage only, never the trunk
      vs = vs.replace('#include <color_vertex>', /* glsl */`
        #include <color_vertex>
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb = color.rgb * mix( vec3( 1.0 ), instanceColor.rgb, aTint );
        #endif`);
    }

    let body = /* glsl */`
      vec4 wp = vec4( transformed, 1.0 );
      #ifdef USE_INSTANCING
        wp = instanceMatrix * wp;
        vec3 iOrigin = ( modelMatrix * vec4( instanceMatrix[ 3 ].xyz, 1.0 ) ).xyz;
      #else
        vec3 iOrigin = ( modelMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
      #endif
      wp = modelMatrix * wp;
    `;
    if (o.sway) {
      body += /* glsl */`
        float ph = dot( iOrigin.xz, vec2( 0.11, 0.17 ) );
        float gust = sin( uTime * 1.4 + ph ) * 0.55 + sin( uTime * 3.3 + ph * 2.1 + wp.y ) * 0.2 + 0.45;
        wp.xz += uWind * gust * uWindStr * aSway * 0.42;
        wp.y += sin( uTime * 4.0 + wp.x * 2.0 + wp.z ) * 0.025 * aSway * uWindStr;
      `;
    }
    if (o.grass) {
      body += /* glsl */`
        float bend = clamp( position.y * 1.7, 0.0, 1.0 );
        bend *= bend;
        float ph = dot( wp.xz, vec2( 0.19, 0.23 ) );
        float wave = sin( uTime * 2.1 - dot( wp.xz, normalize( uWind + 0.0001 ) ) * 0.33 ) * 0.5 + 0.5;
        wp.xz += uWind * ( 0.08 + wave * 0.34 + sin( uTime * 3.7 + ph ) * 0.06 ) * uWindStr * bend;
        vec2 away = wp.xz - uPlayer.xz;
        float dp = length( away );
        float push = ( 1.0 - smoothstep( 0.25, 1.15, dp ) ) * step( abs( wp.y - uPlayer.y ), 2.0 );
        wp.xz += ( away / max( dp, 0.05 ) ) * push * bend * 0.6;
        wp.y -= push * bend * 0.22;
        float dist = distance( wp.xz, cameraPosition.xz );
        wp.y -= position.y * smoothstep( uGrassRadius * 0.68, uGrassRadius, dist ) * 1.15;
      `;
    }
    body += /* glsl */`
      vWorld = wp.xyz;
      vec4 mvPosition = viewMatrix * wp;
      gl_Position = projectionMatrix * mvPosition;
    `;
    if (o.fade) {
      const near = o.fade === 'near';
      body += /* glsl */`
        float lodD = distance( iOrigin.xz, cameraPosition.xz );
        vFade = smoothstep( uTreeLod - 14.0, uTreeLod + 14.0, lodD );
        if ( ${near ? 'vFade >= 1.0' : 'vFade <= 0.0'} ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
      `;
    }
    vs = vs.replace('#include <project_vertex>', body);
    if (o.terrain) {
      vs = vs.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n vWorldNormal = objectNormal;');
    }

    const fhead = ['varying vec3 vWorld;', 'uniform float uTime;', 'uniform float uWet;', CLOUD_SHADE];
    if (o.fade) fhead.push('varying float vFade;');
    if (o.terrain) fhead.push('varying vec3 vWorldNormal;');
    // (the fog chunk declares uSunDir when fog is compiled in)
    if (o.leaves) fhead.push('uniform vec3 uSunColor;', 'uniform float uLeafGlow;', '#ifndef USE_FOG', 'uniform vec3 uSunDir;', '#endif');
    if (o.clearView) fhead.push('uniform vec3 uPlayer;');
    fs = fs.replace('#include <common>', '#include <common>\n' + fhead.join('\n'));
    if (o.clearView) {
      // dither away foliage that would sit in front of the lens or between it and the traveller
      fs = fs.replace('#include <map_fragment>', /* glsl */`
        {
          vec3 ray = vWorld - cameraPosition;
          vec3 toPlayer = uPlayer + vec3( 0.0, 1.1, 0.0 ) - cameraPosition;
          float along = dot( ray, toPlayer ) / max( dot( toPlayer, toPlayer ), 0.01 );
          float keep = smoothstep( 1.4, 3.6, length( ray ) );
          if ( along > 0.0 && along < 0.94 && dot( toPlayer, toPlayer ) < 400.0 ) keep = min( keep, smoothstep( 0.7, 1.9, length( ray - toPlayer * along ) ) );
          if ( keep < 1.0 && fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) >= keep ) discard;
        }
        #include <map_fragment>`);
    }

    let color = '#include <color_fragment>\n';
    if (o.terrain) {
      color += /* glsl */`
        vec3 wn = normalize( vWorldNormal );
        float steep = 1.0 - smoothstep( 0.66, 0.86, wn.y );
        vec4 nA = texture2D( uNoise, vWorld.xz * 0.071 );
        vec4 nB = texture2D( uNoise, vWorld.xz * 0.49 );
        float camD = distance( vWorld, cameraPosition );
        float fineK = 1.0 - smoothstep( 25.0, 90.0, camD );
        float det = ( nA.g - 0.5 ) * 0.46 + ( nB.b - 0.5 ) * 0.42 * fineK;
        if ( steep > 0.01 ) {
          vec2 sideUv = abs( wn.x ) > abs( wn.z ) ? vWorld.zy : vWorld.xy;
          vec4 nS = texture2D( uNoise, sideUv * vec2( 0.031, 0.19 ) );
          vec4 nT = texture2D( uNoise, sideUv * 0.17 );
          det = mix( det, ( nS.r - 0.5 ) * 0.46 + ( nT.b - 0.5 ) * 0.42, steep );
          // grain and hairline cracks, so a rock face still reads as rock at arm's length
          float grain = texture2D( uNoise, sideUv * 0.83 ).g - 0.5;
          float crack = 1.0 - smoothstep( 0.0, 0.07, abs( texture2D( uNoise, sideUv * vec2( 0.23, 0.11 ) ).r - 0.5 ) );
          det += ( grain * 0.5 - crack * 0.24 ) * steep * fineK;
        }
        diffuseColor.rgb *= 1.0 + det;
        float dry = texture2D( uNoise, vWorld.xz * 0.0137 ).a - 0.5;
        diffuseColor.rgb *= vec3( 1.0 + dry * 0.18, 1.0 + dry * 0.06, 1.0 - dry * 0.14 );
      `;
    }
    if (o.wet) color += 'diffuseColor.rgb *= 1.0 - uWet * 0.34;\n';
    fs = fs.replace('#include <color_fragment>', color);

    if (o.leaves) {
      fs = fs.replace('#include <map_fragment>', /* glsl */`
        #include <map_fragment>
        #ifdef USE_MAP
          vec2 tuv = vMapUv * 1024.0;
          float mip = 0.5 * log2( max( dot( dFdx( tuv ), dFdx( tuv ) ), dot( dFdy( tuv ), dFdy( tuv ) ) ) + 0.0001 );
          diffuseColor.a *= 1.0 + max( mip, 0.0 ) * 0.28;
        #endif`);
      // keep the soft "volume" normals on both sides of a leaf card
      fs = fs.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize( vNormal );');
      fs = fs.replace('#include <emissivemap_fragment>', /* glsl */`
        #include <emissivemap_fragment>
        vec3 toFrag = normalize( vWorld - cameraPosition );
        float through = pow( max( dot( toFrag, uSunDir ), 0.0 ), 3.0 );
        totalEmissiveRadiance += diffuseColor.rgb * uSunColor * ( through * 0.55 + 0.045 ) * uLeafGlow;`);
    }
    if (o.terrain) {
      // a little bumpiness from the noise texture
      fs = fs.replace('#include <normal_fragment_maps>', /* glsl */`
        #include <normal_fragment_maps>
        {
          float bk = 1.0 - smoothstep( 20.0, 70.0, distance( vWorld, cameraPosition ) );
          if ( bk > 0.0 ) {
            vec2 p = vWorld.xz * 0.23;
            float e = 1.0 / 256.0;
            float h0 = texture2D( uNoise, p ).g;
            float hx = texture2D( uNoise, p + vec2( e, 0.0 ) ).g - h0;
            float hz = texture2D( uNoise, p + vec2( 0.0, e ) ).g - h0;
            vec3 bumpW = vec3( -hx, 0.0, -hz ) * 2.4 * bk;
            normal = normalize( normal + mat3( viewMatrix ) * bumpW );
          }
        }`);
    }
    if (o.shade) {
      fs = fs.replace('#include <lights_fragment_end>', /* glsl */`
        #include <lights_fragment_end>
        reflectedLight.directDiffuse *= cloudShade( vWorld.xz );`);
    }
    if (o.fade) {
      const near = o.fade === 'near';
      fs = fs.replace('#include <clipping_planes_fragment>', /* glsl */`
        #include <clipping_planes_fragment>
        float dith = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
        if ( ${near ? 'dith < vFade' : 'dith >= vFade'} ) discard;`);
    }
    shader.vertexShader = vs;
    shader.fragmentShader = fs;
  };
  material.customProgramCacheKey = () => 'sw:' + JSON.stringify(o);
  return material;
}

export function lambert(params, opts) {
  return patch(new THREE.MeshLambertMaterial(params), opts);
}
