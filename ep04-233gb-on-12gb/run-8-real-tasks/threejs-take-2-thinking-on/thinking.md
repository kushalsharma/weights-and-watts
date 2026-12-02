The user wants a single HTML file with three.js loaded as ES modules from a CDN, OrbitControls, glowing sun, three planets with different sizes/colors/orbital speeds, a moon around one planet, starfield, and mouse drag to move camera. Reply with only the code.

Let me write it.

Use importmap with three from unpkg/jsdelivr. Use `https://unpkg.com/three@0.160.0/build/three.module.js` and OrbitControls from `https://unpkg.com/three@0.160.0/examples/jsm/controls/OrbitControls.js`.

Actually, use importmap:

```html
<script type="importmap">
{
  "imports": {
    "three": "https://unpkg.com/three@0.160.0/build/three.module.js",
    "three/addons/": "https://unpkg.com/three@0.160.0/examples/jsm/"
  }
}
</script>
```

Then `import * as THREE from 'three'; import { OrbitControls } from 'three/addons/controls/OrbitControls.js';`

Build scene: sun with emissive material + glow via sprite or additive shader. Simple approach: sphere with emissive color, plus a larger sphere with additive blending backside for glow, or a sprite with canvas-generated radial gradient texture.

Starfield: Points with random positions in sphere.

Planets: orbit using pivot objects or compute positions with angle accumulation. Use groups for orbit pivot and rotate them.

Moon around planet 2: moon orbits planet, so moon mesh added to a moon-pivot that is child of planet's pivot... Actually planet moves along its orbit; moon should orbit the planet. So create planetGroup (positioned at orbit), add planet mesh, and add moonPivot to planetGroup, rotate moonPivot, moon positioned at distance.

Let me structure:

```js
const planets = [];
function createPlanet({size, color, orbitRadius, speed, ...}) {
  const pivot = new THREE.Object3D();
  scene.add(pivot);
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(size, 32, 32), new THREE.MeshStandardMaterial({color, roughness:0.7, metalness:0.1}));
  mesh.position.x = orbitRadius;
  pivot.add(mesh);
  ...
}
```

Wait, if mesh is at orbitRadius on x, and pivot rotates, the planet orbits. Good. But then moon pivot must be added to mesh (planet) so it follows. Moon pivot rotates around planet: add moonPivot to mesh, moon at distance. Yes.

Orbit rings: use RingGeometry or just a circle line (THREE.Line with BufferGeometry circle points). Use LineLoop with low opacity.

Lighting: sun is emissive; add PointLight at sun position for illumination, plus ambient low.

Sun glow: create a sprite with radial gradient texture, additive blending, scale large. Also add a slightly larger sphere with MeshBasicMaterial and additive blending? Sprite is easier.

Actually a nice approach: use a shader-based glow on a sphere with backside... Simpler: sprite.

Let me create canvas texture:

```js
function makeGlowTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size/2, size/2, 0, size/2, size/2, size/2);
  g.addColorStop(0, 'rgba(255,255,200,1)');
  g.addColorStop(0.25, 'rgba(255,200,80,0.8)');
  g.addColorStop(0.5, 'rgba(255,140,40,0.35)');
  g.addColorStop(1, 'rgba(255,80,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0,0,size,size);
  return new THREE.CanvasTexture(canvas);
}
```

Sprite with this, blending Additive, scale ~ sun radius * 6.

Sun mesh: MeshBasicMaterial with color 0xffaa33? Emissive with MeshStandardMaterial emissive 0xffaa00 emissiveIntensity 2. Basic is fine and glows with sprite. Use MeshBasicMaterial color 0xffdd66.

Point light at origin: color 0xffdd88, intensity high, distance 0 (infinite). Actually intensity in three r155+ uses physical units; set intensity ~ 3-5 with decay 0? Set decay 0 to avoid falloff, or just intensity 2 and distance 0. Let's use intensity 3, decay 0.

Ambient light 0x222233 intensity 0.3.

Starfield: Points with random positions on sphere shell radius 200-400, size 0.8, color white-ish with slight variation. Use PointsMaterial with sizeAttenuation false? Use size 1.5, sizeAttenuation true maybe. Use additive? Just white points with opacity.

Actually make a few thousand stars, with random color tint.

Camera controls: OrbitControls with damping, enablePan false maybe. Mouse drag rotates camera. Set controls.target at origin.

