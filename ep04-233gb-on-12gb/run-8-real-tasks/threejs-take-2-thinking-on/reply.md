```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Three.js Solar System</title>
<style>
  html, body { margin: 0; padding: 0; height: 100%; overflow: hidden; background: #000; }
  canvas { display: block; }
</style>
</head>
<body>
<script type="importmap">
{
  "imports": {
    "three": "https://unpkg.com/three@0.160.0/build/three.module.js",
    "three/addons/": "https://unpkg.com/three@0.160.0/examples/jsm/"
  }
}
</script>
<script type="module">
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000008);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 5000);
camera.position.set(0, 18, 38);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.minDistance = 8;
controls.maxDistance = 200;
controls.enablePan = false;
controls.target.set(0, 0, 0);

// ---------- Lights ----------
scene.add(new THREE.AmbientLight(0x334455, 0.7));
const sunLight = new THREE.PointLight(0xffddaa, 3, 0, 0);
scene.add(sunLight);

// ---------- Glow texture ----------
function makeGlowTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0.00, 'rgba(255, 255, 230, 1)');
  g.addColorStop(0.20, 'rgba(255, 210, 120, 0.85)');
  g.addColorStop(0.45, 'rgba(255, 140, 40, 0.35)');
  g.addColorStop(0.75, 'rgba(255, 90, 20, 0.10)');
  g.addColorStop(1.00, 'rgba(255, 60, 0, 0)');
  ctxFill(ctx, g, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
function ctxFill(ctx, gradient, size) {
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
}

const glowTex = makeGlowTexture();

// ---------- Sun ----------
const sun = new THREE.Mesh(
  new THREE.SphereGeometry(2.4, 64, 64),
  new THREE.MeshBasicMaterial({ color: 0xffdd88 })
);
scene.add(sun);

const glowInner = new THREE.Sprite(new THREE.SpriteMaterial({
  map: glowTex, color: 0xffaa44, blending: THREE.AdditiveBlending,
  transparent: true, depthWrite: false
}));
glowInner.scale.setScalar(9);
scene.add(glowInner);

const glowOuter = new THREE.Sprite(new THREE.SpriteMaterial({
  map: glowTex, color: 0xff6622, blending: THREE.AdditiveBlending,
  transparent: true, opacity: 0.55, depthWrite: false
}));
glowOuter.scale.setScalar(18);
scene.add(glowOuter);

// ---------- Starfield ----------
const starCount = 8000;
const starPos = new Float32Array(starCount * 3);
const starCol = new Float32Array(starCount * 3);
for (let i = 0; i < starCount; i++) {
  const r = 500 + Math.random() * 500;
  const u = Math.random() * 2 - 1;
  const theta = Math.random() * Math.PI * 2;
  const s = Math.sqrt(1 - u * u);
  starPos[i * 3]     = r * s * Math.cos(theta);
  starPos[i * 3 + 1] = r * u;
  starPos[i * 3 + 2] = r * s * Math.sin(theta);
  const t = 0.6 + Math.random() * 0.4;
  starCol[i * 3]     = t * 0.9;
  starCol[i * 3 + 1] = t * 0.95;
  starCol[i * 3 + 2] = t;
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
  size: 1.6, sizeAttenuation: false, vertexColors: true,
  transparent: true, opacity: 0.9, depthWrite: false
}));
scene.add(stars);

// ---------- Planets ----------
const planets = [];

function createPlanet({ radius, color, orbitRadius, speed, spin }) {
  const pivot = new THREE.Object3D();
  scene.add(pivot);

  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 48, 48),
    new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.1 })
  );
  mesh.position.x = orbitRadius;
  pivot.add(mesh);

  // orbit ring
  const pts = [];
  const seg = 256;
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * orbitRadius, 0, Math.sin(a) * orbitRadius));
  }
  const ringGeo = new THREE.BufferGeometry().setFromPoints(pts);
  const ring = new THREE.Line(ringGeo, new THREE.LineBasicMaterial({
    color, transparent: true, opacity: 0.3
  }));
  scene.add(ring);

  const entry = { pivot, mesh, speed, spin };
  planets.push(entry);
  return entry;
}

const planetA = createPlanet({ radius: 1.0, color: 0x3f7fd6, orbitRadius: 8,  speed: 0.35, spin: 0.6 });
const planetB = createPlanet({ radius: 1.6, color: 0xd97a4a, orbitRadius: 12, speed: 0.22, spin: 0.35 });
const planetC = createPlanet({ radius: 0.75, color: 0x7ad9a0, orbitRadius: 16, speed: 0.15, spin: 0.5 });

// ---------- Moon around planet A ----------
const moonOrbit = new THREE.Object3D();
moonOrbit.position.x = 8;
planetA.pivot.add(moonOrbit);

const moon = new THREE.Mesh(
  new THREE.SphereGeometry(0.26, 24, 24),
  new THREE.MeshStandardMaterial({ color: 0xbbbbbb, roughness: 1 })
);
moon.position.x = 2.0;
moonOrbit.add(moon);

// ---------- Animation ----------
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  sun.rotation.y += 0.03 * dt;

  for (const p of planets) {
    p.pivot.rotation.y += p.speed * dt;
    p.mesh.rotation.y += p.spin * dt;
  }
  moonOrbit.rotation.y += 1.1 * dt;

  controls.update();
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();
</script>
</body>
</html>
```