// Ambient life: bird flocks, grazing deer, butterflies, fish, fireflies and drifting petals.
import * as THREE from 'three';
import { Builder } from '../world/build.js';
import { lambert, U } from '../render/shared.js';
import { linHex, damp, dampAngle, TAU } from '../core/math.js';

const dummy = new THREE.Object3D();

// Two hinged triangles that flap in the vertex shader.
function flapper(count, span, chord, color, rate) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, chord, 0, 0, -chord * 0.6, -span, 0, -chord * 0.4,
    0, 0, -chord * 0.6, 0, 0, chord, span, 0, -chord * 0.4,
  ], 3));
  const phase = new Float32Array(count);
  for (let i = 0; i < count; i++) phase[i] = Math.random() * TAU;
  g.setAttribute('phase', new THREE.InstancedBufferAttribute(phase, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uColor: { value: new THREE.Color(color) }, uLight: { value: 1 } }]),
    vertexShader: /* glsl */`
      #include <common>
      #include <fog_pars_vertex>
      attribute float phase; uniform float uTime;
      void main() {
        vec3 p = position;
        float glide = smoothstep( 0.2, 0.7, sin( uTime * 0.6 + phase * 3.0 ) );
        p.y += sin( uTime * ${rate.toFixed(1)} + phase ) * abs( p.x ) * 0.85 * ( 1.0 - glide * 0.85 );
        vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4( p, 1.0 );
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform float uLight;
      #include <common>
      #include <fog_pars_fragment>
      void main() {
        gl_FragColor = vec4( uColor * uLight, 1.0 );
        #include <fog_fragment>
      }`,
    side: THREE.DoubleSide,
    fog: true,
  });
  material.uniforms.uTime = U.uTime;
  material.uniforms.uSunDir = U.uSunDir;
  material.uniforms.uSunFog = U.uSunFog;
  const mesh = new THREE.InstancedMesh(g, material, count);
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return mesh;
}

export class Wildlife {
  constructor(scene, world, particles) {
    Object.assign(this, { scene, world, particles });
    this.birds = flapper(30, 0.8, 0.3, 0x2b2d36, 8);
    this.flies = flapper(22, 0.13, 0.09, 0xffffff, 17);
    this.flocks = [0, 1, 2].map((i) => ({ x: 0, z: 0, y: 40, a: i * 2.1, r: 25 + i * 12, ready: false, speed: 0.22 + i * 0.05 }));
    this.butterflies = Array.from({ length: 22 }, () => ({ x: 1e9, y: 0, z: 0, a: Math.random() * TAU, t: Math.random() * 9 }));
    const tints = [0xffb020, 0xffffff, 0x6ec8ff, 0xff6f91, 0xd9ff60];
    const c = new THREE.Color();
    this.butterflies.forEach((_, i) => this.flies.setColorAt(i, c.set(tints[i % tints.length])));
    this.flies.material.vertexShader = this.flies.material.vertexShader
      .replace('attribute float phase;', 'attribute float phase; varying vec3 vC;')
      .replace('vec3 p = position;', 'vec3 p = position; vC = instanceColor;');
    this.flies.material.fragmentShader = this.flies.material.fragmentShader
      .replace('uniform float uLight;', 'uniform float uLight; varying vec3 vC;')
      .replace('uColor * uLight', 'uColor * vC * uLight');

    const fishGeo = new THREE.SphereGeometry(0.22, 8, 5);
    fishGeo.scale(0.45, 0.55, 1.7);
    this.fish = new THREE.InstancedMesh(fishGeo, new THREE.MeshBasicMaterial({ color: 0x0b2a30 }), 18);
    this.fish.frustumCulled = false;
    this.school = Array.from({ length: 18 }, () => ({ x: 1e9, z: 0, y: -1, r: 1, a: 0, s: 1 }));

    this.deer = [];
    this.deerMat = lambert({ vertexColors: true }, {});
    for (let i = 0; i < 6; i++) this.deer.push(this.makeDeer());
    scene.add(this.birds, this.flies, this.fish);
    this.clock = 0;
  }