Planets: three planets with different sizes/colors/speeds. Plus moon around one planet.

Planet data:
- Planet A: radius 0.6, color 0x4a90d9 (blue), orbit 6, speed 0.5
- Planet B: radius 0.9, color 0xd97a4a (orange), orbit 9.5, speed 0.35, has moon
- Planet C: radius 1.2, color 0x7ad9a0 (green), orbit 13, speed 0.22

Moon: radius 0.25, gray, orbit around planet B at 1.6, speed 1.5.

Sun radius 2.5.

Animation: for each planet, pivot.rotation.y += speed * dt. Moon pivot rotation.y += moonSpeed * dt.

Also give planets slight axial tilt / rotation on own axis for realism — optional. I'll add self rotation.

Orbit lines: create circle of points radius orbitRadius, LineBasicMaterial with opacity 0.15, transparent.

Also add sun rotation maybe.

Handle resize.

Let me write the code.

```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Solar System</title>
<style>
  html, body { margin:0; height:100%; overflow:hidden; background:#000; }
  canvas { display:block; }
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
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x000008);
document.body.appendChild(renderer.domElement);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth/window.innerHeight, 0.1, 2000);
camera.position.set(0, 12, 26);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 5;
controls.maxDistance = 120;
controls.target.set(0,0,0);
controls.enablePan = false;
```

Wait, "dragging the mouse to move the camera" — OrbitControls does that. Good.

Then lights, sun, glow sprite, stars, planets.

Let me write the glow texture function and sprite.

Sun:
```js
const sun = new THREE.Mesh(new THREE.SphereGeometry(2.5, 64, 64), new THREE.MeshBasicMaterial({ color: 0xffd27a }));
scene.add(sun);
```
Hmm, a basic material sphere looks flat. Add emissive standard? Basic with color 0xffcc55 fine. Maybe use MeshStandardMaterial emissive 0xffaa00 emissiveIntensity 1.5 color 0xffaa00. Either way.

Glow sprite scale 2.5 * 5 = 12? Sprite scale 14.

Also add a second sprite larger fainter.

Point light: `new THREE.PointLight(0xffdd99, 4, 0, 0)` — decay 0 means no falloff... Actually decay 0 with distance 0 works. In three, decay default 2; setting decay 0 makes intensity constant. Fine.

Hmm, but physically intensity 4 at distance ~6-13 might be dim. With decay 0, intensity is applied fully regardless of distance. So intensity 2 is plenty. Let's use intensity 2.5, decay 0.

Ambient: 0x223344 intensity 0.4.

Stars: 
```js
const starCount = 4000;
const positions = new Float32Array(starCount*3);
const colors = new Float32Array(starCount*3);
for (let i=0;i<starCount;i++){
  const r = 300 + Math.random()*300;
  const theta = Math.random()*Math.PI*2;
  const phi = Math.acos(2*Math.random()-1);
  positions[i*3] = r*Math.sin(phi)*Math.cos(theta);
  ...
  const tint = 0.7 + Math.random()*0.3;
  colors[i*3] = tint; colors[i*3+1] = tint; colors[i*3+2] = 1.0; // hmm
}
```
Better: random slight blue/white/yellow tint. Simple: c = 0.8+0.2*random, set all channels to c with slight variation. Fine, keep white-ish.

PointsMaterial size 1.2, sizeAttenuation true, vertexColors true, transparent, opacity 0.9, depthWrite false.

Actually with sizeAttenuation and radius 300, size 1.2 might be tiny. Use size 2 and sizeAttenuation false? With sizeAttenuation false, size is in pixels — 1.5 px is fine. Let's use sizeAttenuation: false, size: 1.5. Hmm, but points with vertexColors and sizeAttenuation false render as constant pixel size. Good for stars.

Actually many examples use sizeAttenuation true with size ~0.8 at radius 400 — tiny. I'll use false with size 1.5.

Also add a few brighter stars? Not needed.

Planets creation function:

```js
const planets = [];
const orbitLines = [];

function addPlanet({ radius, color, orbitRadius, speed, tilt }) {
  const pivot = new THREE.Object3D();
  scene.add(pivot);

  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 32, 32),
    new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0.1 })
  );
  mesh.position.set(orbitRadius, 0, 0);
  pivot.add(mesh);

  // orbit ring
  const pts = [];
  const seg = 128;
  for (let i=0;i<=seg;i++){
    const a = i/seg * Math.PI*2;
    pts.push(new THREE.Vector3(Math.cos(a)*orbitRadius, 0, Math.sin(a)*orbitRadius));
  }
  const ringGeo = new THREE.BufferGeometry().setFromPoints(pts);
  const ring = new THREE.Line(ringGeo, new THREE.LineBasicMaterial({ color, transparent:true, opacity:0.25 }));
  scene.add(ring);

  planets.push({ pivot, mesh, speed });
  return mesh;
}
```

