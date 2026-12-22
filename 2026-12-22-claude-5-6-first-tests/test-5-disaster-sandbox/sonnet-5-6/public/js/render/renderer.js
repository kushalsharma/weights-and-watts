// Owns the WebGL context, shared uniforms, the sun's shadow map and the frame.
import * as THREE from '../../vendor/three.module.js';
import { Environment } from './environment.js';
import { PieceRenderer } from './pieces.js';
import { Particles } from './particles.js';
import { Effects } from './effects.js';
import { Post } from './post.js';

export class Renderer {
  constructor(canvas) {
    const gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    gl.outputColorSpace = THREE.LinearSRGBColorSpace;
    gl.toneMapping = THREE.NoToneMapping;
    gl.info.autoReset = false;
    this.gl = gl;
    this.scale = 1;

    this.sunDir = new THREE.Vector3(-0.50, 0.50, 0.70).normalize();
    const u = (value) => ({ value });
    this.uniforms = {
      uSunDir: u(this.sunDir),
      uSunColor: u(new THREE.Vector3(3.5, 2.75, 1.95)),
      uAmbSky: u(new THREE.Vector3(0.44, 0.60, 0.92)),
      uAmbGround: u(new THREE.Vector3(0.30, 0.24, 0.18)),
      uStorm: u(0),
      uFogDensity: u(0.0009),
      uTime: u(0),
      uShadowMap: u(null),
      uShadowMatrix: u(new THREE.Matrix4()),
      uShadowTexel: u(1 / 4096),
      uLightPos: u(Array.from({ length: 8 }, () => new THREE.Vector4())),
      uLightColor: u(Array.from({ length: 8 }, () => new THREE.Vector3())),
      uQuake: u(new THREE.Vector4()),
      uTornado: u(new THREE.Vector4(0, 0, 0, 30)),
      uDepth: u(null),
      uHalfRes: u(new THREE.Vector2(1, 1)),
      uNearFar: u(new THREE.Vector2(1, 3000)),
    };

    this.scene = new THREE.Scene();
    this.scene.matrixAutoUpdate = false;
    this.shadowScene = new THREE.Scene();
    this.fxScene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(48, 1, 0.8, 4000);

    this.setupShadow();
    this.environment = new Environment(this.uniforms, this.scene, this.shadowScene);
    this.pieces = new PieceRenderer(this.uniforms, this.scene, this.shadowScene);
    this.particles = new Particles(this.uniforms, this.scene, this.fxScene);
    this.effects = new Effects(this.uniforms, this.scene, this.fxScene);
    this.post = new Post(gl);
    this.invVP = new THREE.Matrix4();
  }

  setupShadow() {
    const size = 4096;
    const depth = new THREE.DepthTexture(size, size, THREE.FloatType);
    depth.compareFunction = THREE.LessEqualCompare;
    depth.magFilter = depth.minFilter = THREE.LinearFilter;
    this.shadowTarget = new THREE.WebGLRenderTarget(size, size, { depthTexture: depth, depthBuffer: true });
    const c = new THREE.OrthographicCamera(-200, 200, 165, -165, 10, 800);
    const target = new THREE.Vector3(0, 0, -20);
    c.position.copy(target).addScaledVector(this.sunDir, 380);
    c.lookAt(target);
    c.updateMatrixWorld();
    c.updateProjectionMatrix();
    this.shadowCamera = c;
    this.uniforms.uShadowMatrix.value
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(c.projectionMatrix)
      .multiply(c.matrixWorldInverse);
    this.uniforms.uShadowMap.value = depth;
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5) * this.scale;
    const w = Math.max(2, Math.floor(window.innerWidth * dpr) & ~1), h = Math.max(2, Math.floor(window.innerHeight * dpr) & ~1);
    const canvas = this.gl.domElement;
    if (canvas.width !== w || canvas.height !== h) {
      this.gl.setSize(w, h, false);
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
    }
    this.post.setSize(w, h);
  }

  render() {
    const gl = this.gl;
    gl.info.reset();
    this.camera.updateMatrixWorld();
    this.invVP.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse).invert();
    this.uniforms.uInvViewProj.value.copy(this.invVP);

    // The shadow map must not be bound for sampling while we draw into it.
    const map = this.uniforms.uShadowMap.value;
    this.uniforms.uShadowMap.value = null;
    gl.setRenderTarget(this.shadowTarget);
    gl.clear();
    gl.render(this.shadowScene, this.shadowCamera);
    this.uniforms.uShadowMap.value = map;

    this.post.render(this.scene, this.fxScene, this.camera, this.uniforms);
  }
}