  makeDeer() {
    const coat = linHex(0x9a6b42), belly = linHex(0xd9c4a0), dark = linHex(0x3b2a1e), antler = linHex(0xcdbb96), moss = linHex(0x7c9a48);
    const part = (fn) => {
      const b = new Builder();
      fn(b);
      return b.build({ char: this.deerMat });
    };
    const root = new THREE.Group();
    const body = part((b) => {
      b.add('char', new THREE.CapsuleGeometry(0.3, 0.75, 3, 10), 0, 0, 0, coat, { rx: Math.PI / 2 });
      b.add('char', new THREE.CapsuleGeometry(0.2, 0.6, 3, 8), 0, -0.13, 0.02, belly, { rx: Math.PI / 2 });
      b.ball('char', 0, 0.2, -0.3, 0.17, moss, { sy: 0.6, detail: 1 });
      b.ball('char', 0, 0.08, -0.72, 0.13, belly, { detail: 1 });
    });
    body.position.y = 1.0;
    const neck = new THREE.Group();
    neck.position.set(0, 0.14, 0.52);
    neck.add(part((b) => {
      b.add('char', new THREE.CapsuleGeometry(0.12, 0.45, 3, 8), 0, 0.27, 0.12, coat, { rx: 0.42 });
      b.add('char', new THREE.CapsuleGeometry(0.13, 0.22, 3, 8), 0, 0.58, 0.34, coat, { rx: Math.PI / 2 + 0.2 });
      b.ball('char', 0, 0.54, 0.54, 0.07, dark);
      for (const s of [-1, 1]) {
        b.add('char', new THREE.ConeGeometry(0.06, 0.22, 5), s * 0.14, 0.73, 0.22, coat, { rz: -s * 0.7 });
        b.cyl('char', s * 0.07, 0.68, 0.24, 0.028, 0.018, 0.42, 5, antler, { rz: -s * 0.45 });
        b.cyl('char', s * 0.18, 0.9, 0.24, 0.018, 0.01, 0.28, 4, antler, { rz: -s * 1.1 });
        b.cyl('char', s * 0.14, 0.84, 0.24, 0.016, 0.01, 0.24, 4, antler, { rx: 0.7 });
        b.ball('char', s * 0.11, 0.63, 0.42, 0.025, dark);
      }
    }));
    body.add(neck);
    const legs = [];
    for (const [x, z] of [[-0.18, 0.45], [0.18, 0.45], [-0.18, -0.45], [0.18, -0.45]]) {
      const leg = new THREE.Group();
      leg.position.set(x, 0.92, z);
      leg.add(part((b) => {
        b.cyl('char', 0, -0.46, 0, 0.055, 0.09, 0.46, 6, coat);
        b.cyl('char', 0, -0.9, 0, 0.038, 0.055, 0.46, 6, coat);
        b.cyl('char', 0, -0.94, 0, 0.06, 0.05, 0.1, 6, dark);
      }));
      legs.push(leg);
      root.add(leg);
    }
    root.add(body);
    root.visible = false;
    this.scene.add(root);
    return { root, body, neck, legs, x: 1e9, z: 0, yaw: 0, speed: 0, graze: 0, timer: 0, phase: 0, flee: 0 };
  }