Note: ring is in XZ plane at y=0 — matches pivot rotation about Y. Good.

Moon: attach to planet mesh:
```js
const moonPivot = new THREE.Object3D();
planetMesh.add(moonPivot);
const moon = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 24), new THREE.MeshStandardMaterial({color:0x999999, roughness:1}));
moon.position.set(1.6, 0, 0);
moonPivot.add(moon);
```
And rotate moonPivot in animation. But moonPivot rotating around planet's center — moon.position.x = 1.6, so it orbits. Good.

But planet mesh also self-rotates? If I rotate planet mesh, moon pivot is child so it rotates too — that's fine, moon orbit is independent (moonPivot rotation). Actually if planet mesh rotates on its own axis, moonPivot (child) spins with it, which would make the moon's orbital position rotate too. To avoid, put moonPivot as child of pivot, not mesh. But then moonPivot must be positioned at planet's location. Since pivot rotates, planet mesh is at orbitRadius on x. If moonPivot is child of pivot at position (orbitRadius,0,0), then it follows planet's position but doesn't inherit planet's self-rotation. Good, do that.

Actually simpler: don't self-rotate planets, or self-rotate slowly. Let me just add moonPivot as child of pivot with position at orbitRadius. Then moon orbits planet.

Let me do:
```js
const planetPivot = new THREE.Object3D();
scene.add(planetPivot);
const planetMesh = ...; planetMesh.position.x = orbitRadius; planetPivot.add(planetMesh);
// moon
const moonOrbit = new THREE.Object3D();
moonOrbit.position.x = orbitRadius;
planetPivot.add(moonOrbit);
const moonMesh = ...; moonMesh.position.x = 1.8; moonOrbit.add(moonMesh);
```
And moonOrbit.rotation.y += moonSpeed*dt.

Also planet self-rotation: planetMesh.rotation.y += 0.2*dt — fine, doesn't affect moon since moon is sibling.

Animation loop with clock delta.

Sun: also add a subtle pulsing glow? Keep simple.

Also add a slight tilt to orbits? Not needed.

Camera: position (0, 14, 30) looking at origin. Controls target origin.

Let me also add `controls.update()` in loop.

Renderer: set tone mapping? Use ACESFilmicToneMapping for nicer glow. With additive sprite glow, tone mapping might dim. Skip tone mapping, or use it. I'll skip to keep bright glow.

Actually, with MeshBasicMaterial sun color 0xffd27a and additive sprite, fine.

Let me write final code.

One concern: `THREE.PointLight(color, intensity, distance, decay)` — decay 0 means no attenuation. In newer three versions, decay 0 works.

Set `light.position.set(0,0,0)`.

Ambient 0x334455 intensity 0.5? MeshStandardMaterial with ambient only would be flat. Use 0.3 with color 0x223344.

Let me also add hemisphere-ish? Keep simple.

Sun mesh: MeshStandardMaterial emissive to glow: color 0xffaa33, emissive 0xffcc66, emissiveIntensity 2, roughness 1. Actually MeshBasicMaterial is simplest and always bright. Use MeshBasicMaterial({color: 0xffd27a}). Then glow sprite on top.

Add a second, larger faint sprite for outer glow.

Sprite scale: sun radius 2.5, sprite scale 12 and 24.

Sprite material: `new THREE.SpriteMaterial({map: glowTex, color:0xffaa44, blending: THREE.AdditiveBlending, transparent:true, depthWrite:false})`.

Sprite scale for inner: 9; outer: 20 with opacity 0.4.

Also maybe add a point light with high intensity and decay 0 so planets are lit from center. Intensity 2.

Planet material: MeshStandardMaterial needs lights. With ambient 0.3 and point light 2, planets visible. Good.

Let me set ambient intensity 0.35 color 0x445566? Ambient color tint affects. Use 0x333344, intensity 0.6.

Let me write the code now.

Also handle window resize.

Also maybe add a small "starfield" rotation slowly for effect — no, keep static.

