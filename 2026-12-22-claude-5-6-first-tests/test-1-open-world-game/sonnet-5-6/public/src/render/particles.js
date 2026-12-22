// CPU particles (fire, smoke, sparks, spray, petals) plus a small pool of moving point lights.
import * as THREE from 'three';

const MAX = 2200;

const vs = /* glsl */`
attribute float size; attribute vec4 tint;
uniform float uScale;
varying vec4 vTint;
varying vec3 vFogRay;
void main() {
  vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = min( size * uScale / max( 0.1, -mvPosition.z ), 220.0 );
  vTint = tint;
  vTint.a *= smoothstep( 0.4, 1.4, -mvPosition.z );
}`;
const fs = /* glsl */`
varying vec4 vTint;
void main() {
  float d = length( gl_PointCoord - 0.5 );
  float a = smoothstep( 0.5, 0.05, d ) * vTint.a;
  if ( a < 0.004 ) discard;
  gl_FragColor = vec4( vTint.rgb, a );
}`;

class Layer {
  constructor(scene, blending, scale) {
    this.pos = new Float32Array(MAX * 3);
    this.size = new Float32Array(MAX);
    this.tint = new Float32Array(MAX * 4);
    this.items = [];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('tint', new THREE.BufferAttribute(this.tint, 4).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { uScale: scale }, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, blending,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
  }

  update(dt, windX, windZ) {
    const list = this.items;
    let n = 0;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      p.age += dt;
      if (p.age >= p.life) continue;
      p.vy += p.lift * dt;
      const drag = Math.exp(-p.drag * dt);
      p.vx *= drag; p.vy *= drag; p.vz *= drag;
      p.x += (p.vx + windX * p.wind) * dt;
      p.y += p.vy * dt;
      p.z += (p.vz + windZ * p.wind) * dt;
      if (p.sway) {
        p.x += Math.sin(p.age * 3 + p.phase) * p.sway * dt;
        p.z += Math.cos(p.age * 2.3 + p.phase) * p.sway * dt;
      }
      list[n] = p;
      const k = p.age / p.life;
      this.pos[n * 3] = p.x; this.pos[n * 3 + 1] = p.y; this.pos[n * 3 + 2] = p.z;
      this.size[n] = p.size * (1 + p.grow * k);
      const fade = Math.min(1, k * 6) * (1 - k);
      this.tint[n * 4] = p.color[0]; this.tint[n * 4 + 1] = p.color[1]; this.tint[n * 4 + 2] = p.color[2];
      this.tint[n * 4 + 3] = p.alpha * fade * 1.4;
      n++;
    }
    list.length = n;
    const g = this.points.geometry;
    g.setDrawRange(0, n);
    for (const name of ['position', 'size', 'tint']) {
      const a = g.getAttribute(name);
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * a.itemSize);
      a.needsUpdate = true;
    }
  }
}

export class Particles {
  constructor(scene) {
    this.scale = { value: 600 };
    this.glow = new Layer(scene, THREE.AdditiveBlending, this.scale);
    this.soft = new Layer(scene, THREE.NormalBlending, this.scale);
    this.emitters = new Set();
  }

  spawn(layer, x, y, z, { vx = 0, vy = 0, vz = 0, life = 1, size = 0.2, color = [1, 1, 1], alpha = 1, lift = 0, drag = 0, grow = 0, wind = 0, sway = 0 } = {}) {
    const list = this[layer].items;
    if (list.length >= MAX) return;
    list.push({ x, y, z, vx, vy, vz, life, size, color, alpha, lift, drag, grow, wind, sway, age: 0, phase: Math.random() * 6.28 });
  }

