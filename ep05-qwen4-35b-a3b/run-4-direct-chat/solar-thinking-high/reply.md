```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Small Solar System</title>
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

// Scene, camera, renderer
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 2000);
camera.position.set(0, 30, 60);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
document.body.appendChild(renderer.domElement);

// Mouse controls
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.minDistance = 10;
controls.maxDistance = 300;

// Lighting
scene.add(new THREE.AmbientLight(0x222222));
const sunLight = new THREE.PointLight(0xffffff, 2.5, 500);
scene.add(sunLight);

// Sun
const sun = new THREE.Mesh(
  new THREE.SphereGeometry(5, 32, 32),
  new THREE.MeshBasicMaterial({ color: 0xffcc33 })
);
scene.add(sun);

// Sun glow (sprite)
function makeGlowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size/2, size/2, 0, size/2, size/2, size/2);
  grad.addColorStop(0, 'rgba(255, 220, 120, 1)');
  grad.addColorStop(0.3, 'rgba(255, 160, 40, 0.6)');
  grad.addColorStop(1, 'rgba(255, 100, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}
const glow = new THREE.Sprite(new THREE.SpriteMaterial({
  map: makeGlowTexture(),
  color: 0xffaa33,
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false
}));
glow.scale.set(22, 22, 1);
sun.add(glow);

// Orbit ring helper
function makeOrbitRing(radius) {
  const points = [];
  for (let i = 0; i <= 128; i++) {
    const a = (i / 128) * Math.PI * 2;
    points.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(points);
  return new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x444444, transparent: true, opacity: 0.5 }));
}

// Planets
const planets = [
  { radius: 1.0, color: 0x44aaff, orbit: 12, speed: 1.6,  angle: Math.random() * Math.PI * 2 },
  { radius: 1.8, color: 0xff6644, orbit: 22, speed: 1.0,  angle: Math.random() * Math.PI * 2 },
  { radius: 1.4, color: 0x66dd88, orbit: 34, speed: 0.6,  angle: Math.random() * Math.PI * 2, hasMoon: true }
];

const planetObjects = [];
planets.forEach(p => {
  const pivot = new THREE.Object3D();
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(p.radius, 32, 32),
    new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.8 })
  );
  mesh.position.x = p.orbit;
  pivot.add(mesh);
  scene.add(pivot);
  scene.add(makeOrbitRing(p.orbit));

  let moonPivot = null;
  if (p.hasMoon) {
    moonPivot = new THREE.Object3D();
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(0.4, 24, 24),
      new THREE.MeshStandardMaterial({ color: 0xcccccc, roughness: 1 })
    );
    moon.position.x = 2.8;
    moonPivot.add(moon);
    mesh.add(moonPivot);
  }
  planetObjects.push({ ...p, pivot, mesh, moonPivot });
});

// Starfield
const starCount = 2000;
const positions = new Float32Array(starCount * 3);
for (let i = 0; i < starCount; i++) {
  const r = 400 + Math.random() * 600;
  const theta = Math.random() * Math.PI * 2;
  const phi = Math.acos(2 * Math.random() - 1);
  positions[i * 3]     = r * Math.sin(phi) * Math.cos(theta);
  positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
  positions[i * 3 + 2] = r * Math.cos(phi);
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.2, sizeAttenuation: true }));
scene.add(stars);

// Animation loop
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = clock.getDelta();
  const t = clock.getElapsedTime();

  sun.rotation.y += dt * 0.2;
  glow.material.opacity = 0.85 + Math.sin(t * 2) * 0.1;

  planetObjects.forEach(p => {
    p.pivot.rotation.y = p.angle + t * p.speed * 0.3;
    p.mesh.rotation.y += dt * 0.8;
    if (p.moonPivot) p.moonPivot.rotation.y = t * 3;
  });

  stars.rotation.y += dt * 0.005;

  controls.update();
  renderer.render(scene, camera);
}
animate();

// Resize
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
</script>
</body>
</html>
```