// Changing weather: cloud, rain, storm, mist and snow, with particles and lightning.
import * as THREE from 'three';
import { U } from '../render/shared.js';
import { damp, saturate } from '../core/math.js';

export const WEATHER = {
  clear: { label: 'Clear skies', cover: 0.22, dark: 0, fog: 0, rain: 0, wind: 0.42 },
  fair: { label: 'Fair', cover: 0.46, dark: 0.04, fog: 0.00005, rain: 0, wind: 0.6 },
  overcast: { label: 'Overcast', cover: 0.84, dark: 0.3, fog: 0.00028, rain: 0, wind: 0.68 },
  rain: { label: 'Rain', cover: 0.92, dark: 0.45, fog: 0.00075, rain: 0.65, wind: 0.82 },
  storm: { label: 'Storm', cover: 1.0, dark: 0.75, fog: 0.001, rain: 1.0, wind: 1.35 },
  mist: { label: 'Mist', cover: 0.45, dark: 0.08, fog: 0.0052, rain: 0, wind: 0.15 },
};

const NEXT = {
  clear: [['clear', 3], ['fair', 4], ['mist', 1]],
  fair: [['clear', 4], ['overcast', 3], ['fair', 2]],
  overcast: [['fair', 3], ['rain', 4], ['mist', 1], ['storm', 1]],
  rain: [['overcast', 4], ['storm', 2], ['fair', 2], ['mist', 1]],
  storm: [['rain', 3], ['overcast', 2]],
  mist: [['clear', 3], ['fair', 2], ['overcast', 1]],
};

const RAIN_N = 7000;
const SNOW_N = 5000;

function rainSystem() {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const off = new Float32Array(RAIN_N * 3);
  for (let i = 0; i < off.length; i++) off[i] = Math.random();
  g.setAttribute('offset', new THREE.InstancedBufferAttribute(off, 3));
  g.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uFall: { value: 0 }, uDrift: { value: new THREE.Vector2() }, uVel: { value: new THREE.Vector3() }, uLight: { value: 1 } },
    vertexShader: /* glsl */`
      attribute vec3 offset;
      uniform float uFall; uniform vec2 uDrift; uniform vec3 uVel;
      varying float vA;
      void main() {
        vec3 box = vec3( 44.0, 28.0, 44.0 );
        vec3 p = offset * box + vec3( uDrift.x, -uFall, uDrift.y );
        p = mod( p - cameraPosition + box * 0.5, box ) + cameraPosition - box * 0.5;
        vec3 dir = normalize( uVel );
        vec3 view = p - cameraPosition;
        vec3 side = normalize( cross( dir, view ) );
        float len = 0.55 + offset.x * 0.35;
        p += side * position.x * 0.0085 - dir * position.y * len;
        vA = ( 1.0 - position.y * 0.6 ) * smoothstep( 2.2, 6.0, length( view ) ) * smoothstep( 24.0, 12.0, length( view.xz ) );
        gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
      }`,
    fragmentShader: 'uniform float uLight; varying float vA; void main() { gl_FragColor = vec4( vec3( 0.62, 0.72, 0.88 ) * uLight, vA * 0.34 ); }',
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return mesh;
}