  update(dt, player, playerSpeed, time, night, rain, camera) {
    this.clock -= dt;
    const respawn = this.clock <= 0;
    if (respawn) this.clock = 1.2;
    const world = this.world;
    const light = 0.25 + 0.75 * (1 - night);
    this.birds.material.uniforms.uLight.value = light;
    this.flies.material.uniforms.uLight.value = light * 0.9;

    // birds circle over the countryside by day
    const flying = night < 0.6 && rain < 0.4;
    this.birds.visible = flying;
    let n = 0;
    for (const f of this.flocks) {
      if (!f.ready || Math.hypot(f.x - player.x, f.z - player.z) > 420) {
        const a = Math.random() * TAU, d = f.ready ? 260 : 60 + Math.random() * 150;
        f.x = player.x + Math.cos(a) * d;
        f.z = player.z + Math.sin(a) * d;
        f.y = Math.max(0, world.height(f.x, f.z)) + 26 + Math.random() * 30;
        f.ready = true;
      }
      f.a += dt * f.speed;
      for (let i = 0; i < 10; i++) {
        const a = f.a - (i % 5) * 0.07 - Math.floor(i / 5) * 0.03;
        const r = f.r + (i - 5) * 0.9 + Math.sin(time * 0.7 + i) * 1.5;
        dummy.position.set(f.x + Math.cos(a) * r, f.y + Math.sin(time * 0.9 + i * 1.3) * 1.2 + (i % 4) * 0.7, f.z + Math.sin(a) * r);
        dummy.rotation.set(0, -a, Math.sin(time + i) * 0.1 - 0.25);
        dummy.scale.setScalar(0.8 + (i % 3) * 0.12);
        dummy.updateMatrix();
        this.birds.setMatrixAt(n++, dummy.matrix);
      }
    }
    this.birds.instanceMatrix.needsUpdate = true;

    // butterflies over meadows
    this.flies.visible = night < 0.4 && rain < 0.15;
    if (this.flies.visible) {
      this.butterflies.forEach((b, i) => {
        if (Math.hypot(b.x - player.x, b.z - player.z) > 38) {
          const a = Math.random() * TAU, d = 6 + Math.random() * 28;
          b.x = player.x + Math.cos(a) * d;
          b.z = player.z + Math.sin(a) * d;
          b.ground = world.groundHeight(b.x, b.z);
        }
        b.t += dt;
        b.a += Math.sin(b.t * 2.3 + i) * dt * 3;
        b.x += Math.cos(b.a) * dt * 1.1;
        b.z += Math.sin(b.a) * dt * 1.1;
        if (respawn) b.ground = world.groundHeight(b.x, b.z);
        const hidden = b.ground < 0.8 || b.ground > 80;
        dummy.position.set(b.x, b.ground + 0.7 + Math.sin(b.t * 3.1 + i) * 0.35, b.z);
        dummy.rotation.set(0, Math.PI / 2 - b.a, 0);
        dummy.scale.setScalar(hidden ? 0 : 1);
        dummy.updateMatrix();
        this.flies.setMatrixAt(i, dummy.matrix);
      });
      this.flies.instanceMatrix.needsUpdate = true;
    }

    // fish where there is water close by
    this.school.forEach((f, i) => {
      if (respawn && i % 3 === 0 && Math.hypot(f.x - player.x, f.z - player.z) > 60) {
        const a = Math.random() * TAU, d = 8 + Math.random() * 40;
        const x = player.x + Math.cos(a) * d, z = player.z + Math.sin(a) * d;
        const h = world.height(x, z);
        if (h < -1.4) {
          for (let k = i; k < i + 3 && k < this.school.length; k++) {
            Object.assign(this.school[k], { x: x + Math.random() * 2, z: z + Math.random() * 2, y: Math.max(h + 0.5, -0.7 - Math.random() * 1.6), r: 1.5 + Math.random() * 3, a: Math.random() * TAU, s: 0.4 + Math.random() * 0.6 });
          }
        }
      }
      f.a += dt * f.s;
      dummy.position.set(f.x + Math.cos(f.a) * f.r, f.y, f.z + Math.sin(f.a) * f.r);
      dummy.rotation.set(0, -f.a + Math.sin(time * 8 + i) * 0.18, 0);
      dummy.scale.setScalar(f.x > 1e8 ? 0 : 0.8 + (i % 3) * 0.2);
      dummy.updateMatrix();
      this.fish.setMatrixAt(i, dummy.matrix);
    });
    this.fish.instanceMatrix.needsUpdate = true;

    for (const d of this.deer) this.updateDeer(d, dt, player, playerSpeed, time, respawn);

    // fireflies on warm nights
    if (night > 0.6 && rain < 0.2 && Math.random() < dt * 14) {
      const a = Math.random() * TAU, d = 3 + Math.random() * 26;
      const x = player.x + Math.cos(a) * d, z = player.z + Math.sin(a) * d;
      const h = world.groundHeight(x, z);
      if (h > 0.2 && h < 70) {
        this.particles.spawn('glow', x, h + 0.4 + Math.random() * 1.8, z,
          { life: 3 + Math.random() * 3, size: 0.11, color: [1.6, 2.4, 0.5], sway: 0.8, vy: (Math.random() - 0.4) * 0.25 });
      }
    }
    // petals and leaves under flowering and turning trees
    if (respawn) {
      const w = world.biomeWeights(player.x, player.z, player.y);
      this.petals = w[5] > w[4] ? { k: w[5], color: [1.0, 0.55, 0.7] } : { k: w[4], color: [0.8, 0.3, 0.06] };
    }
    if (this.petals && this.petals.k > 0.35 && Math.random() < dt * 22 * this.petals.k) {
      const x = camera.position.x + (Math.random() - 0.5) * 36, z = camera.position.z + (Math.random() - 0.5) * 36;
      this.particles.spawn('soft', x, player.y + 4 + Math.random() * 6, z,
        { life: 6 + Math.random() * 3, size: 0.11, color: this.petals.color, vy: -0.7, sway: 1.4, wind: 1.3, alpha: 0.9 });
    }
  }