Starfield should be behind everything: radius 400-800, camera far 2000. Set camera far 3000.

Actually camera far default 2000. Set 5000.

Write:

```js
const starGeo = new THREE.BufferGeometry();
const starCount = 6000;
const pos = new Float32Array(starCount*3);
const col = new Float32Array(starCount*3);
for (let i=0;i<starCount;i++){
  const r = 400 + Math.random()*400;
  const u = Math.random()*2-1; // cos phi
  const theta = Math.random()*Math.PI*2;
  const s = Math.sqrt(1-u*u);
  pos[i*3] = r*s*Math.cos(theta);
  pos[i*3+1] = r*u;
  pos[i*3+2] = r*s*Math.sin(theta);
  const t = 0.6 + Math.random()*0.4;
  col[i*3] = t; col[i*3+1] = t; col[i*3+2] = Math.min(1, t*1.1);
}
```

Hmm, uniform sphere distribution using u uniform in [-1,1] is correct.

Colors slightly blue-white: r=t*0.9, g=t*0.95, b=t. Fine.

PointsMaterial: `new THREE.PointsMaterial({size:1.6, sizeAttenuation:false, vertexColors:true, transparent:true, opacity:0.9, depthWrite:false})`.

Actually sizeAttenuation false with size 1.6 gives 1.6px dots. Good.

Also add fog? No.

Now animation:

```js
const clock = new THREE.Clock();
function animate(){
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  planets.forEach(p => {
    p.pivot.rotation.y += p.speed * dt;
    p.mesh.rotation.y += p.spin * dt;
  });
  moonOrbit.rotation.y += moonSpeed * dt;
  controls.update();
  renderer.render(scene, camera);
}
```

Wait — moonOrbit is child of planetPivot; rotating moonOrbit about its own Y axis works since it's positioned at planet location. Yes.

But moonOrbit's own rotation.y — the moon is at position.x = 1.8 in moonOrbit's local frame, so rotating moonOrbit rotates moon around the planet. Good.

Let me store moonOrbit in a variable accessible in animate.

Planet speeds: 0.5, 0.35, 0.22 rad/s? That's quite fast but visually fine. Maybe slower: 0.4, 0.25, 0.15. Whatever.

Let me write full code.

Also add planet tilt to orbit rings? Not needed.

One more thing: the orbit rings should be at y=0 and planets at y=0. Fine.

Let me finalize.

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
camera.position.set(0, 16, 34);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.minDistance = 8;
controls.maxDistance = 200;
controls.enablePan = false;
controls.target.set(0, 0, 0);

// lights
scene.add(new THREE.AmbientLight(0x334455, 0.6));
const sunLight = new THREE.PointLight(0xffddaa, 2.5, 0, 0);
scene.add(sunLight);

// glow texture
function makeGlowTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size/2, size/2, 0, size/2, size/2, size/2);
  g.addColorStop(0.0, 'rgba(255, 255, 220, 1)');
  g.addColorStop(0.2, 'rgba(255, 210, 120, 0.85)');
  g.addColorStop(0.45, 'rgba(255, 140, 40, 0.35)');
  g.addColorStop(0.75, 'rgba(255, 90, 20, 0.10)');
  g.addColorStop(1.0, 'rgba(255, 60, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
```

Hmm, CanvasTexture with SRGB color space — fine.

Sun and sprites:

```js
const glowTex = makeGlowTexture();

const sun = new THREE.Mesh(
  new THREE.SphereGeometry(2.4, 64, 64),
  new THREE.MeshBasicMaterial({ color: 0xffdd88 })
);
scene.add(sun);

const glowInner = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffaa44, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
glowInner.scale.setScalar(9);
scene.add(glowInner);

const glowOuter = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff6622, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.5, depthWrite: false }));
glowOuter.scale.setScalar(18);
scene.add(glowOuter);
```

Sprites render as billboards; scale 9 covers radius ~4.5 in screen terms... Sprite scale is in world units, so scale 9 means the sprite plane is 9 units wide, radius 4.5. Sun radius 2.4, so glow extends beyond. Good.

Starfield.

Planets:

```js
const planets = [];
function createPlanet(opts) {
  const pivot = new THREE.Object3D();
  scene.add(pivot);

  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(opts.radius, 48, 48),
    new THREE.MeshStandardMaterial({ color: opts.color, roughness: 0.85, metalness: 0.15 })
  );
  mesh.position.x = opts.orbitRadius;
  pivot.add(mesh);

  // orbit ring
  const points = [];
  const seg = 256;
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    points.push(new THREE.Vector3(Math.cos(a) * opts.orbitRadius, 0, Math.sin(a) * opts.orbitRadius));
  }
  const ringGeo = new THREE.BufferGeometry().setFromPoints(points);
  const ring = new THREE.Line(ringGeo, new THREE.LineBasicMaterial({ color: opts.color, transparent: true, opacity: 0.3 }));
  scene.add(ring);

  const entry = { pivot, mesh, speed: opts.speed, spin: opts.spin };
  planets.push(entry);
  return entry;
}
```

Moon: create after planet, attach to pivot.

```js
const moonHost = createPlanet({ radius: 1.0, color: 0x3f7fd6, orbitRadius: 8, speed: 0.35, spin: 0.6 });