function snowSystem() {
  const g = new THREE.BufferGeometry();
  const off = new Float32Array(SNOW_N * 3);
  for (let i = 0; i < off.length; i++) off[i] = Math.random();
  g.setAttribute('position', new THREE.BufferAttribute(off, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uDrift: { value: new THREE.Vector2() }, uLight: { value: 1 }, uScale: { value: 1 } },
    vertexShader: /* glsl */`
      uniform float uTime, uScale; uniform vec2 uDrift;
      varying float vA;
      void main() {
        vec3 box = vec3( 40.0, 24.0, 40.0 );
        vec3 p = position * box + vec3( uDrift.x, -uTime * ( 1.1 + position.x * 0.6 ), uDrift.y );
        p.x += sin( uTime * 1.3 + position.z * 40.0 ) * 0.55;
        p.z += cos( uTime * 1.1 + position.y * 40.0 ) * 0.55;
        p = mod( p - cameraPosition + box * 0.5, box ) + cameraPosition - box * 0.5;
        vec4 mv = viewMatrix * vec4( p, 1.0 );
        gl_PointSize = ( 0.035 + position.y * 0.035 ) * uScale / -mv.z;
        vA = smoothstep( 0.8, 2.5, -mv.z ) * smoothstep( 22.0, 10.0, length( ( p - cameraPosition ).xz ) );
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform float uLight; varying float vA;
      void main() {
        float a = smoothstep( 0.5, 0.15, length( gl_PointCoord - 0.5 ) ) * vA;
        gl_FragColor = vec4( vec3( 0.95, 0.97, 1.0 ) * uLight, a * 0.85 );
      }`,
    transparent: true, depthWrite: false,
  });
  const points = new THREE.Points(g, mat);
  points.frustumCulled = false;
  points.renderOrder = 4;
  g.setDrawRange(0, 0);
  return points;
}