  updateDeer(d, dt, player, playerSpeed, time, respawn) {
    const world = this.world;
    const dist = Math.hypot(d.x - player.x, d.z - player.z);
    if (dist > 150) {
      d.root.visible = false;
      if (respawn && Math.random() < 0.3) {
        const a = Math.random() * TAU, r = 55 + Math.random() * 80;
        const x = player.x + Math.cos(a) * r, z = player.z + Math.sin(a) * r;
        const h = world.height(x, z);
        const biome = world.biomeAt(x, z, h);
        const nearPoi = world.poisNearCell(x, z).some((p) => Math.hypot(x - p.x, z - p.z) < p.r * 2);
        if (h > 1.5 && h < 70 && biome !== 6 && !nearPoi && world.normalAt(x, z, 2).y > 0.88) {
          Object.assign(d, { x, z, yaw: Math.random() * TAU, speed: 0, timer: 2, flee: 0, graze: 0 });
        }
      }
      return;
    }
    d.root.visible = true;
    const scare = playerSpeed > 7 ? 19 : playerSpeed > 2 ? 11 : 6;
    if (dist < scare) d.flee = 3.5;
    let want = 0;
    if (d.flee > 0) {
      d.flee -= dt;
      want = 9;
      d.yaw = dampAngle(d.yaw, Math.atan2(d.x - player.x, d.z - player.z), 5, dt);
      d.graze = damp(d.graze, 0, 8, dt);
    } else {
      d.timer -= dt;
      if (d.timer <= 0) {
        d.timer = 3 + Math.random() * 6;
        d.walking = Math.random() < 0.45;
        if (d.walking) d.yaw += (Math.random() - 0.5) * 2.4;
      }
      want = d.walking ? 1.1 : 0;
      d.graze = damp(d.graze, d.walking ? 0 : 1, 2, dt);
    }
    d.speed = damp(d.speed, want, 5, dt);
    const nx = d.x + Math.sin(d.yaw) * d.speed * dt, nz = d.z + Math.cos(d.yaw) * d.speed * dt;
    const h = world.groundHeight(nx, nz);
    if (h > 0.4 && h - world.groundHeight(d.x, d.z) < 0.6) { d.x = nx; d.z = nz; }
    else d.yaw += dt * 4;
    d.phase += dt * d.speed * (d.speed > 4 ? 1.5 : 3.2);
    const run = d.speed > 4;
    const amp = Math.min(1, d.speed / 3) * (run ? 0.9 : 0.45);
    const offs = run ? [0, 0.5, 2.8, 3.3] : [0, Math.PI, Math.PI, 0];
    d.legs.forEach((leg, i) => { leg.rotation.x = Math.sin(d.phase + offs[i]) * amp; });
    d.body.position.y = 1.0 + (run ? Math.abs(Math.sin(d.phase * 0.5 + 1)) * 0.22 : 0);
    d.neck.rotation.x = d.graze * 1.5 + Math.sin(time * 1.3 + d.phase) * 0.04;
    d.root.position.set(d.x, world.groundHeight(d.x, d.z), d.z);
    d.root.rotation.y = d.yaw;
  }
}