const moonOrbit = new THREE.Object3D();
moonOrbit.position.x = 8;
moonHost.pivot.add(moonOrbit);
const moon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 24), new THREE.MeshStandardMaterial({ color: 0xbbbbbb, roughness: 1 }));
moon.position.x = 2.0;
moonOrbit.add(moon);
```

Wait: moonOrbit.position.x = 8 matches the planet's orbit radius, so it sits at planet's location. Then moon.position.x = 2.0 relative to that. Good.

Other planets: radius 1.5 orange at 12, radius 0.7 greenish at 16.

Speeds: 0.35, 0.25, 0.18. Hmm, inner planet should be faster: blue at 8 → 0.35; orange at 12 → 0.22; green at 16 → 0.15.

Moon speed: 1.2 rad/s.

Animation loop.

Also add a subtle sun rotation.

Let me also make sure `sunLight` at origin with decay 0. `new THREE.PointLight(0xffddaa, 2.5, 0, 0)` — decay 0.

Actually with decay=0 the light doesn't attenuate; intensity 2.5 is quite bright but fine for standard materials. Ambient 0.6 with color 0x334455.

Hmm, ambient light color 0x334455 intensity 0.6 gives dark bluish fill. Good.

Let me also add a small rim: planets with emissive slight? No.

Final code writing.

Also handle resize.

One thing: `renderer.setSize` and `document.body.appendChild`. Also `renderer.outputColorSpace` default SRGB in r152+. Fine.

Let me write out the complete file.

For the starfield, use `THREE.Points`.

Also add `scene.fog`? No.

Let me write:

```js
const starCount = 8000;
const positions = new Float32Array(starCount * 3);
const colors = new Float32Array(starCount * 3);
for (let i = 0; i < starCount; i++) {
  const r = 500 + Math.random() * 500;
  const u = Math.random() * 2 - 1;
  const theta = Math.random() * Math.PI * 2;
  const s = Math.sqrt(1 - u * u);
  positions[i*3] = r * s * Math.cos(theta);
  positions[i*3+1] = r * u;
  positions[i*3+2] = r * s * Math.sin(theta);
  const t = 0.7 + Math.random() * 0.3;
  colors[i*3] = t * 0.9;
  colors[i*3+1] = t * 0.95;
  colors[i*3+2] = t;
}
```

PointsMaterial size 2, sizeAttenuation false, vertexColors true, transparent true, opacity 0.85, depthWrite false.

Camera far 5000 covers stars at 1000.

Now animation:

```js
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  sun.rotation.y += 0.05 * dt;
  for (const p of planets) {
    p.pivot.rotation.y += p.speed * dt;
    p.mesh.rotation.y += p.spin * dt;
  }
  moonOrbit.rotation.y += 1.2 * dt;
  controls.update();
  renderer.render(scene, camera);
}
animate();
```

Wait, `sun.rotation.y` — sun is a Mesh; fine.

Also moonOrbit is child of planet pivot, and its rotation about Y is independent. Good.

Hmm, but moonOrbit's rotation.y also rotates the moon's own position; the moon mesh doesn't self-rotate but that's fine.

Everything checks out. Write final HTML.

Also I should make sure the OrbitControls target is set and `controls.update()` called. Also set `controls.enableZoom` true (default).

Let me output the code.

One more consideration: `THREE.PointLight` with decay 0 — in r160, `PointLight(color, intensity, distance, decay)`. decay=0 works.

Actually with decay 0 and distance 0, the light is uniform everywhere — good for visibility.

Let me finalize.