export class Weather {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.state = 'fair';
    this.until = 100;
    this.clock = 0;
    this.cover = WEATHER.fair.cover;
    this.dark = 0;
    this.fog = 0;
    this.precip = 0;
    this.wind = 0.6;
    this.windAngle = 0.6;
    this.flash = 0;
    this.snowiness = 0;
    this.rain = 0;
    this.snow = 0;
    this.coldness = 0;
    this.nextStrike = 8;
    this.strikes = [];
    this.fall = 0;
    this.drift = new THREE.Vector2();
    this.onThunder = null;
    this.rainMesh = rainSystem();
    this.snowMesh = snowSystem();
    scene.add(this.rainMesh, this.snowMesh);
    this.boltMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 7.5, 10), fog: false });
    this.bolt = null;
    this.boltTime = 0;
    this.sampleClock = 0;
    this.density = 1;
  }

  set(name, duration = 120) {
    if (!WEATHER[name]) return;
    this.state = name;
    this.until = duration;
    this.clock = 0;
  }

  get label() {
    if ((this.state === 'rain' || this.state === 'storm') && this.snowiness > 0.5) return this.state === 'storm' ? 'Blizzard' : 'Snowfall';
    return WEATHER[this.state].label;
  }

  roll(hour) {
    const options = NEXT[this.state].map(([k, w]) => [k, k === 'mist' && hour > 4 && hour < 9 ? w * 4 : w]);
    let r = Math.random() * options.reduce((s, o) => s + o[1], 0);
    for (const [k, w] of options) {
      r -= w;
      if (r <= 0) return this.set(k, 70 + Math.random() * 110);
    }
  }

  strike(player) {
    const a = Math.random() * Math.PI * 2, d = 90 + Math.random() * 380;
    const x = player.x + Math.cos(a) * d, z = player.z + Math.sin(a) * d;
    const ground = Math.max(0, this.world.height(x, z));
    const pts = [];
    let px = x + (Math.random() - 0.5) * 60, pz = z + (Math.random() - 0.5) * 60, py = ground + 240;
    pts.push(new THREE.Vector3(px, py, pz));
    for (let i = 1; i <= 10; i++) {
      const t = i / 10;
      px += (x - px) * 0.22 + (Math.random() - 0.5) * 18 * (1 - t);
      pz += (z - pz) * 0.22 + (Math.random() - 0.5) * 18 * (1 - t);
      py = ground + 240 * (1 - t);
      pts.push(new THREE.Vector3(i === 10 ? x : px, py, i === 10 ? z : pz));
    }
    this.clearBolt();
    const curve = new THREE.CurvePath();
    for (let i = 0; i < pts.length - 1; i++) curve.add(new THREE.LineCurve3(pts[i], pts[i + 1]));
    this.bolt = new THREE.Mesh(new THREE.TubeGeometry(curve, 60, 0.45 + d * 0.0016, 4), this.boltMat);
    this.scene.add(this.bolt);
    this.boltTime = 0.2;
    this.strikes.push({ t: d / 340, d });
    this.flash = 1;
  }

  clearBolt() {
    if (!this.bolt) return;
    this.scene.remove(this.bolt);
    this.bolt.geometry.dispose();
    this.bolt = null;
  }

  update(dt, camera, player, hour) {
    this.clock += dt;
    if (this.clock > this.until) this.roll(hour);
    const w = WEATHER[this.state];
    const rate = 0.16;
    this.cover = damp(this.cover, w.cover, rate, dt);
    this.dark = damp(this.dark, w.dark, rate, dt);
    this.fog = damp(this.fog, w.fog, rate, dt);
    this.precip = damp(this.precip, w.rain, 0.22, dt);
    this.wind = damp(this.wind, w.wind, rate, dt);
    this.windAngle += Math.sin(U.uTime.value * 0.013) * dt * 0.03;

    this.sampleClock -= dt;
    if (this.sampleClock <= 0) {
      this.sampleClock = 0.5;
      const ws = this.world.biomeWeights(player.x, player.z, player.y);
      this.coldTarget = saturate(ws[3] * 1.5 + saturate((player.y - 90) / 30));
    }
    this.coldness = damp(this.coldness, this.coldTarget || 0, 0.5, dt);
    this.snowiness = saturate((this.coldness - 0.25) * 2);
    this.rain = this.precip * (1 - this.snowiness);
    this.snow = this.precip * this.snowiness;

    const windX = Math.cos(this.windAngle) * this.wind, windZ = Math.sin(this.windAngle) * this.wind;
    U.uWind.value.set(windX, windZ);
    U.uWindStr.value = 0.35 + this.wind * 0.75;
    U.uCloudCover.value = this.cover;
    U.uCloudOffset.value.x = (U.uCloudOffset.value.x + windX * dt * 0.0032) % 1;
    U.uCloudOffset.value.y = (U.uCloudOffset.value.y + windZ * dt * 0.0032) % 1;
    U.uRain.value = this.rain;
    // ground soaks quickly and dries slowly
    U.uWet.value = damp(U.uWet.value, this.rain, this.rain > U.uWet.value ? 0.12 : 0.025, dt);

    const light = 0.22 + 0.78 * saturate(U.uSunDir.value.y * 2);
    const ru = this.rainMesh.material.uniforms;
    const speed = 19;
    this.fall = (this.fall + dt * speed) % 2800;
    this.drift.x = (this.drift.x + windX * dt * 6) % 4400;
    this.drift.y = (this.drift.y + windZ * dt * 6) % 4400;
    ru.uFall.value = this.fall;
    ru.uDrift.value.copy(this.drift);
    ru.uVel.value.set(windX * 6, -speed, windZ * 6);
    ru.uLight.value = light + this.flash;
    const under = camera.position.y < 0;
    this.rainMesh.geometry.instanceCount = under ? 0 : Math.floor(RAIN_N * saturate(this.rain) * this.density);
    this.rainMesh.visible = this.rainMesh.geometry.instanceCount > 0;
    const su = this.snowMesh.material.uniforms;
    su.uDrift.value.copy(this.drift).multiplyScalar(0.5);
    su.uLight.value = light + 0.15;
    const snowCount = under ? 0 : Math.floor(SNOW_N * saturate(this.snow * 1.4 + this.coldness * 0.06) * this.density);
    this.snowMesh.geometry.setDrawRange(0, snowCount);
    this.snowMesh.visible = snowCount > 0;

    // lightning
    this.flash = Math.max(0, this.flash - dt * 4.5);
    if (this.state === 'storm' && this.precip > 0.7) {
      this.nextStrike -= dt;
      if (this.nextStrike <= 0) {
        this.nextStrike = 6 + Math.random() * 14;
        this.strike(player);
      }
    }
    if (this.bolt) {
      this.boltTime -= dt;
      this.bolt.visible = this.boltTime > 0.12 || (this.boltTime > 0 && this.boltTime < 0.07);
      if (this.boltTime <= 0) this.clearBolt();
    }
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const s = this.strikes[i];
      s.t -= dt;
      if (s.t <= 0) {
        if (this.onThunder) this.onThunder(s.d);
        this.strikes.splice(i, 1);
      }
    }
  }
}