  burst(x, y, z, color, count = 40, speed = 4, size = 0.22, life = 1.2) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * 6.283, b = Math.acos(Math.random() * 2 - 1), s = speed * (0.3 + Math.random() * 0.7);
      this.spawn('glow', x, y, z, {
        vx: Math.cos(a) * Math.sin(b) * s, vy: Math.cos(b) * s + 1, vz: Math.sin(a) * Math.sin(b) * s,
        life: life * (0.5 + Math.random() * 0.7), size, color, drag: 2, lift: -1.5,
      });
    }
  }

  splash(x, y, z, strength = 1) {
    for (let i = 0; i < 26 * strength; i++) {
      const a = Math.random() * 6.283, s = 0.6 + Math.random() * 2.2 * strength;
      this.spawn('soft', x + Math.cos(a) * 0.3, y, z + Math.sin(a) * 0.3, {
        vx: Math.cos(a) * s, vy: 1.5 + Math.random() * 3.5 * strength, vz: Math.sin(a) * s,
        life: 0.5 + Math.random() * 0.5, size: 0.1 + Math.random() * 0.14, color: [0.75, 0.86, 0.92], alpha: 0.7, lift: -11,
      });
    }
  }

  emit(e, dt) {
    e.acc = (e.acc || 0) + dt * e.rate;
    const r = Math.random;
    while (e.acc >= 1) {
      e.acc -= 1;
      if (e.type === 'fire') {
        this.spawn('glow', e.x + (r() - 0.5) * 0.45, e.y + 0.1, e.z + (r() - 0.5) * 0.45, {
          vy: 0.8 + r() * 1.1, life: 0.45 + r() * 0.5, size: 0.42 + r() * 0.3,
          color: r() < 0.6 ? [3.2, 1.2, 0.2] : [3.0, 0.55, 0.08], alpha: 0.6, grow: -0.6,
        });
        if (r() < 0.12) {
          this.spawn('glow', e.x, e.y + 0.5, e.z, { vy: 1.6 + r(), life: 1.6 + r(), size: 0.06, color: [4, 1.8, 0.4], sway: 0.9, wind: 0.6 });
        }
      } else if (e.type === 'smoke') {
        this.spawn('soft', e.x, e.y, e.z, {
          vy: 0.7 + r() * 0.3, life: 4 + r() * 2, size: 0.45, grow: 3.2, color: [0.42, 0.42, 0.45], alpha: 0.22, wind: 1.1, sway: 0.2,
        });
      } else if (e.type === 'vent') {
        const a = r() * 6.283, d = Math.sqrt(r()) * e.radius;
        this.spawn('glow', e.x + Math.cos(a) * d, e.y + r() * 3, e.z + Math.sin(a) * d, {
          vy: 6 + r() * 5, life: 1.6 + r() * 1.4, size: 0.09 + r() * 0.08, color: [0.9, 1.5, 1.7], alpha: 0.55, sway: 1.2,
        });
      } else if (e.type === 'sparkle') {
        this.spawn('glow', e.x + (r() - 0.5) * 1.2, e.y + (r() - 0.3) * 1.2, e.z + (r() - 0.5) * 1.2, {
          vy: 0.3 + r() * 0.5, life: 0.9 + r(), size: 0.07 + r() * 0.07, color: e.color || [2.4, 2.0, 0.9],
        });
      }
    }
  }

  update(dt, focus, wind) {
    for (const e of this.emitters) {
      if (e.off) continue;
      const d2 = (e.x - focus.x) ** 2 + (e.z - focus.z) ** 2;
      if (d2 < (e.range || 90) ** 2) this.emit(e, dt);
    }
    this.glow.update(dt, wind.x, wind.y);
    this.soft.update(dt, wind.x, wind.y);
  }
}

// A fixed number of point lights (so shaders never recompile) lent to the nearest light sources.
export class LightPool {
  constructor(scene, count = 4) {
    this.lights = [];
    for (let i = 0; i < count; i++) {
      const l = new THREE.PointLight(0xffaa55, 0, 18, 1.6);
      scene.add(l);
      this.lights.push(l);
    }
    this.sources = new Set();
    this.sorted = [];
  }

  update(focus, time, night) {
    const list = this.sorted;
    list.length = 0;
    for (const s of this.sources) {
      const d2 = (s.x - focus.x) ** 2 + (s.z - focus.z) ** 2 + (s.y - focus.y) ** 2;
      if (d2 < 3600) { s.d2 = d2; list.push(s); }
    }
    list.sort((a, b) => a.d2 - b.d2);
    for (let i = 0; i < this.lights.length; i++) {
      const l = this.lights[i], s = list[i];
      if (!s) { l.intensity = 0; continue; }
      l.position.set(s.x, s.y, s.z);
      l.color.setHex(s.color);
      l.distance = s.range;
      const flick = s.flicker ? 0.85 + Math.sin(time * 11 + s.x) * 0.09 + Math.sin(time * 23 + s.z) * 0.06 : 1;
      const dayK = s.always ? 0.35 + 0.65 * night : night;
      l.intensity = s.intensity * flick * dayK * Math.min(1, (3600 - s.d2) / 1200);
    }
  }
}
