```html
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>Solar System</title>
<style>
  body { margin: 0; overflow: hidden; background: #000; }
  canvas { display: block; }
</style>
</head>
<body>
<script type="importmap">
{
  "imports": {
    "three": "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js",
    "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/"
  }
}
</script>
<script type="module">
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000005);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 2000);
camera.position.set(0, 25, 60);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.minDistance = 10;
controls.maxDistance = 400;

// Starfield
function createStars() {
  const count = 8000;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count * 3; i++) {
    positions[i] = (Math.random() - 0.5) * 1500;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.7, sizeAttenuation: true });
  return new THREE.Points(geo, mat);
}
scene.add(createStars());

// Sun
const sunGeo = new THREE.SphereGeometry(4, 64, 64);
const sunMat = new THREE.MeshBasicMaterial({ color: 0xffaa00 });
const sun = new THREE.Mesh(sunGeo, sunMat);
scene.add(sun);

const sunGlowMat = new THREE.MeshBasicMaterial({
  color: 0xffcc33,
  transparent: true,
  opacity: 0.25,
  blending: THREE.AdditiveBlending,
  depthWrite: false
});
const sunGlow = new THREE.Mesh(new THREE.SphereGeometry(5.5, 64, 64), sunGlowMat);
scene.add(sunGlow);

const sunGlow2Mat = new THREE.MeshBasicMaterial({
  color: 0xff8800,
  transparent: true,
  opacity: 0.12,
  blending: THREE.AdditiveBlending,
  depthWrite: false
});
const sunGlow2 = new THREE.Mesh(new THREE.SphereGeometry(7.5, 64, 64), sunGlow2Mat);
scene.add(sunGlow2);

const sunLight = new THREE.PointLight(0xffdd99, 2.5, 0, 0);
scene.add(sunLight);

scene.add(new THREE.AmbientLight(0x222233, 0.6));

// Planets
const planets = [];

function createPlanet(size, color, orbitRadius, speed, emissive) {
  const geo = new THREE.SphereGeometry(size, 32, 32);
  const mat = new THREE.MeshStandardMaterial({
    color: color,
    roughness: 0.7,
    metalness: 0.1,
    emissive: emissive || 0x000000,
    emissiveIntensity: 0.3
  });
  const mesh = new THREE.Mesh(geo, mat);
  scene.add(mesh);

  // Orbit ring
  const ringGeo = new THREE.RingGeometry(orbitRadius - 0.05, orbitRadius + 0.05, 128);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x445566,
    transparent: true,
    opacity: 0.25,
    side: THREE.DoubleSide
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = Math.PI / 2;
  scene.add(ring);

  return { mesh, orbitRadius, speed, angle: Math.random() * Math.PI * 2 };
}

planets.push(createPlanet(1.6, 0x4488ff, 14, 0.9, 0x112244));   // blue planet
planets.push(createPlanet(2.4, 0xcc5533, 22, 0.55, 0x331100));  // red planet
planets.push(createPlanet(1.2, 0x66cc88, 30, 0.35, 0x113322));  // green planet

// Moon around the second planet
const moonGeo = new THREE.SphereGeometry(0.6, 32, 32);
const moonMat = new THREE.MeshStandardMaterial({ color: 0xcccccc, roughness: 0.9 });
const moon = new THREE.Mesh(moonGeo, moonMat);
scene.add(moon);

const moonOrbitRadius = 4.5;
const moonSpeed = 2.2;
let moonAngle = 0;

// Animation
const clock = new THREE.Clock();

function animate() {
  const delta = clock.getDelta();
  const t = clock.getElapsedTime();

  // Sun pulse
  const pulse = 1 + Math.sin(t * 2) * 0.03;
  sunGlow.scale.setScalar(pulse);
  sunGlow2.scale.setScalar(1 + Math.sin(t * 1.5) * 0.05);

  // Planets
  for (const p of planets) {
    p.angle += p.speed * delta;
    p.mesh.position.x = Math.cos(p.angle) * p.orbitRadius;
    p.mesh.position.z = Math.sin(p.angle) * p.orbitRadius;
    p.mesh.rotation.y += delta * 1.5;
  }

  // Moon orbits planet 2 (index 1)
  const parent = planets[1];
  moonAngle += moonSpeed * delta;
  moon.position.x = parent.mesh.position.x + Math.cos(moonAngle) * moonOrbitRadius;
  moon.position.z = parent.mesh.position.z + Math.sin(moonAngle) * moonOrbitRadius;
  moon.position.y = Math.sin(moonAngle * 0.5) * 0.8;
  moon.rotation.y += delta * 2;

  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
</script>
</body>
</html>
```